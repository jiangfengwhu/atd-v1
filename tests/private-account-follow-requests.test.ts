import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  isNotificationAllowedByPreferences,
  mapUnreadByTypeRows,
  sumUnreadByType,
} from '../src/lib/notifications';
import { checkPostViewAccess } from '../src/lib/post-visibility';
import { authRoutes } from '../src/routes/auth';
import { notificationRoutes } from '../src/routes/notifications';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);
app.route('/api/notifications', notificationRoutes);

describe('follow_request notification pure helpers', () => {
  it('always allows follow_request notifications regardless of preferences', () => {
    assert.equal(
      isNotificationAllowedByPreferences(
        {
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          follow: false,
          onlyFromFollowing: true,
        },
        'follow_request',
        false,
      ),
      true,
    );
  });

  it('maps and sums follow_request unread counts', () => {
    const unread = mapUnreadByTypeRows([
      { type: 'follow', cnt: 2 },
      { type: 'follow_request', cnt: 3 },
      { type: 'like', cnt: 1 },
    ]);
    assert.equal(unread.follow, 2);
    assert.equal(unread.follow_request, 3);
    assert.equal(unread.like, 1);
    assert.equal(sumUnreadByType(unread), 6);
  });
});

describe('Private account & follow requests end-to-end API integration', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<AppEnv['Bindings']>>>;
  let db: D1Database;
  let env: AppEnv['Bindings'];

  const runSuffix = crypto.randomUUID().slice(0, 8);
  const ownerId = `priv_owner_${runSuffix}`;
  const reqAId = `priv_reqA_${runSuffix}`;
  const reqBId = `priv_reqB_${runSuffix}`;
  const reqCId = `priv_reqC_${runSuffix}`;
  const pubUserId = `priv_pub_${runSuffix}`;
  const blockedUserId = `priv_blk_${runSuffix}`;

  const ownerCookie = `tok_owner_${runSuffix}`;
  const reqACookie = `tok_reqA_${runSuffix}`;
  const reqBCookie = `tok_reqB_${runSuffix}`;
  const reqCCookie = `tok_reqC_${runSuffix}`;
  const pubUserCookie = `tok_pub_${runSuffix}`;
  const blockedCookie = `tok_blk_${runSuffix}`;

  const allUserIds = [
    ownerId,
    reqAId,
    reqBId,
    reqCId,
    pubUserId,
    blockedUserId,
  ];
  const createdPostIds: string[] = [];

  async function seedUser(
    id: string,
    nickname: string,
    sessionToken: string,
    bio = '',
  ) {
    const nowIso = new Date().toISOString();
    const tokenHash = await sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nickname,
          nickname.toLowerCase(),
          id,
          nowIso,
          nowIso,
        ),
      db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', ?, ?)`,
        )
        .bind(id, bio, nowIso),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${id}`, id, tokenHash, expiresAt, nowIso),
    ]);
  }

  async function requestJson(
    reqPath: string,
    options?: {
      method?: string;
      cookie?: string;
      body?: Record<string, unknown>;
    },
  ) {
    const headers: Record<string, string> = {};
    if (options?.cookie) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.cookie}`;
    }
    if (options?.body) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await app.request(
      `http://localhost${reqPath}`,
      {
        method: options?.method ?? 'GET',
        headers,
        body: options?.body ? JSON.stringify(options.body) : undefined,
      },
      env,
    );
    const data = (await res.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    return { status: res.status, data };
  }

  before(async () => {
    proxy = await getPlatformProxy<AppEnv['Bindings']>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    db = proxy.env.DB;
    env = proxy.env;

    await seedUser(ownerId, `私密主_${runSuffix}`, ownerCookie, '私密账号主人');
    await seedUser(reqAId, `申请人A_${runSuffix}`, reqACookie, '设计师 A');
    await seedUser(reqBId, `申请人B_${runSuffix}`, reqBCookie, '工程师 B');
    await seedUser(reqCId, `申请人C_${runSuffix}`, reqCCookie, '摄影师 C');
    await seedUser(pubUserId, `公开主_${runSuffix}`, pubUserCookie, '公开用户');
    await seedUser(
      blockedUserId,
      `拉黑者_${runSuffix}`,
      blockedCookie,
      '被拉黑用户',
    );
  });

  after(async () => {
    if (db) {
      const ph = allUserIds.map(() => '?').join(', ');
      const stmts = [
        db
          .prepare(
            `DELETE FROM follow_requests WHERE requester_id IN (${ph}) OR target_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${ph}) OR following_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${ph}) OR blocked_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM notifications WHERE recipient_id IN (${ph}) OR actor_id IN (${ph})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${ph})`)
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM user_profiles WHERE user_id IN (${ph})`)
          .bind(...allUserIds),
        db.prepare(`DELETE FROM users WHERE id IN (${ph})`).bind(...allUserIds),
      ];
      if (createdPostIds.length > 0) {
        const pph = createdPostIds.map(() => '?').join(', ');
        stmts.unshift(
          db
            .prepare(`DELETE FROM post_metrics WHERE post_id IN (${pph})`)
            .bind(...createdPostIds),
          db
            .prepare(`DELETE FROM posts WHERE id IN (${pph})`)
            .bind(...createdPostIds),
        );
      }
      await db.batch(stmts);
    }
    if (proxy) {
      await proxy.dispose();
    }
  });

  it('intercepts single follow on private account, isolates follower-only posts, and supports withdrawal', async () => {
    // Enable private account for owner
    const privRes = await requestJson('/api/users/me/privacy', {
      method: 'PUT',
      cookie: ownerCookie,
      body: { isPrivate: true },
    });
    assert.equal(privRes.status, 200);
    assert.equal(privRes.data?.isPrivate, true);

    // Owner creates a followers-only post and pins it
    const postRes = await requestJson('/api/posts', {
      method: 'POST',
      cookie: ownerCookie,
      body: {
        content: `私密动态内容_${runSuffix}`,
        visibility: 'followers',
      },
    });
    assert.equal(postRes.status, 201);
    const createdPost = postRes.data?.post as { id: string } | undefined;
    assert.ok(createdPost?.id);
    const followersPostId = createdPost.id;
    createdPostIds.push(followersPostId);

    const pinRes = await requestJson('/api/users/me/pinned-post', {
      method: 'PUT',
      cookie: ownerCookie,
      body: { postId: followersPostId },
    });
    assert.equal(pinRes.status, 200);

    // reqA sends follow request to private owner
    const followRes = await requestJson(`/api/users/${ownerId}/follow`, {
      method: 'POST',
      cookie: reqACookie,
    });
    assert.equal(followRes.status, 200);
    assert.equal(followRes.data?.following, false);
    assert.equal(followRes.data?.requested, true);
    assert.equal(followRes.data?.followRequestStatus, 'pending');
    assert.equal(followRes.data?.followersCount, 0);

    // Profile view for reqA shows isPrivate=true, hasRequestedFollow=true, pinnedPostId=null
    const profileForReqA = await requestJson(`/api/users/${ownerId}`, {
      cookie: reqACookie,
    });
    assert.equal(profileForReqA.status, 200);
    const profileUser = profileForReqA.data?.user as Record<string, unknown>;
    assert.equal(profileUser.isPrivate, true);
    assert.equal(profileUser.isFollowing, false);
    assert.equal(profileUser.hasRequestedFollow, true);
    assert.equal(profileUser.followRequestStatus, 'pending');
    assert.equal(profileUser.pinnedPostId, null);

    // Pending follow request must NOT grant access to followers-only post
    const canView = await checkPostViewAccess(db, {
      postId: followersPostId,
      postAuthorId: ownerId,
      visibility: 'followers',
      viewerId: reqAId,
    });
    assert.equal(canView, false);

    const postDetailForReqA = await requestJson(
      `/api/posts/${followersPostId}`,
      { cookie: reqACookie },
    );
    assert.equal(postDetailForReqA.status, 404);

    // Owner sees pendingFollowRequestsCount = 1 and unread follow_request notification
    const selfProfile = await requestJson('/api/users/me', {
      cookie: ownerCookie,
    });
    const selfProfileUser = selfProfile.data?.user as
      | Record<string, unknown>
      | undefined;
    assert.equal(selfProfileUser?.pendingFollowRequestsCount, 1);

    const notifs = await requestJson('/api/notifications?type=follow_request', {
      cookie: ownerCookie,
    });
    assert.equal(notifs.status, 200);
    const unreadByType = notifs.data?.unreadByType as
      | Record<string, number>
      | undefined;
    assert.equal(unreadByType?.follow_request, 1);
    const notifList = notifs.data?.notifications as Array<
      Record<string, unknown>
    >;
    assert.equal(notifList.length, 1);
    assert.equal(notifList[0].type, 'follow_request');
    assert.equal(notifList[0].followRequestStatus, 'pending');

    // reqA withdraws follow request by toggling follow again
    const cancelRes = await requestJson(`/api/users/${ownerId}/follow`, {
      method: 'POST',
      cookie: reqACookie,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data?.following, false);
    assert.equal(cancelRes.data?.requested, false);
    assert.equal(cancelRes.data?.followRequestStatus, 'none');

    // Unread follow_request notification should be cleared
    const notifsAfterCancel = await requestJson(
      '/api/notifications?type=follow_request',
      { cookie: ownerCookie },
    );
    const unreadAfterCancel = notifsAfterCancel.data?.unreadByType as
      | Record<string, number>
      | undefined;
    assert.equal(unreadAfterCancel?.follow_request, 0);
  });

  it('supports idempotent approve and reject flows and grants followers visibility after approval', async () => {
    // reqA and reqB request to follow private owner
    await requestJson(`/api/users/${ownerId}/follow`, {
      method: 'POST',
      cookie: reqACookie,
    });
    await requestJson(`/api/users/${ownerId}/follow`, {
      method: 'POST',
      cookie: reqBCookie,
    });

    const listRes = await requestJson('/api/users/me/follow-requests', {
      cookie: ownerCookie,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data?.total, 2);

    // Approve reqA
    const approve1 = await requestJson(
      `/api/users/me/follow-requests/${reqAId}/approve`,
      { method: 'POST', cookie: ownerCookie },
    );
    assert.equal(approve1.status, 200);
    assert.equal(approve1.data?.approved, true);
    assert.equal(approve1.data?.alreadyHandled, false);
    assert.equal(approve1.data?.followersCount, 1);
    assert.equal(approve1.data?.pendingFollowRequestsCount, 1);

    // Repeat approve reqA -> idempotent, followersCount stays 1
    const approve2 = await requestJson(
      `/api/users/me/follow-requests/${reqAId}/approve`,
      { method: 'POST', cookie: ownerCookie },
    );
    assert.equal(approve2.status, 200);
    assert.equal(approve2.data?.approved, false);
    assert.equal(approve2.data?.alreadyHandled, true);
    assert.equal(approve2.data?.followersCount, 1);

    const ownerRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(ownerId)
      .first<{ followers_count: number }>();
    assert.equal(ownerRow?.followers_count, 1);

    // reqA can now view owner's followers-only post and pinnedPostId
    const followersPostId = createdPostIds[0];
    const postDetailAfterApprove = await requestJson(
      `/api/posts/${followersPostId}`,
      { cookie: reqACookie },
    );
    assert.equal(postDetailAfterApprove.status, 200);

    const profileAfterApprove = await requestJson(`/api/users/${ownerId}`, {
      cookie: reqACookie,
    });
    const approvedProfileUser = profileAfterApprove.data?.user as
      | Record<string, unknown>
      | undefined;
    assert.equal(approvedProfileUser?.isFollowing, true);
    assert.equal(approvedProfileUser?.pinnedPostId, followersPostId);

    // reqA received approval follow notification
    const reqANotifs = await requestJson('/api/notifications?type=follow', {
      cookie: reqACookie,
    });
    const reqANotifList = reqANotifs.data?.notifications as Array<
      Record<string, unknown>
    >;
    assert.equal(reqANotifList.length, 1);
    assert.equal(reqANotifList[0].contentPreview, '通过了你的关注申请');

    // Reject reqB
    const reject1 = await requestJson(
      `/api/users/me/follow-requests/${reqBId}/reject`,
      { method: 'POST', cookie: ownerCookie },
    );
    assert.equal(reject1.status, 200);
    assert.equal(reject1.data?.rejected, true);
    assert.equal(reject1.data?.alreadyHandled, false);
    assert.equal(reject1.data?.pendingFollowRequestsCount, 0);

    // Repeat reject reqB -> idempotent
    const reject2 = await requestJson(
      `/api/users/me/follow-requests/${reqBId}/reject`,
      { method: 'POST', cookie: ownerCookie },
    );
    assert.equal(reject2.status, 200);
    assert.equal(reject2.data?.rejected, false);
    assert.equal(reject2.data?.alreadyHandled, true);

    // reqB receives NO notification about rejection
    const reqBNotifs = await requestJson('/api/notifications', {
      cookie: reqBCookie,
    });
    const reqBNotifList = (reqBNotifs.data?.notifications ?? []) as unknown[];
    assert.equal(reqBNotifList.length, 0);
  });

  it('intercepts private accounts in batch follow while directly following public accounts and respecting blocks', async () => {
    // Owner blocks blockedUserId
    const blockRes = await requestJson(`/api/users/${blockedUserId}/block`, {
      method: 'POST',
      cookie: ownerCookie,
    });
    assert.equal(blockRes.status, 200);

    // blockedUserId tries to follow private owner -> 403 and no follow request created
    const blockedFollowRes = await requestJson(`/api/users/${ownerId}/follow`, {
      method: 'POST',
      cookie: blockedCookie,
    });
    assert.equal(blockedFollowRes.status, 403);

    // reqC batch follows: [pubUserId (public), ownerId (private), blockedUserId (public)]
    // First make reqA batch follow [ownerId (already following), pubUserId (public)]
    const batchForReqA = await requestJson('/api/users/follow-batch', {
      method: 'POST',
      cookie: reqACookie,
      body: { userIds: [ownerId, pubUserId, 'nonexistent_user_id'] },
    });
    assert.equal(batchForReqA.status, 200);
    assert.deepEqual(batchForReqA.data?.followedUserIds, [pubUserId]);
    assert.equal(batchForReqA.data?.followedCount, 1);
    assert.deepEqual(batchForReqA.data?.requestedUserIds, []);
    assert.equal(batchForReqA.data?.requestedCount, 0);
    assert.deepEqual(batchForReqA.data?.alreadyFollowingUserIds, [ownerId]);
    assert.deepEqual(batchForReqA.data?.skippedUserIds, [
      'nonexistent_user_id',
    ]);

    // reqC batch follows [pubUserId (public), ownerId (private)]
    const batchForReqC = await requestJson('/api/users/follow-batch', {
      method: 'POST',
      cookie: reqCCookie,
      body: { userIds: [pubUserId, ownerId] },
    });
    assert.equal(batchForReqC.status, 200);
    assert.deepEqual(batchForReqC.data?.followedUserIds, [pubUserId]);
    assert.equal(batchForReqC.data?.followedCount, 1);
    assert.deepEqual(batchForReqC.data?.requestedUserIds, [ownerId]);
    assert.equal(batchForReqC.data?.requestedCount, 1);

    // Verify reqC is NOT in user_follows for ownerId, only in follow_requests
    const followRow = await db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(reqCId, ownerId)
      .first();
    assert.equal(followRow, null);

    const reqRow = await db
      .prepare(
        'SELECT 1 AS ok FROM follow_requests WHERE requester_id = ? AND target_id = ?',
      )
      .bind(reqCId, ownerId)
      .first();
    assert.ok(reqRow);
  });

  it('cleans up pending follow requests on block and supports keep/approve_all when disabling private mode', async () => {
    // reqB sends a new request to private owner
    await requestJson(`/api/users/${ownerId}/follow`, {
      method: 'POST',
      cookie: reqBCookie,
    });

    // Owner blocks reqB -> reqB's pending follow request must be deleted
    const blockReqB = await requestJson(`/api/users/${reqBId}/block`, {
      method: 'POST',
      cookie: ownerCookie,
    });
    assert.equal(blockReqB.status, 200);

    const reqBRow = await db
      .prepare(
        'SELECT 1 AS ok FROM follow_requests WHERE requester_id = ? AND target_id = ?',
      )
      .bind(reqBId, ownerId)
      .first();
    assert.equal(reqBRow, null);

    // Currently reqC still has a pending request to owner.
    // Disable private mode with pendingAction: 'keep'
    const keepRes = await requestJson('/api/users/me/privacy', {
      method: 'PUT',
      cookie: ownerCookie,
      body: { isPrivate: false, pendingAction: 'keep' },
    });
    assert.equal(keepRes.status, 200);
    assert.equal(keepRes.data?.isPrivate, false);
    assert.equal(keepRes.data?.approvedCount, 0);
    assert.equal(keepRes.data?.pendingFollowRequestsCount, 1);

    // Re-enable private mode, then disable with pendingAction: 'approve_all'
    await requestJson('/api/users/me/privacy', {
      method: 'PUT',
      cookie: ownerCookie,
      body: { isPrivate: true },
    });

    const approveAllRes = await requestJson('/api/users/me/privacy', {
      method: 'PUT',
      cookie: ownerCookie,
      body: { isPrivate: false, pendingAction: 'approve_all' },
    });
    assert.equal(approveAllRes.status, 200);
    assert.equal(approveAllRes.data?.isPrivate, false);
    assert.equal(approveAllRes.data?.approvedCount, 1);
    assert.equal(approveAllRes.data?.pendingFollowRequestsCount, 0);
    assert.equal(approveAllRes.data?.followersCount, 2); // reqA + reqC

    // Verify reqC is now a formal follower
    const reqCFollow = await db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(reqCId, ownerId)
      .first();
    assert.ok(reqCFollow);
  });
});
