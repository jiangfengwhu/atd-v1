import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database, D1Result } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildQuotePermissionStatements,
  evaluateQuotePermission,
  isValidQuotePolicy,
  normalizeQuotePolicy,
  QUOTE_BLOCKED_REASON,
  QUOTE_POLICY_FOLLOWERS_REASON,
  QUOTE_POLICY_NOBODY_REASON,
  resolveQuotePermissionResults,
} from '../src/lib/quote-policy';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

describe('quote-policy pure evaluation unit tests', () => {
  it('validates and normalizes quote policies', () => {
    assert.equal(isValidQuotePolicy('everyone'), true);
    assert.equal(isValidQuotePolicy('followers'), true);
    assert.equal(isValidQuotePolicy('nobody'), true);
    assert.equal(isValidQuotePolicy('invalid'), false);
    assert.equal(isValidQuotePolicy(null), false);
    assert.equal(normalizeQuotePolicy('followers'), 'followers');
    assert.equal(normalizeQuotePolicy('nobody'), 'nobody');
    assert.equal(normalizeQuotePolicy('invalid'), 'everyone');
    assert.equal(normalizeQuotePolicy(undefined), 'everyone');
  });

  it('always allows post author to quote their own post', () => {
    const res = evaluateQuotePermission({
      quotePolicy: 'nobody',
      isAuthor: true,
      isBlocked: true,
      viewerFollowsAuthor: false,
    });
    assert.equal(res.canQuote, true);
    assert.equal(res.code, 'allowed');
    assert.equal(res.reason, null);
  });

  it('prioritizes bidirectional block over quote_policy', () => {
    for (const quotePolicy of ['everyone', 'followers', 'nobody'] as const) {
      const res = evaluateQuotePermission({
        quotePolicy,
        isAuthor: false,
        isBlocked: true,
        viewerFollowsAuthor: true,
      });
      assert.equal(res.canQuote, false);
      assert.equal(res.code, 'blocked');
      assert.equal(res.reason, QUOTE_BLOCKED_REASON);
    }
  });

  it('enforces nobody, followers, and everyone rules', () => {
    const nobodyRes = evaluateQuotePermission({
      quotePolicy: 'nobody',
      isAuthor: false,
      isBlocked: false,
      viewerFollowsAuthor: true,
    });
    assert.equal(nobodyRes.canQuote, false);
    assert.equal(nobodyRes.code, 'policy_nobody');
    assert.equal(nobodyRes.reason, QUOTE_POLICY_NOBODY_REASON);

    const followersDenied = evaluateQuotePermission({
      quotePolicy: 'followers',
      isAuthor: false,
      isBlocked: false,
      viewerFollowsAuthor: false,
    });
    assert.equal(followersDenied.canQuote, false);
    assert.equal(followersDenied.code, 'policy_followers');
    assert.equal(followersDenied.reason, QUOTE_POLICY_FOLLOWERS_REASON);

    const followersAllowed = evaluateQuotePermission({
      quotePolicy: 'followers',
      isAuthor: false,
      isBlocked: false,
      viewerFollowsAuthor: true,
    });
    assert.equal(followersAllowed.canQuote, true);
    assert.equal(followersAllowed.code, 'allowed');

    const everyoneAllowed = evaluateQuotePermission({
      quotePolicy: 'everyone',
      isAuthor: false,
      isBlocked: false,
      viewerFollowsAuthor: false,
    });
    assert.equal(everyoneAllowed.canQuote, true);
    assert.equal(everyoneAllowed.code, 'allowed');
  });

  it('buildQuotePermissionStatements skips DB statements for author and anonymous viewers', () => {
    const preparedSql: string[] = [];
    const mockDb = {
      prepare(sql: string) {
        preparedSql.push(sql);
        return {
          bind(...args: unknown[]) {
            return { sql, args };
          },
        };
      },
    } as unknown as D1Database;

    const authorPlan = buildQuotePermissionStatements(mockDb, {
      postAuthorId: 'u_author',
      quotePolicy: 'nobody',
      viewerId: 'u_author',
    });
    assert.equal(authorPlan.statements.length, 0);
    assert.equal(resolveQuotePermissionResults(authorPlan, []).canQuote, true);

    const anonFollowersPlan = buildQuotePermissionStatements(mockDb, {
      postAuthorId: 'u_author',
      quotePolicy: 'followers',
      viewerId: null,
    });
    assert.equal(anonFollowersPlan.statements.length, 0);
    assert.equal(
      resolveQuotePermissionResults(anonFollowersPlan, []).canQuote,
      false,
    );
    assert.equal(
      resolveQuotePermissionResults(anonFollowersPlan, []).code,
      'policy_followers',
    );
    assert.equal(preparedSql.length, 0);

    const followerPlan = buildQuotePermissionStatements(mockDb, {
      postAuthorId: 'u_author',
      quotePolicy: 'followers',
      viewerId: 'u_viewer',
    });
    assert.equal(followerPlan.needBlock, true);
    assert.equal(followerPlan.statements.length, 2);
    const allowed = resolveQuotePermissionResults(followerPlan, [
      { results: [] } as unknown as D1Result,
      { results: [{ ok: 1 }] } as unknown as D1Result,
    ]);
    assert.equal(allowed.canQuote, true);

    // When skipBlockQuery is true, user_blocks statement is omitted and shared isBlocked is respected
    preparedSql.length = 0;
    const sharedEveryonePlan = buildQuotePermissionStatements(mockDb, {
      postAuthorId: 'u_author',
      quotePolicy: 'everyone',
      viewerId: 'u_viewer',
      skipBlockQuery: true,
    });
    assert.equal(sharedEveryonePlan.needBlock, false);
    assert.equal(sharedEveryonePlan.needFollow, false);
    assert.equal(sharedEveryonePlan.statements.length, 0);
    assert.equal(preparedSql.length, 0);

    const sharedBlockedRes = resolveQuotePermissionResults(
      sharedEveryonePlan,
      [],
      { isBlocked: true },
    );
    assert.equal(sharedBlockedRes.canQuote, false);
    assert.equal(sharedBlockedRes.code, 'blocked');
    assert.equal(sharedBlockedRes.reason, QUOTE_BLOCKED_REASON);

    const sharedAllowedRes = resolveQuotePermissionResults(
      sharedEveryonePlan,
      [],
      { isBlocked: false },
    );
    assert.equal(sharedAllowedRes.canQuote, true);
    assert.equal(sharedAllowedRes.code, 'allowed');

    const sharedFollowersPlan = buildQuotePermissionStatements(mockDb, {
      postAuthorId: 'u_author',
      quotePolicy: 'followers',
      viewerId: 'u_viewer',
      skipBlockQuery: true,
    });
    assert.equal(sharedFollowersPlan.needBlock, false);
    assert.equal(sharedFollowersPlan.needFollow, true);
    assert.equal(sharedFollowersPlan.statements.length, 1);
    assert.ok(preparedSql.every((sql) => !sql.includes('user_blocks')));
    assert.ok(preparedSql.some((sql) => sql.includes('user_follows')));

    const sharedFollowersBlocked = resolveQuotePermissionResults(
      sharedFollowersPlan,
      [{ results: [{ ok: 1 }] } as unknown as D1Result],
      { isBlocked: true },
    );
    assert.equal(sharedFollowersBlocked.canQuote, false);
    assert.equal(sharedFollowersBlocked.code, 'blocked');

    const sharedFollowersAllowed = resolveQuotePermissionResults(
      sharedFollowersPlan,
      [{ results: [{ ok: 1 }] } as unknown as D1Result],
      { isBlocked: false },
    );
    assert.equal(sharedFollowersAllowed.canQuote, true);
    assert.equal(sharedFollowersAllowed.code, 'allowed');
  });
});

describe('Post quote_policy and quote detachment API integration tests', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `qpol_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const followerId = `${prefix}_follower`;
  const strangerId = `${prefix}_stranger`;
  const blockedByAuthorId = `${prefix}_blocked_by_author`;
  const blockerOfAuthorId = `${prefix}_blocker_of_author`;

  const authorToken = `${prefix}_author_tok`;
  const followerToken = `${prefix}_follower_tok`;
  const strangerToken = `${prefix}_stranger_tok`;
  const blockedByAuthorToken = `${prefix}_blocked_by_author_tok`;
  const blockerOfAuthorToken = `${prefix}_blocker_of_author_tok`;

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const createdPostIds: string[] = [];

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: authorId, nick: `QAuthor_${prefix.slice(-5)}`, token: authorToken },
      {
        id: followerId,
        nick: `QFollower_${prefix.slice(-5)}`,
        token: followerToken,
      },
      {
        id: strangerId,
        nick: `QStranger_${prefix.slice(-5)}`,
        token: strangerToken,
      },
      {
        id: blockedByAuthorId,
        nick: `QBlocked_${prefix.slice(-5)}`,
        token: blockedByAuthorToken,
      },
      {
        id: blockerOfAuthorId,
        nick: `QBlocker_${prefix.slice(-5)}`,
        token: blockerOfAuthorToken,
      },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          now,
          now,
        )
        .run();

      const tokenHash = await sha256Hex(u.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${u.id}`, u.id, tokenHash, futureExp, now)
        .run();
    }

    // followerId follows authorId
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)`,
      )
      .bind(followerId, authorId, now)
      .run();

    // blockedByAuthorId also follows authorId, but authorId blocked blockedByAuthorId
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)`,
      )
      .bind(blockedByAuthorId, authorId, now)
      .run();
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`,
      )
      .bind(authorId, blockedByAuthorId, now)
      .run();

    // blockerOfAuthorId blocked authorId (reverse direction block)
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`,
      )
      .bind(blockerOfAuthorId, authorId, now)
      .run();
  });

  after(async () => {
    try {
      const userIds = [
        authorId,
        followerId,
        strangerId,
        blockedByAuthorId,
        blockerOfAuthorId,
      ];
      for (const pid of createdPostIds) {
        await db
          .prepare(
            'DELETE FROM detached_quotes WHERE quoted_post_id = ? OR quoting_post_id = ?',
          )
          .bind(pid, pid)
          .run();
        await db
          .prepare('DELETE FROM post_edit_history WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (const uid of userIds) {
        await db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare(
            'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare(
            'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
    } finally {
      await disposeProxy();
    }
  });

  it('rejects invalid quotePolicy on POST /api/posts', async () => {
    const res = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: 'Invalid policy test', quotePolicy: 'invalid_value' },
    });
    assert.equal(res.status, 400);
  });

  it('enforces 3-tier quotePolicy and bidirectional block priority on POST /api/posts', async () => {
    // 1. Create posts with everyone, followers, nobody
    const everyoneRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: `${prefix} everyone post`, quotePolicy: 'everyone' },
    });
    assert.equal(everyoneRes.status, 201);
    const everyonePost = (await everyoneRes.json()) as {
      post: { id: string; quotePolicy: string };
    };
    createdPostIds.push(everyonePost.post.id);
    assert.equal(everyonePost.post.quotePolicy, 'everyone');

    const followersRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: `${prefix} followers post`, quotePolicy: 'followers' },
    });
    assert.equal(followersRes.status, 201);
    const followersPost = (await followersRes.json()) as {
      post: { id: string; quotePolicy: string };
    };
    createdPostIds.push(followersPost.post.id);
    assert.equal(followersPost.post.quotePolicy, 'followers');

    const nobodyRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: `${prefix} nobody post`, quotePolicy: 'nobody' },
    });
    assert.equal(nobodyRes.status, 201);
    const nobodyPost = (await nobodyRes.json()) as {
      post: { id: string; quotePolicy: string };
    };
    createdPostIds.push(nobodyPost.post.id);
    assert.equal(nobodyPost.post.quotePolicy, 'nobody');

    // 2. everyone: stranger allowed, both block directions rejected with 403
    const qStrangerEveryone = await req('/api/posts', {
      method: 'POST',
      token: strangerToken,
      body: {
        content: `${prefix} stranger quotes everyone`,
        quotedPostId: everyonePost.post.id,
      },
    });
    assert.equal(qStrangerEveryone.status, 201);
    const qStrangerEveryoneData = (await qStrangerEveryone.json()) as {
      post: { id: string };
    };
    createdPostIds.push(qStrangerEveryoneData.post.id);

    const qBlockedByAuthor = await req('/api/posts', {
      method: 'POST',
      token: blockedByAuthorToken,
      body: {
        content: `${prefix} blocked user quotes everyone`,
        quotedPostId: everyonePost.post.id,
      },
    });
    assert.equal(qBlockedByAuthor.status, 403);
    const qBlockedByAuthorBody = (await qBlockedByAuthor.json()) as {
      error: string;
    };
    assert.equal(qBlockedByAuthorBody.error, QUOTE_BLOCKED_REASON);

    const qBlockerOfAuthor = await req('/api/posts', {
      method: 'POST',
      token: blockerOfAuthorToken,
      body: {
        content: `${prefix} reverse blocked user quotes everyone`,
        quotedPostId: everyonePost.post.id,
      },
    });
    assert.equal(qBlockerOfAuthor.status, 403);
    const qBlockerOfAuthorBody = (await qBlockerOfAuthor.json()) as {
      error: string;
    };
    assert.equal(qBlockerOfAuthorBody.error, QUOTE_BLOCKED_REASON);

    // 3. followers: follower allowed, stranger rejected, blocked follower rejected with block reason
    const qFollowerAllowed = await req('/api/posts', {
      method: 'POST',
      token: followerToken,
      body: {
        content: `${prefix} follower quotes followers-only`,
        quotedPostId: followersPost.post.id,
      },
    });
    assert.equal(qFollowerAllowed.status, 201);
    createdPostIds.push(
      ((await qFollowerAllowed.json()) as { post: { id: string } }).post.id,
    );

    const qStrangerFollowers = await req('/api/posts', {
      method: 'POST',
      token: strangerToken,
      body: {
        content: `${prefix} stranger quotes followers-only`,
        quotedPostId: followersPost.post.id,
      },
    });
    assert.equal(qStrangerFollowers.status, 403);
    assert.equal(
      ((await qStrangerFollowers.json()) as { error: string }).error,
      QUOTE_POLICY_FOLLOWERS_REASON,
    );

    const qBlockedFollower = await req('/api/posts', {
      method: 'POST',
      token: blockedByAuthorToken,
      body: {
        content: `${prefix} blocked follower quotes followers-only`,
        quotedPostId: followersPost.post.id,
      },
    });
    assert.equal(qBlockedFollower.status, 403);
    assert.equal(
      ((await qBlockedFollower.json()) as { error: string }).error,
      QUOTE_BLOCKED_REASON,
    );

    // 4. nobody: author self-quote allowed, follower rejected, blocked rejected with block reason
    const qAuthorSelf = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `${prefix} author self-quotes nobody`,
        quotedPostId: nobodyPost.post.id,
      },
    });
    assert.equal(qAuthorSelf.status, 201);
    createdPostIds.push(
      ((await qAuthorSelf.json()) as { post: { id: string } }).post.id,
    );

    const qFollowerNobody = await req('/api/posts', {
      method: 'POST',
      token: followerToken,
      body: {
        content: `${prefix} follower quotes nobody`,
        quotedPostId: nobodyPost.post.id,
      },
    });
    assert.equal(qFollowerNobody.status, 403);
    assert.equal(
      ((await qFollowerNobody.json()) as { error: string }).error,
      QUOTE_POLICY_NOBODY_REASON,
    );

    const qBlockedNobody = await req('/api/posts', {
      method: 'POST',
      token: blockedByAuthorToken,
      body: {
        content: `${prefix} blocked quotes nobody`,
        quotedPostId: nobodyPost.post.id,
      },
    });
    assert.equal(qBlockedNobody.status, 403);
    assert.equal(
      ((await qBlockedNobody.json()) as { error: string }).error,
      QUOTE_BLOCKED_REASON,
    );

    // 5. Stacking with visibility='followers'
    const visFollowersRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `${prefix} followers visibility post`,
        visibility: 'followers',
        quotePolicy: 'everyone',
      },
    });
    assert.equal(visFollowersRes.status, 201);
    const visFollowersPost = (await visFollowersRes.json()) as {
      post: { id: string };
    };
    createdPostIds.push(visFollowersPost.post.id);

    const qStrangerInvisible = await req('/api/posts', {
      method: 'POST',
      token: strangerToken,
      body: {
        content: `${prefix} stranger tries to quote followers-visible post`,
        quotedPostId: visFollowersPost.post.id,
      },
    });
    assert.equal(qStrangerInvisible.status, 404);
  });

  it('enforces quotePolicy and block checks on POST /api/posts/threads', async () => {
    const nobodyRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `${prefix} thread target nobody`,
        quotePolicy: 'nobody',
      },
    });
    assert.equal(nobodyRes.status, 201);
    const nobodyId = ((await nobodyRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(nobodyId);

    const deniedThread = await req('/api/posts/threads', {
      method: 'POST',
      token: followerToken,
      body: {
        posts: [
          { content: `${prefix} thread 1`, quotedPostId: nobodyId },
          { content: `${prefix} thread 2` },
        ],
      },
    });
    assert.equal(deniedThread.status, 403);
    assert.equal(
      ((await deniedThread.json()) as { error: string }).error,
      QUOTE_POLICY_NOBODY_REASON,
    );

    const allowedThread = await req('/api/posts/threads', {
      method: 'POST',
      token: authorToken,
      body: {
        posts: [
          { content: `${prefix} self thread 1`, quotedPostId: nobodyId },
          { content: `${prefix} self thread 2` },
        ],
        quotePolicy: 'followers',
      },
    });
    assert.equal(allowedThread.status, 201);
    const threadData = (await allowedThread.json()) as {
      posts: Array<{ id: string; quotePolicy: string }>;
    };
    assert.equal(threadData.posts.length, 2);
    for (const tp of threadData.posts) {
      createdPostIds.push(tp.id);
      assert.equal(tp.quotePolicy, 'followers');
    }
  });

  it('PATCH /api/posts/:id updates quotePolicy only without writing edit history or editedAt', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `${prefix} policy only edit target`,
        quotePolicy: 'everyone',
      },
    });
    assert.equal(createRes.status, 201);
    const postId = ((await createRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(postId);

    // Policy-only PATCH
    const patchPolicyRes = await req(`/api/posts/${postId}`, {
      method: 'PATCH',
      token: authorToken,
      body: { quotePolicy: 'nobody' },
    });
    assert.equal(patchPolicyRes.status, 200);
    const patchPolicyBody = (await patchPolicyRes.json()) as {
      post: { quotePolicy: string; editedAt: string | null };
    };
    assert.equal(patchPolicyBody.post.quotePolicy, 'nobody');
    assert.equal(patchPolicyBody.post.editedAt, null);

    const historyCountAfterPolicyOnly = await db
      .prepare(
        'SELECT COUNT(*) as cnt FROM post_edit_history WHERE post_id = ?',
      )
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(Number(historyCountAfterPolicyOnly?.cnt ?? 0), 0);

    // Content + policy PATCH should record edit history and set editedAt
    const patchContentRes = await req(`/api/posts/${postId}`, {
      method: 'PATCH',
      token: authorToken,
      body: {
        content: `${prefix} updated content with policy`,
        quotePolicy: 'followers',
      },
    });
    assert.equal(patchContentRes.status, 200);
    const patchContentBody = (await patchContentRes.json()) as {
      post: { quotePolicy: string; editedAt: string | null };
    };
    assert.equal(patchContentBody.post.quotePolicy, 'followers');
    assert.ok(patchContentBody.post.editedAt);

    const historyCountAfterContentEdit = await db
      .prepare(
        'SELECT COUNT(*) as cnt FROM post_edit_history WHERE post_id = ?',
      )
      .bind(postId)
      .first<{ cnt: number }>();
    assert.equal(Number(historyCountAfterContentEdit?.cnt ?? 0), 1);
  });

  it('supports original-author-only quote detachment/restoration and batch feed/detail hydration', async () => {
    const origRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `${prefix} original post for detach`,
        quotePolicy: 'everyone',
      },
    });
    assert.equal(origRes.status, 201);
    const origId = ((await origRes.json()) as { post: { id: string } }).post.id;
    createdPostIds.push(origId);

    const quoteRes = await req('/api/posts', {
      method: 'POST',
      token: strangerToken,
      body: {
        content: `${prefix} stranger quoting original`,
        quotedPostId: origId,
      },
    });
    assert.equal(quoteRes.status, 201);
    const quotingId = ((await quoteRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(quotingId);

    // Unauthenticated detach -> 401
    const unauthDetach = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'POST' },
    );
    assert.equal(unauthDetach.status, 401);

    // Non-original author (quoting post author & follower) -> 403
    const quotingAuthorDetach = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'POST', token: strangerToken },
    );
    assert.equal(quotingAuthorDetach.status, 403);

    const followerDetach = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'POST', token: followerToken },
    );
    assert.equal(followerDetach.status, 403);

    // Original author detaches -> 200
    const detachRes = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'POST', token: authorToken },
    );
    assert.equal(detachRes.status, 200);
    const detachBody = (await detachRes.json()) as {
      ok: boolean;
      detached: boolean;
      quotedPostId: string;
      quotingPostId: string;
    };
    assert.equal(detachBody.ok, true);
    assert.equal(detachBody.detached, true);
    assert.equal(detachBody.quotedPostId, origId);
    assert.equal(detachBody.quotingPostId, quotingId);

    // Idempotent second detach -> 200
    const detachAgainRes = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'POST', token: authorToken },
    );
    assert.equal(detachAgainRes.status, 200);

    // Feed batch hydration returns detached placeholder
    const feedRes = await req(
      `/api/posts?q=${encodeURIComponent(`${prefix} stranger quoting original`)}`,
      {
        token: strangerToken,
      },
    );
    assert.equal(feedRes.status, 200);
    const feedBody = (await feedRes.json()) as {
      posts: Array<{
        id: string;
        quotedPost: {
          id: string;
          unavailable: boolean;
          detached?: boolean;
          content: string;
          author: unknown;
        } | null;
      }>;
    };
    const hydratedQuoting = feedBody.posts.find((p) => p.id === quotingId);
    assert.ok(hydratedQuoting, 'quoting post should appear in feed');
    assert.equal(hydratedQuoting.quotedPost?.id, origId);
    assert.equal(hydratedQuoting.quotedPost?.unavailable, true);
    assert.equal(hydratedQuoting.quotedPost?.detached, true);
    assert.equal(hydratedQuoting.quotedPost?.content, '');
    assert.equal(hydratedQuoting.quotedPost?.author, null);

    // Detail endpoint also returns detached placeholder
    const detailRes = await req(`/api/posts/${quotingId}`, {
      token: strangerToken,
    });
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      post: {
        quotedPost: {
          id: string;
          unavailable: boolean;
          detached?: boolean;
          author: unknown;
        } | null;
      };
    };
    assert.equal(detailBody.post.quotedPost?.id, origId);
    assert.equal(detailBody.post.quotedPost?.unavailable, true);
    assert.equal(detailBody.post.quotedPost?.detached, true);
    assert.equal(detailBody.post.quotedPost?.author, null);

    // Non-original author cannot restore -> 403
    const forbiddenRestore = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'DELETE', token: strangerToken },
    );
    assert.equal(forbiddenRestore.status, 403);

    // Original author restores -> 200
    const restoreRes = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'DELETE', token: authorToken },
    );
    assert.equal(restoreRes.status, 200);
    const restoreBody = (await restoreRes.json()) as {
      ok: boolean;
      detached: boolean;
      quotedPostId: string;
      quotingPostId: string;
    };
    assert.equal(restoreBody.ok, true);
    assert.equal(restoreBody.detached, false);
    assert.equal(restoreBody.quotedPostId, origId);
    assert.equal(restoreBody.quotingPostId, quotingId);

    // Detail endpoint now restores full quotedPost
    const detailRestoredRes = await req(`/api/posts/${quotingId}`, {
      token: strangerToken,
    });
    assert.equal(detailRestoredRes.status, 200);
    const detailRestored = (await detailRestoredRes.json()) as {
      post: {
        quotedPost: {
          id: string;
          unavailable: boolean;
          detached?: boolean;
          content: string;
          author: { id: string } | null;
        } | null;
      };
    };
    assert.equal(detailRestored.post.quotedPost?.id, origId);
    assert.equal(detailRestored.post.quotedPost?.unavailable, false);
    assert.equal(Boolean(detailRestored.post.quotedPost?.detached), false);
    assert.equal(
      detailRestored.post.quotedPost?.content,
      `${prefix} original post for detach`,
    );
    assert.equal(detailRestored.post.quotedPost?.author?.id, authorId);
  });

  it('serializes canQuote and quoteDisabledReason accurately in feed and detail views', async () => {
    const followersRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `${prefix} serialization check followers`,
        quotePolicy: 'followers',
      },
    });
    assert.equal(followersRes.status, 201);
    const postId = ((await followersRes.json()) as { post: { id: string } })
      .post.id;
    createdPostIds.push(postId);

    // Author sees canQuote: true
    const authorDetail = (await (
      await req(`/api/posts/${postId}`, { token: authorToken })
    ).json()) as {
      post: { canQuote?: boolean; quoteDisabledReason?: string | null };
    };
    assert.equal(authorDetail.post.canQuote, true);
    assert.equal(authorDetail.post.quoteDisabledReason, null);

    // Follower sees canQuote: true
    const followerDetail = (await (
      await req(`/api/posts/${postId}`, { token: followerToken })
    ).json()) as {
      post: { canQuote?: boolean; quoteDisabledReason?: string | null };
    };
    assert.equal(followerDetail.post.canQuote, true);
    assert.equal(followerDetail.post.quoteDisabledReason, null);

    // Stranger sees canQuote: false with followers reason
    const strangerDetail = (await (
      await req(`/api/posts/${postId}`, { token: strangerToken })
    ).json()) as {
      post: { canQuote?: boolean; quoteDisabledReason?: string | null };
    };
    assert.equal(strangerDetail.post.canQuote, false);
    assert.equal(
      strangerDetail.post.quoteDisabledReason,
      QUOTE_POLICY_FOLLOWERS_REASON,
    );

    // Blocked follower sees canQuote: false with block reason
    const blockedDetail = (await (
      await req(`/api/posts/${postId}`, { token: blockedByAuthorToken })
    ).json()) as {
      post: { canQuote?: boolean; quoteDisabledReason?: string | null };
    };
    assert.equal(blockedDetail.post.canQuote, false);
    assert.equal(blockedDetail.post.quoteDisabledReason, QUOTE_BLOCKED_REASON);
  });

  it('propagates canRestore only to original author without polluting public cache, and returns quotedPost on restore', async () => {
    const origContent = `${prefix} original post for inline restore`;
    const origRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: origContent,
        quotePolicy: 'everyone',
      },
    });
    assert.equal(origRes.status, 201);
    const origId = ((await origRes.json()) as { post: { id: string } }).post.id;
    createdPostIds.push(origId);

    const quoteRes = await req('/api/posts', {
      method: 'POST',
      token: strangerToken,
      body: {
        content: `${prefix} quoting post for inline restore`,
        quotedPostId: origId,
      },
    });
    assert.equal(quoteRes.status, 201);
    const quotingId = ((await quoteRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(quotingId);

    const detachRes = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'POST', token: authorToken },
    );
    assert.equal(detachRes.status, 200);

    type QuotedSummaryShape = {
      id: string;
      unavailable: boolean;
      detached?: boolean;
      canRestore?: boolean;
      content: string;
      author: { id: string; nickname: string } | null;
    } | null;

    // 1. Original author sees canRestore: true in feed (list mode) and detail (full mode)
    const authorFeedRes = await req(
      '/api/posts?sort=latest&limit=20&offset=0',
      {
        token: authorToken,
      },
    );
    assert.equal(authorFeedRes.status, 200);
    const authorFeed = (await authorFeedRes.json()) as {
      posts: Array<{ id: string; quotedPost: QuotedSummaryShape }>;
    };
    const authorFeedItem = authorFeed.posts.find((p) => p.id === quotingId);
    assert.ok(authorFeedItem, 'quoting post should appear in author feed');
    assert.equal(authorFeedItem.quotedPost?.unavailable, true);
    assert.equal(authorFeedItem.quotedPost?.detached, true);
    assert.equal(authorFeedItem.quotedPost?.canRestore, true);

    const authorDetailRes = await req(`/api/posts/${quotingId}`, {
      token: authorToken,
    });
    assert.equal(authorDetailRes.status, 200);
    const authorDetail = (await authorDetailRes.json()) as {
      post: { quotedPost: QuotedSummaryShape };
    };
    assert.equal(authorDetail.post.quotedPost?.unavailable, true);
    assert.equal(authorDetail.post.quotedPost?.detached, true);
    assert.equal(authorDetail.post.quotedPost?.canRestore, true);

    // 2. Unauthenticated viewer (public cache miss + hit) NEVER sees canRestore: true
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const anonFeedRes = await req('/api/posts?sort=latest&limit=20&offset=0');
      assert.equal(anonFeedRes.status, 200);
      const anonFeed = (await anonFeedRes.json()) as {
        posts: Array<{ id: string; quotedPost: QuotedSummaryShape }>;
      };
      const anonFeedItem = anonFeed.posts.find((p) => p.id === quotingId);
      assert.ok(anonFeedItem, 'quoting post should appear in public feed');
      assert.equal(anonFeedItem.quotedPost?.unavailable, true);
      assert.equal(anonFeedItem.quotedPost?.detached, true);
      assert.equal(anonFeedItem.quotedPost?.canRestore, undefined);
    }

    const anonDetailRes = await req(`/api/posts/${quotingId}`);
    assert.equal(anonDetailRes.status, 200);
    const anonDetail = (await anonDetailRes.json()) as {
      post: { quotedPost: QuotedSummaryShape };
    };
    assert.equal(anonDetail.post.quotedPost?.detached, true);
    assert.equal(anonDetail.post.quotedPost?.canRestore, undefined);

    // 3. Quoting post author & another user (follower) NEVER see canRestore: true
    for (const otherToken of [strangerToken, followerToken]) {
      const otherFeedRes = await req(
        `/api/posts?q=${encodeURIComponent(`${prefix} quoting post for inline restore`)}`,
        { token: otherToken },
      );
      assert.equal(otherFeedRes.status, 200);
      const otherFeed = (await otherFeedRes.json()) as {
        posts: Array<{ id: string; quotedPost: QuotedSummaryShape }>;
      };
      const otherItem = otherFeed.posts.find((p) => p.id === quotingId);
      assert.ok(otherItem);
      assert.equal(otherItem.quotedPost?.detached, true);
      assert.equal(otherItem.quotedPost?.canRestore, undefined);

      const otherDetailRes = await req(`/api/posts/${quotingId}`, {
        token: otherToken,
      });
      assert.equal(otherDetailRes.status, 200);
      const otherDetail = (await otherDetailRes.json()) as {
        post: { quotedPost: QuotedSummaryShape };
      };
      assert.equal(otherDetail.post.quotedPost?.detached, true);
      assert.equal(otherDetail.post.quotedPost?.canRestore, undefined);
    }

    // 4. DELETE restore returns freshly serialized quotedPost summary
    const restoreRes = await req(
      `/api/posts/${origId}/quotes/${quotingId}/detach`,
      { method: 'DELETE', token: authorToken },
    );
    assert.equal(restoreRes.status, 200);
    const restoreBody = (await restoreRes.json()) as {
      ok: boolean;
      detached: boolean;
      quotedPostId: string;
      quotingPostId: string;
      quotedPost?: QuotedSummaryShape;
    };
    assert.equal(restoreBody.ok, true);
    assert.equal(restoreBody.detached, false);
    assert.equal(restoreBody.quotedPostId, origId);
    assert.equal(restoreBody.quotingPostId, quotingId);
    assert.ok(
      restoreBody.quotedPost,
      'restore response should include quotedPost',
    );
    assert.equal(restoreBody.quotedPost.id, origId);
    assert.equal(restoreBody.quotedPost.unavailable, false);
    assert.equal(restoreBody.quotedPost.content, origContent);
    assert.equal(restoreBody.quotedPost.author?.id, authorId);
  });
});
