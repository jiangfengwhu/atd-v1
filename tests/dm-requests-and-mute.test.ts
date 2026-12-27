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
import { getDmConversationState } from '../src/lib/dm-conversation-state';
import type { RealtimeServerEvent } from '../src/lib/realtime';
import { buildConversationKey, messageRoutes } from '../src/routes/messages';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/messages', messageRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/posts', postRoutes);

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

describe('DM conversation states: requests inbox, read receipt guard, and per-conversation mute', () => {
  let db: D1Database;
  let disposeProxy: () => Promise<void>;
  const rt = createMockRealtimeAndExec();

  const tag = `dmstate_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const recipientId = `${tag}_recipient`;
  const strangerId = `${tag}_stranger`;
  const shareStrangerId = `${tag}_share_stranger`;
  const friendId = `${tag}_friend`;
  const legacyPeerId = `${tag}_legacy`;
  const restoreStrangerId = `${tag}_restore_stranger`;
  const leavePeerId = `${tag}_leave_peer`;
  const emptyPeerId = `${tag}_empty_peer`;
  const allUserIds = [
    recipientId,
    strangerId,
    shareStrangerId,
    friendId,
    legacyPeerId,
    restoreStrangerId,
    leavePeerId,
    emptyPeerId,
  ];

  const tokens = new Map<string, string>();
  const publicPostId = `${tag}_post_public`;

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
      } as unknown as AppEnv['Bindings'],
      rt.executionCtx,
    );
    await rt.flush();
    return res;
  }

  before(async () => {
    const proxy = await getPlatformProxy({
      configPath: './wrangler.toml',
      persist: { path: '.wrangler/state/v3' },
    });
    db = proxy.env.DB as D1Database;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const futureExp = new Date(Date.now() + 86_400_000).toISOString();

    for (const uid of allUserIds) {
      const rawToken = `tok_${uid}_${Math.random().toString(36).slice(2)}`;
      tokens.set(uid, rawToken);
      const tokenHash = await sha256Hex(rawToken);
      const nickname = `Nick_${uid.slice(-8)}`;
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          uid,
          `${uid}@example.com`,
          nickname,
          nickname.toLowerCase(),
          uid,
          now,
          now,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, dm_policy, updated_at)
           VALUES (?, '', '', 'everyone', ?)`,
        )
        .bind(uid, now)
        .run();
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), uid, tokenHash, futureExp, now, now)
        .run();
    }

    // Recipient follows friendId (so friendId DMs go directly to inbox)
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(recipientId, friendId, now)
      .run();

    // Seed a legacy pre-migration message from legacyPeerId (unfollowed, NO dm_conversation_states row)
    const legacyConvKey = buildConversationKey(recipientId, legacyPeerId);
    await db
      .prepare(
        `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, is_read, created_at)
         VALUES (?, ?, ?, ?, 'legacy hello', 0, ?)`,
      )
      .bind(
        `${tag}_legacy_msg_1`,
        legacyConvKey,
        legacyPeerId,
        recipientId,
        new Date(Date.now() - 60_000).toISOString(),
      )
      .run();

    // Seed a public post authored by shareStrangerId for DM share tests
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
         VALUES (?, ?, 'Public shareable post', '', ?, ?)`,
      )
      .bind(publicPostId, shareStrangerId, now, now)
      .run();
  });

  after(async () => {
    try {
      const ph = allUserIds.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM direct_message_reactions
           WHERE message_id IN (
             SELECT id FROM direct_messages
             WHERE sender_id IN (${ph}) OR receiver_id IN (${ph})
           )`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(
          `DELETE FROM direct_message_post_shares
           WHERE message_id IN (
             SELECT id FROM direct_messages
             WHERE sender_id IN (${ph}) OR receiver_id IN (${ph})
           )`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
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
        .prepare('DELETE FROM post_metrics WHERE post_id = ?')
        .bind(publicPostId)
        .run();
      await db
        .prepare('DELETE FROM posts WHERE id = ?')
        .bind(publicPostId)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...allUserIds, ...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM user_profiles WHERE user_id IN (${ph})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
        .bind(...allUserIds)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...allUserIds)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('preserves legacy conversations without state rows in inbox and keeps subsequent messages accepted', async () => {
    const inboxRes = await req('/api/messages/conversations', {
      userId: recipientId,
    });
    assert.equal(inboxRes.status, 200);
    const inboxData = (await inboxRes.json()) as {
      conversations: Array<{
        peer: { id: string };
        unreadCount: number;
        requestStatus: string;
        muted: boolean;
      }>;
      totalUnread: number;
      requestCount: number;
      box: string;
    };
    assert.equal(inboxData.box, 'inbox');
    assert.equal(inboxData.requestCount, 0);
    assert.equal(inboxData.totalUnread, 1);
    const legacyConv = inboxData.conversations.find(
      (c) => c.peer.id === legacyPeerId,
    );
    assert.ok(legacyConv);
    assert.equal(legacyConv.requestStatus, 'accepted');
    assert.equal(legacyConv.muted, false);
    assert.equal(legacyConv.unreadCount, 1);

    // Subsequent message from legacyPeerId stays accepted in inbox
    const sendRes = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: legacyPeerId,
      body: { content: 'second legacy message' },
    });
    assert.equal(sendRes.status, 201);

    const inboxAfter = (await (
      await req('/api/messages/conversations', { userId: recipientId })
    ).json()) as typeof inboxData;
    assert.equal(inboxAfter.requestCount, 0);
    assert.equal(inboxAfter.totalUnread, 2);
    assert.ok(inboxAfter.conversations.some((c) => c.peer.id === legacyPeerId));

    // Mark legacy read so baseline unread returns to 0 for subsequent tests
    const readRes = await req(`/api/messages/with/${legacyPeerId}/read`, {
      method: 'POST',
      userId: recipientId,
    });
    assert.equal(readRes.status, 200);
    const readData = (await readRes.json()) as { totalUnread: number };
    assert.equal(readData.totalUnread, 0);
  });

  it('routes unfollowed stranger DM & post-share DM to requests box, excludes from unread, and blocks read receipts until accepted', async () => {
    rt.clear();

    // 1. Stranger sends DM to recipient (dm_policy = everyone, unfollowed)
    const dmRes = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: strangerId,
      body: { content: 'hi from stranger' },
    });
    assert.equal(dmRes.status, 201);

    // Verify realtime dm:new event to recipient carries requestStatus='request', totalUnread=0, requestCount=1
    const recipientDmEvent = rt.pushes.find(
      (p) => p.userId === recipientId && p.event.type === 'dm:new',
    );
    assert.ok(recipientDmEvent && recipientDmEvent.event.type === 'dm:new');
    assert.equal(recipientDmEvent.event.requestStatus, 'request');
    assert.equal(recipientDmEvent.event.isMuted, false);
    assert.equal(recipientDmEvent.event.totalUnread, 0);
    assert.equal(recipientDmEvent.event.requestCount, 1);

    // 2. Another unfollowed stranger shares a post via DM
    const shareRes = await req(`/api/posts/${publicPostId}/share-dm`, {
      method: 'POST',
      userId: shareStrangerId,
      body: { recipientIds: [recipientId], note: 'check this post' },
    });
    assert.equal(shareRes.status, 201);

    // Inbox does not contain either stranger; totalUnread remains 0; requestCount is 2
    const inboxData = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{ peer: { id: string } }>;
      totalUnread: number;
      requestCount: number;
    };
    assert.equal(inboxData.totalUnread, 0);
    assert.equal(inboxData.requestCount, 2);
    assert.equal(
      inboxData.conversations.some(
        (c) => c.peer.id === strangerId || c.peer.id === shareStrangerId,
      ),
      false,
    );

    // Global notifications unread-count also reports messagesUnread = 0
    const notifUnread = (await (
      await req('/api/notifications/unread-count', { userId: recipientId })
    ).json()) as { messagesUnread: number };
    assert.equal(notifUnread.messagesUnread, 0);

    // Requests box contains both strangers with requestStatus = 'request'
    const reqBoxData = (await (
      await req('/api/messages/conversations?box=requests', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{
        peer: { id: string };
        requestStatus: string;
        muted: boolean;
      }>;
      totalUnread: number;
      requestCount: number;
      box: string;
    };
    assert.equal(reqBoxData.box, 'requests');
    assert.equal(reqBoxData.requestCount, 2);
    assert.equal(reqBoxData.totalUnread, 0);
    assert.equal(reqBoxData.conversations.length, 2);
    assert.ok(
      reqBoxData.conversations.every(
        (c) => c.requestStatus === 'request' && c.muted === false,
      ),
    );

    // Previewing GET /with/:strangerId returns requestStatus='request', muted=false
    const threadData = (await (
      await req(`/api/messages/with/${strangerId}`, { userId: recipientId })
    ).json()) as {
      requestStatus: string;
      muted: boolean;
      messages: Array<{ id: string; isRead: boolean }>;
    };
    assert.equal(threadData.requestStatus, 'request');
    assert.equal(threadData.muted, false);
    assert.equal(threadData.messages.length, 1);

    // Calling POST /with/:strangerId/read while in 'request' must NOT mark is_read or emit dm:peer_read
    rt.clear();
    const readWhileRequest = await req(
      `/api/messages/with/${strangerId}/read`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(readWhileRequest.status, 200);
    assert.equal(
      rt.pushes.some((p) => p.event.type === 'dm:peer_read'),
      false,
    );
    const strangerThreadBeforeAccept = (await (
      await req(`/api/messages/with/${recipientId}`, { userId: strangerId })
    ).json()) as { messages: Array<{ isRead: boolean }> };
    assert.equal(strangerThreadBeforeAccept.messages[0].isRead, false);

    // 3. Accept strangerId's request -> moves to inbox, unread becomes 1, emits dm:state_updated
    rt.clear();
    const acceptRes = await req(`/api/messages/with/${strangerId}/accept`, {
      method: 'POST',
      userId: recipientId,
    });
    assert.equal(acceptRes.status, 200);
    const acceptData = (await acceptRes.json()) as {
      ok: boolean;
      requestStatus: string;
      muted: boolean;
      totalUnread: number;
      requestCount: number;
    };
    assert.equal(acceptData.ok, true);
    assert.equal(acceptData.requestStatus, 'accepted');
    assert.equal(acceptData.muted, false);
    assert.equal(acceptData.totalUnread, 1);
    assert.equal(acceptData.requestCount, 1);

    const stateEvent = rt.pushes.find(
      (p) => p.userId === recipientId && p.event.type === 'dm:state_updated',
    );
    assert.ok(stateEvent && stateEvent.event.type === 'dm:state_updated');
    assert.equal(stateEvent.event.peerId, strangerId);
    assert.equal(stateEvent.event.requestStatus, 'accepted');
    assert.equal(stateEvent.event.totalUnread, 1);
    assert.equal(stateEvent.event.requestCount, 1);

    // Now POST /read DOES mark is_read and emits dm:peer_read to strangerId
    rt.clear();
    const readAfterAccept = await req(`/api/messages/with/${strangerId}/read`, {
      method: 'POST',
      userId: recipientId,
    });
    assert.equal(readAfterAccept.status, 200);
    assert.equal(
      rt.pushes.some(
        (p) => p.userId === strangerId && p.event.type === 'dm:peer_read',
      ),
      true,
    );
  });

  it('hides declined requests permanently from inbox/requests and ignores subsequent peer messages until recipient sends a message', async () => {
    rt.clear();
    const declineRes = await req(
      `/api/messages/with/${shareStrangerId}/decline`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(declineRes.status, 200);
    const declineData = (await declineRes.json()) as {
      requestStatus: string;
      totalUnread: number;
      requestCount: number;
    };
    assert.equal(declineData.requestStatus, 'declined');
    assert.equal(declineData.requestCount, 0);
    assert.equal(declineData.totalUnread, 0);

    // shareStrangerId sends another DM -> stays declined, no dm:new to recipient, requestCount stays 0, totalUnread stays 0
    rt.clear();
    const followUpRes = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: shareStrangerId,
      body: { content: 'please reply' },
    });
    assert.equal(followUpRes.status, 201);
    assert.equal(
      rt.pushes.some(
        (p) => p.userId === recipientId && p.event.type === 'dm:new',
      ),
      false,
    );

    const [inboxRes, reqRes] = await Promise.all([
      req('/api/messages/conversations?box=inbox', { userId: recipientId }),
      req('/api/messages/conversations?box=requests', { userId: recipientId }),
    ]);
    const inboxData = (await inboxRes.json()) as {
      conversations: Array<{ peer: { id: string } }>;
      totalUnread: number;
      requestCount: number;
    };
    const reqData = (await reqRes.json()) as {
      conversations: Array<{ peer: { id: string } }>;
    };
    assert.equal(inboxData.totalUnread, 0);
    assert.equal(inboxData.requestCount, 0);
    assert.equal(
      inboxData.conversations.some((c) => c.peer.id === shareStrangerId),
      false,
    );
    assert.equal(
      reqData.conversations.some((c) => c.peer.id === shareStrangerId),
      false,
    );

    // Recipient proactively sends a message to shareStrangerId -> upgrades recipient's state to accepted
    const reopenRes = await req(`/api/messages/with/${shareStrangerId}`, {
      method: 'POST',
      userId: recipientId,
      body: { content: 'actually let us talk' },
    });
    assert.equal(reopenRes.status, 201);

    const inboxAfterReopen = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: recipientId,
      })
    ).json()) as typeof inboxData;
    assert.equal(
      inboxAfterReopen.conversations.some((c) => c.peer.id === shareStrangerId),
      true,
    );

    // Clear unread from reopened conversation before mute test
    await req(`/api/messages/with/${shareStrangerId}/read`, {
      method: 'POST',
      userId: recipientId,
    });
  });

  it('supports per-conversation mute and unmute, excluding muted unread from totalUnread and global notifications', async () => {
    // Followed friend sends DM -> lands directly in inbox with unreadCount = 1
    const friendDm = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: friendId,
      body: { content: 'hey friend!' },
    });
    assert.equal(friendDm.status, 201);

    const beforeMuteNotif = (await (
      await req('/api/notifications/unread-count', { userId: recipientId })
    ).json()) as { messagesUnread: number };
    assert.equal(beforeMuteNotif.messagesUnread, 1);

    // Mute friend conversation
    rt.clear();
    const muteRes = await req(`/api/messages/with/${friendId}/mute`, {
      method: 'PUT',
      userId: recipientId,
    });
    assert.equal(muteRes.status, 200);
    const muteData = (await muteRes.json()) as {
      muted: boolean;
      totalUnread: number;
    };
    assert.equal(muteData.muted, true);
    assert.equal(muteData.totalUnread, 0);
    assert.equal(
      rt.pushes.some(
        (p) =>
          p.userId === recipientId &&
          p.event.type === 'dm:state_updated' &&
          p.event.muted === true &&
          p.event.totalUnread === 0,
      ),
      true,
    );

    // Friend sends another message while muted -> conversation stays in inbox with muted=true, totalUnread remains 0
    rt.clear();
    const mutedIncoming = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: friendId,
      body: { content: 'another ping while muted' },
    });
    assert.equal(mutedIncoming.status, 201);

    const mutedDmEvent = rt.pushes.find(
      (p) => p.userId === recipientId && p.event.type === 'dm:new',
    );
    assert.ok(mutedDmEvent && mutedDmEvent.event.type === 'dm:new');
    assert.equal(mutedDmEvent.event.isMuted, true);
    assert.equal(mutedDmEvent.event.totalUnread, 0);

    const afterMuteNotif = (await (
      await req('/api/notifications/unread-count', { userId: recipientId })
    ).json()) as { messagesUnread: number };
    assert.equal(afterMuteNotif.messagesUnread, 0);

    const inboxMuted = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{
        peer: { id: string };
        muted: boolean;
        unreadCount: number;
      }>;
      totalUnread: number;
    };
    assert.equal(inboxMuted.totalUnread, 0);
    const friendConv = inboxMuted.conversations.find(
      (c) => c.peer.id === friendId,
    );
    assert.ok(friendConv);
    assert.equal(friendConv.muted, true);
    assert.equal(friendConv.unreadCount, 2);

    // Unmute friend conversation -> totalUnread immediately restores to 2
    rt.clear();
    const unmuteRes = await req(`/api/messages/with/${friendId}/mute`, {
      method: 'DELETE',
      userId: recipientId,
    });
    assert.equal(unmuteRes.status, 200);
    const unmuteData = (await unmuteRes.json()) as {
      muted: boolean;
      totalUnread: number;
    };
    assert.equal(unmuteData.muted, false);
    assert.equal(unmuteData.totalUnread, 2);

    const afterUnmuteNotif = (await (
      await req('/api/notifications/unread-count', { userId: recipientId })
    ).json()) as { messagesUnread: number };
    assert.equal(afterUnmuteNotif.messagesUnread, 2);
  });

  it('validates box query parameter and auth/target guards on state endpoints', async () => {
    const invalidBox = await req('/api/messages/conversations?box=invalid', {
      userId: recipientId,
    });
    assert.equal(invalidBox.status, 400);

    const unauthAccept = await req(`/api/messages/with/${strangerId}/accept`, {
      method: 'POST',
    });
    assert.equal(unauthAccept.status, 401);

    const selfMute = await req(`/api/messages/with/${recipientId}/mute`, {
      method: 'PUT',
      userId: recipientId,
    });
    assert.equal(selfMute.status, 400);

    const missingPeerDecline = await req(
      '/api/messages/with/nonexistent_user_xyz/decline',
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(missingPeerDecline.status, 404);
  });

  it('blocks PUT/DELETE reactions while request_status is request or declined and supports restoring declined requests without notifying the stranger', async () => {
    // Clear unread from earlier friend test so totalUnread baseline is predictable
    await req(`/api/messages/with/${friendId}/read`, {
      method: 'POST',
      userId: recipientId,
    });

    // 1. Unfollowed stranger sends a DM -> recipient gets requestStatus='request'
    const sendRes = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: restoreStrangerId,
      body: { content: 'hello, can we chat?' },
    });
    assert.equal(sendRes.status, 201);
    const sendData = (await sendRes.json()) as {
      message: { id: string };
    };
    const msgId = sendData.message.id;

    // 2. While in 'request' status, PUT and DELETE reactions return 403, write no DB rows, and emit no dm:reaction
    rt.clear();
    const putWhileRequest = await req(`/api/messages/${msgId}/reactions`, {
      method: 'PUT',
      userId: recipientId,
      body: { emoji: '👍' },
    });
    assert.equal(putWhileRequest.status, 403);

    const delWhileRequest = await req(
      `/api/messages/${msgId}/reactions?emoji=${encodeURIComponent('👍')}`,
      {
        method: 'DELETE',
        userId: recipientId,
      },
    );
    assert.equal(delWhileRequest.status, 403);
    assert.equal(
      rt.pushes.some((p) => p.event.type === 'dm:reaction'),
      false,
    );

    const rowsWhileRequest = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM direct_message_reactions WHERE message_id = ?',
      )
      .bind(msgId)
      .first<{ cnt: number }>();
    assert.equal(Number(rowsWhileRequest?.cnt ?? 0), 0);

    // 3. Cannot restore a conversation that is still in 'request' status
    const restoreWhileRequest = await req(
      `/api/messages/with/${restoreStrangerId}/restore-request`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(restoreWhileRequest.status, 409);

    // 4. Decline the request
    const declineRes = await req(
      `/api/messages/with/${restoreStrangerId}/decline`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(declineRes.status, 200);
    const declineData = (await declineRes.json()) as {
      requestStatus: string;
      requestCount: number;
    };
    assert.equal(declineData.requestStatus, 'declined');
    assert.equal(declineData.requestCount, 0);

    // 5. While in 'declined' status, PUT and DELETE reactions still return 403 with no push
    rt.clear();
    const putWhileDeclined = await req(`/api/messages/${msgId}/reactions`, {
      method: 'PUT',
      userId: recipientId,
      body: { emoji: '❤️' },
    });
    assert.equal(putWhileDeclined.status, 403);

    const delWhileDeclined = await req(
      `/api/messages/${msgId}/reactions?emoji=${encodeURIComponent('❤️')}`,
      {
        method: 'DELETE',
        userId: recipientId,
      },
    );
    assert.equal(delWhileDeclined.status, 403);
    assert.equal(
      rt.pushes.some((p) => p.event.type === 'dm:reaction'),
      false,
    );

    // 6. Restore declined request -> returns to 'request', emits dm:state_updated ONLY to recipient
    rt.clear();
    const restoreRes = await req(
      `/api/messages/with/${restoreStrangerId}/restore-request`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(restoreRes.status, 200);
    const restoreData = (await restoreRes.json()) as {
      ok: boolean;
      peerId: string;
      requestStatus: string;
      muted: boolean;
      totalUnread: number;
      requestCount: number;
    };
    assert.equal(restoreData.ok, true);
    assert.equal(restoreData.peerId, restoreStrangerId);
    assert.equal(restoreData.requestStatus, 'request');
    assert.equal(restoreData.muted, false);
    assert.equal(restoreData.totalUnread, 0);
    assert.equal(restoreData.requestCount, 1);

    const recipientStatePush = rt.pushes.find(
      (p) =>
        p.userId === recipientId &&
        p.event.type === 'dm:state_updated' &&
        p.event.peerId === restoreStrangerId,
    );
    assert.ok(
      recipientStatePush &&
        recipientStatePush.event.type === 'dm:state_updated',
    );
    assert.equal(recipientStatePush.event.requestStatus, 'request');
    assert.equal(recipientStatePush.event.requestCount, 1);
    assert.equal(recipientStatePush.event.totalUnread, 0);

    // Stranger must NOT receive any realtime notification on restore
    assert.equal(
      rt.pushes.some((p) => p.userId === restoreStrangerId),
      false,
    );

    // 7. Restored conversation appears in requests box again
    const reqBoxAfterRestore = (await (
      await req('/api/messages/conversations?box=requests', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{ peer: { id: string }; requestStatus: string }>;
      requestCount: number;
    };
    assert.equal(reqBoxAfterRestore.requestCount, 1);
    const restoredConv = reqBoxAfterRestore.conversations.find(
      (c) => c.peer.id === restoreStrangerId,
    );
    assert.ok(restoredConv);
    assert.equal(restoredConv.requestStatus, 'request');

    // 8. Reactions remain blocked while restored to 'request'
    const putAfterRestore = await req(`/api/messages/${msgId}/reactions`, {
      method: 'PUT',
      userId: recipientId,
      body: { emoji: '👍' },
    });
    assert.equal(putAfterRestore.status, 403);

    // 9. Accept request -> reactions now succeed and broadcast dm:reaction
    const acceptRes = await req(
      `/api/messages/with/${restoreStrangerId}/accept`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(acceptRes.status, 200);

    rt.clear();
    const putAfterAccept = await req(`/api/messages/${msgId}/reactions`, {
      method: 'PUT',
      userId: recipientId,
      body: { emoji: '👍' },
    });
    assert.equal(putAfterAccept.status, 200);
    assert.equal(
      rt.pushes.some(
        (p) => p.userId === restoreStrangerId && p.event.type === 'dm:reaction',
      ),
      true,
    );

    rt.clear();
    const delAfterAccept = await req(
      `/api/messages/${msgId}/reactions?emoji=${encodeURIComponent('👍')}`,
      {
        method: 'DELETE',
        userId: recipientId,
      },
    );
    assert.equal(delAfterAccept.status, 200);
    assert.equal(
      rt.pushes.some(
        (p) => p.userId === restoreStrangerId && p.event.type === 'dm:reaction',
      ),
      true,
    );

    // 10. Auth & state guards on restore-request
    const restoreAccepted = await req(
      `/api/messages/with/${restoreStrangerId}/restore-request`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(restoreAccepted.status, 409);

    const unauthRestore = await req(
      `/api/messages/with/${restoreStrangerId}/restore-request`,
      { method: 'POST' },
    );
    assert.equal(unauthRestore.status, 401);

    const selfRestore = await req(
      `/api/messages/with/${recipientId}/restore-request`,
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(selfRestore.status, 400);

    const missingPeerRestore = await req(
      '/api/messages/with/nonexistent_user_xyz/restore-request',
      {
        method: 'POST',
        userId: recipientId,
      },
    );
    assert.equal(missingPeerRestore.status, 404);
  });

  it('DELETE /with/:peerId soft-deletes one-sided history, clears unread, preserves peer view, is idempotent, and restores on new message', async () => {
    const keyword = `leavekw_${tag}`;

    // 1. Establish an accepted conversation between recipientId and leavePeerId (without following)
    const firstSend = await req(`/api/messages/with/${leavePeerId}`, {
      method: 'POST',
      userId: recipientId,
      body: { content: `hello from recipient ${keyword}` },
    });
    assert.equal(firstSend.status, 201);

    // leavePeerId accepts and replies with two unread messages to recipientId
    const acceptByPeer = await req(`/api/messages/with/${recipientId}/accept`, {
      method: 'POST',
      userId: leavePeerId,
    });
    assert.equal(acceptByPeer.status, 200);

    const peerReply1 = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: leavePeerId,
      body: { content: `peer reply 1 ${keyword}` },
    });
    assert.equal(peerReply1.status, 201);

    const peerReply2 = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: leavePeerId,
      body: { content: `peer reply 2 ${keyword}` },
    });
    assert.equal(peerReply2.status, 201);

    // Verify unread count includes the 2 unread messages from leavePeerId before leaving
    const beforeInbox = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{ peer: { id: string }; unreadCount: number }>;
      totalUnread: number;
    };
    const beforeConv = beforeInbox.conversations.find(
      (c) => c.peer.id === leavePeerId,
    );
    assert.ok(beforeConv);
    assert.equal(beforeConv.unreadCount, 2);
    const unreadBeforeLeave = beforeInbox.totalUnread;
    assert.ok(unreadBeforeLeave >= 2);

    // 2. recipientId leaves the conversation
    rt.clear();
    const leaveRes = await req(`/api/messages/with/${leavePeerId}`, {
      method: 'DELETE',
      userId: recipientId,
    });
    assert.equal(leaveRes.status, 200);
    const leaveData = (await leaveRes.json()) as {
      ok: boolean;
      peerId: string;
      requestStatus: string;
      muted: boolean;
      clearedAt: string | null;
      left: boolean;
      totalUnread: number;
      requestCount: number;
    };
    assert.equal(leaveData.ok, true);
    assert.equal(leaveData.peerId, leavePeerId);
    assert.equal(leaveData.requestStatus, 'accepted');
    assert.equal(leaveData.muted, false);
    assert.equal(leaveData.left, true);
    assert.ok(leaveData.clearedAt);
    assert.equal(leaveData.totalUnread, unreadBeforeLeave - 2);

    // Verify getDmConversationState returns clearedAt and preserves accepted status
    const stateAfterLeave = await getDmConversationState(
      db,
      recipientId,
      leavePeerId,
    );
    assert.equal(stateAfterLeave.exists, true);
    assert.equal(stateAfterLeave.requestStatus, 'accepted');
    assert.equal(stateAfterLeave.muted, false);
    assert.equal(stateAfterLeave.clearedAt, leaveData.clearedAt);

    // Verify dm:state_updated with left: true pushed ONLY to recipientId
    const leavePush = rt.pushes.find(
      (p) =>
        p.userId === recipientId &&
        p.event.type === 'dm:state_updated' &&
        p.event.peerId === leavePeerId,
    );
    assert.ok(leavePush && leavePush.event.type === 'dm:state_updated');
    assert.equal(leavePush.event.left, true);
    assert.equal(leavePush.event.totalUnread, unreadBeforeLeave - 2);
    assert.equal(
      rt.pushes.some((p) => p.userId === leavePeerId),
      false,
    );

    // 3. Conversation disappears from recipientId's inbox, thread history, and search
    const afterInbox = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{ peer: { id: string } }>;
      totalUnread: number;
    };
    assert.equal(
      afterInbox.conversations.some((c) => c.peer.id === leavePeerId),
      false,
    );
    assert.equal(afterInbox.totalUnread, unreadBeforeLeave - 2);

    const recipientThread = (await (
      await req(`/api/messages/with/${leavePeerId}`, {
        userId: recipientId,
      })
    ).json()) as {
      messages: Array<{ id: string }>;
      total: number;
    };
    assert.equal(recipientThread.messages.length, 0);
    assert.equal(recipientThread.total, 0);

    const recipientSearch = (await (
      await req(
        `/api/messages/search?q=${encodeURIComponent(keyword)}&box=inbox`,
        {
          userId: recipientId,
        },
      )
    ).json()) as {
      conversations: Array<{ peer: { id: string } }>;
      messages: Array<{ id: string }>;
    };
    assert.equal(recipientSearch.messages.length, 0);
    assert.equal(
      recipientSearch.conversations.some((c) => c.peer.id === leavePeerId),
      false,
    );

    // 4. Peer's view remains completely intact (inbox, messages, search)
    const peerInbox = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: leavePeerId,
      })
    ).json()) as {
      conversations: Array<{ peer: { id: string } }>;
    };
    assert.equal(
      peerInbox.conversations.some((c) => c.peer.id === recipientId),
      true,
    );

    const peerThread = (await (
      await req(`/api/messages/with/${recipientId}`, {
        userId: leavePeerId,
      })
    ).json()) as {
      messages: Array<{ id: string }>;
      total: number;
    };
    assert.equal(peerThread.messages.length, 3);
    assert.equal(peerThread.total, 3);

    const peerSearch = (await (
      await req(
        `/api/messages/search?q=${encodeURIComponent(keyword)}&box=inbox`,
        {
          userId: leavePeerId,
        },
      )
    ).json()) as {
      messages: Array<{ id: string }>;
    };
    assert.equal(peerSearch.messages.length, 3);

    // 5. Idempotency: leaving again or leaving an empty conversation returns 200
    const repeatLeave = await req(`/api/messages/with/${leavePeerId}`, {
      method: 'DELETE',
      userId: recipientId,
    });
    assert.equal(repeatLeave.status, 200);
    const repeatData = (await repeatLeave.json()) as {
      ok: boolean;
      left: boolean;
      totalUnread: number;
    };
    assert.equal(repeatData.ok, true);
    assert.equal(repeatData.left, true);
    assert.equal(repeatData.totalUnread, unreadBeforeLeave - 2);

    const emptyLeave = await req(`/api/messages/with/${emptyPeerId}`, {
      method: 'DELETE',
      userId: recipientId,
    });
    assert.equal(emptyLeave.status, 200);

    // 6. Leaving preserves muted_at when conversation is muted
    const muteBeforeLeave = await req(
      `/api/messages/with/${leavePeerId}/mute`,
      {
        method: 'PUT',
        userId: recipientId,
      },
    );
    assert.equal(muteBeforeLeave.status, 200);
    const leaveWhileMuted = await req(`/api/messages/with/${leavePeerId}`, {
      method: 'DELETE',
      userId: recipientId,
    });
    assert.equal(leaveWhileMuted.status, 200);
    const leaveMutedData = (await leaveWhileMuted.json()) as {
      muted: boolean;
      requestStatus: string;
    };
    assert.equal(leaveMutedData.muted, true);
    assert.equal(leaveMutedData.requestStatus, 'accepted');
    // Unmute for subsequent new-message check
    await req(`/api/messages/with/${leavePeerId}/mute`, {
      method: 'DELETE',
      userId: recipientId,
    });

    // 7. When peer sends a new message, conversation reappears in inbox (NOT requests) with only the new message
    const peerNewMsg = await req(`/api/messages/with/${recipientId}`, {
      method: 'POST',
      userId: leavePeerId,
      body: { content: 'fresh message after leave' },
    });
    assert.equal(peerNewMsg.status, 201);

    const restoredInbox = (await (
      await req('/api/messages/conversations?box=inbox', {
        userId: recipientId,
      })
    ).json()) as {
      conversations: Array<{
        peer: { id: string };
        requestStatus: string;
        unreadCount: number;
        lastMessage: { content: string };
      }>;
    };
    const restoredConv = restoredInbox.conversations.find(
      (c) => c.peer.id === leavePeerId,
    );
    assert.ok(restoredConv);
    assert.equal(restoredConv.requestStatus, 'accepted');
    assert.equal(restoredConv.unreadCount, 1);
    assert.equal(restoredConv.lastMessage.content, 'fresh message after leave');

    const restoredThread = (await (
      await req(`/api/messages/with/${leavePeerId}`, {
        userId: recipientId,
      })
    ).json()) as {
      messages: Array<{ content: string }>;
    };
    assert.equal(restoredThread.messages.length, 1);
    assert.equal(
      restoredThread.messages[0].content,
      'fresh message after leave',
    );

    // 8. Auth & validation guards
    const unauthLeave = await req(`/api/messages/with/${leavePeerId}`, {
      method: 'DELETE',
    });
    assert.equal(unauthLeave.status, 401);

    const selfLeave = await req(`/api/messages/with/${recipientId}`, {
      method: 'DELETE',
      userId: recipientId,
    });
    assert.equal(selfLeave.status, 400);

    const missingPeerLeave = await req(
      '/api/messages/with/nonexistent_user_xyz',
      {
        method: 'DELETE',
        userId: recipientId,
      },
    );
    assert.equal(missingPeerLeave.status, 404);
  });
});
