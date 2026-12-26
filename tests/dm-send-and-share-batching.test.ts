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
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { getDmRequestCount } from '../src/lib/dm-conversation-state';
import type { RealtimeServerEvent } from '../src/lib/realtime';
import {
  buildConversationKey,
  getMessagesUnreadCount,
  messageRoutes,
} from '../src/routes/messages';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);
app.route('/api/posts', postRoutes);

interface D1Stats {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  sqls: string[];
  batchStatementCounts: number[];
}

function createStats(): D1Stats {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    sqls: [],
    batchStatementCounts: [],
  };
}

function createInstrumentedD1(
  rawDb: D1Database,
  getActiveStats: () => D1Stats | null,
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
            const stats = getActiveStats();
            if (stats) {
              stats.roundTrips += 1;
              stats.singleCalls += 1;
              stats.statementsExecuted += 1;
              stats.sqls.push(sql);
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
          const stats = getActiveStats();
          if (stats) {
            stats.roundTrips += 1;
            stats.batchCalls += 1;
            stats.statementsExecuted += statements.length;
            stats.batchStatementCounts.push(statements.length);
          }
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
            };
            if (stats && wrapped.__sql) {
              stats.sqls.push(wrapped.__sql);
            }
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

function createMockRealtimeAndExec(onWaitUntil?: () => void) {
  const pushes: Array<{ userId: string; event: RealtimeServerEvent }> = [];
  const pending: Promise<unknown>[] = [];

  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: { name?: string }) {
      const userId = id.name ?? '';
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          const bodyText = typeof init?.body === 'string' ? init.body : '{}';
          pushes.push({
            userId,
            event: JSON.parse(bodyText) as RealtimeServerEvent,
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      };
    },
  } as unknown as DurableObjectNamespace;

  const execCtx = {
    waitUntil(p: Promise<unknown>) {
      onWaitUntil?.();
      pending.push(p);
    },
    passThroughOnException() {},
  } as unknown as ExecutionContext;

  return {
    namespace,
    pushes,
    pending,
    execCtx,
    async flush() {
      while (pending.length > 0) {
        const batch = pending.splice(0, pending.length);
        await Promise.all(batch);
      }
    },
  };
}

function countSqlMatches(sqls: readonly string[], pattern: RegExp): number {
  return sqls.filter((sql) => pattern.test(sql)).length;
}

describe('DM send & post share-dm D1 batching optimization', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `dmbatch_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const senderId = `${prefix}_sender`;
  const outsiderId = `${prefix}_outsider`;
  const legacyPeerId = `${prefix}_legacy_peer`;
  const strangerPeerId = `${prefix}_stranger_peer`;
  const policyNonePeerId = `${prefix}_policy_none`;
  const blockerPeerId = `${prefix}_blocker`;
  const mutedSenderId = `${prefix}_muted_sender`;
  const extraStrangerId = `${prefix}_extra_stranger`;
  const recipients10 = Array.from(
    { length: 10 },
    (_, idx) => `${prefix}_r${idx + 1}`,
  );

  const allUserIds = [
    authorId,
    senderId,
    outsiderId,
    legacyPeerId,
    strangerPeerId,
    policyNonePeerId,
    blockerPeerId,
    mutedSenderId,
    extraStrangerId,
    ...recipients10,
  ];

  const senderToken = `${prefix}_tok_sender`;
  const outsiderToken = `${prefix}_tok_outsider`;
  const senderCookie = `${USER_SESSION_COOKIE}=${senderToken}`;
  const outsiderCookie = `${USER_SESSION_COOKIE}=${outsiderToken}`;

  const publicPostId = `${prefix}_post_public`;
  const followersPostId = `${prefix}_post_followers`;
  const allPostIds = [publicPostId, followersPostId];

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const futureExp = '2099-01-01T00:00:00.000Z';
    const [senderHash, outsiderHash] = await Promise.all([
      sha256Hex(senderToken),
      sha256Hex(outsiderToken),
    ]);

    const stmts: D1PreparedStatement[] = [];
    for (const uid of allUserIds) {
      const nick = `U_${uid.slice(-10)}`;
      const dmPolicy = uid === policyNonePeerId ? 'none' : 'everyone';
      stmts.push(
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            nick,
            nick.toLowerCase(),
            `seed_${uid}`,
            now,
            now,
          ),
        rawDb
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
             VALUES (?, '', '', ?, ?)`,
          )
          .bind(uid, dmPolicy, now),
      );
    }

    stmts.push(
      rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, last_active_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${prefix}_sess_sender`,
          senderId,
          senderHash,
          futureExp,
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, last_active_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          `${prefix}_sess_outsider`,
          outsiderId,
          outsiderHash,
          futureExp,
          now,
          now,
        ),
      // Sender follows author so sender can view/share followersPostId
      rawDb
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(senderId, authorId, now),
      // recipients10[0] follows sender so DM with recipients10[0] is 'accepted'
      rawDb
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(recipients10[0], senderId, now),
      // Legacy conversation between senderId and legacyPeerId (prior message, NO dm_conversation_states row)
      rawDb
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'Legacy hello', 1, ?)`,
        )
        .bind(
          `${prefix}_legacy_msg`,
          buildConversationKey(senderId, legacyPeerId),
          legacyPeerId,
          senderId,
          now,
        ),
      // Seed edge-case messages for recipients10[0] to test batch count predicate parity:
      // 1) unread from blocked sender (must be excluded)
      rawDb
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(recipients10[0], blockerPeerId, now),
      rawDb
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'From blocked', 0, ?)`,
        )
        .bind(
          `${prefix}_edge_blocked`,
          buildConversationKey(blockerPeerId, recipients10[0]),
          blockerPeerId,
          recipients10[0],
          now,
        ),
      // 2) unread from muted conversation (must be excluded from unread count)
      rawDb
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
           VALUES (?, ?, 'accepted', ?, ?)`,
        )
        .bind(recipients10[0], mutedSenderId, now, now),
      rawDb
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'From muted', 0, ?)`,
        )
        .bind(
          `${prefix}_edge_muted`,
          buildConversationKey(mutedSenderId, recipients10[0]),
          mutedSenderId,
          recipients10[0],
          now,
        ),
      // 3) unread from request conversation (excluded from unread, counted in requestCount)
      rawDb
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
           VALUES (?, ?, 'request', NULL, ?)`,
        )
        .bind(recipients10[0], extraStrangerId, now),
      rawDb
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
           VALUES (?, ?, ?, ?, 'From stranger request', 0, ?)`,
        )
        .bind(
          `${prefix}_edge_req`,
          buildConversationKey(extraStrangerId, recipients10[0]),
          extraStrangerId,
          recipients10[0],
          now,
        ),
      // 4) recalled & deleted unread from author (must be excluded from unread)
      rawDb
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, recalled_at, created_at)
           VALUES (?, ?, ?, ?, 'Recalled', 0, ?, ?)`,
        )
        .bind(
          `${prefix}_edge_recalled`,
          buildConversationKey(authorId, recipients10[0]),
          authorId,
          recipients10[0],
          now,
          now,
        ),
      rawDb
        .prepare(
          `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, deleted_by_receiver, created_at)
           VALUES (?, ?, ?, ?, 'Deleted', 0, 1, ?)`,
        )
        .bind(
          `${prefix}_edge_deleted`,
          buildConversationKey(authorId, recipients10[0]),
          authorId,
          recipients10[0],
          now,
        ),
      // Posts
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'Public share batching test post', '', 'public', ?, ?)`,
        )
        .bind(publicPostId, authorId, now, now),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'Followers-only share batching test post', '', 'followers', ?, ?)`,
        )
        .bind(followersPostId, authorId, now, now),
    );

    await rawDb.batch(stmts);
  });

  after(async () => {
    try {
      const uPh = allUserIds.map(() => '?').join(', ');
      const pPh = allPostIds.map(() => '?').join(', ');
      await rawDb.batch([
        rawDb
          .prepare(
            `DELETE FROM direct_message_post_shares WHERE post_id IN (${pPh})`,
          )
          .bind(...allPostIds),
        rawDb
          .prepare(
            `DELETE FROM direct_messages WHERE sender_id IN (${uPh}) OR receiver_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(
            `DELETE FROM dm_conversation_states WHERE user_id IN (${uPh}) OR peer_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(`DELETE FROM post_metrics WHERE post_id IN (${pPh})`)
          .bind(...allPostIds),
        rawDb
          .prepare(`DELETE FROM posts WHERE id IN (${pPh})`)
          .bind(...allPostIds),
        rawDb
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${uPh}) OR blocked_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${uPh}) OR following_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(`DELETE FROM user_profiles WHERE user_id IN (${uPh})`)
          .bind(...allUserIds),
        rawDb
          .prepare(`DELETE FROM sessions WHERE user_id IN (${uPh})`)
          .bind(...allUserIds),
        rawDb
          .prepare(`DELETE FROM users WHERE id IN (${uPh})`)
          .bind(...allUserIds),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('POST /api/messages/with/:peerId uses 3 main-path RTTs, 1 background batch, avoids duplicate user_profiles/user_follows queries, and preserves legacy vs stranger state', async () => {
    // 1) Legacy conversation stays 'accepted'
    const mainStats = createStats();
    const bgStats = createStats();
    let activeStats: D1Stats | null = mainStats;
    const db = createInstrumentedD1(rawDb, () => activeStats);
    const rt = createMockRealtimeAndExec(() => {
      activeStats = bgStats;
    });

    const res = await app.fetch(
      new Request(`http://localhost/api/messages/with/${legacyPeerId}`, {
        method: 'POST',
        headers: {
          Cookie: senderCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: 'Hello legacy peer' }),
      }),
      { DB: db, USER_REALTIME: rt.namespace } as Bindings,
      rt.execCtx,
    );

    assert.equal(res.status, 201);
    assert.equal(
      mainStats.roundTrips,
      3,
      `Expected 3 main-path RTTs (auth + preflight batch + write batch), got ${mainStats.roundTrips}`,
    );
    assert.equal(mainStats.batchCalls, 2);
    assert.equal(
      countSqlMatches(mainStats.sqls, /FROM\s+user_profiles\b/i),
      1,
      'user_profiles must be queried only once in main path',
    );
    assert.equal(
      countSqlMatches(mainStats.sqls, /FROM\s+user_follows\b/i),
      1,
      'user_follows must be queried only once in main path',
    );

    // Flush background task under bgStats
    activeStats = bgStats;
    await rt.flush();
    activeStats = null;

    assert.equal(
      bgStats.roundTrips,
      1,
      `Expected 1 background D1 batch RTT, got ${bgStats.roundTrips}`,
    );
    assert.equal(bgStats.batchCalls, 1);
    assert.deepEqual(bgStats.batchStatementCounts, [2]);

    const legacyPush = rt.pushes.find(
      (p) => p.userId === legacyPeerId && p.event.type === 'dm:new',
    );
    assert.ok(legacyPush && legacyPush.event.type === 'dm:new');
    assert.equal(
      legacyPush.event.requestStatus,
      'accepted',
      'Legacy conversation with prior messages must remain accepted',
    );
    assert.equal(
      legacyPush.event.totalUnread,
      await getMessagesUnreadCount(rawDb, legacyPeerId),
    );
    assert.equal(
      legacyPush.event.requestCount,
      await getDmRequestCount(rawDb, legacyPeerId),
    );

    // 2) Brand-new stranger conversation becomes 'request' in 3 RTTs
    const strangerMainStats = createStats();
    const strangerBgStats = createStats();
    activeStats = strangerMainStats;
    const rt2 = createMockRealtimeAndExec(() => {
      activeStats = strangerBgStats;
    });

    const strangerRes = await app.fetch(
      new Request(`http://localhost/api/messages/with/${strangerPeerId}`, {
        method: 'POST',
        headers: {
          Cookie: senderCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: 'Hello stranger' }),
      }),
      { DB: db, USER_REALTIME: rt2.namespace } as Bindings,
      rt2.execCtx,
    );
    assert.equal(strangerRes.status, 201);
    assert.equal(strangerMainStats.roundTrips, 3);

    activeStats = strangerBgStats;
    await rt2.flush();
    activeStats = null;

    assert.equal(strangerBgStats.roundTrips, 1);
    assert.equal(strangerBgStats.batchCalls, 1);
    const strangerPush = rt2.pushes.find(
      (p) => p.userId === strangerPeerId && p.event.type === 'dm:new',
    );
    assert.ok(strangerPush && strangerPush.event.type === 'dm:new');
    assert.equal(strangerPush.event.requestStatus, 'request');
    assert.equal(strangerPush.event.requestCount, 1);
    assert.equal(strangerPush.event.totalUnread, 0);
  });

  it('POST /api/messages/with/:peerId preserves exact error status priority (401 -> 400 self -> 404 peer -> 403 perm -> 400 body)', async () => {
    // 401 unauthenticated
    const unauth = await app.fetch(
      new Request(`http://localhost/api/messages/with/${legacyPeerId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '' }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(unauth.status, 401);

    // 400 self-send
    const selfRes = await app.fetch(
      new Request(`http://localhost/api/messages/with/${senderId}`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: 'hi' }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(selfRes.status, 400);

    // 404 missing peer (even when body is empty/invalid)
    const missingPeer = await app.fetch(
      new Request('http://localhost/api/messages/with/nonexistent_peer_xyz', {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '' }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(missingPeer.status, 404);

    // 403 permission denied (even when body is empty/invalid)
    const permDenied = await app.fetch(
      new Request(`http://localhost/api/messages/with/${policyNonePeerId}`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '' }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(permDenied.status, 403);

    // 400 invalid/empty body (after peer & permission checks pass)
    const emptyBody = await app.fetch(
      new Request(`http://localhost/api/messages/with/${legacyPeerId}`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '   ' }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(emptyBody.status, 400);
  });

  it('POST /api/posts/:id/share-dm uses 4 main-path RTTs, 0 SELECT shares_count, 1 user_profiles/user_follows query, and 1 background batch for both 1 and 10 recipients', async () => {
    // 1) Share to 1 recipient (recipients10[0])
    const main1Stats = createStats();
    const bg1Stats = createStats();
    let activeStats: D1Stats | null = main1Stats;
    const db = createInstrumentedD1(rawDb, () => activeStats);
    const rt1 = createMockRealtimeAndExec(() => {
      activeStats = bg1Stats;
    });

    const res1 = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientIds: [recipients10[0]],
          note: 'Share to 1',
        }),
      }),
      { DB: db, USER_REALTIME: rt1.namespace } as Bindings,
      rt1.execCtx,
    );
    assert.equal(res1.status, 201);
    const body1 = (await res1.json()) as {
      ok: boolean;
      sharesCount: number;
      sentCount: number;
      messages: Array<{ id: string; receiverId: string }>;
    };
    assert.equal(body1.ok, true);
    assert.equal(body1.sentCount, 1);
    assert.equal(body1.sharesCount, 1);

    assert.equal(
      main1Stats.roundTrips,
      4,
      `Expected 4 main-path RTTs for 1-recipient share-dm, got ${main1Stats.roundTrips}`,
    );
    assert.equal(main1Stats.batchCalls, 3);
    assert.equal(
      countSqlMatches(
        main1Stats.sqls,
        /SELECT\s+shares_count\s+FROM\s+post_metrics/i,
      ),
      0,
      'Must not execute separate SELECT shares_count query',
    );
    assert.equal(
      countSqlMatches(main1Stats.sqls, /FROM\s+user_profiles\b/i),
      1,
      'user_profiles must be queried only once in main path',
    );
    assert.equal(
      countSqlMatches(main1Stats.sqls, /FROM\s+user_follows\b/i),
      1,
      'user_follows must be queried only once in main path',
    );

    activeStats = bg1Stats;
    await rt1.flush();
    activeStats = null;

    assert.equal(bg1Stats.roundTrips, 1);
    assert.equal(bg1Stats.batchCalls, 1);
    assert.deepEqual(bg1Stats.batchStatementCounts, [2]);

    // Verify aggregate unread/request counts match single-user helpers for recipients10[0]
    // (which has blocked, muted, request, recalled, and deleted messages seeded)
    const r0Push = rt1.pushes.find(
      (p) => p.userId === recipients10[0] && p.event.type === 'dm:new',
    );
    assert.ok(r0Push && r0Push.event.type === 'dm:new');
    const [expectedR0Unread, expectedR0Req] = await Promise.all([
      getMessagesUnreadCount(rawDb, recipients10[0]),
      getDmRequestCount(rawDb, recipients10[0]),
    ]);
    assert.equal(r0Push.event.totalUnread, expectedR0Unread);
    assert.equal(r0Push.event.requestCount, expectedR0Req);
    assert.equal(expectedR0Unread, 1);
    assert.equal(expectedR0Req, 1);

    // 2) Share to 10 recipients
    const main10Stats = createStats();
    const bg10Stats = createStats();
    activeStats = main10Stats;
    const rt10 = createMockRealtimeAndExec(() => {
      activeStats = bg10Stats;
    });

    const res10 = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientIds: recipients10,
          note: 'Share to 10',
        }),
      }),
      { DB: db, USER_REALTIME: rt10.namespace } as Bindings,
      rt10.execCtx,
    );
    assert.equal(res10.status, 201);
    const body10 = (await res10.json()) as typeof body1;
    assert.equal(body10.ok, true);
    assert.equal(body10.sentCount, 10);
    assert.equal(
      body10.sharesCount,
      11,
      'ON CONFLICT DO UPDATE RETURNING shares_count should return 1 + 10 = 11',
    );

    assert.equal(
      main10Stats.roundTrips,
      4,
      `Expected 4 main-path RTTs for 10-recipient share-dm, got ${main10Stats.roundTrips}`,
    );
    assert.equal(main10Stats.batchCalls, 3);
    assert.equal(
      countSqlMatches(
        main10Stats.sqls,
        /SELECT\s+shares_count\s+FROM\s+post_metrics/i,
      ),
      0,
      'Must not execute separate SELECT shares_count query',
    );
    assert.equal(
      countSqlMatches(main10Stats.sqls, /FROM\s+user_profiles\b/i),
      1,
      'user_profiles must be queried only once in main path',
    );
    assert.equal(
      countSqlMatches(main10Stats.sqls, /FROM\s+user_follows\b/i),
      1,
      'user_follows must be queried only once in main path',
    );

    activeStats = bg10Stats;
    await rt10.flush();
    activeStats = null;

    assert.equal(
      bg10Stats.roundTrips,
      1,
      `Expected 1 background D1 batch RTT for 10 recipients (instead of 22), got ${bg10Stats.roundTrips}`,
    );
    assert.equal(bg10Stats.batchCalls, 1);
    assert.deepEqual(bg10Stats.batchStatementCounts, [2]);

    // Verify all 10 recipients received accurate realtime unread & request counts
    for (const rid of recipients10) {
      const push = rt10.pushes.find(
        (p) => p.userId === rid && p.event.type === 'dm:new',
      );
      assert.ok(
        push && push.event.type === 'dm:new',
        `Missing push for ${rid}`,
      );
      const [expectedUnread, expectedReq] = await Promise.all([
        getMessagesUnreadCount(rawDb, rid),
        getDmRequestCount(rawDb, rid),
      ]);
      assert.equal(push.event.totalUnread, expectedUnread);
      assert.equal(push.event.requestCount, expectedReq);
    }
  });

  it('POST /api/posts/:id/share-dm preserves exact error status priority (401 -> 400 -> 404 post -> 403 sender -> 404 recipient -> 403 dm -> 403 visibility)', async () => {
    // 401 unauthenticated
    const r401 = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/share-dm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: [recipients10[0]] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r401.status, 401);

    // 400 invalid params
    const r400 = await app.fetch(
      new Request(`http://localhost/api/posts/${publicPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: [] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r400.status, 400);

    // 404 post not found
    const r404Post = await app.fetch(
      new Request('http://localhost/api/posts/nonexistent_post_xyz/share-dm', {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: ['nonexistent_recipient_xyz'] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r404Post.status, 404);

    // 403 sender lacks visibility MUST take precedence over 404 missing recipient
    const r403SenderBefore404Recip = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: outsiderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: ['nonexistent_recipient_xyz'] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r403SenderBefore404Recip.status, 403);

    // 404 missing recipient (when sender CAN view post)
    const r404Recip = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: ['nonexistent_recipient_xyz'] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r404Recip.status, 404);

    // 403 DM permission denied MUST take precedence over 403 recipient post visibility
    // policyNonePeerId has dm_policy='none' AND does not follow authorId
    const r403DmBeforeVis = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: [policyNonePeerId] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r403DmBeforeVis.status, 403);
    const dmErrBody = (await r403DmBeforeVis.json()) as {
      error: string;
      blockedRecipientIds: string[];
    };
    assert.match(dmErrBody.error, /已关闭私信/);
    assert.deepEqual(dmErrBody.blockedRecipientIds, [policyNonePeerId]);

    // 403 recipient post visibility denied
    const r403Vis = await app.fetch(
      new Request(`http://localhost/api/posts/${followersPostId}/share-dm`, {
        method: 'POST',
        headers: { Cookie: senderCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientIds: [recipients10[0]] }),
      }),
      { DB: rawDb } as Bindings,
    );
    assert.equal(r403Vis.status, 403);
    const visErrBody = (await r403Vis.json()) as {
      error: string;
      blockedRecipientIds: string[];
    };
    assert.match(visErrBody.error, /隐私或权限限制/);
    assert.deepEqual(visErrBody.blockedRecipientIds, [recipients10[0]]);
  });
});
