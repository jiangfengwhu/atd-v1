import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database, ExecutionContext } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { fanOutNewPostNotifications } from '../src/lib/post-subscriptions';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);

interface RemoveFollowerResponse {
  ok: true;
  removed: boolean;
  followersCount: number;
}

describe('DELETE /api/users/me/followers/:followerId', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `rm_follower_${Date.now()}`;
  const selfId = `${prefix}_self`;
  const oneWayFollowerId = `${prefix}_oneway`;
  const mutualFollowerId = `${prefix}_mutual`;
  const subscriberFollowerId = `${prefix}_subscriber`;
  const remainingSubscriberId = `${prefix}_remain_sub`;
  const officialFollowerId = `${prefix}_official`;
  const strangerId = `${prefix}_stranger`;
  const postId = `${prefix}_post_1`;

  const selfToken = `${prefix}_self_tok`;
  const oneWayToken = `${prefix}_oneway_tok`;
  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    selfId,
    oneWayFollowerId,
    mutualFollowerId,
    subscriberFollowerId,
    remainingSubscriberId,
    officialFollowerId,
    strangerId,
  ];

  async function req(
    pathname: string,
    options: { method?: string; token?: string } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    const backgroundPromises: Promise<unknown>[] = [];
    const executionCtx = {
      waitUntil(promise: Promise<unknown>) {
        backgroundPromises.push(promise);
      },
      passThroughOnException() {},
    } as unknown as ExecutionContext;

    const res = await app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
      }),
      { DB: db },
      executionCtx,
    );
    if (backgroundPromises.length > 0) {
      await Promise.allSettled(backgroundPromises);
    }
    return res;
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const usersToInsert = [
      { id: selfId, nick: 'SelfUser', followersCount: 5 },
      { id: oneWayFollowerId, nick: 'OneWayFollower', followersCount: 0 },
      { id: mutualFollowerId, nick: 'MutualFollower', followersCount: 1 },
      {
        id: subscriberFollowerId,
        nick: 'SubscriberFollower',
        followersCount: 0,
      },
      {
        id: remainingSubscriberId,
        nick: 'RemainingSubscriber',
        followersCount: 0,
      },
      { id: officialFollowerId, nick: 'OfficialFollower', followersCount: 0 },
      { id: strangerId, nick: 'StrangerUser', followersCount: 0 },
    ];

    for (const u of usersToInsert) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.followersCount,
          nowIso,
          nowIso,
        )
        .run();
    }

    for (const [userId, token] of [
      [selfId, selfToken],
      [oneWayFollowerId, oneWayToken],
    ] as const) {
      const tokenHash = await sha256Hex(token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), userId, tokenHash, futureExp, nowIso)
        .run();
    }

    await db
      .prepare(
        `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(
        officialFollowerId,
        `official_${prefix.slice(-5)}`,
        '官方认证',
        nowIso,
      )
      .run();

    // 5 incoming followers for selfId:
    // oneWayFollowerId, mutualFollowerId, subscriberFollowerId (notify_on_post=1),
    // remainingSubscriberId (notify_on_post=1), officialFollowerId
    // Plus outgoing follow: selfId -> mutualFollowerId
    const follows: Array<[string, string, number]> = [
      [oneWayFollowerId, selfId, 0],
      [mutualFollowerId, selfId, 0],
      [selfId, mutualFollowerId, 0],
      [subscriberFollowerId, selfId, 1],
      [remainingSubscriberId, selfId, 1],
      [officialFollowerId, selfId, 0],
    ];

    for (const [follower, following, notifyOnPost] of follows) {
      await db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, notify_on_post, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(follower, following, notifyOnPost, nowIso)
        .run();
    }

    // Seed an unread follow notification from oneWayFollowerId -> selfId
    await db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, actor_id, type, content_preview, is_read, created_at)
         VALUES (?, ?, ?, 'follow', '关注了你', 0, ?)`,
      )
      .bind(`${prefix}_notif_follow`, selfId, oneWayFollowerId, nowIso)
      .run();

    // Seed a post by selfId to verify post subscription fan-out after removing subscriberFollowerId
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(postId, selfId, '测试发帖订阅通知内容', nowIso, nowIso)
      .run();
  });

  after(async () => {
    const placeholders = allUserIds.map(() => '?').join(',');
    await db.batch([
      db
        .prepare(
          `DELETE FROM notifications WHERE recipient_id IN (${placeholders}) OR actor_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db.prepare('DELETE FROM posts WHERE id = ?').bind(postId),
      db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
        )
        .bind(...allUserIds, ...allUserIds),
      db
        .prepare(
          `DELETE FROM official_accounts WHERE user_id IN (${placeholders})`,
        )
        .bind(...allUserIds),
      db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...allUserIds),
      db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...allUserIds),
    ]);
    if (disposeProxy) {
      await disposeProxy();
    }
  });

  it('rejects unauthenticated requests with 401 and self-removal with 400', async () => {
    const unauthRes = await req(
      `/api/users/me/followers/${encodeURIComponent(oneWayFollowerId)}`,
      { method: 'DELETE' },
    );
    assert.equal(unauthRes.status, 401);

    const selfRes = await req(
      `/api/users/me/followers/${encodeURIComponent(selfId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(selfRes.status, 400);
  });

  it('removes a follower, decrements followers_count atomically, clears unread follow notification, and does not block', async () => {
    const res = await req(
      `/api/users/me/followers/${encodeURIComponent(oneWayFollowerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as RemoveFollowerResponse;
    assert.deepEqual(body, {
      ok: true,
      removed: true,
      followersCount: 4,
    });

    const followRow = await db
      .prepare(
        'SELECT 1 AS found FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(oneWayFollowerId, selfId)
      .first<{ found: number }>();
    assert.equal(followRow, null);

    const selfRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(selfId)
      .first<{ followers_count: number }>();
    assert.equal(selfRow?.followers_count, 4);

    // Unread follow notification should be cleared
    const unreadFollowNotif = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'follow' AND is_read = 0`,
      )
      .bind(selfId, oneWayFollowerId)
      .first<{ cnt: number }>();
    assert.equal(Number(unreadFollowNotif?.cnt ?? 0), 0);

    // Must not insert into user_blocks
    const blockRow = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM user_blocks
         WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`,
      )
      .bind(selfId, oneWayFollowerId, oneWayFollowerId, selfId)
      .first<{ cnt: number }>();
    assert.equal(Number(blockRow?.cnt ?? 0), 0);

    // Removed follower can follow selfId again
    const refollowRes = await req(
      `/api/users/${encodeURIComponent(selfId)}/follow`,
      { method: 'POST', token: oneWayToken },
    );
    assert.equal(refollowRes.status, 200);
    const refollowBody = (await refollowRes.json()) as {
      ok: true;
      following: boolean;
      followersCount: number;
    };
    assert.equal(refollowBody.following, true);
    assert.equal(refollowBody.followersCount, 5);

    // Remove again so subsequent tests have a predictable count (4)
    const removeAgainRes = await req(
      `/api/users/me/followers/${encodeURIComponent(oneWayFollowerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(removeAgainRes.status, 200);
    const removeAgainBody =
      (await removeAgainRes.json()) as RemoveFollowerResponse;
    assert.equal(removeAgainBody.removed, true);
    assert.equal(removeAgainBody.followersCount, 4);
  });

  it('preserves outgoing follow in a mutual-follow relationship', async () => {
    const res = await req(
      `/api/users/me/followers/${encodeURIComponent(mutualFollowerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as RemoveFollowerResponse;
    assert.deepEqual(body, {
      ok: true,
      removed: true,
      followersCount: 3,
    });

    // Incoming follow is removed
    const incoming = await db
      .prepare(
        'SELECT 1 AS found FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(mutualFollowerId, selfId)
      .first<{ found: number }>();
    assert.equal(incoming, null);

    // Outgoing follow is preserved
    const outgoing = await db
      .prepare(
        'SELECT 1 AS found FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(selfId, mutualFollowerId)
      .first<{ found: number }>();
    assert.equal(outgoing?.found, 1);

    // Mutual follower's own followers_count is untouched
    const mutualRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(mutualFollowerId)
      .first<{ followers_count: number }>();
    assert.equal(mutualRow?.followers_count, 1);
  });

  it('cleans up notify_on_post subscription so removed follower no longer receives new_post notifications', async () => {
    const res = await req(
      `/api/users/me/followers/${encodeURIComponent(subscriberFollowerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as RemoveFollowerResponse;
    assert.deepEqual(body, {
      ok: true,
      removed: true,
      followersCount: 2,
    });

    const fanOutResult = await fanOutNewPostNotifications(
      { DB: db },
      {
        authorId: selfId,
        postId,
        content: '测试发帖订阅通知内容',
        nowIso,
      },
    );
    assert.equal(fanOutResult.notifiedCount, 1);

    const removedSubNotif = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'new_post' AND post_id = ?`,
      )
      .bind(subscriberFollowerId, selfId, postId)
      .first<{ cnt: number }>();
    assert.equal(Number(removedSubNotif?.cnt ?? 0), 0);

    const remainingSubNotif = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM notifications
         WHERE recipient_id = ? AND actor_id = ? AND type = 'new_post' AND post_id = ?`,
      )
      .bind(remainingSubscriberId, selfId, postId)
      .first<{ cnt: number }>();
    assert.equal(Number(remainingSubNotif?.cnt ?? 0), 1);
  });

  it('allows removing an official account follower', async () => {
    const res = await req(
      `/api/users/me/followers/${encodeURIComponent(officialFollowerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as RemoveFollowerResponse;
    assert.deepEqual(body, {
      ok: true,
      removed: true,
      followersCount: 1,
    });
  });

  it('is idempotent on repeated calls or non-followers without over-decrementing followers_count', async () => {
    // Repeat removal of already removed follower
    const repeatRes = await req(
      `/api/users/me/followers/${encodeURIComponent(officialFollowerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(repeatRes.status, 200);
    const repeatBody = (await repeatRes.json()) as RemoveFollowerResponse;
    assert.deepEqual(repeatBody, {
      ok: true,
      removed: false,
      followersCount: 1,
    });

    // Removal of a stranger who never followed selfId
    const strangerRes = await req(
      `/api/users/me/followers/${encodeURIComponent(strangerId)}`,
      { method: 'DELETE', token: selfToken },
    );
    assert.equal(strangerRes.status, 200);
    const strangerBody = (await strangerRes.json()) as RemoveFollowerResponse;
    assert.deepEqual(strangerBody, {
      ok: true,
      removed: false,
      followersCount: 1,
    });

    const selfRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(selfId)
      .first<{ followers_count: number }>();
    assert.equal(selfRow?.followers_count, 1);
  });
});
