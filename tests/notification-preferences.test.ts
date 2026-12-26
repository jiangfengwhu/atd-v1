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
  evaluateNotificationPolicy,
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
      newPost: true,
      poll: true,
      postEdit: true,
      onlyFromFollowing: false,
      forNotFollowing: 'accept',
      forNotFollowers: 'accept',
      forNewAccounts: 'accept',
      forNoAvatar: 'accept',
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

  it('evaluates multi-dimension policy precedence (drop > filter > accept) and exempts follow_request', () => {
    const strictPrefs: NotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      follow: false,
      forNotFollowing: 'filter',
      forNotFollowers: 'filter',
      forNewAccounts: 'filter',
      forNoAvatar: 'drop',
    };
    const nowIso = '2026-06-15T00:00:00.000Z';

    // follow_request is always exempt even when follow=false and all source policies are drop/filter
    const followReqDecision = evaluateNotificationPolicy(
      strictPrefs,
      'follow_request',
      {
        recipientFollowsActor: false,
        actorFollowsRecipient: false,
        actorCreatedAt: '2026-06-14T00:00:00.000Z',
        actorAvatarUrl: '',
      },
      nowIso,
    );
    assert.deepEqual(followReqDecision, { action: 'accept', reason: null });

    // Multi-match where both filter (not_following, new_account) and drop (no_avatar) hit -> drop wins
    const dropWins = evaluateNotificationPolicy(
      strictPrefs,
      'comment',
      {
        recipientFollowsActor: false,
        actorFollowsRecipient: false,
        actorCreatedAt: '2026-06-10T00:00:00.000Z',
        actorAvatarUrl: '',
      },
      nowIso,
    );
    assert.equal(dropWins.action, 'drop');
    assert.equal(dropWins.reason, 'no_avatar');

    // Has custom avatar, established account (> 30 days), not followed -> filter wins
    const filterWins = evaluateNotificationPolicy(
      strictPrefs,
      'comment',
      {
        recipientFollowsActor: false,
        actorFollowsRecipient: true,
        actorCreatedAt: '2026-01-01T00:00:00.000Z',
        actorAvatarUrl: 'https://example.com/avatar.png',
      },
      nowIso,
    );
    assert.deepEqual(filterWins, {
      action: 'filter',
      reason: 'not_following',
    });

    // Established mutual follower with avatar -> accept
    const acceptDecision = evaluateNotificationPolicy(
      strictPrefs,
      'comment',
      {
        recipientFollowsActor: true,
        actorFollowsRecipient: true,
        actorCreatedAt: '2026-01-01T00:00:00.000Z',
        actorAvatarUrl: 'https://example.com/avatar.png',
      },
      nowIso,
    );
    assert.deepEqual(acceptDecision, { action: 'accept', reason: null });
  });

  it('validates 4-dimension policy enum values and maps legacy only_from_following = 1 rows to forNotFollowing = drop', async () => {
    const invalidPolicyRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: aliceToken,
      body: {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        forNoAvatar: 'quarantine',
      },
    });
    assert.equal(invalidPolicyRes.status, 400);

    // Simulate legacy DB row with only_from_following = 1 and default for_not_following = 'accept'
    await db
      .prepare(
        `INSERT INTO user_notification_preferences (
           user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow,
           only_from_following, for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at
         )
         VALUES (?, 1, 1, 1, 1, 1, 1, 1, 'accept', 'accept', 'accept', 'accept', ?)
         ON CONFLICT(user_id) DO UPDATE SET
           only_from_following = 1,
           for_not_following = 'accept'`,
      )
      .bind(aliceId, now)
      .run();

    const getRes = await req('/api/notifications/preferences', {
      token: aliceToken,
    });
    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as {
      preferences: NotificationPreferences;
    };
    assert.equal(getJson.preferences.onlyFromFollowing, true);
    assert.equal(getJson.preferences.forNotFollowing, 'drop');
  });

  it('quarantines filtered notifications away from main inbox/unread red dot and supports approve, dismiss, and clear', async () => {
    const realtime = createMockRealtimeTracker();
    const env = { DB: db, USER_REALTIME: realtime.namespace };

    // Clean Alice's previous notifications for deterministic assertions
    await db
      .prepare('DELETE FROM notifications WHERE recipient_id = ?')
      .bind(aliceId)
      .run();

    // Give Bob and Carol custom avatars and old created_at so only explicit dimensions trigger
    const oldCreatedAt = '2020-01-01T00:00:00.000Z';
    const newAccountId = `${prefix}_newacct`;
    const noAvatarId = `${prefix}_noavatar`;
    await db.batch([
      db
        .prepare('UPDATE users SET created_at = ? WHERE id IN (?, ?)')
        .bind(oldCreatedAt, bobId, carolId),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, updated_at)
           VALUES (?, 'https://example.com/bob.png', ?)
           ON CONFLICT(user_id) DO UPDATE SET avatar_url = excluded.avatar_url`,
        )
        .bind(bobId, now),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, updated_at)
           VALUES (?, 'https://example.com/carol.png', ?)
           ON CONFLICT(user_id) DO UPDATE SET avatar_url = excluded.avatar_url`,
        )
        .bind(carolId, now),
      // Bob also follows Alice back
      db
        .prepare(
          `INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(bobId, aliceId, now),
      // New account (created just now) with avatar, followed by Alice
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          newAccountId,
          `${newAccountId}@example.com`,
          `New_${prefix.slice(-5)}`,
          `new_${prefix.slice(-5)}`,
          'seed_new',
          new Date().toISOString(),
          new Date().toISOString(),
        ),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, updated_at)
           VALUES (?, 'https://example.com/new.png', ?)`,
        )
        .bind(newAccountId, now),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(aliceId, newAccountId, now),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(newAccountId, aliceId, now),
      // No-avatar account (old created_at, not followed)
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          noAvatarId,
          `${noAvatarId}@example.com`,
          `NoAv_${prefix.slice(-5)}`,
          `noav_${prefix.slice(-5)}`,
          'seed_noav',
          oldCreatedAt,
          oldCreatedAt,
        ),
    ]);

    try {
      // Configure tiered policy:
      // forNotFollowing = filter, forNewAccounts = filter, forNoAvatar = drop
      const putRes = await req('/api/notifications/preferences', {
        method: 'PUT',
        token: aliceToken,
        body: {
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          forNotFollowing: 'filter',
          forNotFollowers: 'accept',
          forNewAccounts: 'filter',
          forNoAvatar: 'drop',
        },
      });
      assert.equal(putRes.status, 200);

      // 1. Followed mutual established Bob -> accepted into main list + realtime push
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: bobId,
        type: 'comment',
        postId,
        contentPreview: '好友 Bob 的评论',
      });
      assert.equal(realtime.pushedEvents.length, 1);

      // 2. Unfollowed Carol -> filtered with reason 'not_following', NO realtime push
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: carolId,
        type: 'comment',
        postId,
        contentPreview: '陌生人 Carol 的评论',
      });
      assert.equal(realtime.pushedEvents.length, 1);

      // 3. New account -> filtered with reason 'new_account', NO realtime push
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: newAccountId,
        type: 'mention',
        postId,
        contentPreview: '新账号的提及',
      });
      assert.equal(realtime.pushedEvents.length, 1);

      // 4. No-avatar account hits both not_following(filter) and no_avatar(drop) -> drop wins
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: noAvatarId,
        type: 'comment',
        postId,
        contentPreview: '无头像账号的评论应被直接丢弃',
      });
      assert.equal(realtime.pushedEvents.length, 1);

      // 5. follow_request from no-avatar unfollowed account -> ALWAYS accepted (exempt)
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: noAvatarId,
        type: 'follow_request',
        contentPreview: '申请关注你',
      });
      assert.equal(realtime.pushedEvents.length, 2);

      // Verify main inbox: only Bob's comment + noAvatarId's follow_request (2 total, 2 unread, 2 filtered)
      const mainRes = await req('/api/notifications?type=all&grouped=false', {
        token: aliceToken,
      });
      assert.equal(mainRes.status, 200);
      const mainJson = (await mainRes.json()) as {
        notifications: Array<{
          id: string;
          actor: { id: string };
          type: string;
        }>;
        total: number;
        unreadCount: number;
        unreadByType: Record<string, number>;
        filteredCount: number;
      };
      assert.equal(mainJson.total, 2);
      assert.equal(mainJson.unreadCount, 2);
      assert.equal(mainJson.unreadByType.comment, 1);
      assert.equal(mainJson.unreadByType.follow_request, 1);
      assert.equal(mainJson.unreadByType.mention, 0);
      assert.equal(mainJson.filteredCount, 2);

      // Verify /unread-count isolates filtered items
      const ucRes = await req('/api/notifications/unread-count', {
        token: aliceToken,
      });
      assert.equal(ucRes.status, 200);
      const ucJson = (await ucRes.json()) as {
        notificationsUnread: number;
        filteredCount: number;
      };
      assert.equal(ucJson.notificationsUnread, 2);
      assert.equal(ucJson.filteredCount, 2);

      // Verify marking all main notifications read does NOT mark filtered items as read
      const readAllRes = await req('/api/notifications/read', {
        method: 'POST',
        token: aliceToken,
        body: { all: true },
      });
      assert.equal(readAllRes.status, 200);

      // Verify filtered box listing returns Carol (not_following) and newAccountId (new_account)
      const filteredRes = await req('/api/notifications?type=filtered', {
        token: aliceToken,
      });
      assert.equal(filteredRes.status, 200);
      const filteredJson = (await filteredRes.json()) as {
        notifications: Array<{
          id: string;
          actor: { id: string };
          filteredReason?: string;
          isRead: boolean;
        }>;
        total: number;
        unreadCount: number;
        filteredCount: number;
      };
      assert.equal(filteredJson.total, 2);
      assert.equal(filteredJson.filteredCount, 2);
      assert.equal(filteredJson.unreadCount, 0);
      const carolNotif = filteredJson.notifications.find(
        (n) => n.actor.id === carolId,
      );
      const newAcctNotif = filteredJson.notifications.find(
        (n) => n.actor.id === newAccountId,
      );
      assert.ok(carolNotif);
      assert.equal(carolNotif.filteredReason, 'not_following');
      assert.equal(carolNotif.isRead, false);
      assert.ok(newAcctNotif);
      assert.equal(newAcctNotif.filteredReason, 'new_account');
      assert.equal(newAcctNotif.isRead, false);

      // Approve Carol's filtered notification -> moves to main list and increments main unreadCount to 1
      const approveRes = await req(
        `/api/notifications/${carolNotif.id}/approve`,
        {
          method: 'POST',
          token: aliceToken,
        },
      );
      assert.equal(approveRes.status, 200);
      const approveJson = (await approveRes.json()) as {
        ok: true;
        unreadCount: number;
        unreadByType: Record<string, number>;
        filteredCount: number;
      };
      assert.equal(approveJson.ok, true);
      assert.equal(approveJson.unreadCount, 1);
      assert.equal(approveJson.unreadByType.comment, 1);
      assert.equal(approveJson.filteredCount, 1);

      // Dismiss newAccountId's filtered notification -> deleted, filteredCount drops to 0, main unread stays 1
      const dismissRes = await req(
        `/api/notifications/filtered/${newAcctNotif.id}`,
        {
          method: 'DELETE',
          token: aliceToken,
        },
      );
      assert.equal(dismissRes.status, 200);
      const dismissJson = (await dismissRes.json()) as {
        ok: true;
        filteredCount: number;
      };
      assert.equal(dismissJson.filteredCount, 0);

      // Dismissing again returns 404
      const dismissAgainRes = await req(
        `/api/notifications/filtered/${newAcctNotif.id}`,
        {
          method: 'DELETE',
          token: aliceToken,
        },
      );
      assert.equal(dismissAgainRes.status, 404);

      // Create two more filtered notifications and test clear-all endpoint
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: carolId,
        type: 'like',
        postId,
        contentPreview: '点赞1',
      });
      await createOrUpdateNotification(env, {
        recipientId: aliceId,
        actorId: newAccountId,
        type: 'comment',
        postId,
        contentPreview: '评论2',
      });

      const clearRes = await req('/api/notifications/filtered', {
        method: 'DELETE',
        token: aliceToken,
      });
      assert.equal(clearRes.status, 200);
      const clearJson = (await clearRes.json()) as {
        ok: true;
        deletedCount: number;
        filteredCount: number;
      };
      assert.equal(clearJson.deletedCount, 2);
      assert.equal(clearJson.filteredCount, 0);

      // Main notifications remain intact (Bob + follow_request + approved Carol = 3)
      const finalMainRes = await req(
        '/api/notifications?type=all&grouped=false',
        {
          token: aliceToken,
        },
      );
      const finalMainJson = (await finalMainRes.json()) as {
        total: number;
        unreadCount: number;
        filteredCount: number;
      };
      assert.equal(finalMainJson.total, 3);
      assert.equal(finalMainJson.unreadCount, 1);
      assert.equal(finalMainJson.filteredCount, 0);
    } finally {
      await db.batch([
        db
          .prepare(
            'DELETE FROM notifications WHERE actor_id IN (?, ?) OR recipient_id = ?',
          )
          .bind(newAccountId, noAvatarId, aliceId),
        db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id IN (?, ?) OR following_id IN (?, ?)',
          )
          .bind(newAccountId, noAvatarId, newAccountId, noAvatarId),
        db
          .prepare('DELETE FROM user_profiles WHERE user_id IN (?, ?, ?, ?)')
          .bind(bobId, carolId, newAccountId, noAvatarId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(newAccountId, noAvatarId),
      ]);
    }
  });
});
