import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  DurableObjectNamespace,
  ExecutionContext,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { sha256Hex } from '../src/lib/crypto';
import { POST_QUOTE_VISIBILITY_ERROR } from '../src/lib/post-visibility';
import { deletePostCascade } from '../src/lib/posts';
import type { SerializedPost } from '../src/lib/posts-query';
import {
  QUOTE_BLOCKED_REASON,
  QUOTE_POLICY_FOLLOWERS_REASON,
  QUOTE_POLICY_NOBODY_REASON,
} from '../src/lib/quote-policy';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

interface QueryStats {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  sqlLog: string[];
  recording: boolean;
}

function createStats(): QueryStats {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    sqlLog: [],
    recording: true,
  };
}

function createInstrumentedD1(
  rawDb: D1Database,
  stats: QueryStats,
): D1Database {
  function wrapStatement(
    stmt: D1PreparedStatement,
    sql: string,
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStatement(target.bind(...values), sql);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            if (stats.recording) {
              stats.roundTrips += 1;
              stats.singleCalls += 1;
              stats.statementsExecuted += 1;
              stats.sqlLog.push(sql);
            }
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (query: string) => wrapStatement(target.prepare(query), query);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
            };
            if (stats.recording && wrapped.__sql) {
              stats.sqlLog.push(wrapped.__sql);
            }
            return wrapped.__rawStmt ?? s;
          });
          if (stats.recording) {
            stats.roundTrips += 1;
            stats.batchCalls += 1;
            stats.statementsExecuted += statements.length;
          }
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

function createNoopRealtimeNamespace(): DurableObjectNamespace {
  return {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get() {
      return {
        async fetch() {
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;
}

describe('Post & thread publish preflight D1 round-trip batching', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `preflight_${Date.now()}`;
  const authorA = `${prefix}_author_a`;
  const authorB = `${prefix}_author_b`;
  const mentionUser = `${prefix}_mention_u`;
  const blockedAuthor = `${prefix}_blocked_author`;
  const mentionNickname = `PreflightMention${Date.now().toString().slice(-6)}`;

  const tokenA = `${prefix}_tok_a`;
  const createdPostIds: string[] = [];

  const quotedFollowersBothId = `${prefix}_q_followers_both`;
  const quotedFollowersMentionedOnlyId = `${prefix}_q_followers_mentioned`;
  const quotedFollowersHiddenId = `${prefix}_q_followers_hidden`;
  const quotedPublicNobodyId = `${prefix}_q_public_nobody`;
  const quotedBlockedNobodyId = `${prefix}_q_blocked_nobody`;
  const quotedBlockedFollowersId = `${prefix}_q_blocked_followers`;
  const quotedOwnFollowersId = `${prefix}_q_own_followers`;

  function authedHeaders(token: string) {
    return {
      'Content-Type': 'application/json',
      Cookie: `session_token=${token}`,
    };
  }

  function makeEnv(db: D1Database = rawDb): AppEnv['Bindings'] {
    return {
      DB: db,
      USER_REALTIME: createNoopRealtimeNamespace(),
    } as AppEnv['Bindings'];
  }

  async function runTrackedRequest(url: string, init: RequestInit) {
    const stats = createStats();
    const instrumentedDb = createInstrumentedD1(rawDb, stats);
    const bgTasks: Promise<unknown>[] = [];
    const execCtx = {
      waitUntil(promise: Promise<unknown>) {
        // Background side effects (notifications / fan-out) run after the foreground
        // write batch has completed; stop foreground round-trip counting here.
        stats.recording = false;
        bgTasks.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    const res = await app.request(url, init, makeEnv(instrumentedDb), execCtx);
    // Stop recording before awaiting background notifications
    stats.recording = false;
    await Promise.all(bgTasks);
    return { res, stats };
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    rawDb = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const hashA = await sha256Hex(tokenA);

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'PreflightAuthorA', 'preflightauthora', 'seed_pa', 0, ?, ?)`,
        )
        .bind(authorA, `${authorA}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'PreflightAuthorB', 'preflightauthorb', 'seed_pb', 0, ?, ?)`,
        )
        .bind(authorB, `${authorB}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'seed_pm', 0, ?, ?)`,
        )
        .bind(
          mentionUser,
          `${mentionUser}@example.com`,
          mentionNickname,
          mentionNickname.toLowerCase(),
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'PreflightBlocked', 'preflightblocked', 'seed_pblk', 0, ?, ?)`,
        )
        .bind(blockedAuthor, `${blockedAuthor}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, last_active_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_sess_a`, authorA, hashA, expiresAt, now, now),
      // authorA follows authorB
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(authorA, authorB, now),
      // blockedAuthor blocks authorA
      rawDb
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(blockedAuthor, authorA, now),
      // Quoted post 1: authorB, followers visibility + followers quote_policy (authorA follows authorB)
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorB followers post', '', '[]', '[]', '', 0, 'everyone', 'followers', 'followers', 0, 0, ?, ?)`,
        )
        .bind(quotedFollowersBothId, authorB, now, now),
      // Quoted post 2: mentionUser (authorA does NOT follow mentionUser), followers visibility + followers quote_policy, but authorA is mentioned
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'MentionUser followers post mentioning AuthorA', '', '[]', '[]', '', 0, 'everyone', 'followers', 'followers', 0, 0, ?, ?)`,
        )
        .bind(quotedFollowersMentionedOnlyId, mentionUser, now, now),
      rawDb
        .prepare(
          `INSERT INTO post_mentions (post_id, mentioned_user_id, matched_text, created_at)
           VALUES (?, ?, 'PreflightAuthorA', ?)`,
        )
        .bind(quotedFollowersMentionedOnlyId, authorA, now),
      // Quoted post 3: mentionUser, followers visibility, authorA NOT following and NOT mentioned
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Hidden followers post', '', '[]', '[]', '', 0, 'everyone', 'everyone', 'followers', 0, 0, ?, ?)`,
        )
        .bind(quotedFollowersHiddenId, mentionUser, now, now),
      // Quoted post 4: authorB, public visibility + nobody quote_policy
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorB nobody quote post', '', '[]', '[]', '', 0, 'everyone', 'nobody', 'public', 0, 0, ?, ?)`,
        )
        .bind(quotedPublicNobodyId, authorB, now, now),
      // Quoted post 5: blockedAuthor, public visibility + nobody quote_policy
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Blocked author nobody post', '', '[]', '[]', '', 0, 'everyone', 'nobody', 'public', 0, 0, ?, ?)`,
        )
        .bind(quotedBlockedNobodyId, blockedAuthor, now, now),
      // Quoted post 6: blockedAuthor, public visibility + followers quote_policy
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Blocked author followers post', '', '[]', '[]', '', 0, 'everyone', 'followers', 'public', 0, 0, ?, ?)`,
        )
        .bind(quotedBlockedFollowersId, blockedAuthor, now, now),
      // Quoted post 7: authorA's own followers post
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, reply_policy, quote_policy, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Own followers post', '', '[]', '[]', '', 0, 'everyone', 'nobody', 'followers', 0, 0, ?, ?)`,
        )
        .bind(quotedOwnFollowersId, authorA, now, now),
    ]);
  });

  after(async () => {
    try {
      for (const postId of createdPostIds) {
        await deletePostCascade(makeEnv(), postId);
      }
      for (const seedPostId of [
        quotedFollowersBothId,
        quotedFollowersMentionedOnlyId,
        quotedFollowersHiddenId,
        quotedPublicNobodyId,
        quotedBlockedNobodyId,
        quotedBlockedFollowersId,
        quotedOwnFollowersId,
      ]) {
        await deletePostCascade(makeEnv(), seedPostId);
      }
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM notifications WHERE actor_id = ?')
          .bind(authorA),
        rawDb
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(authorA),
        rawDb
          .prepare('DELETE FROM user_blocks WHERE blocker_id = ?')
          .bind(blockedAuthor),
        rawDb
          .prepare('DELETE FROM user_tag_stats WHERE author_id = ?')
          .bind(authorA),
        rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').bind(authorA),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?)')
          .bind(authorA, authorB, mentionUser, blockedAuthor),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('POST /api/posts worst-case (followers visibility + followers quote policy + @mention) uses <= 4 D1 round trips and queries user_follows once', async () => {
    const tag = `PreflightTag_${Date.now().toString().slice(-5)}`;
    const { res, stats } = await runTrackedRequest(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          content: `引用关注者动态并提及 @${mentionNickname} #${tag}`,
          quotedPostId: quotedFollowersBothId,
          visibility: 'followers',
        }),
      },
    );

    assert.equal(res.status, 201);
    const body = (await res.json()) as { ok: boolean; post: SerializedPost };
    assert.equal(body.ok, true);
    createdPostIds.push(body.post.id);

    assert.equal(body.post.quotedPost?.id, quotedFollowersBothId);
    assert.equal(body.post.mentions.length, 1);
    assert.equal(body.post.mentions[0]?.userId, mentionUser);
    assert.equal(body.post.author.isOfficial, false);

    // 1 session + 1 preflight Batch 1 + 1 quote-relation Batch 2 + 1 write Batch = 4
    assert.ok(
      stats.roundTrips <= 4,
      `Expected <= 4 D1 round trips, got ${stats.roundTrips} (single=${stats.singleCalls}, batch=${stats.batchCalls})`,
    );
    const followSqlCount = stats.sqlLog.filter((sql) =>
      sql.includes('FROM user_follows'),
    ).length;
    assert.equal(
      followSqlCount,
      1,
      `Expected user_follows to be queried once, got ${followSqlCount}`,
    );

    // Verify user_tag_stats pre-aggregation is still maintained
    const tagStatRow = await rawDb
      .prepare(
        'SELECT total_posts_count, public_unlisted_posts_count FROM user_tag_stats WHERE author_id = ? AND tag = ?',
      )
      .bind(authorA, tag)
      .first<{
        total_posts_count: number;
        public_unlisted_posts_count: number;
      }>();
    assert.equal(tagStatRow?.total_posts_count, 1);
    assert.equal(tagStatRow?.public_unlisted_posts_count, 0);
  });

  it('POST /api/posts/threads worst-case (followers visibility + followers quote policy + @mention) uses <= 4 D1 round trips and queries user_follows once', async () => {
    const { res, stats } = await runTrackedRequest(
      'http://localhost/api/posts/threads',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          visibility: 'followers',
          posts: [
            {
              content: `串联首帖引用动态并提及 @${mentionNickname}`,
              quotedPostId: quotedFollowersBothId,
            },
            {
              content: `串联第二帖继续讨论 @${mentionNickname}`,
            },
          ],
        }),
      },
    );

    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      ok: boolean;
      posts: SerializedPost[];
    };
    assert.equal(body.ok, true);
    assert.equal(body.posts.length, 2);
    for (const p of body.posts) {
      createdPostIds.push(p.id);
    }

    assert.equal(body.posts[0]?.quotedPost?.id, quotedFollowersBothId);
    assert.equal(body.posts[0]?.mentions[0]?.userId, mentionUser);
    assert.equal(body.posts[1]?.mentions[0]?.userId, mentionUser);

    assert.ok(
      stats.roundTrips <= 4,
      `Expected <= 4 D1 round trips for thread worst-case, got ${stats.roundTrips}`,
    );
    const followSqlCount = stats.sqlLog.filter((sql) =>
      sql.includes('FROM user_follows'),
    ).length;
    assert.equal(followSqlCount, 1);
  });

  it('skips Batch 2 when quoting own post (<= 3 D1 round trips) and uses <= 3 round trips for normal mentioned posts', async () => {
    const ownQuoteSingle = await runTrackedRequest(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          content: `引用自己的动态 @${mentionNickname}`,
          quotedPostId: quotedOwnFollowersId,
          visibility: 'followers',
        }),
      },
    );
    assert.equal(ownQuoteSingle.res.status, 201);
    const ownBody = (await ownQuoteSingle.res.json()) as {
      post: SerializedPost;
    };
    createdPostIds.push(ownBody.post.id);
    assert.ok(
      ownQuoteSingle.stats.roundTrips <= 3,
      `Expected <= 3 D1 round trips when quoting own post, got ${ownQuoteSingle.stats.roundTrips}`,
    );

    const normalWithMention = await runTrackedRequest(
      'http://localhost/api/posts',
      {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          content: `普通发帖提及 @${mentionNickname}`,
        }),
      },
    );
    assert.equal(normalWithMention.res.status, 201);
    const normalBody = (await normalWithMention.res.json()) as {
      post: SerializedPost;
    };
    createdPostIds.push(normalBody.post.id);
    assert.ok(
      normalWithMention.stats.roundTrips <= 3,
      `Expected <= 3 D1 round trips for normal post with mention, got ${normalWithMention.stats.roundTrips}`,
    );
  });

  it('preserves all quote validation error statuses, messages, and precedence rules', async () => {
    // 1. Missing quoted post -> 404
    const missing = await runTrackedRequest('http://localhost/api/posts', {
      method: 'POST',
      headers: authedHeaders(tokenA),
      body: JSON.stringify({
        content: '引用不存在的动态',
        quotedPostId: `${prefix}_missing_post`,
      }),
    });
    assert.equal(missing.res.status, 404);
    assert.deepEqual(await missing.res.json(), {
      error: '被引用的原动态不存在或已删除',
    });

    // 2. Non-follower & not mentioned quoting followers-only post -> 404
    const hidden = await runTrackedRequest('http://localhost/api/posts', {
      method: 'POST',
      headers: authedHeaders(tokenA),
      body: JSON.stringify({
        content: '引用不可见的关注者动态',
        quotedPostId: quotedFollowersHiddenId,
        visibility: 'followers',
      }),
    });
    assert.equal(hidden.res.status, 404);
    assert.deepEqual(await hidden.res.json(), {
      error: '被引用的原动态不存在或已删除',
    });

    // 3. Bidirectional block takes precedence over policy_nobody and policy_followers -> 403
    for (const blockedPostId of [
      quotedBlockedNobodyId,
      quotedBlockedFollowersId,
    ]) {
      const blocked = await runTrackedRequest('http://localhost/api/posts', {
        method: 'POST',
        headers: authedHeaders(tokenA),
        body: JSON.stringify({
          content: '引用拉黑用户的动态',
          quotedPostId: blockedPostId,
        }),
      });
      assert.equal(blocked.res.status, 403);
      assert.deepEqual(await blocked.res.json(), {
        error: QUOTE_BLOCKED_REASON,
      });
    }

    // 4. quote_policy = 'nobody' -> 403
    const nobody = await runTrackedRequest('http://localhost/api/posts', {
      method: 'POST',
      headers: authedHeaders(tokenA),
      body: JSON.stringify({
        content: '引用禁止引用的动态',
        quotedPostId: quotedPublicNobodyId,
      }),
    });
    assert.equal(nobody.res.status, 403);
    assert.deepEqual(await nobody.res.json(), {
      error: QUOTE_POLICY_NOBODY_REASON,
    });

    // 5. quote_policy = 'followers' when mentioned (viewable) but not following -> 403
    const notFollowing = await runTrackedRequest('http://localhost/api/posts', {
      method: 'POST',
      headers: authedHeaders(tokenA),
      body: JSON.stringify({
        content: '被提及但未关注引用仅关注者可引用动态',
        quotedPostId: quotedFollowersMentionedOnlyId,
        visibility: 'followers',
      }),
    });
    assert.equal(notFollowing.res.status, 403);
    assert.deepEqual(await notFollowing.res.json(), {
      error: QUOTE_POLICY_FOLLOWERS_REASON,
    });

    // 6. Public post quoting followers-only post -> 403 visibility mismatch
    const visMismatch = await runTrackedRequest('http://localhost/api/posts', {
      method: 'POST',
      headers: authedHeaders(tokenA),
      body: JSON.stringify({
        content: '公开动态引用关注者可见动态',
        quotedPostId: quotedFollowersBothId,
        visibility: 'public',
      }),
    });
    assert.equal(visMismatch.res.status, 403);
    assert.deepEqual(await visMismatch.res.json(), {
      error: POST_QUOTE_VISIBILITY_ERROR,
    });
  });
});
