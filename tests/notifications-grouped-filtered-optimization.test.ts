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
  buildNotificationsFilteredCountQuery,
  buildNotificationsFilteredCountStatement,
  type UnreadByType,
} from '../src/lib/notifications';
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
          return (...args: unknown[]) => {
            trace.singles.push({ sql, params });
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
          return target.batch<T>(rawStatements);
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

  it('EXPLAIN QUERY PLAN confirms GET /api/notifications grouped batch executes 3 statements with 1 notifications scan', async () => {
    const trace: QueryTrace = { batches: [], singles: [] };
    const res = await req(
      '/api/notifications?limit=20&offset=0',
      viewerToken,
      createTracingD1(db, trace),
    );
    assert.equal(res.status, 200);
    assert.equal(trace.batches.length, 1);

    const batch = trace.batches[0] ?? [];
    assert.equal(
      batch.length,
      3,
      `Expected 3 statements in grouped DB.batch (unreadStmt, filteredCountStmt, groupedRowsStmt), got ${batch.length}`,
    );

    // Ensure standalone groupedCountStmt is removed
    for (const stmt of batch) {
      assert.doesNotMatch(
        stmt.sql,
        /SELECT\s+COUNT\(DISTINCT\s+/i,
        `Unexpected standalone groupedCountStmt found in batch:\n${stmt.sql}`,
      );
    }

    const filteredCountStmt = batch[1];
    assert.ok(filteredCountStmt);
    const filteredPlan = (
      await getQueryPlan(db, filteredCountStmt.sql, filteredCountStmt.params)
    ).join('\n');
    assert.match(
      filteredPlan,
      /USING COVERING INDEX idx_notifications_recipient_filtered_covering/,
      `Expected filteredCountStmt in batch to use covering partial index:\n${filteredPlan}`,
    );

    const groupedRowsStmt = batch[2];
    assert.ok(groupedRowsStmt);
    assert.match(groupedRowsStmt.sql, /WITH\s+filtered\s+AS\s+MATERIALIZED/i);
    const groupedPlan = await getQueryPlan(
      db,
      groupedRowsStmt.sql,
      groupedRowsStmt.params,
    );
    const groupedPlanText = groupedPlan.join('\n');
    assert.match(
      groupedPlanText,
      /MATERIALIZE filtered/,
      `Expected MATERIALIZE filtered in plan:\n${groupedPlanText}`,
    );
    assert.match(
      groupedPlanText,
      /MATERIALIZE grouped_summary/,
      `Expected MATERIALIZE grouped_summary in plan:\n${groupedPlanText}`,
    );

    const notifScans = groupedPlan.filter((line) =>
      /\b(?:SEARCH|SCAN)\s+n\b/.test(line),
    );
    assert.equal(
      notifScans.length,
      1,
      `Expected exactly 1 scan of notifications in groupedRowsStmt, got ${notifScans.length}:\n${groupedPlanText}`,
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
      `/api/notifications?limit=20&offset=${groupedData.total + 10}`,
      benchToken,
    );
    assert.equal(oobRes.status, 200);
    const oobData = (await oobRes.json()) as {
      notifications: unknown[];
      total: number;
    };
    assert.equal(oobData.notifications.length, 0);
    assert.equal(oobData.total, groupedData.total);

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
});
