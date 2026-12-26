import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  DurableObjectNamespace,
  ExecutionContext,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  DEFAULT_PUSH_ALERTS,
  notificationTypeToPushAlertKey,
} from '../shared/web-push';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  createOrUpdateNotificationsMultiBatch,
  DEFAULT_NOTIFICATION_PREFERENCES,
  evaluateNotificationPolicy,
  type NotificationPreferences,
} from '../src/lib/notifications';
import {
  formatExpiredPollContentPreview,
  runExpiredPollNotificationsBatch,
} from '../src/lib/polls';
import {
  dispatchScheduledCron,
  SCHEDULED_POSTS_CRON,
} from '../src/lib/scheduled-cron';
import {
  base64UrlEncode,
  buildNotificationWebPushPayload,
  type VapidConfig,
  WebPushFanoutBudget,
} from '../src/lib/web-push';
import { notificationRoutes } from '../src/routes/notifications';
import type { AppEnv, Bindings } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/notifications', notificationRoutes);

async function generateVapidKeyPair(): Promise<VapidConfig> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const pubRaw = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer,
  );
  const jwk = (await crypto.subtle.exportKey(
    'jwk',
    keyPair.privateKey,
  )) as JsonWebKey;
  assert.ok(jwk.d, 'Expected EC private scalar d');
  return {
    publicKey: base64UrlEncode(pubRaw),
    privateKey: jwk.d,
    subject: 'mailto:poll-push-test@example.com',
  };
}

async function generateSubscriberKeys(): Promise<{
  p256dh: string;
  auth: string;
}> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair;
  const publicBytes = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keyPair.publicKey)) as ArrayBuffer,
  );
  const authBytes = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: base64UrlEncode(publicBytes),
    auth: base64UrlEncode(authBytes),
  };
}

function createOfflineRealtimeNamespace() {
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
          // Simulate offline user (delivered: 0) so offline Web Push triggers
          return new Response(JSON.stringify({ ok: true, delivered: 0 }), {
            status: 200,
          });
        },
      } as unknown as ReturnType<DurableObjectNamespace['get']>;
    },
  } as unknown as DurableObjectNamespace;

  return { namespace, pushedEvents };
}

describe('Poll expiration notification unit helpers', () => {
  it('bypasses stranger source filters for poll notifications while honoring prefs.poll', () => {
    const strictPrefs: NotificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      poll: true,
      onlyFromFollowing: true,
      forNotFollowing: 'drop',
      forNotFollowers: 'drop',
      forNewAccounts: 'drop',
      forNoAvatar: 'drop',
    };
    const strangerActor = {
      recipientFollowsActor: false,
      actorFollowsRecipient: false,
      actorCreatedAt: new Date().toISOString(),
      actorAvatarUrl: '',
    };

    assert.deepEqual(
      evaluateNotificationPolicy(strictPrefs, 'poll', strangerActor),
      { action: 'accept', reason: null },
    );

    assert.deepEqual(
      evaluateNotificationPolicy(
        { ...strictPrefs, poll: false },
        'poll',
        strangerActor,
      ),
      { action: 'drop', reason: null },
    );
  });

  it('formats expired poll summaries for zero votes, single winner, and tie', () => {
    assert.equal(
      formatExpiredPollContentPreview({
        votersCount: 0,
        votesCount: 0,
        options: [
          { label: 'A', votes_count: 0 },
          { label: 'B', votes_count: 0 },
        ],
      }),
      '投票已结束 · 暂无投票',
    );

    assert.equal(
      formatExpiredPollContentPreview({
        votersCount: 4,
        votesCount: 4,
        options: [
          { label: 'TypeScript', votes_count: 3 },
          { label: 'Rust', votes_count: 1 },
        ],
      }),
      '共 4 人投票 · 最高票：「TypeScript」（75%）',
    );

    assert.equal(
      formatExpiredPollContentPreview({
        votersCount: 2,
        votesCount: 2,
        options: [
          { label: '早茶', votes_count: 1 },
          { label: '咖啡', votes_count: 1 },
        ],
      }),
      '共 2 人投票 · 并列最高：「早茶 / 咖啡」（50%）',
    );
  });

  it('maps poll type to poll push alert key and builds Web Push payload', () => {
    assert.equal(DEFAULT_PUSH_ALERTS.poll, true);
    assert.equal(notificationTypeToPushAlertKey('poll'), 'poll');

    const payload = buildNotificationWebPushPayload({
      id: 'notif-poll-1',
      type: 'poll',
      postId: 'post-poll-1',
      contentPreview: '共 10 人投票 · 最高票：「方案 A」（70%）',
      actor: { id: 'author-1', nickname: '发起人' },
    });
    assert.equal(payload.title, '投票已结束');
    assert.equal(payload.body, '共 10 人投票 · 最高票：「方案 A」（70%）');
    assert.equal(payload.url, '/posts/post-poll-1');
    assert.equal(payload.type, 'poll');
  });
});

describe('Poll expiration notifications D1 integration & 5-minute Cron', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `pollexp_${Date.now()}`;
  const creatorId = `${prefix}_creator`;
  const voter1Id = `${prefix}_voter1`;
  const voter2Id = `${prefix}_voter2`;
  const voterStrangerId = `${prefix}_stranger`;
  const voterOptOutId = `${prefix}_optout`;
  const voterMutedThreadId = `${prefix}_mutedthread`;
  const voterBlockedId = `${prefix}_blocked`;
  const allUserIds = [
    creatorId,
    voter1Id,
    voter2Id,
    voterStrangerId,
    voterOptOutId,
    voterMutedThreadId,
    voterBlockedId,
  ];

  const creatorToken = `${prefix}_creator_tok`;
  const voter1Token = `${prefix}_voter1_tok`;

  const expiredPostId = `${prefix}_post_expired`;
  const activePostId = `${prefix}_post_active`;
  const historicalPostId = `${prefix}_post_historical`;
  const deletedPostId = `${prefix}_post_deleted`;

  const expiredPollId = `${prefix}_poll_expired`;
  const activePollId = `${prefix}_poll_active`;
  const historicalPollId = `${prefix}_poll_historical`;
  const deletedPollId = `${prefix}_poll_deleted`;

  const createdAt = '2026-06-01T00:00:00.000Z';
  const expiredAt = '2026-06-01T01:00:00.000Z';
  const cronRunAt = '2026-06-01T01:05:00.000Z';
  const futureExpiresAt = '2099-06-01T01:00:00.000Z';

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
      { DB: db } as unknown as Bindings,
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    for (const uid of allUserIds) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          uid,
          `${uid}@example.com`,
          uid,
          uid.toLowerCase(),
          'seed',
          createdAt,
          createdAt,
        )
        .run();
    }

    const creatorHash = await sha256Hex(creatorToken);
    const voter1Hash = await sha256Hex(voter1Token);
    await db.batch([
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          creatorHash,
          creatorId,
          createdAt,
          '2099-01-01T00:00:00.000Z',
          createdAt,
        ),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          voter1Hash,
          voter1Id,
          createdAt,
          '2099-01-01T00:00:00.000Z',
          createdAt,
        ),
    ]);

    // Preferences & safety boundaries
    await db.batch([
      // voterOptOut disables poll notifications
      db
        .prepare(
          `INSERT INTO user_notification_preferences (user_id, notify_poll, updated_at)
           VALUES (?, 0, ?)`,
        )
        .bind(voterOptOutId, createdAt),
      // voterStranger enables strictest stranger filters (must NOT block poll notifications)
      db
        .prepare(
          `INSERT INTO user_notification_preferences (
             user_id, notify_poll, only_from_following,
             for_not_following, for_not_followers, for_new_accounts, for_no_avatar, updated_at
           ) VALUES (?, 1, 1, 'drop', 'drop', 'drop', 'drop', ?)`,
        )
        .bind(voterStrangerId, createdAt),
      // voterBlocked blocks creator
      db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(voterBlockedId, creatorId, createdAt),
      // voterMutedThread mutes the expired poll's post thread
      db
        .prepare(
          `INSERT INTO user_muted_threads (user_id, root_post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(voterMutedThreadId, expiredPostId, createdAt),
    ]);

    // Posts (deletedPostId intentionally not inserted to simulate deleted post)
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          expiredPostId,
          creatorId,
          '周末去哪儿团建？',
          createdAt,
          createdAt,
        ),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(activePostId, creatorId, '进行中的投票', createdAt, createdAt),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          historicalPostId,
          creatorId,
          '历史已回填的旧投票',
          createdAt,
          createdAt,
        ),
    ]);

    // Polls
    await db.batch([
      db
        .prepare(
          `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at, expired_notified_at)
           VALUES (?, ?, 0, ?, 6, 6, ?, NULL)`,
        )
        .bind(expiredPollId, expiredPostId, expiredAt, createdAt),
      db
        .prepare(
          `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at, expired_notified_at)
           VALUES (?, ?, 0, ?, 0, 0, ?, NULL)`,
        )
        .bind(activePollId, activePostId, futureExpiresAt, createdAt),
      db
        .prepare(
          `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at, expired_notified_at)
           VALUES (?, ?, 0, ?, 1, 1, ?, ?)`,
        )
        .bind(
          historicalPollId,
          historicalPostId,
          expiredAt,
          createdAt,
          expiredAt,
        ),
      db
        .prepare(
          `INSERT INTO post_polls (id, post_id, multiple, expires_at, voters_count, votes_count, created_at, expired_notified_at)
           VALUES (?, ?, 0, ?, 1, 1, ?, NULL)`,
        )
        .bind(deletedPollId, deletedPostId, expiredAt, createdAt),
    ]);

    const opt1Id = `${prefix}_opt_1`;
    const opt2Id = `${prefix}_opt_2`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO post_poll_options (id, poll_id, position, label, votes_count)
           VALUES (?, ?, 0, '露营', 4)`,
        )
        .bind(opt1Id, expiredPollId),
      db
        .prepare(
          `INSERT INTO post_poll_options (id, poll_id, position, label, votes_count)
           VALUES (?, ?, 1, '爬山', 2)`,
        )
        .bind(opt2Id, expiredPollId),
    ]);

    // Note: creator did NOT vote, yet must still receive the poll expiration notification
    const voters = [
      { uid: voter1Id, opt: opt1Id },
      { uid: voter2Id, opt: opt1Id },
      { uid: voterStrangerId, opt: opt1Id },
      { uid: voterOptOutId, opt: opt1Id },
      { uid: voterMutedThreadId, opt: opt2Id },
      { uid: voterBlockedId, opt: opt2Id },
    ];
    await db.batch(
      voters.map((v) =>
        db
          .prepare(
            `INSERT INTO post_poll_votes (poll_id, option_id, user_id, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(expiredPollId, v.opt, v.uid, createdAt),
      ),
    );
  });

  after(async () => {
    try {
      const userPlaceholders = allUserIds.map(() => '?').join(', ');
      const pollIds = [
        expiredPollId,
        activePollId,
        historicalPollId,
        deletedPollId,
      ];
      const pollPlaceholders = pollIds.map(() => '?').join(', ');
      const postIds = [expiredPostId, activePostId, historicalPostId];
      const postPlaceholders = postIds.map(() => '?').join(', ');

      await db.batch([
        db
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM push_subscriptions WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM post_poll_votes WHERE poll_id IN (${pollPlaceholders})`,
          )
          .bind(...pollIds),
        db
          .prepare(
            `DELETE FROM post_poll_options WHERE poll_id IN (${pollPlaceholders})`,
          )
          .bind(...pollIds),
        db
          .prepare(`DELETE FROM post_polls WHERE id IN (${pollPlaceholders})`)
          .bind(...pollIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${postPlaceholders})`)
          .bind(...postIds),
        db
          .prepare(
            `DELETE FROM user_muted_threads WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${userPlaceholders}) OR blocked_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_notification_preferences WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM sessions WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${userPlaceholders})`)
          .bind(...allUserIds),
      ]);
    } finally {
      await disposeProxy();
    }
  });

  it('verifies migration 0088 columns, partial index, and preserved notifications indexes', async () => {
    const [pollCols, prefCols, pollIndexes, notifIndexes] = await db.batch([
      db.prepare('PRAGMA table_info(post_polls)'),
      db.prepare('PRAGMA table_info(user_notification_preferences)'),
      db.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'post_polls'",
      ),
      db.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'notifications'",
      ),
    ]);

    const pollColNames = (pollCols.results as Array<{ name: string }>).map(
      (c) => c.name,
    );
    assert.ok(pollColNames.includes('expired_notified_at'));

    const prefColNames = (prefCols.results as Array<{ name: string }>).map(
      (c) => c.name,
    );
    assert.ok(prefColNames.includes('notify_poll'));

    const pollIdxNames = (pollIndexes.results as Array<{ name: string }>).map(
      (i) => i.name,
    );
    assert.ok(
      pollIdxNames.includes('idx_post_polls_pending_expiration_notify'),
    );

    const notifIdxNames = (notifIndexes.results as Array<{ name: string }>).map(
      (i) => i.name,
    );
    for (const expectedIdx of [
      'idx_notifications_recipient_created',
      'idx_notifications_recipient_type_created',
      'idx_notifications_recipient_unread',
      'idx_notifications_post_id',
      'idx_notifications_dedup',
      'idx_notifications_recipient_type_post_created',
      'idx_notifications_recipient_filtered_created',
      'idx_notifications_recipient_unread_type_actor',
      'idx_notifications_recipient_filtered_covering',
    ]) {
      assert.ok(
        notifIdxNames.includes(expectedIdx),
        `Missing expected notifications index: ${expectedIdx}`,
      );
    }
  });

  it('dispatches expired poll notifications once via 5-minute Cron, honors safety/preferences, and delivers offline Web Push', async () => {
    const vapid = await generateVapidKeyPair();
    const subKeys1 = await generateSubscriberKeys();
    const subKeys2 = await generateSubscriberKeys();

    // voter1 has poll Web Push enabled; voter2 has poll Web Push disabled
    await db.batch([
      db
        .prepare(
          `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, alerts_json, user_agent, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'test', ?, ?)`,
        )
        .bind(
          `${prefix}_sub_1`,
          voter1Id,
          'https://push.example.com/sub/voter1',
          subKeys1.p256dh,
          subKeys1.auth,
          JSON.stringify({ ...DEFAULT_PUSH_ALERTS, poll: true }),
          createdAt,
          createdAt,
        ),
      db
        .prepare(
          `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, alerts_json, user_agent, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'test', ?, ?)`,
        )
        .bind(
          `${prefix}_sub_2`,
          voter2Id,
          'https://push.example.com/sub/voter2',
          subKeys2.p256dh,
          subKeys2.auth,
          JSON.stringify({ ...DEFAULT_PUSH_ALERTS, poll: false }),
          createdAt,
          createdAt,
        ),
    ]);

    const pushRequests: Array<{ url: string; method: string }> = [];
    const mockWebPushFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      pushRequests.push({ url, method: init?.method ?? 'GET' });
      return new Response(null, { status: 201 });
    };

    const { namespace: realtimeNs } = createOfflineRealtimeNamespace();
    const sharedPushBudget = new WebPushFanoutBudget(10);

    const env = {
      DB: db,
      USER_REALTIME: realtimeNs,
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: vapid.subject,
    } as unknown as Bindings;

    const waitUntilPromises: Promise<unknown>[] = [];
    const ctx: Pick<ExecutionContext, 'waitUntil'> = {
      waitUntil(promise) {
        waitUntilPromises.push(Promise.resolve(promise));
      },
    };

    let scheduledPostsCalled = 0;
    let firstPollBatchResult: Awaited<
      ReturnType<typeof runExpiredPollNotificationsBatch>
    > | null = null;

    dispatchScheduledCron(
      { cron: SCHEDULED_POSTS_CRON, scheduledTime: Date.parse(cronRunAt) },
      env,
      ctx,
      {
        runScheduledPosts: async () => {
          scheduledPostsCalled += 1;
          return {
            recoveredToPending: 0,
            recoveredToFailed: 0,
            scanned: 0,
            published: 0,
            failed: 0,
            skipped: 0,
            publishedPostIds: [],
          };
        },
        runExpiredPollNotifications: async (batchEnv, batchOpts) => {
          firstPollBatchResult = await runExpiredPollNotificationsBatch(
            batchEnv,
            {
              ...batchOpts,
              webPushBudget: sharedPushBudget,
              webPushFetchImpl: mockWebPushFetch,
            },
          );
          return firstPollBatchResult;
        },
      },
    );

    await Promise.all(waitUntilPromises);

    assert.equal(scheduledPostsCalled, 1);
    assert.ok(firstPollBatchResult);
    const res1 = firstPollBatchResult as Awaited<
      ReturnType<typeof runExpiredPollNotificationsBatch>
    >;
    assert.equal(res1.notifiedPolls, 1);
    assert.equal(res1.skippedDeletedPosts, 1);
    assert.equal(res1.notificationsInserted, 4);

    // Check who received notifications
    const notifRows = await db
      .prepare(
        `SELECT recipient_id, actor_id, type, post_id, content_preview, filtered_reason
         FROM notifications
         WHERE post_id IN (?, ?, ?)`,
      )
      .bind(expiredPostId, activePostId, historicalPostId)
      .all<{
        recipient_id: string;
        actor_id: string;
        type: string;
        post_id: string;
        content_preview: string;
        filtered_reason: string | null;
      }>();

    const rows = notifRows.results ?? [];
    assert.equal(rows.length, 4);
    const recipients = new Set(rows.map((r) => r.recipient_id));
    assert.ok(
      recipients.has(creatorId),
      'creator must receive poll notification',
    );
    assert.ok(
      recipients.has(voter1Id),
      'voter1 must receive poll notification',
    );
    assert.ok(
      recipients.has(voter2Id),
      'voter2 must receive poll notification',
    );
    assert.ok(
      recipients.has(voterStrangerId),
      'stranger-filter voter must not be blocked',
    );
    assert.ok(!recipients.has(voterOptOutId), 'notify_poll=0 must suppress');
    assert.ok(
      !recipients.has(voterMutedThreadId),
      'muted thread must suppress',
    );
    assert.ok(!recipients.has(voterBlockedId), 'blocked user must suppress');

    for (const row of rows) {
      assert.equal(row.type, 'poll');
      assert.equal(row.actor_id, creatorId);
      assert.equal(row.post_id, expiredPostId);
      assert.equal(row.filtered_reason, null);
      assert.match(row.content_preview, /共 6 人投票/);
      assert.match(row.content_preview, /露营/);
    }

    // Verify offline Web Push was sent ONLY to voter1 (poll: true), NOT voter2 (poll: false)
    assert.equal(pushRequests.length, 1);
    assert.equal(pushRequests[0].url, 'https://push.example.com/sub/voter1');

    // Verify active poll is still unnotified and deleted poll was marked claimed
    const [activeRow, deletedRow] = await db.batch([
      db
        .prepare('SELECT expired_notified_at FROM post_polls WHERE id = ?')
        .bind(activePollId),
      db
        .prepare('SELECT expired_notified_at FROM post_polls WHERE id = ?')
        .bind(deletedPollId),
    ]);
    assert.equal(
      (activeRow.results?.[0] as { expired_notified_at: string | null })
        ?.expired_notified_at,
      null,
    );
    assert.equal(
      (deletedRow.results?.[0] as { expired_notified_at: string | null })
        ?.expired_notified_at,
      cronRunAt,
    );

    // Repeat Cron run: must be completely idempotent (0 scanned / 0 inserted)
    const secondRun = await runExpiredPollNotificationsBatch(env, {
      now: new Date(cronRunAt),
      webPushFetchImpl: mockWebPushFetch,
    });
    assert.equal(secondRun.notifiedPolls, 0);
    assert.equal(secondRun.notificationsInserted, 0);
  });

  it('supports GET /api/notifications?type=poll and PUT /api/notifications/preferences poll toggle', async () => {
    const listRes = await req('/api/notifications?type=poll', {
      token: voter1Token,
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      notifications: Array<{ type: string; post: { id: string } | null }>;
      unreadByType: { poll: number };
      unreadCount: number;
    };
    assert.equal(listJson.notifications.length, 1);
    assert.equal(listJson.notifications[0].type, 'poll');
    assert.equal(listJson.notifications[0].post?.id, expiredPostId);
    assert.equal(listJson.unreadByType.poll, 1);
    assert.equal(listJson.unreadCount, 1);

    const prefGetRes = await req('/api/notifications/preferences', {
      token: creatorToken,
    });
    assert.equal(prefGetRes.status, 200);
    const prefGetJson = (await prefGetRes.json()) as {
      preferences: NotificationPreferences;
    };
    assert.equal(prefGetJson.preferences.poll, true);

    const prefPutRes = await req('/api/notifications/preferences', {
      method: 'PUT',
      token: creatorToken,
      body: {
        ...prefGetJson.preferences,
        poll: false,
      },
    });
    assert.equal(prefPutRes.status, 200);
    const prefPutJson = (await prefPutRes.json()) as {
      ok: boolean;
      preferences: NotificationPreferences;
    };
    assert.equal(prefPutJson.ok, true);
    assert.equal(prefPutJson.preferences.poll, false);
  });

  it('preserves distinct offline Web Push payloads when multiple items in one multi-batch chunk hit the same recipient and records skippedBudget when exhausted', async () => {
    const vapid = await generateVapidKeyPair();
    const { namespace: realtimeNs, pushedEvents } =
      createOfflineRealtimeNamespace();
    const pushRequests: Array<{ url: string; bodyByteLength: number }> = [];
    const mockWebPushFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const bodyBytes =
        init?.body instanceof Uint8Array
          ? init.body.byteLength
          : init?.body instanceof ArrayBuffer
            ? init.body.byteLength
            : 0;
      pushRequests.push({ url, bodyByteLength: bodyBytes });
      return new Response(null, { status: 201 });
    };

    const env = {
      DB: db,
      USER_REALTIME: realtimeNs,
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: vapid.subject,
    } as unknown as Bindings;

    // Two distinct poll items in the same chunk targeting the same offline voter1Id
    const sharedBudget = new WebPushFanoutBudget(10);
    const outcomes = await createOrUpdateNotificationsMultiBatch(
      env,
      [
        {
          actorId: creatorId,
          recipientIds: [voter1Id],
          type: 'poll',
          postId: expiredPostId,
          contentPreview: '第一场投票已结束 · 最高票：「露营」',
        },
        {
          actorId: creatorId,
          recipientIds: [voter1Id],
          type: 'poll',
          postId: activePostId,
          contentPreview: '第二场投票已结束 · 最高票：「方案 B」',
        },
      ],
      {
        itemChunkSize: 10,
        webPushBudget: sharedBudget,
        webPushFetchImpl: mockWebPushFetch,
      },
    );

    assert.equal(outcomes.length, 2);
    assert.equal(outcomes[0].ok, true);
    assert.equal(outcomes[1].ok, true);
    if (outcomes[0].ok && outcomes[1].ok) {
      assert.equal(outcomes[0].result.insertedCount, 1);
      assert.equal(outcomes[0].result.pushedCount, 1);
      assert.equal(outcomes[1].result.insertedCount, 1);
      assert.equal(outcomes[1].result.pushedCount, 1);
    }

    // Both notifications must be delivered via separate duplicate-free waves (no payload overwrite)
    assert.equal(pushedEvents.length, 2);
    assert.equal(pushRequests.length, 2);
    assert.equal(pushRequests[0].url, 'https://push.example.com/sub/voter1');
    assert.equal(pushRequests[1].url, 'https://push.example.com/sub/voter1');
    assert.equal(sharedBudget.getStats().consumed, 2);
    assert.equal(sharedBudget.getStats().skippedBudget, 0);

    // Budget exhaustion across waves: budget=1 allows wave 1 and records wave 2 as skippedBudget
    pushRequests.length = 0;
    const tightBudget = new WebPushFanoutBudget(1);
    await createOrUpdateNotificationsMultiBatch(
      env,
      [
        {
          actorId: creatorId,
          recipientIds: [voter1Id],
          type: 'poll',
          postId: expiredPostId,
          contentPreview: '限额测试 A',
        },
        {
          actorId: creatorId,
          recipientIds: [voter1Id],
          type: 'poll',
          postId: activePostId,
          contentPreview: '限额测试 B',
        },
      ],
      {
        itemChunkSize: 10,
        webPushBudget: tightBudget,
        webPushFetchImpl: mockWebPushFetch,
      },
    );
    assert.equal(pushRequests.length, 1);
    assert.equal(tightBudget.getStats().consumed, 1);
    assert.equal(tightBudget.getStats().skippedBudget, 1);

    // Pre-exhausted budget=0 records both targets as skippedBudget without sending HTTP requests
    pushRequests.length = 0;
    const zeroBudget = new WebPushFanoutBudget(0);
    await createOrUpdateNotificationsMultiBatch(
      env,
      [
        {
          actorId: creatorId,
          recipientIds: [voter1Id],
          type: 'poll',
          postId: expiredPostId,
          contentPreview: '零预算测试 A',
        },
        {
          actorId: creatorId,
          recipientIds: [voter1Id],
          type: 'poll',
          postId: activePostId,
          contentPreview: '零预算测试 B',
        },
      ],
      {
        itemChunkSize: 10,
        webPushBudget: zeroBudget,
        webPushFetchImpl: mockWebPushFetch,
      },
    );
    assert.equal(pushRequests.length, 0);
    assert.equal(zeroBudget.getStats().consumed, 0);
    assert.equal(zeroBudget.getStats().skippedBudget, 2);
  });
});
