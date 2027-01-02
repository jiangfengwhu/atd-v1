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
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  QUOTE_BLOCKED_REASON,
  QUOTE_POLICY_FOLLOWERS_REASON,
} from '../src/lib/quote-policy';
import {
  REPLY_BLOCKED_REASON,
  REPLY_POLICY_FOLLOWING_REASON,
} from '../src/lib/reply-policy';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/users', userRoutes);

interface CapturedRoundTrip {
  kind: 'single' | 'batch';
  queries: Array<{ sql: string; params: unknown[] }>;
}

interface QueryTrace {
  roundTrips: CapturedRoundTrip[];
}

function createTrace(): QueryTrace {
  return { roundTrips: [] };
}

function createTracingD1(rawDb: D1Database, trace: QueryTrace): D1Database {
  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) => {
            const bound = target.bind(...values);
            return wrapStmt(bound, sql, values);
          };
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return async (...args: unknown[]) => {
            trace.roundTrips.push({
              kind: 'single',
              queries: [{ sql, params }],
            });
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        if (prop === '__params') return params;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return async <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          const captured: Array<{ sql: string; params: unknown[] }> = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            captured.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
            return wrapped.__rawStmt ?? s;
          });
          trace.roundTrips.push({
            kind: 'batch',
            queries: captured,
          });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

function allQueries(trace: QueryTrace) {
  return trace.roundTrips.flatMap((rt) => rt.queries);
}

function isStandaloneMutedWordsPreflight(sql: string): boolean {
  const normalized = sql.replace(/\s+/g, ' ').trim();
  return (
    normalized.startsWith('SELECT 1 AS ok FROM user_muted_words') ||
    normalized.startsWith('SELECT 1 FROM user_muted_words')
  );
}

describe('Session preflight reuse, block query deduplication, and thread hydration optimization', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `spqd_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const viewerId = `${prefix}_viewer`;
  const followerViewerId = `${prefix}_follower`;
  const blockedViewerId = `${prefix}_blocked`;
  const inactiveUserId = `${prefix}_inactive`;

  const authorToken = `${prefix}_author_tok`;
  const viewerToken = `${prefix}_viewer_tok`;
  const followerViewerToken = `${prefix}_follower_tok`;
  const blockedViewerToken = `${prefix}_blocked_tok`;

  const singleThreadPostId = `${prefix}_single_thread`;
  const multiThreadRootId = `${prefix}_multi_root`;
  const multiThreadMidId = `${prefix}_multi_mid`;
  const multiThreadEndId = `${prefix}_multi_end`;
  const followersOnlyPostId = `${prefix}_followers_only`;
  const mediaPostId = `${prefix}_media_post`;

  const commentNormalId = `${prefix}_cmt_normal`;
  const commentMutedId = `${prefix}_cmt_muted`;
  const replyId = `${prefix}_reply_1`;
  const mutedWordId = `${prefix}_mw_1`;

  const viewerCollectionId = `${prefix}_col_viewer`;
  const authorCollectionId = `${prefix}_col_author`;

  const now = new Date().toISOString();
  const futureExp = '2099-01-01T00:00:00.000Z';

  async function req(
    pathname: string,
    db: D1Database,
    token?: string,
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: 'GET',
        headers,
      }),
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      {
        id: authorId,
        nick: `SPAuthor_${prefix.slice(-5)}`,
        token: authorToken,
      },
      {
        id: viewerId,
        nick: `SPViewer_${prefix.slice(-5)}`,
        token: viewerToken,
      },
      {
        id: followerViewerId,
        nick: `SPFollower_${prefix.slice(-5)}`,
        token: followerViewerToken,
      },
      {
        id: blockedViewerId,
        nick: `SPBlocked_${prefix.slice(-5)}`,
        token: blockedViewerToken,
      },
    ];

    for (const u of users) {
      await rawDb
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
      await rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${u.id}`, u.id, tokenHash, futureExp, now, now)
        .run();
    }

    // Inactive (suspended) user for 404 regression check
    await rawDb
      .prepare(
        `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'suspended', ?, ?)`,
      )
      .bind(
        inactiveUserId,
        `${inactiveUserId}@example.com`,
        `SPInactive_${prefix.slice(-5)}`,
        `spinactive_${prefix.slice(-5)}`,
        `seed_${inactiveUserId}`,
        now,
        now,
      )
      .run();

    // Follower relationship: followerViewer follows author
    await rawDb
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(followerViewerId, authorId, now)
      .run();

    // Bidirectional block: author blocks blockedViewer
    await rawDb
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(authorId, blockedViewerId, now)
      .run();

    // Single-post thread (thread_root_id = singleThreadPostId, only 1 post)
    await rawDb
      .prepare(
        `INSERT INTO posts (id, author_id, content, tags_json, visibility, reply_policy, quote_policy, thread_root_id, thread_position, created_at, updated_at)
         VALUES (?, ?, ?, '[]', 'public', 'following', 'followers', ?, 0, ?, ?)`,
      )
      .bind(
        singleThreadPostId,
        authorId,
        '单帖串联主帖内容',
        singleThreadPostId,
        now,
        now,
      )
      .run();

    // Multi-post thread (3 posts: root -> mid -> end), each with a mention so hydratePosts queries post_mentions
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, reply_policy, quote_policy, thread_root_id, thread_position, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 'public', 'everyone', 'everyone', ?, 0, ?, ?)`,
        )
        .bind(
          multiThreadRootId,
          authorId,
          '多帖串联第1段',
          multiThreadRootId,
          '2026-12-20T00:01:00.000Z',
          '2026-12-20T00:01:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, reply_policy, quote_policy, thread_root_id, thread_position, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 'public', 'everyone', 'everyone', ?, 1, ?, ?)`,
        )
        .bind(
          multiThreadMidId,
          authorId,
          '多帖串联第2段（主帖）',
          multiThreadRootId,
          '2026-12-20T00:02:00.000Z',
          '2026-12-20T00:02:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, reply_policy, quote_policy, thread_root_id, thread_position, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 'public', 'everyone', 'everyone', ?, 2, ?, ?)`,
        )
        .bind(
          multiThreadEndId,
          authorId,
          '多帖串联第3段',
          multiThreadRootId,
          '2026-12-20T00:03:00.000Z',
          '2026-12-20T00:03:00.000Z',
        ),
      rawDb
        .prepare(
          'INSERT INTO post_mentions (post_id, mentioned_user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(multiThreadRootId, viewerId, now),
      rawDb
        .prepare(
          'INSERT INTO post_mentions (post_id, mentioned_user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(multiThreadMidId, viewerId, now),
      rawDb
        .prepare(
          'INSERT INTO post_mentions (post_id, mentioned_user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(multiThreadEndId, viewerId, now),
    ]);

    // Comments on singleThreadPostId (one normal, one matching viewer's muted word)
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          commentNormalId,
          singleThreadPostId,
          authorId,
          '这是一条正常可见的评论',
          '2026-12-20T00:04:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          commentMutedId,
          singleThreadPostId,
          authorId,
          '这是一条包含剧透关键词的评论',
          '2026-12-20T00:05:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'both', 'all', 0, NULL, ?)`,
        )
        .bind(mutedWordId, viewerId, '剧透关键词', now),
    ]);

    // Followers-only post, media post, like, and reply for author activity tabs
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, reply_policy, quote_policy, created_at, updated_at)
           VALUES (?, ?, ?, '[]', 'followers', 'everyone', 'everyone', ?, ?)`,
        )
        .bind(
          followersOnlyPostId,
          authorId,
          '仅关注者可见动态内容',
          '2026-12-20T00:06:00.000Z',
          '2026-12-20T00:06:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, reply_policy, quote_policy, created_at, updated_at)
           VALUES (?, ?, ?, ?, '[]', 'public', 'everyone', 'everyone', ?, ?)`,
        )
        .bind(
          mediaPostId,
          authorId,
          '带图片的公开动态内容',
          '/api/uploads/spqd-media.png',
          '2026-12-20T00:07:00.000Z',
          '2026-12-20T00:07:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(singleThreadPostId, authorId, '2026-12-20T00:08:00.000Z'),
      rawDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          replyId,
          commentNormalId,
          singleThreadPostId,
          authorId,
          viewerId,
          '这是一条测试回复内容',
          '2026-12-20T00:09:00.000Z',
        ),
    ]);

    // Bookmark collections and bookmarks
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO bookmark_collections (id, owner_id, name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(viewerCollectionId, viewerId, '我的精选', now, now),
      rawDb
        .prepare(
          `INSERT INTO bookmark_collections (id, owner_id, name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(authorCollectionId, authorId, '作者私密收藏夹', now, now),
      rawDb
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(singleThreadPostId, viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO bookmark_collection_items (collection_id, post_id, user_id, added_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(viewerCollectionId, singleThreadPostId, viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(multiThreadRootId, viewerId, now),
    ]);
  });

  after(async () => {
    await rawDb.batch([
      rawDb
        .prepare(
          'DELETE FROM bookmark_collection_items WHERE user_id IN (?, ?, ?)',
        )
        .bind(authorId, viewerId, blockedViewerId),
      rawDb
        .prepare('DELETE FROM post_bookmarks WHERE user_id IN (?, ?, ?)')
        .bind(authorId, viewerId, blockedViewerId),
      rawDb
        .prepare('DELETE FROM bookmark_collections WHERE id IN (?, ?)')
        .bind(viewerCollectionId, authorCollectionId),
      rawDb.prepare('DELETE FROM comment_replies WHERE id = ?').bind(replyId),
      rawDb
        .prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?')
        .bind(singleThreadPostId, authorId),
      rawDb
        .prepare('DELETE FROM user_muted_words WHERE id = ?')
        .bind(mutedWordId),
      rawDb
        .prepare('DELETE FROM comments WHERE id IN (?, ?)')
        .bind(commentNormalId, commentMutedId),
      rawDb
        .prepare('DELETE FROM post_mentions WHERE post_id IN (?, ?, ?)')
        .bind(multiThreadRootId, multiThreadMidId, multiThreadEndId),
      rawDb
        .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?, ?, ?)')
        .bind(
          singleThreadPostId,
          multiThreadRootId,
          multiThreadMidId,
          multiThreadEndId,
          followersOnlyPostId,
          mediaPostId,
        ),
      rawDb
        .prepare('DELETE FROM user_follows WHERE follower_id = ?')
        .bind(followerViewerId),
      rawDb
        .prepare('DELETE FROM user_blocks WHERE blocker_id = ?')
        .bind(authorId),
      rawDb
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?, ?)')
        .bind(authorId, viewerId, followerViewerId, blockedViewerId),
      rawDb
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?, ?)')
        .bind(
          authorId,
          viewerId,
          followerViewerId,
          blockedViewerId,
          inactiveUserId,
        ),
    ]);
    await disposeProxy();
  });

  it('GET /api/posts/:id uses single-hop session preflight, deduplicates user_blocks check, and skips hydratePosts for single-post thread', async () => {
    const trace = createTrace();
    const tracedDb = createTracingD1(rawDb, trace);

    const res = await req(
      `/api/posts/${singleThreadPostId}`,
      tracedDb,
      viewerToken,
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      post: {
        id: string;
        canReply: boolean;
        replyDisabledReason?: string | null;
        canQuote: boolean;
        quoteDisabledReason?: string | null;
      };
      comments: Array<{ id: string }>;
      threadPosts: Array<{ id: string }>;
    };

    // Policy evaluation matches expectations (viewer does not follow author, author does not follow viewer)
    assert.equal(body.post.id, singleThreadPostId);
    assert.equal(body.post.canReply, false);
    assert.equal(body.post.replyDisabledReason, REPLY_POLICY_FOLLOWING_REASON);
    assert.equal(body.post.canQuote, false);
    assert.equal(body.post.quoteDisabledReason, QUOTE_POLICY_FOLLOWERS_REASON);

    // Muted words filtering still applied to comments
    assert.deepEqual(
      body.comments.map((c) => c.id),
      [commentNormalId],
    );

    // Single-post thread contains the serialized main post without calling hydratePosts
    assert.equal(body.threadPosts.length, 1);
    assert.deepEqual(body.threadPosts[0], body.post);

    // 1) No standalone hasActiveMutedWords preflight query
    const queries = allQueries(trace);
    assert.equal(
      queries.filter((q) => isStandaloneMutedWordsPreflight(q.sql)).length,
      0,
    );

    // 2) Exactly 1 D1 round-trip before the main batch (session query with EXISTS muted words)
    assert.equal(trace.roundTrips.length, 3);
    assert.equal(trace.roundTrips[0].kind, 'single');
    assert.ok(trace.roundTrips[0].queries[0].sql.includes('FROM sessions s'));
    assert.ok(
      trace.roundTrips[0].queries[0].sql.includes('has_active_muted_words'),
    );
    assert.equal(trace.roundTrips[1].kind, 'batch');
    assert.equal(trace.roundTrips[2].kind, 'batch');

    // 3) followUpStmts batch contains only 1 bidirectional user_blocks query
    const followUpBlockQueries = trace.roundTrips[2].queries.filter((q) =>
      q.sql.includes('SELECT 1 AS ok FROM user_blocks'),
    );
    assert.equal(followUpBlockQueries.length, 1);
  });

  it('GET /api/posts/:id shares blocked state across both reply and quote permissions when blocked', async () => {
    const trace = createTrace();
    const tracedDb = createTracingD1(rawDb, trace);

    const res = await req(
      `/api/posts/${singleThreadPostId}`,
      tracedDb,
      blockedViewerToken,
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      post: {
        canReply: boolean;
        replyDisabledReason?: string | null;
        canQuote: boolean;
        quoteDisabledReason?: string | null;
      };
    };

    assert.equal(body.post.canReply, false);
    assert.equal(body.post.replyDisabledReason, REPLY_BLOCKED_REASON);
    assert.equal(body.post.canQuote, false);
    assert.equal(body.post.quoteDisabledReason, QUOTE_BLOCKED_REASON);

    // Only 1 bidirectional user_blocks query in followUpStmts
    const followUpBlockQueries = trace.roundTrips[2].queries.filter((q) =>
      q.sql.includes('SELECT 1 AS ok FROM user_blocks'),
    );
    assert.equal(followUpBlockQueries.length, 1);
  });

  it('GET /api/posts/:id hydrates only non-main thread posts and preserves threadPosts order with serializedMainPost', async () => {
    const trace = createTrace();
    const tracedDb = createTracingD1(rawDb, trace);

    const res = await req(
      `/api/posts/${multiThreadMidId}`,
      tracedDb,
      viewerToken,
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      post: { id: string; content: string };
      threadPosts: Array<{ id: string; content: string }>;
    };

    assert.equal(body.post.id, multiThreadMidId);
    assert.deepEqual(
      body.threadPosts.map((p) => p.id),
      [multiThreadRootId, multiThreadMidId, multiThreadEndId],
    );
    assert.deepEqual(body.threadPosts[1], body.post);

    // The 4th round-trip is hydratePosts for the other thread posts: none of its bound params should include multiThreadMidId
    assert.ok(trace.roundTrips.length >= 4);
    const hydrateQueries = trace.roundTrips[3].queries;
    assert.ok(hydrateQueries.length > 0);
    for (const q of hydrateQueries) {
      assert.equal(
        q.params.includes(multiThreadMidId),
        false,
        `hydratePosts should not re-query main post ${multiThreadMidId}, got SQL: ${q.sql}`,
      );
    }
  });

  it('GET /api/posts/:id/comments reuses single-hop session preflight and preserves muted word filtering', async () => {
    const trace = createTrace();
    const tracedDb = createTracingD1(rawDb, trace);

    const res = await req(
      `/api/posts/${singleThreadPostId}/comments`,
      tracedDb,
      viewerToken,
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      comments: Array<{ id: string }>;
    };

    // Muted comment is filtered out
    assert.deepEqual(
      body.comments.map((c) => c.id),
      [commentNormalId],
    );

    // No standalone hasActiveMutedWords preflight query
    const queries = allQueries(trace);
    assert.equal(
      queries.filter((q) => isStandaloneMutedWordsPreflight(q.sql)).length,
      0,
    );

    // First round-trip is single-hop session query, second is the main comments batch
    assert.equal(trace.roundTrips[0].kind, 'single');
    assert.ok(trace.roundTrips[0].queries[0].sql.includes('FROM sessions s'));
    assert.equal(trace.roundTrips[1].kind, 'batch');
  });

  it('GET /api/users/:id/activity?tab=bookmarks&collectionId=<id> batches session and bookmark_collections in 1 round-trip and preserves 401/403/404 boundaries', async () => {
    // 1) Authenticated valid own collection: 1 batch round-trip before main bookmarks query
    const trace = createTrace();
    const tracedDb = createTracingD1(rawDb, trace);

    const okRes = await req(
      `/api/users/me/activity?tab=bookmarks&collectionId=${viewerCollectionId}`,
      tracedDb,
      viewerToken,
    );
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as {
      items: Array<{ id: string }>;
      total: number;
    };
    assert.equal(okBody.total, 1);
    assert.deepEqual(
      okBody.items.map((p) => p.id),
      [singleThreadPostId],
    );

    const okQueries = allQueries(trace);
    assert.equal(
      okQueries.filter((q) => isStandaloneMutedWordsPreflight(q.sql)).length,
      0,
    );
    assert.equal(trace.roundTrips[0].kind, 'batch');
    assert.equal(trace.roundTrips[0].queries.length, 2);
    assert.ok(trace.roundTrips[0].queries[0].sql.includes('FROM sessions s'));
    assert.ok(
      trace.roundTrips[0].queries[1].sql.includes('FROM bookmark_collections'),
    );
    // No separate bookmark_collections round-trip after the first batch
    const laterCollectionQueries = trace.roundTrips
      .slice(1)
      .flatMap((rt) => rt.queries)
      .filter((q) => q.sql.includes('FROM bookmark_collections'));
    assert.equal(laterCollectionQueries.length, 0);

    // 2) uncategorized does NOT query bookmark_collections
    const uncatTrace = createTrace();
    const uncatRes = await req(
      '/api/users/me/activity?tab=bookmarks&collectionId=uncategorized',
      createTracingD1(rawDb, uncatTrace),
      viewerToken,
    );
    assert.equal(uncatRes.status, 200);
    const uncatBody = (await uncatRes.json()) as {
      items: Array<{ id: string }>;
    };
    assert.deepEqual(
      uncatBody.items.map((p) => p.id),
      [multiThreadRootId],
    );
    assert.equal(uncatTrace.roundTrips[0].kind, 'single');
    assert.equal(
      allQueries(uncatTrace).filter((q) =>
        q.sql.includes('FROM bookmark_collections'),
      ).length,
      0,
    );

    // 3) 401 when unauthenticated (me & explicit id)
    const unauthMeRes = await req(
      `/api/users/me/activity?tab=bookmarks&collectionId=${viewerCollectionId}`,
      rawDb,
    );
    assert.equal(unauthMeRes.status, 401);
    assert.deepEqual(await unauthMeRes.json(), { error: '请先登录' });

    const unauthIdRes = await req(
      `/api/users/${viewerId}/activity?tab=bookmarks&collectionId=${viewerCollectionId}`,
      rawDb,
    );
    assert.equal(unauthIdRes.status, 401);
    assert.deepEqual(await unauthIdRes.json(), { error: '请先登录' });

    // 4) 403 when viewing another user's bookmarks list (even if collectionId does not exist)
    const otherListRes = await req(
      `/api/users/${authorId}/activity?tab=bookmarks&collectionId=nonexistent_col`,
      rawDb,
      viewerToken,
    );
    assert.equal(otherListRes.status, 403);
    assert.deepEqual(await otherListRes.json(), {
      error: '无权查看他人的收藏列表',
    });

    // 5) 404 when collection does not exist
    const notFoundRes = await req(
      '/api/users/me/activity?tab=bookmarks&collectionId=nonexistent_col_xyz',
      rawDb,
      viewerToken,
    );
    assert.equal(notFoundRes.status, 404);
    assert.deepEqual(await notFoundRes.json(), { error: '收藏夹不存在' });

    // 6) 403 when accessing another user's private collection
    const forbiddenColRes = await req(
      `/api/users/me/activity?tab=bookmarks&collectionId=${authorCollectionId}`,
      rawDb,
      viewerToken,
    );
    assert.equal(forbiddenColRes.status, 403);
    assert.deepEqual(await forbiddenColRes.json(), {
      error: '无权访问他人的私密收藏夹',
    });
  });

  it('GET /api/users/:id/activity?tab=posts batches block and follow preflight in 1 round-trip for authenticated other-user views and preserves block/404/search semantics', async () => {
    // 1) Authenticated non-follower viewing author's default tab=posts
    const nonFollowerTrace = createTrace();
    const nonFollowerRes = await req(
      `/api/users/${authorId}/activity?tab=posts&limit=10`,
      createTracingD1(rawDb, nonFollowerTrace),
      viewerToken,
    );
    assert.equal(nonFollowerRes.status, 200);
    const nonFollowerBody = (await nonFollowerRes.json()) as {
      tab: string;
      items: Array<{ id: string }>;
      total: number;
    };
    assert.equal(nonFollowerBody.tab, 'posts');
    assert.equal(
      nonFollowerBody.items.some((p) => p.id === followersOnlyPostId),
      false,
      'Non-follower should not see followers-only post',
    );
    assert.equal(
      nonFollowerBody.items.some((p) => p.id === mediaPostId),
      true,
    );

    // Round-trip 0: session; Round-trip 1: batched [block, user_follows]; Round-trip 2: main activity batch (with target user check)
    assert.equal(nonFollowerTrace.roundTrips[0].kind, 'single');
    assert.ok(
      nonFollowerTrace.roundTrips[0].queries[0].sql.includes('FROM sessions s'),
    );
    assert.equal(nonFollowerTrace.roundTrips[1].kind, 'batch');
    assert.equal(nonFollowerTrace.roundTrips[1].queries.length, 2);
    assert.ok(
      nonFollowerTrace.roundTrips[1].queries[0].sql.includes(
        'FROM user_blocks',
      ),
    );
    assert.ok(
      nonFollowerTrace.roundTrips[1].queries[1].sql.includes(
        'FROM user_follows',
      ),
    );
    assert.equal(nonFollowerTrace.roundTrips[2].kind, 'batch');
    assert.equal(nonFollowerTrace.roundTrips[2].queries.length, 3);
    assert.ok(
      nonFollowerTrace.roundTrips[2].queries[0].sql.includes(
        "SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1",
      ),
    );

    // No separate standalone user_follows preflight query after the preflight batch
    const isStandaloneFollowCheck = (sql: string) =>
      sql
        .replace(/\s+/g, ' ')
        .trim()
        .startsWith('SELECT 1 AS ok FROM user_follows');
    const laterFollowQueries = nonFollowerTrace.roundTrips
      .slice(2)
      .flatMap((rt) => rt.queries)
      .filter((q) => isStandaloneFollowCheck(q.sql));
    assert.equal(laterFollowQueries.length, 0);

    // 2) Authenticated follower viewing author's default tab=posts sees followers-only post via prefetched follow state
    const followerTrace = createTrace();
    const followerRes = await req(
      `/api/users/${authorId}/activity?tab=posts&limit=10`,
      createTracingD1(rawDb, followerTrace),
      followerViewerToken,
    );
    assert.equal(followerRes.status, 200);
    const followerBody = (await followerRes.json()) as {
      items: Array<{ id: string }>;
    };
    assert.equal(
      followerBody.items.some((p) => p.id === followersOnlyPostId),
      true,
      'Follower should see followers-only post',
    );
    assert.equal(followerTrace.roundTrips[1].kind, 'batch');
    assert.equal(followerTrace.roundTrips[1].queries.length, 2);
    assert.equal(
      followerTrace.roundTrips
        .slice(2)
        .flatMap((rt) => rt.queries)
        .filter((q) => isStandaloneFollowCheck(q.sql)).length,
      0,
    );

    // 3) Blocked viewer short-circuits immediately after preflight batch and does not execute main query
    const blockedTrace = createTrace();
    const blockedRes = await req(
      `/api/users/${authorId}/activity?tab=posts`,
      createTracingD1(rawDb, blockedTrace),
      blockedViewerToken,
    );
    assert.equal(blockedRes.status, 200);
    assert.deepEqual(await blockedRes.json(), {
      tab: 'posts',
      items: [],
      total: 0,
    });
    assert.equal(blockedTrace.roundTrips.length, 2);
    assert.equal(blockedTrace.roundTrips[1].kind, 'batch');

    // 4) Authenticated viewing tab=posts with search filters does NOT attach user_follows to preflight
    const searchTrace = createTrace();
    const searchRes = await req(
      `/api/users/${authorId}/activity?tab=posts&q=${encodeURIComponent('带图片的公开动态')}`,
      createTracingD1(rawDb, searchTrace),
      viewerToken,
    );
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as {
      items: Array<{ id: string }>;
      total: number;
    };
    assert.equal(searchBody.total, 1);
    assert.deepEqual(
      searchBody.items.map((p) => p.id),
      [mediaPostId],
    );
    assert.equal(searchTrace.roundTrips[1].kind, 'single');
    assert.equal(
      allQueries(searchTrace).filter((q) => isStandaloneFollowCheck(q.sql))
        .length,
      0,
    );

    // 5) Authenticated viewing nonexistent or inactive target user still returns 404
    const missingRes = await req(
      `/api/users/${prefix}_does_not_exist/activity?tab=posts`,
      rawDb,
      viewerToken,
    );
    assert.equal(missingRes.status, 404);
    assert.deepEqual(await missingRes.json(), { error: '用户不存在' });

    const inactiveRes = await req(
      `/api/users/${inactiveUserId}/activity?tab=posts`,
      rawDb,
      viewerToken,
    );
    assert.equal(inactiveRes.status, 404);
    assert.deepEqual(await inactiveRes.json(), { error: '用户不存在' });

    const inactiveCommentsRes = await req(
      `/api/users/${inactiveUserId}/activity?tab=comments`,
      rawDb,
      viewerToken,
    );
    assert.equal(inactiveCommentsRes.status, 404);
    assert.deepEqual(await inactiveCommentsRes.json(), { error: '用户不存在' });
  });

  it('GET /api/users/:id/activity skips redundant users existence query for anonymous and self views across all 5 non-bookmark tabs', async () => {
    const tabs = ['posts', 'media', 'likes', 'comments', 'replies'] as const;

    // 1) Anonymous viewer: users table active check runs exactly once (preflight only), main batch has 2 statements
    for (const tab of tabs) {
      const anonTrace = createTrace();
      const anonRes = await req(
        `/api/users/${authorId}/activity?tab=${tab}&limit=10`,
        createTracingD1(rawDb, anonTrace),
      );
      assert.equal(anonRes.status, 200, `Expected 200 for anon tab=${tab}`);
      const anonBody = (await anonRes.json()) as {
        tab: string;
        items: unknown[];
        total: number;
      };
      assert.equal(anonBody.tab, tab);
      assert.ok(anonBody.total >= 1, `Expected total >= 1 for anon tab=${tab}`);

      const userActiveQueries = allQueries(anonTrace).filter((q) =>
        q.sql.includes("FROM users WHERE id = ? AND status = 'active' LIMIT 1"),
      );
      assert.equal(
        userActiveQueries.length,
        1,
        `Expected exactly 1 users active check for anon tab=${tab}, got ${userActiveQueries.length}`,
      );
      assert.equal(anonTrace.roundTrips[0].kind, 'single');
      assert.equal(anonTrace.roundTrips[1].kind, 'batch');
      assert.equal(
        anonTrace.roundTrips[1].queries.length,
        2,
        `Expected main batch to contain only [count, list] for anon tab=${tab}`,
      );
    }

    // 2) Authenticated self-profile: zero redundant target-user checks in runUserActivityBatch
    for (const tab of tabs) {
      const selfTrace = createTrace();
      const selfRes = await req(
        `/api/users/me/activity?tab=${tab}&limit=10`,
        createTracingD1(rawDb, selfTrace),
        authorToken,
      );
      assert.equal(selfRes.status, 200, `Expected 200 for self tab=${tab}`);
      const selfBody = (await selfRes.json()) as {
        tab: string;
        items: Array<{ id?: string }>;
        total: number;
      };
      assert.equal(selfBody.tab, tab);
      assert.ok(selfBody.total >= 1, `Expected total >= 1 for self tab=${tab}`);
      if (tab === 'posts') {
        assert.equal(
          selfBody.items.some((p) => p.id === followersOnlyPostId),
          true,
          'Self view should see own followers-only post',
        );
      }

      const targetUserQueries = allQueries(selfTrace).filter((q) =>
        q.sql.includes(
          "SELECT id FROM users WHERE id = ? AND status = 'active' LIMIT 1",
        ),
      );
      assert.equal(
        targetUserQueries.length,
        0,
        `Expected 0 redundant target-user checks for self tab=${tab}, got ${targetUserQueries.length}`,
      );
      assert.equal(selfTrace.roundTrips[0].kind, 'single');
      assert.equal(selfTrace.roundTrips[1].kind, 'batch');
      assert.equal(
        selfTrace.roundTrips[1].queries.length,
        2,
        `Expected main batch to contain only [count, list] for self tab=${tab}`,
      );
    }
  });
});
