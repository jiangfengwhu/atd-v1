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
  createOrUpdateNotification,
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from '../src/lib/notifications';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

function createMockRealtimeTracker() {
  const pushedEvents: Array<{ userId: string; payload: unknown }> = [];
  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const userId = (id as unknown as { name: string }).name;
      return {
        async fetch(_input: RequestInfo | URL, init?: RequestInit) {
          const bodyText =
            typeof init?.body === 'string' ? init.body : undefined;
          pushedEvents.push({
            userId,
            payload: bodyText ? JSON.parse(bodyText) : null,
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return {
    namespace,
    pushedEvents,
    clear() {
      pushedEvents.length = 0;
    },
  };
}

describe('Notification preferences API and write-time filtering', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `notifpref_${Date.now()}`;
  const aliceId = `${prefix}_alice`; // recipient
  const bobId = `${prefix}_bob`; // followed by alice
  const carolId = `${prefix}_carol`; // not followed by alice
  const blockedId = `${prefix}_blocked`; // blocked by alice
  const mutedId = `${prefix}_muted`; // muted by alice

  const aliceToken = `${prefix}_alice_tok`;
  const postId = `${prefix}_post`;
  const now = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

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

  async function countNotifications(recipientId: string): Promise<number> {
    const row = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ?',
      )
      .bind(recipientId)
      .first<{ cnt: number }>();
    return Number(row?.cnt ?? 0);
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: aliceId, nick: `Alice_${prefix.slice(-5)}`, token: aliceToken },
      { id: bobId, nick: `Bob_${prefix.slice(-5)}`, token: null },
      { id: carolId, nick: `Carol_${prefix.slice(-5)}`, token: null },
      { id: blockedId, nick: `Blocked_${prefix.slice(-5)}`, token: null },
      { id: mutedId, nick: `Muted_${prefix.slice(-5)}`, token: null },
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

    // Alice blocks blockedId and mutes mutedId
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(aliceId, blockedId, now)
      .run();
    await db
      .prepare(
        `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 1, NULL, ?)`,
      )
      .bind(aliceId, mutedId, now)
      .run();

    // Seed a post owned by Alice
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, ?)`,
      )
      .bind(postId, aliceId, '测试通知偏好设置的动态内容', now, now)
      .run();
  });

  after(async () => {
    const allIds = [aliceId, bobId, carolId, blockedId, mutedId];
    const ph = allIds.map(() => '?').join(', ');
    await db
      .prepare(
        `DELETE FROM notifications WHERE recipient_id IN (${ph}) OR actor_id IN (${ph})`,
      )
      .bind(...allIds, ...allIds)
      .run();
    await db
      .prepare(
        `DELETE FROM user_notification_preferences WHERE user_id IN (${ph})`,
      )
      .bind(...allIds)
      .run();
    await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
    await db
      .prepare(
        `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
      )
      .bind(...allIds, ...allIds)
      .run();
    await db
      .prepare(
        `DELETE FROM user_mutes WHERE muter_id IN (${ph}) OR muted_id IN (${ph})`,
      )
      .bind(...allIds, ...allIds)
      .run();
    await db
      .prepare(
        `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
      )
      .bind(...allIds, ...allIds)
      .run();
    await db
      .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
      .bind(...allIds)
      .run();
    await db
      .prepare(`DELETE FROM users WHERE id IN (${ph})`)
      .bind(...allIds)
      .run();
    await disposeProxy();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const getRes = await req('/api/notifications/preferences');
    assert.equal(getRes.status, 401);

    const putRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      body: DEFAULT_NOTIFICATION_PREFERENCES,
    });
    assert.equal(putRes.status, 401);
  });

  it('returns default all-enabled preferences and validates PUT payloads', async () => {
    const getRes = await req('/api/notifications/preferences', {
      token: aliceToken,
    });
    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as {
      preferences: NotificationPreferences;
    };
    assert.deepEqual(getJson.preferences, DEFAULT_NOTIFICATION_PREFERENCES);

    // Missing field -> 400
    const missingRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: aliceToken,
      body: { like: false, comment: true },
    });
    assert.equal(missingRes.status, 400);

    // Non-boolean field -> 400
    const badTypeRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: aliceToken,
      body: {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        like: 'false',
      },
    });
    assert.equal(badTypeRes.status, 400);

    // Valid update -> 200 and persisted
    const nextPrefs: NotificationPreferences = {
      like: false,
      comment: true,
      mention: true,
      repost: false,
      quote: true,
      follow: true,
      onlyFromFollowing: false,
    };
    const putRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: aliceToken,
      body: nextPrefs,
    });
    assert.equal(putRes.status, 200);
    const putJson = (await putRes.json()) as {
      ok: true;
      preferences: NotificationPreferences;
    };
    assert.equal(putJson.ok, true);
    assert.deepEqual(putJson.preferences, nextPrefs);

    const refetchRes = await req('/api/notifications/preferences', {
      token: aliceToken,
    });
    assert.equal(refetchRes.status, 200);
    const refetchJson = (await refetchRes.json()) as {
      preferences: NotificationPreferences;
    };
    assert.deepEqual(refetchJson.preferences, nextPrefs);
  });

  it('suppresses disabled notification types before DB write and realtime push', async () => {
    const realtime = createMockRealtimeTracker();
    const env = { DB: db, USER_REALTIME: realtime.namespace };

    // Currently Alice has like=false, repost=false, comment=true, onlyFromFollowing=false
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: bobId,
      type: 'like',
      postId,
      contentPreview: '点赞应被拦截',
    });
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: bobId,
      type: 'repost',
      postId,
      contentPreview: '转发应被拦截',
    });

    assert.equal(await countNotifications(aliceId), 0);
    assert.equal(realtime.pushedEvents.length, 0);

    // Comment is enabled -> should write and push
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: carolId,
      type: 'comment',
      postId,
      contentPreview: '评论应正常写入',
    });

    assert.equal(await countNotifications(aliceId), 1);
    assert.equal(realtime.pushedEvents.length, 1);
    assert.equal(realtime.pushedEvents[0]?.userId, aliceId);
  });

  it('enforces onlyFromFollowing for unfollowed actors while allowing followed actors', async () => {
    const realtime = createMockRealtimeTracker();
    const env = { DB: db, USER_REALTIME: realtime.namespace };

    const putRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: aliceToken,
      body: {
        like: true,
        comment: true,
        mention: true,
        repost: true,
        quote: true,
        follow: true,
        onlyFromFollowing: true,
      },
    });
    assert.equal(putRes.status, 200);

    const beforeCount = await countNotifications(aliceId);

    // Unfollowed Carol's like, mention, and follow should all be suppressed
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: carolId,
      type: 'like',
      postId,
      contentPreview: '未关注用户点赞',
    });
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: carolId,
      type: 'follow',
      contentPreview: '未关注用户关注',
    });

    assert.equal(await countNotifications(aliceId), beforeCount);
    assert.equal(realtime.pushedEvents.length, 0);

    // Followed Bob's like should be written and pushed
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: bobId,
      type: 'like',
      postId,
      contentPreview: '已关注用户点赞',
    });

    assert.equal(await countNotifications(aliceId), beforeCount + 1);
    assert.equal(realtime.pushedEvents.length, 1);
  });

  it('preserves existing block and mute suppression rules even when all preferences are enabled', async () => {
    const realtime = createMockRealtimeTracker();
    const env = { DB: db, USER_REALTIME: realtime.namespace };

    const putRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: aliceToken,
      body: DEFAULT_NOTIFICATION_PREFERENCES,
    });
    assert.equal(putRes.status, 200);

    const beforeCount = await countNotifications(aliceId);

    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: blockedId,
      type: 'mention',
      postId,
      contentPreview: '拉黑用户提及',
    });
    await createOrUpdateNotification(env, {
      recipientId: aliceId,
      actorId: mutedId,
      type: 'comment',
      postId,
      contentPreview: '静音用户评论',
    });

    assert.equal(await countNotifications(aliceId), beforeCount);
    assert.equal(realtime.pushedEvents.length, 0);
  });
});
