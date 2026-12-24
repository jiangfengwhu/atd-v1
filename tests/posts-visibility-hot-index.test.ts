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
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import {
  invalidatePublicPostCountCache,
  postRoutes,
} from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

interface CapturedQuery {
  sql: string;
  params: unknown[];
}

function createTracingD1(
  rawDb: D1Database,
  captured: CapturedQuery[],
): D1Database {
  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            captured.push({ sql, params });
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
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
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
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

describe('idx_posts_visibility_hot composite index and GET /api/posts?sort=hot', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `pvh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const authorId = `${prefix}_author`;
  const viewerId = `${prefix}_viewer`;
  const sessionToken = `${prefix}_session_token`;
  const viewerCookie = `${USER_SESSION_COOKIE}=${sessionToken}`;
  const hotTag = `hotidx${Math.random().toString(36).slice(2, 8)}`;

  // High likes_count values ensure seeded posts deterministically appear at the top of the hot feed.
  const postTopLikes = `${prefix}_post_1_top_likes`;
  const postTieMoreComments = `${prefix}_post_2_tie_comments`;
  const postTieNewer = `${prefix}_post_3_tie_newer`;
  const postTieOlder = `${prefix}_post_4_tie_older`;
  const postUnlistedHigh = `${prefix}_post_unlisted_high`;
  const postFollowersHigh = `${prefix}_post_followers_high`;
  const postThreadReplyHigh = `${prefix}_post_reply_high`;

  const seededPostIds = [
    postTopLikes,
    postTieMoreComments,
    postTieNewer,
    postTieOlder,
    postUnlistedHigh,
    postFollowersHigh,
    postThreadReplyHigh,
  ];

  async function explainPlan(
    sql: string,
    params: unknown[],
  ): Promise<string[]> {
    const res = await rawDb
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind(...params)
      .all<{ detail: string }>();
    return (res.results ?? []).map((row) => String(row.detail));
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-12-24T00:00:00.000Z';
    const sessionExpires = '2099-01-01T00:00:00.000Z';
    const tokenHash = await sha256Hex(sessionToken);

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'seed_a', ?, ?),
                  (?, ?, ?, ?, 'seed_v', ?, ?)`,
        )
        .bind(
          authorId,
          `${authorId}@example.com`,
          `HotAuthor_${prefix}`,
          `hotauthor_${prefix}`.toLowerCase(),
          now,
          now,
          viewerId,
          `${viewerId}@example.com`,
          `HotViewer_${prefix}`,
          `hotviewer_${prefix}`.toLowerCase(),
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`${prefix}_sess`, viewerId, tokenHash, sessionExpires, now),
      rawDb
        .prepare(
          `INSERT INTO posts (
             id, author_id, content, image_url, tags_json,
             likes_count, comments_count, visibility, parent_post_id,
             created_at, updated_at
           )
           VALUES
             (?, ?, 'Hot #1 highest likes', '', ?, 900005, 10, 'public', NULL, '2026-12-24T01:00:00.000Z', '2026-12-24T01:00:00.000Z'),
             (?, ?, 'Hot #2 same likes more comments', '', ?, 900004, 50, 'public', NULL, '2026-12-24T01:00:00.000Z', '2026-12-24T01:00:00.000Z'),
             (?, ?, 'Hot #3 same likes and comments newer', '', ?, 900004, 20, 'public', NULL, '2026-12-24T02:00:00.000Z', '2026-12-24T02:00:00.000Z'),
             (?, ?, 'Hot #4 same likes and comments older', '', ?, 900004, 20, 'public', NULL, '2026-12-24T01:00:00.000Z', '2026-12-24T01:00:00.000Z'),
             (?, ?, 'Unlisted post with higher likes', '', ?, 999999, 99, 'unlisted', NULL, '2026-12-24T03:00:00.000Z', '2026-12-24T03:00:00.000Z'),
             (?, ?, 'Followers-only post with higher likes', '', ?, 999998, 99, 'followers', NULL, '2026-12-24T03:00:00.000Z', '2026-12-24T03:00:00.000Z'),
             (?, ?, 'Thread reply with higher likes', '', '[]', 999997, 99, 'public', ?, '2026-12-24T03:00:00.000Z', '2026-12-24T03:00:00.000Z')`,
        )
        .bind(
          postTopLikes,
          authorId,
          JSON.stringify([hotTag]),
          postTieMoreComments,
          authorId,
          JSON.stringify([hotTag]),
          postTieNewer,
          authorId,
          JSON.stringify([hotTag]),
          postTieOlder,
          authorId,
          JSON.stringify([hotTag]),
          postUnlistedHigh,
          authorId,
          JSON.stringify([hotTag]),
          postFollowersHigh,
          authorId,
          JSON.stringify([hotTag]),
          postThreadReplyHigh,
          authorId,
          postTopLikes,
        ),
      rawDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at)
           VALUES
             (?, ?, '2026-12-24T01:00:00.000Z'),
             (?, ?, '2026-12-24T01:00:00.000Z'),
             (?, ?, '2026-12-24T02:00:00.000Z'),
             (?, ?, '2026-12-24T01:00:00.000Z'),
             (?, ?, '2026-12-24T03:00:00.000Z'),
             (?, ?, '2026-12-24T03:00:00.000Z')`,
        )
        .bind(
          postTopLikes,
          hotTag,
          postTieMoreComments,
          hotTag,
          postTieNewer,
          hotTag,
          postTieOlder,
          hotTag,
          postUnlistedHigh,
          hotTag,
          postFollowersHigh,
          hotTag,
        ),
    ]);

    invalidatePublicApiCache();
    invalidatePublicPostCountCache();
  });

  after(async () => {
    try {
      invalidatePublicApiCache();
      invalidatePublicPostCountCache();
      const placeholders = seededPostIds.map(() => '?').join(', ');
      await rawDb.batch([
        rawDb
          .prepare(`DELETE FROM post_tags WHERE post_id IN (${placeholders})`)
          .bind(...seededPostIds),
        rawDb
          .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
          .bind(...seededPostIds),
        rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').bind(viewerId),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(authorId, viewerId),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('creates idx_posts_visibility_hot while preserving legacy idx_posts_hot', async () => {
    const res = await rawDb
      .prepare(
        `SELECT name, sql
         FROM sqlite_master
         WHERE type = 'index'
           AND tbl_name = 'posts'
           AND name IN ('idx_posts_visibility_hot', 'idx_posts_hot')
         ORDER BY name ASC`,
      )
      .all<{ name: string; sql: string }>();

    const names = (res.results ?? []).map((row) => row.name);
    assert.deepEqual(names, ['idx_posts_hot', 'idx_posts_visibility_hot']);

    const visibilityHotIndex = (res.results ?? []).find(
      (row) => row.name === 'idx_posts_visibility_hot',
    );
    assert.ok(visibilityHotIndex?.sql);
    assert.match(
      visibilityHotIndex.sql,
      /ON\s+posts\s*\(\s*visibility\s*,\s*likes_count\s+DESC\s*,\s*comments_count\s+DESC\s*,\s*created_at\s+DESC\s*\)/i,
    );
  });

  it('EXPLAIN QUERY PLAN hits idx_posts_visibility_hot without TEMP B-TREE for direct, anonymous, and authenticated hot feed queries', async () => {
    // 1) Direct public hot feed SQL
    const directPlan = await explainPlan(
      `SELECT p.id, p.likes_count, p.comments_count, p.created_at
       FROM posts p
       WHERE p.visibility = 'public' AND p.parent_post_id IS NULL
       ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC
       LIMIT ? OFFSET ?`,
      [25, 0],
    );
    const directPlanText = directPlan.join('\n');
    assert.match(directPlanText, /USING INDEX idx_posts_visibility_hot/);
    assert.doesNotMatch(directPlanText, /USE TEMP B-TREE FOR ORDER BY/i);

    // 2) Actual anonymous GET /api/posts?sort=hot query
    invalidatePublicApiCache();
    invalidatePublicPostCountCache();
    const anonCaptured: CapturedQuery[] = [];
    const anonRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=hot&limit=4&offset=0'),
      { DB: createTracingD1(rawDb, anonCaptured) } as never,
    );
    assert.equal(anonRes.status, 200);

    const anonHotQueries = anonCaptured.filter((q) =>
      q.sql.includes(
        'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC',
      ),
    );
    assert.equal(
      anonHotQueries.length,
      1,
      `Expected 1 anonymous hot list query, got ${anonHotQueries.length}`,
    );
    const anonPlan = await explainPlan(
      anonHotQueries[0].sql,
      anonHotQueries[0].params,
    );
    const anonPlanText = anonPlan.join('\n');
    assert.match(anonPlanText, /USING INDEX idx_posts_visibility_hot/);
    assert.doesNotMatch(anonPlanText, /USE TEMP B-TREE FOR ORDER BY/i);

    // 3) Actual authenticated GET /api/posts?sort=hot query (bypasses public edge cache)
    const authCaptured: CapturedQuery[] = [];
    const authRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=hot&limit=4&offset=0', {
        headers: { cookie: viewerCookie },
      }),
      { DB: createTracingD1(rawDb, authCaptured) } as never,
    );
    assert.equal(authRes.status, 200);

    const authHotQueries = authCaptured.filter((q) =>
      q.sql.includes(
        'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC',
      ),
    );
    assert.equal(
      authHotQueries.length,
      1,
      `Expected 1 authenticated hot list query, got ${authHotQueries.length}`,
    );
    const authPlan = await explainPlan(
      authHotQueries[0].sql,
      authHotQueries[0].params,
    );
    const authPlanText = authPlan.join('\n');
    assert.match(authPlanText, /USING INDEX idx_posts_visibility_hot/);
    assert.doesNotMatch(authPlanText, /USE TEMP B-TREE FOR ORDER BY/i);
  });

  it('returns consistent hot feed ordering and pagination between anonymous and authenticated requests', async () => {
    invalidatePublicApiCache();
    invalidatePublicPostCountCache();

    const expectedTopOrder = [
      postTopLikes,
      postTieMoreComments,
      postTieNewer,
      postTieOlder,
    ];

    const countRow = await rawDb
      .prepare(
        "SELECT COUNT(*) AS total FROM posts WHERE visibility = 'public' AND parent_post_id IS NULL",
      )
      .first<{ total: number }>();
    const totalPublicPosts = Number(countRow?.total ?? 0);
    assert.ok(totalPublicPosts >= expectedTopOrder.length);

    // Page 1 (limit=2, offset=0)
    const [anonPage1Res, authPage1Res] = await Promise.all([
      app.fetch(
        new Request('http://127.0.0.1/api/posts?sort=hot&limit=2&offset=0'),
        { DB: rawDb } as never,
      ),
      app.fetch(
        new Request('http://127.0.0.1/api/posts?sort=hot&limit=2&offset=0', {
          headers: { cookie: viewerCookie },
        }),
        { DB: rawDb } as never,
      ),
    ]);
    assert.equal(anonPage1Res.status, 200);
    assert.equal(authPage1Res.status, 200);

    const anonPage1 = (await anonPage1Res.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };
    const authPage1 = (await authPage1Res.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };

    assert.deepEqual(
      anonPage1.posts.map((p) => p.id),
      expectedTopOrder.slice(0, 2),
    );
    assert.deepEqual(
      authPage1.posts.map((p) => p.id),
      expectedTopOrder.slice(0, 2),
    );
    assert.equal(anonPage1.hasMore, true);
    assert.equal(authPage1.hasMore, true);
    assert.equal(anonPage1.total, totalPublicPosts);
    assert.equal(authPage1.total, 3);

    // Page 2 (limit=2, offset=2)
    const [anonPage2Res, authPage2Res] = await Promise.all([
      app.fetch(
        new Request('http://127.0.0.1/api/posts?sort=hot&limit=2&offset=2'),
        { DB: rawDb } as never,
      ),
      app.fetch(
        new Request('http://127.0.0.1/api/posts?sort=hot&limit=2&offset=2', {
          headers: { cookie: viewerCookie },
        }),
        { DB: rawDb } as never,
      ),
    ]);
    assert.equal(anonPage2Res.status, 200);
    assert.equal(authPage2Res.status, 200);

    const anonPage2 = (await anonPage2Res.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };
    const authPage2 = (await authPage2Res.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };

    assert.deepEqual(
      anonPage2.posts.map((p) => p.id),
      expectedTopOrder.slice(2, 4),
    );
    assert.deepEqual(
      authPage2.posts.map((p) => p.id),
      expectedTopOrder.slice(2, 4),
    );
    assert.equal(anonPage2.hasMore, authPage2.hasMore);
    assert.equal(anonPage2.total, authPage2.total);

    // Tag-filtered hot query still excludes non-public posts and keeps identical order & total
    const [anonTagRes, authTagRes] = await Promise.all([
      app.fetch(
        new Request(
          `http://127.0.0.1/api/posts?sort=hot&tag=${encodeURIComponent(hotTag)}&limit=10&offset=0`,
        ),
        { DB: rawDb } as never,
      ),
      app.fetch(
        new Request(
          `http://127.0.0.1/api/posts?sort=hot&tag=${encodeURIComponent(hotTag)}&limit=10&offset=0`,
          { headers: { cookie: viewerCookie } },
        ),
        { DB: rawDb } as never,
      ),
    ]);
    assert.equal(anonTagRes.status, 200);
    assert.equal(authTagRes.status, 200);

    const anonTag = (await anonTagRes.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };
    const authTag = (await authTagRes.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };

    assert.deepEqual(
      anonTag.posts.map((p) => p.id),
      expectedTopOrder,
    );
    assert.deepEqual(
      authTag.posts.map((p) => p.id),
      expectedTopOrder,
    );
    assert.equal(anonTag.hasMore, false);
    assert.equal(authTag.hasMore, false);
    assert.equal(anonTag.total, expectedTopOrder.length);
    assert.equal(authTag.total, expectedTopOrder.length);
  });
});
