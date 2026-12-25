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
  DEFAULT_NOTIFICATION_PREFERENCES,
  getNotificationsUnreadByType,
  type NotificationPreferences,
  sumUnreadByType,
  type UnreadByType,
} from '../src/lib/notifications';
import { dispatchPostPublishSideEffects } from '../src/lib/post-publish';
import {
  evaluatePostSubscriptionPermission,
  fanOutNewPostNotifications,
  type PostSubscriptionPolicy,
} from '../src/lib/post-subscriptions';
import {
  PRESENCE_REGISTRY_DO_NAME,
  UserRealtimeHubController,
} from '../src/realtime/presence';
import { authRoutes } from '../src/routes/auth';
import { notificationRoutes } from '../src/routes/notifications';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/notifications', notificationRoutes);

function createMockRealtimeTracker(
  defaultNowMs = Date.parse('2026-06-15T10:00:00.000Z'),
) {
  const pushedEvents: Array<{ userId: string; payload: unknown }> = [];
  const presenceHub = new UserRealtimeHubController(
    {
      getWebSockets: () => [],
      acceptWebSocket: () => {},
    },
    {},
    { nowFn: () => defaultNowMs },
  );

  const namespace = {
    idFromName(name: string) {
      return { name } as unknown as ReturnType<
        DurableObjectNamespace['idFromName']
      >;
    },
    get(id: ReturnType<DurableObjectNamespace['idFromName']>) {
      const targetId = (id as unknown as { name: string }).name;
      return {
        async fetch(input: RequestInfo | URL, init?: RequestInit) {
          const urlStr = typeof input === 'string' ? input : input.toString();
          if (targetId === PRESENCE_REGISTRY_DO_NAME) {
            return presenceHub.fetch(new Request(urlStr, init));
          }
          const bodyText =
            typeof init?.body === 'string' ? init.body : undefined;
          pushedEvents.push({
            userId: targetId,
            payload: bodyText ? JSON.parse(bodyText) : null,
          });
          return new Response(JSON.stringify({ ok: true, delivered: 1 }), {
            status: 200,
          });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return {
    namespace,
    pushedEvents,
    async setOnline(userId: string, nowMs = defaultNowMs) {
      await presenceHub.fetch(
        new Request('https://realtime.internal/presence/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, nowMs }),
        }),
      );
    },
    async setOffline(userId: string) {
      await presenceHub.fetch(
        new Request('https://realtime.internal/presence/offline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        }),
      );
    },
    clear() {
      pushedEvents.length = 0;
    },
  };
}

describe('Post subscriptions, privacy policy, and async new_post fan-out', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `postsub_${Date.now()}`;
  const authorId = `${prefix}_author`;
  const privateAuthorId = `${prefix}_priv_author`;
  const sub1Id = `${prefix}_sub1`;
  const sub2Id = `${prefix}_sub2`;
  const sub3Id = `${prefix}_sub3`;
  const sub4Id = `${prefix}_sub4`;
  const prefOffSubId = `${prefix}_pref_off`;
  const mutedSubId = `${prefix}_muted_sub`;
  const mutedWordSubId = `${prefix}_mword_sub`;
  const nonFollowerId = `${prefix}_nonfollower`;
  const blockedSubId = `${prefix}_blocked_sub`;

  const authorToken = `${prefix}_author_tok`;
  const sub1Token = `${prefix}_sub1_tok`;
  const nonFollowerToken = `${prefix}_nonfollower_tok`;

  const now = '2026-06-15T10:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    authorId,
    privateAuthorId,
    sub1Id,
    sub2Id,
    sub3Id,
    sub4Id,
    prefOffSubId,
    mutedSubId,
    mutedWordSubId,
    nonFollowerId,
    blockedSubId,
  ];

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

    const tokenMap = new Map<string, string>([
      [authorId, authorToken],
      [sub1Id, sub1Token],
      [nonFollowerId, nonFollowerToken],
    ]);

    for (const uid of allUserIds) {
      const nick = `U_${uid.slice(-10)}`;
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          uid,
          `${uid}@example.com`,
          nick,
          nick.toLowerCase(),
          'seed',
          uid === privateAuthorId ? 1 : 0,
          now,
          now,
        )
        .run();

      const tok = tokenMap.get(uid);
      if (tok) {
        const hash = await sha256Hex(tok);
        await db
          .prepare(
            `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(`sess_${uid}`, uid, hash, futureExp, now)
          .run();
      }
    }
  });

  after(async () => {
    const placeholders = allUserIds.map(() => '?').join(', ');
    await db
      .prepare(
        `DELETE FROM notifications WHERE recipient_id IN (${placeholders}) OR actor_id IN (${placeholders})`,
      )
      .bind(...allUserIds, ...allUserIds)
      .run();
    await db
      .prepare(
        `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
      )
      .bind(...allUserIds, ...allUserIds)
      .run();
    await db
      .prepare(
        `DELETE FROM follow_requests WHERE requester_id IN (${placeholders}) OR target_id IN (${placeholders})`,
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
      .prepare(
        `DELETE FROM user_mutes WHERE muter_id IN (${placeholders}) OR muted_id IN (${placeholders})`,
      )
      .bind(...allUserIds, ...allUserIds)
      .run();
    await db
      .prepare(
        `DELETE FROM user_muted_words WHERE user_id IN (${placeholders})`,
      )
      .bind(...allUserIds)
      .run();
    await db
      .prepare(
        `DELETE FROM user_notification_preferences WHERE user_id IN (${placeholders})`,
      )
      .bind(...allUserIds)
      .run();
    await db
      .prepare(`DELETE FROM posts WHERE author_id IN (${placeholders})`)
      .bind(...allUserIds)
      .run();
    await db
      .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
      .bind(...allUserIds)
      .run();
    await db
      .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
      .bind(...allUserIds)
      .run();

    await disposeProxy();
  });

  it('preserves notifications.filtered_reason column and all expected indexes after migration 0074', async () => {
    const colRes = await db
      .prepare('PRAGMA table_info(notifications)')
      .all<{ name: string }>();
    const colNames = new Set((colRes.results ?? []).map((r) => r.name));
    assert.ok(colNames.has('filtered_reason'));
    assert.ok(colNames.has('type'));

    const idxRes = await db
      .prepare("PRAGMA index_list('notifications')")
      .all<{ name: string }>();
    const idxNames = new Set((idxRes.results ?? []).map((r) => r.name));
    for (const expected of [
      'idx_notifications_recipient_created',
      'idx_notifications_recipient_type_created',
      'idx_notifications_recipient_unread',
      'idx_notifications_post_id',
      'idx_notifications_dedup',
      'idx_notifications_recipient_type_post_created',
      'idx_notifications_recipient_filtered_created',
      'idx_notifications_recipient_unread_type_actor',
    ]) {
      assert.ok(idxNames.has(expected), `Missing index ${expected}`);
    }
  });

  it('evaluates post subscription permissions accurately', () => {
    assert.deepEqual(
      evaluatePostSubscriptionPermission({
        policy: 'followers',
        isPrivate: false,
        isFollowing: true,
        isBlocked: false,
      }),
      { canSubscribe: true, reason: null },
    );
    assert.equal(
      evaluatePostSubscriptionPermission({
        policy: 'none',
        isPrivate: false,
        isFollowing: true,
        isBlocked: false,
      }).canSubscribe,
      false,
    );
    assert.equal(
      evaluatePostSubscriptionPermission({
        policy: 'everyone',
        isPrivate: true,
        isFollowing: false,
        isBlocked: false,
      }).canSubscribe,
      false,
    );
    assert.equal(
      evaluatePostSubscriptionPermission({
        policy: 'everyone',
        isPrivate: false,
        isFollowing: true,
        isBlocked: true,
      }).canSubscribe,
      false,
    );
  });

  it('supports reading/writing author postSubscriptionPolicy via PUT /api/users/me/privacy and auth session', async () => {
    const invalidRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'invalid_policy' },
    });
    assert.equal(invalidRes.status, 400);

    const setNoneRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'none' },
    });
    assert.equal(setNoneRes.status, 200);
    const setNoneJson = (await setNoneRes.json()) as {
      ok: true;
      isPrivate: boolean;
      postSubscriptionPolicy: PostSubscriptionPolicy;
    };
    assert.equal(setNoneJson.postSubscriptionPolicy, 'none');
    assert.equal(setNoneJson.isPrivate, false);

    const meRes = await req('/api/auth/me', { token: authorToken });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as {
      user: { postSubscriptionPolicy: PostSubscriptionPolicy };
    };
    assert.equal(meJson.user.postSubscriptionPolicy, 'none');

    // Switch back to followers
    const setFollowersRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'followers' },
    });
    assert.equal(setFollowersRes.status, 200);
  });

  it('enforces subscription permissions, toggles notify_on_post, lists subscriptions, and cleans up on unfollow/block', async () => {
    // Non-follower cannot subscribe
    const nonFollowRes = await req(`/api/users/${authorId}/post-subscription`, {
      method: 'PUT',
      token: sub1Token,
      body: { enabled: true },
    });
    assert.equal(nonFollowRes.status, 404);

    // Private account with pending follow request cannot subscribe
    const reqPrivFollow = await req(`/api/users/${privateAuthorId}/follow`, {
      method: 'POST',
      token: sub1Token,
    });
    assert.equal(reqPrivFollow.status, 200);
    const pendingSubRes = await req(
      `/api/users/${privateAuthorId}/post-subscription`,
      {
        method: 'PUT',
        token: sub1Token,
        body: { enabled: true },
      },
    );
    assert.equal(pendingSubRes.status, 404);

    // Follow public author
    const followRes = await req(`/api/users/${authorId}/follow`, {
      method: 'POST',
      token: sub1Token,
    });
    assert.equal(followRes.status, 200);

    // Author disables subscriptions -> 403 and profile exposes disabled reason
    await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'none' },
    });

    const profileDisabledRes = await req(`/api/users/${authorId}`, {
      token: sub1Token,
    });
    const profileDisabledJson = (await profileDisabledRes.json()) as {
      user: {
        isFollowing: boolean;
        notifyOnPost: boolean;
        canSubscribeToPosts: boolean;
        postSubscriptionDisabledReason: string | null;
      };
    };
    assert.equal(profileDisabledJson.user.isFollowing, true);
    assert.equal(profileDisabledJson.user.notifyOnPost, false);
    assert.equal(profileDisabledJson.user.canSubscribeToPosts, false);
    assert.ok(profileDisabledJson.user.postSubscriptionDisabledReason);

    const blockedByPolicyRes = await req(
      `/api/users/${authorId}/post-subscription`,
      {
        method: 'PUT',
        token: sub1Token,
        body: { enabled: true },
      },
    );
    assert.equal(blockedByPolicyRes.status, 403);

    // Author re-enables subscriptions
    await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'everyone' },
    });

    const enableRes = await req(`/api/users/${authorId}/post-subscription`, {
      method: 'PUT',
      token: sub1Token,
      body: { enabled: true },
    });
    assert.equal(enableRes.status, 200);
    const enableJson = (await enableRes.json()) as {
      ok: true;
      notifyOnPost: boolean;
    };
    assert.equal(enableJson.notifyOnPost, true);

    // Profile reflects notifyOnPost = true
    const profileEnabledRes = await req(`/api/users/${authorId}`, {
      token: sub1Token,
    });
    const profileEnabledJson = (await profileEnabledRes.json()) as {
      user: { notifyOnPost: boolean; canSubscribeToPosts: boolean };
    };
    assert.equal(profileEnabledJson.user.notifyOnPost, true);
    assert.equal(profileEnabledJson.user.canSubscribeToPosts, true);

    // Listed in GET /api/users/me/post-subscriptions
    const listRes = await req(
      '/api/users/me/post-subscriptions?limit=10&offset=0',
      {
        token: sub1Token,
      },
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      accounts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(listJson.total, 1);
    assert.equal(listJson.accounts[0]?.id, authorId);

    // Unfollow clears subscription automatically
    const unfollowRes = await req(`/api/users/${authorId}/follow`, {
      method: 'POST',
      token: sub1Token,
    });
    assert.equal(unfollowRes.status, 200);
    const listAfterUnfollow = (await (
      await req('/api/users/me/post-subscriptions', { token: sub1Token })
    ).json()) as { accounts: Array<{ id: string }>; total: number };
    assert.equal(listAfterUnfollow.total, 0);

    // Re-follow + subscribe, then block -> subscription is cleared
    await req(`/api/users/${authorId}/follow`, {
      method: 'POST',
      token: sub1Token,
    });
    await req(`/api/users/${authorId}/post-subscription`, {
      method: 'PUT',
      token: sub1Token,
      body: { enabled: true },
    });
    const blockRes = await req(`/api/users/${authorId}/block`, {
      method: 'POST',
      token: sub1Token,
    });
    assert.equal(blockRes.status, 200);

    const listAfterBlock = (await (
      await req('/api/users/me/post-subscriptions', { token: sub1Token })
    ).json()) as { accounts: Array<{ id: string }>; total: number };
    assert.equal(listAfterBlock.total, 0);

    // Clean up block for subsequent fan-out tests
    await db
      .prepare(
        'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
      )
      .bind(sub1Id, authorId)
      .run();
  });

  it('fans out new_post in batches, respects safety/policy/prefs/limits, deduplicates, and triggers only on thread lead post', async () => {
    // Ensure author allows followers
    await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'followers' },
    });

    // Seed follow + subscription rows
    const subscribedIds = [
      sub1Id,
      sub2Id,
      sub3Id,
      sub4Id,
      prefOffSubId,
      mutedSubId,
      mutedWordSubId,
      blockedSubId,
    ];
    for (const fid of subscribedIds) {
      await db
        .prepare(
          `INSERT OR REPLACE INTO user_follows (follower_id, following_id, created_at, notify_on_post)
           VALUES (?, ?, ?, 1)`,
        )
        .bind(fid, authorId, now)
        .run();
    }

    // prefOffSubId disables global newPost notifications
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_notification_preferences
         (user_id, allow_like, allow_comment, allow_mention, allow_repost, allow_quote, allow_follow, notify_new_post, only_from_following, updated_at)
         VALUES (?, 1, 1, 1, 1, 1, 1, 0, 0, ?)`,
      )
      .bind(prefOffSubId, now)
      .run();

    // mutedSubId mutes author notifications
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 1, NULL, ?)`,
      )
      .bind(mutedSubId, authorId, now)
      .run();

    // mutedWordSubId mutes keyword "spoiler" for all actors + notifications
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_muted_words
         (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
         VALUES (?, ?, 'spoiler', 'content', 'all', 1, NULL, ?)`,
      )
      .bind(`mw_${prefix}`, mutedWordSubId, now)
      .run();

    // blockedSubId has a block relationship with author
    await db
      .prepare(
        `INSERT OR REPLACE INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(authorId, blockedSubId, now)
      .run();

    // Insert a post containing "spoiler" and a content warning
    const post1Id = `${prefix}_post_1`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, content_warning, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, 'public', ?, ?)`,
      )
      .bind(
        post1Id,
        authorId,
        'Major spoiler alert about the finale!',
        '剧透警告',
        now,
        now,
      )
      .run();

    const realtime = createMockRealtimeTracker();
    for (const uid of [sub1Id, sub2Id, sub3Id, sub4Id]) {
      await realtime.setOnline(uid);
    }

    // Fan-out with batchSize=2 and maxRecipients=3 (4 eligible subs: sub1..sub4 -> truncated at 3)
    const fanOutRes = await fanOutNewPostNotifications(
      { DB: db, USER_REALTIME: realtime.namespace },
      {
        authorId,
        postId: post1Id,
        content: 'Major spoiler alert about the finale!',
        contentWarning: '剧透警告',
        nowIso: now,
        batchSize: 2,
        maxRecipients: 3,
      },
    );

    assert.equal(fanOutRes.notifiedCount, 3);
    assert.equal(fanOutRes.batchesProcessed, 2);
    assert.equal(fanOutRes.truncated, true);
    assert.equal(realtime.pushedEvents.length, 3);

    // Verify excluded users did NOT receive notifications
    const receivedRows = await db
      .prepare(
        "SELECT recipient_id, content_preview FROM notifications WHERE post_id = ? AND type = 'new_post'",
      )
      .bind(post1Id)
      .all<{ recipient_id: string; content_preview: string }>();
    const recipients = new Set(
      (receivedRows.results ?? []).map((r) => r.recipient_id),
    );
    assert.equal(recipients.size, 3);
    assert.ok(!recipients.has(prefOffSubId));
    assert.ok(!recipients.has(mutedSubId));
    assert.ok(!recipients.has(mutedWordSubId));
    assert.ok(!recipients.has(blockedSubId));
    assert.ok(!recipients.has(nonFollowerId));
    // Content warning is protected (not raw spoiler text)
    for (const row of receivedRows.results ?? []) {
      assert.ok(row.content_preview.includes('剧透警告'));
      assert.ok(!row.content_preview.includes('Major spoiler'));
    }

    // Running fan-out again for the same post deduplicates the 3 already-notified recipients and only notifies the 4th
    const secondRun = await fanOutNewPostNotifications(
      { DB: db },
      {
        authorId,
        postId: post1Id,
        content: 'Major spoiler alert about the finale!',
        contentWarning: '剧透警告',
        nowIso: now,
        batchSize: 2,
        maxRecipients: 10,
      },
    );
    assert.equal(secondRun.notifiedCount, 1);

    // Thread publish via dispatchPostPublishSideEffects: ONLY lead post triggers new_post
    const threadLeadId = `${prefix}_thread_1`;
    const threadReplyId = `${prefix}_thread_2`;
    for (const pid of [threadLeadId, threadReplyId]) {
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', 'public', ?, ?)`,
        )
        .bind(pid, authorId, `Thread content ${pid}`, now, now)
        .run();
    }

    await dispatchPostPublishSideEffects({
      env: { DB: db },
      authorId,
      notifications: [
        {
          postId: threadLeadId,
          content: 'Thread lead post',
          contentWarning: '',
          mentions: [],
        },
        {
          postId: threadReplyId,
          content: 'Thread second post',
          contentWarning: '',
          mentions: [],
        },
      ],
      awaitWithoutExecutionCtx: true,
    });

    const leadNotifs = await db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND type = 'new_post'",
      )
      .bind(threadLeadId)
      .first<{ cnt: number }>();
    const replyNotifs = await db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM notifications WHERE post_id = ? AND type = 'new_post'",
      )
      .bind(threadReplyId)
      .first<{ cnt: number }>();
    assert.ok(Number(leadNotifs?.cnt ?? 0) >= 4);
    assert.equal(Number(replyNotifs?.cnt ?? 0), 0);

    // Author sets policy to 'none' -> historical subscribers receive 0 new_post notifications
    await req('/api/users/me/privacy', {
      method: 'PUT',
      token: authorToken,
      body: { postSubscriptionPolicy: 'none' },
    });
    const postAfterNoneId = `${prefix}_post_none`;
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
         VALUES (?, ?, 'Should not notify', '', 'public', ?, ?)`,
      )
      .bind(postAfterNoneId, authorId, now, now)
      .run();

    const noneRes = await fanOutNewPostNotifications(
      { DB: db },
      {
        authorId,
        postId: postAfterNoneId,
        content: 'Should not notify',
        nowIso: now,
      },
    );
    assert.equal(noneRes.notifiedCount, 0);

    // Notification center API: GET /api/notifications?type=new_post, unread-count, and mark-read
    const notifListRes = await req('/api/notifications?type=new_post', {
      token: sub1Token,
    });
    assert.equal(notifListRes.status, 200);
    const notifListJson = (await notifListRes.json()) as {
      notifications: Array<{ type: string; post: { id: string } | null }>;
      unreadByType: UnreadByType;
      unreadCount: number;
    };
    assert.ok(notifListJson.notifications.length >= 2);
    assert.equal(notifListJson.notifications[0]?.type, 'new_post');
    assert.ok(notifListJson.unreadByType.new_post >= 2);

    const markReadRes = await req('/api/notifications/read', {
      method: 'POST',
      token: sub1Token,
      body: { type: 'new_post' },
    });
    assert.equal(markReadRes.status, 200);
    const markReadJson = (await markReadRes.json()) as {
      ok: true;
      unreadByType: UnreadByType;
    };
    assert.equal(markReadJson.unreadByType.new_post, 0);

    // Notification preferences API toggles newPost
    const prefUpdateRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: sub1Token,
      body: {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        newPost: false,
      },
    });
    assert.equal(prefUpdateRes.status, 200);
    const prefUpdateJson = (await prefUpdateRes.json()) as {
      ok: true;
      preferences: NotificationPreferences;
    };
    assert.equal(prefUpdateJson.preferences.newPost, false);
  });

  it('excludes moderation-list block/mute relationships in fanOutNewPostNotifications while exempting official accounts from block-mode lists', async () => {
    const mlPrefix = `${prefix}_ml`;
    const mlAuthorId = `${mlPrefix}_author`;
    const mlOfficialAuthorId = `${mlPrefix}_official`;
    const mlCuratorId = `${mlPrefix}_curator`;
    const mlBlockSubId = `${mlPrefix}_rec_block`;
    const mlMuteSubId = `${mlPrefix}_rec_mute`;
    const mlAuthorBlocksSubId = `${mlPrefix}_auth_blocks`;
    const mlCleanSubId = `${mlPrefix}_clean`;
    const extraUsers = [
      mlAuthorId,
      mlOfficialAuthorId,
      mlCuratorId,
      mlBlockSubId,
      mlMuteSubId,
      mlAuthorBlocksSubId,
      mlCleanSubId,
    ];
    const listAuthorId = `${mlPrefix}_list_author`;
    const listRecipId = `${mlPrefix}_list_recip`;
    const listOfficialId = `${mlPrefix}_list_official`;
    const postAuthorId = `${mlPrefix}_post_author`;
    const postOfficialId = `${mlPrefix}_post_official`;

    try {
      for (const uid of extraUsers) {
        const nick = `ML_${uid.slice(-10)}`;
        await db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, post_subscription_policy, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'active', 0, 'followers', ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            nick,
            nick.toLowerCase(),
            'seed',
            now,
            now,
          )
          .run();
      }

      // Register mlOfficialAuthorId in official_accounts
      await db
        .prepare(
          `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
           VALUES (?, ?, '官方', ?)`,
        )
        .bind(mlOfficialAuthorId, `handle_${mlOfficialAuthorId}`, now)
        .run();

      // All 4 subscribers follow and subscribe to mlAuthorId
      for (const sid of [
        mlBlockSubId,
        mlMuteSubId,
        mlAuthorBlocksSubId,
        mlCleanSubId,
      ]) {
        await db
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at, notify_on_post)
             VALUES (?, ?, ?, 1)`,
          )
          .bind(sid, mlAuthorId, now)
          .run();
      }
      // mlBlockSubId and mlMuteSubId also subscribe to mlOfficialAuthorId
      for (const sid of [mlBlockSubId, mlMuteSubId]) {
        await db
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at, notify_on_post)
             VALUES (?, ?, ?, 1)`,
          )
          .bind(sid, mlOfficialAuthorId, now)
          .run();
      }

      // Create moderation lists
      for (const lid of [listAuthorId, listRecipId, listOfficialId]) {
        await db
          .prepare(
            `INSERT INTO moderation_lists (id, owner_id, name, description, created_at, updated_at)
             VALUES (?, ?, ?, '', ?, ?)`,
          )
          .bind(lid, mlCuratorId, `List ${lid}`, now, now)
          .run();
      }
      await db
        .prepare(
          `INSERT INTO moderation_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
        )
        .bind(
          listAuthorId,
          mlAuthorId,
          now,
          listRecipId,
          mlAuthorBlocksSubId,
          now,
          listOfficialId,
          mlOfficialAuthorId,
          now,
        )
        .run();

      // Subscriptions:
      // 1) mlBlockSubId subscribes to listAuthorId (block) and listOfficialId (block)
      // 2) mlMuteSubId subscribes to listAuthorId (mute) and listOfficialId (mute)
      // 3) mlAuthorId subscribes to listRecipId (block) -> author blocks mlAuthorBlocksSubId
      await db
        .prepare(
          `INSERT INTO moderation_list_subscriptions (subscriber_id, list_id, action_mode, created_at, updated_at)
           VALUES (?, ?, 'block', ?, ?),
                  (?, ?, 'mute', ?, ?),
                  (?, ?, 'block', ?, ?),
                  (?, ?, 'block', ?, ?),
                  (?, ?, 'mute', ?, ?)`,
        )
        .bind(
          mlBlockSubId,
          listAuthorId,
          now,
          now,
          mlMuteSubId,
          listAuthorId,
          now,
          now,
          mlAuthorId,
          listRecipId,
          now,
          now,
          mlBlockSubId,
          listOfficialId,
          now,
          now,
          mlMuteSubId,
          listOfficialId,
          now,
          now,
        )
        .run();

      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'Hello from author', '', 'public', ?, ?),
                  (?, ?, 'Official announcement', '', 'public', ?, ?)`,
        )
        .bind(
          postAuthorId,
          mlAuthorId,
          now,
          now,
          postOfficialId,
          mlOfficialAuthorId,
          now,
          now,
        )
        .run();

      const realtime = createMockRealtimeTracker();
      await realtime.setOnline(mlCleanSubId);
      await realtime.setOnline(mlBlockSubId);
      await realtime.setOnline(mlMuteSubId);
      const authorFanOut = await fanOutNewPostNotifications(
        { DB: db, USER_REALTIME: realtime.namespace },
        {
          authorId: mlAuthorId,
          postId: postAuthorId,
          content: 'Hello from author',
          nowIso: now,
        },
      );

      // Only mlCleanSubId should receive the notification & realtime push
      assert.equal(authorFanOut.notifiedCount, 1);
      assert.equal(realtime.pushedEvents.length, 1);
      assert.equal(realtime.pushedEvents[0]?.userId, mlCleanSubId);

      // Official account post: mlBlockSubId IS notified (block-mode exempts official accounts),
      // while mlMuteSubId is still suppressed (mute-mode applies)
      realtime.clear();
      const officialFanOut = await fanOutNewPostNotifications(
        { DB: db, USER_REALTIME: realtime.namespace },
        {
          authorId: mlOfficialAuthorId,
          postId: postOfficialId,
          content: 'Official announcement',
          nowIso: now,
        },
      );
      assert.equal(officialFanOut.notifiedCount, 1);
      assert.equal(realtime.pushedEvents.length, 1);
      assert.equal(realtime.pushedEvents[0]?.userId, mlBlockSubId);

      // Verify when ONLY blocked/muted subscribers exist, notifiedCount = 0 and no realtime push
      await db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
        )
        .bind(mlCleanSubId, mlAuthorId)
        .run();
      const postAuthor2Id = `${mlPrefix}_post_author_2`;
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'No eligible subscribers', '', 'public', ?, ?)`,
        )
        .bind(postAuthor2Id, mlAuthorId, now, now)
        .run();
      realtime.clear();
      const zeroFanOut = await fanOutNewPostNotifications(
        { DB: db, USER_REALTIME: realtime.namespace },
        {
          authorId: mlAuthorId,
          postId: postAuthor2Id,
          content: 'No eligible subscribers',
          nowIso: now,
        },
      );
      assert.equal(zeroFanOut.notifiedCount, 0);
      assert.equal(realtime.pushedEvents.length, 0);
    } finally {
      const ph = extraUsers.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM notifications WHERE recipient_id IN (${ph}) OR actor_id IN (${ph})`,
        )
        .bind(...extraUsers, ...extraUsers)
        .run();
      await db
        .prepare(
          `DELETE FROM moderation_list_subscriptions WHERE subscriber_id IN (${ph})`,
        )
        .bind(...extraUsers)
        .run();
      await db
        .prepare(
          'DELETE FROM moderation_list_members WHERE list_id IN (?, ?, ?)',
        )
        .bind(listAuthorId, listRecipId, listOfficialId)
        .run();
      await db
        .prepare('DELETE FROM moderation_lists WHERE id IN (?, ?, ?)')
        .bind(listAuthorId, listRecipId, listOfficialId)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...extraUsers, ...extraUsers)
        .run();
      await db
        .prepare(`DELETE FROM posts WHERE author_id IN (${ph})`)
        .bind(...extraUsers)
        .run();
      await db
        .prepare('DELETE FROM official_accounts WHERE user_id = ?')
        .bind(mlOfficialAuthorId)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...extraUsers)
        .run();
    }
  });

  it('computes accurate realtime unreadCount and unreadByType when recipient has muted words or muted threads', async () => {
    const uPrefix = `${prefix}_unread`;
    const uAuthorId = `${uPrefix}_author`;
    const uOtherId = `${uPrefix}_other`;
    const uRecipientId = `${uPrefix}_recip`;
    const extraUsers = [uAuthorId, uOtherId, uRecipientId];

    const mutedWordPostId = `${uPrefix}_post_mw`;
    const mutedThreadPostId = `${uPrefix}_post_mt`;
    const visibleLikePostId = `${uPrefix}_post_vis`;
    const newPostId = `${uPrefix}_post_new`;

    try {
      for (const uid of extraUsers) {
        const nick = `UR_${uid.slice(-10)}`;
        await db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, post_subscription_policy, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'active', 0, 'followers', ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            nick,
            nick.toLowerCase(),
            'seed',
            now,
            now,
          )
          .run();
      }

      await db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at, notify_on_post)
           VALUES (?, ?, ?, 1)`,
        )
        .bind(uRecipientId, uAuthorId, now)
        .run();

      // Recipient mutes keyword "crypto" in notifications and mutes thread mutedThreadPostId
      await db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, 'crypto', 'content', 'all', 1, NULL, ?)`,
        )
        .bind(`mw_${uPrefix}`, uRecipientId, now)
        .run();

      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, visibility, created_at, updated_at)
           VALUES (?, ?, 'Hot crypto tips', '', 'public', ?, ?),
                  (?, ?, 'Noisy thread root', '', 'public', ?, ?),
                  (?, ?, 'Normal post', '', 'public', ?, ?),
                  (?, ?, 'Fresh update from author', '', 'public', ?, ?)`,
        )
        .bind(
          mutedWordPostId,
          uOtherId,
          now,
          now,
          mutedThreadPostId,
          uOtherId,
          now,
          now,
          visibleLikePostId,
          uRecipientId,
          now,
          now,
          newPostId,
          uAuthorId,
          now,
          now,
        )
        .run();

      await db
        .prepare(
          `INSERT INTO user_muted_threads (user_id, root_post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(uRecipientId, mutedThreadPostId, now)
        .run();

      // Pre-existing unread notifications for uRecipientId:
      // 1) comment on mutedWordPostId (contains 'crypto' -> must be excluded)
      // 2) comment on mutedThreadPostId (muted thread -> must be excluded)
      // 3) like on visibleLikePostId (visible -> must be counted)
      await db
        .prepare(
          `INSERT INTO notifications (id, recipient_id, actor_id, type, post_id, comment_id, content_preview, is_read, created_at, filtered_reason)
           VALUES (?, ?, ?, 'comment', ?, NULL, 'crypto spam', 0, ?, NULL),
                  (?, ?, ?, 'comment', ?, NULL, 'reply in muted thread', 0, ?, NULL),
                  (?, ?, ?, 'like', ?, NULL, 'Normal post', 0, ?, NULL)`,
        )
        .bind(
          `${uPrefix}_n_mw`,
          uRecipientId,
          uOtherId,
          mutedWordPostId,
          now,
          `${uPrefix}_n_mt`,
          uRecipientId,
          uOtherId,
          mutedThreadPostId,
          now,
          `${uPrefix}_n_vis`,
          uRecipientId,
          uOtherId,
          visibleLikePostId,
          now,
        )
        .run();

      const realtime = createMockRealtimeTracker();
      await realtime.setOnline(uRecipientId);
      const fanOutRes = await fanOutNewPostNotifications(
        { DB: db, USER_REALTIME: realtime.namespace },
        {
          authorId: uAuthorId,
          postId: newPostId,
          content: 'Fresh update from author',
          nowIso: now,
        },
      );
      assert.equal(fanOutRes.notifiedCount, 1);
      assert.equal(fanOutRes.realtimePushedCount, 1);
      assert.equal(realtime.pushedEvents.length, 1);

      const pushedPayload = realtime.pushedEvents[0]?.payload as {
        type: string;
        unreadCount?: number;
        unreadByType?: UnreadByType;
        unreadDelta?: number;
        syncUnread?: boolean;
      };
      // Fan-out pushes lightweight notification:new payload without per-recipient unread aggregation SQL
      assert.equal(pushedPayload.type, 'notification:new');
      assert.equal(pushedPayload.unreadCount, undefined);
      assert.equal(pushedPayload.unreadByType, undefined);
      assert.equal(pushedPayload.unreadDelta, 1);
      assert.equal(pushedPayload.syncUnread, true);

      // Server-side unread sync query still computes exact unread count excluding muted words/threads
      const expectedUnreadByType = await getNotificationsUnreadByType(
        db,
        uRecipientId,
        { nowIso: now },
      );
      const expectedUnreadCount = sumUnreadByType(expectedUnreadByType);

      // Should only count the 1 visible like + 1 new_post = 2 (NOT 4)
      assert.equal(expectedUnreadCount, 2);
      assert.equal(expectedUnreadByType.comment, 0);
      assert.equal(expectedUnreadByType.like, 1);
      assert.equal(expectedUnreadByType.new_post, 1);
    } finally {
      const ph = extraUsers.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM notifications WHERE recipient_id IN (${ph}) OR actor_id IN (${ph})`,
        )
        .bind(...extraUsers, ...extraUsers)
        .run();
      await db
        .prepare(`DELETE FROM user_muted_threads WHERE user_id IN (${ph})`)
        .bind(...extraUsers)
        .run();
      await db
        .prepare(`DELETE FROM user_muted_words WHERE user_id IN (${ph})`)
        .bind(...extraUsers)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...extraUsers, ...extraUsers)
        .run();
      await db
        .prepare(`DELETE FROM posts WHERE author_id IN (${ph})`)
        .bind(...extraUsers)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...extraUsers)
        .run();
    }
  });

  it('excludes bidirectional moderation-list block creators from GET /api/users/me/post-subscriptions while exempting official accounts', async () => {
    const lPrefix = `${prefix}_listapi`;
    const viewerId = `${lPrefix}_viewer`;
    const viewerToken = `${lPrefix}_viewer_tok`;
    const curatorId = `${lPrefix}_curator`;
    const blockedByViewerAuthor = `${lPrefix}_blk_by_v`;
    const blockedViewerAuthor = `${lPrefix}_blk_v`;
    const mutedByViewerAuthor = `${lPrefix}_mute_by_v`;
    const officialAuthor = `${lPrefix}_official`;
    const visibleAuthor = `${lPrefix}_visible`;
    const extraUsers = [
      viewerId,
      curatorId,
      blockedByViewerAuthor,
      blockedViewerAuthor,
      mutedByViewerAuthor,
      officialAuthor,
      visibleAuthor,
    ];
    const listBlkAuthors = `${lPrefix}_l_blk_a`;
    const listBlkViewer = `${lPrefix}_l_blk_v`;
    const listMuteAuthors = `${lPrefix}_l_mute_a`;

    try {
      for (const uid of extraUsers) {
        const nick = `LA_${uid.slice(-10)}`;
        await db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, post_subscription_policy, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'active', 0, 'followers', ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            nick,
            nick.toLowerCase(),
            'seed',
            now,
            now,
          )
          .run();
      }
      const tokenHash = await sha256Hex(viewerToken);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${viewerId}`, viewerId, tokenHash, futureExp, now)
        .run();

      await db
        .prepare(
          `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
           VALUES (?, ?, '官方', ?)`,
        )
        .bind(officialAuthor, `handle_${officialAuthor}`, now)
        .run();

      // Viewer subscribes to all 5 authors
      for (const aid of [
        blockedByViewerAuthor,
        blockedViewerAuthor,
        mutedByViewerAuthor,
        officialAuthor,
        visibleAuthor,
      ]) {
        await db
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at, notify_on_post)
             VALUES (?, ?, ?, 1)`,
          )
          .bind(viewerId, aid, now)
          .run();
      }

      for (const lid of [listBlkAuthors, listBlkViewer, listMuteAuthors]) {
        await db
          .prepare(
            `INSERT INTO moderation_lists (id, owner_id, name, description, created_at, updated_at)
             VALUES (?, ?, ?, '', ?, ?)`,
          )
          .bind(lid, curatorId, `List ${lid}`, now, now)
          .run();
      }

      await db
        .prepare(
          `INSERT INTO moderation_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
        )
        .bind(
          listBlkAuthors,
          blockedByViewerAuthor,
          now,
          listBlkAuthors,
          officialAuthor,
          now,
          listBlkViewer,
          viewerId,
          now,
          listMuteAuthors,
          mutedByViewerAuthor,
          now,
        )
        .run();

      await db
        .prepare(
          `INSERT INTO moderation_list_subscriptions (subscriber_id, list_id, action_mode, created_at, updated_at)
           VALUES (?, ?, 'block', ?, ?),
                  (?, ?, 'block', ?, ?),
                  (?, ?, 'mute', ?, ?)`,
        )
        .bind(
          viewerId,
          listBlkAuthors,
          now,
          now,
          blockedViewerAuthor,
          listBlkViewer,
          now,
          now,
          viewerId,
          listMuteAuthors,
          now,
          now,
        )
        .run();

      const res = await req(
        '/api/users/me/post-subscriptions?limit=50&offset=0',
        {
          token: viewerToken,
        },
      );
      assert.equal(res.status, 200);
      const json = (await res.json()) as {
        accounts: Array<{ id: string }>;
        total: number;
      };
      const returnedIds = new Set(json.accounts.map((a) => a.id));

      // blockedByViewerAuthor and blockedViewerAuthor must be excluded;
      // visibleAuthor, mutedByViewerAuthor, and officialAuthor remain visible
      assert.equal(json.total, 3);
      assert.equal(json.accounts.length, 3);
      assert.ok(!returnedIds.has(blockedByViewerAuthor));
      assert.ok(!returnedIds.has(blockedViewerAuthor));
      assert.ok(returnedIds.has(visibleAuthor));
      assert.ok(returnedIds.has(mutedByViewerAuthor));
      assert.ok(returnedIds.has(officialAuthor));
    } finally {
      const ph = extraUsers.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM moderation_list_subscriptions WHERE subscriber_id IN (${ph})`,
        )
        .bind(...extraUsers)
        .run();
      await db
        .prepare(
          'DELETE FROM moderation_list_members WHERE list_id IN (?, ?, ?)',
        )
        .bind(listBlkAuthors, listBlkViewer, listMuteAuthors)
        .run();
      await db
        .prepare('DELETE FROM moderation_lists WHERE id IN (?, ?, ?)')
        .bind(listBlkAuthors, listBlkViewer, listMuteAuthors)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
        )
        .bind(...extraUsers, ...extraUsers)
        .run();
      await db
        .prepare('DELETE FROM official_accounts WHERE user_id = ?')
        .bind(officialAuthor)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
        .bind(...extraUsers)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${ph})`)
        .bind(...extraUsers)
        .run();
    }
  });
});
