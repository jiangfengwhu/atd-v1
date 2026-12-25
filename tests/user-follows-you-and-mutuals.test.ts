import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

interface ProfileResponse {
  user: {
    id: string;
    isFollowing: boolean;
    followsYou: boolean;
    isMutualFollow: boolean;
    knownFollowersCount: number;
    knownFollowers: Array<{
      id: string;
      nickname: string;
      avatarSeed: string;
      avatarUrl: string;
      isOfficial: boolean;
      officialBadge?: string;
    }>;
    isBlockedByMe: boolean;
    hasBlockedMe: boolean;
    isSelf: boolean;
  };
}

interface FollowsResponse {
  type?: 'following' | 'followers';
  users: Array<{
    id: string;
    nickname: string;
    isFollowing: boolean;
    followsYou: boolean;
    isOfficial: boolean;
    officialBadge?: string;
  }>;
  total: number;
}

describe('User followsYou, isMutualFollow, and known-followers APIs', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `mutuals_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const targetId = `${prefix}_target`;
  const oneWayTargetId = `${prefix}_oneway`;
  const blockedTargetId = `${prefix}_blocked`;
  const blockerTargetId = `${prefix}_blocker`;
  const kf1Id = `${prefix}_kf1`;
  const kf2Id = `${prefix}_kf2`;
  const kf3Id = `${prefix}_kf3`;
  const kf4OfficialId = `${prefix}_kf4_official`;
  const kfInactiveId = `${prefix}_kf_inactive`;
  const kfBlockedByViewerId = `${prefix}_kf_blocked_viewer`;
  const kfBlockedByTargetId = `${prefix}_kf_blocked_target`;

  const viewerToken = `${prefix}_viewer_tok`;
  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    viewerId,
    targetId,
    oneWayTargetId,
    blockedTargetId,
    blockerTargetId,
    kf1Id,
    kf2Id,
    kf3Id,
    kf4OfficialId,
    kfInactiveId,
    kfBlockedByViewerId,
    kfBlockedByTargetId,
  ];

  async function req(
    pathname: string,
    options: { method?: string; token?: string } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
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

    const usersToInsert = [
      { id: viewerId, nick: 'Viewer', status: 'active' },
      { id: targetId, nick: 'Target', status: 'active' },
      { id: oneWayTargetId, nick: 'OneWay', status: 'active' },
      { id: blockedTargetId, nick: 'BlockedTarget', status: 'active' },
      { id: blockerTargetId, nick: 'BlockerTarget', status: 'active' },
      { id: kf1Id, nick: 'KnownOne', status: 'active' },
      { id: kf2Id, nick: 'KnownTwo', status: 'active' },
      { id: kf3Id, nick: 'KnownThree', status: 'active' },
      { id: kf4OfficialId, nick: 'KnownOfficial', status: 'active' },
      { id: kfInactiveId, nick: 'KnownInactive', status: 'suspended' },
      { id: kfBlockedByViewerId, nick: 'KnownBlockedViewer', status: 'active' },
      { id: kfBlockedByTargetId, nick: 'KnownBlockedTarget', status: 'active' },
    ];

    for (const u of usersToInsert) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.status,
          nowIso,
          nowIso,
        )
        .run();
    }

    const tokenHash = await sha256Hex(viewerToken);
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), viewerId, tokenHash, futureExp, nowIso)
      .run();

    await db
      .prepare(
        `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(kf4OfficialId, `official_${prefix.slice(-5)}`, '官方认证', nowIso)
      .run();

    // Viewer follows oneWayTargetId (one-way)
    // targetId follows viewerId (reverse-only initially)
    // Viewer follows kf1, kf2, kf3, kf4Official, kfInactive, kfBlockedByViewer, kfBlockedByTarget
    // All of those also follow targetId (with descending timestamps so kf4Official, kf3, kf2 are top 3)
    // Also kf1 and kf4Official follow viewerId (for testing followsYou in lists)
    const follows: Array<[string, string, string]> = [
      [viewerId, oneWayTargetId, '2026-06-01T00:01:00.000Z'],
      [targetId, viewerId, '2026-06-01T00:02:00.000Z'],
      [viewerId, kf1Id, '2026-06-01T00:03:00.000Z'],
      [viewerId, kf2Id, '2026-06-01T00:04:00.000Z'],
      [viewerId, kf3Id, '2026-06-01T00:05:00.000Z'],
      [viewerId, kf4OfficialId, '2026-06-01T00:06:00.000Z'],
      [viewerId, kfInactiveId, '2026-06-01T00:07:00.000Z'],
      [viewerId, kfBlockedByViewerId, '2026-06-01T00:08:00.000Z'],
      [viewerId, kfBlockedByTargetId, '2026-06-01T00:09:00.000Z'],
      [kf1Id, targetId, '2026-06-01T01:01:00.000Z'],
      [kf2Id, targetId, '2026-06-01T01:02:00.000Z'],
      [kf3Id, targetId, '2026-06-01T01:03:00.000Z'],
      [kf4OfficialId, targetId, '2026-06-01T01:04:00.000Z'],
      [kfInactiveId, targetId, '2026-06-01T01:05:00.000Z'],
      [kfBlockedByViewerId, targetId, '2026-06-01T01:06:00.000Z'],
      [kfBlockedByTargetId, targetId, '2026-06-01T01:07:00.000Z'],
      [kf1Id, viewerId, '2026-06-01T02:01:00.000Z'],
      [kf4OfficialId, viewerId, '2026-06-01T02:02:00.000Z'],
      // Stale follow rows under blocked targets to verify block suppression
      [blockedTargetId, viewerId, '2026-06-01T02:03:00.000Z'],
      [kf1Id, blockedTargetId, '2026-06-01T02:04:00.000Z'],
      [blockerTargetId, viewerId, '2026-06-01T02:05:00.000Z'],
      [kf1Id, blockerTargetId, '2026-06-01T02:06:00.000Z'],
    ];

    for (const [follower, following, createdAt] of follows) {
      await db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(follower, following, createdAt)
        .run();
    }

    const blocks: Array<[string, string]> = [
      [viewerId, blockedTargetId],
      [blockerTargetId, viewerId],
      [viewerId, kfBlockedByViewerId],
      [targetId, kfBlockedByTargetId],
    ];
    for (const [blocker, blocked] of blocks) {
      await db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(blocker, blocked, nowIso)
        .run();
    }
  });

  after(async () => {
    try {
      const placeholders = allUserIds.map(() => '?').join(', ');
      await db.batch([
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
    } finally {
      await disposeProxy?.();
    }
  });

  it('returns false/empty relation and known-followers fields for unauthenticated visitor and self profile', async () => {
    const anonRes = await req(`/api/users/${targetId}`);
    assert.equal(anonRes.status, 200);
    const anonData = (await anonRes.json()) as ProfileResponse;
    assert.equal(anonData.user.isFollowing, false);
    assert.equal(anonData.user.followsYou, false);
    assert.equal(anonData.user.isMutualFollow, false);
    assert.equal(anonData.user.knownFollowersCount, 0);
    assert.deepEqual(anonData.user.knownFollowers, []);

    const selfRes = await req(`/api/users/${viewerId}`, { token: viewerToken });
    assert.equal(selfRes.status, 200);
    const selfData = (await selfRes.json()) as ProfileResponse;
    assert.equal(selfData.user.isSelf, true);
    assert.equal(selfData.user.followsYou, false);
    assert.equal(selfData.user.isMutualFollow, false);
    assert.equal(selfData.user.knownFollowersCount, 0);
    assert.deepEqual(selfData.user.knownFollowers, []);
  });

  it('returns accurate followsYou, isMutualFollow, and filtered knownFollowers preview for one-way, reverse, and mutual follows', async () => {
    // One-way: viewer -> oneWayTargetId
    const oneWayRes = await req(`/api/users/${oneWayTargetId}`, {
      token: viewerToken,
    });
    assert.equal(oneWayRes.status, 200);
    const oneWayData = (await oneWayRes.json()) as ProfileResponse;
    assert.equal(oneWayData.user.isFollowing, true);
    assert.equal(oneWayData.user.followsYou, false);
    assert.equal(oneWayData.user.isMutualFollow, false);
    assert.equal(oneWayData.user.knownFollowersCount, 0);
    assert.deepEqual(oneWayData.user.knownFollowers, []);

    // Reverse-only: targetId -> viewer
    const reverseRes = await req(`/api/users/${targetId}`, {
      token: viewerToken,
    });
    assert.equal(reverseRes.status, 200);
    const reverseData = (await reverseRes.json()) as ProfileResponse;
    assert.equal(reverseData.user.isFollowing, false);
    assert.equal(reverseData.user.followsYou, true);
    assert.equal(reverseData.user.isMutualFollow, false);
    // 4 active unblocked known followers (kf4Official, kf3, kf2, kf1); inactive & blocked excluded
    assert.equal(reverseData.user.knownFollowersCount, 4);
    assert.equal(reverseData.user.knownFollowers.length, 3);
    assert.deepEqual(
      reverseData.user.knownFollowers.map((u) => u.id),
      [kf4OfficialId, kf3Id, kf2Id],
    );
    assert.equal(reverseData.user.knownFollowers[0]?.isOfficial, true);
    assert.equal(reverseData.user.knownFollowers[0]?.officialBadge, '官方认证');
    assert.equal(reverseData.user.knownFollowers[1]?.isOfficial, false);
    assert.equal(reverseData.user.knownFollowers[1]?.officialBadge, undefined);

    // Follow targetId -> becomes mutual follow
    const followRes = await req(`/api/users/${targetId}/follow`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(followRes.status, 200);

    const mutualRes = await req(`/api/users/${targetId}`, {
      token: viewerToken,
    });
    assert.equal(mutualRes.status, 200);
    const mutualData = (await mutualRes.json()) as ProfileResponse;
    assert.equal(mutualData.user.isFollowing, true);
    assert.equal(mutualData.user.followsYou, true);
    assert.equal(mutualData.user.isMutualFollow, true);
    assert.equal(mutualData.user.knownFollowersCount, 4);

    // Unfollow back to restore reverse-only state
    await req(`/api/users/${targetId}/follow`, {
      method: 'POST',
      token: viewerToken,
    });
  });

  it('suppresses followsYou, isMutualFollow, and knownFollowers under bidirectional blocks', async () => {
    const blockedByMeRes = await req(`/api/users/${blockedTargetId}`, {
      token: viewerToken,
    });
    assert.equal(blockedByMeRes.status, 200);
    const blockedByMeData = (await blockedByMeRes.json()) as ProfileResponse;
    assert.equal(blockedByMeData.user.isBlockedByMe, true);
    assert.equal(blockedByMeData.user.followsYou, false);
    assert.equal(blockedByMeData.user.isMutualFollow, false);
    assert.equal(blockedByMeData.user.knownFollowersCount, 0);
    assert.deepEqual(blockedByMeData.user.knownFollowers, []);

    const hasBlockedMeRes = await req(`/api/users/${blockerTargetId}`, {
      token: viewerToken,
    });
    assert.equal(hasBlockedMeRes.status, 200);
    const hasBlockedMeData = (await hasBlockedMeRes.json()) as ProfileResponse;
    assert.equal(hasBlockedMeData.user.hasBlockedMe, true);
    assert.equal(hasBlockedMeData.user.followsYou, false);
    assert.equal(hasBlockedMeData.user.isMutualFollow, false);
    assert.equal(hasBlockedMeData.user.knownFollowersCount, 0);
    assert.deepEqual(hasBlockedMeData.user.knownFollowers, []);
  });

  it('returns followsYou in GET /api/users/:id/follows for authenticated and anonymous callers', async () => {
    const authRes = await req(
      `/api/users/${targetId}/follows?type=followers&limit=20&offset=0`,
      { token: viewerToken },
    );
    assert.equal(authRes.status, 200);
    const authData = (await authRes.json()) as FollowsResponse;
    const byId = new Map(authData.users.map((u) => [u.id, u]));
    assert.equal(byId.get(kf1Id)?.followsYou, true);
    assert.equal(byId.get(kf1Id)?.isFollowing, true);
    assert.equal(byId.get(kf2Id)?.followsYou, false);
    assert.equal(byId.get(kf2Id)?.isFollowing, true);
    assert.equal(byId.get(kf4OfficialId)?.followsYou, true);

    const anonRes = await req(
      `/api/users/${targetId}/follows?type=followers&limit=20&offset=0`,
    );
    assert.equal(anonRes.status, 200);
    const anonData = (await anonRes.json()) as FollowsResponse;
    assert.ok(anonData.users.length > 0);
    for (const u of anonData.users) {
      assert.equal(u.followsYou, false);
      assert.equal(u.isFollowing, false);
    }
  });

  it('enforces auth, validation, 404, block handling, and pagination on GET /api/users/:id/known-followers', async () => {
    const unauthRes = await req(`/api/users/${targetId}/known-followers`);
    assert.equal(unauthRes.status, 401);

    const notFoundRes = await req(
      `/api/users/${prefix}_nonexistent/known-followers`,
      { token: viewerToken },
    );
    assert.equal(notFoundRes.status, 404);

    const badParamRes = await req(
      `/api/users/${targetId}/known-followers?limit=0`,
      { token: viewerToken },
    );
    assert.equal(badParamRes.status, 400);

    const selfRes = await req(`/api/users/${viewerId}/known-followers`, {
      token: viewerToken,
    });
    assert.equal(selfRes.status, 200);
    const selfData = (await selfRes.json()) as FollowsResponse;
    assert.equal(selfData.total, 0);
    assert.deepEqual(selfData.users, []);

    const blockedRes = await req(
      `/api/users/${blockedTargetId}/known-followers`,
      { token: viewerToken },
    );
    assert.equal(blockedRes.status, 200);
    const blockedData = (await blockedRes.json()) as FollowsResponse;
    assert.equal(blockedData.total, 0);
    assert.deepEqual(blockedData.users, []);

    // Page 1: limit=2, offset=0 -> [kf4Official, kf3]
    const page1Res = await req(
      `/api/users/${targetId}/known-followers?limit=2&offset=0`,
      { token: viewerToken },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as FollowsResponse;
    assert.equal(page1.total, 4);
    assert.deepEqual(
      page1.users.map((u) => u.id),
      [kf4OfficialId, kf3Id],
    );
    assert.equal(page1.users[0]?.isFollowing, true);
    assert.equal(page1.users[0]?.followsYou, true);
    assert.equal(page1.users[0]?.isOfficial, true);
    assert.equal(page1.users[0]?.officialBadge, '官方认证');
    assert.equal(page1.users[1]?.isFollowing, true);
    assert.equal(page1.users[1]?.followsYou, false);

    // Page 2: limit=2, offset=2 -> [kf2, kf1]
    const page2Res = await req(
      `/api/users/${targetId}/known-followers?limit=2&offset=2`,
      { token: viewerToken },
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as FollowsResponse;
    assert.equal(page2.total, 4);
    assert.deepEqual(
      page2.users.map((u) => u.id),
      [kf2Id, kf1Id],
    );
    assert.equal(page2.users[1]?.followsYou, true);

    // Page 3: offset beyond total -> []
    const page3Res = await req(
      `/api/users/${targetId}/known-followers?limit=2&offset=4`,
      { token: viewerToken },
    );
    assert.equal(page3Res.status, 200);
    const page3 = (await page3Res.json()) as FollowsResponse;
    assert.equal(page3.total, 4);
    assert.deepEqual(page3.users, []);
  });
});

describe('GET /api/users/:id/follows keyword search and relation filter', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `follows_filter_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const mutualAlphaId = `${prefix}_mutual_alpha`;
  const mutualBetaId = `${prefix}_mutual_beta`;
  const oneWayOutId = `${prefix}_oneway_out`;
  const oneWayInId = `${prefix}_oneway_in`;
  const blockedMutualId = `${prefix}_blocked_mutual`;
  const otherHubId = `${prefix}_other_hub`;

  const viewerToken = `${prefix}_viewer_tok`;
  const nowIso = '2026-06-02T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const allUserIds = [
    viewerId,
    mutualAlphaId,
    mutualBetaId,
    oneWayOutId,
    oneWayInId,
    blockedMutualId,
    otherHubId,
  ];

  async function req(
    pathname: string,
    options: { method?: string; token?: string } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers.Cookie = `${USER_SESSION_COOKIE}=${options.token}`;
    }
    return app.fetch(
      new Request(`http://localhost${pathname}`, {
        method: options.method ?? 'GET',
        headers,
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

    const usersToInsert = [
      { id: viewerId, nick: 'FilterViewer', bio: 'Viewer bio' },
      { id: mutualAlphaId, nick: 'AlphaMutual', bio: 'TypeScript 开发者' },
      {
        id: mutualBetaId,
        nick: 'BetaFriend',
        bio: 'Rust & 100% 开源_爱好者\\测试',
      },
      { id: oneWayOutId, nick: 'GammaOnlyOut', bio: '前端工程师 AlphaTag' },
      { id: oneWayInId, nick: 'DeltaFollower', bio: '设计师 AlphaBio' },
      { id: blockedMutualId, nick: 'AlphaBlocked', bio: 'AlphaBio TypeScript' },
      { id: otherHubId, nick: 'SideHub', bio: '公共枢纽' },
    ];

    for (const u of usersToInsert) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          nowIso,
          nowIso,
        )
        .run();

      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, bio, updated_at)
           VALUES (?, ?, ?)`,
        )
        .bind(u.id, u.bio, nowIso)
        .run();
    }

    const tokenHash = await sha256Hex(viewerToken);
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), viewerId, tokenHash, futureExp, nowIso)
      .run();

    const follows: Array<[string, string, string]> = [
      // Viewer's following (created_at DESC: blockedMutual, oneWayOut, mutualBeta, mutualAlpha)
      [viewerId, mutualAlphaId, '2026-06-02T00:01:00.000Z'],
      [viewerId, mutualBetaId, '2026-06-02T00:02:00.000Z'],
      [viewerId, oneWayOutId, '2026-06-02T00:03:00.000Z'],
      [viewerId, blockedMutualId, '2026-06-02T00:04:00.000Z'],
      // Viewer's followers (created_at DESC: blockedMutual, oneWayIn, mutualBeta, mutualAlpha)
      [mutualAlphaId, viewerId, '2026-06-02T01:01:00.000Z'],
      [mutualBetaId, viewerId, '2026-06-02T01:02:00.000Z'],
      [oneWayInId, viewerId, '2026-06-02T01:03:00.000Z'],
      [blockedMutualId, viewerId, '2026-06-02T01:04:00.000Z'],
      // OtherHub's following: viewerId, mutualAlphaId, oneWayOutId
      [otherHubId, viewerId, '2026-06-02T02:01:00.000Z'],
      [otherHubId, mutualAlphaId, '2026-06-02T02:02:00.000Z'],
      [otherHubId, oneWayOutId, '2026-06-02T02:03:00.000Z'],
      // OtherHub's followers: viewerId, mutualAlphaId, oneWayInId
      [viewerId, otherHubId, '2026-06-02T03:01:00.000Z'],
      [mutualAlphaId, otherHubId, '2026-06-02T03:02:00.000Z'],
      [oneWayInId, otherHubId, '2026-06-02T03:03:00.000Z'],
    ];

    for (const [follower, following, createdAt] of follows) {
      await db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(follower, following, createdAt)
        .run();
    }

    // Viewer blocks blockedMutualId
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(viewerId, blockedMutualId, nowIso)
      .run();
  });

  after(async () => {
    try {
      const placeholders = allUserIds.map(() => '?').join(', ');
      await db.batch([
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
            `DELETE FROM user_profiles WHERE user_id IN (${placeholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...allUserIds),
      ]);
    } finally {
      await disposeProxy?.();
    }
  });

  it('rejects invalid relation with 400 and unauthenticated non-all relation with 401', async () => {
    const badRelRes = await req(
      `/api/users/${viewerId}/follows?type=following&relation=invalid`,
      { token: viewerToken },
    );
    assert.equal(badRelRes.status, 400);

    const anonMutualRes = await req(
      `/api/users/${viewerId}/follows?type=following&relation=mutual`,
    );
    assert.equal(anonMutualRes.status, 401);

    const anonNotBackRes = await req(
      `/api/users/${viewerId}/follows?type=followers&relation=not_following_back`,
    );
    assert.equal(anonNotBackRes.status, 401);

    // Unauthenticated with relation=all and keyword search is allowed
    const anonAllRes = await req(
      `/api/users/${viewerId}/follows?type=following&relation=all&q=TYPESCRIPT`,
    );
    assert.equal(anonAllRes.status, 200);
    const anonAllData = (await anonAllRes.json()) as FollowsResponse;
    assert.ok(anonAllData.users.some((u) => u.id === mutualAlphaId));
  });

  it('matches q case-insensitively across nickname and bio, escapes SQL LIKE wildcards, and treats whitespace-only q as unfiltered', async () => {
    // Nickname match (case-insensitive) + block filtering still excludes blockedMutualId
    const nickRes = await req(
      `/api/users/${viewerId}/follows?type=following&q=ALPHA`,
      { token: viewerToken },
    );
    assert.equal(nickRes.status, 200);
    const nickData = (await nickRes.json()) as FollowsResponse;
    assert.equal(nickData.total, 2);
    assert.deepEqual(
      nickData.users.map((u) => u.id),
      [oneWayOutId, mutualAlphaId],
    );

    // Bio match (case-insensitive)
    const bioRes = await req(
      `/api/users/${viewerId}/follows?type=followers&q=alphabio`,
      { token: viewerToken },
    );
    assert.equal(bioRes.status, 200);
    const bioData = (await bioRes.json()) as FollowsResponse;
    assert.equal(bioData.total, 1);
    assert.deepEqual(
      bioData.users.map((u) => u.id),
      [oneWayInId],
    );

    // SQL LIKE wildcard escaping: %, _, \
    for (const rawQuery of ['100%', '开源_爱好', '\\测试']) {
      const escapedRes = await req(
        `/api/users/${viewerId}/follows?type=following&q=${encodeURIComponent(rawQuery)}`,
        { token: viewerToken },
      );
      assert.equal(escapedRes.status, 200);
      const escapedData = (await escapedRes.json()) as FollowsResponse;
      assert.equal(escapedData.total, 1, `Expected 1 match for q=${rawQuery}`);
      assert.deepEqual(
        escapedData.users.map((u) => u.id),
        [mutualBetaId],
      );
    }

    // Pure whitespace q behaves like unfiltered (excludes blockedMutualId)
    const wsRes = await req(
      `/api/users/${viewerId}/follows?type=following&q=${encodeURIComponent('   ')}`,
      { token: viewerToken },
    );
    assert.equal(wsRes.status, 200);
    const wsData = (await wsRes.json()) as FollowsResponse;
    assert.equal(wsData.total, 4);
    assert.deepEqual(
      wsData.users.map((u) => u.id),
      [otherHubId, oneWayOutId, mutualBetaId, mutualAlphaId],
    );
  });

  it('filters by relation=mutual and relation=not_following_back accurately across following and followers lists and excludes self', async () => {
    // Viewer's following + mutual
    const followingMutualRes = await req(
      `/api/users/${viewerId}/follows?type=following&relation=mutual`,
      { token: viewerToken },
    );
    assert.equal(followingMutualRes.status, 200);
    const followingMutual =
      (await followingMutualRes.json()) as FollowsResponse;
    assert.equal(followingMutual.total, 3);
    assert.deepEqual(
      followingMutual.users.map((u) => u.id),
      [otherHubId, mutualBetaId, mutualAlphaId],
    );

    // Viewer's followers + mutual
    const followersMutualRes = await req(
      `/api/users/${viewerId}/follows?type=followers&relation=mutual`,
      { token: viewerToken },
    );
    assert.equal(followersMutualRes.status, 200);
    const followersMutual =
      (await followersMutualRes.json()) as FollowsResponse;
    assert.equal(followersMutual.total, 3);
    assert.deepEqual(
      followersMutual.users.map((u) => u.id),
      [otherHubId, mutualBetaId, mutualAlphaId],
    );

    // Viewer's following + not_following_back -> only oneWayOutId
    const followingNotBackRes = await req(
      `/api/users/${viewerId}/follows?type=following&relation=not_following_back`,
      { token: viewerToken },
    );
    assert.equal(followingNotBackRes.status, 200);
    const followingNotBack =
      (await followingNotBackRes.json()) as FollowsResponse;
    assert.equal(followingNotBack.total, 1);
    assert.deepEqual(
      followingNotBack.users.map((u) => u.id),
      [oneWayOutId],
    );

    // Viewer's followers + not_following_back -> only oneWayInId
    const followersNotBackRes = await req(
      `/api/users/${viewerId}/follows?type=followers&relation=not_following_back`,
      { token: viewerToken },
    );
    assert.equal(followersNotBackRes.status, 200);
    const followersNotBack =
      (await followersNotBackRes.json()) as FollowsResponse;
    assert.equal(followersNotBack.total, 1);
    assert.deepEqual(
      followersNotBack.users.map((u) => u.id),
      [oneWayInId],
    );

    // OtherHub's following + not_following_back -> excludes viewerId (self) and mutualAlphaId (follows viewer)
    const hubFollowingNotBackRes = await req(
      `/api/users/${otherHubId}/follows?type=following&relation=not_following_back`,
      { token: viewerToken },
    );
    assert.equal(hubFollowingNotBackRes.status, 200);
    const hubFollowingNotBack =
      (await hubFollowingNotBackRes.json()) as FollowsResponse;
    assert.equal(hubFollowingNotBack.total, 1);
    assert.deepEqual(
      hubFollowingNotBack.users.map((u) => u.id),
      [oneWayOutId],
    );

    // OtherHub's followers + not_following_back -> excludes viewerId (self) and mutualAlphaId (viewer follows)
    const hubFollowersNotBackRes = await req(
      `/api/users/${otherHubId}/follows?type=followers&relation=not_following_back`,
      { token: viewerToken },
    );
    assert.equal(hubFollowersNotBackRes.status, 200);
    const hubFollowersNotBack =
      (await hubFollowersNotBackRes.json()) as FollowsResponse;
    assert.equal(hubFollowersNotBack.total, 1);
    assert.deepEqual(
      hubFollowersNotBack.users.map((u) => u.id),
      [oneWayInId],
    );
  });

  it('keeps total consistent with paginated results when combining q and relation', async () => {
    const page1Res = await req(
      `/api/users/${viewerId}/follows?type=following&relation=mutual&q=t&limit=1&offset=0`,
      { token: viewerToken },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as FollowsResponse;
    assert.equal(page1.total, 2);
    assert.deepEqual(
      page1.users.map((u) => u.id),
      [mutualBetaId],
    );

    const page2Res = await req(
      `/api/users/${viewerId}/follows?type=following&relation=mutual&q=t&limit=1&offset=1`,
      { token: viewerToken },
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as FollowsResponse;
    assert.equal(page2.total, 2);
    assert.deepEqual(
      page2.users.map((u) => u.id),
      [mutualAlphaId],
    );
  });
});
