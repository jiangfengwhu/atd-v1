import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { postRoutes } from '../src/routes/posts';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);

interface InteractionUserDto {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial: boolean;
  officialBadge?: string;
  isPrivate: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  hasRequestedFollow: boolean;
  interactedAt: string;
}

interface QuoteItemDto {
  id: string;
  content: string;
  author: {
    id: string;
    nickname: string;
  };
  isDetached: boolean;
  quotedPost: {
    id: string;
    unavailable: boolean;
    detached?: boolean;
  } | null;
}

interface PaginatedDto<T> {
  items: T[];
  total: number;
  hasMore: boolean;
}

describe('Post interactions paginated read-only routes (likes, reposts, quotes)', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `pi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const authorId = `${prefix}_author`;
  const viewerId = `${prefix}_viewer`;
  const followerId = `${prefix}_follower`;
  const privateUserId = `${prefix}_private`;
  const mutualUserId = `${prefix}_mutual`;
  const blockedByViewerId = `${prefix}_blocked_by_viewer`;
  const blockerOfViewerId = `${prefix}_blocker_of_viewer`;
  const modListBlockedId = `${prefix}_modlist_blocked`;
  const modListId = `${prefix}_modlist`;

  const authorToken = `${prefix}_author_tok`;
  const viewerToken = `${prefix}_viewer_tok`;
  const followerToken = `${prefix}_follower_tok`;
  const blockedByAuthorViewerId = `${prefix}_blocked_by_author`;
  const blockedByAuthorToken = `${prefix}_blocked_by_author_tok`;

  const publicPostId = `${prefix}_post_public`;
  const followersPostId = `${prefix}_post_followers`;
  const quotePublic1Id = `${prefix}_quote_pub_1`;
  const quotePublic2Id = `${prefix}_quote_pub_2`;
  const quoteDetachedId = `${prefix}_quote_detached`;
  const quoteFollowersOnlyId = `${prefix}_quote_followers_only`;
  const quoteBlockedAuthorId = `${prefix}_quote_blocked_author`;

  const allUserIds = [
    authorId,
    viewerId,
    followerId,
    privateUserId,
    mutualUserId,
    blockedByViewerId,
    blockerOfViewerId,
    modListBlockedId,
    blockedByAuthorViewerId,
  ];

  const allPostIds = [
    publicPostId,
    followersPostId,
    quotePublic1Id,
    quotePublic2Id,
    quoteDetachedId,
    quoteFollowersOnlyId,
    quoteBlockedAuthorId,
  ];

  const futureExp = '2099-01-01T00:00:00.000Z';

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
      { DB: db } as AppEnv['Bindings'],
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: authorId, nick: 'PostAuthor', isPrivate: 0, bio: 'Author bio' },
      { id: viewerId, nick: 'ViewerUser', isPrivate: 0, bio: 'Viewer bio' },
      {
        id: followerId,
        nick: 'FollowerUser',
        isPrivate: 0,
        bio: 'Follower bio',
      },
      {
        id: privateUserId,
        nick: 'PrivateUser',
        isPrivate: 1,
        bio: 'Private bio',
      },
      { id: mutualUserId, nick: 'MutualUser', isPrivate: 0, bio: 'Mutual bio' },
      {
        id: blockedByViewerId,
        nick: 'BlockedByViewer',
        isPrivate: 0,
        bio: 'Blocked',
      },
      {
        id: blockerOfViewerId,
        nick: 'BlockerOfViewer',
        isPrivate: 0,
        bio: 'Blocker',
      },
      {
        id: modListBlockedId,
        nick: 'ModListBlocked',
        isPrivate: 0,
        bio: 'Mod blocked',
      },
      {
        id: blockedByAuthorViewerId,
        nick: 'BlockedByAuthor',
        isPrivate: 0,
        bio: 'Author blocked',
      },
    ];

    const createdBase = '2026-06-01T00:00:00.000Z';
    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.test`,
          u.nick,
          u.id,
          u.isPrivate,
          createdBase,
          createdBase,
        )
        .run();
      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, bio, avatar_url, updated_at)
           VALUES (?, ?, '', ?)`,
        )
        .bind(u.id, u.bio, createdBase)
        .run();
    }

    const sessions = [
      { id: `${prefix}_s1`, userId: authorId, token: authorToken },
      { id: `${prefix}_s2`, userId: viewerId, token: viewerToken },
      { id: `${prefix}_s3`, userId: followerId, token: followerToken },
      {
        id: `${prefix}_s4`,
        userId: blockedByAuthorViewerId,
        token: blockedByAuthorToken,
      },
    ];
    for (const s of sessions) {
      const hash = await sha256Hex(s.token);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(s.id, s.userId, hash, futureExp, createdBase)
        .run();
    }

    // Follow relationships:
    // - followerId follows authorId (so followerId can view followersPostId)
    // - viewerId follows mutualUserId, and mutualUserId follows viewerId
    // - followerId follows viewerId (followsYou = true for viewerId)
    // - viewerId has pending follow request to privateUserId
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, authorId, createdBase),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, mutualUserId, createdBase),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(mutualUserId, viewerId, createdBase),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followerId, viewerId, createdBase),
      db
        .prepare(
          'INSERT INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, privateUserId, createdBase),
    ]);

    // Blocks & moderation list:
    // - viewerId blocks blockedByViewerId
    // - blockerOfViewerId blocks viewerId
    // - authorId blocks blockedByAuthorViewerId
    // - viewerId subscribes to block-mode moderation list containing modListBlockedId
    await db.batch([
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, blockedByViewerId, createdBase),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockerOfViewerId, viewerId, createdBase),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(authorId, blockedByAuthorViewerId, createdBase),
      db
        .prepare(
          `INSERT INTO moderation_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, 'Test Block List', '', ?, ?)`,
        )
        .bind(modListId, authorId, createdBase, createdBase),
      db
        .prepare(
          `INSERT INTO moderation_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(modListId, modListBlockedId, createdBase),
      db
        .prepare(
          `INSERT INTO moderation_list_subscriptions (subscriber_id, list_id, action_mode, created_at, updated_at)
           VALUES (?, ?, 'block', ?, ?)`,
        )
        .bind(viewerId, modListId, createdBase, createdBase),
    ]);

    // Target posts: one public, one followers-only
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Public target post', '', '[]', 'public', 6, 0, '2026-06-01T01:00:00.000Z', '2026-06-01T01:00:00.000Z')`,
        )
        .bind(publicPostId, authorId),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Followers only target post', '', '[]', 'followers', 1, 0, '2026-06-01T01:05:00.000Z', '2026-06-01T01:05:00.000Z')`,
        )
        .bind(followersPostId, authorId),
    ]);

    // Likes on publicPostId (with distinct timestamps)
    await db.batch([
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, followerId, '2026-06-01T02:00:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, privateUserId, '2026-06-01T03:00:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, mutualUserId, '2026-06-01T04:00:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, blockedByViewerId, '2026-06-01T05:00:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, blockerOfViewerId, '2026-06-01T06:00:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, modListBlockedId, '2026-06-01T07:00:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(followersPostId, followerId, '2026-06-01T02:30:00.000Z'),
    ]);

    // Reposts on publicPostId
    await db.batch([
      db
        .prepare(
          'INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, followerId, '2026-06-01T02:10:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, mutualUserId, '2026-06-01T04:10:00.000Z'),
      db
        .prepare(
          'INSERT INTO post_reposts (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(publicPostId, blockedByViewerId, '2026-06-01T05:10:00.000Z'),
    ]);

    // Quoting posts referencing publicPostId
    await db.batch([
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'First public quote', '', '[]', ?, 'public', 0, 0, '2026-06-01T02:20:00.000Z', '2026-06-01T02:20:00.000Z')`,
        )
        .bind(quotePublic1Id, followerId, publicPostId),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Second public quote', '', '[]', ?, 'public', 0, 0, '2026-06-01T03:20:00.000Z', '2026-06-01T03:20:00.000Z')`,
        )
        .bind(quotePublic2Id, mutualUserId, publicPostId),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Detached quote', '', '[]', ?, 'public', 0, 0, '2026-06-01T04:20:00.000Z', '2026-06-01T04:20:00.000Z')`,
        )
        .bind(quoteDetachedId, privateUserId, publicPostId),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Followers only quote by private user', '', '[]', ?, 'followers', 0, 0, '2026-06-01T05:20:00.000Z', '2026-06-01T05:20:00.000Z')`,
        )
        .bind(quoteFollowersOnlyId, privateUserId, publicPostId),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Quote by blocked author', '', '[]', ?, 'public', 0, 0, '2026-06-01T06:20:00.000Z', '2026-06-01T06:20:00.000Z')`,
        )
        .bind(quoteBlockedAuthorId, blockedByViewerId, publicPostId),
      db
        .prepare(
          `INSERT INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at)
           VALUES (?, ?, ?, '2026-06-01T04:25:00.000Z')`,
        )
        .bind(publicPostId, quoteDetachedId, authorId),
    ]);
  });

  after(async () => {
    try {
      const postPlaceholders = allPostIds.map(() => '?').join(', ');
      const userPlaceholders = allUserIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM detached_quotes WHERE quoted_post_id IN (${postPlaceholders}) OR quoting_post_id IN (${postPlaceholders})`,
          )
          .bind(...allPostIds, ...allPostIds),
        db
          .prepare(
            `DELETE FROM post_likes WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...allPostIds),
        db
          .prepare(
            `DELETE FROM post_reposts WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...allPostIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${postPlaceholders})`)
          .bind(...allPostIds),
        db
          .prepare(
            'DELETE FROM moderation_list_subscriptions WHERE list_id = ?',
          )
          .bind(modListId),
        db
          .prepare('DELETE FROM moderation_list_members WHERE list_id = ?')
          .bind(modListId),
        db.prepare('DELETE FROM moderation_lists WHERE id = ?').bind(modListId),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${userPlaceholders}) OR blocked_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds, ...allUserIds),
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
            `DELETE FROM sessions WHERE user_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM user_profiles WHERE user_id IN (${userPlaceholders})`,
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

  it('has composite indexes from migration 0068_post_interaction_indexes.sql', async () => {
    const res = await db
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'index'
           AND name IN (
             'idx_post_likes_post_created',
             'idx_post_reposts_post_created',
             'idx_posts_quoted_post_created'
           )`,
      )
      .all<{ name: string }>();
    const names = new Set((res.results ?? []).map((r) => r.name));
    assert.equal(names.has('idx_post_likes_post_created'), true);
    assert.equal(names.has('idx_post_reposts_post_created'), true);
    assert.equal(names.has('idx_posts_quoted_post_created'), true);
  });

  it('rejects invalid pagination parameters with 400', async () => {
    for (const endpoint of ['likes', 'reposts', 'quotes']) {
      for (const qs of ['limit=0', 'limit=51', 'offset=-1', 'limit=abc']) {
        const res = await req(`/api/posts/${publicPostId}/${endpoint}?${qs}`);
        assert.equal(res.status, 400, `${endpoint}?${qs} should be 400`);
      }
    }
  });

  it('enforces followers visibility and bidirectional author block across all 3 routes', async () => {
    for (const endpoint of ['likes', 'reposts', 'quotes']) {
      // Non-existent post -> 404
      const missingRes = await req(`/api/posts/${prefix}_missing/${endpoint}`);
      assert.equal(missingRes.status, 404);

      // Followers-only post: guest -> 404, non-follower viewer -> 404
      const guestRes = await req(`/api/posts/${followersPostId}/${endpoint}`);
      assert.equal(guestRes.status, 404);

      const nonFollowerRes = await req(
        `/api/posts/${followersPostId}/${endpoint}`,
        { token: viewerToken },
      );
      assert.equal(nonFollowerRes.status, 404);

      // Followers-only post: follower -> 200, author -> 200
      const followerRes = await req(
        `/api/posts/${followersPostId}/${endpoint}`,
        { token: followerToken },
      );
      assert.equal(followerRes.status, 200);

      const authorRes = await req(`/api/posts/${followersPostId}/${endpoint}`, {
        token: authorToken,
      });
      assert.equal(authorRes.status, 200);

      // Bidirectional block between viewer and post author -> 404
      const blockedViewerRes = await req(
        `/api/posts/${publicPostId}/${endpoint}`,
        { token: blockedByAuthorToken },
      );
      assert.equal(blockedViewerRes.status, 404);
    }
  });

  it('GET /likes returns newest-first paginated users with safety filtering and relationship flags', async () => {
    // Guest sees all 6 public likers with relationship flags false
    const guestRes = await req(
      `/api/posts/${publicPostId}/likes?limit=2&offset=0`,
    );
    assert.equal(guestRes.status, 200);
    const guestBody =
      (await guestRes.json()) as PaginatedDto<InteractionUserDto>;
    assert.equal(guestBody.total, 6);
    assert.equal(guestBody.hasMore, true);
    assert.equal(guestBody.items.length, 2);
    assert.equal(guestBody.items[0]?.id, modListBlockedId);
    assert.equal(guestBody.items[0]?.isFollowing, false);
    assert.equal(guestBody.items[0]?.followsYou, false);
    assert.equal(guestBody.items[0]?.hasRequestedFollow, false);

    // Logged-in viewer excludes blockedByViewerId, blockerOfViewerId, and modListBlockedId
    const page1Res = await req(
      `/api/posts/${publicPostId}/likes?limit=2&offset=0`,
      {
        token: viewerToken,
      },
    );
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as PaginatedDto<InteractionUserDto>;
    assert.equal(page1.total, 3);
    assert.equal(page1.hasMore, true);
    assert.deepEqual(
      page1.items.map((u) => u.id),
      [mutualUserId, privateUserId],
    );

    // Mutual user: isFollowing=true, followsYou=true, hasRequestedFollow=false
    assert.equal(page1.items[0]?.isFollowing, true);
    assert.equal(page1.items[0]?.followsYou, true);
    assert.equal(page1.items[0]?.hasRequestedFollow, false);

    // Private user: isPrivate=true, isFollowing=false, hasRequestedFollow=true
    assert.equal(page1.items[1]?.isPrivate, true);
    assert.equal(page1.items[1]?.isFollowing, false);
    assert.equal(page1.items[1]?.hasRequestedFollow, true);

    // Second page
    const page2Res = await req(
      `/api/posts/${publicPostId}/likes?limit=2&offset=2`,
      {
        token: viewerToken,
      },
    );
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as PaginatedDto<InteractionUserDto>;
    assert.equal(page2.total, 3);
    assert.equal(page2.hasMore, false);
    assert.deepEqual(
      page2.items.map((u) => u.id),
      [followerId],
    );
    assert.equal(page2.items[0]?.isFollowing, false);
    assert.equal(page2.items[0]?.followsYou, true);
  });

  it('GET /reposts returns newest-first paginated users with block filtering', async () => {
    const res = await req(
      `/api/posts/${publicPostId}/reposts?limit=10&offset=0`,
      {
        token: viewerToken,
      },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as PaginatedDto<InteractionUserDto>;
    assert.equal(body.total, 2);
    assert.equal(body.hasMore, false);
    assert.deepEqual(
      body.items.map((u) => u.id),
      [mutualUserId, followerId],
    );
    assert.equal(body.items[0]?.isFollowing, true);
    assert.equal(body.items[1]?.followsYou, true);
  });

  it('GET /quotes filters detached, followers-only, and blocked quotes for viewers, while allowing original author to view & restore detached quotes', async () => {
    // Guest sees public non-detached quotes (excludes detached & followers-only)
    const guestRes = await req(
      `/api/posts/${publicPostId}/quotes?limit=10&offset=0`,
    );
    assert.equal(guestRes.status, 200);
    const guestBody = (await guestRes.json()) as PaginatedDto<QuoteItemDto>;
    assert.deepEqual(
      guestBody.items.map((q) => q.id),
      [quoteBlockedAuthorId, quotePublic2Id, quotePublic1Id],
    );
    assert.equal(guestBody.total, 3);

    // Logged-in viewer excludes blocked author, detached quote, and followers-only quote
    const viewerRes = await req(
      `/api/posts/${publicPostId}/quotes?limit=1&offset=0`,
      {
        token: viewerToken,
      },
    );
    assert.equal(viewerRes.status, 200);
    const viewerBody = (await viewerRes.json()) as PaginatedDto<QuoteItemDto>;
    assert.equal(viewerBody.total, 2);
    assert.equal(viewerBody.hasMore, true);
    assert.equal(viewerBody.items[0]?.id, quotePublic2Id);
    assert.equal(viewerBody.items[0]?.isDetached, false);

    // Original author sees detached quote with isDetached=true
    const authorRes = await req(
      `/api/posts/${publicPostId}/quotes?limit=10&offset=0`,
      {
        token: authorToken,
      },
    );
    assert.equal(authorRes.status, 200);
    const authorBody = (await authorRes.json()) as PaginatedDto<QuoteItemDto>;
    const detachedItem = authorBody.items.find((q) => q.id === quoteDetachedId);
    assert.ok(detachedItem, 'Original author should see detached quote');
    assert.equal(detachedItem.isDetached, true);

    // Original author restores detached quote -> now visible to viewer and isDetached=false
    const restoreRes = await req(
      `/api/posts/${publicPostId}/quotes/${quoteDetachedId}/detach`,
      { method: 'DELETE', token: authorToken },
    );
    assert.equal(restoreRes.status, 200);

    const viewerAfterRestoreRes = await req(
      `/api/posts/${publicPostId}/quotes?limit=10&offset=0`,
      { token: viewerToken },
    );
    assert.equal(viewerAfterRestoreRes.status, 200);
    const viewerAfterRestore =
      (await viewerAfterRestoreRes.json()) as PaginatedDto<QuoteItemDto>;
    assert.equal(
      viewerAfterRestore.items.some((q) => q.id === quoteDetachedId),
      true,
    );

    const authorAfterRestoreRes = await req(
      `/api/posts/${publicPostId}/quotes?limit=10&offset=0`,
      { token: authorToken },
    );
    const authorAfterRestore =
      (await authorAfterRestoreRes.json()) as PaginatedDto<QuoteItemDto>;
    const restoredItem = authorAfterRestore.items.find(
      (q) => q.id === quoteDetachedId,
    );
    assert.equal(restoredItem?.isDetached, false);
  });
});
