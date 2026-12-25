import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  evaluateNotificationPolicy,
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

interface CapturedStatement {
  sql: string;
  params: unknown[];
}

interface TraceCall {
  kind: 'single' | 'batch';
  statements: CapturedStatement[];
}

interface QueryTrace {
  roundTrips: number;
  statements: CapturedStatement[];
  calls: TraceCall[];
}

function createTrace(): QueryTrace {
  return { roundTrips: 0, statements: [], calls: [] };
}

function createTracingD1(rawDb: D1Database, trace: QueryTrace): D1Database {
  function wrapStmt(
    stmt: D1PreparedStatement,
    sql: string,
    params: unknown[] = [],
  ): D1PreparedStatement {
    return new Proxy(stmt, {
      get(target, prop, receiver) {
        if (prop === 'bind') {
          return (...values: unknown[]) =>
            wrapStmt(target.bind(...values), sql, values);
        }
        if (
          prop === 'first' ||
          prop === 'all' ||
          prop === 'run' ||
          prop === 'raw'
        ) {
          return (...args: unknown[]) => {
            trace.roundTrips += 1;
            const captured = { sql, params };
            trace.statements.push(captured);
            trace.calls.push({ kind: 'single', statements: [captured] });
            return (target[prop] as (...a: unknown[]) => unknown)(...args);
          };
        }
        if (prop === '__rawStmt') return target;
        if (prop === '__sql') return sql;
        if (prop === '__params') return params;
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  return new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'prepare') {
        return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
      }
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          trace.roundTrips += 1;
          const batchStatements: CapturedStatement[] = [];
          const rawStatements = statements.map((s) => {
            const wrapped = s as unknown as {
              __rawStmt?: D1PreparedStatement;
              __sql?: string;
              __params?: unknown[];
            };
            const captured = {
              sql: wrapped.__sql ?? '',
              params: wrapped.__params ?? [],
            };
            trace.statements.push(captured);
            batchStatements.push(captured);
            return wrapped.__rawStmt ?? s;
          });
          trace.calls.push({ kind: 'batch', statements: batchStatements });
          return target.batch<T>(rawStatements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}

async function explainPlanDetails(
  db: D1Database,
  sql: string,
  params: unknown[],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<{ detail: string }>();
  return (res.results ?? []).map((row) => row.detail);
}

describe('follow_request notification pure helpers', () => {
  it('always allows follow_request notifications regardless of preferences', () => {
    assert.deepEqual(
      evaluateNotificationPolicy(
        {
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          follow: false,
          onlyFromFollowing: true,
        },
        'follow_request',
        {
          recipientFollowsActor: false,
          actorFollowsRecipient: false,
          actorCreatedAt: null,
          actorAvatarUrl: null,
        },
      ),
      { action: 'accept', reason: null },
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
  const deactivatedUserId = `priv_deact_${runSuffix}`;
  const reverseBlockedUserId = `priv_rblk_${runSuffix}`;

  const ownerCookie = `tok_owner_${runSuffix}`;
  const reqACookie = `tok_reqA_${runSuffix}`;
  const reqBCookie = `tok_reqB_${runSuffix}`;
  const reqCCookie = `tok_reqC_${runSuffix}`;
  const pubUserCookie = `tok_pub_${runSuffix}`;
  const blockedCookie = `tok_blk_${runSuffix}`;
  const deactivatedCookie = `tok_deact_${runSuffix}`;
  const reverseBlockedCookie = `tok_rblk_${runSuffix}`;

  const allUserIds = [
    ownerId,
    reqAId,
    reqBId,
    reqCId,
    pubUserId,
    blockedUserId,
    deactivatedUserId,
    reverseBlockedUserId,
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
      envOverride?: AppEnv['Bindings'];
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
      options?.envOverride ?? env,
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
    await seedUser(
      deactivatedUserId,
      `停用者_${runSuffix}`,
      deactivatedCookie,
      '已停用用户',
    );
    await seedUser(
      reverseBlockedUserId,
      `反向拉黑者_${runSuffix}`,
      reverseBlockedCookie,
      '拉黑主人的用户',
    );
    await db
      .prepare("UPDATE users SET status = 'deactivated' WHERE id = ?")
      .bind(deactivatedUserId)
      .run();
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

  it('drives follow_requests queries from idx_follow_requests_target_created without idx_users_status or MULTI-INDEX OR, and bounds approve/reject D1 round-trips', async () => {
    const nowIso = new Date().toISOString();
    // Put owner back in private mode and clean up prior follow/block state for pubUserId, deactivatedUserId, reverseBlockedUserId
    await db.batch([
      db.prepare('UPDATE users SET is_private = 1 WHERE id = ?').bind(ownerId),
      db
        .prepare('DELETE FROM follow_requests WHERE target_id = ?')
        .bind(ownerId),
      db
        .prepare(
          'DELETE FROM user_follows WHERE follower_id IN (?, ?, ?) AND following_id = ?',
        )
        .bind(pubUserId, deactivatedUserId, reverseBlockedUserId, ownerId),
      db
        .prepare(
          'INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(reverseBlockedUserId, ownerId, nowIso),
      db
        .prepare(
          'INSERT OR IGNORE INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(pubUserId, ownerId, nowIso),
      db
        .prepare(
          'INSERT OR IGNORE INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(deactivatedUserId, ownerId, nowIso),
      db
        .prepare(
          'INSERT OR IGNORE INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockedUserId, ownerId, nowIso),
      db
        .prepare(
          'INSERT OR IGNORE INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(reverseBlockedUserId, ownerId, nowIso),
    ]);

    const assertDrivenByFollowRequestsIndex = async (
      label: string,
      stmt: CapturedStatement,
    ) => {
      const details = await explainPlanDetails(db, stmt.sql, stmt.params);
      const planText = details.join('\n');
      assert.ok(
        details[0]?.includes('idx_follow_requests_target_created'),
        `${label}: expected first plan step to use idx_follow_requests_target_created, got:\n${planText}`,
      );
      assert.ok(
        !planText.includes('idx_users_status'),
        `${label}: must not scan idx_users_status, got:\n${planText}`,
      );
      assert.ok(
        !planText.includes('MULTI-INDEX OR'),
        `${label}: must not trigger MULTI-INDEX OR on user_blocks, got:\n${planText}`,
      );
    };

    // 1. GET /api/users/me: pending count excludes deactivated + both block directions, uses idx_follow_requests_target_created
    const meTrace = createTrace();
    const meRes = await requestJson('/api/users/me', {
      cookie: ownerCookie,
      envOverride: { ...env, DB: createTracingD1(db, meTrace) },
    });
    assert.equal(meRes.status, 200);
    const meUser = meRes.data?.user as Record<string, unknown>;
    assert.equal(meUser.pendingFollowRequestsCount, 1);

    const meFollowReqQuery = meTrace.statements.find((s) =>
      /\bFROM\s+follow_requests\s+fr\b/i.test(s.sql),
    );
    assert.ok(
      meFollowReqQuery,
      'GET /api/users/me should query follow_requests',
    );
    await assertDrivenByFollowRequestsIndex(
      'GET /api/users/me count',
      meFollowReqQuery,
    );

    // 2. GET /api/users/me/follow-requests: both total count and list queries driven by idx_follow_requests_target_created
    const listTrace = createTrace();
    const listRes = await requestJson('/api/users/me/follow-requests', {
      cookie: ownerCookie,
      envOverride: { ...env, DB: createTracingD1(db, listTrace) },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data?.total, 1);
    const listedRequests = listRes.data?.requests as Array<{
      requesterId: string;
    }>;
    assert.deepEqual(
      listedRequests.map((r) => r.requesterId),
      [pubUserId],
    );

    const listFollowReqQueries = listTrace.statements.filter((s) =>
      /\bFROM\s+follow_requests\s+fr\b/i.test(s.sql),
    );
    assert.equal(listFollowReqQueries.length, 2);
    for (const q of listFollowReqQueries) {
      await assertDrivenByFollowRequestsIndex(
        'GET /api/users/me/follow-requests',
        q,
      );
    }

    // 3. Direct approve on a blocked requester (both directions) deletes pending request and returns 403
    const approveBlockedTrace = createTrace();
    const approveBlockedRes = await requestJson(
      `/api/users/me/follow-requests/${reverseBlockedUserId}/approve`,
      {
        method: 'POST',
        cookie: ownerCookie,
        envOverride: { ...env, DB: createTracingD1(db, approveBlockedTrace) },
      },
    );
    assert.equal(approveBlockedRes.status, 403);
    assert.ok(
      approveBlockedTrace.roundTrips <= 2,
      `Blocked approve should take <= 2 D1 round-trips, got ${approveBlockedTrace.roundTrips}`,
    );
    const remainingReverseBlocked = await db
      .prepare(
        'SELECT 1 AS ok FROM follow_requests WHERE requester_id = ? AND target_id = ?',
      )
      .bind(reverseBlockedUserId, ownerId)
      .first();
    assert.equal(remainingReverseBlocked, null);

    // 4. Fresh approve takes <= 4 foreground D1 round-trips; repeat approve takes <= 3 and stays idempotent
    const beforeFollowersRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(ownerId)
      .first<{ followers_count: number }>();
    const followersBefore = Number(beforeFollowersRow?.followers_count ?? 0);

    const approveTrace = createTrace();
    const approveRes = await requestJson(
      `/api/users/me/follow-requests/${pubUserId}/approve`,
      {
        method: 'POST',
        cookie: ownerCookie,
        envOverride: { ...env, DB: createTracingD1(db, approveTrace) },
      },
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data?.approved, true);
    assert.equal(approveRes.data?.alreadyHandled, false);
    assert.equal(approveRes.data?.pendingFollowRequestsCount, 0);

    const approveFinalBatchIdx = approveTrace.calls.findIndex(
      (call) =>
        call.kind === 'batch' &&
        call.statements.some((s) =>
          /\bFROM\s+follow_requests\s+fr\b/i.test(s.sql),
        ),
    );
    assert.ok(
      approveFinalBatchIdx >= 0,
      'Fresh approve should finalize counts in a D1 batch',
    );
    const approveForegroundRoundTrips = approveFinalBatchIdx + 1;
    assert.ok(
      approveForegroundRoundTrips <= 4,
      `Fresh approve should take <= 4 foreground D1 round-trips, got ${approveForegroundRoundTrips}`,
    );

    const approveFollowReqQuery = approveTrace.statements.find((s) =>
      /\bFROM\s+follow_requests\s+fr\b/i.test(s.sql),
    );
    assert.ok(approveFollowReqQuery);
    await assertDrivenByFollowRequestsIndex(
      'POST approve count',
      approveFollowReqQuery,
    );

    const repeatApproveTrace = createTrace();
    const repeatApproveRes = await requestJson(
      `/api/users/me/follow-requests/${pubUserId}/approve`,
      {
        method: 'POST',
        cookie: ownerCookie,
        envOverride: { ...env, DB: createTracingD1(db, repeatApproveTrace) },
      },
    );
    assert.equal(repeatApproveRes.status, 200);
    assert.equal(repeatApproveRes.data?.approved, false);
    assert.equal(repeatApproveRes.data?.alreadyHandled, true);
    assert.ok(
      repeatApproveTrace.roundTrips <= 3,
      `Idempotent repeat approve should take <= 3 D1 round-trips, got ${repeatApproveTrace.roundTrips}`,
    );

    const afterFollowersRow = await db
      .prepare('SELECT followers_count FROM users WHERE id = ?')
      .bind(ownerId)
      .first<{ followers_count: number }>();
    assert.equal(
      Number(afterFollowersRow?.followers_count ?? 0),
      followersBefore + 1,
    );

    // 5. Reject takes <= 2 D1 round-trips and uses idx_follow_requests_target_created
    const rejectTrace = createTrace();
    const rejectRes = await requestJson(
      `/api/users/me/follow-requests/${pubUserId}/reject`,
      {
        method: 'POST',
        cookie: ownerCookie,
        envOverride: { ...env, DB: createTracingD1(db, rejectTrace) },
      },
    );
    assert.equal(rejectRes.status, 200);
    assert.ok(
      rejectTrace.roundTrips <= 2,
      `Reject should take <= 2 D1 round-trips, got ${rejectTrace.roundTrips}`,
    );
    const rejectFollowReqQuery = rejectTrace.statements.find((s) =>
      /\bFROM\s+follow_requests\s+fr\b/i.test(s.sql),
    );
    assert.ok(rejectFollowReqQuery);
    await assertDrivenByFollowRequestsIndex(
      'POST reject count',
      rejectFollowReqQuery,
    );

    // 6. PUT /api/users/me/privacy with approve_all excludes deactivated + blocked users and uses idx_follow_requests_target_created
    const approveAllTrace = createTrace();
    const approveAllRes = await requestJson('/api/users/me/privacy', {
      method: 'PUT',
      cookie: ownerCookie,
      body: { isPrivate: false, pendingAction: 'approve_all' },
      envOverride: { ...env, DB: createTracingD1(db, approveAllTrace) },
    });
    assert.equal(approveAllRes.status, 200);
    assert.equal(approveAllRes.data?.approvedCount, 0);
    assert.equal(approveAllRes.data?.pendingFollowRequestsCount, 0);

    const approveAllQueries = approveAllTrace.statements.filter((s) =>
      /\bFROM\s+follow_requests\s+fr\b/i.test(s.sql),
    );
    assert.equal(approveAllQueries.length, 2);
    for (const q of approveAllQueries) {
      await assertDrivenByFollowRequestsIndex(
        'PUT /api/users/me/privacy approve_all',
        q,
      );
    }

    const deactivatedFollow = await db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(deactivatedUserId, ownerId)
      .first();
    assert.equal(deactivatedFollow, null);

    const blockedFollow = await db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ?',
      )
      .bind(blockedUserId, ownerId)
      .first();
    assert.equal(blockedFollow, null);
  });
});
