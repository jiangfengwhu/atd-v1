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
  buildGroupedNotificationsStage1WindowQuery,
  buildNotificationsFilteredCountQuery,
  buildNotificationsFilteredCountStatement,
  GROUPED_NOTIFICATION_IDS_LIMIT,
  GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT,
  NOTIFICATION_POST_CONTENT_PREVIEW_SQL,
  type UnreadByType,
} from '../src/lib/notifications';
import { buildNotificationVisibilityFilter } from '../src/lib/safety';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

interface QueryTrace {
  batches: CapturedStatement[][];
  singles: CapturedStatement[];
  totalRowsRead: number;
  statementsExecuted: number;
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
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return async (...args: unknown[]) => {
            trace.singles.push({ sql, params });
            trace.statementsExecuted += 1;
            const res = await (
              target[prop] as (...a: unknown[]) => Promise<unknown>
            )(...args);
            const meta = (res as { meta?: { rows_read?: number } } | null)
              ?.meta;
            if (meta?.rows_read) {
              trace.totalRowsRead += Number(meta.rows_read);
            }
            return res;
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
          const capturedBatch: CapturedStatement[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            capturedBatch.push({
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            });
            return wrapped.__rawStmt ?? s;
          });
          trace.batches.push(capturedBatch);
          trace.statementsExecuted += rawStatements.length;
          const results = await target.batch<T>(rawStatements);
          for (const res of results) {
            if (res.meta?.rows_read) {
              trace.totalRowsRead += Number(res.meta.rows_read);
            }
          }
          return results;
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

async function getQueryPlan(
  db: D1Database,
  sql: string,
  params: unknown[] = [],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((r) => String(r.detail));
}

describe('Notifications materialized single-pass grouped query & filtered covering partial index', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `ngfo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const viewerId = `${prefix}_viewer`;
  const emptyUserId = `${prefix}_empty`;
  const benchUserId = `${prefix}_bench`;
  const actor1Id = `${prefix}_act_1`;
  const actor2Id = `${prefix}_act_2`;
  const actor3Id = `${prefix}_act_3`;
  const blockedActorId = `${prefix}_blocked`;
  const mutedActorId = `${prefix}_muted`;

  const viewerToken = `${prefix}_viewer_tok`;
  const emptyToken = `${prefix}_empty_tok`;
  const benchToken = `${prefix}_bench_tok`;

  const postAId = `${prefix}_post_a`;
  const postBId = `${prefix}_post_b`;

  const now = '2026-08-01T12:00:00.000Z';
  const futureIso = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    viewerId,
    emptyUserId,
    benchUserId,
    actor1Id,
    actor2Id,
    actor3Id,
    blockedActorId,
    mutedActorId,
  ];
  const allPostIds = [postAId, postBId];

  async function req(
    pathname: string,
    token: string,
    targetDb: D1Database = db,
  ): Promise<Response> {
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: 'GET',
        headers: {
          Cookie: `${USER_SESSION_COOKIE}=${token}`,
        },
      }),
      { DB: targetDb } as never,
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const [viewerHash, emptyHash, benchHash] = await Promise.all([
      sha256Hex(viewerToken),
      sha256Hex(emptyToken),
      sha256Hex(benchToken),
    ]);

    const seedStmts: D1PreparedStatement[] = [];
    for (const uid of allUserIds) {
      seedStmts.push(
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            uid,
            uid.toLowerCase(),
            `seed_${uid}`,
            now,
            now,
          ),
      );
    }

    seedStmts.push(
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), viewerId, viewerHash, futureIso, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), emptyUserId, emptyHash, futureIso, now),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), benchUserId, benchHash, futureIso, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, '测试动态 A', '', '[]', ?, ?)`,
        )
        .bind(postAId, viewerId, now, now),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
           VALUES (?, ?, '测试动态 B', '', '[]', ?, ?)`,
        )
        .bind(postBId, viewerId, now, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, blockedActorId, now),
      db
        .prepare(
          'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, NULL, ?)',
        )
        .bind(viewerId, mutedActorId, now),
    );

    await db.batch(seedStmts);
  });

  after(async () => {
    const userPh = allUserIds.map(() => '?').join(', ');
    const postPh = allPostIds.map(() => '?').join(', ');
    try {
      await db.batch([
        db
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${userPh}) OR actor_id IN (${userPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${postPh})`)
          .bind(...allPostIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${userPh}) OR blocked_id IN (${userPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_mutes WHERE muter_id IN (${userPh}) OR muted_id IN (${userPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${userPh})`)
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${userPh})`)
          .bind(...allUserIds),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('EXPLAIN QUERY PLAN confirms filtered count hits covering partial index idx_notifications_recipient_filtered_covering', async () => {
    // 1. Fast path (no muted words, no muted threads) -> pure COVERING INDEX
    const fast = buildNotificationsFilteredCountQuery(viewerId, {
      nowIso: now,
      hasMutedWordRules: false,
      hasMutedThreads: false,
    });
    const fastPlan = (await getQueryPlan(db, fast.sql, fast.params)).join('\n');
    assert.match(
      fastPlan,
      /USING COVERING INDEX idx_notifications_recipient_filtered_covering/,
      `Expected covering partial index on fast path:\n${fastPlan}`,
    );
    assert.doesNotMatch(
      fastPlan,
      /idx_notifications_recipient_unread/,
      `Filtered count must not fall back to idx_notifications_recipient_unread:\n${fastPlan}`,
    );

    // 2. With muted threads -> still uses idx_notifications_recipient_filtered_covering
    const mutedThreads = buildNotificationsFilteredCountQuery(viewerId, {
      nowIso: now,
      hasMutedWordRules: false,
      hasMutedThreads: true,
    });
    const mutedThreadsPlan = (
      await getQueryPlan(db, mutedThreads.sql, mutedThreads.params)
    ).join('\n');
    assert.match(
      mutedThreadsPlan,
      /USING (?:COVERING )?INDEX idx_notifications_recipient_filtered_covering/,
      `Expected filtered covering partial index with muted threads:\n${mutedThreadsPlan}`,
    );
    assert.doesNotMatch(
      mutedThreadsPlan,
      /idx_notifications_recipient_unread/,
      `Filtered count with muted threads must not fall back to idx_notifications_recipient_unread:\n${mutedThreadsPlan}`,
    );

    // 3. With muted words -> still uses idx_notifications_recipient_filtered_covering
    const mutedWords = buildNotificationsFilteredCountQuery(viewerId, {
      nowIso: now,
      hasMutedWordRules: true,
      hasMutedThreads: false,
    });
    const mutedWordsPlan = (
      await getQueryPlan(db, mutedWords.sql, mutedWords.params)
    ).join('\n');
    assert.match(
      mutedWordsPlan,
      /USING (?:COVERING )?INDEX idx_notifications_recipient_filtered_covering/,
      `Expected filtered covering partial index with muted words:\n${mutedWordsPlan}`,
    );
    assert.doesNotMatch(
      mutedWordsPlan,
      /idx_notifications_recipient_unread/,
      `Filtered count with muted words must not fall back to idx_notifications_recipient_unread:\n${mutedWordsPlan}`,
    );
  });

  it('EXPLAIN QUERY PLAN confirms Stage 1 main-inbox queries (type=all and type=like) hit new partial indexes with zero temp B-trees or automatic covering indexes', async () => {
    // 0. Confirm migration 0098 created main-inbox partial indexes and preserved 0090 indexes
    const indexRows = await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'notifications'`,
      )
      .all<{ name: string }>();
    const indexNames = new Set((indexRows.results ?? []).map((r) => r.name));
    for (const required of [
      'idx_notifications_recipient_main_created_id',
      'idx_notifications_recipient_type_main_created_id',
      'idx_notifications_recipient_created',
      'idx_notifications_recipient_type_created',
      'idx_notifications_recipient_unread',
      'idx_notifications_post_id',
      'idx_notifications_dedup',
      'idx_notifications_recipient_type_post_created',
      'idx_notifications_recipient_filtered_created',
      'idx_notifications_recipient_unread_type_actor',
      'idx_notifications_recipient_filtered_covering',
    ]) {
      assert.ok(
        indexNames.has(required),
        `Expected notifications index ${required} to exist`,
      );
    }

    // 1. Live request trace for type=all
    const allTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const allRes = await req(
      '/api/notifications?limit=20&offset=0',
      viewerToken,
      createTracingD1(db, allTrace),
    );
    assert.equal(allRes.status, 200);
    assert.ok(allTrace.batches.length >= 1);

    const firstBatch = allTrace.batches[0] ?? [];
    assert.equal(
      firstBatch.length,
      3,
      `Expected 3 statements in first grouped DB.batch (unreadStmt, filteredCountStmt, stage1WindowStmt), got ${firstBatch.length}`,
    );

    for (const stmt of firstBatch) {
      assert.doesNotMatch(
        stmt.sql,
        /WITH\s+filtered\s+AS\s+MATERIALIZED/i,
        `Legacy unbounded MATERIALIZED CTE must not be used:\n${stmt.sql}`,
      );
      assert.doesNotMatch(
        stmt.sql,
        /SELECT\s+COUNT\(DISTINCT\s+/i,
        `Unexpected standalone groupedCountStmt found in first batch:\n${stmt.sql}`,
      );
    }

    const filteredCountStmt = firstBatch[1];
    assert.ok(filteredCountStmt);
    const filteredPlan = (
      await getQueryPlan(db, filteredCountStmt.sql, filteredCountStmt.params)
    ).join('\n');
    assert.match(
      filteredPlan,
      /USING COVERING INDEX idx_notifications_recipient_filtered_covering/,
      `Expected filteredCountStmt in batch to use covering partial index:\n${filteredPlan}`,
    );

    const stage1AllStmt = firstBatch[2];
    assert.ok(stage1AllStmt);
    const stage1AllPlan = (
      await getQueryPlan(db, stage1AllStmt.sql, stage1AllStmt.params)
    ).join('\n');
    assert.match(
      stage1AllPlan,
      /USING INDEX idx_notifications_recipient_main_created_id/,
      `Expected Stage 1 type=all to hit idx_notifications_recipient_main_created_id:\n${stage1AllPlan}`,
    );
    assert.doesNotMatch(
      stage1AllPlan,
      /idx_notifications_recipient_unread/,
      `Stage 1 type=all must not use idx_notifications_recipient_unread:\n${stage1AllPlan}`,
    );
    assert.doesNotMatch(
      stage1AllPlan,
      /USE TEMP B-TREE/i,
      `Stage 1 type=all must not use temp B-tree:\n${stage1AllPlan}`,
    );
    assert.doesNotMatch(
      stage1AllPlan,
      /AUTOMATIC (?:PARTIAL )?COVERING INDEX/i,
      `Stage 1 type=all must not build automatic covering index:\n${stage1AllPlan}`,
    );

    // 2. Live request trace for type=like
    const likeTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const likeRes = await req(
      '/api/notifications?type=like&limit=20&offset=0',
      viewerToken,
      createTracingD1(db, likeTrace),
    );
    assert.equal(likeRes.status, 200);
    const stage1LikeStmt = likeTrace.batches[0]?.[2];
    assert.ok(stage1LikeStmt);
    const stage1LikePlan = (
      await getQueryPlan(db, stage1LikeStmt.sql, stage1LikeStmt.params)
    ).join('\n');
    assert.match(
      stage1LikePlan,
      /USING INDEX idx_notifications_recipient_type_main_created_id/,
      `Expected Stage 1 type=like to hit idx_notifications_recipient_type_main_created_id:\n${stage1LikePlan}`,
    );
    assert.doesNotMatch(
      stage1LikePlan,
      /idx_notifications_recipient_unread/,
      `Stage 1 type=like must not use idx_notifications_recipient_unread:\n${stage1LikePlan}`,
    );
    assert.doesNotMatch(
      stage1LikePlan,
      /USE TEMP B-TREE/i,
      `Stage 1 type=like must not use temp B-tree:\n${stage1LikePlan}`,
    );
    assert.doesNotMatch(
      stage1LikePlan,
      /AUTOMATIC (?:PARTIAL )?COVERING INDEX/i,
      `Stage 1 type=like must not build automatic covering index:\n${stage1LikePlan}`,
    );

    // 3. Cursor-expanded Stage 1 queries for both type=all and type=like
    const safety = buildNotificationVisibilityFilter(
      'n.actor_id',
      viewerId,
      now,
    );
    const cursorAll = buildGroupedNotificationsStage1WindowQuery({
      fromSql: 'FROM notifications n',
      whereSql: `n.recipient_id = ? AND n.filtered_reason IS NULL AND ${safety.clauses.join(' AND ')}`,
      filterBindings: [viewerId, ...safety.params],
      windowLimit: 200,
      cursor: { createdAt: '2026-08-01T12:00:00.000Z', id: `${prefix}_cur` },
    });
    const cursorAllPlan = (
      await getQueryPlan(db, cursorAll.sql, cursorAll.params)
    ).join('\n');
    assert.match(
      cursorAllPlan,
      /USING INDEX idx_notifications_recipient_main_created_id/,
      `Expected cursor Stage 1 type=all to hit idx_notifications_recipient_main_created_id:\n${cursorAllPlan}`,
    );
    assert.doesNotMatch(
      cursorAllPlan,
      /idx_notifications_recipient_unread|USE TEMP B-TREE|AUTOMATIC (?:PARTIAL )?COVERING INDEX/i,
      `Cursor Stage 1 type=all must avoid unread index, temp B-tree, and automatic covering index:\n${cursorAllPlan}`,
    );

    const cursorLike = buildGroupedNotificationsStage1WindowQuery({
      fromSql: 'FROM notifications n',
      whereSql: `n.recipient_id = ? AND n.type = ? AND n.filtered_reason IS NULL AND ${safety.clauses.join(' AND ')}`,
      filterBindings: [viewerId, 'like', ...safety.params],
      windowLimit: 200,
      cursor: { createdAt: '2026-08-01T12:00:00.000Z', id: `${prefix}_cur` },
    });
    const cursorLikePlan = (
      await getQueryPlan(db, cursorLike.sql, cursorLike.params)
    ).join('\n');
    assert.match(
      cursorLikePlan,
      /USING INDEX idx_notifications_recipient_type_main_created_id/,
      `Expected cursor Stage 1 type=like to hit idx_notifications_recipient_type_main_created_id:\n${cursorLikePlan}`,
    );
    assert.doesNotMatch(
      cursorLikePlan,
      /idx_notifications_recipient_unread|USE TEMP B-TREE|AUTOMATIC (?:PARTIAL )?COVERING INDEX/i,
      `Cursor Stage 1 type=like must avoid unread index, temp B-tree, and automatic covering index:\n${cursorLikePlan}`,
    );
  });

  it('preserves pagination, out-of-bounds empty page total, zero-notification user, and empty/non-empty filtered box semantics', async () => {
    // 1. User with 0 notifications
    const emptyRes = await req(
      '/api/notifications?limit=10&offset=0',
      emptyToken,
    );
    assert.equal(emptyRes.status, 200);
    const emptyData = (await emptyRes.json()) as {
      notifications: unknown[];
      total: number;
      unreadCount: number;
      filteredCount: number;
    };
    assert.equal(emptyData.total, 0);
    assert.equal(emptyData.notifications.length, 0);
    assert.equal(emptyData.unreadCount, 0);
    assert.equal(emptyData.filteredCount, 0);

    // 2. Seed 5 visible groups for viewerId (and 0 filtered notifications initially)
    await db
      .prepare('DELETE FROM notifications WHERE recipient_id = ?')
      .bind(viewerId)
      .run();

    await db.batch([
      // Group 1: 2 likes on postA (newest: 12:05)
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了动态 A', 0, '2026-08-01T12:05:00.000Z')`,
        )
        .bind(`${prefix}_g1_a`, viewerId, actor1Id, postAId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'like', ?, NULL, '赞了动态 A', 1, '2026-08-01T12:04:00.000Z')`,
        )
        .bind(`${prefix}_g1_b`, viewerId, actor2Id, postAId),
      // Group 2: comment on postA (12:03)
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, 'c1', '评论 A', 0, '2026-08-01T12:03:00.000Z')`,
        )
        .bind(`${prefix}_g2`, viewerId, actor1Id, postAId),
      // Group 3: repost on postB (12:02)
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'repost', ?, NULL, '转发了动态 B', 0, '2026-08-01T12:02:00.000Z')`,
        )
        .bind(`${prefix}_g3`, viewerId, actor2Id, postBId),
      // Group 4: 2 follows on 2026-08-01 (12:01)
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, '2026-08-01T12:01:00.000Z')`,
        )
        .bind(`${prefix}_g4_a`, viewerId, actor1Id),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '关注了你', 0, '2026-08-01T12:00:30.000Z')`,
        )
        .bind(`${prefix}_g4_b`, viewerId, actor3Id),
      // Group 5: mention on postB (11:59)
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'mention', ?, NULL, '提到了你', 1, '2026-08-01T11:59:00.000Z')`,
        )
        .bind(`${prefix}_g5`, viewerId, actor3Id, postBId),
      // Blocked actor notification -> must be excluded from total & groups
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
           VALUES (?, ?, ?, 'comment', ?, 'c_blk', '被拉黑评论', 0, '2026-08-01T12:06:00.000Z')`,
        )
        .bind(`${prefix}_hidden_blk`, viewerId, blockedActorId, postAId),
    ]);

    // First page (limit=2, offset=0)
    const p1Res = await req('/api/notifications?limit=2&offset=0', viewerToken);
    assert.equal(p1Res.status, 200);
    const p1 = (await p1Res.json()) as {
      notifications: Array<{ groupKey: string; actorCount?: number }>;
      total: number;
      unreadCount: number;
      unreadByType: UnreadByType;
      filteredCount: number;
    };
    assert.equal(p1.total, 5);
    assert.equal(p1.filteredCount, 0);
    assert.equal(p1.unreadCount, 5);
    assert.equal(p1.notifications.length, 2);
    assert.equal(p1.notifications[0]?.groupKey, `like:${postAId}`);
    assert.equal(p1.notifications[0]?.actorCount, 2);
    assert.equal(p1.notifications[1]?.groupKey, `single:${prefix}_g2`);

    // Middle page (limit=2, offset=2)
    const p2Res = await req('/api/notifications?limit=2&offset=2', viewerToken);
    assert.equal(p2Res.status, 200);
    const p2 = (await p2Res.json()) as {
      notifications: Array<{ groupKey: string }>;
      total: number;
      filteredCount: number;
    };
    assert.equal(p2.total, 5);
    assert.equal(p2.filteredCount, 0);
    assert.equal(p2.notifications.length, 2);
    assert.equal(p2.notifications[0]?.groupKey, `repost:${postBId}`);
    assert.equal(p2.notifications[1]?.groupKey, 'follow:2026-08-01');

    // Exact boundary out-of-bounds empty page (offset === total)
    const exactOobRes = await req(
      '/api/notifications?limit=2&offset=5',
      viewerToken,
    );
    assert.equal(exactOobRes.status, 200);
    const exactOob = (await exactOobRes.json()) as {
      notifications: unknown[];
      total: number;
      unreadCount: number;
      filteredCount: number;
    };
    assert.equal(exactOob.total, 5);
    assert.equal(exactOob.notifications.length, 0);
    assert.equal(exactOob.unreadCount, 5);
    assert.equal(exactOob.filteredCount, 0);

    // Far out-of-bounds empty page (offset > total)
    const farOobRes = await req(
      '/api/notifications?limit=10&offset=100',
      viewerToken,
    );
    assert.equal(farOobRes.status, 200);
    const farOob = (await farOobRes.json()) as {
      notifications: unknown[];
      total: number;
    };
    assert.equal(farOob.total, 5);
    assert.equal(farOob.notifications.length, 0);

    // 3. Add filtered notifications (2 visible + 1 blocked + 1 muted)
    await db.batch([
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'like', ?, NULL, '过滤点赞 1', 0, '2026-08-01T12:10:00.000Z', 'not_following')`,
        )
        .bind(`${prefix}_flt_1`, viewerId, actor1Id, postAId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'comment', ?, 'fc1', '过滤评论 2', 0, '2026-08-01T12:11:00.000Z', 'new_account')`,
        )
        .bind(`${prefix}_flt_2`, viewerId, actor2Id, postAId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'like', ?, NULL, '被拉黑过滤', 0, '2026-08-01T12:12:00.000Z', 'no_avatar')`,
        )
        .bind(`${prefix}_flt_blk`, viewerId, blockedActorId, postAId),
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'like', ?, NULL, '被静音过滤', 0, '2026-08-01T12:13:00.000Z', 'not_follower')`,
        )
        .bind(`${prefix}_flt_mute`, viewerId, mutedActorId, postAId),
    ]);

    const withFilteredRes = await req(
      '/api/notifications?limit=10&offset=0',
      viewerToken,
    );
    assert.equal(withFilteredRes.status, 200);
    const withFiltered = (await withFilteredRes.json()) as {
      total: number;
      filteredCount: number;
    };
    assert.equal(withFiltered.total, 5);
    assert.equal(withFiltered.filteredCount, 2);

    const ucRes = await req('/api/notifications/unread-count', viewerToken);
    assert.equal(ucRes.status, 200);
    const uc = (await ucRes.json()) as {
      notificationsUnread: number;
      filteredCount: number;
    };
    assert.equal(uc.notificationsUnread, 5);
    assert.equal(uc.filteredCount, 2);
  });

  it('bounds filteredCount rows_read to O(1) for empty filtered box and O(k) for 20 filtered items across 2,000 historical notifications', async () => {
    const totalHistory = 2000;
    const types = ['like', 'comment', 'follow', 'mention', 'repost', 'quote'];
    const actors = [actor1Id, actor2Id, actor3Id];

    // Insert 2,000 normal historical notifications (0 filtered)
    for (let offset = 0; offset < totalHistory; offset += 250) {
      const batch: D1PreparedStatement[] = [];
      const end = Math.min(offset + 250, totalHistory);
      for (let i = offset; i < end; i++) {
        const ts = new Date(Date.UTC(2026, 7, 1, 0, 0, i)).toISOString();
        const type = types[i % types.length];
        const postId =
          type === 'follow' ? null : i % 2 === 0 ? postAId : postBId;
        batch.push(
          db
            .prepare(
              `INSERT INTO notifications
               (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, ?, ?, NULL, ?, 1, ?)`,
            )
            .bind(
              `${prefix}_h_${i}`,
              benchUserId,
              actors[i % actors.length],
              type,
              postId,
              `history ${i}`,
              ts,
            ),
        );
      }
      await db.batch(batch);
    }

    // 1. Empty filtered box on 2,000 historical notifications -> rows_read must be 0 (or <= 2)
    const emptyFilteredRes = await buildNotificationsFilteredCountStatement(
      db,
      benchUserId,
      {
        nowIso: now,
        hasMutedWordRules: false,
        hasMutedThreads: false,
      },
    ).all<{ cnt: number }>();
    assert.equal(Number(emptyFilteredRes.results?.[0]?.cnt ?? -1), 0);
    const emptyRowsRead = Number(emptyFilteredRes.meta?.rows_read ?? 0);
    assert.ok(
      emptyRowsRead <= 2,
      `Expected <= 2 rows_read for empty filtered box over 2,000 notifications, got ${emptyRowsRead}`,
    );

    // 2. Verify grouped GET /api/notifications works accurately on 2,000 notifications (including OOB page)
    const groupedRes = await req(
      '/api/notifications?limit=20&offset=0',
      benchToken,
    );
    assert.equal(groupedRes.status, 200);
    const groupedData = (await groupedRes.json()) as {
      notifications: unknown[];
      total: number;
      filteredCount: number;
    };
    assert.equal(groupedData.notifications.length, 20);
    assert.ok(groupedData.total > 20);
    assert.equal(groupedData.filteredCount, 0);

    const oobRes = await req(
      `/api/notifications?limit=20&offset=${totalHistory + 10}`,
      benchToken,
    );
    assert.equal(oobRes.status, 200);
    const oobData = (await oobRes.json()) as {
      notifications: unknown[];
      total: number;
    };
    assert.equal(oobData.notifications.length, 0);
    assert.ok(oobData.total >= groupedData.total);

    // 3. Insert 20 filtered notifications and verify rows_read is bounded near 20 (not 2,020)
    const filteredBatch: D1PreparedStatement[] = [];
    for (let i = 0; i < 20; i++) {
      const ts = new Date(Date.UTC(2026, 7, 2, 0, 0, i)).toISOString();
      filteredBatch.push(
        db
          .prepare(
            `INSERT INTO notifications
             (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
             VALUES (?, ?, ?, 'like', ?, NULL, ?, 0, ?, 'not_following')`,
          )
          .bind(
            `${prefix}_hf_${i}`,
            benchUserId,
            actors[i % actors.length],
            postAId,
            `filtered ${i}`,
            ts,
          ),
      );
    }
    await db.batch(filteredBatch);

    const nonEmptyFilteredRes = await buildNotificationsFilteredCountStatement(
      db,
      benchUserId,
      {
        nowIso: now,
        hasMutedWordRules: false,
        hasMutedThreads: false,
      },
    ).all<{ cnt: number }>();
    assert.equal(Number(nonEmptyFilteredRes.results?.[0]?.cnt ?? -1), 20);
    const nonEmptyRowsRead = Number(nonEmptyFilteredRes.meta?.rows_read ?? 0);
    assert.ok(
      nonEmptyRowsRead > 0 && nonEmptyRowsRead <= 60,
      `Expected rows_read bounded near 20 filtered rows (not 2,020), got ${nonEmptyRowsRead}`,
    );
  });

  it('benchmarks legacy MATERIALIZED grouped SQL vs two-stage bounded-window GET /api/notifications on 2,150+ notifications with hot post & safety filters', async () => {
    const bench2UserId = `${prefix}_bench2`;
    const bench2Token = `${prefix}_bench2_tok`;
    const bench2Hash = await sha256Hex(bench2Token);
    const hotPostId = `${prefix}_hot_post`;
    const mutedWordPostId = `${prefix}_mw_post`;
    const mutedKeyword = `secret_${prefix.slice(-5)}`;
    const extraActors = Array.from(
      { length: 15 },
      (_, i) => `${prefix}_ba_${i}`,
    );
    const cleanupUsers = [bench2UserId, ...extraActors];
    const cleanupPosts = [hotPostId, mutedWordPostId];

    try {
      await db.batch([
        ...cleanupUsers.map((uid) =>
          db
            .prepare(
              `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              uid,
              `${uid}@example.com`,
              uid,
              uid.toLowerCase(),
              `seed_${uid}`,
              now,
              now,
            ),
        ),
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), bench2UserId, bench2Hash, futureIso, now),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, '热门基准测试帖子', '', '[]', ?, ?)`,
          )
          .bind(hotPostId, bench2UserId, now, now),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', ?, ?)`,
          )
          .bind(
            mutedWordPostId,
            bench2UserId,
            `包含静音词 ${mutedKeyword}`,
            now,
            now,
          ),
        db
          .prepare(
            'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
          )
          .bind(bench2UserId, blockedActorId, now),
        db
          .prepare(
            'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, NULL, ?)',
          )
          .bind(bench2UserId, mutedActorId, now),
        db
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
             VALUES (?, ?, ?, 'content', 'all', 1, NULL, ?)`,
          )
          .bind(`${prefix}_b2_mw`, bench2UserId, mutedKeyword, now),
      ]);

      // 1. Insert 2,000 older historical notifications (comments/mentions/follows/reposts)
      const oldTypes = [
        'comment',
        'mention',
        'repost',
        'quote',
        'follow',
      ] as const;
      for (let off = 0; off < 2000; off += 250) {
        const batch: D1PreparedStatement[] = [];
        const end = Math.min(off + 250, 2000);
        for (let i = off; i < end; i++) {
          const ts = new Date(Date.UTC(2026, 5, 1, 0, 0, i)).toISOString();
          const t = oldTypes[i % oldTypes.length];
          const pid = t === 'follow' ? null : i % 2 === 0 ? postAId : postBId;
          batch.push(
            db
              .prepare(
                `INSERT INTO notifications
                 (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
                 VALUES (?, ?, ?, ?, ?, NULL, ?, 1, ?)`,
              )
              .bind(
                `${prefix}_b2_old_${i}`,
                bench2UserId,
                extraActors[i % extraActors.length],
                t,
                pid,
                `old ${i}`,
                ts,
              ),
          );
        }
        await db.batch(batch);
      }

      // 2. Insert 110 recent likes on hotPostId (spanning across multiple actors, plus 2 blocked/muted likes)
      //    and 35 recent standalone comments + 1 muted-word notification
      const recentStmts: D1PreparedStatement[] = [];
      for (let i = 0; i < 110; i++) {
        const ts = new Date(Date.UTC(2026, 7, 1, 10, 0, i)).toISOString();
        recentStmts.push(
          db
            .prepare(
              `INSERT INTO notifications
               (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, 'like', ?, NULL, '赞了热门帖子', ?, ?)`,
            )
            .bind(
              `${prefix}_b2_hot_${String(i).padStart(3, '0')}`,
              bench2UserId,
              extraActors[i % extraActors.length],
              hotPostId,
              i === 0 ? 0 : 1, // oldest like is unread -> whole group must be unread!
              ts,
            ),
        );
      }
      // Blocked & muted likes on hotPostId (newest timestamps, must be excluded)
      recentStmts.push(
        db
          .prepare(
            `INSERT INTO notifications
             (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '被拉黑点赞', 0, '2026-08-01T11:59:59.000Z')`,
          )
          .bind(
            `${prefix}_b2_hot_blk`,
            bench2UserId,
            blockedActorId,
            hotPostId,
          ),
        db
          .prepare(
            `INSERT INTO notifications
             (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '被静音点赞', 0, '2026-08-01T11:59:58.000Z')`,
          )
          .bind(`${prefix}_b2_hot_mute`, bench2UserId, mutedActorId, hotPostId),
        db
          .prepare(
            `INSERT INTO notifications
             (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'comment', ?, 'cmw', ?, 0, '2026-08-01T11:59:57.000Z')`,
          )
          .bind(
            `${prefix}_b2_mw_notif`,
            bench2UserId,
            extraActors[0],
            mutedWordPostId,
            `触发静音词 ${mutedKeyword}`,
          ),
      );
      for (let i = 0; i < 35; i++) {
        const ts = new Date(Date.UTC(2026, 7, 1, 9, 0, i)).toISOString();
        recentStmts.push(
          db
            .prepare(
              `INSERT INTO notifications
               (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, 'comment', ?, ?, '最近评论', 1, ?)`,
            )
            .bind(
              `${prefix}_b2_c_${String(i).padStart(2, '0')}`,
              bench2UserId,
              extraActors[i % extraActors.length],
              postAId,
              `c_${i}`,
              ts,
            ),
        );
      }
      await db.batch(recentStmts);

      // 3. Measure BEFORE (legacy 8-CTE MATERIALIZED query)
      const safety = buildNotificationVisibilityFilter(
        'n.actor_id',
        bench2UserId,
        now,
      );
      const legacySql = `WITH filtered AS MATERIALIZED (
         SELECT
           n.id, n.recipient_id, n.actor_id, n.type, n.post_id, n.comment_id,
           n.content_preview, n.is_read, n.created_at,
           CASE
             WHEN n.type = 'like' AND n.post_id IS NOT NULL AND n.comment_id IS NOT NULL
               THEN 'comment_like:' || n.post_id || ':' || n.comment_id
             WHEN n.type IN ('like', 'repost', 'quote') AND n.post_id IS NOT NULL
               THEN n.type || ':' || n.post_id
             WHEN n.type = 'follow' AND n.content_preview != '通过了你的关注申请'
               THEN 'follow:' || SUBSTR(n.created_at, 1, 10)
             ELSE 'single:' || n.id
           END AS group_key
         FROM notifications n
         WHERE n.recipient_id = ? AND n.filtered_reason IS NULL AND ${safety.clauses.join(' AND ')}
       ),
       grouped_summary AS MATERIALIZED (
         SELECT
           group_key,
           MAX(created_at) AS latest_created_at,
           MIN(is_read) AS group_is_read,
           COUNT(DISTINCT actor_id) AS actor_count,
           COUNT(*) AS notification_count
         FROM filtered
         GROUP BY group_key
       ),
       total_groups AS (SELECT COUNT(*) AS total_groups FROM grouped_summary),
       paged_groups AS (
         SELECT group_key, latest_created_at, group_is_read, actor_count, notification_count
         FROM grouped_summary
         ORDER BY latest_created_at DESC, group_key DESC
         LIMIT ? OFFSET ?
       ),
       ranked_notifs AS (
         SELECT f.*, pg.latest_created_at, pg.group_is_read, pg.actor_count, pg.notification_count,
           ROW_NUMBER() OVER (PARTITION BY f.group_key ORDER BY f.created_at DESC, f.id DESC) AS notif_rn,
           ROW_NUMBER() OVER (PARTITION BY f.group_key, f.actor_id ORDER BY f.created_at DESC, f.id DESC) AS actor_dedup_rn
         FROM filtered f JOIN paged_groups pg ON pg.group_key = f.group_key
       ),
       dedup_actors AS (
         SELECT group_key, actor_id,
           ROW_NUMBER() OVER (PARTITION BY group_key ORDER BY created_at DESC, id DESC) AS actor_rn
         FROM ranked_notifs WHERE actor_dedup_rn = 1
       ),
       top_actors AS (
         SELECT da.group_key,
           json_group_array(json_object('id', da.actor_id, 'nickname', u.nickname, 'avatarSeed', u.avatar_seed, 'avatarUrl', COALESCE(up.avatar_url, ''), 'bio', COALESCE(up.bio, ''), 'rn', da.actor_rn)) AS actors_json
         FROM dedup_actors da JOIN users u ON u.id = da.actor_id LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE da.actor_rn <= ${GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT}
         GROUP BY da.group_key
       ),
       top_notif_ids AS (
         SELECT group_key, json_group_array(json_object('id', id, 'rn', notif_rn)) AS notification_ids_json
         FROM ranked_notifs WHERE notif_rn <= ${GROUPED_NOTIFICATION_IDS_LIMIT}
         GROUP BY group_key
       ),
       paged_rows AS (
         SELECT rn.id, rn.group_key, rn.actor_count, rn.notification_count, rn.group_is_read AS is_read,
           rn.latest_created_at AS created_at, ta.actors_json, tni.notification_ids_json,
           p.id AS joined_post_id, ${NOTIFICATION_POST_CONTENT_PREVIEW_SQL}
         FROM ranked_notifs rn
         JOIN top_actors ta ON ta.group_key = rn.group_key
         JOIN top_notif_ids tni ON tni.group_key = rn.group_key
         JOIN users u ON u.id = rn.actor_id
         LEFT JOIN posts p ON p.id = rn.post_id
         WHERE rn.notif_rn = 1
       )
       SELECT tg.total_groups, pr.*
       FROM total_groups tg LEFT JOIN paged_rows pr ON 1 = 1
       ORDER BY pr.created_at DESC, pr.id DESC`;
      const legacyParams = [bench2UserId, ...safety.params, 30, 0];

      const legacyPlan = await getQueryPlan(db, legacySql, legacyParams);
      const legacyTempBTrees = legacyPlan.filter((l) =>
        /USE TEMP B-TREE/i.test(l),
      ).length;
      assert.ok(
        legacyTempBTrees > 0,
        `Expected legacy MATERIALIZED query to trigger temp B-trees:\n${legacyPlan.join('\n')}`,
      );

      const legacyStart = performance.now();
      const legacyRes = await db
        .prepare(legacySql)
        .bind(...legacyParams)
        .all();
      const legacyMs = performance.now() - legacyStart;
      const legacyRowsRead = Number(legacyRes.meta?.rows_read ?? 0);

      // 4. Measure AFTER (new two-stage GET /api/notifications?limit=30&offset=0)
      const afterTrace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const afterStart = performance.now();
      const afterRes = await req(
        '/api/notifications?limit=30&offset=0',
        bench2Token,
        createTracingD1(db, afterTrace),
      );
      const afterMs = performance.now() - afterStart;
      assert.equal(afterRes.status, 200);

      const afterData = (await afterRes.json()) as {
        notifications: Array<{
          id: string;
          groupKey: string;
          isRead: boolean;
          actorCount: number;
          notificationCount: number;
          actors: Array<{ id: string }>;
          notificationIds: string[];
        }>;
        total: number;
      };

      // Verify functional correctness on the dense hot post + safety filters
      assert.equal(afterData.notifications.length, 30);
      assert.ok(afterData.total >= 31);
      const hotGroup = afterData.notifications[0];
      assert.ok(hotGroup);
      assert.equal(hotGroup.groupKey, `like:${hotPostId}`);
      assert.equal(hotGroup.notificationCount, 110);
      assert.equal(hotGroup.actorCount, 15);
      assert.equal(
        hotGroup.isRead,
        false,
        'Hot group must be unread because its oldest like is unread',
      );
      assert.equal(
        hotGroup.actors.length,
        GROUPED_NOTIFICATION_INLINE_ACTORS_LIMIT,
      );
      assert.equal(
        hotGroup.notificationIds.length,
        GROUPED_NOTIFICATION_IDS_LIMIT,
      );
      for (const a of hotGroup.actors) {
        assert.notEqual(a.id, blockedActorId);
        assert.notEqual(a.id, mutedActorId);
      }
      assert.ok(
        !afterData.notifications.some((n) => n.id === `${prefix}_b2_mw_notif`),
        'Muted-word notification must be excluded',
      );

      // Verify Stage 1 plan uses partial index with 0 temp B-trees
      const stage1Stmt = afterTrace.batches[0]?.[2];
      assert.ok(stage1Stmt);
      const stage1Plan = await getQueryPlan(
        db,
        stage1Stmt.sql,
        stage1Stmt.params,
      );
      assert.equal(
        stage1Plan.filter((l) => /USE TEMP B-TREE/i.test(l)).length,
        0,
        `Stage 1 must have 0 temp B-trees:\n${stage1Plan.join('\n')}`,
      );

      // Verify significant reduction in D1 rows_read (O(W) vs O(N))
      assert.ok(
        afterTrace.totalRowsRead < legacyRowsRead * 0.5,
        `Expected two-stage rows_read (${afterTrace.totalRowsRead}) to be < 50% of legacy rows_read (${legacyRowsRead}) [legacy=${legacyMs.toFixed(1)}ms, after=${afterMs.toFixed(1)}ms, stmts=${afterTrace.statementsExecuted}]`,
      );

      // 5. Verify deep-offset pagination across the dense group + recent comments
      const page2Res = await req(
        '/api/notifications?limit=10&offset=15',
        bench2Token,
      );
      assert.equal(page2Res.status, 200);
      const page2 = (await page2Res.json()) as {
        notifications: Array<{ groupKey: string }>;
        total: number;
      };
      assert.equal(page2.notifications.length, 10);
      assert.ok(page2.total >= 26);
      assert.equal(
        page2.notifications[0]?.groupKey,
        afterData.notifications[15]?.groupKey,
        'Deep-offset page 2 must align seamlessly with page 1 ordering',
      );
    } finally {
      const uPh = cleanupUsers.map(() => '?').join(', ');
      const pPh = cleanupPosts.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${uPh}) OR actor_id IN (${uPh})`,
          )
          .bind(...cleanupUsers, ...cleanupUsers),
        db
          .prepare(`DELETE FROM user_muted_words WHERE user_id IN (${uPh})`)
          .bind(...cleanupUsers),
        db
          .prepare(`DELETE FROM user_blocks WHERE blocker_id IN (${uPh})`)
          .bind(...cleanupUsers),
        db
          .prepare(`DELETE FROM user_mutes WHERE muter_id IN (${uPh})`)
          .bind(...cleanupUsers),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${uPh})`)
          .bind(...cleanupUsers),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${pPh})`)
          .bind(...cleanupPosts),
        db
          .prepare(`DELETE FROM users WHERE id IN (${uPh})`)
          .bind(...cleanupUsers),
      ]);
    }
  });

  it('expands Stage 1 window cleanly across a 150-like dense single group and preserves exact counts, read state, and ordering', async () => {
    const denseUserId = `${prefix}_dense`;
    const denseToken = `${prefix}_dense_tok`;
    const denseHash = await sha256Hex(denseToken);
    const densePostId = `${prefix}_dense_post`;

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            denseUserId,
            `${denseUserId}@example.com`,
            denseUserId,
            denseUserId.toLowerCase(),
            `seed_${denseUserId}`,
            now,
            now,
          ),
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), denseUserId, denseHash, futureIso, now),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, '密集点赞测试动态', '', '[]', ?, ?)`,
          )
          .bind(densePostId, denseUserId, now, now),
      ]);

      // Seed 150 likes on densePostId (> MIN_WINDOW_SIZE=120) + 12 older standalone comments
      const stmts: D1PreparedStatement[] = [];
      const denseActors = [actor1Id, actor2Id, actor3Id];
      for (let i = 0; i < 150; i++) {
        const ts = new Date(Date.UTC(2026, 7, 1, 12, 0, i)).toISOString();
        stmts.push(
          db
            .prepare(
              `INSERT INTO notifications
               (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, 'like', ?, NULL, '密集点赞', ?, ?)`,
            )
            .bind(
              `${prefix}_dl_${String(i).padStart(3, '0')}`,
              denseUserId,
              denseActors[i % denseActors.length],
              densePostId,
              i === 0 ? 0 : 1,
              ts,
            ),
        );
      }
      for (let i = 0; i < 12; i++) {
        const ts = new Date(Date.UTC(2026, 7, 1, 11, 0, i)).toISOString();
        stmts.push(
          db
            .prepare(
              `INSERT INTO notifications
               (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
               VALUES (?, ?, ?, 'comment', ?, ?, '后续评论', 1, ?)`,
            )
            .bind(
              `${prefix}_dc_${String(i).padStart(2, '0')}`,
              denseUserId,
              denseActors[i % denseActors.length],
              densePostId,
              `dc_${i}`,
              ts,
            ),
        );
      }
      await db.batch(stmts);

      const trace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const res = await req(
        '/api/notifications?limit=10&offset=0',
        denseToken,
        createTracingD1(db, trace),
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        notifications: Array<{
          groupKey: string;
          isRead: boolean;
          actorCount: number;
          notificationCount: number;
          actors: Array<{ id: string }>;
          notificationIds: string[];
        }>;
        total: number;
      };

      // First window of 120 rows only sees 1 group; Stage 1 must expand to find all 13 groups
      assert.ok(
        trace.singles.length >= 1,
        'Expected Stage 1 cursor window expansion when dense group fills first window',
      );
      assert.equal(data.total, 13);
      assert.equal(data.notifications.length, 10);
      assert.equal(data.notifications[0]?.groupKey, `like:${densePostId}`);
      assert.equal(data.notifications[0]?.notificationCount, 150);
      assert.equal(data.notifications[0]?.actorCount, 3);
      assert.equal(data.notifications[0]?.isRead, false);
      assert.equal(
        data.notifications[0]?.notificationIds.length,
        GROUPED_NOTIFICATION_IDS_LIMIT,
      );
      // Remaining 9 items on page 1 must be the 9 newest comments in descending order
      assert.equal(data.notifications[1]?.groupKey, `single:${prefix}_dc_11`);
      assert.equal(data.notifications[9]?.groupKey, `single:${prefix}_dc_03`);
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM notifications WHERE recipient_id = ?')
          .bind(denseUserId),
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(denseUserId),
        db.prepare('DELETE FROM posts WHERE id = ?').bind(densePostId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(denseUserId),
      ]);
    }
  });

  it('EXPLAIN QUERY PLAN confirms unreadOnly=true hits unread main-inbox partial indexes across grouped, cursor, muted-filter JOIN, and ungrouped paths', async () => {
    // 0. Verify sqlite_master contains both unread main-inbox partial indexes
    const indexRows = await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'notifications'`,
      )
      .all<{ name: string }>();
    const indexNames = new Set((indexRows.results ?? []).map((r) => r.name));
    for (const required of [
      'idx_notifications_recipient_unread_main_created_id',
      'idx_notifications_recipient_type_unread_main_created_id',
    ]) {
      assert.ok(
        indexNames.has(required),
        `Expected unread main-inbox partial index ${required} to exist`,
      );
    }

    const assertNoBadPlan = (plan: string, label: string) => {
      assert.doesNotMatch(
        plan,
        /\bidx_notifications_recipient_main_created_id\b/,
        `${label} must not fall back to full main-inbox index:\n${plan}`,
      );
      assert.doesNotMatch(
        plan,
        /\bidx_notifications_recipient_type_main_created_id\b/,
        `${label} must not fall back to full type main-inbox index:\n${plan}`,
      );
      assert.doesNotMatch(
        plan,
        /\bidx_notifications_recipient_unread\b/,
        `${label} must not fall back to legacy idx_notifications_recipient_unread:\n${plan}`,
      );
      assert.doesNotMatch(
        plan,
        /USE TEMP B-TREE/i,
        `${label} must not use temp B-tree:\n${plan}`,
      );
      assert.doesNotMatch(
        plan,
        /AUTOMATIC (?:PARTIAL )?COVERING INDEX/i,
        `${label} must not build automatic covering index:\n${plan}`,
      );
    };

    // 1. Grouped type=all & unreadOnly=1
    const groupedAllTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const groupedAllRes = await req(
      '/api/notifications?unreadOnly=1&limit=20&offset=0',
      viewerToken,
      createTracingD1(db, groupedAllTrace),
    );
    assert.equal(groupedAllRes.status, 200);
    const stage1UnreadAllStmt = groupedAllTrace.batches[0]?.[2];
    assert.ok(stage1UnreadAllStmt);
    const stage1UnreadAllPlan = (
      await getQueryPlan(
        db,
        stage1UnreadAllStmt.sql,
        stage1UnreadAllStmt.params,
      )
    ).join('\n');
    assert.match(
      stage1UnreadAllPlan,
      /USING INDEX idx_notifications_recipient_unread_main_created_id/,
      `Expected grouped unreadOnly type=all to hit idx_notifications_recipient_unread_main_created_id:\n${stage1UnreadAllPlan}`,
    );
    assertNoBadPlan(stage1UnreadAllPlan, 'Grouped unreadOnly type=all');

    // 2. Grouped type=like & unreadOnly=1
    const groupedLikeTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const groupedLikeRes = await req(
      '/api/notifications?type=like&unreadOnly=1&limit=20&offset=0',
      viewerToken,
      createTracingD1(db, groupedLikeTrace),
    );
    assert.equal(groupedLikeRes.status, 200);
    const stage1UnreadLikeStmt = groupedLikeTrace.batches[0]?.[2];
    assert.ok(stage1UnreadLikeStmt);
    const stage1UnreadLikePlan = (
      await getQueryPlan(
        db,
        stage1UnreadLikeStmt.sql,
        stage1UnreadLikeStmt.params,
      )
    ).join('\n');
    assert.match(
      stage1UnreadLikePlan,
      /USING INDEX idx_notifications_recipient_type_unread_main_created_id/,
      `Expected grouped unreadOnly type=like to hit idx_notifications_recipient_type_unread_main_created_id:\n${stage1UnreadLikePlan}`,
    );
    assertNoBadPlan(stage1UnreadLikePlan, 'Grouped unreadOnly type=like');

    // 3. Cursor-expanded Stage 1 queries for both type=all and type=like with is_read = 0
    const safety = buildNotificationVisibilityFilter(
      'n.actor_id',
      viewerId,
      now,
    );
    const cursorUnreadAll = buildGroupedNotificationsStage1WindowQuery({
      fromSql: 'FROM notifications n',
      whereSql: `n.recipient_id = ? AND n.filtered_reason IS NULL AND n.is_read = 0 AND ${safety.clauses.join(' AND ')}`,
      filterBindings: [viewerId, ...safety.params],
      windowLimit: 200,
      cursor: { createdAt: '2026-08-01T12:00:00.000Z', id: `${prefix}_cur` },
    });
    const cursorUnreadAllPlan = (
      await getQueryPlan(db, cursorUnreadAll.sql, cursorUnreadAll.params)
    ).join('\n');
    assert.match(
      cursorUnreadAllPlan,
      /USING INDEX idx_notifications_recipient_unread_main_created_id/,
      `Expected cursor Stage 1 unreadOnly type=all to hit idx_notifications_recipient_unread_main_created_id:\n${cursorUnreadAllPlan}`,
    );
    assertNoBadPlan(cursorUnreadAllPlan, 'Cursor Stage 1 unreadOnly type=all');

    const cursorUnreadLike = buildGroupedNotificationsStage1WindowQuery({
      fromSql: 'FROM notifications n',
      whereSql: `n.recipient_id = ? AND n.type = ? AND n.filtered_reason IS NULL AND n.is_read = 0 AND ${safety.clauses.join(' AND ')}`,
      filterBindings: [viewerId, 'like', ...safety.params],
      windowLimit: 200,
      cursor: { createdAt: '2026-08-01T12:00:00.000Z', id: `${prefix}_cur` },
    });
    const cursorUnreadLikePlan = (
      await getQueryPlan(db, cursorUnreadLike.sql, cursorUnreadLike.params)
    ).join('\n');
    assert.match(
      cursorUnreadLikePlan,
      /USING INDEX idx_notifications_recipient_type_unread_main_created_id/,
      `Expected cursor Stage 1 unreadOnly type=like to hit idx_notifications_recipient_type_unread_main_created_id:\n${cursorUnreadLikePlan}`,
    );
    assertNoBadPlan(
      cursorUnreadLikePlan,
      'Cursor Stage 1 unreadOnly type=like',
    );

    // 4. Ungrouped path (grouped=false & unreadOnly=1) for type=all and type=like
    const ungroupedAllTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const ungroupedAllRes = await req(
      '/api/notifications?grouped=false&unreadOnly=1&limit=20&offset=0',
      viewerToken,
      createTracingD1(db, ungroupedAllTrace),
    );
    assert.equal(ungroupedAllRes.status, 200);
    const ungroupedAllCountStmt = ungroupedAllTrace.batches[0]?.[0];
    const ungroupedAllRowsStmt = ungroupedAllTrace.batches[0]?.[2];
    assert.ok(ungroupedAllCountStmt);
    assert.ok(ungroupedAllRowsStmt);

    const ungroupedAllCountPlan = (
      await getQueryPlan(
        db,
        ungroupedAllCountStmt.sql,
        ungroupedAllCountStmt.params,
      )
    ).join('\n');
    assert.match(
      ungroupedAllCountPlan,
      /USING (?:COVERING )?INDEX idx_notifications_recipient_unread_(?:main_created_id|type_actor)/,
      `Expected ungrouped unreadOnly type=all COUNT(*) to use unread partial index:\n${ungroupedAllCountPlan}`,
    );
    assertNoBadPlan(
      ungroupedAllCountPlan,
      'Ungrouped unreadOnly type=all COUNT(*)',
    );

    const ungroupedAllRowsPlan = (
      await getQueryPlan(
        db,
        ungroupedAllRowsStmt.sql,
        ungroupedAllRowsStmt.params,
      )
    ).join('\n');
    assert.match(
      ungroupedAllRowsPlan,
      /USING INDEX idx_notifications_recipient_unread_main_created_id/,
      `Expected ungrouped unreadOnly type=all rows to hit idx_notifications_recipient_unread_main_created_id:\n${ungroupedAllRowsPlan}`,
    );
    assertNoBadPlan(ungroupedAllRowsPlan, 'Ungrouped unreadOnly type=all rows');

    const ungroupedLikeTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const ungroupedLikeRes = await req(
      '/api/notifications?type=like&grouped=false&unreadOnly=1&limit=20&offset=0',
      viewerToken,
      createTracingD1(db, ungroupedLikeTrace),
    );
    assert.equal(ungroupedLikeRes.status, 200);
    const ungroupedLikeCountStmt = ungroupedLikeTrace.batches[0]?.[0];
    const ungroupedLikeRowsStmt = ungroupedLikeTrace.batches[0]?.[2];
    assert.ok(ungroupedLikeCountStmt);
    assert.ok(ungroupedLikeRowsStmt);

    const ungroupedLikeCountPlan = (
      await getQueryPlan(
        db,
        ungroupedLikeCountStmt.sql,
        ungroupedLikeCountStmt.params,
      )
    ).join('\n');
    assert.match(
      ungroupedLikeCountPlan,
      /USING (?:COVERING )?INDEX idx_notifications_recipient_(?:type_unread_main_created_id|unread_type_actor)/,
      `Expected ungrouped unreadOnly type=like COUNT(*) to use unread partial index:\n${ungroupedLikeCountPlan}`,
    );
    assertNoBadPlan(
      ungroupedLikeCountPlan,
      'Ungrouped unreadOnly type=like COUNT(*)',
    );

    const ungroupedLikeRowsPlan = (
      await getQueryPlan(
        db,
        ungroupedLikeRowsStmt.sql,
        ungroupedLikeRowsStmt.params,
      )
    ).join('\n');
    assert.match(
      ungroupedLikeRowsPlan,
      /USING INDEX idx_notifications_recipient_type_unread_main_created_id/,
      `Expected ungrouped unreadOnly type=like rows to hit idx_notifications_recipient_type_unread_main_created_id:\n${ungroupedLikeRowsPlan}`,
    );
    assertNoBadPlan(
      ungroupedLikeRowsPlan,
      'Ungrouped unreadOnly type=like rows',
    );

    // 5. Muted words + muted threads LEFT JOIN posts path with unreadOnly=1
    const mutedUserId = `${prefix}_unread_muted`;
    const mutedToken = `${prefix}_unread_muted_tok`;
    const mutedHash = await sha256Hex(mutedToken);
    const mutedThreadPostId = `${prefix}_um_thread_post`;
    const mutedWordPostId = `${prefix}_um_word_post`;
    const cleanPostId = `${prefix}_um_clean_post`;
    const mutedKw = `mute_${prefix.slice(-5)}`;

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            mutedUserId,
            `${mutedUserId}@example.com`,
            mutedUserId,
            mutedUserId.toLowerCase(),
            `seed_${mutedUserId}`,
            now,
            now,
          ),
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), mutedUserId, mutedHash, futureIso, now),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, '静音帖子内容', '', '[]', ?, ?)`,
          )
          .bind(mutedThreadPostId, mutedUserId, now, now),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', ?, ?)`,
          )
          .bind(
            mutedWordPostId,
            mutedUserId,
            `包含屏蔽词 ${mutedKw}`,
            now,
            now,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, '正常帖子内容', '', '[]', ?, ?)`,
          )
          .bind(cleanPostId, mutedUserId, now, now),
        db
          .prepare(
            `INSERT INTO user_muted_threads (user_id, root_post_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(mutedUserId, mutedThreadPostId, now),
        db
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
             VALUES (?, ?, ?, 'content', 'all', 1, NULL, ?)`,
          )
          .bind(`${prefix}_um_kw`, mutedUserId, mutedKw, now),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '正常未读点赞', 0, '2026-08-01T12:20:00.000Z')`,
          )
          .bind(`${prefix}_um_n_ok`, mutedUserId, actor1Id, cleanPostId),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '静音帖子未读点赞', 0, '2026-08-01T12:21:00.000Z')`,
          )
          .bind(
            `${prefix}_um_n_thread`,
            mutedUserId,
            actor2Id,
            mutedThreadPostId,
          ),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'comment', ?, 'c_um_kw', ?, 0, '2026-08-01T12:22:00.000Z')`,
          )
          .bind(
            `${prefix}_um_n_word`,
            mutedUserId,
            actor3Id,
            mutedWordPostId,
            `触发屏蔽词 ${mutedKw}`,
          ),
      ]);

      const mutedAllTrace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const mutedAllRes = await req(
        '/api/notifications?unreadOnly=1&limit=20&offset=0',
        mutedToken,
        createTracingD1(db, mutedAllTrace),
      );
      assert.equal(mutedAllRes.status, 200);
      const mutedAllData = (await mutedAllRes.json()) as {
        notifications: Array<{ id: string }>;
        total: number;
      };
      assert.equal(mutedAllData.total, 1);
      assert.equal(mutedAllData.notifications.length, 1);
      assert.equal(mutedAllData.notifications[0]?.id, `${prefix}_um_n_ok`);

      const mutedAllStage1 = mutedAllTrace.batches[0]?.[2];
      assert.ok(mutedAllStage1);
      assert.match(
        mutedAllStage1.sql,
        /LEFT JOIN posts p ON p\.id = n\.post_id/,
        'Expected muted words/threads query to join posts',
      );
      const mutedAllPlan = (
        await getQueryPlan(db, mutedAllStage1.sql, mutedAllStage1.params)
      ).join('\n');
      assert.match(
        mutedAllPlan,
        /USING INDEX idx_notifications_recipient_unread_main_created_id/,
        `Expected muted-filter JOIN unreadOnly type=all to keep notifications driving via unread partial index:\n${mutedAllPlan}`,
      );
      assertNoBadPlan(mutedAllPlan, 'Muted-filter JOIN unreadOnly type=all');

      const mutedLikeTrace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const mutedLikeRes = await req(
        '/api/notifications?type=like&unreadOnly=1&limit=20&offset=0',
        mutedToken,
        createTracingD1(db, mutedLikeTrace),
      );
      assert.equal(mutedLikeRes.status, 200);
      const mutedLikeData = (await mutedLikeRes.json()) as {
        notifications: Array<{ id: string }>;
        total: number;
      };
      assert.equal(mutedLikeData.total, 1);
      assert.equal(mutedLikeData.notifications[0]?.id, `${prefix}_um_n_ok`);

      const mutedLikeStage1 = mutedLikeTrace.batches[0]?.[2];
      assert.ok(mutedLikeStage1);
      const mutedLikePlan = (
        await getQueryPlan(db, mutedLikeStage1.sql, mutedLikeStage1.params)
      ).join('\n');
      assert.match(
        mutedLikePlan,
        /USING INDEX idx_notifications_recipient_type_unread_main_created_id/,
        `Expected muted-filter JOIN unreadOnly type=like to keep notifications driving via type unread partial index:\n${mutedLikePlan}`,
      );
      assertNoBadPlan(mutedLikePlan, 'Muted-filter JOIN unreadOnly type=like');
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM notifications WHERE recipient_id = ?')
          .bind(mutedUserId),
        db
          .prepare('DELETE FROM user_muted_threads WHERE user_id = ?')
          .bind(mutedUserId),
        db
          .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
          .bind(mutedUserId),
        db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(mutedUserId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
          .bind(mutedThreadPostId, mutedWordPostId, cleanPostId),
        db.prepare('DELETE FROM users WHERE id = ?').bind(mutedUserId),
      ]);
    }

    // 6. Verify type=filtered ignores unreadOnly and still hits filtered indexes
    const filteredTrace: QueryTrace = {
      batches: [],
      singles: [],
      totalRowsRead: 0,
      statementsExecuted: 0,
    };
    const filteredRes = await req(
      '/api/notifications?type=filtered&unreadOnly=1&limit=20&offset=0',
      viewerToken,
      createTracingD1(db, filteredTrace),
    );
    assert.equal(filteredRes.status, 200);
    const filteredRowsStmt = filteredTrace.batches[0]?.[2];
    assert.ok(filteredRowsStmt);
    const filteredRowsPlan = (
      await getQueryPlan(db, filteredRowsStmt.sql, filteredRowsStmt.params)
    ).join('\n');
    assert.match(
      filteredRowsPlan,
      /USING INDEX idx_notifications_recipient_filtered_created/,
      `Expected type=filtered to continue using idx_notifications_recipient_filtered_created:\n${filteredRowsPlan}`,
    );
  });

  it('bounds unreadOnly=true rows_read to O(N_unread) across 2,000 historical read notifications + 5 unread notifications', async () => {
    const unreadBenchUserId = `${prefix}_unread_bench`;
    const unreadBenchToken = `${prefix}_unread_bench_tok`;
    const unreadBenchHash = await sha256Hex(unreadBenchToken);
    const unreadPostA = `${prefix}_ub_post_a`;
    const unreadPostB = `${prefix}_ub_post_b`;

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            unreadBenchUserId,
            `${unreadBenchUserId}@example.com`,
            unreadBenchUserId,
            unreadBenchUserId.toLowerCase(),
            `seed_${unreadBenchUserId}`,
            now,
            now,
          ),
        db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            unreadBenchUserId,
            unreadBenchHash,
            futureIso,
            now,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, '未读基准测试帖子 A', '', '[]', ?, ?)`,
          )
          .bind(unreadPostA, unreadBenchUserId, now, now),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, created_at, updated_at)
             VALUES (?, ?, '未读基准测试帖子 B', '', '[]', ?, ?)`,
          )
          .bind(unreadPostB, unreadBenchUserId, now, now),
      ]);

      // Seed 2,000 historical read notifications (is_read = 1) with newer timestamps than unread items
      // so a scan over the full main-inbox index would have to traverse all 2,000 read rows first.
      const types = ['like', 'comment', 'follow', 'mention', 'repost'] as const;
      const actors = [actor1Id, actor2Id, actor3Id];
      for (let off = 0; off < 2000; off += 250) {
        const batch: D1PreparedStatement[] = [];
        const end = Math.min(off + 250, 2000);
        for (let i = off; i < end; i++) {
          const ts = new Date(Date.UTC(2026, 7, 10, 0, 0, i)).toISOString();
          const t = types[i % types.length];
          const pid =
            t === 'follow' ? null : i % 2 === 0 ? unreadPostA : unreadPostB;
          batch.push(
            db
              .prepare(
                `INSERT INTO notifications
                 (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
                 VALUES (?, ?, ?, ?, ?, NULL, ?, 1, ?)`,
              )
              .bind(
                `${prefix}_ub_read_${i}`,
                unreadBenchUserId,
                actors[i % actors.length],
                t,
                pid,
                `read history ${i}`,
                ts,
              ),
          );
        }
        await db.batch(batch);
      }

      // Seed 5 older unread notifications (3 likes across 2 posts + 2 comments)
      await db.batch([
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '未读点赞 1', 0, '2026-08-01T08:00:05.000Z')`,
          )
          .bind(`${prefix}_ub_u1`, unreadBenchUserId, actor1Id, unreadPostA),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '未读点赞 2', 0, '2026-08-01T08:00:04.000Z')`,
          )
          .bind(`${prefix}_ub_u2`, unreadBenchUserId, actor2Id, unreadPostA),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'like', ?, NULL, '未读点赞 3', 0, '2026-08-01T08:00:03.000Z')`,
          )
          .bind(`${prefix}_ub_u3`, unreadBenchUserId, actor3Id, unreadPostB),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'comment', ?, 'ub_c1', '未读评论 1', 0, '2026-08-01T08:00:02.000Z')`,
          )
          .bind(`${prefix}_ub_u4`, unreadBenchUserId, actor1Id, unreadPostA),
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at)
             VALUES (?, ?, ?, 'comment', ?, 'ub_c2', '未读评论 2', 0, '2026-08-01T08:00:01.000Z')`,
          )
          .bind(`${prefix}_ub_u5`, unreadBenchUserId, actor2Id, unreadPostB),
      ]);

      // 1. Grouped type=all & unreadOnly=1 -> 4 groups (like:A, like:B, comment1, comment2)
      const groupedAllTrace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const groupedAllRes = await req(
        '/api/notifications?unreadOnly=1&limit=20&offset=0',
        unreadBenchToken,
        createTracingD1(db, groupedAllTrace),
      );
      assert.equal(groupedAllRes.status, 200);
      const groupedAllData = (await groupedAllRes.json()) as {
        notifications: Array<{ groupKey: string; notificationCount?: number }>;
        total: number;
        unreadCount: number;
      };
      assert.equal(groupedAllData.unreadCount, 5);
      assert.equal(groupedAllData.total, 4);
      assert.equal(groupedAllData.notifications.length, 4);
      assert.equal(
        groupedAllData.notifications[0]?.groupKey,
        `like:${unreadPostA}`,
      );
      assert.equal(groupedAllData.notifications[0]?.notificationCount, 2);
      assert.ok(
        groupedAllTrace.totalRowsRead > 0 &&
          groupedAllTrace.totalRowsRead < 150,
        `Expected grouped unreadOnly type=all totalRowsRead to stay bounded by O(N_unread) (<< 2,000 read rows), got ${groupedAllTrace.totalRowsRead}`,
      );

      // 2. Grouped type=like & unreadOnly=1 -> 2 like groups
      const groupedLikeTrace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const groupedLikeRes = await req(
        '/api/notifications?type=like&unreadOnly=1&limit=20&offset=0',
        unreadBenchToken,
        createTracingD1(db, groupedLikeTrace),
      );
      assert.equal(groupedLikeRes.status, 200);
      const groupedLikeData = (await groupedLikeRes.json()) as {
        notifications: Array<{ groupKey: string }>;
        total: number;
      };
      assert.equal(groupedLikeData.total, 2);
      assert.equal(groupedLikeData.notifications.length, 2);
      assert.ok(
        groupedLikeTrace.totalRowsRead > 0 &&
          groupedLikeTrace.totalRowsRead < 150,
        `Expected grouped unreadOnly type=like totalRowsRead to stay bounded by O(N_unread) (<< 2,000 read rows), got ${groupedLikeTrace.totalRowsRead}`,
      );

      // 3. Ungrouped type=all & unreadOnly=1 -> 5 unread rows
      const ungroupedTrace: QueryTrace = {
        batches: [],
        singles: [],
        totalRowsRead: 0,
        statementsExecuted: 0,
      };
      const ungroupedRes = await req(
        '/api/notifications?grouped=false&unreadOnly=1&limit=20&offset=0',
        unreadBenchToken,
        createTracingD1(db, ungroupedTrace),
      );
      assert.equal(ungroupedRes.status, 200);
      const ungroupedData = (await ungroupedRes.json()) as {
        notifications: Array<{ id: string }>;
        total: number;
        unreadCount: number;
      };
      assert.equal(ungroupedData.total, 5);
      assert.equal(ungroupedData.unreadCount, 5);
      assert.equal(ungroupedData.notifications.length, 5);
      assert.equal(ungroupedData.notifications[0]?.id, `${prefix}_ub_u1`);
      assert.ok(
        ungroupedTrace.totalRowsRead > 0 && ungroupedTrace.totalRowsRead < 150,
        `Expected ungrouped unreadOnly type=all totalRowsRead to stay bounded by O(N_unread) (<< 2,000 read rows), got ${ungroupedTrace.totalRowsRead}`,
      );

      // 4. Verify unreadOnly=false still returns full main-inbox history normally
      const fullRes = await req(
        '/api/notifications?unreadOnly=0&limit=20&offset=0',
        unreadBenchToken,
      );
      assert.equal(fullRes.status, 200);
      const fullData = (await fullRes.json()) as {
        notifications: unknown[];
        total: number;
        unreadCount: number;
      };
      assert.equal(fullData.unreadCount, 5);
      assert.equal(fullData.notifications.length, 20);
      assert.ok(fullData.total > 20);
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM notifications WHERE recipient_id = ?')
          .bind(unreadBenchUserId),
        db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(unreadBenchUserId),
        db
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(unreadPostA, unreadPostB),
        db.prepare('DELETE FROM users WHERE id = ?').bind(unreadBenchUserId),
      ]);
    }
  });
});
