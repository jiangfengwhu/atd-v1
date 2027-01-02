import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { ADMIN_SESSION_COOKIE, USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildReplyPermissionStatements,
  deriveLegacyReplyPolicy,
  evaluateReplyPermission,
  hydrateReplyRulesForViewer,
  isValidReplyPolicy,
  MAX_REPLY_LIST_RULES,
  normalizeReplyPolicy,
  REPLY_BLOCKED_REASON,
  REPLY_POLICY_FOLLOWING_REASON,
  REPLY_POLICY_MENTIONED_REASON,
  REPLY_POLICY_NONE_REASON,
  removeListFromReplyRules,
  removeListFromReplyRulesJson,
  resolveReplyPermissionResults,
  validateReplyRulesInput,
} from '../src/lib/reply-policy';
import { listRoutes } from '../src/routes/lists';
import { postRoutes } from '../src/routes/posts';
import { scheduledPostRoutes } from '../src/routes/scheduled-posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/lists', listRoutes);
app.route('/api/users', userRoutes);
app.route('/api/scheduled-posts', scheduledPostRoutes);

describe('reply-policy pure evaluation unit tests', () => {
  it('validates and normalizes reply policies', () => {
    assert.equal(isValidReplyPolicy('everyone'), true);
    assert.equal(isValidReplyPolicy('following'), true);
    assert.equal(isValidReplyPolicy('mentioned'), true);
    assert.equal(isValidReplyPolicy('none'), true);
    assert.equal(isValidReplyPolicy('invalid'), false);
    assert.equal(isValidReplyPolicy(null), false);
    assert.equal(normalizeReplyPolicy('following'), 'following');
    assert.equal(normalizeReplyPolicy('invalid'), 'everyone');
    assert.equal(normalizeReplyPolicy(undefined), 'everyone');
  });

  it('always exempts post author and official ticket operations', () => {
    const authorRes = evaluateReplyPermission({
      replyPolicy: 'none',
      isAuthor: true,
      isOfficialExempt: false,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
    assert.equal(authorRes.canReply, true);
    assert.equal(authorRes.code, 'allowed');

    const officialRes = evaluateReplyPermission({
      replyPolicy: 'none',
      isAuthor: false,
      isOfficialExempt: true,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
    assert.equal(officialRes.canReply, true);
    assert.equal(officialRes.code, 'allowed');
  });

  it('prioritizes bidirectional block over reply_policy', () => {
    const res = evaluateReplyPermission({
      replyPolicy: 'following',
      isAuthor: false,
      isOfficialExempt: false,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
    assert.equal(res.canReply, false);
    assert.equal(res.code, 'blocked');
    assert.equal(res.reason, REPLY_BLOCKED_REASON);
  });

  it('enforces none, following, mentioned, and everyone rules', () => {
    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'none',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: true,
        viewerIsMentioned: true,
      }).reason,
      REPLY_POLICY_NONE_REASON,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'following',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerIsMentioned: true,
      }).reason,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'following',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: true,
        viewerIsMentioned: false,
      }).canReply,
      true,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'mentioned',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: true,
        viewerIsMentioned: false,
      }).reason,
      REPLY_POLICY_MENTIONED_REASON,
    );

    assert.equal(
      evaluateReplyPermission({
        replyPolicy: 'mentioned',
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerIsMentioned: true,
      }).canReply,
      true,
    );
  });

  it('buildReplyPermissionStatements skips DB statements for author, official, and anonymous viewers', () => {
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

    const authorPlan = buildReplyPermissionStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      replyPolicy: 'none',
      viewerId: 'u_author',
    });
    assert.equal(authorPlan.statements.length, 0);
    assert.equal(resolveReplyPermissionResults(authorPlan, []).canReply, true);

    const officialPlan = buildReplyPermissionStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      replyPolicy: 'none',
      viewerId: 'u_other',
      isOfficialExempt: true,
    });
    assert.equal(officialPlan.statements.length, 0);
    assert.equal(
      resolveReplyPermissionResults(officialPlan, []).canReply,
      true,
    );

    const anonPlan = buildReplyPermissionStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      replyPolicy: 'following',
      viewerId: null,
    });
    assert.equal(anonPlan.statements.length, 0);
    assert.equal(resolveReplyPermissionResults(anonPlan, []).canReply, false);
    assert.equal(
      resolveReplyPermissionResults(anonPlan, []).code,
      'policy_following',
    );
    assert.equal(preparedSql.length, 0);
  });

  it('buildReplyPermissionStatements reuses knownViewerIsMentioned to skip duplicate post_mentions query while preserving block priority', () => {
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

    const knownMentionedPlan = buildReplyPermissionStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      replyPolicy: 'mentioned',
      viewerId: 'u_viewer',
      knownViewerIsMentioned: true,
    });
    // Only user_blocks statement should be emitted (no post_mentions lookup)
    assert.equal(knownMentionedPlan.statements.length, 1);
    assert.equal(knownMentionedPlan.needMention, false);
    assert.ok(preparedSql.every((sql) => !sql.includes('post_mentions')));

    const allowedRes = resolveReplyPermissionResults(knownMentionedPlan, [
      { results: [] } as unknown as D1Result,
    ]);
    assert.equal(allowedRes.canReply, true);
    assert.equal(allowedRes.code, 'allowed');

    // Bidirectional block still takes precedence even when knownViewerIsMentioned is true
    const blockedRes = resolveReplyPermissionResults(knownMentionedPlan, [
      { results: [{ ok: 1 }] } as unknown as D1Result,
    ]);
    assert.equal(blockedRes.canReply, false);
    assert.equal(blockedRes.code, 'blocked');
    assert.equal(blockedRes.reason, REPLY_BLOCKED_REASON);

    // Without knownViewerIsMentioned, post_mentions query IS emitted
    preparedSql.length = 0;
    const fallbackPlan = buildReplyPermissionStatements(mockDb, {
      postId: 'p1',
      postAuthorId: 'u_author',
      replyPolicy: 'mentioned',
      viewerId: 'u_viewer',
    });
    assert.equal(fallbackPlan.statements.length, 2);
    assert.equal(fallbackPlan.needMention, true);
    assert.ok(preparedSql.some((sql) => sql.includes('post_mentions')));
  });
});

describe('Post reply_policy API enforcement and serialization', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `rpol_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const followedId = `${prefix}_followed`;
  const mentionedId = `${prefix}_mentioned`;
  const strangerId = `${prefix}_stranger`;
  const blockedFollowedId = `${prefix}_blocked`;

  const authorToken = `${prefix}_author_tok`;
  const followedToken = `${prefix}_followed_tok`;
  const mentionedToken = `${prefix}_mentioned_tok`;
  const strangerToken = `${prefix}_stranger_tok`;
  const blockedToken = `${prefix}_blocked_tok`;
  const adminToken = `${prefix}_admin_tok`;

  const mentionedNick = `Mentioned_${prefix.slice(-5)}`;
  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const createdPostIds: string[] = [];

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      adminToken?: string;
      body?: unknown;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    const cookies: string[] = [];
    if (options.token) {
      cookies.push(`${USER_SESSION_COOKIE}=${options.token}`);
    }
    if (options.adminToken) {
      cookies.push(`${ADMIN_SESSION_COOKIE}=${options.adminToken}`);
    }
    if (cookies.length > 0) {
      headers.Cookie = cookies.join('; ');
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
      { id: authorId, nick: `Author_${prefix.slice(-5)}`, token: authorToken },
      {
        id: followedId,
        nick: `Followed_${prefix.slice(-5)}`,
        token: followedToken,
      },
      { id: mentionedId, nick: mentionedNick, token: mentionedToken },
      {
        id: strangerId,
        nick: `Stranger_${prefix.slice(-5)}`,
        token: strangerToken,
      },
      {
        id: blockedFollowedId,
        nick: `Blocked_${prefix.slice(-5)}`,
        token: blockedToken,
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
        .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, now)
        .run();
    }

    // Create admin session for official ticket transition test
    const adminHash = await sha256Hex(adminToken);
    await db
      .prepare(
        `INSERT INTO admin_sessions (id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), adminHash, futureExp, now)
      .run();

    // Ensure admin_config is configured (non-default password) when running standalone on a fresh DB
    await db
      .prepare(
        `INSERT INTO admin_config (id, password_hash, is_default_password, updated_at)
         VALUES (1, 'test_configured_hash', 0, ?)
         ON CONFLICT(id) DO UPDATE SET
           password_hash = CASE WHEN password_hash IS NULL OR password_hash = '' THEN 'test_configured_hash' ELSE password_hash END,
           is_default_password = 0`,
      )
      .bind(now)
      .run();

    // Author follows followedId and blockedFollowedId
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?)`,
      )
      .bind(authorId, followedId, now, authorId, blockedFollowedId, now)
      .run();

    // Author blocks blockedFollowedId
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(authorId, blockedFollowedId, now)
      .run();
  });

  after(async () => {
    try {
      for (const pid of createdPostIds) {
        await db
          .prepare('DELETE FROM comment_ticket_events WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM feedback_tickets WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM comment_replies WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM comment_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM comments WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_mentions WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_tags WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_metrics WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM notifications WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      const allIds = [
        authorId,
        followedId,
        mentionedId,
        strangerId,
        blockedFollowedId,
      ];
      const ph = allIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
        )
        .bind(...allIds, ...allIds)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...allIds, ...allIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
        .bind(...allIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...allIds)
        .run();
      const adminHash = await sha256Hex(adminToken);
      await db
        .prepare('DELETE FROM admin_sessions WHERE token_hash = ?')
        .bind(adminHash)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('defaults replyPolicy to everyone and rejects invalid replyPolicy with 400', async () => {
    const badRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '非法策略测试', replyPolicy: 'vip_only' },
    });
    assert.equal(badRes.status, 400);

    const okRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '默认策略动态' },
    });
    assert.equal(okRes.status, 201);
    const okData = (await okRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(okData.post.id);
    assert.equal(okData.post.replyPolicy, 'everyone');
  });

  it('enforces following policy for comments and replies, with block priority', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '仅关注者可评论测试', replyPolicy: 'following' },
    });
    assert.equal(createRes.status, 201);
    const { post } = (await createRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(post.id);
    assert.equal(post.replyPolicy, 'following');

    // Detail endpoint reflects per-viewer permission
    const strangerDetail = (await (
      await req(`/api/posts/${post.id}`, { token: strangerToken })
    ).json()) as {
      post: {
        replyPolicy: string;
        canReply: boolean;
        replyDisabledReason: string | null;
      };
    };
    assert.equal(strangerDetail.post.replyPolicy, 'following');
    assert.equal(strangerDetail.post.canReply, false);
    assert.equal(
      strangerDetail.post.replyDisabledReason,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    const followedDetail = (await (
      await req(`/api/posts/${post.id}`, { token: followedToken })
    ).json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(followedDetail.post.canReply, true);
    assert.equal(followedDetail.post.replyDisabledReason, null);

    // Blocked user gets block reason even though author follows them
    const blockedDetail = (await (
      await req(`/api/posts/${post.id}`, { token: blockedToken })
    ).json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(blockedDetail.post.canReply, false);
    assert.equal(blockedDetail.post.replyDisabledReason, REPLY_BLOCKED_REASON);

    // Stranger cannot comment
    const strangerComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: strangerToken,
      body: { content: '陌生人尝试评论' },
    });
    assert.equal(strangerComment.status, 403);
    assert.equal(
      ((await strangerComment.json()) as { error: string }).error,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    // Blocked user gets blocked error
    const blockedComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: blockedToken,
      body: { content: '拉黑用户尝试评论' },
    });
    assert.equal(blockedComment.status, 403);
    assert.equal(
      ((await blockedComment.json()) as { error: string }).error,
      REPLY_BLOCKED_REASON,
    );

    // Followed user CAN comment
    const followedComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '被作者关注的用户评论成功' },
    });
    assert.equal(followedComment.status, 201);
    const { comment } = (await followedComment.json()) as {
      comment: { id: string };
    };

    // Stranger cannot reply to that comment
    const strangerReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: strangerToken,
        body: { content: '陌生人尝试回复' },
      },
    );
    assert.equal(strangerReply.status, 403);
    assert.equal(
      ((await strangerReply.json()) as { error: string }).error,
      REPLY_POLICY_FOLLOWING_REASON,
    );

    // Followed user CAN reply
    const followedReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: followedToken,
        body: { content: '被作者关注的用户回复成功' },
      },
    );
    assert.equal(followedReply.status, 201);
  });

  it('enforces mentioned policy using persisted post_mentions', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `仅被提及者可评论 @${mentionedNick} 请查看`,
        replyPolicy: 'mentioned',
      },
    });
    assert.equal(createRes.status, 201);
    const { post } = (await createRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(post.id);
    assert.equal(post.replyPolicy, 'mentioned');

    // Followed user who is NOT mentioned is blocked by mentioned policy
    const followedAttempt = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '未提及但已关注尝试评论' },
    });
    assert.equal(followedAttempt.status, 403);
    assert.equal(
      ((await followedAttempt.json()) as { error: string }).error,
      REPLY_POLICY_MENTIONED_REASON,
    );

    // Mentioned user CAN comment and reply
    const mentionedComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: mentionedToken,
      body: { content: '被提及用户评论成功' },
    });
    assert.equal(mentionedComment.status, 201);
    const { comment } = (await mentionedComment.json()) as {
      comment: { id: string };
    };

    const mentionedReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: mentionedToken,
        body: { content: '被提及用户回复成功' },
      },
    );
    assert.equal(mentionedReply.status, 201);

    // Non-mentioned user cannot reply
    const strangerReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: strangerToken,
        body: { content: '未提及用户回复' },
      },
    );
    assert.equal(strangerReply.status, 403);
    assert.equal(
      ((await strangerReply.json()) as { error: string }).error,
      REPLY_POLICY_MENTIONED_REASON,
    );
  });

  it('enforces none policy while exempting post author and official feedback ticket operations', async () => {
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: '关闭评论的反馈动态 @官方反馈 请关注',
        replyPolicy: 'none',
      },
    });
    assert.equal(createRes.status, 201);
    const { post } = (await createRes.json()) as {
      post: { id: string; replyPolicy: string };
    };
    createdPostIds.push(post.id);
    assert.equal(post.replyPolicy, 'none');

    // Followed user cannot comment
    const followedAttempt = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '尝试评论已关闭评论区的动态' },
    });
    assert.equal(followedAttempt.status, 403);
    assert.equal(
      ((await followedAttempt.json()) as { error: string }).error,
      REPLY_POLICY_NONE_REASON,
    );

    // Author CAN comment and reply on their own post
    const authorComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      token: authorToken,
      body: { content: '作者补充说明' },
    });
    assert.equal(authorComment.status, 201);
    const { comment } = (await authorComment.json()) as {
      comment: { id: string };
    };

    const authorReply = await req(
      `/api/posts/${post.id}/comments/${comment.id}/replies`,
      {
        method: 'POST',
        token: authorToken,
        body: { content: '作者二级补充' },
      },
    );
    assert.equal(authorReply.status, 201);

    // Official admin ticket transition (actAsOfficial) is exempt from reply_policy='none'
    const officialComment = await req(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      adminToken,
      body: {
        content: '官方已确认该反馈并排期处理',
        ticketStatus: 'confirmed',
      },
    });
    assert.equal(officialComment.status, 201);

    // Author detail view reports canReply=true, anonymous reports canReply=false
    const authorDetail = (await (
      await req(`/api/posts/${post.id}`, { token: authorToken })
    ).json()) as { post: { canReply: boolean } };
    assert.equal(authorDetail.post.canReply, true);

    const anonDetail = (await (await req(`/api/posts/${post.id}`)).json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(anonDetail.post.canReply, false);
    assert.equal(anonDetail.post.replyDisabledReason, REPLY_POLICY_NONE_REASON);
  });

  it('GET /api/posts/:id merges quotedPost, comment hydration, and replyPermission into <= 3 D1 round-trips (<= 2 when empty)', async () => {
    interface CallStats {
      roundTrips: number;
      batchCalls: number;
      singleCalls: number;
      prepareCalls: number;
      preparedSql: string[];
    }

    function wrapDb(raw: D1Database, stats: CallStats): D1Database {
      function wrapStmt(stmt: D1PreparedStatement): D1PreparedStatement {
        return new Proxy(stmt, {
          get(target, prop, receiver) {
            if (prop === 'bind') {
              return (...values: unknown[]) => wrapStmt(target.bind(...values));
            }
            if (
              prop === 'first' ||
              prop === 'all' ||
              prop === 'run' ||
              prop === 'raw'
            ) {
              return (...args: unknown[]) => {
                stats.roundTrips += 1;
                stats.singleCalls += 1;
                return (target[prop] as (...a: unknown[]) => unknown)(...args);
              };
            }
            if (prop === '__raw') return target;
            const val = Reflect.get(target, prop, receiver);
            return typeof val === 'function' ? val.bind(target) : val;
          },
        });
      }

      return new Proxy(raw, {
        get(target, prop, receiver) {
          if (prop === 'prepare') {
            return (sql: string) => {
              stats.prepareCalls += 1;
              stats.preparedSql.push(sql);
              return wrapStmt(target.prepare(sql));
            };
          }
          if (prop === 'batch') {
            return <T = unknown>(stmts: D1PreparedStatement[]) => {
              stats.roundTrips += 1;
              stats.batchCalls += 1;
              const unwrapped = stmts.map(
                (s) =>
                  (s as unknown as { __raw?: D1PreparedStatement }).__raw ?? s,
              );
              return target.batch<T>(unwrapped);
            };
          }
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    }

    async function reqWithStats(
      pathname: string,
      token?: string,
    ): Promise<{ res: Response; stats: CallStats }> {
      const stats: CallStats = {
        roundTrips: 0,
        batchCalls: 0,
        singleCalls: 0,
        prepareCalls: 0,
        preparedSql: [],
      };
      const headers: Record<string, string> = {};
      if (token) {
        headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
      }
      const res = await app.fetch(
        new Request(`http://localhost${pathname}`, { headers }),
        { DB: wrapDb(db, stats) },
      );
      return { res, stats };
    }

    // 1. Bare post (no quotedPost, no comments)
    const bareRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '无引用无评论测试动态', replyPolicy: 'everyone' },
    });
    assert.equal(bareRes.status, 201);
    const barePostId = ((await bareRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(barePostId);

    // Anonymous viewer on bare post -> 1 D1 round-trip (<= 2), 1 batch call
    const anonBare = await reqWithStats(`/api/posts/${barePostId}`);
    assert.equal(anonBare.res.status, 200);
    assert.ok(
      anonBare.stats.roundTrips <= 2,
      `Expected <= 2 round-trips for anon bare post, got ${anonBare.stats.roundTrips}`,
    );
    assert.equal(anonBare.stats.batchCalls, 1);

    // Author on bare post -> 2 D1 round-trips (session + main batch, follow-up batch skipped)
    const authorBare = await reqWithStats(
      `/api/posts/${barePostId}`,
      authorToken,
    );
    assert.equal(authorBare.res.status, 200);
    assert.equal(authorBare.stats.roundTrips, 2);
    assert.equal(authorBare.stats.batchCalls, 1);

    // 2. Complex post with quotedPost + mentioned replyPolicy + comment + reply
    const richRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: `带引用与提及策略 @${mentionedNick} 请看`,
        quotedPostId: barePostId,
        replyPolicy: 'mentioned',
      },
    });
    assert.equal(richRes.status, 201);
    const richPostId = ((await richRes.json()) as { post: { id: string } }).post
      .id;
    createdPostIds.push(richPostId);

    const cmRes = await req(`/api/posts/${richPostId}/comments`, {
      method: 'POST',
      token: mentionedToken,
      body: { content: '被提及用户的评论' },
    });
    assert.equal(cmRes.status, 201);
    const cmId = ((await cmRes.json()) as { comment: { id: string } }).comment
      .id;

    const repRes = await req(
      `/api/posts/${richPostId}/comments/${cmId}/replies`,
      {
        method: 'POST',
        token: authorToken,
        body: { content: '作者的回复' },
      },
    );
    assert.equal(repRes.status, 201);

    // Logged-in non-author (mentioned user) on rich post -> <= 3 D1 round-trips
    const mentionedRich = await reqWithStats(
      `/api/posts/${richPostId}`,
      mentionedToken,
    );
    assert.equal(mentionedRich.res.status, 200);
    assert.ok(
      mentionedRich.stats.roundTrips <= 3,
      `Expected <= 3 round-trips for auth non-author rich post, got ${mentionedRich.stats.roundTrips}`,
    );
    assert.equal(mentionedRich.stats.batchCalls, 2);
    // Should not issue a duplicate SELECT 1 AS ok FROM post_mentions query
    assert.ok(
      !mentionedRich.stats.preparedSql.some((sql) =>
        sql.includes('SELECT 1 AS ok FROM post_mentions'),
      ),
      'Expected post_mentions lookup to be skipped when reusing mentionsMap',
    );
    const mentionedBody = (await mentionedRich.res.json()) as {
      post: {
        canReply: boolean;
        replyDisabledReason: string | null;
        quotedPost: { id: string } | null;
      };
      comments: Array<{ id: string; replies: Array<{ id: string }> }>;
    };
    assert.equal(mentionedBody.post.canReply, true);
    assert.equal(mentionedBody.post.replyDisabledReason, null);
    assert.equal(mentionedBody.post.quotedPost?.id, barePostId);
    assert.equal(mentionedBody.comments.length, 1);
    assert.equal(mentionedBody.comments[0].replies.length, 1);

    // Logged-in non-author (unmentioned stranger) -> <= 3 round-trips and canReply=false
    const strangerRich = await reqWithStats(
      `/api/posts/${richPostId}`,
      strangerToken,
    );
    assert.equal(strangerRich.res.status, 200);
    assert.ok(strangerRich.stats.roundTrips <= 3);
    const strangerBody = (await strangerRich.res.json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(strangerBody.post.canReply, false);
    assert.equal(
      strangerBody.post.replyDisabledReason,
      REPLY_POLICY_MENTIONED_REASON,
    );

    // Blocked user on rich post -> <= 3 round-trips and blocked takes priority
    const blockedRich = await reqWithStats(
      `/api/posts/${richPostId}`,
      blockedToken,
    );
    assert.equal(blockedRich.res.status, 200);
    assert.ok(blockedRich.stats.roundTrips <= 3);
    const blockedBody = (await blockedRich.res.json()) as {
      post: { canReply: boolean; replyDisabledReason: string | null };
    };
    assert.equal(blockedBody.post.canReply, false);
    assert.equal(blockedBody.post.replyDisabledReason, REPLY_BLOCKED_REASON);
  });

  it('PATCH /api/posts/:id updates replyPolicy without creating edit history when only replyPolicy changes, and enforces poll-image guard', async () => {
    // 1. Create a post with default replyPolicy = everyone
    const createRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: { content: '支持事后编辑评论权限的测试动态' },
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      post: { id: string; replyPolicy: string; editedAt: string | null };
    };
    const postId = created.post.id;
    createdPostIds.push(postId);
    assert.equal(created.post.replyPolicy, 'everyone');
    assert.equal(created.post.editedAt, null);

    // Stranger can comment initially
    const initialCommentRes = await req(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: strangerToken,
      body: { content: '初始开放评论时可以评论' },
    });
    assert.equal(initialCommentRes.status, 201);

    // Invalid replyPolicy returns 400
    const invalidPatchRes = await req(`/api/posts/${postId}`, {
      method: 'PATCH',
      token: authorToken,
      body: {
        content: '支持事后编辑评论权限的测试动态',
        replyPolicy: 'invalid_policy',
      },
    });
    assert.equal(invalidPatchRes.status, 400);

    // Update ONLY replyPolicy to 'none'
    const policyOnlyRes = await req(`/api/posts/${postId}`, {
      method: 'PATCH',
      token: authorToken,
      body: {
        content: '支持事后编辑评论权限的测试动态',
        replyPolicy: 'none',
      },
    });
    assert.equal(policyOnlyRes.status, 200);
    const policyOnlyJson = (await policyOnlyRes.json()) as {
      post: { id: string; replyPolicy: string; editedAt: string | null };
    };
    assert.equal(policyOnlyJson.post.replyPolicy, 'none');
    assert.equal(policyOnlyJson.post.editedAt, null);

    // Edit history must remain empty (no spurious snapshot)
    const historyAfterPolicyOnly = await req(`/api/posts/${postId}/history`, {
      token: authorToken,
    });
    assert.equal(historyAfterPolicyOnly.status, 200);
    const historyJson = (await historyAfterPolicyOnly.json()) as {
      editedAt: string | null;
      history: unknown[];
    };
    assert.equal(historyJson.editedAt, null);
    assert.equal(historyJson.history.length, 0);

    // Stranger is now blocked from commenting
    const blockedCommentRes = await req(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: strangerToken,
      body: { content: '关闭评论后不应成功' },
    });
    assert.equal(blockedCommentRes.status, 403);
    const blockedCommentBody = (await blockedCommentRes.json()) as {
      error: string;
    };
    assert.equal(blockedCommentBody.error, REPLY_POLICY_NONE_REASON);

    // Update BOTH content and replyPolicy -> writes edit history & updates replyPolicy
    const bothChangedRes = await req(`/api/posts/${postId}`, {
      method: 'PATCH',
      token: authorToken,
      body: {
        content: '已修改正文并切换为仅关注者可评论',
        replyPolicy: 'following',
      },
    });
    assert.equal(bothChangedRes.status, 200);
    const bothChangedJson = (await bothChangedRes.json()) as {
      post: {
        content: string;
        replyPolicy: string;
        editedAt: string | null;
      };
    };
    assert.equal(
      bothChangedJson.post.content,
      '已修改正文并切换为仅关注者可评论',
    );
    assert.equal(bothChangedJson.post.replyPolicy, 'following');
    assert.ok(bothChangedJson.post.editedAt);

    const historyAfterContentEdit = await req(`/api/posts/${postId}/history`, {
      token: authorToken,
    });
    assert.equal(historyAfterContentEdit.status, 200);
    const historyJson2 = (await historyAfterContentEdit.json()) as {
      editedAt: string | null;
      history: unknown[];
    };
    assert.ok(historyJson2.editedAt);
    assert.equal(historyJson2.history.length, 1);

    // Followed user can comment, stranger still cannot
    const followedCommentRes = await req(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: followedToken,
      body: { content: '关注者可以评论' },
    });
    assert.equal(followedCommentRes.status, 201);

    const strangerFollowingRes = await req(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: strangerToken,
      body: { content: '未关注用户不能评论' },
    });
    assert.equal(strangerFollowingRes.status, 403);

    // 2. Poll post: PATCH with image still rejected with 400, PATCH with text + replyPolicy succeeds
    const pollCreateRes = await req('/api/posts', {
      method: 'POST',
      token: authorToken,
      body: {
        content: '投票动态编辑测试',
        poll: {
          options: ['选项 A', '选项 B'],
          multiple: false,
          durationSeconds: 86400,
        },
      },
    });
    assert.equal(pollCreateRes.status, 201);
    const pollPostId = (
      (await pollCreateRes.json()) as { post: { id: string } }
    ).post.id;
    createdPostIds.push(pollPostId);

    const pollWithImageRes = await req(`/api/posts/${pollPostId}`, {
      method: 'PATCH',
      token: authorToken,
      body: {
        content: '投票动态尝试加图',
        images: [{ url: 'https://example.com/blocked.png', alt: '' }],
        imageUrl: 'https://example.com/blocked.png',
      },
    });
    assert.equal(pollWithImageRes.status, 400);

    const pollPolicyUpdateRes = await req(`/api/posts/${pollPostId}`, {
      method: 'PATCH',
      token: authorToken,
      body: {
        content: '投票动态编辑测试',
        replyPolicy: 'none',
      },
    });
    assert.equal(pollPolicyUpdateRes.status, 200);
    const pollPolicyUpdateJson = (await pollPolicyUpdateRes.json()) as {
      post: { replyPolicy: string; editedAt: string | null };
    };
    assert.equal(pollPolicyUpdateJson.post.replyPolicy, 'none');
    assert.equal(pollPolicyUpdateJson.post.editedAt, null);
  });

  it('validates composable replyRules pure logic: union OR, max 5 lists, and private list redaction', () => {
    const valid = validateReplyRulesInput([
      { type: 'followers' },
      { type: 'followers' },
      { type: 'list', listId: 'l1' },
      { type: 'list', listId: 'l1' },
    ]);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.deepEqual(valid.rules, [
        { type: 'followers' },
        { type: 'list', listId: 'l1' },
      ]);
      assert.equal(deriveLegacyReplyPolicy(valid.rules), 'following');
    }

    const tooManyLists = validateReplyRulesInput(
      Array.from({ length: MAX_REPLY_LIST_RULES + 1 }, (_, i) => ({
        type: 'list',
        listId: `list_${i}`,
      })),
    );
    assert.equal(tooManyLists.ok, false);

    // Union OR evaluation: matches followers OR list
    const followerAllowed = evaluateReplyPermission({
      replyPolicy: 'following',
      replyRules: [{ type: 'followers' }, { type: 'list', listId: 'l1' }],
      isAuthor: false,
      isOfficialExempt: false,
      isBlocked: false,
      authorFollowsViewer: false,
      viewerFollowsAuthor: true,
      viewerIsMentioned: false,
      viewerInAllowedList: false,
    });
    assert.equal(followerAllowed.canReply, true);

    const listAllowed = evaluateReplyPermission({
      replyPolicy: 'following',
      replyRules: [{ type: 'followers' }, { type: 'list', listId: 'l1' }],
      isAuthor: false,
      isOfficialExempt: false,
      isBlocked: false,
      authorFollowsViewer: false,
      viewerFollowsAuthor: false,
      viewerIsMentioned: false,
      viewerInAllowedList: true,
    });
    assert.equal(listAllowed.canReply, true);

    // Block takes priority over followers/list
    const blockedListMember = evaluateReplyPermission({
      replyPolicy: 'following',
      replyRules: [{ type: 'followers' }, { type: 'list', listId: 'l1' }],
      isAuthor: false,
      isOfficialExempt: false,
      isBlocked: true,
      authorFollowsViewer: false,
      viewerFollowsAuthor: true,
      viewerIsMentioned: false,
      viewerInAllowedList: true,
    });
    assert.equal(blockedListMember.canReply, false);
    assert.equal(blockedListMember.code, 'blocked');
    assert.equal(blockedListMember.reason, REPLY_BLOCKED_REASON);

    // Hydrate hides private list name from non-author and drops deleted lists
    const listsMap = new Map([
      [
        'priv_1',
        {
          id: 'priv_1',
          owner_id: 'author_u',
          name: '绝密名单',
          visibility: 'private' as const,
        },
      ],
      [
        'pub_1',
        {
          id: 'pub_1',
          owner_id: 'author_u',
          name: '公开核心圈',
          visibility: 'public' as const,
        },
      ],
    ]);
    const rules = [
      { type: 'list' as const, listId: 'priv_1' },
      { type: 'list' as const, listId: 'pub_1' },
      { type: 'list' as const, listId: 'deleted_1' },
    ];
    const forAuthor = hydrateReplyRulesForViewer(rules, {
      postAuthorId: 'author_u',
      viewerId: 'author_u',
      listsById: listsMap,
    });
    assert.equal(forAuthor?.length, 2);
    assert.equal(
      forAuthor?.[0].type === 'list' ? forAuthor[0].listName : undefined,
      '绝密名单',
    );
    const forViewer = hydrateReplyRulesForViewer(rules, {
      postAuthorId: 'author_u',
      viewerId: 'other_u',
      listsById: listsMap,
    });
    assert.equal(forViewer?.length, 2);
    assert.equal(
      forViewer?.[0].type === 'list' ? forViewer[0].listName : undefined,
      undefined,
    );
    assert.equal(
      forViewer?.[1].type === 'list' ? forViewer[1].listName : undefined,
      '公开核心圈',
    );
  });

  it('enforces composable replyRules (followers + mentioned + list), ownership validation, private list redaction, and deleted-list graceful degradation', async () => {
    const privateListId = `${prefix}_priv_list`;
    const foreignListId = `${prefix}_foreign_list`;
    const followerId = `${prefix}_follower_u`;
    const followerToken = `${prefix}_follower_tok`;
    const listMemberId = `${prefix}_list_mem_u`;
    const listMemberToken = `${prefix}_list_mem_tok`;

    for (const u of [
      {
        id: followerId,
        nick: `Follower_${prefix.slice(-5)}`,
        tok: followerToken,
      },
      {
        id: listMemberId,
        nick: `ListMem_${prefix.slice(-5)}`,
        tok: listMemberToken,
      },
    ]) {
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
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), u.id, await sha256Hex(u.tok), futureExp, now)
        .run();
    }

    // followerId follows authorId; blockedFollowedId ALSO follows authorId
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?)`,
      )
      .bind(followerId, authorId, now, blockedFollowedId, authorId, now)
      .run();

    // Author owns privateListId; stranger owns foreignListId
    await db
      .prepare(
        `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
         VALUES (?, ?, '作者私密好友', '', 'private', ?, ?),
                (?, ?, '他人的列表', '', 'public', ?, ?)`,
      )
      .bind(
        privateListId,
        authorId,
        now,
        now,
        foreignListId,
        strangerId,
        now,
        now,
      )
      .run();

    // Add listMemberId and blockedFollowedId to author's private list
    await db
      .prepare(
        `INSERT INTO user_list_members (list_id, member_user_id, added_at)
         VALUES (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        privateListId,
        listMemberId,
        now,
        privateListId,
        blockedFollowedId,
        now,
      )
      .run();

    try {
      // 1. Rejects foreign listId with 400
      const foreignRes = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: '非法他人列表',
          replyRules: [{ type: 'list', listId: foreignListId }],
        },
      });
      assert.equal(foreignRes.status, 400);

      // 2. Rejects > 5 list rules with 400
      const tooManyRes = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: '超过 5 个列表',
          replyRules: Array.from({ length: 6 }, (_, i) => ({
            type: 'list',
            listId: `${privateListId}_${i}`,
          })),
        },
      });
      assert.equal(tooManyRes.status, 400);

      // 3. Create post with union: followers OR mentioned OR author's private list
      const comboCreateRes = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `组合规则测试 @${mentionedNick}`,
          replyRules: [
            { type: 'followers' },
            { type: 'mentioned' },
            { type: 'list', listId: privateListId },
          ],
        },
      });
      assert.equal(comboCreateRes.status, 201);
      const comboPost = (
        (await comboCreateRes.json()) as {
          post: {
            id: string;
            replyRules: Array<{ type: string; listName?: string }>;
          };
        }
      ).post;
      createdPostIds.push(comboPost.id);

      // Author detail sees private listName; non-author detail does NOT see private listName
      const authorDetail = (await (
        await req(`/api/posts/${comboPost.id}`, { token: authorToken })
      ).json()) as {
        post: {
          canReply: boolean;
          replyRules: Array<{
            type: string;
            listId?: string;
            listName?: string;
          }>;
        };
      };
      assert.equal(authorDetail.post.canReply, true);
      const authorListRule = authorDetail.post.replyRules.find(
        (r) => r.type === 'list',
      );
      assert.equal(authorListRule?.listName, '作者私密好友');

      const strangerDetail = (await (
        await req(`/api/posts/${comboPost.id}`, { token: strangerToken })
      ).json()) as {
        post: {
          canReply: boolean;
          replyDisabledReason: string | null;
          replyRules: Array<{
            type: string;
            listId?: string;
            listName?: string;
          }>;
        };
      };
      assert.equal(strangerDetail.post.canReply, false);
      const strangerListRule = strangerDetail.post.replyRules.find(
        (r) => r.type === 'list',
      );
      assert.equal(strangerListRule?.listName, undefined);
      assert.doesNotMatch(
        strangerDetail.post.replyDisabledReason ?? '',
        /作者私密好友/,
      );

      // Follower CAN comment, mentioned user CAN comment, list member CAN comment
      const followerComment = await req(`/api/posts/${comboPost.id}/comments`, {
        method: 'POST',
        token: followerToken,
        body: { content: '粉丝可以评论' },
      });
      assert.equal(followerComment.status, 201);
      const { comment: baseComment } = (await followerComment.json()) as {
        comment: { id: string };
      };

      const mentionedReply = await req(
        `/api/posts/${comboPost.id}/comments/${baseComment.id}/replies`,
        {
          method: 'POST',
          token: mentionedToken,
          body: { content: '被提及的人可以二级回复' },
        },
      );
      assert.equal(mentionedReply.status, 201);

      const listMemberReply = await req(
        `/api/posts/${comboPost.id}/comments/${baseComment.id}/replies`,
        {
          method: 'POST',
          token: listMemberToken,
          body: { content: '列表成员可以二级回复' },
        },
      );
      assert.equal(listMemberReply.status, 201);

      // Stranger is rejected with 403
      const strangerComment = await req(`/api/posts/${comboPost.id}/comments`, {
        method: 'POST',
        token: strangerToken,
        body: { content: '陌生人不能评论' },
      });
      assert.equal(strangerComment.status, 403);

      // Blocked user who is BOTH follower and list member is STILL rejected with block reason
      const blockedComment = await req(`/api/posts/${comboPost.id}/comments`, {
        method: 'POST',
        token: blockedToken,
        body: { content: '被拉黑用户不能评论' },
      });
      assert.equal(blockedComment.status, 403);
      assert.equal(
        ((await blockedComment.json()) as { error: string }).error,
        REPLY_BLOCKED_REASON,
      );

      // 4. PATCH policy-only replyRules update does not create edit history
      const patchRulesRes = await req(`/api/posts/${comboPost.id}`, {
        method: 'PATCH',
        token: authorToken,
        body: {
          content: `组合规则测试 @${mentionedNick}`,
          replyRules: [{ type: 'list', listId: privateListId }],
        },
      });
      assert.equal(patchRulesRes.status, 200);
      const patchedPost = (
        (await patchRulesRes.json()) as {
          post: {
            editedAt: string | null;
            replyRules: Array<{ type: string }>;
          };
        }
      ).post;
      assert.equal(patchedPost.editedAt, null);
      assert.equal(patchedPost.replyRules.length, 1);

      // Follower is now denied after switching to list-only
      const followerAfterPatch = await req(
        `/api/posts/${comboPost.id}/comments`,
        {
          method: 'POST',
          token: followerToken,
          body: { content: '切换为仅列表后粉丝不能评论' },
        },
      );
      assert.equal(followerAfterPatch.status, 403);

      // 5. Delete the referenced list: no 500, non-author denied (403), author still allowed (201)
      await db
        .prepare('DELETE FROM user_list_members WHERE list_id = ?')
        .bind(privateListId)
        .run();
      await db
        .prepare('DELETE FROM user_lists WHERE id = ?')
        .bind(privateListId)
        .run();

      const detailAfterDelete = await req(`/api/posts/${comboPost.id}`, {
        token: listMemberToken,
      });
      assert.equal(detailAfterDelete.status, 200);
      const detailAfterDeleteJson = (await detailAfterDelete.json()) as {
        post: { canReply: boolean; replyRules: unknown[] };
      };
      assert.equal(detailAfterDeleteJson.post.canReply, false);
      assert.deepEqual(detailAfterDeleteJson.post.replyRules, []);

      const memberAfterDelete = await req(
        `/api/posts/${comboPost.id}/comments`,
        {
          method: 'POST',
          token: listMemberToken,
          body: { content: '列表被删后原成员不能评论' },
        },
      );
      assert.equal(memberAfterDelete.status, 403);

      const authorAfterDelete = await req(
        `/api/posts/${comboPost.id}/comments`,
        {
          method: 'POST',
          token: authorToken,
          body: { content: '列表被删后作者仍可评论' },
        },
      );
      assert.equal(authorAfterDelete.status, 201);
    } finally {
      await db
        .prepare('DELETE FROM user_list_members WHERE list_id IN (?, ?)')
        .bind(privateListId, foreignListId)
        .run();
      await db
        .prepare('DELETE FROM user_lists WHERE id IN (?, ?)')
        .bind(privateListId, foreignListId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id IN (?, ?) OR following_id IN (?, ?)',
        )
        .bind(followerId, listMemberId, followerId, listMemberId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
        .bind(followerId, listMemberId)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?)')
        .bind(followerId, listMemberId)
        .run();
    }
  });

  it('removeListFromReplyRules safely strips deleted listId and converges single-list rules to none', () => {
    // Single-list rule -> converges to [] / 'none' (NEVER null / 'everyone')
    const single = removeListFromReplyRules(
      [{ type: 'list', listId: 'list-1' }],
      'list-1',
    );
    assert.equal(single.changed, true);
    assert.deepEqual(single.rules, []);
    assert.equal(single.replyRulesJson, '[]');
    assert.equal(single.replyPolicy, 'none');

    // Combo rule (list + mentioned) -> preserves mentioned and updates legacy policy to 'mentioned'
    const comboMentioned = removeListFromReplyRulesJson(
      JSON.stringify([
        { type: 'list', listId: 'list-1' },
        { type: 'mentioned' },
      ]),
      'list-1',
    );
    assert.equal(comboMentioned.changed, true);
    assert.deepEqual(comboMentioned.rules, [{ type: 'mentioned' }]);
    assert.equal(comboMentioned.replyPolicy, 'mentioned');

    // Substring non-match (list-1 vs list-10) -> changed: false
    const substringNoMatch = removeListFromReplyRulesJson(
      JSON.stringify([{ type: 'list', listId: 'list-10' }]),
      'list-1',
    );
    assert.equal(substringNoMatch.changed, false);
    assert.deepEqual(substringNoMatch.rules, [
      { type: 'list', listId: 'list-10' },
    ]);

    // null (everyone) -> unchanged
    const everyone = removeListFromReplyRules(null, 'list-1');
    assert.equal(everyone.changed, false);
    assert.equal(everyone.rules, null);
    assert.equal(everyone.replyRulesJson, null);
    assert.equal(everyone.replyPolicy, 'everyone');
  });

  it('DELETE /api/lists/:id cascade-cleans users defaults, posts, and scheduled_posts in batches without widening permissions', async () => {
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const targetListId = `rp_del_list_${suffix}`;
    const prefixCollisionListId = `${targetListId}_extra`;
    const now = new Date().toISOString();
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const createdPostIds: string[] = [];
    const createdScheduledIds: string[] = [];

    try {
      await db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '待删列表', '', 'private', ?, ?),
                  (?, ?, '前缀碰撞列表', '', 'private', ?, ?)`,
        )
        .bind(
          targetListId,
          authorId,
          now,
          now,
          prefixCollisionListId,
          authorId,
          now,
          now,
        )
        .run();

      // 1. Bind targetListId to user posting defaults
      const saveDefaultRes = await req('/api/users/me/posting-defaults', {
        method: 'PUT',
        token: authorToken,
        body: {
          defaultReplyRules: [{ type: 'list', listId: targetListId }],
        },
      });
      assert.equal(saveDefaultRes.status, 200);

      // 2. Create posts: single-list, combo (list + followers), and prefix-collision list
      const singlePostRes = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `仅绑定待删列表的动态 ${suffix}`,
          replyRules: [{ type: 'list', listId: targetListId }],
        },
      });
      assert.equal(singlePostRes.status, 201);
      const singlePostId = (
        (await singlePostRes.json()) as { post: { id: string } }
      ).post.id;
      createdPostIds.push(singlePostId);

      const comboPostRes = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `组合列表与粉丝的动态 ${suffix}`,
          replyRules: [
            { type: 'list', listId: targetListId },
            { type: 'followers' },
          ],
        },
      });
      assert.equal(comboPostRes.status, 201);
      const comboPostId = (
        (await comboPostRes.json()) as { post: { id: string } }
      ).post.id;
      createdPostIds.push(comboPostId);

      const collisionPostRes = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `前缀碰撞列表动态 ${suffix}`,
          replyRules: [{ type: 'list', listId: prefixCollisionListId }],
        },
      });
      assert.equal(collisionPostRes.status, 201);
      const collisionPostId = (
        (await collisionPostRes.json()) as { post: { id: string } }
      ).post.id;
      createdPostIds.push(collisionPostId);

      // Insert 52 additional posts referencing targetListId to exercise multi-batch D1 chunking (> 50)
      const bulkInsertStmts: D1PreparedStatement[] = [];
      for (let i = 0; i < 52; i++) {
        const pid = `rp_batch_post_${suffix}_${i}`;
        createdPostIds.push(pid);
        bulkInsertStmts.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, reply_policy, reply_rules_json, visibility, created_at, updated_at)
               VALUES (?, ?, ?, 'following', ?, 'public', ?, ?)`,
            )
            .bind(
              pid,
              authorId,
              `批量清理动态 ${i}`,
              JSON.stringify([{ type: 'list', listId: targetListId }]),
              now,
              now,
            ),
        );
      }
      for (let i = 0; i < bulkInsertStmts.length; i += 25) {
        await db.batch(bulkInsertStmts.slice(i, i + 25));
      }

      // 3. Create scheduled posts: single-list and combo (list + mentioned)
      const schedSingleRes = await req('/api/scheduled-posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `定时单列表动态 ${suffix}`,
          scheduledAt: futureIso,
          replyRules: [{ type: 'list', listId: targetListId }],
        },
      });
      assert.equal(schedSingleRes.status, 201);
      const schedSingleId = (
        (await schedSingleRes.json()) as { scheduledPost: { id: string } }
      ).scheduledPost.id;
      createdScheduledIds.push(schedSingleId);

      const schedComboRes = await req('/api/scheduled-posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `定时组合列表动态 ${suffix}`,
          scheduledAt: futureIso,
          replyRules: [
            { type: 'list', listId: targetListId },
            { type: 'mentioned' },
          ],
        },
      });
      assert.equal(schedComboRes.status, 201);
      const schedComboId = (
        (await schedComboRes.json()) as { scheduledPost: { id: string } }
      ).scheduledPost.id;
      createdScheduledIds.push(schedComboId);

      // 4. Delete targetListId via DELETE /api/lists/:id
      const deleteRes = await req(`/api/lists/${targetListId}`, {
        method: 'DELETE',
        token: authorToken,
      });
      assert.equal(deleteRes.status, 200);

      // 5. Verify users default reply rules converged to [] / 'none'
      const userAfter = await db
        .prepare(
          'SELECT default_reply_policy, default_reply_rules_json FROM users WHERE id = ?',
        )
        .bind(authorId)
        .first<{
          default_reply_policy: string;
          default_reply_rules_json: string | null;
        }>();
      assert.equal(userAfter?.default_reply_policy, 'none');
      assert.equal(userAfter?.default_reply_rules_json, '[]');

      // 6. Verify posts were cleaned safely
      const singlePostRow = await db
        .prepare(
          'SELECT reply_policy, reply_rules_json FROM posts WHERE id = ?',
        )
        .bind(singlePostId)
        .first<{ reply_policy: string; reply_rules_json: string | null }>();
      assert.equal(singlePostRow?.reply_policy, 'none');
      assert.equal(singlePostRow?.reply_rules_json, '[]');

      const comboPostRow = await db
        .prepare(
          'SELECT reply_policy, reply_rules_json FROM posts WHERE id = ?',
        )
        .bind(comboPostId)
        .first<{ reply_policy: string; reply_rules_json: string | null }>();
      assert.equal(comboPostRow?.reply_policy, 'following');
      assert.equal(
        comboPostRow?.reply_rules_json,
        JSON.stringify([{ type: 'followers' }]),
      );

      // Prefix-collision list post must remain completely untouched
      const collisionPostRow = await db
        .prepare(
          'SELECT reply_policy, reply_rules_json FROM posts WHERE id = ?',
        )
        .bind(collisionPostId)
        .first<{ reply_policy: string; reply_rules_json: string | null }>();
      assert.equal(
        collisionPostRow?.reply_rules_json,
        JSON.stringify([{ type: 'list', listId: prefixCollisionListId }]),
      );

      // Spot-check the 52nd bulk post was also cleaned across batches
      const lastBulkRow = await db
        .prepare(
          'SELECT reply_policy, reply_rules_json FROM posts WHERE id = ?',
        )
        .bind(`rp_batch_post_${suffix}_51`)
        .first<{ reply_policy: string; reply_rules_json: string | null }>();
      assert.equal(lastBulkRow?.reply_policy, 'none');
      assert.equal(lastBulkRow?.reply_rules_json, '[]');

      // 7. Verify scheduled_posts were cleaned safely
      const schedSingleRow = await db
        .prepare(
          'SELECT reply_policy, reply_rules_json FROM scheduled_posts WHERE id = ?',
        )
        .bind(schedSingleId)
        .first<{ reply_policy: string; reply_rules_json: string | null }>();
      assert.equal(schedSingleRow?.reply_policy, 'none');
      assert.equal(schedSingleRow?.reply_rules_json, '[]');

      const schedComboRow = await db
        .prepare(
          'SELECT reply_policy, reply_rules_json FROM scheduled_posts WHERE id = ?',
        )
        .bind(schedComboId)
        .first<{ reply_policy: string; reply_rules_json: string | null }>();
      assert.equal(schedComboRow?.reply_policy, 'mentioned');
      assert.equal(
        schedComboRow?.reply_rules_json,
        JSON.stringify([{ type: 'mentioned' }]),
      );

      // 8. Verify non-author is still denied on singlePostId (never widened to everyone)
      const strangerCommentAfter = await req(
        `/api/posts/${singlePostId}/comments`,
        {
          method: 'POST',
          token: strangerToken,
          body: { content: '删除列表后陌生人仍不能评论' },
        },
      );
      assert.equal(strangerCommentAfter.status, 403);

      // 9. Verify subsequent edit, publish, default settings save, and scheduled post edit all return 200
      const editPostAfter = await req(`/api/posts/${singlePostId}`, {
        method: 'PATCH',
        token: authorToken,
        body: {
          content: `删除列表后顺利编辑 ${suffix}`,
          replyRules: [],
        },
      });
      assert.equal(editPostAfter.status, 200);

      const publishAfter = await req('/api/posts', {
        method: 'POST',
        token: authorToken,
        body: {
          content: `删除列表后使用默认设置发帖 ${suffix}`,
          replyRules: [],
        },
      });
      assert.equal(publishAfter.status, 201);
      createdPostIds.push(
        ((await publishAfter.json()) as { post: { id: string } }).post.id,
      );

      const saveDefaultAfter = await req('/api/users/me/posting-defaults', {
        method: 'PUT',
        token: authorToken,
        body: {
          defaultReplyRules: [],
        },
      });
      assert.equal(saveDefaultAfter.status, 200);

      const editSchedAfter = await req(
        `/api/scheduled-posts/${schedSingleId}`,
        {
          method: 'PATCH',
          token: authorToken,
          body: {
            content: `删除列表后更新定时动态 ${suffix}`,
            scheduledAt: futureIso,
            replyRules: [],
          },
        },
      );
      assert.equal(editSchedAfter.status, 200);

      // 10. Strict ownership validation is still enforced if a client submits the deleted listId
      const forgedRes = await req(`/api/posts/${singlePostId}`, {
        method: 'PATCH',
        token: authorToken,
        body: {
          content: `伪造提交已删列表 ${suffix}`,
          replyRules: [{ type: 'list', listId: targetListId }],
        },
      });
      assert.equal(forgedRes.status, 400);
    } finally {
      if (createdScheduledIds.length > 0) {
        const placeholders = createdScheduledIds.map(() => '?').join(', ');
        await db
          .prepare(`DELETE FROM scheduled_posts WHERE id IN (${placeholders})`)
          .bind(...createdScheduledIds)
          .run();
      }
      for (let i = 0; i < createdPostIds.length; i += 40) {
        const chunk = createdPostIds.slice(i, i + 40);
        const placeholders = chunk.map(() => '?').join(', ');
        await db
          .prepare(
            `DELETE FROM post_edit_history WHERE post_id IN (${placeholders})`,
          )
          .bind(...chunk)
          .run();
        await db
          .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
          .bind(...chunk)
          .run();
      }
      await db
        .prepare(
          'UPDATE users SET default_reply_policy = ?, default_reply_rules_json = NULL WHERE id = ?',
        )
        .bind('everyone', authorId)
        .run();
      await db
        .prepare('DELETE FROM user_lists WHERE id IN (?, ?)')
        .bind(targetListId, prefixCollisionListId)
        .run();
    }
  });
});
