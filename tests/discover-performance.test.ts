import assert from 'node:assert/strict';
import fs from 'node:fs';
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
  shouldEnableTopicFollow,
  shouldInitHomeReadingMarker,
  shouldLoadUserLists,
} from '../client/src/lib/postLoginInitGating';
import {
  invalidatePublicApiCache,
  setPublicApiCacheNowForTest,
} from '../src/lib/public-api-cache';
import { authRoutes } from '../src/routes/auth';
import {
  DISCOVER_STARTER_PACK_QUERIES,
  DISCOVER_TOPICS_QUERIES,
  discoverRoutes,
  STARTER_PACK_TOPIC_POST_WINDOW,
} from '../src/routes/discover';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/discover', discoverRoutes);

const RUN_PREFIX = `dp_${Math.random().toString(36).slice(2, 8)}`;

interface QueryStats {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  sqls: string[];
}

function createStats(): QueryStats {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    sqls: [],
  };
}

function createInstrumentedD1(
  rawDb: D1Database,
  stats: QueryStats,
  options?: {
    failOnTrendTopics?: boolean;
    emptyTopicStats?: boolean;
    delayMs?: number;
  },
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
          return async (...args: unknown[]) => {
            stats.roundTrips += 1;
            stats.singleCalls += 1;
            stats.statementsExecuted += 1;
            stats.sqls.push(sql);
            if (options?.delayMs) {
              await new Promise((resolve) =>
                setTimeout(resolve, options.delayMs),
              );
            }
            if (options?.failOnTrendTopics && sql.includes('trend_topics')) {
              throw new Error('no such table: trend_topics');
            }
            if (
              options?.emptyTopicStats &&
              sql.includes('FROM topic_stats') &&
              prop === 'all'
            ) {
              return { results: [], success: true, meta: {} };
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
        return async <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          stats.roundTrips += 1;
          stats.batchCalls += 1;
          stats.statementsExecuted += statements.length;
          for (const s of statements) {
            stats.sqls.push(
              String((s as unknown as { __sql?: string }).__sql ?? ''),
            );
          }
          if (options?.delayMs) {
            await new Promise((resolve) =>
              setTimeout(resolve, options.delayMs),
            );
          }
          if (
            options?.failOnTrendTopics &&
            statements.some((s) =>
              String((s as unknown as { __sql?: string }).__sql ?? '').includes(
                'trend_topics',
              ),
            )
          ) {
            throw new Error('no such table: trend_topics');
          }
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
            };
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

function createEnv(db: D1Database): AppEnv['Bindings'] {
  return {
    DB: db,
    ASSETS: {
      fetch: async () => new Response('Not Found', { status: 404 }),
    },
  } as unknown as AppEnv['Bindings'];
}

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: (string | number)[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const parts = raw
    .split(/,(?=[^;]+?=)/)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean);
  return parts.join('; ');
}

async function registerUser(
  env: AppEnv['Bindings'],
  email: string,
  nickname: string,
): Promise<{ id: string; cookie: string }> {
  const sendRes = await app.request(
    'http://localhost/api/auth/send-code',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    },
    env,
  );
  assert.equal(sendRes.status, 200);
  const sendData = (await sendRes.json()) as { devCode: string };

  const verifyRes = await app.request(
    'http://localhost/api/auth/verify-code',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, code: sendData.devCode, nickname }),
    },
    env,
  );
  assert.equal(verifyRes.status, 200);
  const verifyData = (await verifyRes.json()) as { user: { id: string } };
  return {
    id: verifyData.user.id,
    cookie: extractCookieHeader(verifyRes),
  };
}

describe('Discover partial index, single-batch topics, bounded starter-packs & edge caching', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdTags: string[] = [];
  const createdEmails: string[] = [];
  const createdTrendIds: string[] = [];

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = (proxy.env as { DB: D1Database }).DB;
    env = createEnv(db);
  });

  after(async () => {
    for (let i = 0; i < createdPostIds.length; i += 40) {
      const chunk = createdPostIds.slice(i, i + 40);
      const placeholders = chunk.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(`DELETE FROM post_tags WHERE post_id IN (${placeholders})`)
          .bind(...chunk),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${placeholders})`)
          .bind(...chunk),
      ]);
    }
    for (const tag of createdTags) {
      await db.prepare('DELETE FROM topic_stats WHERE tag = ?').bind(tag).run();
    }
    for (const trendId of createdTrendIds) {
      await db
        .prepare('DELETE FROM trend_topics WHERE id = ?')
        .bind(trendId)
        .run();
    }
    for (const userId of createdUserIds) {
      await db.batch([
        db
          .prepare('DELETE FROM user_followed_tags WHERE user_id = ?')
          .bind(userId),
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
          )
          .bind(userId, userId),
        db
          .prepare(
            'DELETE FROM follow_requests WHERE requester_id = ? OR target_id = ?',
          )
          .bind(userId, userId),
        db
          .prepare(
            'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
          )
          .bind(userId, userId),
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
        db.prepare('DELETE FROM user_profiles WHERE user_id = ?').bind(userId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
      ]);
    }
    for (const email of createdEmails) {
      await db
        .prepare('DELETE FROM email_otps WHERE email = ?')
        .bind(email)
        .run();
    }
    setPublicApiCacheNowForTest(null);
    invalidatePublicApiCache();
    await proxy.dispose();
  });

  it('EXPLAIN QUERY PLAN verifies partial index on trend_topics, bounded post_tags CTE, and indexed user_blocks lookups', async () => {
    // 1. trend_topics fallback hits partial index without temp B-tree sort
    const trendPlan = await getQueryPlan(
      db,
      DISCOVER_TOPICS_QUERIES.trendFallback,
      [16],
    );
    const trendPlanText = trendPlan.join('\n');
    assert.match(
      trendPlanText,
      /USING INDEX idx_trend_topics_active_seen/,
      `Expected idx_trend_topics_active_seen in plan:\n${trendPlanText}`,
    );
    assert.doesNotMatch(
      trendPlanText,
      /USE TEMP B-TREE FOR ORDER BY/i,
      `Unexpected temp B-tree sort in trend_topics plan:\n${trendPlanText}`,
    );

    // 2. starter-packs guest topic query uses covering index idx_post_tags_tag_created
    const topicGuestPlan = await getQueryPlan(
      db,
      DISCOVER_STARTER_PACK_QUERIES.topicUsersGuest,
      ['TypeScript', STARTER_PACK_TOPIC_POST_WINDOW, 6],
    );
    const topicGuestText = topicGuestPlan.join('\n');
    assert.match(
      topicGuestText,
      /SEARCH post_tags USING COVERING INDEX idx_post_tags_tag_created/,
      `Expected covering index idx_post_tags_tag_created in guest topic plan:\n${topicGuestText}`,
    );

    // 3. starter-packs auth topic query uses idx_post_tags_tag_created AND two index point lookups for user_blocks
    const topicAuthPlan = await getQueryPlan(
      db,
      DISCOVER_STARTER_PACK_QUERIES.topicUsersAuth,
      [
        'TypeScript',
        STARTER_PACK_TOPIC_POST_WINDOW,
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        6,
      ],
    );
    const topicAuthText = topicAuthPlan.join('\n');
    assert.match(
      topicAuthText,
      /SEARCH post_tags USING COVERING INDEX idx_post_tags_tag_created/,
      `Expected covering index idx_post_tags_tag_created in auth topic plan:\n${topicAuthText}`,
    );
    const topicBlockSearches = topicAuthPlan.filter((line) =>
      /SEARCH ub(?:_out|_in)? USING COVERING INDEX/.test(line),
    );
    assert.equal(
      topicBlockSearches.length,
      2,
      `Expected 2 covering-index point lookups on user_blocks in topicUsersAuth:\n${topicAuthText}`,
    );
    assert.doesNotMatch(
      topicAuthText,
      /SCAN (?:ub(?:_out|_in)?|fr|uf_rev)\b/i,
      `Unexpected table scan on user_blocks/follow_requests/uf_rev:\n${topicAuthText}`,
    );

    // 4. starter-packs auth fallback query uses idx_users_discover_rank AND two index point lookups for user_blocks
    const fallbackAuthPlan = await getQueryPlan(
      db,
      DISCOVER_STARTER_PACK_QUERIES.fallbackUsersAuth,
      [
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        'viewer_1',
        16,
      ],
    );
    const fallbackAuthText = fallbackAuthPlan.join('\n');
    assert.match(
      fallbackAuthText,
      /USING INDEX idx_users_discover_rank/,
      `Expected idx_users_discover_rank in fallbackUsersAuth:\n${fallbackAuthText}`,
    );
    const fallbackBlockSearches = fallbackAuthPlan.filter((line) =>
      /SEARCH ub(?:_out|_in)? USING COVERING INDEX/.test(line),
    );
    assert.equal(
      fallbackBlockSearches.length,
      2,
      `Expected 2 covering-index point lookups on user_blocks in fallbackUsersAuth:\n${fallbackAuthText}`,
    );
    assert.doesNotMatch(
      fallbackAuthText,
      /SCAN (?:ub(?:_out|_in)?|fr|uf_rev)\b/i,
      `Unexpected table scan on user_blocks/follow_requests/uf_rev:\n${fallbackAuthText}`,
    );
  });

  it('GET /api/discover/topics skips trend_topics when topic_stats satisfies limit, queries trendFallback on-demand otherwise, and degrades gracefully if trend_topics is missing', async () => {
    invalidatePublicApiCache();

    const activeTrendId = `${RUN_PREFIX}_trend_active`;
    const removedTrendId = `${RUN_PREFIX}_trend_removed`;
    const activeTrendTag = `趋势标签_${RUN_PREFIX}`;
    const removedTrendTag = `已移除标签_${RUN_PREFIX}`;
    createdTrendIds.push(activeTrendId, removedTrendId);

    const futureIso = '2099-01-01T00:00:00.000Z';
    await db.batch([
      db
        .prepare(
          `INSERT INTO trend_topics
           (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
           VALUES (?, ?, 'US', ?, ?, ?, '100K+', 100000, 90, '[]', 'test', 'published', NULL, ?, ?, ?)`,
        )
        .bind(
          activeTrendId,
          `${RUN_PREFIX}_k1`,
          `${RUN_PREFIX}-active`,
          activeTrendTag,
          activeTrendTag,
          futureIso,
          futureIso,
          futureIso,
        ),
      db
        .prepare(
          `INSERT INTO trend_topics
           (id, trend_key, geo, normalized_slug, raw_title, normalized_tag, approx_traffic, approx_traffic_num, relevance_score, news_items_json, source_attribution, status, post_id, first_seen_at, last_seen_at, updated_at)
           VALUES (?, ?, 'US', ?, ?, ?, '500K+', 500000, 95, '[]', 'test', 'removed', NULL, ?, ?, ?)`,
        )
        .bind(
          removedTrendId,
          `${RUN_PREFIX}_k2`,
          `${RUN_PREFIX}-removed`,
          removedTrendTag,
          removedTrendTag,
          futureIso,
          futureIso,
          futureIso,
        ),
    ]);

    // 1. When topic_stats has >= limit rows, /topics runs ONLY 1 query and skips trend_topics
    const fullStats = createStats();
    const res = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      {},
      createEnv(createInstrumentedD1(db, fullStats)),
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-cache-status'), 'MISS');
    assert.equal(
      res.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    assert.equal(
      fullStats.roundTrips,
      1,
      `Expected 1 D1 round-trip when topic_stats satisfies limit, got ${fullStats.roundTrips}`,
    );
    assert.equal(fullStats.statementsExecuted, 1);
    assert.equal(
      fullStats.sqls.some((sql) => sql.includes('trend_topics')),
      false,
      'Must not query trend_topics when topic_stats already returns limit rows',
    );

    const data = (await res.json()) as {
      topics: Array<{ tag: string; postsCount: number; heatScore: number }>;
    };
    assert.equal(data.topics.length, 6);
    assert.equal(
      new Set(data.topics.map((t) => t.tag)).size,
      data.topics.length,
    );

    // 2. When topic_stats returns < limit rows, /topics queries trendFallback on-demand
    invalidatePublicApiCache('discover:topics:');
    const sparseStats = createStats();
    const sparseRes = await app.request(
      'http://localhost/api/discover/topics?limit=12',
      {},
      createEnv(
        createInstrumentedD1(db, sparseStats, { emptyTopicStats: true }),
      ),
    );
    assert.equal(sparseRes.status, 200);
    assert.equal(sparseStats.statementsExecuted, 2);
    assert.equal(
      sparseStats.sqls.some((sql) => sql.includes('trend_topics')),
      true,
      'Should query trend_topics on-demand when topic_stats returns fewer than limit rows',
    );
    const sparseData = (await sparseRes.json()) as {
      topics: Array<{ tag: string }>;
    };
    assert.equal(sparseData.topics.length, 12);
    assert.ok(sparseData.topics.some((t) => t.tag === activeTrendTag));
    assert.ok(!sparseData.topics.some((t) => t.tag === removedTrendTag));

    // 3. Simulated missing trend_topics table -> still returns 200 with static fallbacks
    invalidatePublicApiCache('discover:topics:');
    const fallbackStats = createStats();
    const degradedRes = await app.request(
      'http://localhost/api/discover/topics?limit=8',
      {},
      createEnv(
        createInstrumentedD1(db, fallbackStats, {
          emptyTopicStats: true,
          failOnTrendTopics: true,
        }),
      ),
    );
    assert.equal(degradedRes.status, 200);
    assert.equal(
      degradedRes.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    const degradedData = (await degradedRes.json()) as {
      topics: Array<{ tag: string }>;
    };
    assert.equal(degradedData.topics.length, 8);
    assert.ok(!degradedData.topics.some((t) => t.tag === activeTrendTag));
  });

  it('serves HIT-MEM with 0 D1 calls on consecutive guest discover requests, coalesces concurrent requests, supports SWR, and bypasses cache for session cookies', async () => {
    invalidatePublicApiCache();

    // 1. Consecutive guest /topics requests -> MISS then HIT-MEM (0 D1 calls), ignoring extraneous query params
    const topicsColdStats = createStats();
    const topicsCold = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      {},
      createEnv(createInstrumentedD1(db, topicsColdStats)),
    );
    assert.equal(topicsCold.status, 200);
    assert.equal(topicsCold.headers.get('x-cache-status'), 'MISS');
    assert.ok(topicsColdStats.roundTrips >= 1);

    const topicsWarmStats = createStats();
    const topicsWarm = await app.request(
      'http://localhost/api/discover/topics?utm_source=test&limit=6',
      {},
      createEnv(createInstrumentedD1(db, topicsWarmStats)),
    );
    assert.equal(topicsWarm.status, 200);
    assert.equal(topicsWarm.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(
      topicsWarm.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    assert.equal(topicsWarmStats.roundTrips, 0);
    assert.equal(topicsWarmStats.statementsExecuted, 0);

    // 2. Consecutive guest /recommended-users -> MISS then HIT-MEM (0 D1 calls), cookie bypasses cache
    const recColdStats = createStats();
    const recCold = await app.request(
      'http://localhost/api/discover/recommended-users?limit=5',
      {},
      createEnv(createInstrumentedD1(db, recColdStats)),
    );
    assert.equal(recCold.status, 200);
    assert.equal(recCold.headers.get('x-cache-status'), 'MISS');
    assert.equal(recCold.headers.get('vary'), 'Cookie');
    assert.equal(recColdStats.roundTrips, 1);

    const recWarmStats = createStats();
    const recWarm = await app.request(
      'http://localhost/api/discover/recommended-users',
      {},
      createEnv(createInstrumentedD1(db, recWarmStats)),
    );
    assert.equal(recWarm.status, 200);
    assert.equal(recWarm.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(
      recWarm.headers.get('cache-control'),
      'public, s-maxage=30, stale-while-revalidate=60',
    );
    assert.equal(recWarm.headers.get('vary'), 'Cookie');
    assert.equal(recWarmStats.roundTrips, 0);

    const recVaultCookieStats = createStats();
    const recVaultCookie = await app.request(
      'http://localhost/api/discover/recommended-users?limit=5',
      { headers: { cookie: 'session_vault=abcdef0123456789abcdef0123456789' } },
      createEnv(createInstrumentedD1(db, recVaultCookieStats)),
    );
    assert.equal(recVaultCookie.status, 200);
    assert.equal(recVaultCookie.headers.get('x-cache-status'), null);
    assert.equal(
      recVaultCookie.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(recVaultCookie.headers.get('vary'), 'Cookie');
    assert.ok(recVaultCookieStats.roundTrips >= 1);

    // 3. Consecutive guest /starter-packs -> MISS then HIT-MEM (0 D1 calls)
    const packsColdStats = createStats();
    const packsCold = await app.request(
      'http://localhost/api/discover/starter-packs?limit=4&usersPerPack=6',
      {},
      createEnv(createInstrumentedD1(db, packsColdStats)),
    );
    assert.equal(packsCold.status, 200);
    assert.equal(packsCold.headers.get('x-cache-status'), 'MISS');
    assert.ok(packsColdStats.roundTrips >= 1);

    const packsWarmStats = createStats();
    const packsWarm = await app.request(
      'http://localhost/api/discover/starter-packs?usersPerPack=6&limit=4&ignored=1',
      {},
      createEnv(createInstrumentedD1(db, packsWarmStats)),
    );
    assert.equal(packsWarm.status, 200);
    assert.equal(packsWarm.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(packsWarm.headers.get('vary'), 'Cookie');
    assert.equal(packsWarmStats.roundTrips, 0);

    // 4. Concurrent in-flight coalescing -> 5 parallel requests trigger only 1 origin fetch
    invalidatePublicApiCache('discover:recommended-users:');
    const coalescedStats = createStats();
    const coalescedEnv = createEnv(
      createInstrumentedD1(db, coalescedStats, { delayMs: 25 }),
    );
    const parallelResponses = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.request(
          'http://localhost/api/discover/recommended-users?limit=4',
          {},
          coalescedEnv,
        ),
      ),
    );
    for (const r of parallelResponses) {
      assert.equal(r.status, 200);
      const body = (await r.json()) as { users: unknown[] };
      assert.ok(Array.isArray(body.users));
    }
    assert.equal(
      coalescedStats.roundTrips,
      1,
      `Expected 5 concurrent requests to coalesce into 1 D1 round-trip, got ${coalescedStats.roundTrips}`,
    );

    // 5. Stale-while-revalidate -> returns STALE-MEM immediately and refreshes in background
    invalidatePublicApiCache('discover:topics:');
    let fakeNow = 1_700_000_000_000;
    setPublicApiCacheNowForTest(() => fakeNow);
    try {
      const swrCold = await app.request(
        'http://localhost/api/discover/topics?limit=5',
        {},
        env,
      );
      assert.equal(swrCold.headers.get('x-cache-status'), 'MISS');

      // Advance 61s (past 60s TTL, inside 120s SWR window)
      fakeNow += 61_000;
      const bgStats = createStats();
      const swrStale = await app.request(
        'http://localhost/api/discover/topics?limit=5',
        {},
        createEnv(createInstrumentedD1(db, bgStats)),
      );
      assert.equal(swrStale.status, 200);
      assert.equal(swrStale.headers.get('x-cache-status'), 'STALE-MEM');

      // Wait briefly for background refresh to complete
      await new Promise((resolve) => setTimeout(resolve, 60));
      assert.ok(
        bgStats.roundTrips >= 1,
        'Expected SWR background revalidation to query D1',
      );

      // Next request should hit refreshed memory entry as HIT-MEM
      const afterSwrStats = createStats();
      const afterSwr = await app.request(
        'http://localhost/api/discover/topics?limit=5',
        {},
        createEnv(createInstrumentedD1(db, afterSwrStats)),
      );
      assert.equal(afterSwr.headers.get('x-cache-status'), 'HIT-MEM');
      assert.equal(afterSwrStats.roundTrips, 0);
    } finally {
      setPublicApiCacheNowForTest(null);
    }
  });

  it('enforces guest vs auth Cache-Control isolation and bidirectional user_blocks filtering on /starter-packs and /recommended-users', async () => {
    const viewerEmail = `${RUN_PREFIX}_v@example.com`;
    const authorOkEmail = `${RUN_PREFIX}_ok@example.com`;
    const authorFollowedEmail = `${RUN_PREFIX}_flw@example.com`;
    const authorBlockedByMeEmail = `${RUN_PREFIX}_bbm@example.com`;
    const authorBlockedMeEmail = `${RUN_PREFIX}_bm@example.com`;
    createdEmails.push(
      viewerEmail,
      authorOkEmail,
      authorFollowedEmail,
      authorBlockedByMeEmail,
      authorBlockedMeEmail,
    );

    const viewer = await registerUser(env, viewerEmail, `${RUN_PREFIX}_V`);
    const authorOk = await registerUser(env, authorOkEmail, `${RUN_PREFIX}_Ok`);
    const authorFollowed = await registerUser(
      env,
      authorFollowedEmail,
      `${RUN_PREFIX}_Flw`,
    );
    const authorBlockedByMe = await registerUser(
      env,
      authorBlockedByMeEmail,
      `${RUN_PREFIX}_BBM`,
    );
    const authorBlockedMe = await registerUser(
      env,
      authorBlockedMeEmail,
      `${RUN_PREFIX}_BM`,
    );
    createdUserIds.push(
      viewer.id,
      authorOk.id,
      authorFollowed.id,
      authorBlockedByMe.id,
      authorBlockedMe.id,
    );

    const tag = `缓存屏蔽话题_${RUN_PREFIX}`;
    createdTags.push(tag);
    const now = new Date().toISOString();

    // Seed high-follower topic posts for all 4 candidate authors + viewer
    const authors = [
      viewer,
      authorOk,
      authorFollowed,
      authorBlockedByMe,
      authorBlockedMe,
    ];
    const seedStmts: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 5, 9999999, ?)`,
        )
        .bind(tag, now),
    ];

    for (let i = 0; i < authors.length; i += 1) {
      const a = authors[i];
      const postId = `${RUN_PREFIX}_p_${i}`;
      createdPostIds.push(postId);
      seedStmts.push(
        db
          .prepare(
            'UPDATE users SET followers_count = ?, posts_count = 1 WHERE id = ?',
          )
          .bind(50000 - i * 100, a.id),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, ?, '', ?, 0, 0, ?, ?)`,
          )
          .bind(
            postId,
            a.id,
            `Post by ${a.id} #${tag}`,
            JSON.stringify([tag]),
            now,
            now,
          ),
        db
          .prepare(
            'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(postId, tag, now),
      );
    }

    // Viewer follows authorFollowed, blocks authorBlockedByMe, and is blocked by authorBlockedMe
    seedStmts.push(
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewer.id, authorFollowed.id, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewer.id, authorBlockedByMe.id, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(authorBlockedMe.id, viewer.id, now),
    );
    await db.batch(seedStmts);

    // 1. Guest (no session cookie) -> public Cache-Control + Vary: Cookie
    const guestPacksRes = await app.request(
      'http://localhost/api/discover/starter-packs?limit=4&usersPerPack=6',
      {},
      env,
    );
    assert.equal(guestPacksRes.status, 200);
    assert.match(
      guestPacksRes.headers.get('cache-control') ?? '',
      /^public,\s*s-maxage=\d+,\s*stale-while-revalidate=\d+$/,
    );
    assert.equal(guestPacksRes.headers.get('vary'), 'Cookie');

    const guestRecRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=5',
      {},
      env,
    );
    assert.equal(guestRecRes.status, 200);
    assert.match(
      guestRecRes.headers.get('cache-control') ?? '',
      /^public,\s*s-maxage=\d+,\s*stale-while-revalidate=\d+$/,
    );
    assert.equal(guestRecRes.headers.get('vary'), 'Cookie');

    // 2. Request with invalid/expired session cookie -> MUST return private, no-store
    const staleCookiePacksRes = await app.request(
      'http://localhost/api/discover/starter-packs?limit=4&usersPerPack=6',
      { headers: { cookie: 'session_token=expired_or_invalid_token' } },
      env,
    );
    assert.equal(staleCookiePacksRes.status, 200);
    assert.equal(
      staleCookiePacksRes.headers.get('cache-control'),
      'private, no-store',
    );

    const staleCookieRecRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=5',
      { headers: { cookie: 'session_token=expired_or_invalid_token' } },
      env,
    );
    assert.equal(staleCookieRecRes.status, 200);
    assert.equal(
      staleCookieRecRes.headers.get('cache-control'),
      'private, no-store',
    );

    // 3. Authenticated user -> private, no-store AND excludes self, followed, and both block directions
    const authPacksRes = await app.request(
      'http://localhost/api/discover/starter-packs?limit=4&usersPerPack=6',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(authPacksRes.status, 200);
    assert.equal(
      authPacksRes.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(authPacksRes.headers.get('vary'), 'Cookie');

    const authPacksData = (await authPacksRes.json()) as {
      packs: Array<{ tag: string; users: Array<{ id: string }> }>;
    };
    const targetPack = authPacksData.packs.find((p) => p.tag === tag);
    assert.ok(targetPack, `Expected pack for tag ${tag}`);
    const packIds = targetPack.users.map((u) => u.id);
    assert.ok(packIds.includes(authorOk.id), 'Should include unblocked author');
    assert.ok(!packIds.includes(viewer.id), 'Should exclude self');
    assert.ok(
      !packIds.includes(authorFollowed.id),
      'Should exclude followed user',
    );
    assert.ok(
      !packIds.includes(authorBlockedByMe.id),
      'Should exclude user blocked by viewer',
    );
    assert.ok(
      !packIds.includes(authorBlockedMe.id),
      'Should exclude user who blocked viewer',
    );

    const authRecRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=5',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(authRecRes.status, 200);
    assert.equal(authRecRes.headers.get('cache-control'), 'private, no-store');
  });

  it('bounds post_tags scan rows on a large multi-topic dataset compared to unbounded aggregation', async () => {
    const benchTag = `压测话题_${RUN_PREFIX}`;
    createdTags.push(benchTag);

    const authorIds: string[] = [];
    const nowBase = Date.UTC(2026, 5, 1, 0, 0, 0);
    const userStmts: D1PreparedStatement[] = [];
    for (let i = 0; i < 15; i += 1) {
      const uid = `${RUN_PREFIX}_bench_u_${i}`;
      authorIds.push(uid);
      createdUserIds.push(uid);
      const ts = new Date(nowBase + i * 1000).toISOString();
      userStmts.push(
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, followers_count, posts_count, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 40, ?, ?)`,
          )
          .bind(uid, `${uid}@example.com`, `BenchU${i}`, uid, 1000 + i, ts, ts),
      );
    }
    await db.batch(userStmts);

    // Seed 600 posts under benchTag (3x the 200-post recent window)
    const totalBenchPosts = 600;
    for (let offset = 0; offset < totalBenchPosts; offset += 50) {
      const batch: D1PreparedStatement[] = [];
      for (let j = offset; j < offset + 50; j += 1) {
        const pid = `${RUN_PREFIX}_bp_${String(j).padStart(4, '0')}`;
        createdPostIds.push(pid);
        const authorId = authorIds[j % authorIds.length];
        const ts = new Date(nowBase + j * 1000).toISOString();
        batch.push(
          db
            .prepare(
              `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
               VALUES (?, ?, 'bench post', '', ?, 0, 0, ?, ?)`,
            )
            .bind(pid, authorId, JSON.stringify([benchTag]), ts, ts),
          db
            .prepare(
              'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
            )
            .bind(pid, benchTag, ts),
        );
      }
      await db.batch(batch);
    }

    const viewerId = authorIds[0];
    const legacyUnboundedSql = `SELECT
        u.id,
        u.nickname,
        u.avatar_seed,
        COALESCE(up.avatar_url, '') AS avatar_url,
        COALESCE(up.bio, '') AS bio,
        CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
        COALESCE(oa.badge_label, '') AS official_badge,
        u.followers_count,
        u.posts_count,
        COUNT(DISTINCT pt.post_id) AS topic_posts_count
      FROM post_tags pt
      JOIN posts p ON p.id = pt.post_id
      JOIN users u ON u.id = p.author_id
      LEFT JOIN user_profiles up ON up.user_id = u.id
      LEFT JOIN official_accounts oa ON oa.user_id = u.id
      LEFT JOIN user_follows uf
        ON uf.follower_id = ? AND uf.following_id = u.id
      WHERE pt.tag = ?
        AND u.id != ?
        AND uf.following_id IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks ub
          WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id)
             OR (ub.blocker_id = u.id AND ub.blocked_id = ?)
        )
      GROUP BY u.id
      ORDER BY u.followers_count DESC, topic_posts_count DESC, u.posts_count DESC, u.created_at DESC
      LIMIT ?`;

    const legacyRes = await db
      .prepare(legacyUnboundedSql)
      .bind(viewerId, benchTag, viewerId, viewerId, viewerId, 6)
      .all();

    const optimizedRes = await db
      .prepare(DISCOVER_STARTER_PACK_QUERIES.topicUsersAuth)
      .bind(
        benchTag,
        STARTER_PACK_TOPIC_POST_WINDOW,
        viewerId,
        viewerId,
        viewerId,
        viewerId,
        viewerId,
        viewerId,
        6,
      )
      .all();

    assert.equal(optimizedRes.results?.length, 6);
    assert.equal(legacyRes.results?.length, 6);

    const legacyRowsRead = Number(legacyRes.meta?.rows_read ?? 0);
    const optimizedRowsRead = Number(optimizedRes.meta?.rows_read ?? 0);
    assert.ok(
      legacyRowsRead > 0 && optimizedRowsRead > 0,
      `Expected D1 rows_read metrics (legacy=${legacyRowsRead}, optimized=${optimizedRowsRead})`,
    );
    assert.ok(
      optimizedRowsRead < legacyRowsRead * 0.5,
      `Expected bounded CTE rows_read (${optimizedRowsRead}) to be < 50% of unbounded (${legacyRowsRead})`,
    );
  });

  it('reuses shared public base topics cache for authenticated GET /api/discover/topics without leaking isFollowing', async () => {
    const email = `${RUN_PREFIX}_topic_cache@example.com`;
    createdEmails.push(email);
    const viewer = await registerUser(env, email, `${RUN_PREFIX}_TopicCache`);
    createdUserIds.push(viewer.id);

    const followedTag = `缓存话题_${RUN_PREFIX}`;
    const unfollowedTag = `公开话题_${RUN_PREFIX}`;
    createdTags.push(followedTag, unfollowedTag);
    const now = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 12, 9999998, ?), (?, 8, 9999997, ?)`,
        )
        .bind(followedTag, now, unfollowedTag, now),
      db
        .prepare(
          `INSERT INTO user_followed_tags (user_id, tag, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewer.id, followedTag, now),
    ]);

    // 1. Warm shared base topics cache with a guest request
    invalidatePublicApiCache('discover:topics:');
    const guestWarmStats = createStats();
    const guestRes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      {},
      createEnv(createInstrumentedD1(db, guestWarmStats)),
    );
    assert.equal(guestRes.status, 200);
    assert.equal(guestRes.headers.get('x-cache-status'), 'MISS');
    assert.ok(
      guestWarmStats.sqls.some((sql) => sql.includes('topic_stats')),
      'Cold guest request should query topic_stats',
    );

    // 2. Authenticated request reuses cached base topics: 0 topic_stats / trend_topics queries
    const authWarmStats = createStats();
    const authRes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      { headers: { cookie: viewer.cookie } },
      createEnv(createInstrumentedD1(db, authWarmStats)),
    );
    assert.equal(authRes.status, 200);
    assert.equal(authRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(authRes.headers.get('vary'), 'Cookie');
    assert.equal(
      authWarmStats.sqls.some(
        (sql) => sql.includes('topic_stats') || sql.includes('trend_topics'),
      ),
      false,
      `Authenticated request must reuse warmed base topics cache without querying topic_stats/trend_topics, saw: ${authWarmStats.sqls.join(' | ')}`,
    );
    assert.equal(
      authWarmStats.sqls.some((sql) => sql.includes('user_followed_tags')),
      true,
      'Authenticated request should still query user_followed_tags for viewer follow state',
    );

    const authBody = (await authRes.json()) as {
      topics: Array<{ tag: string; isFollowing?: boolean }>;
    };
    const foundFollowed = authBody.topics.find((t) => t.tag === followedTag);
    const foundUnfollowed = authBody.topics.find(
      (t) => t.tag === unfollowedTag,
    );
    assert.ok(foundFollowed, 'Expected followedTag in authenticated topics');
    assert.ok(
      foundUnfollowed,
      'Expected unfollowedTag in authenticated topics',
    );
    assert.equal(foundFollowed.isFollowing, true);
    assert.equal(foundUnfollowed.isFollowing, false);

    // 3. Stale/invalid session cookie also reuses base topics cache while returning private, no-store
    const staleCookieStats = createStats();
    const staleCookieRes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      { headers: { cookie: 'session_token=invalid_or_expired_token' } },
      createEnv(createInstrumentedD1(db, staleCookieStats)),
    );
    assert.equal(staleCookieRes.status, 200);
    assert.equal(
      staleCookieRes.headers.get('cache-control'),
      'private, no-store',
    );
    assert.equal(staleCookieRes.headers.get('vary'), 'Cookie');
    assert.equal(
      staleCookieStats.sqls.some(
        (sql) => sql.includes('topic_stats') || sql.includes('trend_topics'),
      ),
      false,
      'Stale cookie request should also reuse warmed base topics cache',
    );
    const staleBody = (await staleCookieRes.json()) as {
      topics: Array<{ tag: string; isFollowing?: boolean }>;
    };
    assert.ok(staleBody.topics.every((t) => t.isFollowing === false));

    // 4. Cold authenticated request populates public base cache WITHOUT leaking isFollowing to subsequent guest HIT-MEM
    invalidatePublicApiCache('discover:topics:');
    const authColdRes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(authColdRes.status, 200);
    assert.equal(authColdRes.headers.get('cache-control'), 'private, no-store');

    const guestAfterAuthStats = createStats();
    const guestAfterAuthRes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      {},
      createEnv(createInstrumentedD1(db, guestAfterAuthStats)),
    );
    assert.equal(guestAfterAuthRes.status, 200);
    assert.equal(guestAfterAuthRes.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(
      guestAfterAuthRes.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    assert.equal(guestAfterAuthRes.headers.get('vary'), 'Cookie');
    assert.equal(guestAfterAuthStats.roundTrips, 0);
    const guestAfterAuthBody = (await guestAfterAuthRes.json()) as {
      topics: Array<Record<string, unknown>>;
    };
    assert.ok(
      guestAfterAuthBody.topics.every((t) => !('isFollowing' in t)),
      'Public cached base topics must never contain private isFollowing field',
    );
  });

  it('uses a single lightweight D1 query without user_profiles for authenticated /topics and /topics/directory, shares Top-12 cache across limit=8 and limit=6, and isolates accounts and banned sessions', async () => {
    const emailA = `${RUN_PREFIX}_single_a@example.com`;
    const emailB = `${RUN_PREFIX}_single_b@example.com`;
    const emailBanned = `${RUN_PREFIX}_single_ban@example.com`;
    createdEmails.push(emailA, emailB, emailBanned);

    const userA = await registerUser(env, emailA, `${RUN_PREFIX}_SingleA`);
    const userB = await registerUser(env, emailB, `${RUN_PREFIX}_SingleB`);
    const userBanned = await registerUser(
      env,
      emailBanned,
      `${RUN_PREFIX}_SingleBan`,
    );
    createdUserIds.push(userA.id, userB.id, userBanned.id);

    const tagA = `单查话题A_${RUN_PREFIX}`;
    const tagB = `单查话题B_${RUN_PREFIX}`;
    const ghostTag = `幽灵话题_${RUN_PREFIX}`;
    createdTags.push(tagA, tagB, ghostTag);
    const postAId = `post_dir_a_${RUN_PREFIX}`;
    const postBId = `post_dir_b_${RUN_PREFIX}`;
    createdPostIds.push(postAId, postBId);
    const now = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, ?), (?, ?, ?, ?, 'public', ?, ?)`,
        )
        .bind(
          postAId,
          userA.id,
          `目录公开帖 A #${tagA}`,
          JSON.stringify([tagA]),
          now,
          now,
          postBId,
          userA.id,
          `目录公开帖 B #${tagB}`,
          JSON.stringify([tagB]),
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?), (?, ?, ?)`,
        )
        .bind(postAId, tagA, now, postBId, tagB, now),
      db
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 20, 9999999, ?), (?, 18, 9999996, ?), (?, 25, 9999998, ?)`,
        )
        .bind(tagA, now, tagB, now, ghostTag, now),
      db
        .prepare(
          `INSERT INTO user_followed_tags (user_id, tag, created_at)
           VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
        )
        .bind(
          userA.id,
          tagA,
          now,
          userB.id,
          tagB,
          now,
          userBanned.id,
          tagA,
          now,
        ),
      db
        .prepare(`UPDATE users SET status = 'deactivated' WHERE id = ?`)
        .bind(userBanned.id),
    ]);

    // 1. Guest limit=8 populates the single Top-12 cache, then limit=6 hits HIT-MEM with 0 D1 calls
    invalidatePublicApiCache('discover:topics:');
    const limit8Stats = createStats();
    const limit8Res = await app.request(
      'http://localhost/api/discover/topics?limit=8',
      {},
      createEnv(createInstrumentedD1(db, limit8Stats)),
    );
    assert.equal(limit8Res.status, 200);
    assert.equal(limit8Res.headers.get('x-cache-status'), 'MISS');
    assert.equal(
      limit8Res.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    assert.equal(limit8Res.headers.get('vary'), 'Cookie');
    const limit8Body = (await limit8Res.json()) as {
      topics: Array<{ tag: string; postsCount: number; heatScore: number }>;
    };
    assert.equal(limit8Body.topics.length, 8);

    const limit6Stats = createStats();
    const limit6Res = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      {},
      createEnv(createInstrumentedD1(db, limit6Stats)),
    );
    assert.equal(limit6Res.status, 200);
    assert.equal(limit6Res.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(
      limit6Res.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    assert.equal(limit6Res.headers.get('vary'), 'Cookie');
    assert.equal(
      limit6Stats.roundTrips,
      0,
      `Expected limit=6 to reuse Top-12 cache from limit=8 with 0 D1 calls, got ${limit6Stats.roundTrips}`,
    );
    const limit6Body = (await limit6Res.json()) as {
      topics: Array<{ tag: string; postsCount: number; heatScore: number }>;
    };
    assert.equal(limit6Body.topics.length, 6);
    assert.deepEqual(limit6Body.topics, limit8Body.topics.slice(0, 6));

    // 2. Authenticated /api/discover/topics (userA & userB) with warm base cache -> exactly 1 D1 query, no user_profiles, isolated isFollowing
    const authAStats = createStats();
    const authARes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      { headers: { cookie: userA.cookie } },
      createEnv(createInstrumentedD1(db, authAStats)),
    );
    assert.equal(authARes.status, 200);
    assert.equal(authARes.headers.get('cache-control'), 'private, no-store');
    assert.equal(authARes.headers.get('vary'), 'Cookie');
    assert.equal(
      authAStats.roundTrips,
      1,
      `Expected exactly 1 D1 round-trip for authenticated /topics on warm cache, got ${authAStats.roundTrips}: ${authAStats.sqls.join(' | ')}`,
    );
    assert.equal(authAStats.statementsExecuted, 1);
    assert.equal(
      authAStats.sqls.some((sql) => sql.includes('user_profiles')),
      false,
      `Authenticated /topics must not query user_profiles, saw: ${authAStats.sqls.join(' | ')}`,
    );
    const authABody = (await authARes.json()) as {
      topics: Array<{ tag: string; isFollowing: boolean }>;
    };
    assert.equal(authABody.topics.length, 6);
    assert.equal(
      authABody.topics.find((t) => t.tag === tagA)?.isFollowing,
      true,
    );
    assert.equal(
      authABody.topics.find((t) => t.tag === tagB)?.isFollowing,
      false,
    );

    const authBStats = createStats();
    const authBRes = await app.request(
      'http://localhost/api/discover/topics?limit=8',
      { headers: { cookie: userB.cookie } },
      createEnv(createInstrumentedD1(db, authBStats)),
    );
    assert.equal(authBRes.status, 200);
    assert.equal(authBRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(authBRes.headers.get('vary'), 'Cookie');
    assert.equal(authBStats.roundTrips, 1);
    assert.equal(
      authBStats.sqls.some((sql) => sql.includes('user_profiles')),
      false,
    );
    const authBBody = (await authBRes.json()) as {
      topics: Array<{ tag: string; isFollowing: boolean }>;
    };
    assert.equal(authBBody.topics.length, 8);
    assert.equal(
      authBBody.topics.find((t) => t.tag === tagA)?.isFollowing,
      false,
    );
    assert.equal(
      authBBody.topics.find((t) => t.tag === tagB)?.isFollowing,
      true,
    );

    // 3. Deactivated/banned user session gracefully degrades to isFollowing: false with private, no-store
    const bannedStats = createStats();
    const bannedRes = await app.request(
      'http://localhost/api/discover/topics?limit=6',
      { headers: { cookie: userBanned.cookie } },
      createEnv(createInstrumentedD1(db, bannedStats)),
    );
    assert.equal(bannedRes.status, 200);
    assert.equal(bannedRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(bannedRes.headers.get('vary'), 'Cookie');
    assert.equal(bannedStats.roundTrips, 1);
    const bannedBody = (await bannedRes.json()) as {
      topics: Array<{ tag: string; isFollowing: boolean }>;
    };
    assert.ok(bannedBody.topics.every((t) => t.isFollowing === false));

    // 4. GET /api/discover/topics/directory: warm guest cache, then authenticated hits 1 D1 query without user_profiles
    invalidatePublicApiCache('discover:topics-directory:');
    const dirGuestRes = await app.request(
      'http://localhost/api/discover/topics/directory?page=1&limit=24',
      {},
      env,
    );
    assert.equal(dirGuestRes.status, 200);
    assert.equal(
      dirGuestRes.headers.get('cache-control'),
      'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
    );
    assert.equal(dirGuestRes.headers.get('vary'), 'Cookie');

    const dirAuthAStats = createStats();
    const dirAuthARes = await app.request(
      'http://localhost/api/discover/topics/directory?page=1&limit=24',
      { headers: { cookie: userA.cookie } },
      createEnv(createInstrumentedD1(db, dirAuthAStats)),
    );
    assert.equal(dirAuthARes.status, 200);
    assert.equal(dirAuthARes.headers.get('cache-control'), 'private, no-store');
    assert.equal(dirAuthARes.headers.get('vary'), 'Cookie');
    assert.equal(
      dirAuthAStats.roundTrips,
      1,
      `Expected exactly 1 D1 round-trip for authenticated /topics/directory on warm cache, got ${dirAuthAStats.roundTrips}: ${dirAuthAStats.sqls.join(' | ')}`,
    );
    assert.equal(dirAuthAStats.statementsExecuted, 1);
    assert.equal(
      dirAuthAStats.sqls.some((sql) => sql.includes('user_profiles')),
      false,
      `Authenticated /topics/directory must not query user_profiles, saw: ${dirAuthAStats.sqls.join(' | ')}`,
    );
    assert.equal(
      dirAuthAStats.sqls.some((sql) => sql.includes('topic_stats')),
      false,
      'Authenticated /topics/directory must reuse warm directory cache',
    );

    const dirAuthABody = (await dirAuthARes.json()) as {
      topics: Array<{ tag: string; isFollowing: boolean }>;
      pagination: { page: number; limit: number; total: number };
    };
    assert.equal(dirAuthABody.pagination.page, 1);
    assert.equal(dirAuthABody.pagination.limit, 24);
    assert.equal(
      dirAuthABody.topics.find((t) => t.tag === tagA)?.isFollowing,
      true,
    );
    assert.equal(
      dirAuthABody.topics.find((t) => t.tag === tagB)?.isFollowing,
      false,
    );
    assert.equal(
      dirAuthABody.topics.some((t) => t.tag === ghostTag),
      false,
      'Ghost topic without public indexable posts must be excluded from /api/discover/topics/directory',
    );

    const dirAuthBStats = createStats();
    const dirAuthBRes = await app.request(
      'http://localhost/api/discover/topics/directory?page=1&limit=24',
      { headers: { cookie: userB.cookie } },
      createEnv(createInstrumentedD1(db, dirAuthBStats)),
    );
    assert.equal(dirAuthBRes.status, 200);
    assert.equal(dirAuthBStats.roundTrips, 1);
    const dirAuthBBody = (await dirAuthBRes.json()) as {
      topics: Array<{ tag: string; isFollowing: boolean }>;
    };
    assert.equal(
      dirAuthBBody.topics.find((t) => t.tag === tagA)?.isFollowing,
      false,
    );
    assert.equal(
      dirAuthBBody.topics.find((t) => t.tag === tagB)?.isFollowing,
      true,
    );
  });

  it('GET /api/discover/recommended-users exposes isPrivate, hasRequestedFollow, and followsYou for authenticated users while preserving guest public cache isolation', async () => {
    invalidatePublicApiCache();

    const viewerEmail = `${RUN_PREFIX}_rec_viewer@example.com`;
    const privateEmail = `${RUN_PREFIX}_rec_private@example.com`;
    const mutualEmail = `${RUN_PREFIX}_rec_mutual@example.com`;
    createdEmails.push(viewerEmail, privateEmail, mutualEmail);

    const [viewer, privateUser, mutualUser] = await Promise.all([
      registerUser(env, viewerEmail, `${RUN_PREFIX}_RecViewer`),
      registerUser(env, privateEmail, `${RUN_PREFIX}_RecPrivate`),
      registerUser(env, mutualEmail, `${RUN_PREFIX}_RecMutual`),
    ]);
    createdUserIds.push(viewer.id, privateUser.id, mutualUser.id);

    const now = new Date().toISOString();
    await db.batch([
      // Boost followers_count so both test creators rank at the top of limit=10
      db
        .prepare(
          'UPDATE users SET is_private = 1, followers_count = 999999, posts_count = 100 WHERE id = ?',
        )
        .bind(privateUser.id),
      db
        .prepare(
          'UPDATE users SET is_private = 0, followers_count = 999998, posts_count = 100 WHERE id = ?',
        )
        .bind(mutualUser.id),
      // Viewer has a pending follow request to privateUser
      db
        .prepare(
          'INSERT INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewer.id, privateUser.id, now),
      // Both privateUser and mutualUser follow viewer
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(privateUser.id, viewer.id, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(mutualUser.id, viewer.id, now),
    ]);

    // 1. Authenticated viewer sees accurate isPrivate, hasRequestedFollow, and followsYou
    const authRes = await app.request(
      'http://localhost/api/discover/recommended-users?limit=10',
      { headers: { cookie: viewer.cookie } },
      env,
    );
    assert.equal(authRes.status, 200);
    assert.equal(authRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(authRes.headers.get('vary'), 'Cookie');

    const authBody = (await authRes.json()) as {
      users: Array<{
        id: string;
        isPrivate: boolean;
        isFollowing: boolean;
        hasRequestedFollow: boolean;
        followsYou: boolean;
      }>;
    };
    const authPrivate = authBody.users.find((u) => u.id === privateUser.id);
    const authMutual = authBody.users.find((u) => u.id === mutualUser.id);
    assert.ok(authPrivate, 'Expected privateUser in authenticated response');
    assert.ok(authMutual, 'Expected mutualUser in authenticated response');
    assert.equal(authPrivate.isPrivate, true);
    assert.equal(authPrivate.isFollowing, false);
    assert.equal(authPrivate.hasRequestedFollow, true);
    assert.equal(authPrivate.followsYou, true);

    assert.equal(authMutual.isPrivate, false);
    assert.equal(authMutual.isFollowing, false);
    assert.equal(authMutual.hasRequestedFollow, false);
    assert.equal(authMutual.followsYou, true);

    // 2. Guest request uses public cache and strictly defaults viewer relations to false
    const guestMissStats = createStats();
    const guestRes1 = await app.request(
      'http://localhost/api/discover/recommended-users?limit=10',
      {},
      createEnv(createInstrumentedD1(db, guestMissStats)),
    );
    assert.equal(guestRes1.status, 200);
    assert.equal(
      guestRes1.headers.get('cache-control'),
      'public, s-maxage=30, stale-while-revalidate=60',
    );
    assert.equal(guestRes1.headers.get('vary'), 'Cookie');
    assert.equal(guestMissStats.roundTrips, 1);

    const guestBody1 = (await guestRes1.json()) as {
      users: Array<{
        id: string;
        isPrivate: boolean;
        isFollowing: boolean;
        hasRequestedFollow: boolean;
        followsYou: boolean;
      }>;
    };
    const guestPrivate = guestBody1.users.find((u) => u.id === privateUser.id);
    const guestMutual = guestBody1.users.find((u) => u.id === mutualUser.id);
    assert.ok(guestPrivate, 'Expected privateUser in guest response');
    assert.ok(guestMutual, 'Expected mutualUser in guest response');
    assert.equal(guestPrivate.isPrivate, true);
    assert.equal(guestPrivate.hasRequestedFollow, false);
    assert.equal(guestPrivate.followsYou, false);
    assert.equal(guestMutual.isPrivate, false);
    assert.equal(guestMutual.hasRequestedFollow, false);
    assert.equal(guestMutual.followsYou, false);

    // 3. Second guest request hits public cache with 0 D1 round-trips
    const guestHitStats = createStats();
    const guestRes2 = await app.request(
      'http://localhost/api/discover/recommended-users?limit=10',
      {},
      createEnv(createInstrumentedD1(db, guestHitStats)),
    );
    assert.equal(guestRes2.status, 200);
    assert.equal(guestHitStats.roundTrips, 0);
  });

  it('gates post-login topic follow, home reading markers, and user lists requests by active view and consuming panels', () => {
    // 1. Direct navigation to non-feed views skips all three initialization requests
    for (const activeNav of [
      'notifications',
      'messages',
      'bookmarks',
      'post',
      'profile',
    ]) {
      assert.equal(
        shouldEnableTopicFollow({
          activeNav,
          activeTag: '',
          listMenuOpen: false,
          discoverDrawerOpen: false,
        }),
        false,
      );
      assert.equal(
        shouldInitHomeReadingMarker({ userId: 'u1', activeNav }),
        false,
      );
      assert.equal(
        shouldLoadUserLists({
          activeNav,
          sort: 'latest',
          activeListId: '',
          listMenuOpen: false,
          listsManagerOpen: false,
        }),
        false,
      );
    }

    // 2. Default home feed (sort === 'latest') avoids eager GET /api/lists while enabling topic follow & home marker
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'feed',
        sort: 'latest',
        activeListId: '',
        listMenuOpen: false,
        listsManagerOpen: false,
      }),
      false,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'feed',
        activeTag: '',
        listMenuOpen: false,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldInitHomeReadingMarker({ userId: 'u1', activeNav: 'feed' }),
      true,
    );

    // 3. Switching to following feed, opening list menu / manager, or selecting an active list enables GET /api/lists
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'feed',
        sort: 'following',
        activeListId: '',
        listMenuOpen: false,
        listsManagerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'feed',
        sort: 'latest',
        activeListId: 'list-1',
        listMenuOpen: false,
        listsManagerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'notifications',
        sort: 'latest',
        activeListId: '',
        listMenuOpen: true,
        listsManagerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'notifications',
        sort: 'latest',
        activeListId: '',
        listMenuOpen: false,
        listsManagerOpen: true,
      }),
      true,
    );

    // 4. Discover drawer, search, activeTag, or list menu enables useTopicFollow on demand
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'notifications',
        activeTag: '',
        listMenuOpen: false,
        discoverDrawerOpen: true,
      }),
      true,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'search',
        activeTag: '',
        listMenuOpen: false,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'notifications',
        activeTag: 'TypeScript',
        listMenuOpen: false,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'notifications',
        activeTag: '',
        listMenuOpen: true,
        discoverDrawerOpen: false,
      }),
      true,
    );

    // 5. Verify CommunityPage.tsx and useTopicFollow.ts wire up all three gates and account-switch resets
    const useTopicFollowSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/hooks/useTopicFollow.ts'),
      'utf8',
    );
    assert.match(useTopicFollowSrc, /enabled\?:\s*boolean/);
    assert.match(useTopicFollowSrc, /options\.enabled\s*\?\?\s*true/);
    assert.match(useTopicFollowSrc, /loadedUserIdRef/);
    assert.match(useTopicFollowSrc, /prevUserIdRef/);

    const communityPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/pages/CommunityPage.tsx'),
      'utf8',
    );
    assert.match(
      communityPageSrc,
      /const\s+needsUserLists\s*=\s*shouldLoadUserLists\(/,
    );
    assert.match(
      communityPageSrc,
      /shouldInitHomeReadingMarker\(\{\s*userId,\s*activeNav\s*\}\)/,
    );
    assert.match(
      communityPageSrc,
      /useTopicFollow\(\{[\s\S]*?enabled:\s*shouldLoadFollowedTopics/,
    );
  });
});
