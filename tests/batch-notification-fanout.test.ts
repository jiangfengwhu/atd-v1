import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  createOrUpdateNotificationsBatch,
  createOrUpdateNotificationsMultiBatch,
  DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
  type UnreadByType,
} from '../src/lib/notifications';
import { RealtimePushBudget } from '../src/lib/realtime';
import { starterPackRoutes } from '../src/routes/starter-packs';
import {
  PRIVACY_APPROVE_ALL_CHUNK_SIZE,
  userRoutes,
} from '../src/routes/users';
import type { AppEnv } from '../src/types';

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

interface TraceCall {
  kind: 'single' | 'batch';
  statements: CapturedStatement[];
}

interface QueryTrace {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  calls: TraceCall[];
}

function createTrace(): QueryTrace {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    calls: [],
  };
}

function createTracingD1(
  rawDb: D1Database,
  getTrace: () => QueryTrace,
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
            const trace = getTrace();
            trace.roundTrips += 1;
            trace.singleCalls += 1;
            trace.statementsExecuted += 1;
            trace.calls.push({ kind: 'single', statements: [{ sql, params }] });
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
          const trace = getTrace();
          trace.roundTrips += 1;
          trace.batchCalls += 1;
          trace.statementsExecuted += statements.length;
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
          trace.calls.push({ kind: 'batch', statements: capturedBatch });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

interface MockRealtimeEvent {
  userId: string;
  payload: {
    type?: string;
    notification?: {
      id?: string;
      type?: string;
      contentPreview?: string;
      followRequestStatus?: string;
      actor?: { id?: string; nickname?: string };
    };
    unreadCount?: number;
    unreadByType?: UnreadByType;
    category?: string;
  };
}

function createMockRealtimeTracker(delayMs = 0) {
  const pushedEvents: MockRealtimeEvent[] = [];
  let inFlight = 0;
  let maxInFlight = 0;

  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          inFlight += 1;
          if (inFlight > maxInFlight) {
            maxInFlight = inFlight;
          }
          try {
            if (delayMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, delayMs));
            }
            const bodyText =
              typeof init?.body === 'string' ? init.body : undefined;
            pushedEvents.push({
              userId,
              payload: bodyText ? JSON.parse(bodyText) : {},
            });
            return new Response(JSON.stringify({ ok: true }), { status: 200 });
          } finally {
            inFlight -= 1;
          }
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return {
    namespace,
    pushedEvents,
    getMaxInFlight: () => maxInFlight,
    reset() {
      pushedEvents.length = 0;
      inFlight = 0;
      maxInFlight = 0;
    },
  };
}

function createExecutionCtxCapture(onWaitUntil?: () => void) {
  const pending: Promise<unknown>[] = [];
  const executionCtx = {
    waitUntil(promise: Promise<unknown>) {
      onWaitUntil?.();
      pending.push(promise);
    },
    passThroughOnException() {},
  } as unknown as ExecutionContext;
  return {
    executionCtx,
    async flush() {
      await Promise.all(pending);
      pending.length = 0;
    },
  };
}

const app = new Hono<AppEnv>();
app.route('/api/starter-packs', starterPackRoutes);
app.route('/api/users', userRoutes);

describe('Batch notification fan-out & chunked social write paths', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>> | null = null;
  let db: D1Database;
  const runPrefix = `bnf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdPackIds: string[] = [];

  const uid = (name: string) => {
    const id = `${runPrefix}_${name}`;
    createdUserIds.push(id);
    return id;
  };

  async function seedUsersBulk(
    users: Array<{
      id: string;
      nickname: string;
      isPrivate?: boolean;
      avatarUrl?: string;
      createdAt?: string;
    }>,
  ) {
    const nowIso = new Date().toISOString();
    const chunkSize = 40;
    for (let i = 0; i < users.length; i += chunkSize) {
      const chunk = users.slice(i, i + chunkSize);
      const stmts: D1PreparedStatement[] = [];
      for (const u of chunk) {
        const createdAt = u.createdAt ?? '2025-01-01T00:00:00.000Z';
        stmts.push(
          db
            .prepare(
              `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, status, followers_count, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
            )
            .bind(
              u.id,
              `${u.id}@example.com`,
              u.nickname,
              u.nickname.toLowerCase(),
              `seed-${u.id}`,
              u.isPrivate ? 1 : 0,
              createdAt,
              nowIso,
            ),
          db
            .prepare(
              `INSERT INTO user_profiles (user_id, bio, avatar_url, updated_at)
               VALUES (?, '', ?, ?)`,
            )
            .bind(
              u.id,
              u.avatarUrl ?? 'https://example.com/avatar.png',
              nowIso,
            ),
        );
      }
      await db.batch(stmts);
    }
  }

  async function createSessionCookie(userId: string): Promise<string> {
    const rawToken = `tok_${crypto.randomUUID()}`;
    const tokenHash = await sha256Hex(rawToken);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), userId, tokenHash, nowIso, expiresAt, nowIso)
      .run();
    return `${USER_SESSION_COOKIE}=${rawToken}`;
  }

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = (proxy.env as { DB: D1Database }).DB;
  });

  after(async () => {
    try {
      if (db && createdPackIds.length > 0) {
        for (const packId of createdPackIds) {
          await db.batch([
            db
              .prepare('DELETE FROM starter_pack_members WHERE pack_id = ?')
              .bind(packId),
            db.prepare('DELETE FROM starter_packs WHERE id = ?').bind(packId),
          ]);
        }
      }
      if (db && createdUserIds.length > 0) {
        const chunkSize = 40;
        for (let i = 0; i < createdUserIds.length; i += chunkSize) {
          const chunk = createdUserIds.slice(i, i + chunkSize);
          const placeholders = chunk.map(() => '?').join(', ');
          await db.batch([
            db
              .prepare(
                `DELETE FROM notifications WHERE recipient_id IN (${placeholders}) OR actor_id IN (${placeholders})`,
              )
              .bind(...chunk, ...chunk),
            db
              .prepare(
                `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
              )
              .bind(...chunk, ...chunk),
            db
              .prepare(
                `DELETE FROM follow_requests WHERE requester_id IN (${placeholders}) OR target_id IN (${placeholders})`,
              )
              .bind(...chunk, ...chunk),
            db
              .prepare(
                `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
              )
              .bind(...chunk, ...chunk),
            db
              .prepare(
                `DELETE FROM user_mutes WHERE muter_id IN (${placeholders}) OR muted_id IN (${placeholders})`,
              )
              .bind(...chunk, ...chunk),
            db
              .prepare(
                `DELETE FROM user_muted_words WHERE user_id IN (${placeholders})`,
              )
              .bind(...chunk),
            db
              .prepare(
                `DELETE FROM user_notification_preferences WHERE user_id IN (${placeholders})`,
              )
              .bind(...chunk),
            db
              .prepare(
                `DELETE FROM sessions WHERE user_id IN (${placeholders})`,
              )
              .bind(...chunk),
            db
              .prepare(
                `DELETE FROM user_profiles WHERE user_id IN (${placeholders})`,
              )
              .bind(...chunk),
            db
              .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
              .bind(...chunk),
          ]);
        }
      }
    } finally {
      await proxy?.dispose();
    }
  });

  it('preserves full notification rules (self-skip, blocks, mutes, prefs, filtered box, muted words, unread dedup, and realtime unread counts) and caps push concurrency', async () => {
    const actorId = uid('parity_actor');
    const normalId = uid('parity_normal');
    const dedupId = uid('parity_dedup');
    const blockedByRecipientId = uid('parity_blk_by_rec');
    const blockedByActorId = uid('parity_blk_by_act');
    const mutedId = uid('parity_muted');
    const prefsDisabledId = uid('parity_prefs_off');
    const filteredId = uid('parity_filtered');
    const mutedWordId = uid('parity_muted_word');
    const extraConcurrencyIds = Array.from({ length: 18 }, (_, i) =>
      uid(`parity_conc_${i}`),
    );

    await seedUsersBulk([
      { id: actorId, nickname: 'ParityActor' },
      { id: normalId, nickname: 'NormalUser' },
      { id: dedupId, nickname: 'DedupUser' },
      { id: blockedByRecipientId, nickname: 'BlockedByRec' },
      { id: blockedByActorId, nickname: 'BlockedByAct' },
      { id: mutedId, nickname: 'MutedUser' },
      { id: prefsDisabledId, nickname: 'PrefsOffUser' },
      { id: filteredId, nickname: 'FilteredUser' },
      { id: mutedWordId, nickname: 'MutedWordUser' },
      ...extraConcurrencyIds.map((id, i) => ({
        id,
        nickname: `ConcUser${i}`,
      })),
    ]);

    const nowIso = new Date().toISOString();
    const existingDedupNotifId = `notif_dedup_${crypto.randomUUID()}`;
    const existingLikeNotifId = `notif_like_${crypto.randomUUID()}`;

    await db.batch([
      // Pre-existing unread like notification on normalId to verify unreadByType aggregation
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'like', NULL, NULL, '赞了你', 0, ?, NULL)`,
        )
        .bind(
          existingLikeNotifId,
          normalId,
          dedupId,
          '2026-01-01T00:00:00.000Z',
        ),
      // Pre-existing unread follow notification on dedupId from actorId
      db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'follow', NULL, NULL, '旧关注预览', 0, ?, NULL)`,
        )
        .bind(
          existingDedupNotifId,
          dedupId,
          actorId,
          '2026-01-01T00:00:00.000Z',
        ),
      // Bidirectional blocks
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockedByRecipientId, actorId, nowIso),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(actorId, blockedByActorId, nowIso),
      // Active notification mute
      db
        .prepare(
          `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
           VALUES (?, ?, 1, NULL, ?)`,
        )
        .bind(mutedId, actorId, nowIso),
      // Notification preference: allow_follow = 0
      db
        .prepare(
          `INSERT INTO user_notification_preferences
             (user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at)
           VALUES (?, 1, 1, 1, 1, 1, 0, 0, 'accept', 'accept', 'accept', 'accept', ?)`,
        )
        .bind(prefsDisabledId, nowIso),
      // Notification filter box: for_not_following = 'filter'
      db
        .prepare(
          `INSERT INTO user_notification_preferences
             (user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at)
           VALUES (?, 1, 1, 1, 1, 1, 1, 0, 'filter', 'accept', 'accept', 'accept', ?)`,
        )
        .bind(filteredId, nowIso),
      // Muted word matching '关注了你'
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, '关注了你', 'content', 'all', 1, NULL, ?)`,
        )
        .bind(`mw_${crypto.randomUUID()}`, mutedWordId, nowIso),
    ]);

    const trace = createTrace();
    const tracingDb = createTracingD1(db, () => trace);
    const realtime = createMockRealtimeTracker(10);

    const batchRes = await createOrUpdateNotificationsBatch(
      { DB: tracingDb, USER_REALTIME: realtime.namespace },
      {
        recipientIds: [
          actorId, // self-skip
          normalId,
          normalId, // duplicate skip
          dedupId,
          blockedByRecipientId,
          blockedByActorId,
          mutedId,
          prefsDisabledId,
          filteredId,
          mutedWordId,
          ...extraConcurrencyIds,
        ],
        actorId,
        type: 'follow',
        contentPreview: '关注了你',
      },
    );

    // 1 actor + 1 chunk precheck + 1 chunk write + 1 chunk unread = 4 D1 RTs total for 27 recipients
    assert.equal(trace.roundTrips, 4);
    assert.equal(batchRes.chunksProcessed, 1);
    assert.equal(batchRes.suppressedCount, 4); // blockedByRecipient, blockedByActor, muted, prefsDisabled
    assert.equal(batchRes.filteredCount, 1); // filteredId
    assert.equal(batchRes.mutedWordSuppressedCount, 1); // mutedWordId
    assert.equal(batchRes.updatedCount, 1); // dedupId
    assert.equal(batchRes.insertedCount, 21); // normalId + filteredId + mutedWordId + 18 extra
    assert.equal(batchRes.pushedCount, 20); // normalId + dedupId + 18 extra

    // Bounded realtime push concurrency check (<= 10)
    assert.ok(
      realtime.getMaxInFlight() <= DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      `Expected max concurrent pushes <= ${DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY}, got ${realtime.getMaxInFlight()}`,
    );
    assert.ok(
      realtime.getMaxInFlight() >= 2,
      `Expected concurrent pushes to run in parallel up to cap, got ${realtime.getMaxInFlight()}`,
    );

    // Verify normalId realtime payload & unreadByType
    const normalPush = realtime.pushedEvents.find((e) => e.userId === normalId);
    assert.ok(normalPush, 'normalId should receive realtime push');
    assert.equal(normalPush.payload.type, 'notification:new');
    assert.equal(normalPush.payload.unreadCount, 2);
    assert.equal(normalPush.payload.unreadByType?.follow, 1);
    assert.equal(normalPush.payload.unreadByType?.like, 1);
    assert.equal(normalPush.payload.notification?.actor?.id, actorId);

    // Verify dedupId updated in place without creating a second row
    const dedupRows = await db
      .prepare(
        `SELECT id, content_preview, filtered_reason FROM notifications WHERE recipient_id = ? AND actor_id = ? AND type = 'follow'`,
      )
      .bind(dedupId, actorId)
      .all<{
        id: string;
        content_preview: string;
        filtered_reason: string | null;
      }>();
    assert.equal(dedupRows.results?.length, 1);
    assert.equal(dedupRows.results?.[0]?.id, existingDedupNotifId);
    assert.equal(dedupRows.results?.[0]?.content_preview, '关注了你');
    assert.ok(
      realtime.pushedEvents.some((e) => e.userId === dedupId),
      'dedupId should receive realtime push after unread update',
    );

    // Verify filteredId stored with filtered_reason = 'not_following' and NO realtime push
    const filteredRow = await db
      .prepare(
        `SELECT filtered_reason FROM notifications WHERE recipient_id = ? AND actor_id = ? AND type = 'follow'`,
      )
      .bind(filteredId, actorId)
      .first<{ filtered_reason: string | null }>();
    assert.equal(filteredRow?.filtered_reason, 'not_following');
    assert.equal(
      realtime.pushedEvents.some((e) => e.userId === filteredId),
      false,
    );

    // Verify mutedWordId stored in DB with NULL filtered_reason, but NO realtime push
    const mutedWordRow = await db
      .prepare(
        `SELECT id, filtered_reason FROM notifications WHERE recipient_id = ? AND actor_id = ? AND type = 'follow'`,
      )
      .bind(mutedWordId, actorId)
      .first<{ id: string; filtered_reason: string | null }>();
    assert.ok(mutedWordRow?.id);
    assert.equal(mutedWordRow?.filtered_reason, null);
    assert.equal(
      realtime.pushedEvents.some((e) => e.userId === mutedWordId),
      false,
    );

    // Verify suppressed users received 0 DB rows and 0 pushes
    for (const suppressedId of [
      actorId,
      blockedByRecipientId,
      blockedByActorId,
      mutedId,
      prefsDisabledId,
    ]) {
      const cntRow = await db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND actor_id = ? AND type = 'follow'`,
        )
        .bind(suppressedId, actorId)
        .first<{ cnt: number }>();
      assert.equal(Number(cntRow?.cnt ?? 0), 0);
      assert.equal(
        realtime.pushedEvents.some((e) => e.userId === suppressedId),
        false,
      );
    }

    // Verify follow_request bypasses allow_follow = 0 preference and sets followRequestStatus = 'pending'
    realtime.reset();
    await db
      .prepare(
        'INSERT INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(actorId, prefsDisabledId, nowIso)
      .run();

    const frRes = await createOrUpdateNotificationsBatch(
      { DB: db, USER_REALTIME: realtime.namespace },
      {
        recipientIds: [prefsDisabledId],
        actorId,
        type: 'follow_request',
        contentPreview: '申请关注你',
      },
    );
    assert.equal(frRes.insertedCount, 1);
    assert.equal(frRes.pushedCount, 1);
    const frPush = realtime.pushedEvents.find(
      (e) => e.userId === prefsDisabledId,
    );
    assert.equal(frPush?.payload.notification?.followRequestStatus, 'pending');
    assert.equal(frPush?.payload.unreadByType?.follow_request, 1);
  });

  it('bounds 50-member starter pack follow-all to <=5 sync D1 round-trips and <=10 background D1 round-trips', async () => {
    const followerId = uid('sp50_follower');
    const ownerId = uid('sp50_owner');
    const publicMemberIds = Array.from({ length: 35 }, (_, i) =>
      uid(`sp50_pub_${String(i).padStart(2, '0')}`),
    );
    const privateMemberIds = Array.from({ length: 15 }, (_, i) =>
      uid(`sp50_priv_${String(i).padStart(2, '0')}`),
    );
    const allMemberIds = [...publicMemberIds, ...privateMemberIds];

    await seedUsersBulk([
      { id: followerId, nickname: 'PackFollower' },
      { id: ownerId, nickname: 'PackOwner' },
      ...publicMemberIds.map((id, i) => ({
        id,
        nickname: `PubMember${i}`,
        isPrivate: false,
      })),
      ...privateMemberIds.map((id, i) => ({
        id,
        nickname: `PrivMember${i}`,
        isPrivate: true,
      })),
    ]);

    const packId = `pack_${runPrefix}_50`;
    createdPackIds.push(packId);
    const nowIso = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
         VALUES (?, ?, '50人测试关注包', '回归测试', ?, ?)`,
      )
      .bind(packId, ownerId, nowIso, nowIso)
      .run();

    for (let i = 0; i < allMemberIds.length; i += 25) {
      const slice = allMemberIds.slice(i, i + 25);
      await db.batch(
        slice.map((memberId, idx) =>
          db
            .prepare(
              `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
               VALUES (?, ?, ?)`,
            )
            .bind(
              packId,
              memberId,
              new Date(Date.now() + (i + idx) * 1000).toISOString(),
            ),
        ),
      );
    }

    const cookie = await createSessionCookie(followerId);
    const syncTrace = createTrace();
    const bgTrace = createTrace();
    let inBackgroundPhase = false;
    const tracingDb = createTracingD1(db, () =>
      inBackgroundPhase ? bgTrace : syncTrace,
    );
    const realtime = createMockRealtimeTracker(5);
    const { executionCtx, flush } = createExecutionCtxCapture(() => {
      inBackgroundPhase = true;
    });

    const res = await app.fetch(
      new Request(`http://localhost/api/starter-packs/${packId}/follow-all`, {
        method: 'POST',
        headers: { Cookie: cookie },
      }),
      {
        DB: tracingDb,
        USER_REALTIME: realtime.namespace,
      } as AppEnv['Bindings'],
      executionCtx,
    );

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      followedCount: number;
      requestedCount: number;
      followingCount: number;
      packId: string;
    };
    assert.equal(body.ok, true);
    assert.equal(body.packId, packId);
    assert.equal(body.followedCount, 35);
    assert.equal(body.requestedCount, 15);
    assert.equal(body.followingCount, 35);

    // Sync D1 round-trip budget: <= 5 (1 session + 1 pack/members + 3 executeBatchFollow)
    assert.ok(
      syncTrace.roundTrips <= 5,
      `Expected sync D1 round-trips <= 5 for 50-member follow-all, got ${syncTrace.roundTrips}`,
    );

    await flush();

    // Background D1 round-trip budget: <= 10 (was 150-200 with per-recipient calls)
    assert.ok(
      bgTrace.roundTrips <= 10,
      `Expected background D1 round-trips <= 10 for 50-member follow-all, got ${bgTrace.roundTrips}`,
    );
    assert.ok(
      realtime.getMaxInFlight() <= DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
      `Expected push concurrency <= ${DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY}, got ${realtime.getMaxInFlight()}`,
    );
    assert.equal(realtime.pushedEvents.length, 50);

    const notifCounts = await db
      .prepare(
        `SELECT type, COUNT(*) AS cnt FROM notifications WHERE actor_id = ? GROUP BY type`,
      )
      .bind(followerId)
      .all<{ type: string; cnt: number }>();
    const countByType = new Map(
      (notifCounts.results ?? []).map((r) => [r.type, Number(r.cnt)]),
    );
    assert.equal(countByType.get('follow'), 35);
    assert.equal(countByType.get('follow_request'), 15);
  });

  it('bounds POST /api/users/follow-batch sync and background D1 round-trips via batch notification fan-out', async () => {
    const actorId = uid('fb_actor');
    const pubIds = Array.from({ length: 15 }, (_, i) => uid(`fb_pub_${i}`));
    const privIds = Array.from({ length: 5 }, (_, i) => uid(`fb_priv_${i}`));

    await seedUsersBulk([
      { id: actorId, nickname: 'FollowBatchActor' },
      ...pubIds.map((id, i) => ({ id, nickname: `FbPub${i}` })),
      ...privIds.map((id, i) => ({
        id,
        nickname: `FbPriv${i}`,
        isPrivate: true,
      })),
    ]);

    const cookie = await createSessionCookie(actorId);
    const syncTrace = createTrace();
    const bgTrace = createTrace();
    let inBackgroundPhase = false;
    const tracingDb = createTracingD1(db, () =>
      inBackgroundPhase ? bgTrace : syncTrace,
    );
    const realtime = createMockRealtimeTracker(5);
    const { executionCtx, flush } = createExecutionCtxCapture(() => {
      inBackgroundPhase = true;
    });

    const res = await app.fetch(
      new Request('http://localhost/api/users/follow-batch', {
        method: 'POST',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userIds: [...pubIds, ...privIds] }),
      }),
      {
        DB: tracingDb,
        USER_REALTIME: realtime.namespace,
      } as AppEnv['Bindings'],
      executionCtx,
    );

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      followedCount: number;
      requestedCount: number;
      followingCount: number;
    };
    assert.equal(body.ok, true);
    assert.equal(body.followedCount, 15);
    assert.equal(body.requestedCount, 5);
    assert.equal(body.followingCount, 15);

    assert.ok(
      syncTrace.roundTrips <= 4,
      `Expected sync D1 round-trips <= 4 for follow-batch, got ${syncTrace.roundTrips}`,
    );

    await flush();

    assert.ok(
      bgTrace.roundTrips <= 10,
      `Expected background D1 round-trips <= 10 for follow-batch, got ${bgTrace.roundTrips}`,
    );
    assert.equal(realtime.pushedEvents.length, 20);
    assert.ok(
      realtime.getMaxInFlight() <= DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY,
    );
  });

  it('chunks PUT /api/users/me/privacy approve_all for 210 pending follow requests with bounded writes and bounded notification push concurrency', async () => {
    const ownerId = uid('priv210_owner');
    const requesterIds = Array.from({ length: 210 }, (_, i) =>
      uid(`priv210_req_${String(i).padStart(3, '0')}`),
    );

    await seedUsersBulk([
      { id: ownerId, nickname: 'PrivateOwner210', isPrivate: true },
      ...requesterIds.map((id, i) => ({ id, nickname: `ReqUser${i}` })),
    ]);

    const nowIso = new Date().toISOString();
    for (let i = 0; i < requesterIds.length; i += 40) {
      const slice = requesterIds.slice(i, i + 40);
      const stmts: D1PreparedStatement[] = [];
      for (const reqId of slice) {
        stmts.push(
          db
            .prepare(
              'INSERT INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
            )
            .bind(reqId, ownerId, nowIso),
          db
            .prepare(
              `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
               VALUES (?, ?, ?, 'follow_request', NULL, NULL, '申请关注你', 0, ?, NULL)`,
            )
            .bind(crypto.randomUUID(), ownerId, reqId, nowIso),
        );
      }
      await db.batch(stmts);
    }

    const cookie = await createSessionCookie(ownerId);
    const syncTrace = createTrace();
    const bgTrace = createTrace();
    let inBackgroundPhase = false;
    const tracingDb = createTracingD1(db, () =>
      inBackgroundPhase ? bgTrace : syncTrace,
    );
    const realtime = createMockRealtimeTracker(4);
    const { executionCtx, flush } = createExecutionCtxCapture();

    const res = await app.fetch(
      new Request('http://localhost/api/users/me/privacy', {
        method: 'PUT',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          isPrivate: false,
          pendingAction: 'approve_all',
        }),
      }),
      {
        DB: tracingDb,
        USER_REALTIME: realtime.namespace,
      } as AppEnv['Bindings'],
      executionCtx,
    );

    inBackgroundPhase = true;
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      isPrivate: boolean;
      approvedCount: number;
      pendingFollowRequestsCount: number;
      followersCount: number;
    };
    assert.equal(body.ok, true);
    assert.equal(body.isPrivate, false);
    assert.equal(body.approvedCount, 210);
    assert.equal(body.pendingFollowRequestsCount, 0);
    assert.equal(body.followersCount, 210);

    // Every follow_requests SELECT in approve_all must have LIMIT (no unbounded scan)
    const followReqSelects = syncTrace.calls
      .flatMap((call) => call.statements)
      .filter((stmt) =>
        /SELECT\s+fr\.requester_id[\s\S]*FROM\s+follow_requests/i.test(
          stmt.sql,
        ),
      );
    assert.equal(
      followReqSelects.length,
      Math.ceil(210 / PRIVACY_APPROVE_ALL_CHUNK_SIZE),
      'Expected exactly 5 chunked follow_requests reads for 210 requests',
    );
    for (const stmt of followReqSelects) {
      assert.match(stmt.sql, /\bLIMIT\s+\?/i);
    }

    // Every DB.batch in sync phase must stay within chunk size + 2 statements
    const maxSyncBatchSize = Math.max(
      ...syncTrace.calls
        .filter((call) => call.kind === 'batch')
        .map((call) => call.statements.length),
    );
    assert.ok(
      maxSyncBatchSize <= PRIVACY_APPROVE_ALL_CHUNK_SIZE + 2,
      `Expected max sync DB.batch size <= ${PRIVACY_APPROVE_ALL_CHUNK_SIZE + 2}, got ${maxSyncBatchSize}`,
    );

    await flush();

    // Background D1 round-trips for 210 notifications (5 chunks * 3 + 1 actor + 2 owner unread = 18) vs 630-840 legacy
    assert.ok(
      bgTrace.roundTrips <= 25,
      `Expected background D1 round-trips <= 25 for 210 approvals, got ${bgTrace.roundTrips}`,
    );
    // Bounded DO push concurrency (<= 10 for batch + 1 concurrent owner notification:read = <= 11)
    assert.ok(
      realtime.getMaxInFlight() <=
        DEFAULT_BATCH_NOTIFICATION_PUSH_CONCURRENCY + 1,
      `Expected bounded DO push concurrency, got ${realtime.getMaxInFlight()}`,
    );

    const approvedPushCount = realtime.pushedEvents.filter(
      (e) => e.payload.type === 'notification:new',
    ).length;
    assert.equal(approvedPushCount, 210);
    assert.ok(
      realtime.pushedEvents.some(
        (e) =>
          e.userId === ownerId &&
          e.payload.type === 'notification:read' &&
          e.payload.category === 'follow_request',
      ),
      'Owner should receive notification:read for follow_request category',
    );

    const persistedNotifs = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE actor_id = ? AND type = 'follow' AND content_preview = '通过了你的关注申请'`,
      )
      .bind(ownerId)
      .first<{ cnt: number }>();
    assert.equal(Number(persistedNotifs?.cnt ?? 0), 210);

    const ownerFollowersCount = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(ownerId)
      .first<{ followers_count: number }>();
    assert.equal(Number(ownerFollowersCount?.followers_count ?? 0), 210);
  });

  it('skips unread-by-type aggregation in createOrUpdateNotificationsMultiBatch when realtimeBudget is exhausted', async () => {
    const actor1 = uid('mb_rt_actor1');
    const actor2 = uid('mb_rt_actor2');
    const rec1 = uid('mb_rt_rec1');
    const rec2 = uid('mb_rt_rec2');
    const rec3 = uid('mb_rt_rec3');

    await seedUsersBulk([
      { id: actor1, nickname: 'MbRtActor1' },
      { id: actor2, nickname: 'MbRtActor2' },
      { id: rec1, nickname: 'MbRtRec1' },
      { id: rec2, nickname: 'MbRtRec2' },
      { id: rec3, nickname: 'MbRtRec3' },
    ]);

    // Case 1: shared realtimeBudget exhausted (0 remaining) -> skips RT 4 unread-by-type D1 batch completely
    const exhaustedTrace = createTrace();
    const tracingDbExhausted = createTracingD1(db, () => exhaustedTrace);
    const realtimeExhausted = createMockRealtimeTracker();
    const sharedExhaustedBudget = new RealtimePushBudget({
      scope: 'multi-batch-exhausted',
      maxSubrequests: 0,
    });

    const exhaustedOutcomes = await createOrUpdateNotificationsMultiBatch(
      { DB: tracingDbExhausted, USER_REALTIME: realtimeExhausted.namespace },
      [
        {
          actorId: actor1,
          recipientIds: [rec1, rec2],
          type: 'follow',
          contentPreview: '关注了你',
        },
      ],
      { realtimeBudget: sharedExhaustedBudget },
    );

    assert.equal(exhaustedOutcomes.length, 1);
    assert.equal(exhaustedOutcomes[0].ok, true);
    if (exhaustedOutcomes[0].ok) {
      assert.equal(exhaustedOutcomes[0].result.insertedCount, 2);
      assert.equal(exhaustedOutcomes[0].result.pushedCount, 0);
    }
    assert.equal(exhaustedTrace.roundTrips, 3);
    const exhaustedUnreadQueries = exhaustedTrace.calls
      .flatMap((c) => c.statements)
      .filter((s) => /GROUP\s+BY\s+n\.type/i.test(s.sql));
    assert.equal(exhaustedUnreadQueries.length, 0);
    assert.equal(realtimeExhausted.pushedEvents.length, 0);
    assert.equal(sharedExhaustedBudget.getStats().skippedBudgetExhausted, 2);

    // Case 2: mixed per-item budgets in the same chunk -> only non-exhausted item runs unread-by-type query
    const mixedTrace = createTrace();
    const tracingDbMixed = createTracingD1(db, () => mixedTrace);
    const realtimeMixed = createMockRealtimeTracker();
    const item1ExhaustedBudget = new RealtimePushBudget({
      scope: 'item1-exhausted',
      maxSubrequests: 0,
    });
    const item2LiveBudget = new RealtimePushBudget({
      scope: 'item2-live',
      maxSubrequests: 5,
    });

    const mixedOutcomes = await createOrUpdateNotificationsMultiBatch(
      { DB: tracingDbMixed, USER_REALTIME: realtimeMixed.namespace },
      [
        {
          actorId: actor1,
          recipientIds: [rec3],
          type: 'follow',
          contentPreview: '关注了你',
          realtimeBudget: item1ExhaustedBudget,
        },
        {
          actorId: actor2,
          recipientIds: [rec3],
          type: 'follow',
          contentPreview: '也关注了你',
          realtimeBudget: item2LiveBudget,
        },
      ],
      { itemChunkSize: 10 },
    );

    assert.equal(mixedOutcomes.length, 2);
    assert.equal(mixedOutcomes[0].ok, true);
    assert.equal(mixedOutcomes[1].ok, true);
    if (mixedOutcomes[0].ok && mixedOutcomes[1].ok) {
      assert.equal(mixedOutcomes[0].result.insertedCount, 1);
      assert.equal(mixedOutcomes[0].result.pushedCount, 0);
      assert.equal(mixedOutcomes[1].result.insertedCount, 1);
      assert.equal(mixedOutcomes[1].result.pushedCount, 1);
    }
    const mixedUnreadQueries = mixedTrace.calls
      .flatMap((c) => c.statements)
      .filter((s) => /GROUP\s+BY\s+n\.type/i.test(s.sql));
    assert.equal(
      mixedUnreadQueries.length,
      1,
      'Only the non-exhausted item target should issue an unread-by-type query',
    );
    assert.equal(item1ExhaustedBudget.getStats().skippedBudgetExhausted, 1);
    assert.equal(realtimeMixed.pushedEvents.length, 1);
    assert.equal(realtimeMixed.pushedEvents[0].userId, rec3);
  });

  it('produces identical counters between createOrUpdateNotificationsBatch and createOrUpdateNotificationsMultiBatch', async () => {
    const setupScenario = async (tag: string) => {
      const actorId = uid(`ctr_${tag}_actor`);
      const normalId = uid(`ctr_${tag}_normal`);
      const dedupId = uid(`ctr_${tag}_dedup`);
      const blockedId = uid(`ctr_${tag}_blocked`);
      const filteredId = uid(`ctr_${tag}_filtered`);
      const mutedWordId = uid(`ctr_${tag}_muted_word`);

      await seedUsersBulk([
        { id: actorId, nickname: `CtrActor_${tag}` },
        { id: normalId, nickname: `CtrNormal_${tag}` },
        { id: dedupId, nickname: `CtrDedup_${tag}` },
        { id: blockedId, nickname: `CtrBlocked_${tag}` },
        { id: filteredId, nickname: `CtrFiltered_${tag}` },
        { id: mutedWordId, nickname: `CtrMutedWord_${tag}` },
      ]);

      const nowIso = new Date().toISOString();
      await db.batch([
        db
          .prepare(
            `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
             VALUES (?, ?, ?, 'follow', NULL, NULL, '旧关注', 0, ?, NULL)`,
          )
          .bind(
            `notif_ctr_${tag}_${crypto.randomUUID()}`,
            dedupId,
            actorId,
            nowIso,
          ),
        db
          .prepare(
            'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
          )
          .bind(blockedId, actorId, nowIso),
        db
          .prepare(
            `INSERT INTO user_notification_preferences
               (user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at)
             VALUES (?, 1, 1, 1, 1, 1, 1, 0, 'filter', 'accept', 'accept', 'accept', ?)`,
          )
          .bind(filteredId, nowIso),
        db
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
             VALUES (?, ?, '关注了你', 'content', 'all', 1, NULL, ?)`,
          )
          .bind(`mw_ctr_${tag}_${crypto.randomUUID()}`, mutedWordId, nowIso),
      ]);

      return {
        actorId,
        recipientIds: [
          actorId, // self-skip
          normalId,
          normalId, // duplicate skip
          dedupId,
          blockedId,
          filteredId,
          mutedWordId,
        ],
      };
    };

    const singleScenario = await setupScenario('single');
    const multiScenario = await setupScenario('multi');
    const realtimeSingle = createMockRealtimeTracker();
    const realtimeMulti = createMockRealtimeTracker();

    const singleRes = await createOrUpdateNotificationsBatch(
      { DB: db, USER_REALTIME: realtimeSingle.namespace },
      {
        actorId: singleScenario.actorId,
        recipientIds: singleScenario.recipientIds,
        type: 'follow',
        contentPreview: '关注了你',
      },
    );

    const multiOutcomes = await createOrUpdateNotificationsMultiBatch(
      { DB: db, USER_REALTIME: realtimeMulti.namespace },
      [
        {
          actorId: multiScenario.actorId,
          recipientIds: multiScenario.recipientIds,
          type: 'follow',
          contentPreview: '关注了你',
        },
      ],
    );

    assert.equal(multiOutcomes.length, 1);
    assert.equal(multiOutcomes[0].ok, true);
    if (multiOutcomes[0].ok) {
      assert.deepEqual(multiOutcomes[0].result, singleRes);
    }
    assert.equal(
      realtimeMulti.pushedEvents.length,
      realtimeSingle.pushedEvents.length,
    );
  });
});
