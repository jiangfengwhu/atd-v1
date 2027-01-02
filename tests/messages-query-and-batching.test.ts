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
  DM_REQUEST_CONVERSATIONS_QUERY,
  DM_UNREAD_CONVERSATIONS_QUERY,
  DM_UNREAD_REQUEST_CONVERSATIONS_QUERY,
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
            `DELETE FROM dm_conversation_states WHERE user_id IN (${ph}) OR peer_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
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

      for (const [label, unreadSql] of [
        ['DM_UNREAD_CONVERSATIONS_QUERY', DM_UNREAD_CONVERSATIONS_QUERY],
        [
          'DM_UNREAD_REQUEST_CONVERSATIONS_QUERY',
          DM_UNREAD_REQUEST_CONVERSATIONS_QUERY,
        ],
      ] as const) {
        const unreadPlan = explainQueryPlan(db, unreadSql, ['u-1', 50, 0]);
        const unreadJoined = unreadPlan.join('\n');
        assert.match(
          unreadJoined,
          /SEARCH direct_messages USING (?:COVERING )?INDEX idx_dm_receiver_read/,
          `Expected ${label} to use idx_dm_receiver_read:\n${unreadJoined}`,
        );
        assert.match(
          unreadJoined,
          /SEARCH dm_conversation_states USING (?:COVERING )?INDEX idx_dm_conversation_states_user_marked_unread/,
          `Expected ${label} to use idx_dm_conversation_states_user_marked_unread:\n${unreadJoined}`,
        );
        assert.match(
          unreadJoined,
          /SEARCH dm_last USING (?:COVERING )?INDEX idx_dm_conv_created_desc_id/,
          `Expected ${label} to use idx_dm_conv_created_desc_id:\n${unreadJoined}`,
        );
        assert.equal(
          unreadJoined.includes('idx_dm_sender_conv_created'),
          false,
          `${label} must not scan idx_dm_sender_conv_created:\n${unreadJoined}`,
        );
        assert.equal(
          unreadJoined.includes('idx_dm_receiver_conv_created'),
          false,
          `${label} must not scan idx_dm_receiver_conv_created:\n${unreadJoined}`,
        );
        assert.equal(
          unreadPlan.some((line) =>
            /^SCAN\s+direct_messages(\b|$)/i.test(line),
          ),
          false,
          `Unexpected full table scan on direct_messages in ${label}:\n${unreadJoined}`,
        );
      }
    } finally {
      db.close();
    }
  });

  it('DM_UNREAD_CONVERSATIONS_QUERY and DM_UNREAD_REQUEST_CONVERSATIONS_QUERY match baseline semantics across edge cases and pagination', () => {
    const db = openInMemorySqlite();
    try {
      applyAllMigrations(db);

      const me = 'u_me';
      const now = '2026-06-01T00:00:00.000Z';
      const insertUser = db.prepare(
        `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      const insertProfile = db.prepare(
        `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
         VALUES (?, ?, ?, 'everyone', ?)`,
      );
      const insertState = db.prepare(
        `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, cleared_at, marked_unread_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      const insertBlock = db.prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`,
      );
      const insertDm = db.prepare(
        `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, deleted_by_sender, deleted_by_receiver, recalled_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      const peerIds = [
        'p_unread',
        'p_marked_only',
        'p_both',
        'p_recalled_latest',
        'p_only_recalled',
        'p_muted_unread',
        'p_blocked_unread',
        'p_deleted_all',
        'p_cleared',
        'p_read_only',
        'p_req_unread',
        'p_req_marked',
        'p_req_blocked',
        'p_declined',
      ];
      for (let i = 0; i < 40; i += 1) {
        peerIds.push(`p_hist_${String(i).padStart(2, '0')}`);
      }

      for (const id of [me, ...peerIds]) {
        insertUser.run(id, `${id}@example.com`, id, id, `seed_${id}`, now, now);
        insertProfile.run(
          id,
          `https://cdn.example/${id}.png`,
          `bio_${id}`,
          now,
        );
      }

      // 1) Normal unread conversation (2 unread incoming, 1 older read sent)
      insertDm.run(
        'm_unread_1',
        buildConversationKey(me, 'p_unread'),
        me,
        'p_unread',
        'old sent',
        1,
        0,
        0,
        null,
        '2026-06-01T10:01:00.000Z',
      );
      insertDm.run(
        'm_unread_2',
        buildConversationKey(me, 'p_unread'),
        'p_unread',
        me,
        'unread 1',
        0,
        0,
        0,
        null,
        '2026-06-01T10:02:00.000Z',
      );
      insertDm.run(
        'm_unread_3',
        buildConversationKey(me, 'p_unread'),
        'p_unread',
        me,
        'unread 2',
        0,
        0,
        0,
        null,
        '2026-06-01T10:09:00.000Z',
      );

      // 2) Manually marked unread only (0 unread messages, marked_unread_at set)
      insertDm.run(
        'm_marked_1',
        buildConversationKey(me, 'p_marked_only'),
        'p_marked_only',
        me,
        'already read',
        1,
        0,
        0,
        null,
        '2026-06-01T10:08:00.000Z',
      );
      insertState.run(
        me,
        'p_marked_only',
        'accepted',
        null,
        null,
        '2026-06-01T10:08:30.000Z',
        now,
      );

      // 3) Both unread messages (2) AND marked_unread_at -> must deduplicate to 1 row with unread_count=2
      insertDm.run(
        'm_both_1',
        buildConversationKey(me, 'p_both'),
        'p_both',
        me,
        'both unread 1',
        0,
        0,
        0,
        null,
        '2026-06-01T10:06:00.000Z',
      );
      insertDm.run(
        'm_both_2',
        buildConversationKey(me, 'p_both'),
        'p_both',
        me,
        'both unread 2',
        0,
        0,
        0,
        null,
        '2026-06-01T10:07:00.000Z',
      );
      insertState.run(
        me,
        'p_both',
        'accepted',
        null,
        null,
        '2026-06-01T10:07:30.000Z',
        now,
      );

      // 4) Unread conversation whose latest message is recalled -> unread_count=1, latest message is the recalled one
      insertDm.run(
        'm_rec_1',
        buildConversationKey(me, 'p_recalled_latest'),
        'p_recalled_latest',
        me,
        'still unread',
        0,
        0,
        0,
        null,
        '2026-06-01T10:05:00.000Z',
      );
      insertDm.run(
        'm_rec_2',
        buildConversationKey(me, 'p_recalled_latest'),
        'p_recalled_latest',
        me,
        'recalled latest',
        0,
        0,
        0,
        '2026-06-01T10:05:30.000Z',
        '2026-06-01T10:05:20.000Z',
      );

      // 5) Only a recalled unread message and no marked_unread_at -> must be excluded
      insertDm.run(
        'm_only_rec_1',
        buildConversationKey(me, 'p_only_recalled'),
        'p_only_recalled',
        me,
        'recalled only',
        0,
        0,
        0,
        '2026-06-01T10:04:30.000Z',
        '2026-06-01T10:04:00.000Z',
      );

      // 6) Muted unread conversation -> included with is_muted=1
      insertDm.run(
        'm_muted_1',
        buildConversationKey(me, 'p_muted_unread'),
        'p_muted_unread',
        me,
        'muted unread',
        0,
        0,
        0,
        null,
        '2026-06-01T10:03:00.000Z',
      );
      insertState.run(
        me,
        'p_muted_unread',
        'accepted',
        '2026-06-01T09:00:00.000Z',
        null,
        null,
        now,
      );

      // 7) Blocked user with unread + marked_unread_at -> excluded
      insertDm.run(
        'm_blk_1',
        buildConversationKey(me, 'p_blocked_unread'),
        'p_blocked_unread',
        me,
        'blocked unread',
        0,
        0,
        0,
        null,
        '2026-06-01T10:10:00.000Z',
      );
      insertState.run(
        me,
        'p_blocked_unread',
        'accepted',
        null,
        null,
        '2026-06-01T10:10:30.000Z',
        now,
      );
      insertBlock.run(me, 'p_blocked_unread', now);

      // 8) One-sided deletion of all messages with stale marked_unread_at -> excluded (no empty conversation)
      insertDm.run(
        'm_del_1',
        buildConversationKey(me, 'p_deleted_all'),
        'p_deleted_all',
        me,
        'deleted incoming',
        1,
        0,
        1,
        null,
        '2026-06-01T10:11:00.000Z',
      );
      insertDm.run(
        'm_del_2',
        buildConversationKey(me, 'p_deleted_all'),
        me,
        'p_deleted_all',
        'deleted outgoing',
        1,
        1,
        0,
        null,
        '2026-06-01T10:11:10.000Z',
      );
      insertState.run(
        me,
        'p_deleted_all',
        'accepted',
        null,
        null,
        '2026-06-01T10:11:20.000Z',
        now,
      );

      // 9) Cleared conversation -> excluded
      insertDm.run(
        'm_clr_1',
        buildConversationKey(me, 'p_cleared'),
        'p_cleared',
        me,
        'cleared msg',
        1,
        0,
        1,
        null,
        '2026-06-01T10:12:00.000Z',
      );
      insertState.run(
        me,
        'p_cleared',
        'accepted',
        null,
        '2026-06-01T10:12:10.000Z',
        null,
        now,
      );

      // 10) Read-only conversation -> excluded
      insertDm.run(
        'm_read_1',
        buildConversationKey(me, 'p_read_only'),
        'p_read_only',
        me,
        'read only',
        1,
        0,
        0,
        null,
        '2026-06-01T10:13:00.000Z',
      );

      // 11) Requests box: unread request, manually-marked request, blocked request, declined
      insertDm.run(
        'm_req_u1',
        buildConversationKey(me, 'p_req_unread'),
        'p_req_unread',
        me,
        'req unread 1',
        0,
        0,
        0,
        null,
        '2026-06-01T10:14:00.000Z',
      );
      insertDm.run(
        'm_req_u2',
        buildConversationKey(me, 'p_req_unread'),
        'p_req_unread',
        me,
        'req unread 2',
        0,
        0,
        0,
        null,
        '2026-06-01T10:15:00.000Z',
      );
      insertState.run(me, 'p_req_unread', 'request', null, null, null, now);

      insertDm.run(
        'm_req_m1',
        buildConversationKey(me, 'p_req_marked'),
        'p_req_marked',
        me,
        'req marked',
        1,
        0,
        0,
        null,
        '2026-06-01T10:14:30.000Z',
      );
      insertState.run(
        me,
        'p_req_marked',
        'request',
        null,
        null,
        '2026-06-01T10:14:40.000Z',
        now,
      );

      insertDm.run(
        'm_req_b1',
        buildConversationKey(me, 'p_req_blocked'),
        'p_req_blocked',
        me,
        'req blocked',
        0,
        0,
        0,
        null,
        '2026-06-01T10:16:00.000Z',
      );
      insertState.run(me, 'p_req_blocked', 'request', null, null, null, now);
      insertBlock.run(me, 'p_req_blocked', now);

      insertDm.run(
        'm_dec_1',
        buildConversationKey(me, 'p_declined'),
        'p_declined',
        me,
        'declined unread',
        0,
        0,
        0,
        null,
        '2026-06-01T10:17:00.000Z',
      );
      insertState.run(
        me,
        'p_declined',
        'declined',
        null,
        null,
        '2026-06-01T10:17:10.000Z',
        now,
      );

      // 12) Bulk historical read messages across 40 peers (1,600 read messages)
      const baseMs = Date.parse('2026-05-01T00:00:00.000Z');
      for (let p = 0; p < 40; p += 1) {
        const peer = `p_hist_${String(p).padStart(2, '0')}`;
        const convKey = buildConversationKey(me, peer);
        for (let j = 0; j < 40; j += 1) {
          const ts = new Date(baseMs + (p * 40 + j) * 1000).toISOString();
          const fromMe = j % 2 === 0;
          insertDm.run(
            `m_hist_${p}_${j}`,
            convKey,
            fromMe ? me : peer,
            fromMe ? peer : me,
            `hist ${p}-${j}`,
            1,
            0,
            0,
            null,
            ts,
          );
        }
      }

      // Build baseline unread SQL by injecting the old outer WHERE filter into full queries
      const baselineInboxUnreadSql = DM_CONVERSATIONS_QUERY.replace(
        '\nORDER BY dm.created_at DESC, dm.id DESC',
        '\n  AND (ca.unread_count > 0 OR dcs.marked_unread_at IS NOT NULL)\nORDER BY dm.created_at DESC, dm.id DESC',
      );
      const baselineRequestsUnreadSql = DM_REQUEST_CONVERSATIONS_QUERY.replace(
        '\nORDER BY dm.created_at DESC, dm.id DESC',
        '\n  AND (ca.unread_count > 0 OR dcs.marked_unread_at IS NOT NULL)\nORDER BY dm.created_at DESC, dm.id DESC',
      );

      const normalizeRow = (row: Record<string, unknown>) => ({
        id: row.id,
        sender_id: row.sender_id,
        content: row.content,
        images_json: row.images_json,
        recalled_at: row.recalled_at,
        shared_post_id: row.shared_post_id,
        created_at: row.created_at,
        unread_count: row.unread_count,
        total_conversations: row.total_conversations,
        request_status: row.request_status,
        is_muted: row.is_muted,
        marked_unread_at: row.marked_unread_at,
        peer_id: row.peer_id,
        peer_nickname: row.peer_nickname,
        peer_avatar_seed: row.peer_avatar_seed,
        peer_avatar_url: row.peer_avatar_url,
        peer_bio: row.peer_bio,
      });

      // Full inbox unread equivalence & expected order
      const inboxRows = db
        .prepare(DM_UNREAD_CONVERSATIONS_QUERY)
        .all(me, 50, 0);
      const baselineInboxRows = db
        .prepare(baselineInboxUnreadSql)
        .all(me, me, me, 50, 0);
      assert.deepEqual(
        inboxRows.map(normalizeRow),
        baselineInboxRows.map(normalizeRow),
      );
      assert.deepEqual(
        inboxRows.map((r) => ({
          peer_id: r.peer_id,
          id: r.id,
          unread_count: r.unread_count,
          is_muted: r.is_muted,
          has_marked_unread: r.marked_unread_at !== null,
          is_recalled: r.recalled_at !== null,
          total_conversations: r.total_conversations,
        })),
        [
          {
            peer_id: 'p_unread',
            id: 'm_unread_3',
            unread_count: 2,
            is_muted: 0,
            has_marked_unread: false,
            is_recalled: false,
            total_conversations: 5,
          },
          {
            peer_id: 'p_marked_only',
            id: 'm_marked_1',
            unread_count: 0,
            is_muted: 0,
            has_marked_unread: true,
            is_recalled: false,
            total_conversations: 5,
          },
          {
            peer_id: 'p_both',
            id: 'm_both_2',
            unread_count: 2,
            is_muted: 0,
            has_marked_unread: true,
            is_recalled: false,
            total_conversations: 5,
          },
          {
            peer_id: 'p_recalled_latest',
            id: 'm_rec_2',
            unread_count: 1,
            is_muted: 0,
            has_marked_unread: false,
            is_recalled: true,
            total_conversations: 5,
          },
          {
            peer_id: 'p_muted_unread',
            id: 'm_muted_1',
            unread_count: 1,
            is_muted: 1,
            has_marked_unread: false,
            is_recalled: false,
            total_conversations: 5,
          },
        ],
      );

      // Multi-page pagination (limit=2, offset=0/2/4) & hasMore equivalence
      for (const [limit, offset, expectedPeers, expectedHasMore] of [
        [2, 0, ['p_unread', 'p_marked_only'], true],
        [2, 2, ['p_both', 'p_recalled_latest'], true],
        [2, 4, ['p_muted_unread'], false],
      ] as const) {
        const pageRows = db
          .prepare(DM_UNREAD_CONVERSATIONS_QUERY)
          .all(me, limit, offset);
        const baselinePageRows = db
          .prepare(baselineInboxUnreadSql)
          .all(me, me, me, limit, offset);
        assert.deepEqual(
          pageRows.map(normalizeRow),
          baselinePageRows.map(normalizeRow),
        );
        assert.deepEqual(
          pageRows.map((r) => r.peer_id),
          expectedPeers,
        );
        const totalConversations = Number(
          pageRows[0]?.total_conversations ?? 0,
        );
        assert.equal(totalConversations, 5);
        assert.equal(
          offset + pageRows.length < totalConversations,
          expectedHasMore,
        );
      }

      // Requests box unread equivalence
      const reqRows = db
        .prepare(DM_UNREAD_REQUEST_CONVERSATIONS_QUERY)
        .all(me, 50, 0);
      const baselineReqRows = db
        .prepare(baselineRequestsUnreadSql)
        .all(me, me, me, 50, 0);
      assert.deepEqual(
        reqRows.map(normalizeRow),
        baselineReqRows.map(normalizeRow),
      );
      assert.deepEqual(
        reqRows.map((r) => ({
          peer_id: r.peer_id,
          id: r.id,
          unread_count: r.unread_count,
          request_status: r.request_status,
          total_conversations: r.total_conversations,
        })),
        [
          {
            peer_id: 'p_req_unread',
            id: 'm_req_u2',
            unread_count: 2,
            request_status: 'request',
            total_conversations: 2,
          },
          {
            peer_id: 'p_req_marked',
            id: 'm_req_m1',
            unread_count: 0,
            request_status: 'request',
            total_conversations: 2,
          },
        ],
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

  it('POST /with/:peerId/read and POST /with/:peerId/unread batch unread count into write DB.batch (3 round-trips) and preserve edge-case semantics', async () => {
    // 1) POST /read on peerPrefix2 (1 unread remaining out of 4 total) -> 3 round-trips (auth + peerRow + 1 write+unread batch), emits dm:read + dm:peer_read
    const read1Stats = createStats();
    const read1Rt = createMockRealtimeAndExec();
    const read1Res = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerPrefix2}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, read1Stats),
        USER_REALTIME: read1Rt.namespace,
      } as never,
      read1Rt.execCtx as never,
    );
    read1Stats.frozen = true;
    assert.equal(read1Res.status, 200);
    assert.deepEqual(await read1Res.json(), { ok: true, totalUnread: 3 });
    assert.equal(
      read1Stats.roundTrips,
      3,
      `Expected 3 D1 round-trips (auth + peerRow + 1 batch), got ${read1Stats.roundTrips}`,
    );
    assert.equal(read1Stats.batchCalls, 1);
    assert.equal(read1Stats.singleCalls, 2);
    assert.equal(read1Stats.statementsExecuted, 5);
    await read1Rt.flush();
    assert.equal(read1Rt.pushes.length, 2);
    assert.deepEqual(
      read1Rt.pushes.find((p) => p.event.type === 'dm:read')?.event,
      { type: 'dm:read', peerId: peerPrefix2, totalUnread: 3 },
    );
    const peerRead1 = read1Rt.pushes.find(
      (p) => p.event.type === 'dm:peer_read',
    );
    assert.ok(peerRead1);
    assert.equal(peerRead1.userId, peerPrefix2);
    assert.equal(peerRead1.event.type, 'dm:peer_read');
    assert.equal(peerRead1.event.peerId, meId);

    // 2) Re-calling POST /read on already-read peerPrefix2 (changes === 0) -> 3 round-trips, emits dm:read only (no dm:peer_read)
    const readIdemStats = createStats();
    const readIdemRt = createMockRealtimeAndExec();
    const readIdemRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerPrefix2}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, readIdemStats),
        USER_REALTIME: readIdemRt.namespace,
      } as never,
      readIdemRt.execCtx as never,
    );
    readIdemStats.frozen = true;
    assert.equal(readIdemRes.status, 200);
    assert.deepEqual(await readIdemRes.json(), { ok: true, totalUnread: 3 });
    assert.equal(readIdemStats.roundTrips, 3);
    assert.equal(readIdemStats.batchCalls, 1);
    await readIdemRt.flush();
    assert.equal(readIdemRt.pushes.length, 1);
    assert.equal(readIdemRt.pushes[0].event.type, 'dm:read');
    assert.equal(
      readIdemRt.pushes.some((p) => p.event.type === 'dm:peer_read'),
      false,
    );

    // 3) POST /read on peerConvExtra1 (remaining 3 unread) -> totalUnread drops to 0 in 3 round-trips
    const readZeroStats = createStats();
    const readZeroRt = createMockRealtimeAndExec();
    const readZeroRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerConvExtra1}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, readZeroStats),
        USER_REALTIME: readZeroRt.namespace,
      } as never,
      readZeroRt.execCtx as never,
    );
    readZeroStats.frozen = true;
    assert.equal(readZeroRes.status, 200);
    assert.deepEqual(await readZeroRes.json(), { ok: true, totalUnread: 0 });
    assert.equal(readZeroStats.roundTrips, 3);
    assert.equal(readZeroStats.batchCalls, 1);
    await readZeroRt.flush();
    assert.equal(readZeroRt.pushes.length, 2);

    // 4) POST /unread on peerConvExtra2 -> 3 round-trips (auth + peerRow + 1 upsert+unread batch), totalUnread increments to 1, emits dm:unread
    const unreadStats = createStats();
    const unreadRt = createMockRealtimeAndExec();
    const unreadRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/messages/with/${peerConvExtra2}/unread`,
        {
          method: 'POST',
          headers: { Cookie: meCookie },
        },
      ),
      {
        DB: createInstrumentedD1(rawDb, unreadStats),
        USER_REALTIME: unreadRt.namespace,
      } as never,
      unreadRt.execCtx as never,
    );
    unreadStats.frozen = true;
    assert.equal(unreadRes.status, 200);
    const unreadBody = (await unreadRes.json()) as {
      ok: boolean;
      peerId: string;
      markedUnread: boolean;
      markedUnreadAt: string;
      totalUnread: number;
    };
    assert.equal(unreadBody.ok, true);
    assert.equal(unreadBody.peerId, peerConvExtra2);
    assert.equal(unreadBody.markedUnread, true);
    assert.equal(typeof unreadBody.markedUnreadAt, 'string');
    assert.ok(unreadBody.markedUnreadAt.length > 0);
    assert.equal(unreadBody.totalUnread, 1);
    assert.equal(
      unreadStats.roundTrips,
      3,
      `Expected 3 D1 round-trips (auth + peerRow + 1 batch), got ${unreadStats.roundTrips}`,
    );
    assert.equal(unreadStats.batchCalls, 1);
    assert.equal(unreadStats.singleCalls, 2);
    assert.equal(unreadStats.statementsExecuted, 4);
    await unreadRt.flush();
    assert.equal(unreadRt.pushes.length, 1);
    assert.equal(unreadRt.pushes[0].userId, meId);
    assert.deepEqual(unreadRt.pushes[0].event, {
      type: 'dm:unread',
      peerId: peerConvExtra2,
      markedUnreadAt: unreadBody.markedUnreadAt,
      totalUnread: 1,
    });

    // 5) POST /read clears manual marked_unread_at back to totalUnread: 0 without emitting dm:peer_read
    const clearManualStats = createStats();
    const clearManualRt = createMockRealtimeAndExec();
    const clearManualRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerConvExtra2}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, clearManualStats),
        USER_REALTIME: clearManualRt.namespace,
      } as never,
      clearManualRt.execCtx as never,
    );
    clearManualStats.frozen = true;
    assert.equal(clearManualRes.status, 200);
    assert.deepEqual(await clearManualRes.json(), { ok: true, totalUnread: 0 });
    assert.equal(clearManualStats.roundTrips, 3);
    assert.equal(clearManualStats.batchCalls, 1);
    await clearManualRt.flush();
    assert.equal(clearManualRt.pushes.length, 1);
    assert.equal(clearManualRt.pushes[0].event.type, 'dm:read');

    // 6) requestStatus !== 'accepted' branch: /read returns totalUnread without writes; /unread returns 409
    await rawDb
      .prepare(
        `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, updated_at)
         VALUES (?, ?, 'request', ?)
         ON CONFLICT(user_id, peer_id) DO UPDATE SET request_status = 'request', updated_at = excluded.updated_at`,
      )
      .bind(meId, peerInfix, '2026-06-01T11:00:00.000Z')
      .run();

    const reqReadStats = createStats();
    const reqReadRt = createMockRealtimeAndExec();
    const reqReadRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerInfix}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, reqReadStats),
        USER_REALTIME: reqReadRt.namespace,
      } as never,
      reqReadRt.execCtx as never,
    );
    reqReadStats.frozen = true;
    assert.equal(reqReadRes.status, 200);
    assert.deepEqual(await reqReadRes.json(), { ok: true, totalUnread: 0 });
    assert.equal(reqReadStats.batchCalls, 0);
    assert.equal(
      reqReadStats.sqls.some((s) => /\bUPDATE\b/i.test(s)),
      false,
    );
    assert.equal(reqReadRt.pending.length, 0);

    const reqUnreadStats = createStats();
    const reqUnreadRt = createMockRealtimeAndExec();
    const reqUnreadRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerInfix}/unread`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      {
        DB: createInstrumentedD1(rawDb, reqUnreadStats),
        USER_REALTIME: reqUnreadRt.namespace,
      } as never,
      reqUnreadRt.execCtx as never,
    );
    reqUnreadStats.frozen = true;
    assert.equal(reqUnreadRes.status, 409);
    assert.equal(reqUnreadStats.batchCalls, 0);
    assert.equal(reqUnreadStats.roundTrips, 2);
    assert.equal(reqUnreadRt.pending.length, 0);

    // 7) Fallback to 0 when unreadRes.results[0] is empty/missing
    const emptyUnreadBatchDb = new Proxy(rawDb, {
      get(target, prop, receiver) {
        if (prop === 'batch') {
          return async <T = unknown>(
            statements: D1PreparedStatement[],
          ): Promise<D1Result<T>[]> => {
            const results = await target.batch<T>(statements);
            if (results.length > 0) {
              const lastIdx = results.length - 1;
              results[lastIdx] = {
                ...results[lastIdx],
                results: [],
              };
            }
            return results;
          };
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    const fallbackUnreadRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/messages/with/${peerConvExtra2}/unread`,
        {
          method: 'POST',
          headers: { Cookie: meCookie },
        },
      ),
      { DB: emptyUnreadBatchDb } as never,
    );
    assert.equal(fallbackUnreadRes.status, 200);
    const fallbackUnreadJson = (await fallbackUnreadRes.json()) as {
      totalUnread: number;
    };
    assert.equal(fallbackUnreadJson.totalUnread, 0);

    const fallbackReadRes = await app.fetch(
      new Request(`http://127.0.0.1/api/messages/with/${peerConvExtra2}/read`, {
        method: 'POST',
        headers: { Cookie: meCookie },
      }),
      { DB: emptyUnreadBatchDb } as never,
    );
    assert.equal(fallbackReadRes.status, 200);
    assert.deepEqual(await fallbackReadRes.json(), {
      ok: true,
      totalUnread: 0,
    });
  });
});
