import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildPostSeoDocument,
  buildUserSeoDocument,
} from '../src/lib/edge-seo';
import { authRoutes } from '../src/routes/auth';
import { seoRoutes } from '../src/routes/seo';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/', seoRoutes);

describe('Independent hide_collections & noindex privacy controls', () => {
  let disposeProxy: (() => Promise<void>) | undefined;
  let db: D1Database;

  const prefix = `priv_hc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ownerId = `${prefix}_owner`;
  const viewerId = `${prefix}_viewer`;
  const followedId = `${prefix}_followed`;
  const mutualFriendId = `${prefix}_mutual`;
  const postId = `${prefix}_post_1`;
  const packId = `${prefix}_pack_1`;

  const ownerToken = `${prefix}_owner_tok`;
  const viewerToken = `${prefix}_viewer_tok`;
  const nowIso = '2026-06-15T12:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';
  const origin = 'https://community.example.com';

  const allUserIds = [ownerId, viewerId, followedId, mutualFriendId];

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
      new Request(`${origin}${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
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
      { id: ownerId, nick: 'PrivacyOwner', postsCount: 1 },
      { id: viewerId, nick: 'PrivacyViewer', postsCount: 0 },
      { id: followedId, nick: 'FollowedTarget', postsCount: 0 },
      { id: mutualFriendId, nick: 'MutualFriend', postsCount: 0 },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, is_private, posts_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', 0, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          u.postsCount,
          nowIso,
          nowIso,
        )
        .run();
    }

    for (const [uid, tok] of [
      [ownerId, ownerToken],
      [viewerId, viewerToken],
    ] as const) {
      const tokenHash = await sha256Hex(tok);
      await db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(`sess_${uid}`, uid, tokenHash, futureExp, nowIso, nowIso)
        .run();
    }

    // Social graph:
    // owner -> followedId
    // mutualFriendId -> owner
    // viewer -> mutualFriendId (so mutualFriendId is a known follower of owner for viewer)
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
      )
      .bind(
        ownerId,
        followedId,
        nowIso,
        mutualFriendId,
        ownerId,
        nowIso,
        viewerId,
        mutualFriendId,
        nowIso,
      )
      .run();

    // Public post by owner
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', 'public', 0, 0, ?, ?)`,
      )
      .bind(
        postId,
        ownerId,
        '这是一条用于测试防收录开关的公开动态正文内容。',
        nowIso,
        nowIso,
      )
      .run();

    // Starter pack owned by owner with an active member
    await db
      .prepare(
        `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        packId,
        ownerId,
        '测试推荐关注包',
        '用于测试 noindex 排除',
        nowIso,
        nowIso,
      )
      .run();
    await db
      .prepare(
        `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
         VALUES (?, ?, ?)`,
      )
      .bind(packId, followedId, nowIso)
      .run();
  });

  after(async () => {
    try {
      if (db) {
        await db
          .prepare('DELETE FROM starter_pack_members WHERE pack_id = ?')
          .bind(packId)
          .run();
        await db
          .prepare('DELETE FROM starter_packs WHERE id = ?')
          .bind(packId)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
        const placeholders = allUserIds.map(() => '?').join(', ');
        await db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${placeholders}) OR following_id IN (${placeholders})`,
          )
          .bind(...allUserIds, ...allUserIds)
          .run();
        await db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`)
          .bind(...allUserIds)
          .run();
        await db
          .prepare(`DELETE FROM users WHERE id IN (${placeholders})`)
          .bind(...allUserIds)
          .run();
      }
    } finally {
      await disposeProxy?.();
    }
  });

  it('defaults hideCollections and noindex to false in GET /api/auth/me', async () => {
    const res = await req('/api/auth/me', { token: ownerToken });
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      authenticated: boolean;
      user: {
        isPrivate: boolean;
        hideCollections: boolean;
        noindex: boolean;
        postSubscriptionPolicy: string;
      };
    };
    assert.equal(data.authenticated, true);
    assert.equal(data.user.isPrivate, false);
    assert.equal(data.user.hideCollections, false);
    assert.equal(data.user.noindex, false);
    assert.equal(data.user.postSubscriptionPolicy, 'followers');
  });

  it('validates boolean params and updates hideCollections & noindex independently without clobbering isPrivate or postSubscriptionPolicy', async () => {
    const badHc = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { hideCollections: 'true' },
    });
    assert.equal(badHc.status, 400);

    const badNoindex = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { noindex: 1 },
    });
    assert.equal(badNoindex.status, 400);

    // Update postSubscriptionPolicy first to verify independence
    const policyRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { postSubscriptionPolicy: 'everyone' },
    });
    assert.equal(policyRes.status, 200);

    // Enable hideCollections only
    const hcRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { hideCollections: true },
    });
    assert.equal(hcRes.status, 200);
    const hcData = (await hcRes.json()) as {
      ok: boolean;
      isPrivate: boolean;
      hideCollections: boolean;
      noindex: boolean;
      postSubscriptionPolicy: string;
    };
    assert.equal(hcData.ok, true);
    assert.equal(hcData.isPrivate, false);
    assert.equal(hcData.hideCollections, true);
    assert.equal(hcData.noindex, false);
    assert.equal(hcData.postSubscriptionPolicy, 'everyone');

    // Enable noindex only
    const niRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { noindex: true },
    });
    assert.equal(niRes.status, 200);
    const niData = (await niRes.json()) as typeof hcData;
    assert.equal(niData.isPrivate, false);
    assert.equal(niData.hideCollections, true);
    assert.equal(niData.noindex, true);
    assert.equal(niData.postSubscriptionPolicy, 'everyone');

    // Toggle isPrivate on and off; hideCollections & noindex must persist
    const privOn = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { isPrivate: true },
    });
    assert.equal(privOn.status, 200);
    const privOff = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { isPrivate: false },
    });
    assert.equal(privOff.status, 200);
    const privOffData = (await privOff.json()) as typeof hcData;
    assert.equal(privOffData.isPrivate, false);
    assert.equal(privOffData.hideCollections, true);
    assert.equal(privOffData.noindex, true);
    assert.equal(privOffData.postSubscriptionPolicy, 'everyone');

    // Verify /api/auth/me reflects persisted values
    const meRes = await req('/api/auth/me', { token: ownerToken });
    const meData = (await meRes.json()) as {
      user: { hideCollections: boolean; noindex: boolean; isPrivate: boolean };
    };
    assert.equal(meData.user.hideCollections, true);
    assert.equal(meData.user.noindex, true);
    assert.equal(meData.user.isPrivate, false);
  });

  it('enforces hide_collections for non-self visitors across follows, known-followers, profile, and hover card while keeping self unrestricted', async () => {
    // Ensure hideCollections is true (set by previous test)
    // 1. Self access remains unrestricted
    const selfFollowingRes = await req('/api/users/me/follows?type=following', {
      token: ownerToken,
    });
    assert.equal(selfFollowingRes.status, 200);
    const selfFollowing = (await selfFollowingRes.json()) as {
      users: Array<{ id: string }>;
      total: number;
      hideCollections?: boolean;
    };
    assert.equal(selfFollowing.total, 1);
    assert.equal(selfFollowing.users[0]?.id, followedId);
    assert.equal(selfFollowing.hideCollections, undefined);

    const selfFollowersRes = await req(
      `/api/users/${ownerId}/follows?type=followers`,
      { token: ownerToken },
    );
    assert.equal(selfFollowersRes.status, 200);
    const selfFollowers = (await selfFollowersRes.json()) as {
      users: Array<{ id: string }>;
      total: number;
    };
    assert.equal(selfFollowers.total, 1);
    assert.equal(selfFollowers.users[0]?.id, mutualFriendId);

    // 2. Non-self authenticated visitor gets empty list + hideCollections: true
    const otherFollowingRes = await req(
      `/api/users/${ownerId}/follows?type=following`,
      { token: viewerToken },
    );
    assert.equal(otherFollowingRes.status, 200);
    const otherFollowing = (await otherFollowingRes.json()) as {
      users: unknown[];
      total: number;
      hideCollections?: boolean;
    };
    assert.deepEqual(otherFollowing.users, []);
    assert.equal(otherFollowing.total, 0);
    assert.equal(otherFollowing.hideCollections, true);

    const otherFollowersRes = await req(
      `/api/users/${ownerId}/follows?type=followers`,
      { token: viewerToken },
    );
    assert.equal(otherFollowersRes.status, 200);
    const otherFollowers =
      (await otherFollowersRes.json()) as typeof otherFollowing;
    assert.deepEqual(otherFollowers.users, []);
    assert.equal(otherFollowers.total, 0);
    assert.equal(otherFollowers.hideCollections, true);

    // 3. Unauthenticated visitor also gets empty list + hideCollections: true
    const anonFollowingRes = await req(
      `/api/users/${ownerId}/follows?type=following`,
    );
    assert.equal(anonFollowingRes.status, 200);
    const anonFollowing =
      (await anonFollowingRes.json()) as typeof otherFollowing;
    assert.deepEqual(anonFollowing.users, []);
    assert.equal(anonFollowing.total, 0);
    assert.equal(anonFollowing.hideCollections, true);

    // 4. Known-followers endpoint returns empty list + hideCollections: true
    const kfRes = await req(`/api/users/${ownerId}/known-followers`, {
      token: viewerToken,
    });
    assert.equal(kfRes.status, 200);
    const kfData = (await kfRes.json()) as {
      users: unknown[];
      total: number;
      hideCollections?: boolean;
    };
    assert.deepEqual(kfData.users, []);
    assert.equal(kfData.total, 0);
    assert.equal(kfData.hideCollections, true);

    // 5. GET /:id returns hideCollections: true and hides knownFollowers while keeping counts
    const profileRes = await req(`/api/users/${ownerId}`, {
      token: viewerToken,
    });
    assert.equal(profileRes.status, 200);
    const profileData = (await profileRes.json()) as {
      user: {
        hideCollections: boolean;
        knownFollowersCount: number;
        knownFollowers: unknown[];
        followingCount: number;
        followersCount: number;
      };
    };
    assert.equal(profileData.user.hideCollections, true);
    assert.equal(profileData.user.knownFollowersCount, 0);
    assert.deepEqual(profileData.user.knownFollowers, []);
    assert.equal(profileData.user.followingCount, 1);
    assert.equal(profileData.user.followersCount, 1);

    // 6. GET /:id/card also hides knownFollowers
    const cardRes = await req(`/api/users/${ownerId}/card`, {
      token: viewerToken,
    });
    assert.equal(cardRes.status, 200);
    const cardData = (await cardRes.json()) as {
      user: {
        hideCollections: boolean;
        knownFollowersCount: number;
        knownFollowers: unknown[];
      };
    };
    assert.equal(cardData.user.hideCollections, true);
    assert.equal(cardData.user.knownFollowersCount, 0);
    assert.deepEqual(cardData.user.knownFollowers, []);

    // 7. Turning hideCollections off restores visibility for non-self visitors
    const disableRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { hideCollections: false },
    });
    assert.equal(disableRes.status, 200);

    const restoredFollows = (await (
      await req(`/api/users/${ownerId}/follows?type=following`, {
        token: viewerToken,
      })
    ).json()) as { users: Array<{ id: string }>; total: number };
    assert.equal(restoredFollows.total, 1);
    assert.equal(restoredFollows.users[0]?.id, followedId);

    const restoredKf = (await (
      await req(`/api/users/${ownerId}/known-followers`, { token: viewerToken })
    ).json()) as { users: Array<{ id: string }>; total: number };
    assert.equal(restoredKf.total, 1);
    assert.equal(restoredKf.users[0]?.id, mutualFriendId);

    const restoredProfile = (await (
      await req(`/api/users/${ownerId}`, { token: viewerToken })
    ).json()) as {
      user: {
        hideCollections: boolean;
        knownFollowersCount: number;
        knownFollowers: Array<{ id: string }>;
      };
    };
    assert.equal(restoredProfile.user.hideCollections, false);
    assert.equal(restoredProfile.user.knownFollowersCount, 1);
    assert.equal(restoredProfile.user.knownFollowers[0]?.id, mutualFriendId);
  });

  it('excludes noindex users from sitemaps and emits NOINDEX_ROBOTS with PRIVATE_CACHE_CONTROL in edge SEO', async () => {
    // Ensure noindex is true (still true from earlier test)
    const [usersResNoindex, postsResNoindex, packsResNoindex] =
      await Promise.all([
        req('/sitemap-users-1.xml'),
        req('/sitemap-posts-1.xml'),
        req('/sitemap-starter-packs-1.xml'),
      ]);
    const [usersXmlNoindex, postsXmlNoindex, packsXmlNoindex] =
      await Promise.all([
        usersResNoindex.text(),
        postsResNoindex.text(),
        packsResNoindex.text(),
      ]);

    assert.equal(
      usersXmlNoindex.includes(`/users/${ownerId}`),
      false,
      'noindex user should be excluded from sitemap-users-1.xml',
    );
    assert.equal(
      postsXmlNoindex.includes(`/posts/${postId}`),
      false,
      'noindex user post should be excluded from sitemap-posts-1.xml',
    );
    assert.equal(
      packsXmlNoindex.includes(`/starter-packs/${packId}`),
      false,
      'noindex user starter pack should be excluded from sitemap-starter-packs-1.xml',
    );

    const userSeoNoindex = await buildUserSeoDocument(db, origin, ownerId);
    assert.equal(userSeoNoindex.robots, 'noindex, nofollow');
    assert.equal(userSeoNoindex.cacheControl, 'private, no-store');

    const postSeoNoindex = await buildPostSeoDocument(db, origin, postId);
    assert.equal(postSeoNoindex.robots, 'noindex, nofollow');
    assert.equal(postSeoNoindex.cacheControl, 'private, no-store');

    // Disable noindex and verify sitemaps + edge SEO return to indexable defaults
    const disableNoindexRes = await req('/api/users/me/privacy', {
      method: 'PUT',
      token: ownerToken,
      body: { noindex: false },
    });
    assert.equal(disableNoindexRes.status, 200);

    const [usersResIndexable, postsResIndexable, packsResIndexable] =
      await Promise.all([
        req('/sitemap-users-1.xml'),
        req('/sitemap-posts-1.xml'),
        req('/sitemap-starter-packs-1.xml'),
      ]);
    assert.equal(usersResIndexable.status, 200);
    assert.equal(postsResIndexable.status, 200);
    assert.equal(packsResIndexable.status, 200);
    const [usersXmlIndexable, postsXmlIndexable, packsXmlIndexable] =
      await Promise.all([
        usersResIndexable.text(),
        postsResIndexable.text(),
        packsResIndexable.text(),
      ]);

    assert.equal(
      usersXmlIndexable.includes(`/users/${ownerId}`),
      true,
      'indexable user should appear in sitemap-users-1.xml',
    );
    assert.equal(
      postsXmlIndexable.includes(`/posts/${postId}`),
      true,
      'indexable user post should appear in sitemap-posts-1.xml',
    );
    assert.equal(
      packsXmlIndexable.includes(`/starter-packs/${packId}`),
      true,
      'indexable user starter pack should appear in sitemap-starter-packs-1.xml',
    );

    const userSeoIndexable = await buildUserSeoDocument(db, origin, ownerId);
    assert.equal(userSeoIndexable.robots, undefined);
    assert.ok(userSeoIndexable.cacheControl.startsWith('public,'));

    const postSeoIndexable = await buildPostSeoDocument(db, origin, postId);
    assert.equal(postSeoIndexable.robots, undefined);
    assert.ok(postSeoIndexable.cacheControl.startsWith('public,'));
  });
});
