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
import { postRoutes } from '../src/routes/posts';
import { searchRoutes } from '../src/routes/search';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/search', searchRoutes);
app.route('/api/posts', postRoutes);

interface CapturedQuery {
  sql: string;
  params: unknown[];
  viaBatch: boolean;
}

interface TraceRecorder {
  queries: CapturedQuery[];
  batchCalls: CapturedQuery[][];
}

function createTracingD1(
  rawDb: D1Database,
  recorder: TraceRecorder,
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
            recorder.queries.push({ sql, params, viaBatch: false });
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
          const batchEntries: CapturedQuery[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            const entry: CapturedQuery = {
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
              viaBatch: true,
            };
            recorder.queries.push(entry);
            batchEntries.push(entry);
            return wrapped.__rawStmt ?? s;
          });
          recorder.batchCalls.push(batchEntries);
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

async function explainQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail?: string }>();
  return (res.results ?? []).map((row) => String(row.detail ?? ''));
}

describe('Search batching, session reuse, and prefix-first index optimization', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let rawDb: D1Database;
  let baseEnv: AppEnv['Bindings'];

  const suffix = crypto.randomUUID().slice(0, 8);
  const keyword = `optq${suffix}`;

  const viewerId = `opt_viewer_${suffix}`;
  const viewerToken = `tok_opt_viewer_${suffix}`;
  const officialId = `opt_official_${suffix}`;
  const exactUserId = `opt_exact_${suffix}`;
  const prefixUserHighId = `opt_prefix_hi_${suffix}`;
  const prefixUserLowId = `opt_prefix_lo_${suffix}`;
  const infixUserId = `opt_infix_${suffix}`;

  const exactTopic = keyword;
  const prefixTopicHigh = `${keyword}_alpha`;
  const prefixTopicLow = `${keyword}_beta`;
  const infixTopic = `zzz_${keyword}_mid`;

  const listTopSubId = `opt_list_top_${suffix}`;
  const listLowSubId = `opt_list_low_${suffix}`;
  const packActiveId = `opt_pack_active_${suffix}`;
  const packEmptyId = `opt_pack_empty_${suffix}`;
  const postId = `opt_post_${suffix}`;

  const createdUserIds = [
    viewerId,
    officialId,
    exactUserId,
    prefixUserHighId,
    prefixUserLowId,
    infixUserId,
  ];
  const createdTopics = [
    exactTopic,
    prefixTopicHigh,
    prefixTopicLow,
    infixTopic,
  ];
  const createdListIds = [listTopSubId, listLowSubId];
  const createdPackIds = [packActiveId, packEmptyId];

  function authedHeaders(token: string): Record<string, string> {
    return { Cookie: `${USER_SESSION_COOKIE}=${token}` };
  }

  function makeTracedEnv(): {
    env: AppEnv['Bindings'];
    recorder: TraceRecorder;
  } {
    const recorder: TraceRecorder = { queries: [], batchCalls: [] };
    return {
      env: {
        ...baseEnv,
        DB: createTracingD1(rawDb, recorder),
      },
      recorder,
    };
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    baseEnv = proxy.env;

    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(viewerToken);
    const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          viewerId,
          `${viewerId}@example.com`,
          `OptViewer_${suffix}`,
          `optviewer_${suffix}`,
          viewerId,
          5,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), viewerId, tokenHash, expiresAt, nowIso),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          officialId,
          `${officialId}@example.com`,
          `Team_${suffix}`,
          `team_${suffix}`,
          officialId,
          100,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO official_accounts (user_id, handle, badge_label, description, is_feedback_account, created_at)
           VALUES (?, ?, '官方', ?, 0, ?)`,
        )
        .bind(
          officialId,
          `hq_${keyword}`,
          `Official hub for ${keyword}`,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          exactUserId,
          `${exactUserId}@example.com`,
          keyword,
          keyword.toLowerCase(),
          exactUserId,
          10,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          prefixUserHighId,
          `${prefixUserHighId}@example.com`,
          `${keyword}_high`,
          `${keyword}_high`,
          prefixUserHighId,
          80,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          prefixUserLowId,
          `${prefixUserLowId}@example.com`,
          `${keyword}_low`,
          `${keyword}_low`,
          prefixUserLowId,
          20,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          infixUserId,
          `${infixUserId}@example.com`,
          `mid_${keyword}_tail`,
          `mid_${keyword}_tail`,
          infixUserId,
          500,
          nowIso,
          nowIso,
        ),
      // Topics: exact, 2 prefix, 1 infix
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 5, 10.0, ?)`,
        )
        .bind(exactTopic, nowIso),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 20, 90.0, ?)`,
        )
        .bind(prefixTopicHigh, nowIso),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 8, 30.0, ?)`,
        )
        .bind(prefixTopicLow, nowIso),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 50, 200.0, ?)`,
        )
        .bind(infixTopic, nowIso),
      // Public lists with members and subscriptions
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, ?)`,
        )
        .bind(
          listTopSubId,
          prefixUserHighId,
          `${keyword} 热门列表`,
          '高订阅公开列表',
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, ?)`,
        )
        .bind(
          listLowSubId,
          prefixUserLowId,
          `${keyword} 普通列表`,
          '低订阅公开列表',
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(listTopSubId, exactUserId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(listTopSubId, prefixUserLowId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO user_list_subscriptions (subscriber_id, list_id, created_at, updated_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(viewerId, listTopSubId, nowIso, nowIso),
      // Starter packs: one with 2 active members, one empty (must be excluded)
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          packActiveId,
          prefixUserHighId,
          `${keyword} 精选关注包`,
          `包含 ${keyword} 活跃成员`,
          nowIso,
          nowIso,
        ),
      rawDb
        .prepare(
          `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(packActiveId, exactUserId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(packActiveId, prefixUserLowId, nowIso),
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          packEmptyId,
          prefixUserLowId,
          `${keyword} 空关注包`,
          '没有成员的关注包不应返回',
          nowIso,
          nowIso,
        ),
      // Public post
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, visibility, language, created_at, updated_at)
           VALUES (?, ?, ?, 'public', 'zh', ?, ?)`,
        )
        .bind(
          postId,
          prefixUserHighId,
          `验证 ${keyword} 批处理与索引优化 #${prefixTopicHigh}`,
          nowIso,
          nowIso,
        ),
    ]);
  });

  after(async () => {
    try {
      if (rawDb) {
        const userPh = createdUserIds.map(() => '?').join(', ');
        const topicPh = createdTopics.map(() => '?').join(', ');
        const listPh = createdListIds.map(() => '?').join(', ');
        const packPh = createdPackIds.map(() => '?').join(', ');
        await rawDb.batch([
          rawDb.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
          rawDb
            .prepare(`DELETE FROM topic_stats WHERE tag IN (${topicPh})`)
            .bind(...createdTopics),
          rawDb
            .prepare(
              `DELETE FROM starter_pack_members WHERE pack_id IN (${packPh})`,
            )
            .bind(...createdPackIds),
          rawDb
            .prepare(`DELETE FROM starter_packs WHERE id IN (${packPh})`)
            .bind(...createdPackIds),
          rawDb
            .prepare(
              `DELETE FROM user_list_subscriptions WHERE list_id IN (${listPh})`,
            )
            .bind(...createdListIds),
          rawDb
            .prepare(
              `DELETE FROM user_list_members WHERE list_id IN (${listPh})`,
            )
            .bind(...createdListIds),
          rawDb
            .prepare(`DELETE FROM user_lists WHERE id IN (${listPh})`)
            .bind(...createdListIds),
          rawDb
            .prepare(
              `DELETE FROM official_accounts WHERE user_id IN (${userPh})`,
            )
            .bind(...createdUserIds),
          rawDb
            .prepare(`DELETE FROM sessions WHERE user_id IN (${userPh})`)
            .bind(...createdUserIds),
          rawDb
            .prepare(`DELETE FROM users WHERE id IN (${userPh})`)
            .bind(...createdUserIds),
        ]);
      }
    } finally {
      if (proxy) {
        await proxy.dispose();
      }
    }
  });

  it('GET /api/search/suggestions uses 1 db.batch (2 statements), 0 COUNT(*), and hits prefix indexes when prefix hits satisfy limit', async () => {
    const { env, recorder } = makeTracedEnv();
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search/suggestions?q=${encodeURIComponent(keyword)}&limit=2`,
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      query: string;
      users: Array<{ id: string }>;
      topics: Array<{ tag: string }>;
    };

    assert.equal(data.users.length, 2);
    assert.deepEqual(
      data.users.map((u) => u.id),
      [officialId, exactUserId],
      'official account must rank first, followed by exact match',
    );
    assert.equal(data.topics.length, 2);
    assert.deepEqual(
      data.topics.map((t) => t.tag),
      [exactTopic, prefixTopicHigh],
      'exact topic must rank first, followed by highest heat prefix topic',
    );

    // Strictly 1 db.batch with 2 statements and 0 COUNT(*)
    assert.equal(
      recorder.batchCalls.length,
      1,
      `expected 1 db.batch call, got ${recorder.batchCalls.length}`,
    );
    assert.equal(
      recorder.batchCalls[0].length,
      2,
      `expected 2 statements in db.batch, got ${recorder.batchCalls[0].length}`,
    );
    const countQueries = recorder.queries.filter((q) =>
      /\bSELECT\s+COUNT\s*\(/i.test(q.sql),
    );
    assert.equal(
      countQueries.length,
      0,
      'suggestions must never execute SELECT COUNT(*)',
    );

    // Verify EXPLAIN QUERY PLAN for both statements
    const [userQuery, topicQuery] = recorder.batchCalls[0];
    const userPlan = await explainQueryPlan(
      rawDb,
      userQuery.sql,
      userQuery.params,
    );
    assert.ok(
      userPlan.some((line) => line.includes('idx_users_nickname_lower_rank')),
      `expected user prefix query to use idx_users_nickname_lower_rank, got:\n${userPlan.join('\n')}`,
    );

    const topicPlan = await explainQueryPlan(
      rawDb,
      topicQuery.sql,
      topicQuery.params,
    );
    assert.ok(
      topicPlan.some((line) =>
        line.includes('idx_topic_stats_tag_lower_posts'),
      ),
      `expected topic prefix query to use idx_topic_stats_tag_lower_posts, got:\n${topicPlan.join('\n')}`,
    );
  });

  it('GET /api/search/suggestions falls back to infix scan when prefix hits < limit while keeping priority order and 0 COUNT(*)', async () => {
    const { env, recorder } = makeTracedEnv();
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search/suggestions?q=${encodeURIComponent(keyword)}&limit=6`,
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      users: Array<{ id: string }>;
      topics: Array<{ tag: string }>;
    };

    assert.deepEqual(
      data.users.map((u) => u.id),
      [officialId, exactUserId, prefixUserHighId, prefixUserLowId, infixUserId],
      'must preserve official > exact > prefix (by followers) > infix order with no duplicates',
    );
    assert.deepEqual(
      data.topics.map((t) => t.tag),
      [exactTopic, prefixTopicHigh, prefixTopicLow, infixTopic],
      'must preserve exact > prefix (by heat) > infix order with no duplicates',
    );

    const countQueries = recorder.queries.filter((q) =>
      /\bSELECT\s+COUNT\s*\(/i.test(q.sql),
    );
    assert.equal(
      countQueries.length,
      0,
      'suggestions fallback must still execute 0 SELECT COUNT(*)',
    );
  });

  it('GET /api/search?type=all reuses resolved session (1 sessions query), batches all 4 entity sections into 1 db.batch, and uses visibility/merged-member plans', async () => {
    const { env, recorder } = makeTracedEnv();
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=all&limit=5`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      type: string;
      sections: {
        posts: { items: Array<{ id: string }>; total: number };
        users: { items: Array<{ id: string }>; total: number };
        topics: { items: Array<{ tag: string }>; total: number };
        lists: {
          items: Array<{
            id: string;
            membersCount: number;
            subscribersCount: number;
          }>;
          total: number;
        };
        starter_packs: {
          items: Array<{
            id: string;
            membersCount: number;
            previewMembers: Array<{ id: string }>;
          }>;
          total: number;
        };
      };
    };

    assert.equal(data.type, 'all');
    assert.ok(data.sections.posts.items.some((p) => p.id === postId));
    assert.deepEqual(
      data.sections.users.items.map((u) => u.id),
      [officialId, exactUserId, prefixUserHighId, prefixUserLowId, infixUserId],
    );
    assert.equal(data.sections.users.total, 5);
    assert.deepEqual(
      data.sections.topics.items.map((t) => t.tag),
      [exactTopic, prefixTopicHigh, prefixTopicLow, infixTopic],
    );
    assert.equal(data.sections.topics.total, 4);

    // Lists: ranked by subscribers_count DESC, members_count DESC
    assert.deepEqual(
      data.sections.lists.items.map((l) => l.id),
      [listTopSubId, listLowSubId],
    );
    assert.equal(data.sections.lists.items[0].membersCount, 2);
    assert.equal(data.sections.lists.items[0].subscribersCount, 1);
    assert.equal(data.sections.lists.items[1].membersCount, 0);
    assert.equal(data.sections.lists.items[1].subscribersCount, 0);

    // Starter packs: active pack returned with membersCount=2 and 2 previewMembers; empty pack excluded
    assert.deepEqual(
      data.sections.starter_packs.items.map((p) => p.id),
      [packActiveId],
    );
    assert.equal(data.sections.starter_packs.items[0].membersCount, 2);
    assert.equal(data.sections.starter_packs.items[0].previewMembers.length, 2);

    // Verify sessions table queried ONLY ONCE (reused across search + posts)
    const sessionQueries = recorder.queries.filter((q) =>
      /\bFROM\s+sessions\b/i.test(q.sql),
    );
    assert.equal(
      sessionQueries.length,
      1,
      `expected exactly 1 sessions query for logged-in type=all, got ${sessionQueries.length}`,
    );

    // Verify all 4 non-post entity initial queries were merged into 1 db.batch of 4 statements (no standalone COUNT(*) queries)
    const mergedEntityBatch = recorder.batchCalls.find(
      (batch) =>
        batch.length === 4 &&
        batch.some((q) => q.sql.includes('FROM users u')) &&
        batch.some((q) => q.sql.includes('FROM topic_stats ts')) &&
        batch.some((q) => q.sql.includes('FROM user_lists ul')) &&
        batch.some((q) => q.sql.includes('FROM starter_packs sp')),
    );
    assert.ok(
      mergedEntityBatch,
      `expected a single 4-statement db.batch combining users, topics, lists, and starter_packs rows queries, got batch sizes: ${recorder.batchCalls.map((b) => b.length).join(', ')}`,
    );

    // Ensure zero standalone SELECT COUNT(*) queries ran against the 4 entity tables
    const entityCountQueries = recorder.queries.filter(
      (q) =>
        /^\s*SELECT\s+COUNT\s*\(/i.test(q.sql) &&
        /\bFROM\s+(?:users|topic_stats|user_lists|starter_packs)\b/i.test(
          q.sql,
        ),
    );
    assert.equal(
      entityCountQueries.length,
      0,
      `expected 0 standalone entity COUNT(*) queries, got ${entityCountQueries.length}`,
    );

    // Verify EXPLAIN QUERY PLAN for users prefix-first query
    const userRowsQuery = mergedEntityBatch.find(
      (q) =>
        q.sql.includes('FROM users u') && q.sql.includes('WITH matched_users'),
    );
    assert.ok(userRowsQuery, 'expected user rows query in merged batch');
    const userRowsPlan = await explainQueryPlan(
      rawDb,
      userRowsQuery.sql,
      userRowsQuery.params,
    );
    assert.ok(
      userRowsPlan.some((line) => line.includes('official_accounts')) &&
        userRowsPlan.some((line) =>
          line.includes('idx_users_nickname_lower_rank'),
        ),
      `expected user rows query to use official_accounts and idx_users_nickname_lower_rank, got:\n${userRowsPlan.join('\n')}`,
    );

    // Verify EXPLAIN QUERY PLAN for topics prefix-first query
    const topicRowsQuery = mergedEntityBatch.find((q) =>
      q.sql.includes('FROM topic_stats ts'),
    );
    assert.ok(topicRowsQuery, 'expected topic rows query in merged batch');
    const topicRowsPlan = await explainQueryPlan(
      rawDb,
      topicRowsQuery.sql,
      topicRowsQuery.params,
    );
    assert.ok(
      topicRowsPlan.some(
        (line) =>
          line.includes('SEARCH ts') &&
          line.includes('idx_topic_stats_tag_lower_posts'),
      ),
      `expected topic rows query to range-search idx_topic_stats_tag_lower_posts, got:\n${topicRowsPlan.join('\n')}`,
    );

    // Verify EXPLAIN QUERY PLAN for public lists rows query hits visibility index once
    const listRowsQuery = mergedEntityBatch.find(
      (q) =>
        q.sql.includes('FROM user_lists ul') &&
        q.sql.includes('WITH matched_lists'),
    );
    assert.ok(listRowsQuery, 'expected list rows query in merged batch');

    const listRowsPlan = await explainQueryPlan(
      rawDb,
      listRowsQuery.sql,
      listRowsQuery.params,
    );
    assert.ok(
      listRowsPlan.some((line) => line.includes('MATERIALIZE matched_lists')),
      `expected matched_lists CTE to be materialized once, got:\n${listRowsPlan.join('\n')}`,
    );
    assert.equal(
      listRowsPlan.filter((line) =>
        line.includes('idx_user_lists_visibility_updated_created_id'),
      ).length,
      1,
      `expected user_lists visibility index to be scanned only once (not re-inlined), got:\n${listRowsPlan.join('\n')}`,
    );
    assert.ok(
      listRowsPlan.some((line) => line.includes('MATERIALIZE member_counts')) &&
        listRowsPlan.some((line) =>
          line.includes('MATERIALIZE subscriber_counts'),
        ),
      `expected member_counts and subscriber_counts to aggregate over matched_lists, got:\n${listRowsPlan.join('\n')}`,
    );

    // Verify starter packs rows query merges member check and count without EXISTS + scalar COUNT(*)
    const packRowsQuery = mergedEntityBatch.find(
      (q) =>
        q.sql.includes('FROM starter_packs sp') &&
        q.sql.includes('active_member_counts'),
    );
    assert.ok(
      packRowsQuery,
      'expected starter pack rows query with merged CTE',
    );
    assert.ok(
      !recorder.queries.some((q) =>
        /\bEXISTS\s*\(\s*SELECT\s+1\s+FROM\s+starter_pack_members/i.test(q.sql),
      ),
      'starter pack search must never execute correlated EXISTS against starter_pack_members',
    );
    const packRowsPlan = await explainQueryPlan(
      rawDb,
      packRowsQuery.sql,
      packRowsQuery.params,
    );
    assert.ok(
      packRowsPlan.some((line) => line.includes('MATERIALIZE matched_packs')) &&
        packRowsPlan.some((line) =>
          line.includes('MATERIALIZE active_member_counts'),
        ),
      `expected matched_packs and active_member_counts CTEs to be materialized once, got:\n${packRowsPlan.join('\n')}`,
    );
  });

  it('GET /api/search?type=all skips infix fallback on prefix-saturated queries and returns bounded LIMIT+1 pagination metadata', async () => {
    const { env, recorder } = makeTracedEnv();
    const res = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=all&limit=2`,
      ),
      env,
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      sections: {
        users: {
          items: Array<{ id: string }>;
          total: number;
          hasMore: boolean;
        };
        topics: {
          items: Array<{ tag: string }>;
          total: number;
          hasMore: boolean;
        };
        lists: {
          items: Array<{ id: string }>;
          total: number;
          hasMore: boolean;
        };
        starter_packs: {
          items: Array<{ id: string }>;
          total: number;
          hasMore: boolean;
        };
      };
    };

    // Prefix-saturated: 4 prefix/official users >= limit+1 (3), 3 prefix topics >= limit+1 (3)
    assert.deepEqual(
      data.sections.users.items.map((u) => u.id),
      [officialId, exactUserId],
    );
    assert.equal(data.sections.users.hasMore, true);
    assert.equal(data.sections.users.total, 2);

    assert.deepEqual(
      data.sections.topics.items.map((t) => t.tag),
      [exactTopic, prefixTopicHigh],
    );
    assert.equal(data.sections.topics.hasMore, true);
    assert.equal(data.sections.topics.total, 2);

    // Exact fits (<= limit): hasMore=false and total equals exact item count
    assert.deepEqual(
      data.sections.lists.items.map((l) => l.id),
      [listTopSubId, listLowSubId],
    );
    assert.equal(data.sections.lists.hasMore, false);
    assert.equal(data.sections.lists.total, 2);

    assert.deepEqual(
      data.sections.starter_packs.items.map((p) => p.id),
      [packActiveId],
    );
    assert.equal(data.sections.starter_packs.hasMore, false);
    assert.equal(data.sections.starter_packs.total, 1);

    // Confirm no infix fallback queries ran for users or topics
    const infixFallbackQueries = recorder.queries.filter(
      (q) =>
        q.sql.includes('WITH infix_users') ||
        q.sql.includes('LOWER(ts.tag) < ? OR LOWER(ts.tag) >= ?'),
    );
    assert.equal(
      infixFallbackQueries.length,
      0,
      'prefix-saturated limit=2 search must skip infix fallback queries',
    );

    // Confirm 4-statement initial entity batch and zero entity COUNT(*) queries
    const mergedEntityBatch = recorder.batchCalls.find(
      (batch) =>
        batch.length === 4 &&
        batch.some((q) => q.sql.includes('FROM users u')) &&
        batch.some((q) => q.sql.includes('FROM topic_stats ts')) &&
        batch.some((q) => q.sql.includes('FROM user_lists ul')) &&
        batch.some((q) => q.sql.includes('FROM starter_packs sp')),
    );
    assert.ok(mergedEntityBatch, 'expected 4-statement entity batch');
    const entityCountQueries = recorder.queries.filter(
      (q) =>
        /^\s*SELECT\s+COUNT\s*\(/i.test(q.sql) &&
        /\bFROM\s+(?:users|topic_stats|user_lists|starter_packs)\b/i.test(
          q.sql,
        ),
    );
    assert.equal(
      entityCountQueries.length,
      0,
      `expected 0 entity COUNT(*) queries, got: ${entityCountQueries.map((q) => q.sql).join('\n---\n')}`,
    );
  });

  it('enforces LIMIT+1 pagination boundaries without COUNT(*) across single-entity users, topics, lists, and starter_packs', async () => {
    // Users: page 1 (limit=2, offset=0) -> prefix-saturated, 1 query only, hasMore=true, total=2
    {
      const { env, recorder } = makeTracedEnv();
      const res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=users&limit=2&offset=0`,
        ),
        env,
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        items: Array<{ id: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        data.items.map((u) => u.id),
        [officialId, exactUserId],
      );
      assert.equal(data.hasMore, true);
      assert.equal(data.total, 2);
      assert.equal(recorder.queries.length, 1);
    }

    // Users: last page (limit=2, offset=4) -> 1 item, hasMore=false, total=5 (exact = offset + items.length)
    {
      const { env, recorder } = makeTracedEnv();
      const res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=users&limit=2&offset=4`,
        ),
        env,
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        items: Array<{ id: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        data.items.map((u) => u.id),
        [infixUserId],
      );
      assert.equal(data.hasMore, false);
      assert.equal(data.total, 5);
      assert.equal(recorder.queries.length, 1);
    }

    // Topics: page 1 (limit=2, offset=0) -> prefix-saturated, 1 query, hasMore=true, total=2
    {
      const { env, recorder } = makeTracedEnv();
      const res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=topics&limit=2&offset=0`,
        ),
        env,
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        items: Array<{ tag: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        data.items.map((t) => t.tag),
        [exactTopic, prefixTopicHigh],
      );
      assert.equal(data.hasMore, true);
      assert.equal(data.total, 2);
      assert.equal(recorder.queries.length, 1);
    }

    // Topics: page 2 (limit=2, offset=2) -> 2 items, hasMore=false, total=4
    {
      const { env, recorder } = makeTracedEnv();
      const res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=topics&limit=2&offset=2`,
        ),
        env,
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        items: Array<{ tag: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        data.items.map((t) => t.tag),
        [prefixTopicLow, infixTopic],
      );
      assert.equal(data.hasMore, false);
      assert.equal(data.total, 4);
      assert.equal(recorder.queries.length, 1);
    }

    // Public lists: limit=1, offset=0 -> 1 query, hasMore=true, total=1; offset=1 -> hasMore=false, total=2
    {
      const { env, recorder } = makeTracedEnv();
      const page1Res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=lists&limit=1&offset=0`,
        ),
        env,
      );
      assert.equal(page1Res.status, 200);
      const page1 = (await page1Res.json()) as {
        items: Array<{ id: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        page1.items.map((l) => l.id),
        [listTopSubId],
      );
      assert.equal(page1.hasMore, true);
      assert.equal(page1.total, 1);
      assert.equal(recorder.queries.length, 1);

      const page2Res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=lists&limit=1&offset=1`,
        ),
        env,
      );
      assert.equal(page2Res.status, 200);
      const page2 = (await page2Res.json()) as {
        items: Array<{ id: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        page2.items.map((l) => l.id),
        [listLowSubId],
      );
      assert.equal(page2.hasMore, false);
      assert.equal(page2.total, 2);
      assert.equal(recorder.queries.length, 2);
    }

    // Starter packs: single rows query + preview query, no COUNT(*) and no correlated EXISTS
    {
      const { env, recorder } = makeTracedEnv();
      const res = await app.fetch(
        new Request(
          `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=starter_packs&limit=1&offset=0`,
        ),
        env,
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        items: Array<{ id: string }>;
        total: number;
        hasMore: boolean;
      };
      assert.deepEqual(
        data.items.map((p) => p.id),
        [packActiveId],
      );
      assert.equal(data.hasMore, false);
      assert.equal(data.total, 1);
      assert.equal(
        recorder.queries.filter((q) => /\bSELECT\s+COUNT\s*\(/i.test(q.sql))
          .length,
        0,
      );
      assert.equal(
        recorder.queries.filter((q) =>
          /\bEXISTS\s*\(\s*SELECT\s+1\s+FROM\s+starter_pack_members/i.test(
            q.sql,
          ),
        ).length,
        0,
      );
    }
  });

  it('supports single-entity pagination across prefix and infix boundary and single session query on type=posts', async () => {
    // Page 2 of users (offset=3, limit=2) should return [prefixUserLowId, infixUserId]
    const usersPage2 = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=users&limit=2&offset=3`,
      ),
      baseEnv,
    );
    assert.equal(usersPage2.status, 200);
    const usersData = (await usersPage2.json()) as {
      items: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(usersData.total, 5);
    assert.equal(usersData.hasMore, false);
    assert.deepEqual(
      usersData.items.map((u) => u.id),
      [prefixUserLowId, infixUserId],
    );

    // Logged-in type=posts also queries sessions only once
    const { env, recorder } = makeTracedEnv();
    const postsRes = await app.fetch(
      new Request(
        `http://localhost/api/search?q=${encodeURIComponent(keyword)}&type=posts&limit=5`,
        { headers: authedHeaders(viewerToken) },
      ),
      env,
    );
    assert.equal(postsRes.status, 200);
    const sessionQueries = recorder.queries.filter((q) =>
      /\bFROM\s+sessions\b/i.test(q.sql),
    );
    assert.equal(
      sessionQueries.length,
      1,
      `expected 1 sessions query for logged-in type=posts, got ${sessionQueries.length}`,
    );
  });

  it('rejects unauthenticated requests even if spoofed internal headers are sent', async () => {
    const res = await app.fetch(
      new Request(
        `http://localhost/api/posts?q=${encodeURIComponent(keyword)}&sort=following`,
        {
          headers: {
            'x-internal-user-id': viewerId,
            'x-viewer-id': viewerId,
          },
        },
      ),
      baseEnv,
    );
    assert.equal(res.status, 401);
  });
});
