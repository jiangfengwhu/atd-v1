import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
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
import type { RealtimeServerEvent } from '../src/lib/realtime';
import {
  buildConversationKey,
  DM_CONVERSATIONS_QUERY,
  messageRoutes,
  SHARE_RECIPIENTS_QUERIES,
} from '../src/routes/messages';
import type { AppEnv } from '../src/types';

const require = createRequire(import.meta.url);

interface SqliteStatement {
  all(...params: unknown[]): Array<Record<string, unknown>>;
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

function openInMemorySqlite(): SqliteDatabase {
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (filename: string) => SqliteDatabase;
  };
  return new DatabaseSync(':memory:');
}

function applyAllMigrations(db: SqliteDatabase): void {
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  }
}

function explainQueryPlan(
  db: SqliteDatabase,
  sql: string,
  params: unknown[],
): string[] {
  const rows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params);
  return rows.map((row) => String(row.detail ?? ''));
}

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);

interface D1Stats {
  roundTrips: number;
  batchCalls: number;
  singleCalls: number;
  statementsExecuted: number;
  sqls: string[];
  frozen: boolean;
}

function createStats(): D1Stats {
  return {
    roundTrips: 0,
    batchCalls: 0,
    singleCalls: 0,
    statementsExecuted: 0,
    sqls: [],
    frozen: false,
  };
}

function createInstrumentedD1(rawDb: D1Database, stats: D1Stats): D1Database {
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
            if (!stats.frozen) {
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
          if (!stats.frozen) {
            stats.roundTrips += 1;
            stats.batchCalls += 1;
            stats.statementsExecuted += statements.length;
          }
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
            };
            if (!stats.frozen && wrapped.__sql) {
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

function createMockRealtimeAndExec() {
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
      pending.push(p);
    },
    passThroughOnException() {},
  };

  return {
    namespace,
    pushes,
    pending,
    execCtx,
    async flush() {
      await Promise.all(pending.splice(0, pending.length));
    },
  };
}

describe('Messages query refactor and D1 batching', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `msgopt_${Date.now()}`;
  const meId = `${prefix}_me`;
  const meToken = `${prefix}_me_tok`;
  const meCookie = `${USER_SESSION_COOKIE}=${meToken}`;

  const peerPrefix1 = `${prefix}_p1`;
  const peerPrefix2 = `${prefix}_p2`;
  const peerPrefixBlocked = `${prefix}_p3_blk`;
  const peerBlockedMe = `${prefix}_p4_blkme`;
  const peerFollowingOnly = `${prefix}_p5_fonly`;
  const peerInfix = `${prefix}_infix`;
  const peerConvExtra1 = `${prefix}_conv_1`;
  const peerConvExtra2 = `${prefix}_conv_2`;
  const allUserIds = [
    meId,
    peerPrefix1,
    peerPrefix2,
    peerPrefixBlocked,
    peerBlockedMe,
    peerFollowingOnly,
    peerInfix,
    peerConvExtra1,
    peerConvExtra2,
  ];
  const tag = `Zeta${prefix.slice(-5)}`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-06-01T00:00:00.000Z';
    const tokenHash = await sha256Hex(meToken);

    const users: Array<{ id: string; nick: string; dmPolicy?: string }> = [
      { id: meId, nick: `${tag}_Me` },
      { id: peerPrefix1, nick: `${tag}_Alpha` },
      { id: peerPrefix2, nick: `${tag}_Beta` },
      { id: peerPrefixBlocked, nick: `${tag}_BlockedByMe` },
      { id: peerBlockedMe, nick: `${tag}_BlockedMe` },
      {
        id: peerFollowingOnly,
        nick: `${tag}_FollowOnly`,
        dmPolicy: 'following',
      },
      { id: peerInfix, nick: `Mid_${tag}_Infix` },
      { id: peerConvExtra1, nick: `ConvExtra1_${prefix.slice(-4)}` },
      { id: peerConvExtra2, nick: `ConvExtra2_${prefix.slice(-4)}` },
    ];

    const stmts: D1PreparedStatement[] = [];
    for (let i = 0; i < users.length; i += 1) {
      const u = users[i];
      const ts = new Date(Date.parse(now) + i * 1000).toISOString();
      stmts.push(
        rawDb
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
            ts,
            ts,
          ),
        rawDb
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
             VALUES (?, '', '', ?, ?)`,
          )
          .bind(u.id, u.dmPolicy ?? 'everyone', ts),
      );
    }

    stmts.push(
      rawDb
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, '2099-01-01T00:00:00.000Z', ?)`,
        )
        .bind(`${prefix}_sess`, meId, tokenHash, now),
      // Blocks: me blocked peerPrefixBlocked; peerBlockedMe blocked me
      rawDb
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(meId, peerPrefixBlocked, now),
      rawDb
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(peerBlockedMe, meId, now),
      // Follows: mutual with peerPrefix1
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(meId, peerPrefix1, now),
      rawDb
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(peerPrefix1, meId, now),
    );

    // Seed conversations for meId:
    // - peerPrefix1: 2 unread incoming (newest: 10:05)
    // - peerPrefix2: 1 unread incoming (10:04)
    // - peerConvExtra1: 3 unread incoming (10:03)
    // - peerConvExtra2: 0 unread (sent by me, 10:02)
    // - peerPrefixBlocked: 4 unread incoming (blocked by me -> MUST be excluded from conversations & totalUnread!)
    const dmSeeds: Array<[string, string, string, string, number, string]> = [
      [
        `${prefix}_dm_1`,
        peerPrefix1,
        meId,
        'Unread 1 from p1',
        0,
        '2026-06-01T10:04:30.000Z',
      ],
      [
        `${prefix}_dm_2`,
        peerPrefix1,
        meId,
        'Unread 2 from p1',
        0,
        '2026-06-01T10:05:00.000Z',
      ],
      [
        `${prefix}_dm_3`,
        peerPrefix2,
        meId,
        'Unread from p2',
        0,
        '2026-06-01T10:04:00.000Z',
      ],
      [
        `${prefix}_dm_4`,
        peerConvExtra1,
        meId,
        'Unread 1 from extra1',
        0,
        '2026-06-01T10:02:10.000Z',
      ],
      [
        `${prefix}_dm_5`,
        peerConvExtra1,
        meId,
        'Unread 2 from extra1',
        0,
        '2026-06-01T10:02:20.000Z',
      ],
      [
        `${prefix}_dm_6`,
        peerConvExtra1,
        meId,
        'Unread 3 from extra1',
        0,
        '2026-06-01T10:03:00.000Z',
      ],
      [
        `${prefix}_dm_7`,
        meId,
        peerConvExtra2,
        'Sent to extra2',
        0,
        '2026-06-01T10:02:00.000Z',
      ],
      [
        `${prefix}_dm_blk_1`,
        peerPrefixBlocked,
        meId,
        'Blocked unread 1',
        0,
        '2026-06-01T10:06:00.000Z',
      ],
      [
        `${prefix}_dm_blk_2`,
        peerPrefixBlocked,
        meId,
        'Blocked unread 2',
        0,
        '2026-06-01T10:06:10.000Z',
      ],
    ];

    for (const [id, sender, receiver, content, isRead, ts] of dmSeeds) {
      stmts.push(
        rawDb
          .prepare(
            `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            id,
            buildConversationKey(sender, receiver),
            sender,
            receiver,
            content,
            isRead,
            ts,
          ),
      );
    }

    await rawDb.batch(stmts);
  });

  after(async () => {
    try {
      const ph = allUserIds.map(() => '?').join(', ');
      await rawDb.batch([
        rawDb
          .prepare(
            `DELETE FROM direct_messages WHERE sender_id IN (${ph}) OR receiver_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        rawDb
          .prepare(`DELETE FROM user_profiles WHERE user_id IN (${ph})`)
          .bind(...allUserIds),
        rawDb
          .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
          .bind(...allUserIds),
        rawDb
          .prepare(`DELETE FROM users WHERE id IN (${ph})`)
          .bind(...allUserIds),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('EXPLAIN QUERY PLAN: share-recipients prefix search uses idx_users_nickname_lower_rank and no correlated scalar subqueries', () => {
    const db = openInMemorySqlite();
    try {
      applyAllMigrations(db);

      const prefixPlan = explainQueryPlan(
        db,
        SHARE_RECIPIENTS_QUERIES.searchByNicknamePrefix,
        ['u-1', 'u-1', 'u-1', 'u-1', 'alice', 'alice\u{10FFFF}', 'u-1', 15],
      );
      const prefixJoined = prefixPlan.join('\n');
      assert.match(
        prefixJoined,
        /SEARCH u USING INDEX idx_users_nickname_lower_rank/,
        `Expected prefix search to use idx_users_nickname_lower_rank:\n${prefixJoined}`,
      );
      assert.equal(
        prefixPlan.some((line) => /^SCAN\s+u(\b|$)/i.test(line)),
        false,
        `Unexpected full table scan on u:\n${prefixJoined}`,
      );
      assert.equal(
        prefixJoined.includes('CORRELATED SCALAR SUBQUERY'),
        false,
        `Unexpected correlated scalar subquery:\n${prefixJoined}`,
      );

      const convPlan = explainQueryPlan(db, DM_CONVERSATIONS_QUERY, [
        'u-1',
        'u-1',
        'u-1',
        50,
        0,
      ]);
      const convJoined = convPlan.join('\n');
      assert.match(
        convJoined,
        /SEARCH direct_messages USING (?:COVERING )?INDEX idx_dm_sender_conv_created/,
      );
      assert.match(
        convJoined,
        /SEARCH direct_messages USING (?:COVERING )?INDEX idx_dm_receiver_conv_created/,
      );
    } finally {
      db.close();
    }
  });

  it('GET /api/messages/share-recipients uses indexed prefix search, inlines bidirectional blocks, and falls back to infix only when prefix < limit', async () => {
    // 1) Prefix-satisfied query (limit=2, 5 prefix matches exist) -> exactly 2 round-trips (auth + prefix), 0 extra user_blocks query, 0 infix query
    const prefixStats = createStats();
    const prefixRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/messages/share-recipients?q=${encodeURIComponent(tag)}&limit=2`,
        { headers: { Cookie: meCookie } },
      ),
      { DB: createInstrumentedD1(rawDb, prefixStats) } as never,
    );
    assert.equal(prefixRes.status, 200);
    assert.equal(
      prefixStats.roundTrips,
      2,
      `Expected 2 round-trips (auth + prefix), got ${prefixStats.roundTrips}`,
    );
    assert.equal(
      prefixStats.sqls.some((s) => /FROM\s+user_blocks/i.test(s)),
      false,
      'Must not execute a separate serial user_blocks query',
    );
    const prefixJson = (await prefixRes.json()) as {
      recipients: Array<{ id: string; canMessage: boolean }>;
    };
    assert.equal(prefixJson.recipients.length, 2);
    assert.equal(prefixJson.recipients[0].id, peerPrefix1);
    // peerPrefixBlocked has newer last_dm_at (10:06:10) than peerPrefix2 (10:04:00)
    assert.equal(prefixJson.recipients[1].id, peerPrefixBlocked);
    assert.equal(prefixJson.recipients[1].canMessage, false);

    // 2) Prefix shortfall (limit=10, 5 prefix + 1 infix) -> 3 round-trips (auth + prefix + infix), 0 separate user_blocks query
    const fallbackStats = createStats();
    const fallbackRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/messages/share-recipients?q=${encodeURIComponent(tag)}&limit=10`,
        { headers: { Cookie: meCookie } },
      ),
      { DB: createInstrumentedD1(rawDb, fallbackStats) } as never,
    );
    assert.equal(fallbackRes.status, 200);
    assert.equal(
      fallbackStats.roundTrips,
      3,
      `Expected 3 round-trips (auth + prefix + infix), got ${fallbackStats.roundTrips}`,
    );
    assert.equal(
      fallbackStats.sqls.some((s) => /FROM\s+user_blocks/i.test(s)),
      false,
      'Must not execute a separate serial user_blocks query',
    );
    const fallbackJson = (await fallbackRes.json()) as {
      recipients: Array<{
        id: string;
        canMessage: boolean;
        dmBlockedReason: string | null;
      }>;
    };
    const ids = fallbackJson.recipients.map((r) => r.id);
    // Prefix matches must precede infix match
    assert.equal(ids.indexOf(peerInfix), ids.length - 1);
    assert.ok(ids.indexOf(peerPrefix1) < ids.indexOf(peerInfix));

    // Bidirectional block & dm_policy semantics preserved
    const byId = new Map(fallbackJson.recipients.map((r) => [r.id, r]));
    assert.equal(byId.get(peerPrefix1)?.canMessage, true);
    assert.equal(byId.get(peerPrefixBlocked)?.canMessage, false);
    assert.ok(byId.get(peerPrefixBlocked)?.dmBlockedReason);
    assert.equal(byId.get(peerBlockedMe)?.canMessage, false);
    assert.ok(byId.get(peerBlockedMe)?.dmBlockedReason);
    assert.equal(byId.get(peerFollowingOnly)?.canMessage, false);
    assert.ok(byId.get(peerFollowingOnly)?.dmBlockedReason);

    // 3) Empty q -> 2 round-trips total (auth + defaultCandidates), 0 separate user_blocks query
    const emptyStats = createStats();
    const emptyRes = await app.fetch(
      new Request('http://127.0.0.1/api/messages/share-recipients?limit=15', {
        headers: { Cookie: meCookie },
      }),
      { DB: createInstrumentedD1(rawDb, emptyStats) } as never,
    );
    assert.equal(emptyRes.status, 200);
    assert.equal(
      emptyStats.roundTrips,
      2,
      `Expected 2 round-trips (auth + defaultCandidates), got ${emptyStats.roundTrips}`,
    );
    assert.equal(
      emptyStats.sqls.some((s) => /FROM\s+user_blocks/i.test(s)),
      false,
    );
  });

  it('GET /api/messages/conversations executes 1 main query, supports bounded pagination + 400 validation, and computes accurate totalUnread excluding blocked users', async () => {
    // 1) Paginated page 1 (limit=2, offset=0) -> 2 round-trips total (auth + 1 DM_CONVERSATIONS_QUERY)
    const page1Stats = createStats();
    const page1Res = await app.fetch(
      new Request(
        'http://127.0.0.1/api/messages/conversations?limit=2&offset=0',
        { headers: { Cookie: meCookie } },
      ),
      { DB: createInstrumentedD1(rawDb, page1Stats) } as never,
    );
    assert.equal(page1Res.status, 200);
    assert.equal(
      page1Stats.roundTrips,
      2,
      `Expected 2 round-trips (auth + 1 conversations query), got ${page1Stats.roundTrips}`,
    );
    const page1Json = (await page1Res.json()) as {
      conversations: Array<{ peer: { id: string }; unreadCount: number }>;
      totalUnread: number;
      hasMore: boolean;
    };
    assert.equal(page1Json.conversations.length, 2);
    assert.equal(page1Json.conversations[0].peer.id, peerPrefix1);
    assert.equal(page1Json.conversations[0].unreadCount, 2);
    assert.equal(page1Json.conversations[1].peer.id, peerPrefix2);
    assert.equal(page1Json.conversations[1].unreadCount, 1);
    // Total unread across ALL 4 non-blocked conversations: 2 + 1 + 3 + 0 = 6 (blocked user's 2 unread excluded)
    assert.equal(page1Json.totalUnread, 6);
    assert.equal(page1Json.hasMore, true);

    // 2) Paginated page 2 (limit=2, offset=2)
    const page2Stats = createStats();
    const page2Res = await app.fetch(
      new Request(
        'http://127.0.0.1/api/messages/conversations?limit=2&offset=2',
        { headers: { Cookie: meCookie } },
      ),
      { DB: createInstrumentedD1(rawDb, page2Stats) } as never,
    );
    assert.equal(page2Res.status, 200);
    assert.equal(page2Stats.roundTrips, 2);
    const page2Json = (await page2Res.json()) as typeof page1Json;
    assert.equal(page2Json.conversations.length, 2);
    assert.equal(page2Json.conversations[0].peer.id, peerConvExtra1);
    assert.equal(page2Json.conversations[1].peer.id, peerConvExtra2);
    assert.equal(page2Json.totalUnread, 6);
    assert.equal(page2Json.hasMore, false);

    // 3) Invalid pagination params -> 400
    for (const qs of [
      'limit=0',
      'limit=101',
      'limit=',
      'offset=-1',
      'offset=abc',
    ]) {
      const badRes = await app.fetch(
        new Request(`http://127.0.0.1/api/messages/conversations?${qs}`, {
          headers: { Cookie: meCookie },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(badRes.status, 400, `Expected 400 for ?${qs}`);
    }
  });

  it('GET /api/messages/with/:peerId is strictly read-only (2 sync D1 round-trips, no UPDATE/dm:read even on cross-site GET), while POST /with/:peerId/read marks unread as read and schedules dm:read + dm:peer_read', async () => {
    // 1) Cross-site GET on thread with unread messages (peerPrefix1 has 2 unread) MUST NOT mutate read state
    const stats = createStats();
    const rt = createMockRealtimeAndExec();
    const res = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerPrefix1}`, {
        headers: {
          Cookie: meCookie,
          'Sec-Fetch-Site': 'cross-site',
          'Sec-Fetch-Mode': 'navigate',
          Referer: 'https://example.invalid/',
        },
      }),
      {
        DB: createInstrumentedD1(rawDb, stats),
        USER_REALTIME: rt.namespace,
      } as never,
      rt.execCtx as never,
    );
    stats.frozen = true;

    assert.equal(res.status, 200);
    assert.equal(
      stats.roundTrips,
      2,
      `Expected exactly 2 sync D1 round-trips (auth + 1 batch), got ${stats.roundTrips}`,
    );
    assert.equal(stats.batchCalls, 1);
    assert.equal(
      stats.sqls.some((s) => /\bUPDATE\b/i.test(s)),
      false,
      'GET /api/messages/with/:peerId must not execute any UPDATE statements',
    );

    const body = (await res.json()) as {
      peer: { id: string };
      blockState: { isBlockedByMe: boolean; hasBlockedMe: boolean };
      canMessage: boolean;
      dmBlockedReason: string | null;
      messages: Array<{ id: string; isRead: boolean }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(body.peer.id, peerPrefix1);
    assert.deepEqual(body.blockState, {
      isBlockedByMe: false,
      hasBlockedMe: false,
    });
    assert.equal(body.canMessage, true);
    assert.equal(body.dmBlockedReason, null);
    assert.equal(body.total, 2);
    assert.equal(body.hasMore, false);
    assert.ok(
      body.messages.every((m) => m.isRead === false),
      'GET /api/messages/with/:peerId must keep unread incoming messages as isRead: false',
    );
    assert.equal(rt.pending.length, 0);
    assert.equal(rt.pushes.length, 0);

    // Verify conversations totalUnread is completely unchanged after cross-site GET
    const convAfterGetRes = await app.fetch(
      new Request('http://127.0.0.1/api/messages/conversations', {
        headers: { Cookie: meCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(convAfterGetRes.status, 200);
    const convAfterGetJson = (await convAfterGetRes.json()) as {
      totalUnread: number;
    };
    assert.equal(convAfterGetJson.totalUnread, 6);

    // 1b) Explicit POST /api/messages/with/:peerId/read marks unread as read and schedules dm:read + dm:peer_read
    const postRt = createMockRealtimeAndExec();
    const postReadRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerPrefix1}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: rawDb,
        USER_REALTIME: postRt.namespace,
      } as never,
      postRt.execCtx as never,
    );
    assert.equal(postReadRes.status, 200);
    assert.deepEqual(await postReadRes.json(), { ok: true, totalUnread: 4 });
    assert.equal(postRt.pending.length, 1);

    await postRt.flush();
    assert.equal(postRt.pushes.length, 2);
    const readPush = postRt.pushes.find((p) => p.event.type === 'dm:read');
    assert.ok(readPush);
    assert.equal(readPush.userId, meId);
    assert.deepEqual(readPush.event, {
      type: 'dm:read',
      peerId: peerPrefix1,
      totalUnread: 4, // 6 - 2 marked read = 4
    });
    const peerReadPush = postRt.pushes.find(
      (p) => p.event.type === 'dm:peer_read',
    );
    assert.ok(peerReadPush);
    assert.equal(peerReadPush.userId, peerPrefix1);
    assert.equal(peerReadPush.event.type, 'dm:peer_read');
    assert.equal(peerReadPush.event.peerId, meId);
    assert.ok(peerReadPush.event.readAt);

    // Subsequent GET now reflects isRead: true
    const afterPostGetRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerPrefix1}`, {
        headers: { Cookie: meCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(afterPostGetRes.status, 200);
    const afterPostBody = (await afterPostGetRes.json()) as typeof body;
    assert.ok(afterPostBody.messages.every((m) => m.isRead === true));

    // 2) Missing peer -> 404, 2 round-trips, 0 background tasks
    const missingStats = createStats();
    const missingRt = createMockRealtimeAndExec();
    const missingRes = await app.fetch(
      new Request('http://127.0.0.1/api/messages/with/nonexistent_peer_xyz', {
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, missingStats),
        USER_REALTIME: missingRt.namespace,
      } as never,
      missingRt.execCtx as never,
    );
    assert.equal(missingRes.status, 404);
    assert.equal(missingStats.roundTrips, 2);
    assert.equal(missingRt.pending.length, 0);

    // 3) Blocked by me -> blockState.isBlockedByMe=true, canMessage=false
    const blkByMeRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerPrefixBlocked}`, {
        headers: { Cookie: meCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(blkByMeRes.status, 200);
    const blkByMeJson = (await blkByMeRes.json()) as typeof body;
    assert.deepEqual(blkByMeJson.blockState, {
      isBlockedByMe: true,
      hasBlockedMe: false,
    });
    assert.equal(blkByMeJson.canMessage, false);
    assert.ok(blkByMeJson.dmBlockedReason);

    // 4) Has blocked me -> blockState.hasBlockedMe=true, canMessage=false
    const blkMeRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerBlockedMe}`, {
        headers: { Cookie: meCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(blkMeRes.status, 200);
    const blkMeJson = (await blkMeRes.json()) as typeof body;
    assert.deepEqual(blkMeJson.blockState, {
      isBlockedByMe: false,
      hasBlockedMe: true,
    });
    assert.equal(blkMeJson.canMessage, false);
    assert.ok(blkMeJson.dmBlockedReason);

    // 5) dm_policy = 'following' when peer does not follow me -> canMessage=false
    const fonlyRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerFollowingOnly}`, {
        headers: { Cookie: meCookie },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(fonlyRes.status, 200);
    const fonlyJson = (await fonlyRes.json()) as typeof body;
    assert.equal(fonlyJson.canMessage, false);
    assert.ok(fonlyJson.dmBlockedReason);
  });
});
