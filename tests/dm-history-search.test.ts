import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { buildConversationKey, messageRoutes } from '../src/routes/messages';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);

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

describe('DM history search API & aroundMessageId context loading', () => {
  let db: D1Database;
  let disposeProxy: () => Promise<void>;
  const rt = createMockRealtimeAndExec();

  const tag = `dmsearch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const aliceId = `${tag}_alice`;
  const bobId = `${tag}_bob`;
  const carolId = `${tag}_carol`;
  const blockedId = `${tag}_blocked`;
  const strangerId = `${tag}_stranger`;
  const outsiderId = `${tag}_outsider`;
  const allUserIds = [
    aliceId,
    bobId,
    carolId,
    blockedId,
    strangerId,
    outsiderId,
  ];
  const tokens = new Map<string, string>();

  async function req(
    pathname: string,
    options?: { method?: string; userId?: string; body?: unknown },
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
        DB: db,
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
    recalledAt?: string | null;
    deletedBySender?: number;
    deletedByReceiver?: number;
  }) {
    const convKey = buildConversationKey(params.senderId, params.receiverId);
    await db
      .prepare(
        `INSERT INTO direct_messages
          (id, conversation_key, sender_id, receiver_id, content, images_json, recalled_at, deleted_by_sender, deleted_by_receiver, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, 1, ?)`,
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
        params.createdAt,
      )
      .run();
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: 'wrangler.toml',
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const names: Record<string, string> = {
      [aliceId]: `${tag}_Alice`,
      [bobId]: `${tag}_Bob_Designer`,
      [carolId]: `${tag}_Carol_Photo`,
      [blockedId]: `${tag}_Blocked_Peer`,
      [strangerId]: `${tag}_Stranger_Req`,
      [outsiderId]: `${tag}_Outsider`,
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

    // Alice blocks blockedId
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(aliceId, blockedId, now)
      .run();

    // Stranger conversation is in Alice's requests box
    await db
      .prepare(
        `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, updated_at)
         VALUES (?, ?, 'request', ?)`,
      )
      .bind(aliceId, strangerId, now)
      .run();

    // Seed messages between Alice and Bob (12 messages for aroundMessageId + pagination + filters)
    const baseMs = Date.parse('2026-06-01T10:00:00.000Z');
    const ts = (offsetSec: number) =>
      new Date(baseMs + offsetSec * 1000).toISOString();

    await insertDm({
      id: `${tag}_ab_01`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 项目计划第一版 火星基地`,
      createdAt: ts(1),
    });
    await insertDm({
      id: `${tag}_ab_02`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 收到，火星基地链接 https://example.com/mars`,
      createdAt: ts(2),
    });
    await insertDm({
      id: `${tag}_ab_03`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 折扣100%_test\\path 字面通配符验证`,
      createdAt: ts(3),
    });
    await insertDm({
      id: `${tag}_ab_04`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 折扣1000XtestXpath 非通配符干扰项`,
      createdAt: ts(4),
    });
    // Recalled message (content cleared, recalled_at set)
    await insertDm({
      id: `${tag}_ab_05`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 火星基地已撤回内容`,
      createdAt: ts(5),
      recalledAt: ts(6),
    });
    // One-sided deleted by Alice (sender)
    await insertDm({
      id: `${tag}_ab_06`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 仅Alice删除的秘密记录`,
      createdAt: ts(7),
      deletedBySender: 1,
    });
    // Identical timestamp tie-breaker messages for cursor stability
    await insertDm({
      id: `${tag}_ab_07a`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 游标分页关键词 A`,
      createdAt: ts(10),
    });
    await insertDm({
      id: `${tag}_ab_07b`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 游标分页关键词 B`,
      createdAt: ts(10),
    });
    await insertDm({
      id: `${tag}_ab_08`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 游标分页关键词 C`,
      createdAt: ts(11),
    });
    await insertDm({
      id: `${tag}_ab_09`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 游标分页关键词 D`,
      createdAt: ts(12),
    });
    await insertDm({
      id: `${tag}_ab_10`,
      senderId: bobId,
      receiverId: aliceId,
      content: `${tag} 游标分页关键词 E`,
      createdAt: ts(13),
    });
    // Single-char / 2-char CJK + case-insensitive ASCII
    await insertDm({
      id: `${tag}_ab_11`,
      senderId: aliceId,
      receiverId: bobId,
      content: `${tag} 周末去喝茶 ReactTypeScript`,
      createdAt: ts(14),
    });

    // Carol message (different conversation)
    await insertDm({
      id: `${tag}_ac_01`,
      senderId: carolId,
      receiverId: aliceId,
      content: `${tag} 火星基地摄影器材清单`,
      createdAt: ts(15),
    });

    // Blocked peer message
    await insertDm({
      id: `${tag}_ablk_01`,
      senderId: blockedId,
      receiverId: aliceId,
      content: `${tag} 火星基地来自拉黑用户`,
      createdAt: ts(16),
    });

    // Stranger request message
    await insertDm({
      id: `${tag}_astr_01`,
      senderId: strangerId,
      receiverId: aliceId,
      content: `${tag} 火星基地来自消息请求`,
      createdAt: ts(17),
    });

    // Outsider private DM with Carol (Alice is NOT a participant)
    await insertDm({
      id: `${tag}_oc_01`,
      senderId: outsiderId,
      receiverId: carolId,
      content: `${tag} 火星基地第三方私密消息`,
      createdAt: ts(18),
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

  it('rejects unauthenticated and invalid search requests', async () => {
    const unauth = await req(`/api/messages/search?q=${tag}`);
    assert.equal(unauth.status, 401);

    const emptyQ = await req('/api/messages/search?q=%20%20', {
      userId: aliceId,
    });
    assert.equal(emptyQ.status, 400);

    const tooLong = await req(
      `/api/messages/search?q=${encodeURIComponent('a'.repeat(101))}`,
      { userId: aliceId },
    );
    assert.equal(tooLong.status, 400);

    const badLimit = await req(`/api/messages/search?q=${tag}&limit=51`, {
      userId: aliceId,
    });
    assert.equal(badLimit.status, 400);

    const badBox = await req(`/api/messages/search?q=${tag}&box=archive`, {
      userId: aliceId,
    });
    assert.equal(badBox.status, 400);

    const badCursor = await req(`/api/messages/search?q=${tag}&cursor=bad`, {
      userId: aliceId,
    });
    assert.equal(badCursor.status, 400);

    const selfPeer = await req(
      `/api/messages/search?q=${tag}&peerId=${encodeURIComponent(aliceId)}`,
      { userId: aliceId },
    );
    assert.equal(selfPeer.status, 400);
  });

  it('enforces participant isolation, recalled/deleted/blocked filtering, and box separation', async () => {
    const inboxRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 火星基地`)}`,
      { userId: aliceId },
    );
    assert.equal(inboxRes.status, 200);
    const inboxData = (await inboxRes.json()) as {
      messages: Array<{ id: string }>;
      conversations: Array<{ peer: { id: string } }>;
    };
    const inboxIds = inboxData.messages.map((m) => m.id);
    assert.deepEqual(inboxIds, [
      `${tag}_ac_01`,
      `${tag}_ab_02`,
      `${tag}_ab_01`,
    ]);
    // Recalled, blocked, request-box, and outsider-only messages are all excluded
    assert.ok(!inboxIds.includes(`${tag}_ab_05`));
    assert.ok(!inboxIds.includes(`${tag}_ablk_01`));
    assert.ok(!inboxIds.includes(`${tag}_astr_01`));
    assert.ok(!inboxIds.includes(`${tag}_oc_01`));

    // Requests box returns stranger message only
    const reqBoxRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 火星基地`)}&box=requests`,
      { userId: aliceId },
    );
    assert.equal(reqBoxRes.status, 200);
    const reqBoxData = (await reqBoxRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      reqBoxData.messages.map((m) => m.id),
      [`${tag}_astr_01`],
    );

    // One-sided soft-delete: invisible to Alice, still visible to Bob
    const aliceDeletedRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 仅Alice删除的秘密记录`)}`,
      { userId: aliceId },
    );
    const aliceDeletedData = (await aliceDeletedRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(aliceDeletedData.messages, []);

    const bobDeletedRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 仅Alice删除的秘密记录`)}`,
      { userId: bobId },
    );
    const bobDeletedData = (await bobDeletedRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      bobDeletedData.messages.map((m) => m.id),
      [`${tag}_ab_06`],
    );

    // Outsider cannot see Alice/Bob messages
    const outsiderRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 火星基地`)}`,
      { userId: outsiderId },
    );
    const outsiderData = (await outsiderRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      outsiderData.messages.map((m) => m.id),
      [`${tag}_oc_01`],
    );
  });

  it('supports peerId scoping, SQL LIKE wildcard escaping, CJK 2-char & case-insensitive multi-keyword AND', async () => {
    // peerId scopes strictly to Alice-Bob
    const peerRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 火星基地`)}&peerId=${encodeURIComponent(bobId)}`,
      { userId: aliceId },
    );
    assert.equal(peerRes.status, 200);
    const peerData = (await peerRes.json()) as {
      messages: Array<{ id: string }>;
      conversations: unknown[];
    };
    assert.deepEqual(
      peerData.messages.map((m) => m.id),
      [`${tag}_ab_02`, `${tag}_ab_01`],
    );
    assert.deepEqual(peerData.conversations, []);

    // Wildcard characters % _ \ must match literally, not match ab_04
    const wildcardRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 100%_test\\path`)}`,
      { userId: aliceId },
    );
    assert.equal(wildcardRes.status, 200);
    const wildcardData = (await wildcardRes.json()) as {
      messages: Array<{ id: string }>;
    };
    assert.deepEqual(
      wildcardData.messages.map((m) => m.id),
      [`${tag}_ab_03`],
    );

    // 2-char CJK + case-insensitive ASCII multi-term AND
    const multiRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag} 喝茶 reacttypescript`)}`,
      { userId: aliceId },
    );
    assert.equal(multiRes.status, 200);
    const multiData = (await multiRes.json()) as {
      messages: Array<{ id: string }>;
      terms: string[];
    };
    assert.deepEqual(
      multiData.messages.map((m) => m.id),
      [`${tag}_ab_11`],
    );
    assert.equal(multiData.terms.length, 3);

    // Conversation nickname match on cross-conversation search excludes blocked peer
    const convMatchRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag}_Bob_Designer`)}`,
      { userId: aliceId },
    );
    const convMatchData = (await convMatchRes.json()) as {
      conversations: Array<{ peer: { id: string } }>;
    };
    assert.deepEqual(
      convMatchData.conversations.map((c) => c.peer.id),
      [bobId],
    );

    const blockedConvRes = await req(
      `/api/messages/search?q=${encodeURIComponent(`${tag}_Blocked_Peer`)}`,
      { userId: aliceId },
    );
    const blockedConvData = (await blockedConvRes.json()) as {
      conversations: Array<{ peer: { id: string } }>;
    };
    assert.deepEqual(blockedConvData.conversations, []);
  });

  it('paginates stably with cursor without duplicates or omissions across equal timestamps', async () => {
    const collectedIds: string[] = [];
    let cursor: string | null = null;
    let pages = 0;

    do {
      const sp = new URLSearchParams({
        q: `${tag} 游标分页关键词`,
        limit: '2',
      });
      if (cursor) sp.set('cursor', cursor);
      const res = await req(`/api/messages/search?${sp.toString()}`, {
        userId: aliceId,
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        messages: Array<{ id: string }>;
        hasMore: boolean;
        nextCursor: string | null;
      };
      collectedIds.push(...data.messages.map((m) => m.id));
      cursor = data.hasMore ? data.nextCursor : null;
      pages += 1;
    } while (cursor && pages < 10);

    assert.equal(pages, 3);
    assert.deepEqual(collectedIds, [
      `${tag}_ab_10`,
      `${tag}_ab_09`,
      `${tag}_ab_08`,
      `${tag}_ab_07b`,
      `${tag}_ab_07a`,
    ]);
  });

  it('loads centered context via aroundMessageId and directional pages via beforeMessageId/afterMessageId', async () => {
    // Reject conflicting anchor params
    const conflictRes = await req(
      `/api/messages/with/${encodeURIComponent(bobId)}?aroundMessageId=${tag}_ab_07a&beforeMessageId=${tag}_ab_07b`,
      { userId: aliceId },
    );
    assert.equal(conflictRes.status, 400);

    // Reject deleted-for-self anchor with 404
    const deletedAnchorRes = await req(
      `/api/messages/with/${encodeURIComponent(bobId)}?aroundMessageId=${tag}_ab_06`,
      { userId: aliceId },
    );
    assert.equal(deletedAnchorRes.status, 404);

    // Reject foreign-conversation anchor with 404
    const foreignAnchorRes = await req(
      `/api/messages/with/${encodeURIComponent(bobId)}?aroundMessageId=${tag}_ac_01`,
      { userId: aliceId },
    );
    assert.equal(foreignAnchorRes.status, 404);

    // Alice's visible messages with Bob (11 total: ab_01..ab_05, ab_07a, ab_07b, ab_08..ab_11)
    // Center around ab_07a with limit=5 -> beforeLimit=2 (ab_04, ab_05), anchor (ab_07a), afterLimit=2 (ab_07b, ab_08)
    const aroundRes = await req(
      `/api/messages/with/${encodeURIComponent(bobId)}?aroundMessageId=${tag}_ab_07a&limit=5`,
      { userId: aliceId },
    );
    assert.equal(aroundRes.status, 200);
    const aroundData = (await aroundRes.json()) as {
      messages: Array<{ id: string }>;
      hasMore: boolean;
      hasOlder: boolean;
      hasNewer: boolean;
      anchorMessageId: string | null;
      total: number;
    };
    assert.equal(aroundData.anchorMessageId, `${tag}_ab_07a`);
    assert.equal(aroundData.total, 11);
    assert.equal(aroundData.hasOlder, true);
    assert.equal(aroundData.hasMore, true);
    assert.equal(aroundData.hasNewer, true);
    assert.deepEqual(
      aroundData.messages.map((m) => m.id),
      [
        `${tag}_ab_04`,
        `${tag}_ab_05`,
        `${tag}_ab_07a`,
        `${tag}_ab_07b`,
        `${tag}_ab_08`,
      ],
    );

    // Load older before ab_04 -> ab_01, ab_02, ab_03 with hasOlder=false
    const olderRes = await req(
      `/api/messages/with/${encodeURIComponent(bobId)}?beforeMessageId=${tag}_ab_04&limit=5`,
      { userId: aliceId },
    );
    assert.equal(olderRes.status, 200);
    const olderData = (await olderRes.json()) as {
      messages: Array<{ id: string }>;
      hasOlder: boolean;
      hasNewer: boolean;
    };
    assert.equal(olderData.hasOlder, false);
    assert.equal(olderData.hasNewer, true);
    assert.deepEqual(
      olderData.messages.map((m) => m.id),
      [`${tag}_ab_01`, `${tag}_ab_02`, `${tag}_ab_03`],
    );

    // Load newer after ab_08 -> ab_09, ab_10, ab_11 with hasNewer=false
    const newerRes = await req(
      `/api/messages/with/${encodeURIComponent(bobId)}?afterMessageId=${tag}_ab_08&limit=5`,
      { userId: aliceId },
    );
    assert.equal(newerRes.status, 200);
    const newerData = (await newerRes.json()) as {
      messages: Array<{ id: string }>;
      hasOlder: boolean;
      hasNewer: boolean;
    };
    assert.equal(newerData.hasOlder, true);
    assert.equal(newerData.hasNewer, false);
    assert.deepEqual(
      newerData.messages.map((m) => m.id),
      [`${tag}_ab_09`, `${tag}_ab_10`, `${tag}_ab_11`],
    );
  });
});
