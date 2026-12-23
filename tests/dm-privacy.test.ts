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
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/messages', messageRoutes);
app.route('/api/posts', postRoutes);

describe('DM privacy policy and recipient permission checks', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `dmpriv_${Date.now()}`;
  const aliceId = `${prefix}_alice`; // recipient whose policy changes
  const bobId = `${prefix}_bob`; // followed by alice
  const carolId = `${prefix}_carol`; // not followed by alice
  const daveId = `${prefix}_dave`; // open recipient (no user_profiles row)

  const aliceToken = `${prefix}_alice_tok`;
  const bobToken = `${prefix}_bob_tok`;
  const carolToken = `${prefix}_carol_tok`;

  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  let sharedPostId = '';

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
      { id: daveId, nick: `Dave_${prefix.slice(-5)}`, token: null },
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

      if (u.token) {
        const tokenHash = await sha256Hex(u.token);
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(crypto.randomUUID(), u.id, tokenHash, futureExp, now)
          .run();
      }
    }

    // Alice follows Bob (but NOT Carol)
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(aliceId, bobId, now)
      .run();

    // Seed a post by Carol to test share-dm
    sharedPostId = `${prefix}_post`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, ?)`,
      )
      .bind(sharedPostId, carolId, '测试私信分享权限的动态内容', now, now)
      .run();
  });

  after(async () => {
    await db
      .prepare('DELETE FROM direct_message_post_shares WHERE post_id = ?')
      .bind(sharedPostId)
      .run();
    await db
      .prepare(
        'DELETE FROM direct_messages WHERE sender_id IN (?, ?, ?, ?) OR receiver_id IN (?, ?, ?, ?)',
      )
      .bind(aliceId, bobId, carolId, daveId, aliceId, bobId, carolId, daveId)
      .run();
    await db
      .prepare('DELETE FROM post_metrics WHERE post_id = ?')
      .bind(sharedPostId)
      .run();
    await db.prepare('DELETE FROM posts WHERE id = ?').bind(sharedPostId).run();
    await db
      .prepare(
        'DELETE FROM user_follows WHERE follower_id IN (?, ?, ?, ?) OR following_id IN (?, ?, ?, ?)',
      )
      .bind(aliceId, bobId, carolId, daveId, aliceId, bobId, carolId, daveId)
      .run();
    await db
      .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?, ?)')
      .bind(aliceId, bobId, carolId, daveId)
      .run();
    await db
      .prepare('DELETE FROM sessions WHERE user_id IN (?, ?, ?, ?)')
      .bind(aliceId, bobId, carolId, daveId)
      .run();
    await db
      .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?)')
      .bind(aliceId, bobId, carolId, daveId)
      .run();
    await disposeProxy();
  });

  it('defaults to everyone for users without user_profiles rows and validates privacy updates', async () => {
    const meRes = await req('/api/auth/me', { token: aliceToken });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as { user: { dmPolicy: string } };
    assert.equal(meJson.user.dmPolicy, 'everyone');

    const getRes = await req('/api/messages/privacy', { token: aliceToken });
    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as { dmPolicy: string };
    assert.equal(getJson.dmPolicy, 'everyone');

    // Invalid policy returns 400
    const badRes = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmPolicy: 'friends_only' },
    });
    assert.equal(badRes.status, 400);

    // Carol can send an initial DM while Alice is 'everyone'
    const sendRes = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: carolToken,
      body: { content: '你好 Alice，这是历史消息' },
    });
    assert.equal(sendRes.status, 201);
  });

  it('enforces following policy for both DM send and post share-dm', async () => {
    const putRes = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmPolicy: 'following' },
    });
    assert.equal(putRes.status, 200);
    assert.equal(
      ((await putRes.json()) as { dmPolicy: string }).dmPolicy,
      'following',
    );

    // Unfollowed Carol is rejected with 403 on DM send
    const carolDmRes = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: carolToken,
      body: { content: '应该被拦截' },
    });
    assert.equal(carolDmRes.status, 403);
    const carolDmErr = (await carolDmRes.json()) as { error: string };
    assert.match(carolDmErr.error, /关注/);

    // Unfollowed Carol is rejected with 403 on share-dm
    const carolShareRes = await req(`/api/posts/${sharedPostId}/share-dm`, {
      method: 'POST',
      token: carolToken,
      body: { recipientIds: [aliceId], note: '分享给你' },
    });
    assert.equal(carolShareRes.status, 403);

    // Followed Bob succeeds on both DM send and share-dm
    const bobDmRes = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: bobToken,
      body: { content: 'Bob 可以发消息' },
    });
    assert.equal(bobDmRes.status, 201);

    const bobShareRes = await req(`/api/posts/${sharedPostId}/share-dm`, {
      method: 'POST',
      token: bobToken,
      body: { recipientIds: [aliceId], note: 'Bob 分享动态' },
    });
    assert.equal(bobShareRes.status, 201);

    // GET /api/messages/share-recipients reflects canMessage accurately
    const carolSearchRes = await req(
      `/api/messages/share-recipients?q=${encodeURIComponent(`Alice_${prefix.slice(-5)}`)}`,
      { token: carolToken },
    );
    assert.equal(carolSearchRes.status, 200);
    const carolSearchJson = (await carolSearchRes.json()) as {
      recipients: Array<{
        id: string;
        canMessage: boolean;
        dmBlockedReason: string | null;
      }>;
    };
    const aliceForCarol = carolSearchJson.recipients.find(
      (r) => r.id === aliceId,
    );
    assert.ok(aliceForCarol);
    assert.equal(aliceForCarol.canMessage, false);
    assert.ok(aliceForCarol.dmBlockedReason);

    const bobSearchRes = await req(
      `/api/messages/share-recipients?q=${encodeURIComponent(`Alice_${prefix.slice(-5)}`)}`,
      { token: bobToken },
    );
    assert.equal(bobSearchRes.status, 200);
    const bobSearchJson = (await bobSearchRes.json()) as {
      recipients: Array<{
        id: string;
        canMessage: boolean;
        dmBlockedReason: string | null;
      }>;
    };
    const aliceForBob = bobSearchJson.recipients.find((r) => r.id === aliceId);
    assert.ok(aliceForBob);
    assert.equal(aliceForBob.canMessage, true);
    assert.equal(aliceForBob.dmBlockedReason, null);

    // GET /api/users/:id reflects canMessage & dmBlockedReason
    const userForCarolRes = await req(`/api/users/${aliceId}`, {
      token: carolToken,
    });
    assert.equal(userForCarolRes.status, 200);
    const userForCarol = (
      (await userForCarolRes.json()) as {
        user: { canMessage: boolean; dmBlockedReason: string | null };
      }
    ).user;
    assert.equal(userForCarol.canMessage, false);
    assert.ok(userForCarol.dmBlockedReason);

    const userForBobRes = await req(`/api/users/${aliceId}`, {
      token: bobToken,
    });
    assert.equal(userForBobRes.status, 200);
    const userForBob = (
      (await userForBobRes.json()) as {
        user: { canMessage: boolean; dmBlockedReason: string | null };
      }
    ).user;
    assert.equal(userForBob.canMessage, true);
    assert.equal(userForBob.dmBlockedReason, null);
  });

  it('enforces none policy, preserves historical messages, and rejects batch share-dm atomically', async () => {
    const putRes = await req('/api/messages/privacy', {
      method: 'PUT',
      token: aliceToken,
      body: { dmPolicy: 'none' },
    });
    assert.equal(putRes.status, 200);

    // Even followed Bob gets 403
    const bobDmRes = await req(`/api/messages/with/${aliceId}`, {
      method: 'POST',
      token: bobToken,
      body: { content: 'none 策略下不能发送' },
    });
    assert.equal(bobDmRes.status, 403);

    // Historical messages remain readable in GET /api/messages/with/:peerId with canMessage=false
    const threadRes = await req(`/api/messages/with/${aliceId}`, {
      token: carolToken,
    });
    assert.equal(threadRes.status, 200);
    const threadJson = (await threadRes.json()) as {
      canMessage: boolean;
      dmBlockedReason: string | null;
      messages: Array<{ content: string }>;
    };
    assert.equal(threadJson.canMessage, false);
    assert.ok(threadJson.dmBlockedReason);
    assert.ok(
      threadJson.messages.some((m) => m.content === '你好 Alice，这是历史消息'),
    );

    // Batch share-dm to [daveId (allowed), aliceId (restricted)] must reject 403 and write 0 messages to Dave
    const batchRes = await req(`/api/posts/${sharedPostId}/share-dm`, {
      method: 'POST',
      token: carolToken,
      body: { recipientIds: [daveId, aliceId], note: '批量分享不应部分写入' },
    });
    assert.equal(batchRes.status, 403);
    const batchErr = (await batchRes.json()) as {
      error: string;
      blockedRecipientIds: string[];
    };
    assert.deepEqual(batchErr.blockedRecipientIds, [aliceId]);

    const daveCountRow = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM direct_messages WHERE receiver_id = ?',
      )
      .bind(daveId)
      .first<{ cnt: number }>();
    assert.equal(Number(daveCountRow?.cnt ?? 0), 0);
  });
});
