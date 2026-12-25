import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { messageRoutes } from '../src/routes/messages';
import { uploadRoutes } from '../src/routes/uploads';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/uploads', uploadRoutes);

// Minimal valid 1x1 PNG
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('DM rich interactions: images, reactions, recall, delete-for-self, read receipts', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `dmrich_${Date.now()}`;
  const aliceId = `${prefix}_alice`;
  const bobId = `${prefix}_bob`;
  const carolId = `${prefix}_carol`;

  const aliceToken = `${prefix}_alice_tok`;
  const bobToken = `${prefix}_bob_tok`;
  const carolToken = `${prefix}_carol_tok`;

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const uploadedAssetIds: string[] = [];

  async function req(
    pathname: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
      }),
      { DB: db },
    );
  }

  async function uploadTinyPng(token: string): Promise<string> {
    const res = await req('/api/uploads', {
      method: 'POST',
      token,
      body: {
        filename: 'test.png',
        mimeType: 'image/png',
        dataBase64: TINY_PNG_BASE64,
      },
    });
    assert.equal(res.status, 201);
    const data = (await res.json()) as { id: string; url: string };
    uploadedAssetIds.push(data.id);
    return data.url;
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
    await db
      .prepare(
        'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(bobId, aliceId, now)
      .run();
  });

  after(async () => {
    try {
      await db
        .prepare(
          `DELETE FROM direct_message_reactions
           WHERE message_id IN (
             SELECT id FROM direct_messages
             WHERE sender_id IN (?, ?, ?) OR receiver_id IN (?, ?, ?)
           )`,
        )
        .bind(aliceId, bobId, carolId, aliceId, bobId, carolId)
        .run();
      await db
        .prepare(
          'DELETE FROM direct_messages WHERE sender_id IN (?, ?, ?) OR receiver_id IN (?, ?, ?)',
        )
        .bind(aliceId, bobId, carolId, aliceId, bobId, carolId)
        .run();
      for (const id of uploadedAssetIds) {
        await db
          .prepare('DELETE FROM media_assets WHERE id = ?')
          .bind(id)
          .run();
      }
      await db
        .prepare(
          'DELETE FROM dm_conversation_states WHERE user_id IN (?, ?, ?) OR peer_id IN (?, ?, ?)',
        )
        .bind(aliceId, bobId, carolId, aliceId, bobId, carolId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id IN (?, ?, ?) OR following_id IN (?, ?, ?)',
        )
        .bind(aliceId, bobId, carolId, aliceId, bobId, carolId)
        .run();
      await db
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id IN (?, ?, ?) OR blocked_id IN (?, ?, ?)',
        )
        .bind(aliceId, bobId, carolId, aliceId, bobId, carolId)
        .run();
      await db
        .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?)')
        .bind(aliceId, bobId, carolId)
        .run();
      await db
        .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?)')
        .bind(aliceId, bobId, carolId)
        .run();
      await db
        .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
        .bind(aliceId, bobId, carolId)
        .run();
    } finally {
      await disposeProxy();
    }
  });

  it('supports image-only and mixed messages, rejects external URLs and >4 images', async () => {
    const img1 = await uploadTinyPng(aliceToken);
    const img2 = await uploadTinyPng(aliceToken);

    // Reject empty text + empty images
    const emptyRes = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '   ', images: [] },
    });
    assert.equal(emptyRes.status, 400);

    // Reject external URL injection
    const extRes = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '', images: ['https://evil.example.com/x.png'] },
    });
    assert.equal(extRes.status, 400);

    // Reject > 4 images
    const tooManyRes = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '', images: [img1, img2, img1, img2, img1] },
    });
    assert.equal(tooManyRes.status, 400);

    // Pure image message succeeds
    const imgOnlyRes = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '', images: [img1, img2] },
    });
    assert.equal(imgOnlyRes.status, 201);
    const imgOnlyData = (await imgOnlyRes.json()) as {
      message: { id: string; content: string; images: string[] };
    };
    assert.equal(imgOnlyData.message.content, '');
    assert.deepEqual(imgOnlyData.message.images, [img1, img2]);

    // Conversations list reflects imagesCount for preview
    const convRes = await req('/api/messages/conversations', {
      token: bobToken,
    });
    assert.equal(convRes.status, 200);
    const convData = (await convRes.json()) as {
      conversations: Array<{
        peer: { id: string };
        lastMessage: { id: string; imagesCount: number; content: string };
        unreadCount: number;
      }>;
    };
    const conv = convData.conversations.find((c) => c.peer.id === aliceId);
    assert.ok(conv);
    assert.equal(conv.lastMessage.id, imgOnlyData.message.id);
    assert.equal(conv.lastMessage.imagesCount, 2);
    assert.equal(conv.unreadCount, 1);

    // GET /api/messages/with/:peerId is strictly read-only and must not mark isRead = true
    const bobThreadRes = await req(`/api/messages/with/${aliceId}`, {
      token: bobToken,
    });
    assert.equal(bobThreadRes.status, 200);
    const aliceBeforeReadRes = await req(`/api/messages/with/${bobId}`, {
      token: aliceToken,
    });
    const aliceBeforeRead = (await aliceBeforeReadRes.json()) as {
      messages: Array<{ id: string; isRead: boolean; images: string[] }>;
    };
    const sentMsgBefore = aliceBeforeRead.messages.find(
      (m) => m.id === imgOnlyData.message.id,
    );
    assert.ok(sentMsgBefore);
    assert.equal(sentMsgBefore.isRead, false);

    // Explicit POST /api/messages/with/:peerId/read marks isRead = true for Alice's view
    const bobReadRes = await req(`/api/messages/with/${aliceId}/read`, {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(bobReadRes.status, 200);
    const aliceThreadRes = await req(`/api/messages/with/${bobId}`, {
      token: aliceToken,
    });
    const aliceThread = (await aliceThreadRes.json()) as {
      messages: Array<{ id: string; isRead: boolean; images: string[] }>;
    };
    const sentMsg = aliceThread.messages.find(
      (m) => m.id === imgOnlyData.message.id,
    );
    assert.ok(sentMsg);
    assert.equal(sentMsg.isRead, true);
    assert.deepEqual(sentMsg.images, [img1, img2]);
  });

  it('supports emoji reactions with idempotency, whitelist, participant and block checks', async () => {
    const sendRes = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '测试表情回应消息' },
    });
    assert.equal(sendRes.status, 201);
    const { message } = (await sendRes.json()) as { message: { id: string } };

    // Reject non-whitelisted emoji
    const badEmojiRes = await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: bobToken,
      body: { emoji: '💀' },
    });
    assert.equal(badEmojiRes.status, 400);

    // Reject non-participant Carol
    const carolRes = await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: carolToken,
      body: { emoji: '👍' },
    });
    assert.equal(carolRes.status, 404);

    // Bob reacts with 👍 (idempotent on duplicate)
    const r1 = await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: bobToken,
      body: { emoji: '👍' },
    });
    assert.equal(r1.status, 200);
    const r1Dup = await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: bobToken,
      body: { emoji: '👍' },
    });
    assert.equal(r1Dup.status, 200);
    const r1Data = (await r1Dup.json()) as {
      reactions: Array<{ emoji: string; count: number; reactedByMe: boolean }>;
    };
    assert.deepEqual(r1Data.reactions, [
      { emoji: '👍', count: 1, reactedByMe: true },
    ]);

    // Alice also reacts with 👍 -> count becomes 2
    const r2 = await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: aliceToken,
      body: { emoji: '👍' },
    });
    assert.equal(r2.status, 200);
    const r2Data = (await r2.json()) as {
      reactions: Array<{ emoji: string; count: number; reactedByMe: boolean }>;
    };
    assert.deepEqual(r2Data.reactions, [
      { emoji: '👍', count: 2, reactedByMe: true },
    ]);

    // Bob removes 👍 -> count becomes 1, reactedByMe false for Bob
    const r3 = await req(`/api/messages/${message.id}/reactions`, {
      method: 'DELETE',
      token: bobToken,
      body: { emoji: '👍' },
    });
    assert.equal(r3.status, 200);
    const r3Data = (await r3.json()) as {
      reactions: Array<{ emoji: string; count: number; reactedByMe: boolean }>;
    };
    assert.deepEqual(r3Data.reactions, [
      { emoji: '👍', count: 1, reactedByMe: false },
    ]);

    // Block check: Bob blocks Alice -> Alice cannot react
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(bobId, aliceId, now)
      .run();
    const blockedReact = await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: aliceToken,
      body: { emoji: '❤️' },
    });
    assert.equal(blockedReact.status, 403);
    await db
      .prepare(
        'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
      )
      .bind(bobId, aliceId)
      .run();
  });

  it('enforces 2-minute recall window, clears content/images/reactions/unread, and supports delete-for-self isolation', async () => {
    const img = await uploadTinyPng(aliceToken);
    const sendRes = await req(`/api/messages/with/${bobId}`, {
      method: 'POST',
      token: aliceToken,
      body: { content: '即将撤回的消息', images: [img] },
    });
    assert.equal(sendRes.status, 201);
    const { message } = (await sendRes.json()) as { message: { id: string } };

    // Add a reaction before recall
    await req(`/api/messages/${message.id}/reactions`, {
      method: 'PUT',
      token: bobToken,
      body: { emoji: '😂' },
    });

    // Receiver cannot recall
    const receiverRecall = await req(`/api/messages/${message.id}/recall`, {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(receiverRecall.status, 403);

    // Sender recalls within 2 minutes
    const recallRes = await req(`/api/messages/${message.id}/recall`, {
      method: 'POST',
      token: aliceToken,
    });
    assert.equal(recallRes.status, 200);

    // Recalled message has cleared content, images, reactions, and cannot be reacted to
    const bobThread = (await (
      await req(`/api/messages/with/${aliceId}`, { token: bobToken })
    ).json()) as {
      messages: Array<{
        id: string;
        content: string;
        images: string[];
        reactions: unknown[];
        recalledAt: string | null;
      }>;
    };
    const recalled = bobThread.messages.find((m) => m.id === message.id);
    assert.ok(recalled);
    assert.equal(recalled.content, '');
    assert.deepEqual(recalled.images, []);
    assert.deepEqual(recalled.reactions, []);
    assert.ok(recalled.recalledAt);

    const reactAfterRecall = await req(
      `/api/messages/${message.id}/reactions`,
      {
        method: 'PUT',
        token: bobToken,
        body: { emoji: '👍' },
      },
    );
    assert.equal(reactAfterRecall.status, 400);

    // Message older than 2 minutes cannot be recalled
    const oldMsgId = `${prefix}_old_msg`;
    const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const convKey =
      aliceId < bobId ? `${aliceId}:${bobId}` : `${bobId}:${aliceId}`;
    await db
      .prepare(
        `INSERT INTO direct_messages (id, conversation_key, sender_id, receiver_id, content, images_json, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, '[]', 0, ?)`,
      )
      .bind(
        oldMsgId,
        convKey,
        aliceId,
        bobId,
        '超过两分钟的消息',
        threeMinutesAgo,
      )
      .run();

    const expiredRecall = await req(`/api/messages/${oldMsgId}/recall`, {
      method: 'POST',
      token: aliceToken,
    });
    assert.equal(expiredRecall.status, 400);

    // Delete-for-self: Bob deletes oldMsgId -> hidden from Bob, still visible to Alice
    const delRes = await req(`/api/messages/${oldMsgId}`, {
      method: 'DELETE',
      token: bobToken,
    });
    assert.equal(delRes.status, 200);

    const bobAfterDel = (await (
      await req(`/api/messages/with/${aliceId}`, { token: bobToken })
    ).json()) as { messages: Array<{ id: string }> };
    assert.equal(
      bobAfterDel.messages.some((m) => m.id === oldMsgId),
      false,
    );

    const aliceAfterDel = (await (
      await req(`/api/messages/with/${bobId}`, { token: aliceToken })
    ).json()) as { messages: Array<{ id: string }> };
    assert.equal(
      aliceAfterDel.messages.some((m) => m.id === oldMsgId),
      true,
    );
  });
});
