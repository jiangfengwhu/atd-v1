import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { MAX_ENDORSED_ACCOUNTS } from '../shared/endorsed-accounts';
import { buildDeleteUserAccountStatements } from '../src/lib/account-security';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/users', userRoutes);

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface EndorsedAccountResponseItem {
  id: string;
  nickname: string;
  bio: string;
  position: number;
  isFollowing?: boolean;
}

interface EndorsementsListResponse {
  endorsedAccounts: EndorsedAccountResponseItem[];
  endorsedAccountsCount: number;
  maxLimit: number;
}

interface ProfileResponse {
  user: {
    id: string;
    endorsedAccounts: EndorsedAccountResponseItem[];
    endorsedAccountsCount: number;
    isEndorsedByMe: boolean;
    isFollowing: boolean;
  };
}

describe('User endorsed accounts CRUD, quota, ordering, safety filtering, privacy, and cascade cleanup', () => {
  let disposeProxy: (() => Promise<void>) | null = null;
  let db: D1Database;

  const prefix = `uea_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ownerId = `${prefix}_owner`;
  const followerId = `${prefix}_follower`;
  const strangerId = `${prefix}_stranger`;
  const unfollowedId = `${prefix}_unfollowed`;
  const blockedId = `${prefix}_blocked`;
  const inactiveId = `${prefix}_inactive`;
  const deleteMeId = `${prefix}_deleteme`;
  const modListId = `${prefix}_modlist`;

  // 11 active target accounts to test the 10-account quota limit
  const targetIds = Array.from({ length: 11 }, (_, i) => `${prefix}_t${i + 1}`);
  const allUsers = [
    ownerId,
    followerId,
    strangerId,
    unfollowedId,
    blockedId,
    inactiveId,
    deleteMeId,
    ...targetIds,
  ];

  const tokOwner = `${prefix}_tok_owner_1234567890`;
  const tokFollower = `${prefix}_tok_follower_1234567890`;
  const tokStranger = `${prefix}_tok_stranger_1234567890`;
  const tokTarget1 = `${prefix}_tok_t1_1234567890`;

  const cookieOwner = `session_token=${tokOwner}`;
  const cookieFollower = `session_token=${tokFollower}`;
  const cookieStranger = `session_token=${tokStranger}`;
  const cookieTarget1 = `session_token=${tokTarget1}`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const nowIso = new Date().toISOString();
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    const userSpecs: Array<[string, string, string, number]> = [
      [ownerId, '主页创作者', 'active', 0],
      [followerId, '已关注粉丝', 'active', 0],
      [strangerId, '未关注访客', 'active', 0],
      [unfollowedId, '未关注目标', 'active', 0],
      [blockedId, '已拉黑目标', 'active', 0],
      [inactiveId, '已停用目标', 'suspended', 0],
      [deleteMeId, '待注销账号', 'active', 0],
      ...targetIds.map((id, idx): [string, string, string, number] => [
        id,
        `推荐创作者${idx + 1}`,
        'active',
        0,
      ]),
    ];

    for (const [id, nick, status, isPrivate] of userSpecs) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          `${id}@example.com`,
          nick,
          id,
          status,
          isPrivate,
          nowIso,
          nowIso,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', ?, ?)`,
        )
        .bind(id, `${nick}的简介`, nowIso)
        .run();
    }

    // Sessions
    for (const [uid, tok] of [
      [ownerId, tokOwner],
      [followerId, tokFollower],
      [strangerId, tokStranger],
      [targetIds[0], tokTarget1],
    ] as const) {
      await db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(await sha256Hex(tok), uid, futureIso, nowIso)
        .run();
    }

    // owner follows all 11 targets + deleteMeId
    for (const tid of [...targetIds, deleteMeId]) {
      await db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(ownerId, tid, nowIso)
        .run();
    }

    // follower follows owner; target1 follows owner (for mutual block test)
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(followerId, ownerId, nowIso)
      .run();
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(targetIds[0], ownerId, nowIso)
      .run();

    // owner blocks blockedId
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(ownerId, blockedId, nowIso)
      .run();

    // Moderation list owned by stranger that blocks targetIds[2]
    await db
      .prepare(
        `INSERT INTO moderation_lists (id, owner_id, name, description, recommended_mode, created_at, updated_at)
         VALUES (?, ?, '测试治理名单', '', 'block', ?, ?)`,
      )
      .bind(modListId, strangerId, nowIso, nowIso)
      .run();
    await db
      .prepare(
        `INSERT INTO moderation_list_members (list_id, member_user_id, added_at)
         VALUES (?, ?, ?)`,
      )
      .bind(modListId, targetIds[2], nowIso)
      .run();
    await db
      .prepare(
        `INSERT INTO moderation_list_subscriptions (subscriber_id, list_id, action_mode, created_at, updated_at)
         VALUES (?, ?, 'block', ?, ?)`,
      )
      .bind(strangerId, modListId, nowIso, nowIso)
      .run();
  });

  after(async () => {
    try {
      const placeholders = allUsers.map(() => '?').join(', ');
      await db
        .prepare(
          `DELETE FROM user_endorsed_accounts WHERE user_id IN (${placeholders}) OR target_user_id IN (${placeholders})`,
        )
        .bind(...allUsers, ...allUsers)
        .run();
      await db
        .prepare('DELETE FROM moderation_list_subscriptions WHERE list_id = ?')
        .bind(modListId)
        .run();
      await db
        .prepare('DELETE FROM moderation_list_members WHERE list_id = ?')
        .bind(modListId)
        .run();
      await db
        .prepare('DELETE FROM moderation_lists WHERE id = ?')
        .bind(modListId)
        .run();
      await db
        .prepare(
          `DELETE FROM user_blocks WHERE blocker_id IN (${placeholders}) OR blocked_id IN (${placeholders})`,
        )
        .bind(...allUsers, ...allUsers)
        .run();
      await db
        .prepare(
          `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
        )
        .bind(...allUsers, ...allUsers)
        .run();
      await db
        .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
        .bind(...allUsers)
        .run();
      await db
        .prepare(`DELETE FROM user_profiles WHERE user_id IN (${placeholders})`)
        .bind(...allUsers)
        .run();
      await db
        .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
        .bind(...allUsers)
        .run();
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('enforces auth, self-endorse, follow requirement, inactive user, block check, duplicate check, and 10-account quota', async () => {
    // 1. Unauthenticated
    const unauthRes = await app.request(
      `/api/users/${targetIds[0]}/endorse`,
      {
        method: 'POST',
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(unauthRes.status, 401);

    // 2. Self-endorse rejected
    const selfRes = await app.request(
      `/api/users/${ownerId}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(selfRes.status, 400);

    // 3. Inactive user rejected
    const inactiveRes = await app.request(
      `/api/users/${inactiveId}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(inactiveRes.status, 404);

    // 4. Blocked user rejected
    const blockedRes = await app.request(
      `/api/users/${blockedId}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(blockedRes.status, 403);

    // 5. Unfollowed user rejected
    const unfollowedRes = await app.request(
      `/api/users/${unfollowedId}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(unfollowedRes.status, 400);

    // 6. Endorse 10 followed active accounts
    for (let i = 0; i < MAX_ENDORSED_ACCOUNTS; i++) {
      const res = await app.request(
        `/api/users/${targetIds[i]}/endorse`,
        { method: 'POST', headers: { Cookie: cookieOwner } },
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(res.status, 201, `expected 201 for target ${i + 1}`);
    }

    // 7. Duplicate endorse rejected (409)
    const dupRes = await app.request(
      `/api/users/${targetIds[0]}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(dupRes.status, 409);

    // 8. 11th account rejected by quota limit (400)
    const overQuotaRes = await app.request(
      `/api/users/${targetIds[10]}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(overQuotaRes.status, 400);
    const overQuotaJson = (await overQuotaRes.json()) as { error: string };
    assert.match(overQuotaJson.error, /10/);

    // 9. Remove targets 4..10 so we have 3 endorsed targets for subsequent tests
    for (let i = 3; i < MAX_ENDORSED_ACCOUNTS; i++) {
      const delRes = await app.request(
        `/api/users/${targetIds[i]}/endorse`,
        { method: 'DELETE', headers: { Cookie: cookieOwner } },
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(delRes.status, 200);
    }

    // Deleting an account not in endorsement list returns 404
    const delMissing = await app.request(
      `/api/users/${targetIds[9]}/endorse`,
      { method: 'DELETE', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(delMissing.status, 404);
  });

  it('persists custom ordering and exposes endorsedAccounts, endorsedAccountsCount, and isEndorsedByMe in GET /:id', async () => {
    const newOrder = [targetIds[2], targetIds[0], targetIds[1]];
    const orderRes = await app.request(
      '/api/users/me/endorsements/order',
      {
        method: 'PUT',
        headers: {
          Cookie: cookieOwner,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetUserIds: newOrder }),
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(orderRes.status, 200);
    const orderData = (await orderRes.json()) as EndorsementsListResponse;
    assert.deepEqual(
      orderData.endorsedAccounts.map((a) => a.id),
      newOrder,
    );

    // GET /me/endorsements matches order
    const meRes = await app.request(
      '/api/users/me/endorsements',
      { headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(meRes.status, 200);
    const meData = (await meRes.json()) as EndorsementsListResponse;
    assert.equal(meData.maxLimit, MAX_ENDORSED_ACCOUNTS);
    assert.deepEqual(
      meData.endorsedAccounts.map((a) => a.id),
      newOrder,
    );

    // GET /:id for owner returns ordered endorsedAccounts
    const ownerProfileRes = await app.request(
      `/api/users/${ownerId}`,
      { headers: { Cookie: cookieFollower } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(ownerProfileRes.status, 200);
    const ownerProfile = (await ownerProfileRes.json()) as ProfileResponse;
    assert.deepEqual(
      ownerProfile.user.endorsedAccounts.map((a) => a.id),
      newOrder,
    );
    assert.equal(ownerProfile.user.endorsedAccountsCount, 3);

    // GET /:id for targetIds[0] as owner returns isEndorsedByMe = true
    const targetProfileRes = await app.request(
      `/api/users/${targetIds[0]}`,
      { headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(targetProfileRes.status, 200);
    const targetProfile = (await targetProfileRes.json()) as ProfileResponse;
    assert.equal(targetProfile.user.isEndorsedByMe, true);
  });

  it('filters out deactivated accounts, personal blocks, and moderation-list blocks for viewers', async () => {
    const nowIso = new Date().toISOString();
    // Stranger personally blocks targetIds[1] (and already blocks targetIds[2] via moderation list)
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(strangerId, targetIds[1], nowIso)
      .run();

    // Temporarily suspend targetIds[0] to test status != 'active' filtering
    await db
      .prepare("UPDATE users SET status = 'suspended' WHERE id = ?")
      .bind(targetIds[0])
      .run();

    try {
      // For stranger: targetIds[0] is suspended, targetIds[1] is personally blocked, targetIds[2] is mod-list blocked -> 0 visible
      const strangerEndorseRes = await app.request(
        `/api/users/${ownerId}/endorsements`,
        { headers: { Cookie: cookieStranger } },
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(strangerEndorseRes.status, 200);
      const strangerEndorseData =
        (await strangerEndorseRes.json()) as EndorsementsListResponse;
      assert.deepEqual(strangerEndorseData.endorsedAccounts, []);
      assert.equal(strangerEndorseData.endorsedAccountsCount, 0);

      // For follower (no personal/mod-list blocks): sees targetIds[2] and targetIds[1], but NOT suspended targetIds[0]
      const followerProfileRes = await app.request(
        `/api/users/${ownerId}`,
        { headers: { Cookie: cookieFollower } },
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(followerProfileRes.status, 200);
      const followerProfile =
        (await followerProfileRes.json()) as ProfileResponse;
      assert.deepEqual(
        followerProfile.user.endorsedAccounts.map((a) => a.id),
        [targetIds[2], targetIds[1]],
      );
      assert.equal(followerProfile.user.endorsedAccountsCount, 2);
    } finally {
      await db
        .prepare("UPDATE users SET status = 'active' WHERE id = ?")
        .bind(targetIds[0])
        .run();
      await db
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
        )
        .bind(strangerId, targetIds[1])
        .run();
    }
  });

  it('hides endorsed accounts on private profiles for unfollowed visitors and guests', async () => {
    await db
      .prepare('UPDATE users SET is_private = 1 WHERE id = ?')
      .bind(ownerId)
      .run();

    try {
      // Guest receives empty list + 0 count on both GET /:id and GET /:id/endorsements
      const guestProfileRes = await app.request(`/api/users/${ownerId}`, {}, {
        DB: db,
      } as AppEnv['Bindings']);
      assert.equal(guestProfileRes.status, 200);
      const guestProfile = (await guestProfileRes.json()) as ProfileResponse;
      assert.deepEqual(guestProfile.user.endorsedAccounts, []);
      assert.equal(guestProfile.user.endorsedAccountsCount, 0);

      const guestListRes = await app.request(
        `/api/users/${ownerId}/endorsements`,
        {},
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(guestListRes.status, 200);
      const guestList = (await guestListRes.json()) as EndorsementsListResponse;
      assert.deepEqual(guestList.endorsedAccounts, []);
      assert.equal(guestList.endorsedAccountsCount, 0);

      // Unfollowed logged-in stranger receives empty list + 0 count
      const strangerProfileRes = await app.request(
        `/api/users/${ownerId}`,
        { headers: { Cookie: cookieStranger } },
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(strangerProfileRes.status, 200);
      const strangerProfile =
        (await strangerProfileRes.json()) as ProfileResponse;
      assert.deepEqual(strangerProfile.user.endorsedAccounts, []);
      assert.equal(strangerProfile.user.endorsedAccountsCount, 0);

      // Approved follower sees the endorsed list
      const followerListRes = await app.request(
        `/api/users/${ownerId}/endorsements`,
        { headers: { Cookie: cookieFollower } },
        { DB: db } as AppEnv['Bindings'],
      );
      assert.equal(followerListRes.status, 200);
      const followerList =
        (await followerListRes.json()) as EndorsementsListResponse;
      assert.equal(followerList.endorsedAccountsCount, 3);
    } finally {
      await db
        .prepare('UPDATE users SET is_private = 0 WHERE id = ?')
        .bind(ownerId)
        .run();
    }
  });

  it('cascades cleanup on unfollow, bidirectional block, and account deletion', async () => {
    // 1. Unfollow targetIds[1] -> automatically removes endorsement
    const unfollowRes = await app.request(
      `/api/users/${targetIds[1]}/follow`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(unfollowRes.status, 200);
    const afterUnfollow = await db
      .prepare(
        'SELECT 1 AS ok FROM user_endorsed_accounts WHERE user_id = ? AND target_user_id = ?',
      )
      .bind(ownerId, targetIds[1])
      .first<{ ok: number }>();
    assert.equal(afterUnfollow, null);

    // 2. targetIds[0] also endorses ownerId, then ownerId blocks targetIds[0] -> both directions removed
    const mutualEndorse = await app.request(
      `/api/users/${ownerId}/endorse`,
      { method: 'POST', headers: { Cookie: cookieTarget1 } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(mutualEndorse.status, 201);

    const blockRes = await app.request(
      `/api/users/${targetIds[0]}/block`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(blockRes.status, 200);

    const remainingBlockRows = await db
      .prepare(
        `SELECT user_id, target_user_id
         FROM user_endorsed_accounts
         WHERE (user_id = ? AND target_user_id = ?)
            OR (user_id = ? AND target_user_id = ?)`,
      )
      .bind(ownerId, targetIds[0], targetIds[0], ownerId)
      .all<{ user_id: string; target_user_id: string }>();
    assert.equal(remainingBlockRows.results?.length ?? 0, 0);

    // 3. Account deletion cascade: owner endorses deleteMeId, then deleteMeId is deleted
    const endorseDeleteMe = await app.request(
      `/api/users/${deleteMeId}/endorse`,
      { method: 'POST', headers: { Cookie: cookieOwner } },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(endorseDeleteMe.status, 201);

    await db.batch(
      buildDeleteUserAccountStatements(
        db,
        deleteMeId,
        `${deleteMeId}@example.com`,
        new Date().toISOString(),
      ),
    );

    const remainingDeleteRows = await db
      .prepare(
        'SELECT 1 AS ok FROM user_endorsed_accounts WHERE user_id = ? OR target_user_id = ?',
      )
      .bind(deleteMeId, deleteMeId)
      .first<{ ok: number }>();
    assert.equal(remainingDeleteRows, null);
  });
});
