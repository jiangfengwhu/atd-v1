import assert from 'node:assert/strict';
import path from 'node:path';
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
  canShowDmReadReceipts,
  normalizeDmReadReceipts,
  shouldEmitDmPeerReadReceipt,
} from '../src/lib/dm-privacy';
import { authRoutes } from '../src/routes/auth';
import { messageRoutes } from '../src/routes/messages';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/posts', postRoutes);

interface CapturedPushEvent {
  userId: string;
  event: Record<string, unknown>;
}

function createMockRealtimeNamespace(captured: CapturedPushEvent[]) {
  return {
    idFromName(name: string) {
      return name as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = String(id);
      return {
        async fetch(_url: string, init?: RequestInit) {
          if (typeof init?.body === 'string') {
            try {
              const parsed = JSON.parse(init.body) as Record<string, unknown>;
              captured.push({ userId, event: parsed });
            } catch {
              // ignore
            }
          }
          return new Response(JSON.stringify({ ok: true, delivered: 1 }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      };
    },
  } as unknown as DurableObjectNamespace;
}

describe('DM quote reply and reciprocal read receipts (backend)', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `dmqr_${Date.now()}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const carolId = `${prefix}_carol`;

  const aliceToken = `${prefix}_alice_tok`;
  const bobToken = `${prefix}_bob_tok`;
  const carolToken = `${prefix}_carol_tok`;

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  let sharedPostId = '';

  async function req(
    pathname: string,
    options: {
      method?: string;
      token?: string;
      body?: unknown;
      capturedEvents?: CapturedPushEvent[];
    } = {},
  ): Promise<{ res: Response; bgPromises: Promise<unknown>[] }> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const bgPromises: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        bgPromises.push(promise);
      },
      passThroughOnException() {},
    };
    const env: AppEnv['Bindings'] = {
      DB: db,
      ...(options.capturedEvents
        ? {
            USER_REALTIME: createMockRealtimeNamespace(options.capturedEvents),
          }
        : {}),
    };
    const res = await app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      env,
      executionCtx as unknown as Parameters<typeof app.fetch>[2],
    );
    return { res, bgPromises };
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: aliceId, nick: `Alice_${prefix.slice(-5)}`, token: aliceToken },
      { id: bobId, nick: `Bob_${prefix.slice(-5)}`, token: bobToken },
      { id: carolId, nick: `Carol_${prefix.slice(-5)}`, token: carolToken },
    ];

    for (const u of users) {
      await db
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
          now,
          now,
        )
        .run();

      const tokenHash = await sha256Hex(u.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, now)
        .run();
    }

    // Mutual follow so messages land directly in accepted inbox
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(aliceId, bobId, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(bobId, aliceId, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(aliceId, carolId, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(carolId, aliceId, now),
    ]);

    sharedPostId = `${prefix}_post`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, ?)`,
      )
      .bind(sharedPostId, aliceId, '被分享用于私信引用测试的动态', now, now)
      .run();
  });

  after(async () => {
    const userIds = [aliceId, bobId, carolId];
    const placeholders = userIds.map(() => '?').join(', ');
    await db
      .prepare(
        `DELETE FROM direct_message_post_shares WHERE message_id IN (
           SELECT id FROM direct_messages WHERE sender_id IN (${placeholders}) OR receiver_id IN (${placeholders})
         )`,
      )
      .bind(...userIds, ...userIds)
      .run();
    await db
      .prepare(
        `DELETE FROM direct_messages WHERE sender_id IN (${placeholders}) OR receiver_id IN (${placeholders})`,
      )
      .bind(...userIds, ...userIds)
      .run();
    await db
      .prepare(
        `DELETE FROM dm_conversation_states WHERE user_id IN (${placeholders}) OR peer_id IN (${placeholders})`,
      )
      .bind(...userIds, ...userIds)
      .run();
    await db.prepare('DELETE FROM posts WHERE id = ?').bind(sharedPostId).run();
    await db
      .prepare(
        `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
      )
      .bind(...userIds, ...userIds)
      .run();
    await db
      .prepare(`DELETE FROM user_profiles WHERE user_id IN (${placeholders})`)
      .bind(...userIds)
      .run();
    await db
      .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
      .bind(...userIds)
      .run();
    await db
      .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
      .bind(...userIds)
      .run();
    await disposeProxy();
  });

  it('pure reciprocal read-receipt helpers enforce mutual opt-in and default enabled', () => {
    assert.equal(normalizeDmReadReceipts(undefined), true);
    assert.equal(normalizeDmReadReceipts(null), true);
    assert.equal(normalizeDmReadReceipts(1), true);
    assert.equal(normalizeDmReadReceipts(true), true);
    assert.equal(normalizeDmReadReceipts(0), false);
    assert.equal(normalizeDmReadReceipts(false), false);
    assert.equal(normalizeDmReadReceipts('0'), false);

    assert.equal(
      canShowDmReadReceipts({
        viewerReadReceipts: true,
        peerReadReceipts: true,
      }),
      true,
    );
    assert.equal(
      canShowDmReadReceipts({
        viewerReadReceipts: false,
        peerReadReceipts: true,
      }),
      false,
    );
    assert.equal(
      canShowDmReadReceipts({
        viewerReadReceipts: true,
        peerReadReceipts: false,
      }),
      false,
    );
    assert.equal(
      shouldEmitDmPeerReadReceipt({
        readerReadReceipts: false,
        peerReadReceipts: true,
      }),
      false,
    );
    assert.equal(
      shouldEmitDmPeerReadReceipt({
        readerReadReceipts: true,
        peerReadReceipts: false,
      }),
      false,
    );
    assert.equal(
      shouldEmitDmPeerReadReceipt({
        readerReadReceipts: true,
        peerReadReceipts: true,
      }),
      true,
    );
  });

  it('GET/PUT /api/messages/privacy defaults dmReadReceipts to true, supports partial updates, and validates boolean', async () => {
    const initial = await req('/api/messages/privacy', { token: aliceToken });
    assert.equal(initial.res.status, 200);
    assert.deepEqual(await initial.res.json(), {
      dmPolicy: 'everyone',
      dmReadReceipts: true,
    });

    // Invalid dmReadReceipts type -> 400
    const badToggle = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmReadReceipts: 'nope' },
    });
    assert.equal(badToggle.res.status, 400);

    // Update dmPolicy first
    const setPolicy = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmPolicy: 'following' },
    });
    assert.equal(setPolicy.res.status, 200);
    assert.deepEqual(await setPolicy.res.json(), {
      ok: true,
      dmPolicy: 'following',
      dmReadReceipts: true,
    });

    // Partial update dmReadReceipts preserves dmPolicy
    const disableReceipts = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmReadReceipts: false },
    });
    assert.equal(disableReceipts.res.status, 200);
    assert.deepEqual(await disableReceipts.res.json(), {
      ok: true,
      dmPolicy: 'following',
      dmReadReceipts: false,
    });

    // Partial update dmPolicy preserves dmReadReceipts = false
    const restorePolicy = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmPolicy: 'everyone' },
    });
    assert.equal(restorePolicy.res.status, 200);
    assert.deepEqual(await restorePolicy.res.json(), {
      ok: true,
      dmPolicy: 'everyone',
      dmReadReceipts: false,
    });

    // Re-enable dmReadReceipts
    const enableReceipts = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmReadReceipts: true },
    });
    assert.equal(enableReceipts.res.status, 200);
    assert.deepEqual(await enableReceipts.res.json(), {
      ok: true,
      dmPolicy: 'everyone',
      dmReadReceipts: true,
    });
  });

  it('validates same-conversation/non-recalled/visible quote targets, resolves batch summaries, and degrades safely on recall or delete', async () => {
    // 1. Seed a message in Alice <-> Carol conversation (different conversation)
    const carolMsgCall = await req(`/api/messages/with/${carolId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '这是 Alice 和 Carol 的私密消息' },
    });
    assert.equal(carolMsgCall.res.status, 201);
    const carolMsg = (
      (await carolMsgCall.res.json()) as { message: { id: string } }
    ).message;

    // 2. Bob sends a text message and an image message to Alice
    const bobTextCall = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: bobToken,
      body: { content: '第一条原始消息，讨论周末爬山计划' },
    });
    assert.equal(bobTextCall.res.status, 201);
    const bobTextMsg = (
      (await bobTextCall.res.json()) as { message: { id: string } }
    ).message;

    const bobImageCall = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: bobToken,
      body: {
        content: '',
        images: ['/api/uploads/route_map_2026.png'],
      },
    });
    assert.equal(bobImageCall.res.status, 201);
    const bobImageMsg = (
      (await bobImageCall.res.json()) as { message: { id: string } }
    ).message;

    // 3. Alice shares a post to Bob
    const shareCall = await req(`/api/posts/${sharedPostId}/share-dm`, {
      method: 'POST',
      token: aliceToken,
      body: { recipientIds: [bobId], note: '看看这篇动态' },
    });
    assert.ok(shareCall.res.status === 200 || shareCall.res.status === 201);
    const sharedMsgId = (
      (await shareCall.res.json()) as { messages: Array<{ id: string }> }
    ).messages[0].id;

    // 4. Reject cross-conversation quote attempt
    const crossConvCall = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '越权引用', replyToMessageId: carolMsg.id },
    });
    assert.equal(crossConvCall.res.status, 400);

    // 5. Reject nonexistent message quote attempt
    const missingCall = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '不存在的引用', replyToMessageId: 'nonexistent-msg-id' },
    });
    assert.equal(missingCall.res.status, 400);

    // 6. Alice quotes Bob's text message, image message, and her own shared-post message
    const capturedEvents: CapturedPushEvent[] = [];
    const replyTextCall = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '好呀，我带登山杖', replyToMessageId: bobTextMsg.id },
      capturedEvents,
    });
    await Promise.all(replyTextCall.bgPromises);
    assert.equal(replyTextCall.res.status, 201);
    const replyTextBody = (await replyTextCall.res.json()) as {
      message: {
        id: string;
        replyToMessageId: string | null;
        replyTo: {
          id: string;
          senderId: string | null;
          senderNickname: string | null;
          contentPreview: string;
          imagesCount: number;
          hasSharedPost: boolean;
          status: string;
        } | null;
      };
    };
    assert.equal(replyTextBody.message.replyToMessageId, bobTextMsg.id);
    assert.equal(replyTextBody.message.replyTo?.status, 'available');
    assert.equal(replyTextBody.message.replyTo?.senderId, bobId);
    assert.equal(
      replyTextBody.message.replyTo?.contentPreview,
      '第一条原始消息，讨论周末爬山计划',
    );

    const bobPush = capturedEvents.find(
      (e) => e.userId === bobId && e.event.type === 'dm:new',
    );
    assert.ok(bobPush, 'Receiver should receive dm:new with replyTo summary');
    assert.equal(
      (bobPush.event.message as { replyTo?: { id?: string } })?.replyTo?.id,
      bobTextMsg.id,
    );

    const replyImageCall = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '路线图很清晰', replyToMessageId: bobImageMsg.id },
    });
    assert.equal(replyImageCall.res.status, 201);
    const replyImageBody = (await replyImageCall.res.json()) as {
      message: {
        id: string;
        replyTo: { imagesCount: number; status: string } | null;
      };
    };
    assert.equal(replyImageBody.message.replyTo?.status, 'available');
    assert.equal(replyImageBody.message.replyTo?.imagesCount, 1);

    const replySharedCall = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: bobToken,
      body: { content: '我看了这篇动态', replyToMessageId: sharedMsgId },
    });
    assert.equal(replySharedCall.res.status, 201);
    const replySharedBody = (await replySharedCall.res.json()) as {
      message: {
        id: string;
        replyTo: { hasSharedPost: boolean; status: string } | null;
      };
    };
    assert.equal(replySharedBody.message.replyTo?.status, 'available');
    assert.equal(replySharedBody.message.replyTo?.hasSharedPost, true);

    // 7. GET /with/:peerId batch-resolves all quote summaries (both default and aroundMessageId)
    const threadRes = await req(`/api/messages/with/${bobId}`, {
      token: aliceToken,
    });
    assert.equal(threadRes.res.status, 200);
    const threadData = (await threadRes.res.json()) as {
      messages: Array<{
        id: string;
        replyToMessageId: string | null;
        replyTo: {
          id: string;
          status: string;
          contentPreview: string;
          imagesCount: number;
          hasSharedPost: boolean;
        } | null;
      }>;
    };
    const fetchedReplyText = threadData.messages.find(
      (m) => m.id === replyTextBody.message.id,
    );
    assert.equal(fetchedReplyText?.replyTo?.status, 'available');
    assert.equal(
      fetchedReplyText?.replyTo?.contentPreview,
      '第一条原始消息，讨论周末爬山计划',
    );
    const fetchedReplyShared = threadData.messages.find(
      (m) => m.id === replySharedBody.message.id,
    );
    assert.equal(fetchedReplyShared?.replyTo?.hasSharedPost, true);

    const aroundRes = await req(
      `/api/messages/with/${bobId}?aroundMessageId=${encodeURIComponent(bobTextMsg.id)}`,
      { token: aliceToken },
    );
    assert.equal(aroundRes.res.status, 200);
    const aroundData = (await aroundRes.res.json()) as {
      anchorMessageId: string | null;
      messages: Array<{ id: string }>;
    };
    assert.equal(aroundData.anchorMessageId, bobTextMsg.id);
    assert.ok(aroundData.messages.some((m) => m.id === bobTextMsg.id));

    // 8. Bob recalls his text message -> Alice's quote card degrades to 'recalled' with no content leak,
    //    and new quote attempts against the recalled message are rejected with 400.
    const recallCall = await req(`/api/messages/${bobTextMsg.id}/recall`, {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(recallCall.res.status, 200);

    const quoteRecalledCall = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '尝试引用已撤回消息', replyToMessageId: bobTextMsg.id },
    });
    assert.equal(quoteRecalledCall.res.status, 400);

    const threadAfterRecall = (await (
      await req(`/api/messages/with/${bobId}`, { token: aliceToken })
    ).res.json()) as {
      messages: Array<{
        id: string;
        replyTo: {
          status: string;
          contentPreview: string;
          senderId: string | null;
          senderNickname: string | null;
          imagesCount: number;
        } | null;
      }>;
    };
    const degradedRecalled = threadAfterRecall.messages.find(
      (m) => m.id === replyTextBody.message.id,
    );
    assert.equal(degradedRecalled?.replyTo?.status, 'recalled');
    assert.equal(degradedRecalled?.replyTo?.contentPreview, '');
    assert.equal(degradedRecalled?.replyTo?.senderId, null);
    assert.equal(degradedRecalled?.replyTo?.senderNickname, null);
    assert.equal(degradedRecalled?.replyTo?.imagesCount, 0);

    // 9. Alice deletes Bob's image message for herself -> Alice's view degrades to 'unavailable'
    //    while Bob still sees it as 'available'; Alice also cannot quote a message she deleted for herself.
    const delSelfCall = await req(`/api/messages/${bobImageMsg.id}`, {
      method: 'DELETE',
      token: aliceToken,
    });
    assert.equal(delSelfCall.res.status, 200);

    const quoteDeletedCall = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '尝试引用已删除消息', replyToMessageId: bobImageMsg.id },
    });
    assert.equal(quoteDeletedCall.res.status, 400);

    const aliceAfterDel = (await (
      await req(`/api/messages/with/${bobId}`, { token: aliceToken })
    ).res.json()) as {
      messages: Array<{
        id: string;
        replyTo: { status: string; imagesCount: number } | null;
      }>;
    };
    const aliceReplyImage = aliceAfterDel.messages.find(
      (m) => m.id === replyImageBody.message.id,
    );
    assert.equal(aliceReplyImage?.replyTo?.status, 'unavailable');
    assert.equal(aliceReplyImage?.replyTo?.imagesCount, 0);

    const bobAfterAliceDel = (await (
      await req(`/api/messages/with/${aliceId}`, { token: bobToken })
    ).res.json()) as {
      messages: Array<{
        id: string;
        replyTo: { status: string; imagesCount: number } | null;
      }>;
    };
    const bobReplyImage = bobAfterAliceDel.messages.find(
      (m) => m.id === replyImageBody.message.id,
    );
    assert.equal(bobReplyImage?.replyTo?.status, 'available');
    assert.equal(bobReplyImage?.replyTo?.imagesCount, 1);

    // 10. Bob quotes bobImageMsg (which Alice deleted for herself) -> Alice's dm:new realtime push
    //     receives status: 'unavailable' (zero content/image leak).
    const leakCheckEvents: CapturedPushEvent[] = [];
    const bobQuotesDeletedForAlice = await req(
      `/api/messages/with/${aliceId}`,
      {
        method: 'POST',
        token: bobToken,
        body: { content: '再提一下那张图', replyToMessageId: bobImageMsg.id },
        capturedEvents: leakCheckEvents,
      },
    );
    await Promise.all(bobQuotesDeletedForAlice.bgPromises);
    assert.equal(bobQuotesDeletedForAlice.res.status, 201);
    const alicePush = leakCheckEvents.find(
      (e) => e.userId === aliceId && e.event.type === 'dm:new',
    );
    assert.ok(alicePush);
    assert.equal(
      (alicePush.event.message as { replyTo?: { status?: string } })?.replyTo
        ?.status,
      'unavailable',
    );
  });

  it('enforces reciprocal read receipts in GET /with/:peerId and POST /with/:peerId/read without breaking receiver unread count', async () => {
    // Ensure both Alice and Bob start with dmReadReceipts = true
    await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmReadReceipts: true },
    });
    await req('/api/messages/privacy', {
      method: 'PUT',
      token: bobToken,
      body: { dmReadReceipts: true },
    });

    // Alice sends a message to Bob
    const msg1Call = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '双方开启已读回执的测试消息' },
    });
    const msg1Id = ((await msg1Call.res.json()) as { message: { id: string } })
      .message.id;

    // Bob marks conversation read -> both dm:read (to Bob) and dm:peer_read (to Alice) fire
    const eventsBothOn: CapturedPushEvent[] = [];
    const read1 = await req(`/api/messages/with/${aliceId}/read`, {
      method: 'POST',
      token: bobToken,
      capturedEvents: eventsBothOn,
    });
    await Promise.all(read1.bgPromises);
    assert.equal(read1.res.status, 200);
    assert.equal(
      ((await read1.res.json()) as { totalUnread: number }).totalUnread,
      0,
    );
    assert.ok(
      eventsBothOn.some(
        (e) => e.userId === bobId && e.event.type === 'dm:read',
      ),
      'Bob should receive dm:read',
    );
    assert.ok(
      eventsBothOn.some(
        (e) => e.userId === aliceId && e.event.type === 'dm:peer_read',
      ),
      'Alice should receive dm:peer_read when both users have read receipts enabled',
    );

    const aliceThreadOn = (await (
      await req(`/api/messages/with/${bobId}`, { token: aliceToken })
    ).res.json()) as {
      readReceiptsEnabled: boolean;
      messages: Array<{ id: string; isRead: boolean }>;
    };
    assert.equal(aliceThreadOn.readReceiptsEnabled, true);
    assert.equal(
      aliceThreadOn.messages.find((m) => m.id === msg1Id)?.isRead,
      true,
    );

    // Now Bob disables dmReadReceipts
    await req('/api/messages/privacy', {
      method: 'PUT',
      token: bobToken,
      body: { dmReadReceipts: false },
    });

    // Alice sends another message to Bob
    const msg2Call = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: 'Bob 关闭已读回执后的消息' },
    });
    const msg2Id = ((await msg2Call.res.json()) as { message: { id: string } })
      .message.id;

    // Verify Bob's unread count is > 0 before reading
    const bobConvsBefore = (await (
      await req('/api/messages/conversations', { token: bobToken })
    ).res.json()) as { totalUnread: number };
    assert.ok(
      bobConvsBefore.totalUnread >= 1,
      'Bob should still see accurate unread count when read receipts are off',
    );

    // Bob marks conversation read -> Bob's unread count clears to 0 and dm:read fires,
    // but dm:peer_read MUST NOT be sent to Alice.
    const eventsBobOff: CapturedPushEvent[] = [];
    const read2 = await req(`/api/messages/with/${aliceId}/read`, {
      method: 'POST',
      token: bobToken,
      capturedEvents: eventsBobOff,
    });
    await Promise.all(read2.bgPromises);
    assert.equal(read2.res.status, 200);
    assert.equal(
      ((await read2.res.json()) as { totalUnread: number }).totalUnread,
      0,
      'Bob local unread count must clear to 0 even with read receipts disabled',
    );
    assert.ok(
      eventsBobOff.some(
        (e) => e.userId === bobId && e.event.type === 'dm:read',
      ),
      'Bob should still receive dm:read to sync own devices',
    );
    assert.equal(
      eventsBobOff.some(
        (e) => e.userId === aliceId && e.event.type === 'dm:peer_read',
      ),
      false,
      'Alice MUST NOT receive dm:peer_read when Bob disabled read receipts',
    );

    // Both Alice and Bob see readReceiptsEnabled: false and Alice's sent messages hide isRead (false)
    const aliceThreadBobOff = (await (
      await req(`/api/messages/with/${bobId}`, { token: aliceToken })
    ).res.json()) as {
      readReceiptsEnabled: boolean;
      messages: Array<{ id: string; isRead: boolean }>;
    };
    assert.equal(aliceThreadBobOff.readReceiptsEnabled, false);
    assert.equal(
      aliceThreadBobOff.messages.find((m) => m.id === msg1Id)?.isRead,
      false,
    );
    assert.equal(
      aliceThreadBobOff.messages.find((m) => m.id === msg2Id)?.isRead,
      false,
    );

    const bobThreadBobOff = (await (
      await req(`/api/messages/with/${aliceId}`, { token: bobToken })
    ).res.json()) as {
      readReceiptsEnabled: boolean;
      messages: Array<{ id: string; senderId: string; isRead: boolean }>;
    };
    assert.equal(bobThreadBobOff.readReceiptsEnabled, false);
    // Incoming message from Alice is marked isRead: true internally for Bob's own unread clearing
    assert.equal(
      bobThreadBobOff.messages.find((m) => m.id === msg2Id)?.isRead,
      true,
    );

    // Now test reciprocal case: Bob turns read receipts ON, Alice turns read receipts OFF
    await req('/api/messages/privacy', {
      method: 'PUT',
      token: bobToken,
      body: { dmReadReceipts: true },
    });
    await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmReadReceipts: false },
    });

    const msg3Call = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: 'Alice 关闭已读回执后的消息' },
    });
    const msg3Id = ((await msg3Call.res.json()) as { message: { id: string } })
      .message.id;

    // Bob reads it -> because Alice (sender/peer) disabled read receipts, dm:peer_read is NOT pushed to Alice
    const eventsAliceOff: CapturedPushEvent[] = [];
    const read3 = await req(`/api/messages/with/${aliceId}/read`, {
      method: 'POST',
      token: bobToken,
      capturedEvents: eventsAliceOff,
    });
    await Promise.all(read3.bgPromises);
    assert.equal(read3.res.status, 200);
    assert.equal(
      eventsAliceOff.some(
        (e) => e.userId === aliceId && e.event.type === 'dm:peer_read',
      ),
      false,
      'Alice MUST NOT receive dm:peer_read when Alice herself disabled read receipts (reciprocal rule)',
    );

    const aliceThreadSelfOff = (await (
      await req(`/api/messages/with/${bobId}`, { token: aliceToken })
    ).res.json()) as {
      readReceiptsEnabled: boolean;
      messages: Array<{ id: string; isRead: boolean }>;
    };
    assert.equal(aliceThreadSelfOff.readReceiptsEnabled, false);
    assert.equal(
      aliceThreadSelfOff.messages.find((m) => m.id === msg3Id)?.isRead,
      false,
    );
  });
});
