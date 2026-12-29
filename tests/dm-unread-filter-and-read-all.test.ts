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
import {
  getDmConversationState,
  parseUserCountResultMap,
} from '../src/lib/dm-conversation-state';
import type { RealtimeServerEvent } from '../src/lib/realtime';
import {
  buildMessagesUnreadCountsBatchStatement,
  getMessagesUnreadCount,
  messageRoutes,
} from '../src/routes/messages';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);
app.route('/api/notifications', notificationRoutes);

function createMockRealtimeAndExec() {
  const pushes: Array<{ userId: string; event: RealtimeServerEvent }> = [];
  const pending: Promise<unknown>[] = [];

  const namespace = {
    idFromName(name: string) {
      return name as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: unknown) {
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          const userId = String(id);
          if (typeof init?.body === 'string') {
            pushes.push({
              userId,
              event: JSON.parse(init.body) as RealtimeServerEvent,
            });
          }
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
    pushes,
    async flush() {
      await Promise.allSettled(pending.splice(0, pending.length));
    },
    clear() {
      pushes.length = 0;
    },
  };
}

describe('DM unread filter, manual mark-as-unread, and read-all APIs', () => {
  let db: D1Database;
  let disposeProxy: () => Promise<void>;
  const rt = createMockRealtimeAndExec();

  const tag = `dmunread_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const meId = `${tag}_me`;
  const peerAId = `${tag}_peer_a`;
  const peerBId = `${tag}_peer_b`;
  const peerCId = `${tag}_peer_c`;
  const mutedPeerId = `${tag}_muted`;
  const strangerId = `${tag}_stranger`;
  const allUserIds = [meId, peerAId, peerBId, peerCId, mutedPeerId, strangerId];
  const tokens = new Map<string, string>();

  async function req(
    pathname: string,
    options?: {
      method?: string;
      userId?: string;
      body?: unknown;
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
        DB: db,
        USER_REALTIME: rt.namespace,
      } as never,
      rt.executionCtx,
    );
    await rt.flush();
    return res;
  }

  before(async () => {
    const proxy = await getPlatformProxy();
    db = proxy.env.DB as D1Database;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();

    for (const id of allUserIds) {
      const nickname = `User_${id.slice(-8)}`;
      await db
        .prepare(
          'INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          now,
          now,
        )
        .run();
      await db
        .prepare(
          "INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at) VALUES (?, '', '', 'everyone', ?)",
        )
        .bind(id, now)
        .run();

      const rawToken = `tok_${id}`;
      tokens.set(id, rawToken);
      const tokenHash = await sha256Hex(rawToken);
      await db
        .prepare(
          'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(`sess_${id}`, id, tokenHash, expiresAt, now)
        .run();
    }

    // me follows peerA, peerB, peerC, mutedPeer so their DMs land in inbox ('accepted')
    for (const pid of [peerAId, peerBId, peerCId, mutedPeerId]) {
      await db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(meId, pid, now)
        .run();
    }
  });

  after(async () => {
    try {
      const ph = allUserIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM direct_messages WHERE sender_id IN (${ph}) OR receiver_id IN (${ph})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM dm_conversation_states WHERE user_id IN (${ph}) OR peer_id IN (${ph})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM user_profiles WHERE user_id IN (${ph})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...allUserIds)
        .run();
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('applies migration 0138 with nullable marked_unread_at column and composite index', async () => {
    const colInfo = await db
      .prepare('PRAGMA table_info(dm_conversation_states)')
      .all<{ name: string; notnull: number }>();
    const col = (colInfo.results ?? []).find(
      (c) => c.name === 'marked_unread_at',
    );
    assert.ok(col, 'marked_unread_at column should exist');
    assert.equal(col.notnull, 0, 'marked_unread_at should be nullable');

    const idxInfo = await db
      .prepare('PRAGMA index_list(dm_conversation_states)')
      .all<{ name: string }>();
    assert.ok(
      (idxInfo.results ?? []).some(
        (idx) => idx.name === 'idx_dm_conversation_states_user_marked_unread',
      ),
      'idx_dm_conversation_states_user_marked_unread index should exist',
    );
  });

  it('supports manual mark-as-unread without regressing direct_messages.is_read, prevents double counting, and respects mute/request guards', async () => {
    // peerA sends a message to me, and me reads it
    const sendARes = await req(`/api/messages/with/${meId}`, {
      method: 'POST',
      userId: peerAId,
      body: { content: 'Hello from A' },
    });
    assert.equal(sendARes.status, 201);
    const sendAJson = (await sendARes.json()) as {
      message: { id: string };
    };

    const readARes = await req(`/api/messages/with/${peerAId}/read`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(readARes.status, 200);
    assert.equal(await getMessagesUnreadCount(db, meId), 0);

    // me sends a message to peerB (me is the last sender, 0 incoming messages from peerB)
    const sendBRes = await req(`/api/messages/with/${peerBId}`, {
      method: 'POST',
      userId: meId,
      body: { content: 'Ping B from me' },
    });
    assert.equal(sendBRes.status, 201);

    // stranger sends a message to me (lands in requests)
    const sendStrangerRes = await req(`/api/messages/with/${meId}`, {
      method: 'POST',
      userId: strangerId,
      body: { content: 'Stranger hello' },
    });
    assert.equal(sendStrangerRes.status, 201);

    // 1) Guard checks on POST /with/:peerId/unread
    const unauthRes = await req(`/api/messages/with/${peerAId}/unread`, {
      method: 'POST',
    });
    assert.equal(unauthRes.status, 401);

    const selfRes = await req(`/api/messages/with/${meId}/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(selfRes.status, 400);

    const missingRes = await req(`/api/messages/with/${tag}_missing/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(missingRes.status, 404);

    const strangerUnreadRes = await req(
      `/api/messages/with/${strangerId}/unread`,
      {
        method: 'POST',
        userId: meId,
      },
    );
    assert.equal(strangerUnreadRes.status, 409);

    // 2) Mark peerA as unread: is_read stays 1, dm:unread pushed to me ONLY, no dm:peer_read
    rt.clear();
    const unreadARes = await req(`/api/messages/with/${peerAId}/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(unreadARes.status, 200);
    const unreadAJson = (await unreadARes.json()) as {
      ok: boolean;
      peerId: string;
      markedUnread: boolean;
      markedUnreadAt: string;
      totalUnread: number;
    };
    assert.equal(unreadAJson.ok, true);
    assert.equal(unreadAJson.markedUnread, true);
    assert.ok(unreadAJson.markedUnreadAt);
    assert.equal(unreadAJson.totalUnread, 1);

    // Verify direct_messages.is_read was NOT regressed
    const msgARow = await db
      .prepare('SELECT is_read FROM direct_messages WHERE id = ?')
      .bind(sendAJson.message.id)
      .first<{ is_read: number }>();
    assert.equal(msgARow?.is_read, 1);

    // Verify realtime events: dm:unread to me, NO dm:peer_read to peerA
    assert.ok(
      rt.pushes.some(
        (p) =>
          p.userId === meId &&
          p.event.type === 'dm:unread' &&
          p.event.peerId === peerAId &&
          p.event.totalUnread === 1,
      ),
    );
    assert.equal(
      rt.pushes.some(
        (p) => p.userId === peerAId && p.event.type === 'dm:peer_read',
      ),
      false,
    );

    // Verify getDmConversationState reads markedUnread / markedUnreadAt
    const stateA = await getDmConversationState(db, meId, peerAId);
    assert.equal(stateA.markedUnread, true);
    assert.equal(stateA.markedUnreadAt, unreadAJson.markedUnreadAt);

    // Verify global /api/notifications/unread-count and batch helper agree
    const notifRes = await req('/api/notifications/unread-count', {
      userId: meId,
    });
    assert.equal(notifRes.status, 200);
    const notifJson = (await notifRes.json()) as { messagesUnread: number };
    assert.equal(notifJson.messagesUnread, 1);

    const batchRes = await buildMessagesUnreadCountsBatchStatement(db, [
      meId,
    ]).all();
    const batchMap = parseUserCountResultMap(batchRes);
    assert.equal(batchMap.get(meId), 1);

    // 3) Mark peerB (where me sent the last message, 0 incoming) as unread -> totalUnread becomes 2
    const unreadBRes = await req(`/api/messages/with/${peerBId}/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(unreadBRes.status, 200);
    const unreadBJson = (await unreadBRes.json()) as { totalUnread: number };
    assert.equal(unreadBJson.totalUnread, 2);

    // 4) Anti-double-counting: peerA sends a new unread message while peerA is already marked_unread_at != NULL
    //    totalUnread should be 1 (peerA real unread message) + 1 (peerB manual unread) = 2 (NOT 3!)
    const sendA2Res = await req(`/api/messages/with/${meId}`, {
      method: 'POST',
      userId: peerAId,
      body: { content: 'Second message from A' },
    });
    assert.equal(sendA2Res.status, 201);
    assert.equal(await getMessagesUnreadCount(db, meId), 2);

    const batchRes2 = await buildMessagesUnreadCountsBatchStatement(db, [
      meId,
    ]).all();
    assert.equal(parseUserCountResultMap(batchRes2).get(meId), 2);

    // 5) Muted conversation: mark mutedPeer as unread -> visible in list, does NOT add to totalUnread
    await req(`/api/messages/with/${mutedPeerId}`, {
      method: 'POST',
      userId: meId,
      body: { content: 'Hello muted peer' },
    });
    await req(`/api/messages/with/${mutedPeerId}/mute`, {
      method: 'PUT',
      userId: meId,
    });
    const unreadMutedRes = await req(
      `/api/messages/with/${mutedPeerId}/unread`,
      {
        method: 'POST',
        userId: meId,
      },
    );
    assert.equal(unreadMutedRes.status, 200);
    const unreadMutedJson = (await unreadMutedRes.json()) as {
      markedUnread: boolean;
      totalUnread: number;
    };
    assert.equal(unreadMutedJson.markedUnread, true);
    assert.equal(unreadMutedJson.totalUnread, 2);
  });

  it('filters GET /api/messages/conversations with unreadOnly=1 and readState=unread, validates bad params, and keeps totalUnread accurate across pages', async () => {
    // Add a read conversation with peerC so we have both read and unread conversations
    await req(`/api/messages/with/${peerCId}`, {
      method: 'POST',
      userId: meId,
      body: { content: 'Read conversation with C' },
    });

    // Validation checks -> 400
    const badUnreadOnly = await req(
      '/api/messages/conversations?unreadOnly=maybe',
      { userId: meId },
    );
    assert.equal(badUnreadOnly.status, 400);

    const badReadState = await req(
      '/api/messages/conversations?readState=invalid',
      { userId: meId },
    );
    assert.equal(badReadState.status, 400);

    const conflictParams = await req(
      '/api/messages/conversations?unreadOnly=0&readState=unread',
      { userId: meId },
    );
    assert.equal(conflictParams.status, 400);

    // unreadOnly=1 should return peerA (unreadCount=1), peerB (markedUnread=true), mutedPeer (markedUnread=true), and NOT peerC
    const unreadPage1Res = await req(
      '/api/messages/conversations?unreadOnly=1&limit=2&offset=0',
      { userId: meId },
    );
    assert.equal(unreadPage1Res.status, 200);
    const unreadPage1 = (await unreadPage1Res.json()) as {
      conversations: Array<{
        peer: { id: string };
        unreadCount: number;
        markedUnread: boolean;
        markedUnreadAt: string | null;
      }>;
      totalUnread: number;
      hasMore: boolean;
      unreadOnly: boolean;
    };
    assert.equal(unreadPage1.unreadOnly, true);
    assert.equal(unreadPage1.conversations.length, 2);
    assert.equal(unreadPage1.hasMore, true);
    assert.equal(unreadPage1.totalUnread, 2);

    const unreadPage2Res = await req(
      '/api/messages/conversations?readState=unread&limit=2&offset=2',
      { userId: meId },
    );
    assert.equal(unreadPage2Res.status, 200);
    const unreadPage2 = (await unreadPage2Res.json()) as {
      conversations: Array<{
        peer: { id: string };
        unreadCount: number;
        markedUnread: boolean;
      }>;
      totalUnread: number;
      hasMore: boolean;
    };
    assert.equal(unreadPage2.conversations.length, 1);
    assert.equal(unreadPage2.hasMore, false);
    assert.equal(unreadPage2.totalUnread, 2);

    const allFilteredPeerIds = new Set([
      ...unreadPage1.conversations.map((c) => c.peer.id),
      ...unreadPage2.conversations.map((c) => c.peer.id),
    ]);
    assert.equal(allFilteredPeerIds.has(peerAId), true);
    assert.equal(allFilteredPeerIds.has(peerBId), true);
    assert.equal(allFilteredPeerIds.has(mutedPeerId), true);
    assert.equal(allFilteredPeerIds.has(peerCId), false);
  });

  it('clears marked_unread_at on POST /read, on reply, and on DELETE /with/:peerId', async () => {
    // 1) POST /with/:peerBId/read clears manual unread without emitting dm:peer_read (since 0 direct_messages updated)
    rt.clear();
    const readBRes = await req(`/api/messages/with/${peerBId}/read`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(readBRes.status, 200);
    const readBJson = (await readBRes.json()) as { totalUnread: number };
    assert.equal(readBJson.totalUnread, 1); // only peerA's 1 unread message remains
    const stateB = await getDmConversationState(db, meId, peerBId);
    assert.equal(stateB.markedUnread, false);
    assert.equal(stateB.markedUnreadAt, null);
    assert.ok(
      rt.pushes.some(
        (p) =>
          p.userId === meId &&
          p.event.type === 'dm:read' &&
          p.event.peerId === peerBId &&
          p.event.totalUnread === 1,
      ),
    );
    assert.equal(
      rt.pushes.some(
        (p) => p.userId === peerBId && p.event.type === 'dm:peer_read',
      ),
      false,
    );

    // 2) Mark peerB unread again, then reply to peerB -> sending clears sender's marked_unread_at
    await req(`/api/messages/with/${peerBId}/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(
      (await getDmConversationState(db, meId, peerBId)).markedUnread,
      true,
    );

    const replyBRes = await req(`/api/messages/with/${peerBId}`, {
      method: 'POST',
      userId: meId,
      body: { content: 'Replying clears manual unread' },
    });
    assert.equal(replyBRes.status, 201);
    assert.equal(
      (await getDmConversationState(db, meId, peerBId)).markedUnread,
      false,
    );

    // 3) Mark peerC unread, then DELETE /with/:peerCId -> leaving clears marked_unread_at
    await req(`/api/messages/with/${peerCId}/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(
      (await getDmConversationState(db, meId, peerCId)).markedUnread,
      true,
    );

    const leaveCRes = await req(`/api/messages/with/${peerCId}`, {
      method: 'DELETE',
      userId: meId,
    });
    assert.equal(leaveCRes.status, 200);
    assert.equal(
      (await getDmConversationState(db, meId, peerCId)).markedUnread,
      false,
    );
  });

  it('POST /api/messages/read-all atomically clears inbox unread messages and manual marks without affecting requests, and supports box=requests/all', async () => {
    // Setup: peerA has 1 unread message + marked_unread_at, peerB marked unread, mutedPeer marked unread, stranger has 1 unread request message
    await req(`/api/messages/with/${peerBId}/unread`, {
      method: 'POST',
      userId: meId,
    });
    assert.equal(await getMessagesUnreadCount(db, meId), 2);

    // Invalid box -> 400
    const badBoxRes = await req('/api/messages/read-all', {
      method: 'POST',
      userId: meId,
      body: { box: 'invalid' },
    });
    assert.equal(badBoxRes.status, 400);

    // Default read-all (inbox)
    rt.clear();
    const readAllInboxRes = await req('/api/messages/read-all', {
      method: 'POST',
      userId: meId,
    });
    assert.equal(readAllInboxRes.status, 200);
    const readAllInboxJson = (await readAllInboxRes.json()) as {
      ok: boolean;
      box: string;
      updatedCount: number;
      totalUnread: number;
    };
    assert.equal(readAllInboxJson.ok, true);
    assert.equal(readAllInboxJson.box, 'inbox');
    assert.ok(readAllInboxJson.updatedCount >= 3);
    assert.equal(readAllInboxJson.totalUnread, 0);

    // Realtime event dm:read_all emitted to me
    assert.ok(
      rt.pushes.some(
        (p) =>
          p.userId === meId &&
          p.event.type === 'dm:read_all' &&
          p.event.box === 'inbox' &&
          p.event.totalUnread === 0,
      ),
    );

    // Unread filter in inbox is now completely empty
    const emptyUnreadRes = await req(
      '/api/messages/conversations?unreadOnly=1',
      { userId: meId },
    );
    const emptyUnreadJson = (await emptyUnreadRes.json()) as {
      conversations: unknown[];
      totalUnread: number;
    };
    assert.equal(emptyUnreadJson.conversations.length, 0);
    assert.equal(emptyUnreadJson.totalUnread, 0);

    // Stranger request message was NOT marked read by inbox read-all!
    const reqListRes = await req('/api/messages/conversations?box=requests', {
      userId: meId,
    });
    const reqListJson = (await reqListRes.json()) as {
      conversations: Array<{ peer: { id: string }; unreadCount: number }>;
    };
    const strangerConv = reqListJson.conversations.find(
      (c) => c.peer.id === strangerId,
    );
    assert.ok(strangerConv);
    assert.equal(strangerConv.unreadCount, 1);

    // Explicit box='requests' clears stranger request unread
    const readAllReqRes = await req('/api/messages/read-all', {
      method: 'POST',
      userId: meId,
      body: { box: 'requests' },
    });
    assert.equal(readAllReqRes.status, 200);
    const reqListAfterRes = await req(
      '/api/messages/conversations?box=requests',
      { userId: meId },
    );
    const reqListAfterJson = (await reqListAfterRes.json()) as {
      conversations: Array<{ peer: { id: string }; unreadCount: number }>;
    };
    const strangerConvAfter = reqListAfterJson.conversations.find(
      (c) => c.peer.id === strangerId,
    );
    assert.equal(strangerConvAfter?.unreadCount, 0);
  });
});
