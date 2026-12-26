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
  buildConversationKey,
  buildDmFts5MatchQuery,
  canUseDmFts5Search,
  messageRoutes,
} from '../src/routes/messages';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);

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

function createMockRealtimeAndExec() {
  const pending: Promise<unknown>[] = [];
  const namespace = {
    idFromName(name: string) {
      return name as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get() {
      return {
        async fetch() {
          return new Response(JSON.stringify({ delivered: 1 }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      };
    },
  } as unknown as DurableObjectNamespace;

  const executionCtx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
    passThroughOnException() {},
  } as unknown as ExecutionContext;

  return {
    namespace,
    executionCtx,
    async flush() {
      await Promise.allSettled(pending.splice(0, pending.length));
    },
  };
}

describe('DM search FTS5 query helpers', () => {
  it('enables FTS5 only when every term has >= 3 Unicode code points', () => {
    assert.equal(canUseDmFts5Search([]), false);
    assert.equal(canUseDmFts5Search(['a']), false);
    assert.equal(canUseDmFts5Search(['喝茶']), false);
    assert.equal(canUseDmFts5Search(['火星基地', '茶']), false);
    // Surrogate pair emoji + 1 ASCII char has UTF-16 length 3 but only 2 code points
    assert.equal(canUseDmFts5Search(['🚀a']), false);
    assert.equal(canUseDmFts5Search(['🚀ab']), true);
    assert.equal(canUseDmFts5Search(['火星基', 'abc']), true);
  });

  it('escapes double quotes and FTS5 reserved operators as literal phrases', () => {
    assert.equal(
      buildDmFts5MatchQuery(['AND', 'NOT', 'NEAR']),
      '"AND" AND "NOT" AND "NEAR"',
    );
    assert.equal(
      buildDmFts5MatchQuery(['foo"bar', '100%_test\\path']),
      '"foo""bar" AND "100%_test\\path"',
    );
  });
});

describe('DM search FTS5, composite indexes & nickname query optimization', () => {
  let db: D1Database;
  let disposeProxy: () => Promise<void>;
  const rt = createMockRealtimeAndExec();

  const tag = `dmfts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const aliceId = `${tag}_alice`;
  const bobId = `${tag}_bob`;
  const carolId = `${tag}_carol`;
  const ghostId = `${tag}_ghost`;
  const blockedId = `${tag}_blocked`;
  const reqPeerId = `${tag}_reqpeer`;
  const allUserIds = [aliceId, bobId, carolId, ghostId, blockedId, reqPeerId];
  const tokens = new Map<string, string>();

  async function req(
    pathname: string,
    options?: {
      method?: string;
      userId?: string;
      body?: unknown;
      targetDb?: D1Database;
    },
  ) {
    const headers: Record<string, string> = {};
    if (options?.userId) {
      const token = tokens.get(options.userId);
      assert.ok(token, `Missing token for ${options.userId}`);
      headers.Cookie = `${USER_SESSION_COOKIE}=${token}`;
    }
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await app.fetch(
      new Request(`http://127.0.0.1${pathname}`, {
        method: options?.method ?? 'GET',
        headers,
        body:
          options?.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
      }),
      {
        DB: options?.targetDb ?? db,
        USER_REALTIME: rt.namespace,
        ASSETS: {
          fetch: async () => new Response('Not Found', { status: 404 }),
        },
      } as unknown as AppEnv['Bindings'],
      rt.executionCtx,
    );
    await rt.flush();
    return res;
  }

  async function insertDm(params: {
    id: string;
    senderId: string;
    receiverId: string;
    content: string;
    createdAt: string;
    isRead?: number;
    recalledAt?: string | null;
    deletedBySender?: number;
    deletedByReceiver?: number;
  }) {
    const convKey = buildConversationKey(params.senderId, params.receiverId);
    await db
      .prepare(
        `INSERT INTO direct_messages
          (id, conversation_key, sender_id, receiver_id, content, images_json, recalled_at, deleted_by_sender, deleted_by_receiver, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
      )
      .bind(
        params.id,
        convKey,
        params.senderId,
        params.receiverId,
        params.content,
        params.recalledAt ?? null,
        params.deletedBySender ?? 0,
        params.deletedByReceiver ?? 0,
        params.isRead ?? 1,
        params.createdAt,
      )
      .run();
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const names: Record<string, string> = {
      [aliceId]: `${tag}_Alice`,
      [bobId]: `${tag}_Bob_Alpha`,
      [carolId]: `${tag}_Carol_Alpha`,
      [ghostId]: `${tag}_Ghost_Alpha`,
      [blockedId]: `${tag}_Blocked_Alpha`,
      [reqPeerId]: `${tag}_Request_Alpha`,
    };

    for (const userId of allUserIds) {
      const nickname = names[userId];
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          userId,
          `${userId}@example.com`,
          nickname,
          nickname.toLowerCase(),
          userId,
          now,
          now,
        )
        .run();

      const rawToken = `tok_${userId}_${Math.random().toString(36).slice(2, 10)}`;
      const tokenHash = await sha256Hex(rawToken);
      tokens.set(userId, rawToken);
      await db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(tokenHash, userId, now, expiresAt, now)
        .run();
    }

    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(aliceId, blockedId, now)
      .run();

    await db
      .prepare(
        `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, updated_at)
         VALUES (?, ?, 'request', ?)`,
      )
      .bind(aliceId, reqPeerId, now)
      .run();

    const baseMs = Date.parse('2026-07-01T10:00:00.000Z');
    const ts = (offsetSec: number) =>
      new Date(baseMs + offsetSec * 1000).toISOString();

    // Special chars & FTS5 reserved operators
    await insertDm({
      id: `${tag}_op_1`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 说 "hello" AND NOT NEAR/3 100%_test\\dir`,
      createdAt: ts(1),
    });
    // Unread messages from Bob for nickname unreadCount check
    await insertDm({
      id: `${tag}_bob_u1`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 量子计算会议纪要 第一条`,
      createdAt: ts(2),
      isRead: 0,
    });
    await insertDm({
      id: `${tag}_bob_u2`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 量子计算会议纪要 第二条`,
      createdAt: ts(3),
      isRead: 0,
    });
    // Short-term CJK messages for fallback pagination
    await insertDm({
      id: `${tag}_short_1`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 喝茶 1`,
      createdAt: ts(10),
    });
    await insertDm({
      id: `${tag}_short_2`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 喝茶 2`,
      createdAt: ts(11),
    });
    await insertDm({
      id: `${tag}_short_3`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 喝茶 3`,
      createdAt: ts(12),
    });
    // Carol has a recalled latest message
    await insertDm({
      id: `${tag}_carol_1`,
      senderId: carolId,
      receiverId: aliceId,
      content: `${tag} 量子计算普通消息`,
      createdAt: ts(20),
      isRead: 0,
    });
    await insertDm({
      id: `${tag}_carol_2`,
      senderId: carolId,
      receiverId: aliceId,
      content: '',
      createdAt: ts(21),
      recalledAt: ts(22),
      isRead: 1,
    });
    // Ghost has ONLY soft-deleted message for Alice -> must NOT appear in nickname search
    await insertDm({
      id: `${tag}_ghost_1`,
      senderId: ghostId,
      receiverId: aliceId,
      content: `${tag} 不可见的已删除会话`,
      createdAt: ts(25),
      deletedByReceiver: 1,
    });
    // Blocked user message
    await insertDm({
      id: `${tag}_blk_1`,
      senderId: blockedId,
      receiverId: aliceId,
      content: `${tag} 量子计算来自拉黑`,
      createdAt: ts(26),
    });
    // Request peer message (unread)
    await insertDm({
      id: `${tag}_req_1`,
      senderId: reqPeerId,
      receiverId: aliceId,
      content: `${tag} 量子计算来自请求箱`,
      createdAt: ts(27),
      isRead: 0,
    });
  });

  after(async () => {
    try {
      const placeholders = allUserIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM direct_messages WHERE sender_id IN (${placeholders}) OR receiver_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM dm_conversation_states WHERE user_id IN (${placeholders}) OR peer_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...allUserIds)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('handles double quotes, FTS5 reserved operators, and LIKE wildcards without syntax errors', async () => {
    const res = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} "hello" AND NOT`)}`,
      { userId: aliceId },
    );
    assert.equal(res.status, 200);
    const data = (await res.json()) as { messages: Array<{ id: string }> };
    assert.deepEqual(
      data.messages.map((m) => m.id),
      [`${tag}_op_1`],
    );

    const specialRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} NEAR/3 100%_test\\dir`)}`,
      { userId: aliceId },
    );
    assert.equal(specialRes.status, 200);
    const specialData = (await specialRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      specialData.messages.map((m) => m.id),
      [`${tag}_op_1`],
    );
  });

  it('synchronizes FTS5 triggers on live INSERT, UPDATE/recall, and DELETE', async () => {
    const uniqueKw = `触发器同步${tag}`;
    const liveId = `${tag}_live_sync`;
    const nowIso = new Date().toISOString();

    await insertDm({
      id: liveId,
      senderId: aliceId,
      receiverId: bobId,
      content: `${uniqueKw} 初始内容`,
      createdAt: nowIso,
    });

    // 1. Live INSERT is immediately searchable via FTS5
    const hitRes = await req(
      `/api/messages/search?q=${encodeURIComponent(uniqueKw)}`,
      { userId: aliceId },
    );
    assert.equal(hitRes.status, 200);
    const hitData = (await hitRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      hitData.messages.map((m) => m.id),
      [liveId],
    );

    // 2. Live UPDATE of content removes old term and indexes new term
    const updatedKw = `更新后内容${tag}`;
    await db
      .prepare('UPDATE direct_messages SET content = ? WHERE id = ?')
      .bind(`${updatedKw} 修订版`, liveId)
      .run();

    const oldHit = (await (
      await req(`/api/messages/search?q=${encodeURIComponent(uniqueKw)}`, {
        userId: aliceId,
      })
    ).json()) as { messages: Array<{ id: string }> };
    assert.deepEqual(oldHit.messages, []);

    const newHit = (await (
      await req(`/api/messages/search?q=${encodeURIComponent(updatedKw)}`, {
        userId: aliceId,
      })
    ).json()) as { messages: Array<{ id: string }> };
    assert.deepEqual(
      newHit.messages.map((m) => m.id),
      [liveId],
    );

    // 3. Recall removes message from FTS5 immediately
    const recallRes = await req(
      `/api/messages/${encodeURIComponent(liveId)}/recall`,
      { method: 'POST', userId: aliceId },
    );
    assert.equal(recallRes.status, 200);

    const afterRecall = (await (
      await req(`/api/messages/search?q=${encodeURIComponent(updatedKw)}`, {
        userId: aliceId,
      })
    ).json()) as { messages: Array<{ id: string }> };
    assert.deepEqual(afterRecall.messages, []);

    // 4. Hard DELETE of recalled row succeeds cleanly without FTS5 corruption
    await db
      .prepare('DELETE FROM direct_messages WHERE id = ?')
      .bind(liveId)
      .run();
  });

  it('matches homepage nicknames accurately with candidate-peer-first query', async () => {
    const inboxRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag}_`)}${encodeURIComponent(' Alpha')}`,
      { userId: aliceId },
    );
    assert.equal(inboxRes.status, 200);
    const inboxData = (await inboxRes.json()) as {
      conversations: Array<{
        peer: { id: string };
        unreadCount: number;
        lastMessage: { id: string; recalledAt: string | null };
      }>;
    };

    // Carol (ts 21, recalled last msg, 1 unread) before Bob (ts 12, 2 unread).
    // Ghost (all deleted), Blocked, and Request-box peer are excluded.
    assert.deepEqual(
      inboxData.conversations.map((c) => c.peer.id),
      [carolId, bobId],
    );
    assert.equal(inboxData.conversations[0].lastMessage.id, `${tag}_carol_2`);
    assert.ok(inboxData.conversations[0].lastMessage.recalledAt);
    assert.equal(inboxData.conversations[0].unreadCount, 1);
    assert.equal(inboxData.conversations[1].lastMessage.id, `${tag}_short_3`);
    assert.equal(inboxData.conversations[1].unreadCount, 2);

    // Requests box returns only reqPeerId
    const reqBoxRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} Alpha`)}&box=requests`,
      { userId: aliceId },
    );
    assert.equal(reqBoxRes.status, 200);
    const reqBoxData = (await reqBoxRes.json()) as {
      conversations: Array<{ peer: { id: string }; unreadCount: number }>;
    };
    assert.deepEqual(
      reqBoxData.conversations.map((c) => c.peer.id),
      [reqPeerId],
    );
    assert.equal(reqBoxData.conversations[0].unreadCount, 1);
  });

  it('verifies EXPLAIN QUERY PLAN for FTS5, composite indexes, cursor pushdown, and nickname query', async () => {
    // 1. Cross-conversation 3+ char search (first page: messages FTS5 + homepage nickname query)
    const traceCrossFts: QueryTrace = { batches: [], singles: [] };
    const crossFtsRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 量子计算`)}`,
      { userId: aliceId, targetDb: createTracingD1(db, traceCrossFts) },
    );
    assert.equal(crossFtsRes.status, 200);
    assert.equal(traceCrossFts.batches.length, 1);
    assert.equal(traceCrossFts.batches[0].length, 2);

    const [ftsMsgStmt, nicknameConvStmt] = traceCrossFts.batches[0];
    const ftsPlan = await getQueryPlan(db, ftsMsgStmt.sql, ftsMsgStmt.params);
    assert.ok(
      ftsPlan.some((line) => line.includes('direct_messages_fts')),
      `Expected cross-conv 3+ char search to use direct_messages_fts, got:\n${ftsPlan.join('\n')}`,
    );
    assert.ok(
      !ftsPlan.some((line) => line.includes('COMPOUND QUERY')),
      `Expected FTS5 path to avoid UNION ALL full-history scan, got:\n${ftsPlan.join('\n')}`,
    );

    const nicknamePlan = await getQueryPlan(
      db,
      nicknameConvStmt.sql,
      nicknameConvStmt.params,
    );
    assert.ok(
      nicknamePlan.some((line) => line.includes('idx_dm_conv_created_desc_id')),
      `Expected homepage nickname query to use idx_dm_conv_created_desc_id, got:\n${nicknamePlan.join('\n')}`,
    );
    assert.ok(
      !nicknamePlan.some((line) =>
        line.includes('USE TEMP B-TREE FOR GROUP BY'),
      ),
      `Expected homepage nickname query to eliminate USE TEMP B-TREE FOR GROUP BY, got:\n${nicknamePlan.join('\n')}`,
    );

    // 2. Single-conversation short-term (< 3 char) search -> idx_dm_conv_created_desc_id, NO TEMP B-TREE
    const traceSingleShort: QueryTrace = { batches: [], singles: [] };
    const singleShortRes = await req(
      `/api/messages/search?q=${encodeURIComponent('喝茶')}&peerId=${encodeURIComponent(bobId)}&limit=2`,
      { userId: aliceId, targetDb: createTracingD1(db, traceSingleShort) },
    );
    assert.equal(singleShortRes.status, 200);
    const singleShortData = (await singleShortRes.json()) as {
      messages: Array<{ id: string }>;
      nextCursor: string | null;
    };
    assert.equal(singleShortData.messages.length, 2);
    assert.ok(singleShortData.nextCursor);

    const singleShortStmt = traceSingleShort.singles.find((s) =>
      s.sql.includes('FROM direct_messages dm'),
    );
    assert.ok(singleShortStmt, 'Expected single-conv LIKE statement');
    const singleShortPlan = await getQueryPlan(
      db,
      singleShortStmt.sql,
      singleShortStmt.params,
    );
    assert.ok(
      singleShortPlan.some((line) =>
        line.includes('idx_dm_conv_created_desc_id'),
      ),
      `Expected single-conv search to use idx_dm_conv_created_desc_id, got:\n${singleShortPlan.join('\n')}`,
    );
    assert.ok(
      !singleShortPlan.some((line) => line.includes('USE TEMP B-TREE')),
      `Expected single-conv search to avoid TEMP B-TREE sorting, got:\n${singleShortPlan.join('\n')}`,
    );

    // 3. Cross-conversation short-term (< 3 char) fallback with cursor -> idx_dm_receiver_created_id with cursor pushdown
    const traceCrossShortCursor: QueryTrace = { batches: [], singles: [] };
    const crossShortRes = await req(
      `/api/messages/search?q=${encodeURIComponent('喝茶')}&cursor=${encodeURIComponent(singleShortData.nextCursor)}&limit=2`,
      { userId: aliceId, targetDb: createTracingD1(db, traceCrossShortCursor) },
    );
    assert.equal(crossShortRes.status, 200);
    const crossShortStmt = traceCrossShortCursor.singles.find((s) =>
      s.sql.includes('visible_messages'),
    );
    assert.ok(crossShortStmt, 'Expected cross-conv short-term LIKE statement');
    const crossShortPlan = await getQueryPlan(
      db,
      crossShortStmt.sql,
      crossShortStmt.params,
    );
    assert.ok(
      crossShortPlan.some(
        (line) =>
          line.includes('idx_dm_receiver_created_id') &&
          line.includes('receiver_id=?') &&
          line.includes('created_at'),
      ),
      `Expected cross-conv short-term receiver branch to push cursor into idx_dm_receiver_created_id, got:\n${crossShortPlan.join('\n')}`,
    );
  });
});
