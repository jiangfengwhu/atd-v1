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
import {
  ensureAdminConfig,
  invalidateSiteNameCache,
} from '../src/lib/admin-config';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import { adminRoutes } from '../src/routes/admin';
import {
  invalidatePublicPostCountCache,
  postRoutes,
} from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/admin', adminRoutes);

interface CapturedQuery {
  sql: string;
  params: unknown[];
}

interface QueryTrace {
  roundTrips: number;
  statementsExecuted: number;
  queries: CapturedQuery[];
}

function createTrace(): QueryTrace {
  return {
    roundTrips: 0,
    statementsExecuted: 0,
    queries: [],
  };
}

function createTracingD1(
  rawDb: D1Database,
  trace: QueryTrace,
  options?: { delayMs?: number },
): D1Database {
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
            trace.roundTrips += 1;
            trace.statementsExecuted += 1;
            trace.queries.push({ sql, params });
            if (options?.delayMs) {
              await new Promise((resolve) =>
                setTimeout(resolve, options.delayMs),
              );
            }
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
          trace.roundTrips += 1;
          trace.statementsExecuted += statements.length;
          if (options?.delayMs) {
            await new Promise((resolve) =>
              setTimeout(resolve, options.delayMs),
            );
          }
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            trace.queries.push({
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

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

describe('Feed query consolidation, lightweight pagination, following CTE, and edge cache headers', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `fopt_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const authorFollowedId = `${prefix}_followed`;
  const authorBlockedId = `${prefix}_blocked`;
  const authorMutedId = `${prefix}_muted`;
  const sessionToken = `${prefix}_sess_token_0123456789`;
  const viewerCookie = `session_token=${sessionToken}`;
  const adminToken = `${prefix}_admin_token_0123456789`;
  const adminCookie = `admin_session=${adminToken}`;

  const followedPostIds: string[] = [];
  const repostedPostId = `${prefix}_reposted_post`;
  const blockedPostId = `${prefix}_blocked_post`;
  const mutedPostId = `${prefix}_muted_post`;

  let originalSiteName = 'dev社区';

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const config = await ensureAdminConfig(rawDb);
    originalSiteName = config.site_name;

    const baseMs = Date.now();
    const now = new Date(baseMs).toISOString();
    const tokenHash = await sha256Hex(sessionToken);
    const adminTokenHash = await sha256Hex(adminToken);

    const seedStmts: D1PreparedStatement[] = [
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'FeedViewer', 'seedV', ?, ?)`,
        )
        .bind(viewerId, `${viewerId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'FollowedAuthor', 'seedF', ?, ?)`,
        )
        .bind(authorFollowedId, `${authorFollowedId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'BlockedAuthor', 'seedB', ?, ?)`,
        )
        .bind(authorBlockedId, `${authorBlockedId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'MutedAuthor', 'seedM', ?, ?)`,
        )
        .bind(authorMutedId, `${authorMutedId}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(tokenHash, viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO admin_sessions (token_hash, expires_at, created_at)
           VALUES (?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(adminTokenHash, now),
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, authorFollowedId, now),
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, authorMutedId, now),
      rawDb
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, authorBlockedId, now),
      rawDb
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, expires_at, mute_notifications, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', 1, ?)`,
        )
        .bind(viewerId, authorMutedId, now),
    ];

    // Seed 5 clean posts from followed author (no mentions, tickets, polls, quotes)
    for (let i = 1; i <= 5; i += 1) {
      const pid = `${prefix}_followed_post_${i}`;
      followedPostIds.push(pid);
      const ts = new Date(baseMs + i * 1000).toISOString();
      seedStmts.push(
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', ?, 0, ?, ?)`,
          )
          .bind(pid, authorFollowedId, `Clean followed post ${i}`, i, ts, ts),
      );
    }

    // Seed reposted post (liked, bookmarked, reposted by viewer; also reposted by followed author)
    const repostPostTs = new Date(baseMs + 6000).toISOString();
    const followedRepostTs = new Date(baseMs + 8000).toISOString();
    const viewerRepostTs = new Date(baseMs + 9000).toISOString();
    const blockedPostTs = new Date(baseMs + 10_000).toISOString();
    const mutedPostTs = new Date(baseMs + 11_000).toISOString();
    seedStmts.push(
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Reposted post content', '', '[]', 10, 0, ?, ?)`,
        )
        .bind(repostedPostId, viewerId, repostPostTs, repostPostTs),
      rawDb
        .prepare(
          `INSERT INTO post_likes (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(repostedPostId, viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO post_bookmarks (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(repostedPostId, viewerId, now),
      rawDb
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(repostedPostId, viewerId, viewerRepostTs),
      rawDb
        .prepare(
          `INSERT INTO post_reposts (post_id, user_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(repostedPostId, authorFollowedId, followedRepostTs),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Should be hidden by block', '', '[]', 99, 0, ?, ?)`,
        )
        .bind(blockedPostId, authorBlockedId, blockedPostTs, blockedPostTs),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Should be hidden by mute', '', '[]', 99, 0, ?, ?)`,
        )
        .bind(mutedPostId, authorMutedId, mutedPostTs, mutedPostTs),
    );

    await rawDb.batch(seedStmts);
  });

  after(async () => {
    const allPostIds = [
      ...followedPostIds,
      repostedPostId,
      blockedPostId,
      mutedPostId,
    ];
    const allUserIds = [
      viewerId,
      authorFollowedId,
      authorBlockedId,
      authorMutedId,
    ];
    const postPlaceholders = allPostIds.map(() => '?').join(', ');
    const userPlaceholders = allUserIds.map(() => '?').join(', ');
    await rawDb.batch([
      rawDb
        .prepare(
          `DELETE FROM post_reposts WHERE post_id IN (${postPlaceholders})`,
        )
        .bind(...allPostIds),
      rawDb
        .prepare(
          `DELETE FROM post_likes WHERE post_id IN (${postPlaceholders})`,
        )
        .bind(...allPostIds),
      rawDb
        .prepare(
          `DELETE FROM post_bookmarks WHERE post_id IN (${postPlaceholders})`,
        )
        .bind(...allPostIds),
      rawDb
        .prepare(`DELETE FROM posts WHERE id IN (${postPlaceholders})`)
        .bind(...allPostIds),
      rawDb
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${userPlaceholders})`,
        )
        .bind(...allUserIds),
      rawDb
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${userPlaceholders})`,
        )
        .bind(...allUserIds),
      rawDb
        .prepare(
          `DELETE FROM user_mutes WHERE muter_id IN (${userPlaceholders})`,
        )
        .bind(...allUserIds),
      rawDb
        .prepare(`DELETE FROM sessions WHERE user_id IN (${userPlaceholders})`)
        .bind(...allUserIds),
      rawDb
        .prepare(`DELETE FROM users WHERE id IN (${userPlaceholders})`)
        .bind(...allUserIds),
      rawDb
        .prepare('UPDATE admin_config SET site_name = ? WHERE id = 1')
        .bind(originalSiteName),
    ]);
    invalidateSiteNameCache();
    invalidatePublicPostCountCache();
    await disposeProxy();
  });

  it('sets public Cache-Control on guest default feeds and private, no-store on filtered, cookie, and auth feeds', async () => {
    invalidateSiteNameCache();
    invalidatePublicPostCountCache();

    // 1) Guest default latest
    const guestLatestRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=5&offset=0'),
      { DB: rawDb } as never,
    );
    assert.equal(guestLatestRes.status, 200);
    assert.equal(
      guestLatestRes.headers.get('cache-control'),
      'public, s-maxage=15, stale-while-revalidate=45',
    );
    assert.equal(guestLatestRes.headers.get('vary'), 'Cookie');

    // 2) Guest default hot
    const guestHotRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=hot&limit=5&offset=0'),
      { DB: rawDb } as never,
    );
    assert.equal(guestHotRes.status, 200);
    assert.equal(
      guestHotRes.headers.get('cache-control'),
      'public, s-maxage=15, stale-while-revalidate=45',
    );
    assert.equal(guestHotRes.headers.get('vary'), 'Cookie');

    // 3) Guest with search filter -> private, no-store
    const guestFilteredRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&q=Clean&limit=5'),
      { DB: rawDb } as never,
    );
    assert.equal(guestFilteredRes.status, 200);
    assert.equal(
      guestFilteredRes.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(guestFilteredRes.headers.get('vary'), 'Cookie');

    // 4) Request carrying invalid session cookie -> must NOT be publicly cached
    const invalidCookieRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=5', {
        headers: { cookie: 'session_token=expired_or_invalid_token' },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(invalidCookieRes.status, 200);
    assert.equal(
      invalidCookieRes.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(invalidCookieRes.headers.get('vary'), 'Cookie');

    // 5) Authenticated latest -> private, no-store + viewer state + safety filtering
    const authRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=20&offset=0', {
        headers: { cookie: viewerCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(authRes.status, 200);
    assert.equal(authRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(authRes.headers.get('vary'), 'Cookie');

    const authBody = (await authRes.json()) as {
      posts: Array<{
        id: string;
        likedByMe: boolean;
        bookmarkedByMe: boolean;
        repostedByMe: boolean;
      }>;
      hasMore: boolean;
      total: number;
    };
    const returnedIds = new Set(authBody.posts.map((p) => p.id));
    assert.equal(returnedIds.has(blockedPostId), false);
    assert.equal(returnedIds.has(mutedPostId), false);
    const repostedItem = authBody.posts.find((p) => p.id === repostedPostId);
    assert.ok(repostedItem, 'Expected viewer reposted post in latest feed');
    assert.equal(repostedItem.likedByMe, true);
    assert.equal(repostedItem.bookmarkedByMe, true);
    assert.equal(repostedItem.repostedByMe, true);

    // 6) Authenticated from:me -> private, no-store
    const fromMeRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?q=from:me&limit=5', {
        headers: { cookie: viewerCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(fromMeRes.status, 200);
    assert.equal(fromMeRes.headers.get('cache-control'), 'private, no-store');
  });

  it('caches admin_config.site_name in Worker memory and invalidates on admin config update', async () => {
    invalidateSiteNameCache();

    const coldTrace = createTrace();
    const coldRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=3&offset=0'),
      { DB: createTracingD1(rawDb, coldTrace) } as never,
    );
    assert.equal(coldRes.status, 200);
    assert.ok(
      coldTrace.queries.some((q) => q.sql.includes('FROM admin_config')),
      'Cold request should query admin_config once',
    );

    const warmTrace = createTrace();
    const warmRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=3&offset=0'),
      { DB: createTracingD1(rawDb, warmTrace) } as never,
    );
    assert.equal(warmRes.status, 200);
    assert.equal(warmRes.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(
      warmTrace.roundTrips,
      0,
      'Warm identical guest feed should hit memory cache with 0 D1 round-trips',
    );

    // Different guest page (response cache miss) still reuses cached site_name & public post count
    const warmMissTrace = createTrace();
    const warmMissRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=4&offset=0'),
      { DB: createTracingD1(rawDb, warmMissTrace) } as never,
    );
    assert.equal(warmMissRes.status, 200);
    assert.equal(warmMissRes.headers.get('x-cache-status'), 'MISS');
    assert.equal(
      warmMissTrace.queries.some((q) => q.sql.includes('FROM admin_config')),
      false,
      'Warm miss request should reuse cached site_name without querying admin_config',
    );
    assert.equal(
      warmMissTrace.queries.some((q) =>
        q.sql.includes('SELECT COUNT(*) AS total'),
      ),
      false,
      'Warm public first page should reuse cached public post count',
    );
    assert.equal(
      warmMissTrace.roundTrips,
      1,
      'Warm miss guest feed with clean posts should execute in 1 D1 round-trip',
    );

    // Update site_name via admin route -> must invalidate cache
    const updatedSiteName = `社区_${prefix.slice(-6)}`;
    const updateRes = await app.fetch(
      new Request('http://127.0.0.1/api/admin/settings', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          cookie: adminCookie,
        },
        body: JSON.stringify({ siteName: updatedSiteName }),
      }),
      { DB: rawDb } as never,
    );
    assert.equal(updateRes.status, 200);

    const afterUpdateTrace = createTrace();
    const afterUpdateRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=3&offset=0'),
      { DB: createTracingD1(rawDb, afterUpdateTrace) } as never,
    );
    assert.equal(afterUpdateRes.status, 200);
    const afterBody = (await afterUpdateRes.json()) as { siteName: string };
    assert.equal(afterBody.siteName, updatedSiteName);
    assert.ok(
      afterUpdateTrace.queries.some((q) => q.sql.includes('FROM admin_config')),
      'First feed request after admin config update should refresh site_name from DB',
    );
  });

  it('executes following_events once with no COUNT(*), no repost enrichment query, and uses indexes per EXPLAIN QUERY PLAN', async () => {
    const trace = createTrace();
    const res = await app.fetch(
      new Request(
        'http://127.0.0.1/api/posts?sort=following&limit=3&offset=0',
        {
          headers: { cookie: viewerCookie },
        },
      ),
      { DB: createTracingD1(rawDb, trace) } as never,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');

    const body = (await res.json()) as {
      posts: Array<{
        id: string;
        repostedByMe: boolean;
        likedByMe: boolean;
        bookmarkedByMe: boolean;
      }>;
      hasMore: boolean;
      total: number;
    };

    // Viewer follows authorFollowedId (5 posts + 1 repost of repostedPostId) and authorMutedId (muted -> filtered out)
    assert.equal(body.posts.length, 3);
    assert.equal(body.hasMore, true);
    assert.equal(body.total, 4);
    assert.equal(body.posts[0].id, repostedPostId);
    assert.equal(body.posts[0].repostedByMe, true);
    assert.equal(body.posts[0].likedByMe, true);
    assert.equal(body.posts[0].bookmarkedByMe, true);

    // No COUNT(*) AS total query
    assert.equal(
      trace.queries.some((q) => q.sql.includes('SELECT COUNT(*) AS total')),
      false,
      'sort=following must not execute COUNT(*)',
    );
    // No separate post_reposts enrichment query
    assert.equal(
      trace.queries.some((q) =>
        q.sql.includes('SELECT post_id FROM post_reposts'),
      ),
      false,
      'GET /api/posts must not run separate post_reposts enrichment query',
    );
    // following_events executed exactly once
    const followingQueries = trace.queries.filter((q) =>
      q.sql.includes('WITH following_events AS'),
    );
    assert.equal(
      followingQueries.length,
      1,
      `Expected following_events CTE once, got ${followingQueries.length}`,
    );
    // Clean posts -> 2 round-trips total (session + list, 0 hydration)
    assert.equal(
      trace.roundTrips,
      2,
      `Expected 2 round-trips for clean following feed, got ${trace.roundTrips}`,
    );

    // Verify EXPLAIN QUERY PLAN uses indexes for following_events
    const planRes = await rawDb
      .prepare(`EXPLAIN QUERY PLAN ${followingQueries[0].sql}`)
      .bind(...followingQueries[0].params)
      .all<{ detail: string }>();
    const planDetails = (planRes.results ?? []).map((r) => r.detail).join('\n');
    assert.match(planDetails, /idx_posts_(author_(id|created)|parent_post_id)/);
    assert.match(planDetails, /idx_post_reposts_user_created/);
    assert.match(planDetails, /SEARCH pr_me USING COVERING INDEX/);

    // Verify second page (offset=3, limit=3) reaches the end cleanly
    const page2Trace = createTrace();
    const page2Res = await app.fetch(
      new Request(
        'http://127.0.0.1/api/posts?sort=following&limit=3&offset=3',
        {
          headers: { cookie: viewerCookie },
        },
      ),
      { DB: createTracingD1(rawDb, page2Trace) } as never,
    );
    assert.equal(page2Res.status, 200);
    const page2Body = (await page2Res.json()) as {
      posts: Array<{ id: string }>;
      hasMore: boolean;
      total: number;
    };
    assert.equal(page2Body.posts.length, 3);
    assert.equal(page2Body.hasMore, false);
    assert.equal(page2Body.total, 6);
    assert.equal(
      page2Body.posts.some((p) => p.id === mutedPostId),
      false,
      'Muted author posts must remain hidden on page 2',
    );
  });

  it('skips full-table COUNT(*) on authenticated feed and guest offset pagination', async () => {
    const authPageTrace = createTrace();
    const authPageRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=5&offset=0', {
        headers: { cookie: viewerCookie },
      }),
      { DB: createTracingD1(rawDb, authPageTrace) } as never,
    );
    assert.equal(authPageRes.status, 200);
    assert.equal(
      authPageTrace.queries.some((q) =>
        q.sql.includes('SELECT COUNT(*) AS total'),
      ),
      false,
      'Authenticated feed must never execute full-table COUNT(*) with safety subqueries',
    );
    assert.equal(
      authPageTrace.queries.some((q) =>
        q.sql.includes('SELECT post_id FROM post_reposts'),
      ),
      false,
    );

    const guestPage2Trace = createTrace();
    const guestPage2Res = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=5&offset=5'),
      { DB: createTracingD1(rawDb, guestPage2Trace) } as never,
    );
    assert.equal(guestPage2Res.status, 200);
    assert.equal(
      guestPage2Trace.queries.some((q) =>
        q.sql.includes('SELECT COUNT(*) AS total'),
      ),
      false,
      'Guest paginated request (offset > 0) must not execute COUNT(*)',
    );
  });

  it('bounds list_events and muted following_events branches with LIMIT, uses idx_post_tags_post_lower_tag, and outperforms unbounded baseline on 5,000+ posts', async () => {
    const benchPrefix = `bench_${Date.now()}`;
    const benchViewerId = `${benchPrefix}_viewer`;
    const benchToken = `${benchPrefix}_tok_0123456789`;
    const benchCookie = `session_token=${benchToken}`;
    const benchListId = `${benchPrefix}_list`;
    const memberCount = 50;
    const postsPerMember = 100;
    const repostsPerMember = 50;
    const memberIds: string[] = [];
    const benchPostIds: string[] = [];

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const tokenHash = await sha256Hex(benchToken);

    const setupStmts: D1PreparedStatement[] = [
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'BenchViewer', 'bV', ?, ?)`,
        )
        .bind(benchViewerId, `${benchViewerId}@example.com`, nowIso, nowIso),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(tokenHash, benchViewerId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, 'BenchList', '50 members benchmark', ?, ?)`,
        )
        .bind(benchListId, benchViewerId, nowIso, nowIso),
      rawDb
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, 'benchspoiler', 'both', 'all', 0, NULL, ?)`,
        )
        .bind(`${benchPrefix}_mw1`, benchViewerId, nowIso),
    ];

    for (let m = 0; m < memberCount; m += 1) {
      const mid = `${benchPrefix}_m_${m}`;
      memberIds.push(mid);
      setupStmts.push(
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, 'bM', ?, ?)`,
          )
          .bind(mid, `${mid}@example.com`, `BenchMember${m}`, nowIso, nowIso),
        rawDb
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(benchViewerId, mid, nowIso),
        rawDb
          .prepare(
            `INSERT INTO user_list_members (list_id, member_user_id, added_at)
             VALUES (?, ?, ?)`,
          )
          .bind(benchListId, mid, nowIso),
      );
    }

    await rawDb.batch(setupStmts);

    // Seed 50 * 100 = 5,000 posts and 5,000 post_tags using multi-row INSERTs
    const postStmtChunk: D1PreparedStatement[] = [];
    const flushChunk = async () => {
      if (postStmtChunk.length > 0) {
        await rawDb.batch(postStmtChunk.splice(0, postStmtChunk.length));
      }
    };

    const postRows: Array<{
      pid: string;
      mid: string;
      content: string;
      tag: string;
      ts: string;
    }> = [];
    for (let m = 0; m < memberCount; m += 1) {
      const mid = memberIds[m];
      for (let i = 0; i < postsPerMember; i += 1) {
        const pid = `${benchPrefix}_p_${m}_${i}`;
        benchPostIds.push(pid);
        const ts = new Date(
          nowMs - (postsPerMember - i) * 60_000 - m * 1000,
        ).toISOString();
        const isMuted = i % 10 === 0;
        const content = isMuted
          ? `Bench post ${m}-${i} benchspoiler`
          : `Bench post ${m}-${i}`;
        const tag = isMuted ? 'BenchSpoiler' : 'BenchGeneral';
        postRows.push({ pid, mid, content, tag, ts });
      }
    }

    // 10 rows * 6 params = 60 params (< D1 100-param limit)
    for (let i = 0; i < postRows.length; i += 10) {
      const slice = postRows.slice(i, i + 10);
      const postValuesSql = slice
        .map(() => "(?, ?, ?, '', ?, 0, 0, ?, ?)")
        .join(', ');
      const postBindings: string[] = [];
      const tagValuesSql = slice.map(() => '(?, ?, ?)').join(', ');
      const tagBindings: string[] = [];
      for (const r of slice) {
        postBindings.push(
          r.pid,
          r.mid,
          r.content,
          JSON.stringify([r.tag]),
          r.ts,
          r.ts,
        );
        tagBindings.push(r.pid, r.tag, r.ts);
      }
      postStmtChunk.push(
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES ${postValuesSql}`,
          )
          .bind(...postBindings),
        rawDb
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at)
             VALUES ${tagValuesSql}`,
          )
          .bind(...tagBindings),
      );
      if (postStmtChunk.length >= 100) {
        await flushChunk();
      }
    }
    await flushChunk();

    // Seed 50 * 50 = 2,500 reposts using multi-row INSERTs (25 rows * 3 params = 75 params)
    const repostRows: Array<{ pid: string; mid: string; rts: string }> = [];
    for (let m = 0; m < memberCount; m += 1) {
      const mid = memberIds[m];
      const targetMember = (m + 1) % memberCount;
      for (let r = 0; r < repostsPerMember; r += 1) {
        const targetPid = `${benchPrefix}_p_${targetMember}_${r}`;
        const rts = new Date(
          nowMs - (repostsPerMember - r) * 90_000 - m * 500,
        ).toISOString();
        repostRows.push({ pid: targetPid, mid, rts });
      }
    }
    for (let i = 0; i < repostRows.length; i += 25) {
      const slice = repostRows.slice(i, i + 25);
      const valuesSql = slice.map(() => '(?, ?, ?)').join(', ');
      const bindings: string[] = [];
      for (const r of slice) {
        bindings.push(r.pid, r.mid, r.rts);
      }
      postStmtChunk.push(
        rawDb
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES ${valuesSql}`,
          )
          .bind(...bindings),
      );
      if (postStmtChunk.length >= 100) {
        await flushChunk();
      }
    }
    await flushChunk();

    try {
      // 1) Custom list timeline: verify 2 round-trips, bounded EXPLAIN QUERY PLAN, and index usage
      const listTrace = createTrace();
      const listStart = performance.now();
      const listRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/posts?listId=${benchListId}&limit=20&offset=0`,
          { headers: { cookie: benchCookie } },
        ),
        { DB: createTracingD1(rawDb, listTrace) } as never,
      );
      const listElapsedMs = performance.now() - listStart;
      assert.equal(listRes.status, 200);
      assert.equal(listTrace.roundTrips, 2);

      const listCaptured = listTrace.queries.find((q) =>
        q.sql.includes('WITH list_events AS'),
      );
      assert.ok(listCaptured, 'Expected bounded list_events query');
      assert.match(
        listCaptured.sql,
        /ORDER BY p\.created_at DESC, p\.id DESC\s+LIMIT \?/,
      );
      assert.match(
        listCaptured.sql,
        /ORDER BY pr\.created_at DESC, pr\.post_id DESC\s+LIMIT \?/,
      );

      const listPlan = await rawDb
        .prepare(`EXPLAIN QUERY PLAN ${listCaptured.sql}`)
        .bind(...listCaptured.params)
        .all<{ detail: string }>();
      const listPlanText = (listPlan.results ?? [])
        .map((r) => r.detail)
        .join('\n');
      assert.match(listPlanText, /idx_posts_author_(id|created)/);
      assert.match(listPlanText, /idx_post_reposts_user_created/);
      assert.match(listPlanText, /idx_post_tags_post_lower_tag/);

      // 2) Following timeline with active muted words: verify 2 round-trips, bounded EXPLAIN QUERY PLAN, and index usage
      const followingTrace = createTrace();
      const followingStart = performance.now();
      const followingRes = await app.fetch(
        new Request(
          'http://127.0.0.1/api/posts?sort=following&limit=20&offset=0',
          { headers: { cookie: benchCookie } },
        ),
        { DB: createTracingD1(rawDb, followingTrace) } as never,
      );
      const followingElapsedMs = performance.now() - followingStart;
      assert.equal(followingRes.status, 200);
      assert.equal(followingTrace.roundTrips, 2);

      const followingCaptured = followingTrace.queries.find((q) =>
        q.sql.includes('WITH following_events AS'),
      );
      assert.ok(
        followingCaptured,
        'Expected bounded following_events query even with active muted words',
      );
      assert.match(
        followingCaptured.sql,
        /ORDER BY p\.created_at DESC, p\.id DESC\s+LIMIT \?/,
      );
      assert.match(
        followingCaptured.sql,
        /ORDER BY pr\.created_at DESC, pr\.post_id DESC\s+LIMIT \?/,
      );

      const followingPlan = await rawDb
        .prepare(`EXPLAIN QUERY PLAN ${followingCaptured.sql}`)
        .bind(...followingCaptured.params)
        .all<{ detail: string }>();
      const followingPlanText = (followingPlan.results ?? [])
        .map((r) => r.detail)
        .join('\n');
      assert.match(followingPlanText, /idx_posts_author_(id|created)/);
      assert.match(followingPlanText, /idx_post_reposts_user_created/);
      assert.match(followingPlanText, /idx_post_tags_post_lower_tag/);

      // 3) Compare bounded vs unbounded rows_read & latency directly on D1 (apples-to-apples with viewerSafety + mutedWords)
      const boundedListStart = performance.now();
      const boundedListExec = await rawDb
        .prepare(listCaptured.sql)
        .bind(...listCaptured.params)
        .all<{ id: string }>();
      const boundedListMs = performance.now() - boundedListStart;

      const unboundedListSql = `WITH list_events AS (
        SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost
        FROM posts p
        JOIN user_list_members ulm ON ulm.member_user_id = p.author_id AND ulm.list_id = ?
        UNION ALL
        SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost
        FROM post_reposts pr
        JOIN user_list_members ulm ON ulm.member_user_id = pr.user_id AND ulm.list_id = ?
        JOIN posts p ON p.id = pr.post_id
        WHERE NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = pr.user_id)
          AND NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = pr.user_id AND ub.blocked_id = ?)
          AND NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = pr.user_id AND (um.expires_at IS NULL OR um.expires_at > ?))
      ),
      ranked_events AS (
        SELECT post_id, event_at, repost_user_id,
               ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY event_at DESC, is_repost ASC) AS rn
        FROM list_events
      ),
      deduped_events AS (
        SELECT post_id, event_at, repost_user_id
        FROM ranked_events
        WHERE rn = 1
      )
      SELECT p.id
      FROM deduped_events de
      JOIN posts p ON p.id = de.post_id
      WHERE NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = p.author_id)
        AND NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = p.author_id AND ub.blocked_id = ?)
        AND NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = p.author_id AND (um.expires_at IS NULL OR um.expires_at > ?))
        AND (p.author_id = ? OR NOT EXISTS (
          SELECT 1 FROM user_muted_words mw
          WHERE mw.user_id = ? AND (mw.expires_at IS NULL OR mw.expires_at > ?)
            AND (mw.actor_scope = 'all' OR NOT EXISTS (
              SELECT 1 FROM user_follows uf_mw WHERE uf_mw.follower_id = ? AND uf_mw.following_id = p.author_id
            ))
            AND (
              (mw.target IN ('content', 'both') AND INSTR(LOWER(COALESCE(p.content, '')), mw.keyword) > 0)
              OR (mw.target IN ('tag', 'both') AND EXISTS (
                SELECT 1 FROM post_tags pt_mw WHERE pt_mw.post_id = p.id AND LOWER(pt_mw.tag) = mw.keyword
              ))
            )
        ))
      ORDER BY de.event_at DESC, p.id DESC
      LIMIT 21 OFFSET 0`;
      const unboundedListStart = performance.now();
      const unboundedListExec = await rawDb
        .prepare(unboundedListSql)
        .bind(
          benchListId,
          benchListId,
          benchViewerId,
          benchViewerId,
          benchViewerId,
          nowIso,
          benchViewerId,
          benchViewerId,
          benchViewerId,
          nowIso,
          benchViewerId,
          benchViewerId,
          nowIso,
          benchViewerId,
        )
        .all<{ id: string }>();
      const unboundedListMs = performance.now() - unboundedListStart;

      // Exact same top-21 post IDs & ordering
      assert.deepEqual(
        (boundedListExec.results ?? []).map((r) => r.id),
        (unboundedListExec.results ?? []).map((r) => r.id),
      );

      const boundedRowsRead = Number(boundedListExec.meta?.rows_read ?? 0);
      const unboundedRowsRead = Number(unboundedListExec.meta?.rows_read ?? 0);

      // Also compare bounded vs unbounded for muted following timeline
      const boundedFollowingStart = performance.now();
      const boundedFollowingExec = await rawDb
        .prepare(followingCaptured.sql)
        .bind(...followingCaptured.params)
        .all<{ id: string }>();
      const boundedFollowingMs = performance.now() - boundedFollowingStart;

      const unboundedFollowingSql = `WITH following_events AS (
        SELECT p.id AS post_id, p.created_at AS event_at, NULL AS repost_user_id, 0 AS is_repost
        FROM user_follows uf
        JOIN posts p ON p.author_id = uf.following_id
        WHERE uf.follower_id = ?
        UNION ALL
        SELECT pr.post_id AS post_id, pr.created_at AS event_at, pr.user_id AS repost_user_id, 1 AS is_repost
        FROM user_follows uf
        JOIN post_reposts pr ON pr.user_id = uf.following_id
        JOIN posts p ON p.id = pr.post_id
        WHERE uf.follower_id = ?
      ),
      ranked_events AS (
        SELECT post_id, event_at, repost_user_id,
               ROW_NUMBER() OVER (PARTITION BY post_id ORDER BY event_at DESC, is_repost ASC) AS rn
        FROM following_events
      ),
      deduped_events AS (
        SELECT post_id, event_at, repost_user_id
        FROM ranked_events
        WHERE rn = 1
      )
      SELECT p.id
      FROM deduped_events de
      JOIN posts p ON p.id = de.post_id
      WHERE NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ? AND ub.blocked_id = p.author_id)
        AND NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = p.author_id AND ub.blocked_id = ?)
        AND NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ? AND um.muted_id = p.author_id AND (um.expires_at IS NULL OR um.expires_at > ?))
        AND (p.author_id = ? OR NOT EXISTS (
          SELECT 1 FROM user_muted_words mw
          WHERE mw.user_id = ? AND (mw.expires_at IS NULL OR mw.expires_at > ?)
            AND (mw.actor_scope = 'all' OR NOT EXISTS (
              SELECT 1 FROM user_follows uf_mw WHERE uf_mw.follower_id = ? AND uf_mw.following_id = p.author_id
            ))
            AND (
              (mw.target IN ('content', 'both') AND INSTR(LOWER(COALESCE(p.content, '')), mw.keyword) > 0)
              OR (mw.target IN ('tag', 'both') AND EXISTS (
                SELECT 1 FROM post_tags pt_mw WHERE pt_mw.post_id = p.id AND LOWER(pt_mw.tag) = mw.keyword
              ))
            )
        ))
      ORDER BY de.event_at DESC, p.id DESC
      LIMIT 21 OFFSET 0`;
      const unboundedFollowingStart = performance.now();
      const unboundedFollowingExec = await rawDb
        .prepare(unboundedFollowingSql)
        .bind(
          benchViewerId,
          benchViewerId,
          benchViewerId,
          benchViewerId,
          benchViewerId,
          nowIso,
          benchViewerId,
          benchViewerId,
          nowIso,
          benchViewerId,
        )
        .all<{ id: string }>();
      const unboundedFollowingMs = performance.now() - unboundedFollowingStart;

      assert.deepEqual(
        (boundedFollowingExec.results ?? []).map((r) => r.id),
        (unboundedFollowingExec.results ?? []).map((r) => r.id),
      );

      const boundedFollowingRowsRead = Number(
        boundedFollowingExec.meta?.rows_read ?? 0,
      );
      const unboundedFollowingRowsRead = Number(
        unboundedFollowingExec.meta?.rows_read ?? 0,
      );

      console.log(
        `[bench 5000+ posts] list: bounded=${boundedListMs.toFixed(1)}ms (${boundedRowsRead} rows_read, req=${listElapsedMs.toFixed(1)}ms) vs unbounded=${unboundedListMs.toFixed(1)}ms (${unboundedRowsRead} rows_read); muted following: bounded=${boundedFollowingMs.toFixed(1)}ms (${boundedFollowingRowsRead} rows_read, req=${followingElapsedMs.toFixed(1)}ms) vs unbounded=${unboundedFollowingMs.toFixed(1)}ms (${unboundedFollowingRowsRead} rows_read)`,
      );
      if (boundedRowsRead > 0 && unboundedRowsRead > 0) {
        assert.ok(
          boundedRowsRead < unboundedRowsRead,
          `Expected bounded list rows_read (${boundedRowsRead}) < unbounded (${unboundedRowsRead})`,
        );
      }
      if (boundedFollowingRowsRead > 0 && unboundedFollowingRowsRead > 0) {
        assert.ok(
          boundedFollowingRowsRead < unboundedFollowingRowsRead,
          `Expected bounded following rows_read (${boundedFollowingRowsRead}) < unbounded (${unboundedFollowingRowsRead})`,
        );
      }
    } finally {
      // Clean up all benchmark data (including any stale bench_ rows)
      const likePattern = `${benchPrefix}_%`;
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM post_reposts WHERE post_id LIKE ?')
          .bind(likePattern),
        rawDb
          .prepare('DELETE FROM post_tags WHERE post_id LIKE ?')
          .bind(likePattern),
        rawDb.prepare('DELETE FROM posts WHERE id LIKE ?').bind(likePattern),
        rawDb
          .prepare('DELETE FROM user_list_members WHERE list_id = ?')
          .bind(benchListId),
        rawDb.prepare('DELETE FROM user_lists WHERE id = ?').bind(benchListId),
        rawDb
          .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
          .bind(benchViewerId),
        rawDb
          .prepare('DELETE FROM user_follows WHERE follower_id = ?')
          .bind(benchViewerId),
        rawDb
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(benchViewerId),
        rawDb.prepare('DELETE FROM users WHERE id LIKE ?').bind(likePattern),
      ]);
    }
  });

  it('caches guest feed responses in Worker memory, coalesces concurrent loads, bypasses session cookies, and invalidates on post create/edit/delete', async () => {
    invalidatePublicPostCountCache();
    invalidatePublicApiCache();

    // 1. Cold guest request -> MISS, then consecutive request (even with extra query param) -> HIT-MEM with 0 D1 calls
    const coldTrace = createTrace();
    const coldRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=6&offset=0'),
      { DB: createTracingD1(rawDb, coldTrace) } as never,
    );
    assert.equal(coldRes.status, 200);
    assert.equal(coldRes.headers.get('x-cache-status'), 'MISS');
    assert.ok(coldTrace.roundTrips >= 1);

    const hitTrace = createTrace();
    const hitRes = await app.fetch(
      new Request(
        'http://127.0.0.1/api/posts?offset=0&limit=6&sort=latest&utm_source=bench',
      ),
      { DB: createTracingD1(rawDb, hitTrace) } as never,
    );
    assert.equal(hitRes.status, 200);
    assert.equal(hitRes.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(
      hitRes.headers.get('cache-control'),
      'public, s-maxage=15, stale-while-revalidate=45',
    );
    assert.equal(hitRes.headers.get('vary'), 'Cookie');
    assert.equal(hitTrace.roundTrips, 0);
    assert.equal(hitTrace.statementsExecuted, 0);

    // 2. Session cookies (both session_token and session_vault) bypass public cache
    const vaultTrace = createTrace();
    const vaultRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=6&offset=0', {
        headers: {
          cookie: 'session_vault=abcdef0123456789abcdef0123456789',
        },
      }),
      { DB: createTracingD1(rawDb, vaultTrace) } as never,
    );
    assert.equal(vaultRes.status, 200);
    assert.equal(vaultRes.headers.get('x-cache-status'), null);
    assert.equal(vaultRes.headers.get('cache-control'), 'private, no-store');
    assert.ok(vaultTrace.roundTrips >= 1);

    // 3. Concurrent in-flight coalescing on cold key
    invalidatePublicPostCountCache();
    const coalescedTrace = createTrace();
    const delayedDb = createTracingD1(rawDb, coalescedTrace, { delayMs: 25 });
    const concurrentResponses = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.fetch(
          new Request('http://127.0.0.1/api/posts?sort=hot&limit=6&offset=0'),
          { DB: delayedDb } as never,
        ),
      ),
    );
    for (const r of concurrentResponses) {
      assert.equal(r.status, 200);
      const json = (await r.json()) as { posts: unknown[] };
      assert.ok(Array.isArray(json.posts));
    }
    assert.equal(
      coalescedTrace.roundTrips,
      1,
      `Expected 5 concurrent guest feed requests to coalesce into 1 D1 round-trip, got ${coalescedTrace.roundTrips}`,
    );

    // 4. invalidatePublicPostCountCache() invalidates cached guest feed
    invalidatePublicPostCountCache();
    const afterInvalidateTrace = createTrace();
    const afterInvalidateRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=hot&limit=6&offset=0'),
      { DB: createTracingD1(rawDb, afterInvalidateTrace) } as never,
    );
    assert.equal(afterInvalidateRes.status, 200);
    assert.equal(afterInvalidateRes.headers.get('x-cache-status'), 'MISS');
    assert.ok(afterInvalidateTrace.roundTrips >= 1);

    // 5. Post create, edit, and delete each invalidate the guest feed cache
    const warmBeforeCreate = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=20&offset=0'),
      { DB: rawDb } as never,
    );
    assert.equal(warmBeforeCreate.status, 200);

    const createRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: viewerCookie,
        },
        body: JSON.stringify({ content: `Cache invalidation test ${prefix}` }),
      }),
      { DB: rawDb } as never,
    );
    assert.equal(createRes.status, 201);
    const createdPayload = (await createRes.json()) as {
      post: { id: string; content: string };
    };
    const createdId = createdPayload.post.id;

    try {
      const afterCreateRes = await app.fetch(
        new Request('http://127.0.0.1/api/posts?sort=latest&limit=20&offset=0'),
        { DB: rawDb } as never,
      );
      assert.equal(afterCreateRes.status, 200);
      assert.equal(afterCreateRes.headers.get('x-cache-status'), 'MISS');
      const afterCreateBody = (await afterCreateRes.json()) as {
        posts: Array<{ id: string; content: string }>;
      };
      assert.ok(afterCreateBody.posts.some((p) => p.id === createdId));

      // Edit post -> invalidates cache
      const editedContent = `Cache invalidation edited ${prefix}`;
      const patchRes = await app.fetch(
        new Request(`http://127.0.0.1/api/posts/${createdId}`, {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            cookie: viewerCookie,
          },
          body: JSON.stringify({ content: editedContent }),
        }),
        { DB: rawDb } as never,
      );
      assert.equal(patchRes.status, 200);

      const afterEditRes = await app.fetch(
        new Request('http://127.0.0.1/api/posts?sort=latest&limit=20&offset=0'),
        { DB: rawDb } as never,
      );
      assert.equal(afterEditRes.status, 200);
      assert.equal(afterEditRes.headers.get('x-cache-status'), 'MISS');
      const afterEditBody = (await afterEditRes.json()) as {
        posts: Array<{ id: string; content: string }>;
      };
      assert.equal(
        afterEditBody.posts.find((p) => p.id === createdId)?.content,
        editedContent,
      );
    } finally {
      // Delete post -> invalidates cache
      const delRes = await app.fetch(
        new Request(`http://127.0.0.1/api/posts/${createdId}`, {
          method: 'DELETE',
          headers: { cookie: viewerCookie },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(delRes.status, 200);
    }

    const afterDeleteRes = await app.fetch(
      new Request('http://127.0.0.1/api/posts?sort=latest&limit=20&offset=0'),
      { DB: rawDb } as never,
    );
    assert.equal(afterDeleteRes.status, 200);
    assert.equal(afterDeleteRes.headers.get('x-cache-status'), 'MISS');
    const afterDeleteBody = (await afterDeleteRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(
      afterDeleteBody.posts.some((p) => p.id === createdId),
      false,
    );
  });
});
