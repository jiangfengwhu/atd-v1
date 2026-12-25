import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { getPlatformProxy } from 'wrangler';
import {
  createDebouncedTask,
  resolveIncomingNotificationUnreadCount,
  shouldSyncNotificationUnread,
} from '../client/src/lib/realtime-unread-sync';
import { fanOutNewPostNotifications } from '../src/lib/post-subscriptions';
import { RealtimePushBudget, resolveOnlineUserIds } from '../src/lib/realtime';
import { runScheduledPostsBatch } from '../src/lib/scheduled-posts';
import {
  DEFAULT_ONLINE_PRESENCE_TTL_MS,
  type HubWebSocketLike,
  PRESENCE_REGISTRY_DO_NAME,
  RealtimePresenceStore,
  UserRealtimeHubController,
} from '../src/realtime/presence';
import type { Bindings } from '../src/types';

class FakeHubSocket implements HubWebSocketLike {
  readonly sent: string[] = [];
  closed = false;
  closeCode?: number;
  closeReason?: string;

  send(message: string): void {
    if (this.closed) {
      throw new Error('Socket is closed');
    }
    this.sent.push(message);
  }

  close(code?: number, reason?: string): void {
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
  }
}

interface InstrumentedRealtimeHarness {
  namespace: DurableObjectNamespace;
  presenceHub: UserRealtimeHubController;
  pushRequests: Array<{ userId: string; payload: unknown }>;
  presenceRequests: Array<{ pathname: string; method: string }>;
  totalDoFetches: () => number;
  connectUser: (userId: string) => Promise<{
    socket: FakeHubSocket;
    hub: UserRealtimeHubController;
  }>;
  closeSocket: (userId: string, socket: FakeHubSocket) => Promise<void>;
  sendHeartbeat: (
    userId: string,
    socket: FakeHubSocket,
    frame?: string,
  ) => Promise<void>;
  setNowMs: (ms: number) => void;
  resetCounters: () => void;
}

function createRealtimeHarness(
  initialNowMs: number,
): InstrumentedRealtimeHarness {
  let currentNowMs = initialNowMs;
  const pushRequests: Array<{ userId: string; payload: unknown }> = [];
  const presenceRequests: Array<{ pathname: string; method: string }> = [];
  const userHubs = new Map<
    string,
    {
      hub: UserRealtimeHubController;
      sockets: Map<FakeHubSocket, string[]>;
      pending: Promise<unknown>[];
    }
  >();

  const presenceStorageMap = new Map<string, unknown>();
  const presenceHub = new UserRealtimeHubController(
    {
      storage: {
        async get<T>(key: string) {
          return presenceStorageMap.get(key) as T | undefined;
        },
        async put<T>(key: string, value: T) {
          presenceStorageMap.set(key, value);
        },
      },
      getWebSockets: () => [],
      acceptWebSocket: () => {},
    },
    {},
    { nowFn: () => currentNowMs },
  );

  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const targetId = (id as unknown as { name: string }).name;
      return {
        async fetch(input: RequestInfo | URL, init?: RequestInit) {
          const urlStr = typeof input === 'string' ? input : input.toString();
          const url = new URL(urlStr);
          if (targetId === PRESENCE_REGISTRY_DO_NAME) {
            presenceRequests.push({
              pathname: url.pathname,
              method: init?.method ?? 'GET',
            });
            return presenceHub.fetch(new Request(urlStr, init));
          }
          const bodyText =
            typeof init?.body === 'string' ? init.body : undefined;
          pushRequests.push({
            userId: targetId,
            payload: bodyText ? JSON.parse(bodyText) : null,
          });
          const entry = userHubs.get(targetId);
          if (entry) {
            const res = await entry.hub.fetch(new Request(urlStr, init));
            await Promise.all(entry.pending.splice(0));
            return res;
          }
          return new Response(JSON.stringify({ ok: true, delivered: 1 }), {
            status: 200,
          });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  function getOrCreateUserHub(userId: string) {
    let entry = userHubs.get(userId);
    if (!entry) {
      const sockets = new Map<FakeHubSocket, string[]>();
      const pending: Promise<unknown>[] = [];
      const hub = new UserRealtimeHubController(
        {
          getWebSockets: (tag?: string) => {
            const out: HubWebSocketLike[] = [];
            for (const [sock, tags] of sockets.entries()) {
              if (sock.closed) continue;
              if (!tag || tags.includes(tag)) {
                out.push(sock);
              }
            }
            return out;
          },
          getTags: (ws: HubWebSocketLike) =>
            sockets.get(ws as FakeHubSocket) ?? [],
          acceptWebSocket: (ws: HubWebSocketLike, tags?: string[]) => {
            sockets.set(ws as FakeHubSocket, tags ?? []);
          },
          waitUntil: (promise: Promise<unknown>) => {
            pending.push(promise);
          },
        },
        { USER_REALTIME: namespace },
        {
          nowFn: () => currentNowMs,
          createPair: () => ({
            client: new FakeHubSocket(),
            server: new FakeHubSocket(),
          }),
        },
      );
      entry = { hub, sockets, pending };
      userHubs.set(userId, entry);
    }
    return entry;
  }

  return {
    namespace,
    presenceHub,
    pushRequests,
    presenceRequests,
    totalDoFetches: () => pushRequests.length + presenceRequests.length,
    async connectUser(userId: string) {
      const entry = getOrCreateUserHub(userId);
      const beforeSockets = new Set(entry.sockets.keys());
      await entry.hub.fetch(
        new Request(
          `https://realtime.internal/connect?userId=${encodeURIComponent(userId)}`,
          { headers: { upgrade: 'websocket' } },
        ),
      );
      await Promise.all(entry.pending.splice(0));
      let connectedSocket: FakeHubSocket | undefined;
      for (const sock of entry.sockets.keys()) {
        if (!beforeSockets.has(sock)) {
          connectedSocket = sock;
          break;
        }
      }
      assert.ok(connectedSocket, 'Expected a connected server socket');
      return { socket: connectedSocket, hub: entry.hub };
    },
    async closeSocket(userId: string, socket: FakeHubSocket) {
      const entry = userHubs.get(userId);
      assert.ok(entry, 'Expected user hub to exist');
      await entry.hub.webSocketClose(socket, 1000, 'Tab closed', true);
      entry.sockets.delete(socket);
      await Promise.all(entry.pending.splice(0));
    },
    async sendHeartbeat(userId: string, socket: FakeHubSocket, frame = 'ping') {
      const entry = userHubs.get(userId);
      assert.ok(entry, 'Expected user hub to exist');
      await entry.hub.webSocketMessage(socket, frame);
      await Promise.all(entry.pending.splice(0));
    },
    setNowMs(ms: number) {
      currentNowMs = ms;
    },
    resetCounters() {
      pushRequests.length = 0;
      presenceRequests.length = 0;
    },
  };
}

function createSqlSpyDb(db: D1Database) {
  const executedSql: string[] = [];
  const wrapped = {
    prepare(sql: string) {
      executedSql.push(sql);
      const stmt = db.prepare(sql);
      return stmt;
    },
    batch<T = unknown>(statements: D1PreparedStatement[]) {
      return db.batch<T>(statements);
    },
    exec(sql: string) {
      executedSql.push(sql);
      return db.exec(sql);
    },
    dump() {
      return db.dump();
    },
  } as unknown as D1Database;
  return { db: wrapped, executedSql };
}

describe('UserRealtimeHub presence lifecycle & batch resolution', () => {
  it('tracks multi-tab connect, heartbeat renewal, close cleanup, and TTL expiration', async () => {
    const t0 = Date.parse('2026-07-01T00:00:00.000Z');
    const harness = createRealtimeHarness(t0);

    // Connect two tabs for userA, one tab for userB
    const tab1 = await harness.connectUser('userA');
    const tab2 = await harness.connectUser('userA');
    const tabB = await harness.connectUser('userB');
    harness.resetCounters();

    // Both userA and userB are online
    let resolved = await resolveOnlineUserIds(
      { USER_REALTIME: harness.namespace },
      ['userA', 'userB', 'userOffline'],
      { nowMs: t0 + 10_000 },
    );
    assert.deepEqual(Array.from(resolved.onlineUserIds).sort(), [
      'userA',
      'userB',
    ]);

    // Closing only 1 of 2 tabs keeps userA online
    await harness.closeSocket('userA', tab1.socket);
    resolved = await resolveOnlineUserIds(
      { USER_REALTIME: harness.namespace },
      ['userA', 'userB'],
      { nowMs: t0 + 20_000 },
    );
    assert.deepEqual(Array.from(resolved.onlineUserIds).sort(), [
      'userA',
      'userB',
    ]);

    // Closing the last tab immediately marks userA offline
    await harness.closeSocket('userA', tab2.socket);
    resolved = await resolveOnlineUserIds(
      { USER_REALTIME: harness.namespace },
      ['userA', 'userB'],
      { nowMs: t0 + 25_000 },
    );
    assert.deepEqual(Array.from(resolved.onlineUserIds), ['userB']);

    // Heartbeat refreshes userB's TTL past initial expiry
    const tHeartbeat = t0 + 90_000;
    harness.setNowMs(tHeartbeat);
    await harness.sendHeartbeat('userB', tabB.socket, 'ping');
    assert.equal(tabB.socket.sent[tabB.socket.sent.length - 1], 'pong');

    // Past initial t0 + TTL, userB is still online because of heartbeat
    resolved = await resolveOnlineUserIds(
      { USER_REALTIME: harness.namespace },
      ['userB'],
      { nowMs: t0 + DEFAULT_ONLINE_PRESENCE_TTL_MS + 10_000 },
    );
    assert.deepEqual(Array.from(resolved.onlineUserIds), ['userB']);

    // Past heartbeat + TTL, userB expires and is no longer online
    resolved = await resolveOnlineUserIds(
      { USER_REALTIME: harness.namespace },
      ['userB'],
      { nowMs: tHeartbeat + DEFAULT_ONLINE_PRESENCE_TTL_MS + 1 },
    );
    assert.deepEqual(Array.from(resolved.onlineUserIds), []);
  });

  it('falls back to batch POST /presence/query when snapshot is truncated', async () => {
    const store = new RealtimePresenceStore();
    const nowMs = Date.parse('2026-07-01T00:00:00.000Z');
    await store.markOnline('u1', { nowMs });
    await store.markOnline('u2', { nowMs });
    await store.markOnline('u3', { nowMs });

    const truncatedSnap = await store.getSnapshot(nowMs, 2);
    assert.equal(truncatedSnap.truncated, true);
    assert.equal(truncatedSnap.total, 3);

    const calledPaths: string[] = [];
    const namespace = {
      idFromName: (name: string) =>
        ({ name }) as unknown as ReturnType<
          DurableObjectNamespace['idFromName']
        >,
      get: () =>
        ({
          async fetch(input: RequestInfo | URL, init?: RequestInit) {
            const url = new URL(
              typeof input === 'string' ? input : input.toString(),
            );
            calledPaths.push(url.pathname);
            if (url.pathname === '/presence/snapshot') {
              return Response.json({
                ok: true,
                truncated: true,
                onlineUserIds: [],
                total: 3,
              });
            }
            if (url.pathname === '/presence/query') {
              const body = JSON.parse(String(init?.body ?? '{}')) as {
                userIds: string[];
              };
              const online = await store.filterOnline(body.userIds, nowMs);
              return Response.json({ ok: true, onlineUserIds: online });
            }
            return new Response('Not found', { status: 404 });
          },
        }) as unknown as ReturnType<DurableObjectNamespace['get']>,
    } as unknown as DurableObjectNamespace;

    const budget = new RealtimePushBudget({
      scope: 'test-truncated',
      maxSubrequests: 10,
    });
    const res = await resolveOnlineUserIds(
      { USER_REALTIME: namespace },
      ['u1', 'u3', 'u_offline'],
      { budget, nowMs },
    );
    assert.deepEqual(Array.from(res.onlineUserIds).sort(), ['u1', 'u3']);
    assert.deepEqual(calledPaths, ['/presence/snapshot', '/presence/query']);
    assert.equal(budget.getStats().presenceLookupSubrequests, 2);
  });
});

describe('Presence-gated post subscription fan-out and scheduled batch push budget', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;
  const prefix = `pgrb_${Date.now()}`;
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdScheduledIds: string[] = [];
  const nowIso = '2026-07-01T12:00:00.000Z';
  const nowMs = Date.parse(nowIso);

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;
  });

  after(async () => {
    // Clean up in chunks of 50 to respect SQLite bind limits
    const deleteChunked = async (
      ids: string[],
      buildSql: (ph: string) => string,
      repeat = 1,
    ) => {
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        const ph = chunk.map(() => '?').join(', ');
        const binds: string[] = [];
        for (let r = 0; r < repeat; r += 1) {
          binds.push(...chunk);
        }
        await db
          .prepare(buildSql(ph))
          .bind(...binds)
          .run();
      }
    };

    await deleteChunked(
      createdUserIds,
      (ph) =>
        `DELETE FROM notifications WHERE recipient_id IN (${ph}) OR actor_id IN (${ph})`,
      2,
    );
    await deleteChunked(
      createdScheduledIds,
      (ph) => `DELETE FROM scheduled_posts WHERE id IN (${ph})`,
    );
    await deleteChunked(
      createdUserIds,
      (ph) =>
        `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
      2,
    );
    await deleteChunked(
      createdPostIds,
      (ph) => `DELETE FROM posts WHERE id IN (${ph})`,
    );
    await deleteChunked(
      createdUserIds,
      (ph) => `DELETE FROM posts WHERE author_id IN (${ph})`,
    );
    await deleteChunked(
      createdUserIds,
      (ph) => `DELETE FROM users WHERE id IN (${ph})`,
    );
    await disposeProxy();
  });

  async function seedUsers(userIds: string[]) {
    for (let i = 0; i < userIds.length; i += 50) {
      const chunk = userIds.slice(i, i + 50);
      await db.batch(
        chunk.map((uid) =>
          db
            .prepare(
              `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, post_subscription_policy, created_at, updated_at)
               VALUES (?, ?, ?, ?, 'seed', 'active', 0, 'followers', ?, ?)`,
            )
            .bind(
              uid,
              `${uid}@example.com`,
              `N_${uid.slice(-12)}`,
              `n_${uid.slice(-12)}`.toLowerCase(),
              nowIso,
              nowIso,
            ),
        ),
      );
      createdUserIds.push(...chunk);
    }
  }

  async function seedSubscriptions(authorId: string, subscriberIds: string[]) {
    for (let i = 0; i < subscriberIds.length; i += 50) {
      const chunk = subscriberIds.slice(i, i + 50);
      await db.batch(
        chunk.map((sid) =>
          db
            .prepare(
              `INSERT INTO user_follows (follower_id, following_id, created_at, notify_on_post)
               VALUES (?, ?, ?, 1)`,
            )
            .bind(sid, authorId, nowIso),
        ),
      );
    }
  }

  it('persists all 500 notifications with 0 subscriber DO pushes and 0 unread aggregation queries when all 500 subscribers are offline, and pushes only to 20 online users', async () => {
    const authorId = `${prefix}_author500`;
    const subscriberIds = Array.from(
      { length: 500 },
      (_, idx) => `${prefix}_s500_${String(idx).padStart(3, '0')}`,
    );
    await seedUsers([authorId, ...subscriberIds]);
    await seedSubscriptions(authorId, subscriberIds);

    const postOfflineId = `${prefix}_post_all_offline`;
    const postMixedId = `${prefix}_post_20_online`;
    createdPostIds.push(postOfflineId, postMixedId);
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'All offline post', '', 'public', ?, ?)`,
        )
        .bind(postOfflineId, authorId, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'Mixed online post', '', 'public', ?, ?)`,
        )
        .bind(postMixedId, authorId, nowIso, nowIso),
    ]);

    // Case A: All 500 subscribers offline
    const harness = createRealtimeHarness(nowMs);
    const spyAllOffline = createSqlSpyDb(db);
    const offlineRes = await fanOutNewPostNotifications(
      { DB: spyAllOffline.db, USER_REALTIME: harness.namespace },
      {
        authorId,
        postId: postOfflineId,
        content: 'All offline post',
        nowIso,
        nowMs,
      },
    );

    assert.equal(offlineRes.notifiedCount, 500);
    assert.equal(offlineRes.batchesProcessed, 10);
    assert.equal(offlineRes.realtimePushedCount, 0);
    assert.equal(offlineRes.realtimeSkippedOfflineCount, 500);
    assert.equal(offlineRes.realtimeSkippedBudgetCount, 0);
    // 0 per-subscriber DO /push subrequests
    assert.equal(harness.pushRequests.length, 0);
    // Only 1 cached presence snapshot lookup across all 10 batches
    assert.equal(harness.presenceRequests.length, 1);

    // Verify 0 unread-by-type aggregation queries and merged author+post metadata query
    const unreadAggQueries = spyAllOffline.executedSql.filter((sql) =>
      sql.includes('GROUP BY n.type'),
    );
    assert.equal(unreadAggQueries.length, 0);
    const mergedMetaQueries = spyAllOffline.executedSql.filter(
      (sql) =>
        sql.includes('FROM users u') &&
        sql.includes('LEFT JOIN posts p ON p.id = ?'),
    );
    assert.equal(mergedMetaQueries.length, 1);

    const persistedOffline = await db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND type = 'new_post'",
      )
      .bind(postOfflineId)
      .first<{ cnt: number }>();
    assert.equal(Number(persistedOffline?.cnt ?? 0), 500);

    // Case B: 20 of 500 subscribers online
    const onlineIds = subscriberIds.slice(0, 20);
    for (const uid of onlineIds) {
      await harness.connectUser(uid);
    }
    harness.resetCounters();

    const spyMixed = createSqlSpyDb(db);
    const mixedRes = await fanOutNewPostNotifications(
      { DB: spyMixed.db, USER_REALTIME: harness.namespace },
      {
        authorId,
        postId: postMixedId,
        content: 'Mixed online post',
        nowIso,
        nowMs,
      },
    );

    assert.equal(mixedRes.notifiedCount, 500);
    assert.equal(mixedRes.realtimePushedCount, 20);
    assert.equal(mixedRes.realtimeSkippedOfflineCount, 480);
    assert.equal(harness.pushRequests.length, 20);
    assert.deepEqual(
      harness.pushRequests.map((r) => r.userId).sort(),
      [...onlineIds].sort(),
    );
    for (const push of harness.pushRequests) {
      const payload = push.payload as {
        type: string;
        unreadCount?: number;
        unreadDelta?: number;
        syncUnread?: boolean;
      };
      assert.equal(payload.type, 'notification:new');
      assert.equal(payload.unreadCount, undefined);
      assert.equal(payload.unreadDelta, 1);
      assert.equal(payload.syncUnread, true);
    }
    assert.equal(
      spyMixed.executedSql.filter((sql) => sql.includes('GROUP BY n.type'))
        .length,
      0,
    );
  });

  it('stops pushing to a subscriber after closing all tabs or exceeding presence expiry window', async () => {
    const authorId = `${prefix}_author_exp`;
    const subId = `${prefix}_sub_exp`;
    await seedUsers([authorId, subId]);
    await seedSubscriptions(authorId, [subId]);

    const p1 = `${prefix}_exp_p1`;
    const p2 = `${prefix}_exp_p2`;
    const p3 = `${prefix}_exp_p3`;
    createdPostIds.push(p1, p2, p3);
    await db.batch(
      [p1, p2, p3].map((pid) =>
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
             VALUES (?, ?, 'Expiry test', '', 'public', ?, ?)`,
          )
          .bind(pid, authorId, nowIso, nowIso),
      ),
    );

    const harness = createRealtimeHarness(nowMs);
    const conn1 = await harness.connectUser(subId);
    harness.resetCounters();

    // Online -> receives push
    const r1 = await fanOutNewPostNotifications(
      { DB: harness.namespace ? db : db, USER_REALTIME: harness.namespace },
      { authorId, postId: p1, content: 'Expiry test', nowIso, nowMs },
    );
    assert.equal(r1.notifiedCount, 1);
    assert.equal(r1.realtimePushedCount, 1);
    assert.equal(harness.pushRequests.length, 1);

    // Close all tabs -> offline -> 0 pushes, notification still persisted
    await harness.closeSocket(subId, conn1.socket);
    harness.resetCounters();
    const r2 = await fanOutNewPostNotifications(
      { DB: db, USER_REALTIME: harness.namespace },
      {
        authorId,
        postId: p2,
        content: 'Expiry test',
        nowIso,
        nowMs: nowMs + 1_000,
      },
    );
    assert.equal(r2.notifiedCount, 1);
    assert.equal(r2.realtimePushedCount, 0);
    assert.equal(harness.pushRequests.length, 0);

    // Reconnect, then advance clock past TTL window -> expired -> 0 pushes
    await harness.connectUser(subId);
    harness.resetCounters();
    const expiredMs = nowMs + DEFAULT_ONLINE_PRESENCE_TTL_MS + 5_000;
    harness.setNowMs(expiredMs);
    const r3 = await fanOutNewPostNotifications(
      { DB: db, USER_REALTIME: harness.namespace },
      {
        authorId,
        postId: p3,
        content: 'Expiry test',
        nowIso,
        nowMs: expiredMs,
      },
    );
    assert.equal(r3.notifiedCount, 1);
    assert.equal(r3.realtimePushedCount, 0);
    assert.equal(harness.pushRequests.length, 0);
  });

  it('enforces shared realtime push budget across 10 scheduled posts in runScheduledPostsBatch with safe degradation and structured logs', async () => {
    const authorIds = Array.from(
      { length: 10 },
      (_, i) => `${prefix}_cron_a${i}`,
    );
    const subIds = Array.from({ length: 15 }, (_, i) => `${prefix}_cron_s${i}`);
    await seedUsers([...authorIds, ...subIds]);

    // Every one of the 10 authors has all 15 online subscribers -> 150 total notifications
    for (const aid of authorIds) {
      await seedSubscriptions(aid, subIds);
    }

    const harness = createRealtimeHarness(nowMs);
    for (const sid of subIds) {
      await harness.connectUser(sid);
    }
    harness.resetCounters();

    const scheduledAt = new Date(nowMs - 60_000).toISOString();
    await db.batch(
      authorIds.map((aid, idx) => {
        const spId = `${prefix}_sp_${idx}`;
        createdScheduledIds.push(spId);
        return db
          .prepare(
            `INSERT INTO scheduled_posts (id, author_id, content, image_url, images_json, tags_json, content_warning, is_sensitive, quoted_post_id, reply_policy, quote_policy, visibility, poll_json, scheduled_at, status, error_message, retry_count, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', '[]', '', 0, NULL, 'everyone', 'everyone', 'public', NULL, ?, 'pending', '', 0, ?, ?)`,
          )
          .bind(
            spId,
            aid,
            `Scheduled post #${idx}`,
            scheduledAt,
            scheduledAt,
            scheduledAt,
          );
      }),
    );

    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(' '));
    };

    try {
      const sharedBudget = new RealtimePushBudget({
        scope: 'test-scheduled-batch',
        maxSubrequests: 25,
      });
      const env = {
        DB: db,
        USER_REALTIME: harness.namespace,
      } as unknown as Bindings;

      const batchRes = await runScheduledPostsBatch(env, {
        now: new Date(nowMs),
        limit: 10,
        realtimeBudget: sharedBudget,
      });

      assert.equal(batchRes.published, 10);
      assert.equal(batchRes.failed, 0);
      assert.equal(batchRes.publishedPostIds.length, 10);

      // All 10 * 15 = 150 notifications MUST be persisted in DB despite budget cap
      const ph = batchRes.publishedPostIds.map(() => '?').join(', ');
      const persisted = await db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM notifications WHERE post_id IN (${ph}) AND type = 'new_post'`,
        )
        .bind(...batchRes.publishedPostIds)
        .first<{ cnt: number }>();
      assert.equal(Number(persisted?.cnt ?? 0), 150);

      // Total DO subrequests (1 presence snapshot + pushes) strictly <= 25
      assert.ok(
        harness.totalDoFetches() <= 25,
        `Expected total DO fetches <= 25, got ${harness.totalDoFetches()}`,
      );
      assert.equal(harness.presenceRequests.length, 1);
      assert.equal(harness.pushRequests.length, 24);

      const stats = sharedBudget.getStats();
      assert.equal(stats.usedSubrequests, 25);
      assert.equal(stats.pushSucceeded, 24);
      assert.equal(stats.skippedBudgetExhausted, 126);

      // Verify structured observability degradation log was emitted
      const hasDegradedLog = warnings.some((w) =>
        w.includes('scheduled_posts_batch_realtime_degraded'),
      );
      assert.ok(
        hasDegradedLog,
        'Expected structured scheduled_posts_batch_realtime_degraded log',
      );
    } finally {
      console.warn = origWarn;
    }
  });
});

describe('Client lightweight notification:new compatibility and debounced unread sync', () => {
  it('handles full and lightweight payloads without NaN or unread count regression', () => {
    // Full legacy payload sets exact count
    assert.equal(
      resolveIncomingNotificationUnreadCount(3, { unreadCount: 7 }),
      7,
    );
    assert.equal(shouldSyncNotificationUnread({ unreadCount: 7 }), false);

    // Lightweight fan-out payload increments optimistically and requests sync
    assert.equal(
      resolveIncomingNotificationUnreadCount(3, {
        unreadDelta: 1,
        syncUnread: true,
      }),
      4,
    );
    assert.equal(
      shouldSyncNotificationUnread({ unreadDelta: 1, syncUnread: true }),
      true,
    );

    // Partial/empty payload defaults safely to +1 and never produces NaN
    assert.equal(resolveIncomingNotificationUnreadCount(5, {}), 6);
    assert.equal(resolveIncomingNotificationUnreadCount(Number.NaN, {}), 1);
    assert.equal(shouldSyncNotificationUnread({}), true);
  });

  it('coalesces rapid lightweight notification:new events into a single debounced sync call', () => {
    let syncCalls = 0;
    let scheduledFn: (() => void) | null = null;
    let nextId = 1;
    const clearedIds: number[] = [];

    const debounced = createDebouncedTask(
      () => {
        syncCalls += 1;
      },
      600,
      {
        setTimeout: (fn) => {
          scheduledFn = fn;
          return nextId++ as unknown as ReturnType<typeof setTimeout>;
        },
        clearTimeout: (id) => {
          clearedIds.push(id as unknown as number);
          scheduledFn = null;
        },
      },
    );

    // Simulate 5 rapid lightweight notification:new events
    for (let i = 0; i < 5; i += 1) {
      debounced.schedule();
    }
    assert.equal(syncCalls, 0);
    assert.equal(clearedIds.length, 4);
    assert.ok(scheduledFn !== null);

    // Fire the single coalesced timer
    (scheduledFn as () => void)();
    assert.equal(syncCalls, 1);

    // Cancel prevents a pending sync from firing (e.g., on notification:read or unmount)
    debounced.schedule();
    debounced.cancel();
    assert.equal(scheduledFn, null);
    assert.equal(syncCalls, 1);
  });
});
