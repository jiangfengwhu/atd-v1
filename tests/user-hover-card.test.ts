import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { KNOWN_FOLLOWERS_PREVIEW_QUERY, userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);

interface HoverCardResponse {
  user: {
    id: string;
    nickname: string;
    avatarSeed: string;
    avatarUrl: string;
    bio: string;
    isOfficial: boolean;
    officialBadge?: string;
    handle?: string;
    isPrivate: boolean;
    postsCount: number;
    followingCount: number;
    followersCount: number;
    isFollowing: boolean;
    hasRequestedFollow?: boolean;
    followRequestStatus?: 'none' | 'pending';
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
    [key: string]: unknown;
  };
}

function createBatchRecordingDb(baseDb: D1Database): {
  db: D1Database;
  batches: string[][];
} {
  const stmtSqlMap = new WeakMap<object, string>();
  const batches: string[][] = [];

  const wrapStatement = (
    stmt: D1PreparedStatement,
    sql: string,
  ): D1PreparedStatement => {
    const proxy = new Proxy(stmt, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === 'bind' && typeof value === 'function') {
          return (...args: unknown[]) => {
            const bound = value.apply(target, args) as D1PreparedStatement;
            return wrapStatement(bound, sql);
          };
        }
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    stmtSqlMap.set(proxy as object, sql);
    return proxy;
  };

  const db = new Proxy(baseDb, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === 'prepare' && typeof value === 'function') {
        return (sql: string) => {
          const stmt = value.call(target, sql) as D1PreparedStatement;
          return wrapStatement(stmt, sql);
        };
      }
      if (prop === 'batch' && typeof value === 'function') {
        return (statements: D1PreparedStatement[]) => {
          batches.push(
            statements.map((s) => stmtSqlMap.get(s as object) ?? '<unknown>'),
          );
          return value.call(target, statements);
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  return { db, batches };
}

describe('GET /api/users/:id/card and merged profile relation/known-followers queries', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `hovercard_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const targetId = `${prefix}_target`;
  const privateTargetId = `${prefix}_private`;
  const blockedTargetId = `${prefix}_blocked`;
  const blockerTargetId = `${prefix}_blocker`;
  const suspendedTargetId = `${prefix}_suspended`;
  const kf1Id = `${prefix}_kf1`;
  const kf2Id = `${prefix}_kf2`;
  const kf3Id = `${prefix}_kf3`;
  const kf4OfficialId = `${prefix}_kf4_official`;
  const kfBlockedId = `${prefix}_kf_blocked`;

  const viewerToken = `${prefix}_viewer_tok`;
  const nowIso = '2026-06-01T00:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

  const publicPostId = `${prefix}_post_pub`;
  const followersPostId = `${prefix}_post_fol`;
  const repostedPostId = `${prefix}_post_rep`;

  const allUserIds = [
    viewerId,
    targetId,
    privateTargetId,
    blockedTargetId,
    blockerTargetId,
    suspendedTargetId,
    kf1Id,
    kf2Id,
    kf3Id,
    kf4OfficialId,
    kfBlockedId,
  ];
  const allPostIds = [publicPostId, followersPostId, repostedPostId];

  async function req(
    pathname: string,
    options: { method?: string; token?: string; customDb?: D1Database } = {},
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
      { DB: options.customDb ?? db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const usersToInsert = [
      { id: viewerId, nick: 'CardViewer', status: 'active', isPrivate: 0 },
      { id: targetId, nick: 'CardTarget', status: 'active', isPrivate: 0 },
      {
        id: privateTargetId,
        nick: 'CardPrivate',
        status: 'active',
        isPrivate: 1,
      },
      {
        id: blockedTargetId,
        nick: 'CardBlocked',
        status: 'active',
        isPrivate: 0,
      },
      {
        id: blockerTargetId,
        nick: 'CardBlocker',
        status: 'active',
        isPrivate: 0,
      },
      {
        id: suspendedTargetId,
        nick: 'CardSuspended',
        status: 'suspended',
        isPrivate: 0,
      },
      { id: kf1Id, nick: 'CardKF1', status: 'active', isPrivate: 0 },
      { id: kf2Id, nick: 'CardKF2', status: 'active', isPrivate: 0 },
      { id: kf3Id, nick: 'CardKF3', status: 'active', isPrivate: 0 },
      { id: kf4OfficialId, nick: 'CardKF4', status: 'active', isPrivate: 0 },
      {
        id: kfBlockedId,
        nick: 'CardKFBlocked',
        status: 'active',
        isPrivate: 0,
      },
    ];

    for (const u of usersToInsert) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.status,
          u.isPrivate,
          nowIso,
          nowIso,
        )
        .run();
    }

    await db
      .prepare(
        `INSERT INTO user_profiles (user_id, avatar_url, bio, banner_url, links_json, dm_policy, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        targetId,
        'https://example.com/avatar.png',
        '目标用户简介',
        'https://example.com/banner.png',
        '[{"label":"Site","url":"https://example.com"}]',
        'following',
        nowIso,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(targetId, `handle_${prefix.slice(-5)}`, '官方认证', nowIso)
      .run();

    await db
      .prepare(
        `INSERT INTO official_accounts (user_id, handle, badge_label, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(kf4OfficialId, `kf_off_${prefix.slice(-5)}`, '官方伙伴', nowIso)
      .run();

    const tokenHash = await sha256Hex(viewerToken);
    await db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), viewerId, tokenHash, futureExp, nowIso)
      .run();

    // Target has 1 public post, 1 followers-only post, and 1 repost of viewer's public post
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(publicPostId, targetId, '公开动态', 'public', nowIso, nowIso)
      .run();
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        followersPostId,
        targetId,
        '仅粉丝可见动态',
        'followers',
        nowIso,
        nowIso,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(repostedPostId, viewerId, '被转发的动态', 'public', nowIso, nowIso)
      .run();
    await db
      .prepare(
        `INSERT INTO post_reposts (user_id, post_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(targetId, repostedPostId, nowIso)
      .run();

    // Follows:
    // viewer -> target, target -> viewer (mutual)
    // viewer -> kf1..kf4Official, kfBlocked
    // kf1..kf4Official, kfBlocked -> target
    // blockedTarget -> viewer, blockerTarget -> viewer, kf1 -> blockedTarget, kf1 -> blockerTarget
    const follows: Array<[string, string, string]> = [
      [viewerId, targetId, '2026-06-01T00:01:00.000Z'],
      [targetId, viewerId, '2026-06-01T00:02:00.000Z'],
      [viewerId, kf1Id, '2026-06-01T00:03:00.000Z'],
      [viewerId, kf2Id, '2026-06-01T00:04:00.000Z'],
      [viewerId, kf3Id, '2026-06-01T00:05:00.000Z'],
      [viewerId, kf4OfficialId, '2026-06-01T00:06:00.000Z'],
      [viewerId, kfBlockedId, '2026-06-01T00:07:00.000Z'],
      [kf1Id, targetId, '2026-06-01T01:01:00.000Z'],
      [kf2Id, targetId, '2026-06-01T01:02:00.000Z'],
      [kf3Id, targetId, '2026-06-01T01:03:00.000Z'],
      [kf4OfficialId, targetId, '2026-06-01T01:04:00.000Z'],
      [kfBlockedId, targetId, '2026-06-01T01:05:00.000Z'],
      [blockedTargetId, viewerId, '2026-06-01T02:01:00.000Z'],
      [kf1Id, blockedTargetId, '2026-06-01T02:02:00.000Z'],
      [blockerTargetId, viewerId, '2026-06-01T02:03:00.000Z'],
      [kf1Id, blockerTargetId, '2026-06-01T02:04:00.000Z'],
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

    // Pending follow request from viewer to privateTarget
    await db
      .prepare(
        `INSERT INTO follow_requests (requester_id, target_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(viewerId, privateTargetId, nowIso)
      .run();

    // Blocks
    const blocks: Array<[string, string]> = [
      [viewerId, blockedTargetId],
      [blockerTargetId, viewerId],
      [viewerId, kfBlockedId],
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
      const userPlaceholders = allUserIds.map(() => '?').join(', ');
      const postPlaceholders = allPostIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM post_reposts WHERE post_id IN (${postPlaceholders}) OR user_id IN (${userPlaceholders})`,
          )
          .bind(...allPostIds, ...allUserIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${postPlaceholders})`)
          .bind(...allPostIds),
        db
          .prepare(
            `DELETE FROM follow_requests WHERE requester_id IN (${userPlaceholders}) OR target_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${userPlaceholders}) OR following_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${userPlaceholders}) OR blocked_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM official_accounts WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM user_profiles WHERE user_id IN (${userPlaceholders})`,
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
      await disposeProxy?.();
    }
  });

  it('handles 401 for unauthenticated /me/card and 404 for missing or suspended users', async () => {
    const unauthMe = await req('/api/users/me/card');
    assert.equal(unauthMe.status, 401);

    const missing = await req(`/api/users/${prefix}_does_not_exist/card`);
    assert.equal(missing.status, 404);

    const suspended = await req(`/api/users/${suspendedTargetId}/card`, {
      token: viewerToken,
    });
    assert.equal(suspended.status, 404);
  });

  it('returns lightweight fields for anonymous visitor and self without redundant profile queries', async () => {
    const anonRes = await req(`/api/users/${targetId}/card`);
    assert.equal(anonRes.status, 200);
    assert.equal(anonRes.headers.get('vary'), 'Cookie');
    assert.equal(anonRes.headers.get('cache-control'), 'private, no-store');
    const anonData = (await anonRes.json()) as HoverCardResponse;

    assert.equal(anonData.user.id, targetId);
    assert.equal(anonData.user.nickname, 'CardTarget');
    assert.equal(anonData.user.bio, '目标用户简介');
    assert.equal(anonData.user.isOfficial, true);
    assert.equal(anonData.user.officialBadge, '官方认证');
    assert.equal(anonData.user.handle, `handle_${prefix.slice(-5)}`);
    // Anonymous sees public post + repost of public post = 2 (followers-only excluded)
    assert.equal(anonData.user.postsCount, 2);
    assert.equal(anonData.user.isSelf, false);
    assert.equal(anonData.user.isFollowing, false);
    assert.equal(anonData.user.followsYou, false);
    assert.equal(anonData.user.isMutualFollow, false);
    assert.equal(anonData.user.knownFollowersCount, 0);
    assert.deepEqual(anonData.user.knownFollowers, []);
    // Redundant fields must not be returned
    for (const forbidden of [
      'likesCount',
      'commentsCount',
      'repliesCount',
      'mediaCount',
      'bookmarksCount',
      'pendingFollowRequestsCount',
      'pinnedPostId',
      'links',
      'bannerUrl',
      'dmPolicy',
      'isMutedByMe',
      'email',
      'privateNote',
    ]) {
      assert.equal(
        forbidden in anonData.user,
        false,
        `card payload should omit ${forbidden}`,
      );
    }

    const selfRes = await req('/api/users/me/card', { token: viewerToken });
    assert.equal(selfRes.status, 200);
    const selfData = (await selfRes.json()) as HoverCardResponse;
    assert.equal(selfData.user.id, viewerId);
    assert.equal(selfData.user.isSelf, true);
    assert.equal(selfData.user.isFollowing, false);
    assert.equal(selfData.user.followsYou, false);
    assert.equal(selfData.user.isMutualFollow, false);
    assert.equal(selfData.user.knownFollowersCount, 0);
    assert.deepEqual(selfData.user.knownFollowers, []);
    assert.equal('privateNote' in selfData.user, false);
  });

  it('matches full profile counts/relations/knownFollowers for mutual follow and private pending follow request', async () => {
    const [cardRes, profileRes] = await Promise.all([
      req(`/api/users/${targetId}/card`, { token: viewerToken }),
      req(`/api/users/${targetId}`, { token: viewerToken }),
    ]);
    assert.equal(cardRes.status, 200);
    assert.equal(profileRes.status, 200);
    const card = ((await cardRes.json()) as HoverCardResponse).user;
    const profile = ((await profileRes.json()) as HoverCardResponse).user;

    // Follower sees public + followers-only + repost = 3
    assert.equal(card.postsCount, 3);
    assert.equal(card.postsCount, profile.postsCount);
    assert.equal(card.followingCount, profile.followingCount);
    assert.equal(card.followersCount, profile.followersCount);
    assert.equal(card.isFollowing, true);
    assert.equal(card.followsYou, true);
    assert.equal(card.isMutualFollow, true);
    assert.equal(card.knownFollowersCount, 4);
    assert.equal(card.knownFollowersCount, profile.knownFollowersCount);
    assert.deepEqual(card.knownFollowers, profile.knownFollowers);
    assert.equal(card.privateNote, '');
    assert.equal(profile.privateNote, '');
    assert.deepEqual(
      card.knownFollowers.map((u) => u.id),
      [kf4OfficialId, kf3Id, kf2Id],
    );

    // Private target with pending follow request
    const privRes = await req(`/api/users/${privateTargetId}/card`, {
      token: viewerToken,
    });
    assert.equal(privRes.status, 200);
    const priv = ((await privRes.json()) as HoverCardResponse).user;
    assert.equal(priv.isPrivate, true);
    assert.equal(priv.isFollowing, false);
    assert.equal(priv.hasRequestedFollow, true);
    assert.equal(priv.followRequestStatus, 'pending');
  });

  it('suppresses followsYou, isMutualFollow, and knownFollowers under bidirectional blocks on /card', async () => {
    const blockedByMeRes = await req(`/api/users/${blockedTargetId}/card`, {
      token: viewerToken,
    });
    assert.equal(blockedByMeRes.status, 200);
    const blockedByMe = ((await blockedByMeRes.json()) as HoverCardResponse)
      .user;
    assert.equal(blockedByMe.isBlockedByMe, true);
    assert.equal(blockedByMe.hasBlockedMe, false);
    assert.equal(blockedByMe.followsYou, false);
    assert.equal(blockedByMe.isMutualFollow, false);
    assert.equal(blockedByMe.knownFollowersCount, 0);
    assert.deepEqual(blockedByMe.knownFollowers, []);

    const hasBlockedMeRes = await req(`/api/users/${blockerTargetId}/card`, {
      token: viewerToken,
    });
    assert.equal(hasBlockedMeRes.status, 200);
    const hasBlockedMe = ((await hasBlockedMeRes.json()) as HoverCardResponse)
      .user;
    assert.equal(hasBlockedMe.isBlockedByMe, false);
    assert.equal(hasBlockedMe.hasBlockedMe, true);
    assert.equal(hasBlockedMe.followsYou, false);
    assert.equal(hasBlockedMe.isMutualFollow, false);
    assert.equal(hasBlockedMe.knownFollowersCount, 0);
    assert.deepEqual(hasBlockedMe.knownFollowers, []);
  });

  it('keeps DB.batch <= 5 statements on /card and merges relation + knownFollowers queries on /:id', async () => {
    // 1. Measure GET /api/users/:id/card
    const cardRecorder = createBatchRecordingDb(db);
    const cardRes = await req(`/api/users/${targetId}/card`, {
      token: viewerToken,
      customDb: cardRecorder.db,
    });
    assert.equal(cardRes.status, 200);
    const cardBatch = cardRecorder.batches.at(-1);
    assert.ok(cardBatch, 'Expected DB.batch to be called for /card');
    assert.ok(
      cardBatch.length <= 5,
      `Expected <= 5 SQL statements in /card batch, got ${cardBatch.length}`,
    );
    const cardJoinedSql = cardBatch.join('\n').toLowerCase();
    for (const forbiddenTableOrCol of [
      'post_likes',
      'from comments',
      'comment_replies',
      'post_bookmarks',
      'user_mutes',
      'pinned_post_id',
      'banner_url',
      'links_json',
      'dm_policy',
    ]) {
      assert.equal(
        cardJoinedSql.includes(forbiddenTableOrCol),
        false,
        `/card batch should not query ${forbiddenTableOrCol}`,
      );
    }

    // 2. Measure GET /api/users/:id
    const profileRecorder = createBatchRecordingDb(db);
    const profileRes = await req(`/api/users/${targetId}`, {
      token: viewerToken,
      customDb: profileRecorder.db,
    });
    assert.equal(profileRes.status, 200);
    const profileBatch = profileRecorder.batches.at(-1);
    assert.ok(profileBatch, 'Expected DB.batch to be called for /:id');
    assert.ok(
      profileBatch.length <= 10,
      `Expected <= 10 SQL statements in /:id batch (down from 16), got ${profileBatch.length}`,
    );
    const knownFollowersQueries = profileBatch.filter((sql) =>
      sql.includes('FROM user_follows uf_me'),
    );
    assert.equal(
      knownFollowersQueries.length,
      1,
      'Expected knownFollowers 3-table join to run only once',
    );
  });

  it('EXPLAIN QUERY PLAN confirms merged knownFollowers avoids MULTI-INDEX OR and uses covering user_blocks indexes', async () => {
    const planRes = await db
      .prepare(`EXPLAIN QUERY PLAN ${KNOWN_FOLLOWERS_PREVIEW_QUERY}`)
      .bind(viewerId, targetId, viewerId, viewerId, targetId, targetId)
      .all<{ detail: string }>();

    const details = (planRes.results ?? []).map((r) => r.detail);
    assert.ok(details.length > 0, 'Expected EXPLAIN QUERY PLAN rows');
    assert.equal(
      details.some((d) => d.includes('MULTI-INDEX OR')),
      false,
      `Query plan must not use MULTI-INDEX OR:\n${details.join('\n')}`,
    );
    assert.equal(
      details.some((d) => d.includes('idx_users_status')),
      false,
      `Query plan should drive from uf_me instead of idx_users_status:\n${details.join('\n')}`,
    );
    const blockIndexProbes = details.filter(
      (d) =>
        d.includes('SEARCH ub USING COVERING INDEX') &&
        d.includes('user_blocks'),
    );
    assert.equal(
      blockIndexProbes.length,
      4,
      `Expected 4 covering index probes on user_blocks, got ${blockIndexProbes.length}:\n${details.join('\n')}`,
    );
  });
});
