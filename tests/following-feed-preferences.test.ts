import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { authRoutes } from '../src/routes/auth';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/auth', authRoutes);
app.route('/api/users', userRoutes);
app.route('/api/posts', postRoutes);

describe('Following feed preferences & per-account hide reposts', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const runId = `ffp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const viewerId = `${runId}_viewer`;
  const authorAId = `${runId}_author_a`;
  const authorBId = `${runId}_author_b`;
  const outsiderId = `${runId}_outsider`;

  const viewerToken = `${runId}_tok_viewer`;
  const viewerCookie = `${USER_SESSION_COOKIE}=${viewerToken}`;

  const listId = `${runId}_list_1`;

  // Posts seeded for timeline tests
  const postOutsider1 = `${runId}_p_out_1`;
  const postOutsider2 = `${runId}_p_out_2`;
  const postAOrig1 = `${runId}_p_a_orig_1`;
  const postAOrig2 = `${runId}_p_a_orig_2`;
  const postAOrig3 = `${runId}_p_a_orig_3`;
  const postAQuote = `${runId}_p_a_quote`;
  const postAReply = `${runId}_p_a_reply`;
  const postBOrig1 = `${runId}_p_b_orig_1`;
  const postBOrig2 = `${runId}_p_b_orig_2`;

  const allUserIds = [viewerId, authorAId, authorBId, outsiderId];
  const allPostIds = [
    postOutsider1,
    postOutsider2,
    postAOrig1,
    postAOrig2,
    postAOrig3,
    postAQuote,
    postAReply,
    postBOrig1,
    postBOrig2,
  ];

  async function req(
    urlPath: string,
    init: RequestInit = {},
    cookie: string | null = viewerCookie,
  ) {
    const headers = new Headers(init.headers);
    if (cookie) {
      headers.set('Cookie', cookie);
    }
    return app.request(
      `http://localhost${urlPath}`,
      { ...init, headers },
      { DB: db },
    );
  }

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: {
        path: path.resolve(process.cwd(), '.wrangler/state/v3'),
      },
    });
    db = proxy.env.DB;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    const viewerHash = await sha256Hex(viewerToken);

    // Use distinct future-ish or recent timestamps in 2026-12-26 so they sort cleanly
    const ts = (sec: number) =>
      `2026-12-26T10:00:${String(sec).padStart(2, '0')}.000Z`;

    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          viewerId,
          `${viewerId}@example.com`,
          'ViewerUser',
          'vieweruser',
          'seed_v',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          authorAId,
          `${authorAId}@example.com`,
          'AuthorA',
          'authora',
          'seed_a',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          authorBId,
          `${authorBId}@example.com`,
          'AuthorB',
          'authorb',
          'seed_b',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(
          outsiderId,
          `${outsiderId}@example.com`,
          'OutsiderUser',
          'outsideruser',
          'seed_o',
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO sessions (id, user_id, token_hash, device_label, client_type, last_active_at, expires_at, created_at)
           VALUES (?, ?, ?, 'Test Device', 'desktop', ?, ?, ?)`,
        )
        .bind(`${runId}_sess_v`, viewerId, viewerHash, now, expiresAt, now),
      // Viewer follows AuthorA and AuthorB (not Outsider)
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, authorAId, ts(1)),
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(viewerId, authorBId, ts(2)),
      // Custom list containing AuthorA to verify list timeline is unaffected
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
           VALUES (?, ?, 'TestList', '', ?, ?)`,
        )
        .bind(listId, viewerId, now, now),
      db
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(listId, authorAId, now),
    ]);

    await db.batch([
      // Outsider posts (only visible in following via reposts)
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Outsider Post 1', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postOutsider1, outsiderId, ts(10), ts(10)),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'Outsider Post 2', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postOutsider2, outsiderId, ts(11), ts(11)),
      // AuthorA original posts
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorA Orig 1', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postAOrig1, authorAId, ts(20), ts(20)),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorA Orig 2', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postAOrig2, authorAId, ts(22), ts(22)),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorA Orig 3', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postAOrig3, authorAId, ts(24), ts(24)),
      // AuthorA quote post
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorA Quote', '', '[]', ?, 'public', 0, 0, ?, ?)`,
        )
        .bind(postAQuote, authorAId, postOutsider1, ts(26), ts(26)),
      // AuthorA reply post (parent_post_id IS NOT NULL)
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, thread_root_id, parent_post_id, thread_position, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorA Reply', '', '[]', ?, ?, 2, 'public', 0, 0, ?, ?)`,
        )
        .bind(postAReply, authorAId, postAOrig1, postAOrig1, ts(27), ts(27)),
      // AuthorB original posts
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorB Orig 1', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postBOrig1, authorBId, ts(28), ts(28)),
      db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'AuthorB Orig 2', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(postBOrig2, authorBId, ts(30), ts(30)),
      // Reposts: AuthorA reposts postOutsider1, AuthorB reposts postOutsider2
      db
        .prepare(
          `INSERT INTO post_reposts (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(authorAId, postOutsider1, ts(35)),
      db
        .prepare(
          `INSERT INTO post_reposts (user_id, post_id, created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(authorBId, postOutsider2, ts(36)),
    ]);
  });

  after(async () => {
    try {
      const userPlaceholders = allUserIds.map(() => '?').join(', ');
      const postPlaceholders = allPostIds.map(() => '?').join(', ');
      await db.batch([
        db
          .prepare(
            `DELETE FROM post_reposts WHERE post_id IN (${postPlaceholders})`,
          )
          .bind(...allPostIds),
        db
          .prepare('DELETE FROM user_list_members WHERE list_id = ?')
          .bind(listId),
        db.prepare('DELETE FROM user_lists WHERE id = ?').bind(listId),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${userPlaceholders}) OR following_id IN (${userPlaceholders})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${postPlaceholders})`)
          .bind(...allPostIds),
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
      await proxy.dispose();
    }
  });

  it('validates PUT /api/users/me/feed-preferences and exposes fields in /api/auth/me', async () => {
    // Unauthenticated -> 401
    const unauthRes = await req(
      '/api/users/me/feed-preferences',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ followingHideReposts: true }),
      },
      null,
    );
    assert.equal(unauthRes.status, 401);

    // Invalid payloads -> 400
    for (const bad of [
      {},
      { followingHideReposts: 'yes' },
      { followingHideReplies: 1 },
      { followingHideQuotes: null },
    ]) {
      const badRes = await req('/api/users/me/feed-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bad),
      });
      assert.equal(badRes.status, 400);
    }

    // Default /api/auth/me values are all false
    const meDefaultRes = await req('/api/auth/me');
    assert.equal(meDefaultRes.status, 200);
    const meDefault = (await meDefaultRes.json()) as {
      user: {
        followingHideReposts: boolean;
        followingHideReplies: boolean;
        followingHideQuotes: boolean;
      };
    };
    assert.equal(meDefault.user.followingHideReposts, false);
    assert.equal(meDefault.user.followingHideReplies, false);
    assert.equal(meDefault.user.followingHideQuotes, false);

    // Partial update preserves untouched fields
    const put1 = await req('/api/users/me/feed-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ followingHideQuotes: true }),
    });
    assert.equal(put1.status, 200);
    const put1Json = (await put1.json()) as {
      ok: boolean;
      followingHideReposts: boolean;
      followingHideReplies: boolean;
      followingHideQuotes: boolean;
    };
    assert.equal(put1Json.ok, true);
    assert.equal(put1Json.followingHideReposts, false);
    assert.equal(put1Json.followingHideReplies, false);
    assert.equal(put1Json.followingHideQuotes, true);

    // Verify /api/auth/me reflects persisted update
    const meAfter = (await (await req('/api/auth/me')).json()) as {
      user: {
        followingHideReposts: boolean;
        followingHideReplies: boolean;
        followingHideQuotes: boolean;
      };
    };
    assert.equal(meAfter.user.followingHideQuotes, true);

    // Reset back to false
    await req('/api/users/me/feed-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        followingHideReposts: false,
        followingHideReplies: false,
        followingHideQuotes: false,
      }),
    });
  });

  it('manages per-account hideReposts via PUT /:id/follow-preferences, GET /:id, and GET /me/hidden-repost-accounts', async () => {
    // Rejects unfollowed target with 404
    const notFollowedRes = await req(
      `/api/users/${outsiderId}/follow-preferences`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideReposts: true }),
      },
    );
    assert.equal(notFollowedRes.status, 404);

    // Rejects self with 400
    const selfRes = await req(`/api/users/${viewerId}/follow-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideReposts: true }),
    });
    assert.equal(selfRes.status, 400);

    // Hide reposts for AuthorA
    const hideRes = await req(`/api/users/${authorAId}/follow-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideReposts: true }),
    });
    assert.equal(hideRes.status, 200);
    const hideJson = (await hideRes.json()) as {
      ok: boolean;
      targetId: string;
      hideReposts: boolean;
    };
    assert.equal(hideJson.hideReposts, true);

    // GET /api/users/:id returns hideReposts: true
    const profileRes = await req(`/api/users/${authorAId}`);
    assert.equal(profileRes.status, 200);
    const profileJson = (await profileRes.json()) as {
      user: { isFollowing: boolean; hideReposts: boolean };
    };
    assert.equal(profileJson.user.isFollowing, true);
    assert.equal(profileJson.user.hideReposts, true);

    // GET /api/users/me/hidden-repost-accounts includes AuthorA
    const listRes = await req('/api/users/me/hidden-repost-accounts');
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      accounts: Array<{ id: string; nickname: string }>;
      total: number;
    };
    assert.equal(listJson.total, 1);
    assert.equal(listJson.accounts[0]?.id, authorAId);

    // Restore reposts for AuthorA
    const showRes = await req(`/api/users/${authorAId}/follow-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideReposts: false }),
    });
    assert.equal(showRes.status, 200);

    const listAfterRes = await req('/api/users/me/hidden-repost-accounts');
    const listAfterJson = (await listAfterRes.json()) as {
      accounts: Array<{ id: string }>;
      total: number;
    };
    assert.equal(listAfterJson.total, 0);
  });

  it('resets hide_reposts to 0 when unfollowing and re-following an account', async () => {
    // Enable hideReposts for AuthorB
    const hideRes = await req(`/api/users/${authorBId}/follow-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideReposts: true }),
    });
    assert.equal(hideRes.status, 200);

    // Unfollow AuthorB
    const unfollowRes = await req(`/api/users/${authorBId}/follow`, {
      method: 'POST',
    });
    assert.equal(unfollowRes.status, 200);
    const unfollowJson = (await unfollowRes.json()) as { following: boolean };
    assert.equal(unfollowJson.following, false);

    // Re-follow AuthorB
    const refollowRes = await req(`/api/users/${authorBId}/follow`, {
      method: 'POST',
    });
    assert.equal(refollowRes.status, 200);
    const refollowJson = (await refollowRes.json()) as { following: boolean };
    assert.equal(refollowJson.following, true);

    // Verify hideReposts is reset to false
    const profileRes = await req(`/api/users/${authorBId}`);
    const profileJson = (await profileRes.json()) as {
      user: { isFollowing: boolean; hideReposts: boolean };
    };
    assert.equal(profileJson.user.isFollowing, true);
    assert.equal(profileJson.user.hideReposts, false);
  });

  it('filters following feed accurately across bounded and unbounded CTEs, pagination, and leaves other feeds unaffected', async () => {
    // Helper to fetch IDs from following feed (both bounded and unbounded via since=)
    const fetchFollowingIds = async (extraQuery = '') => {
      const res = await req(
        `/api/posts?sort=following&limit=20${extraQuery ? `&${extraQuery}` : ''}`,
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        posts: Array<{ id: string }>;
        hasMore: boolean;
      };
      return data;
    };

    // 1. Default (followingHideReplies=false): includes AuthorA & AuthorB originals, quote, reply, and both reposts (postOutsider1, postOutsider2)
    for (const mode of ['', 'since=2026-12-26']) {
      const data = await fetchFollowingIds(mode);
      const ids = new Set(data.posts.map((p) => p.id));
      assert.ok(ids.has(postAOrig1));
      assert.ok(ids.has(postAQuote));
      assert.ok(ids.has(postBOrig1));
      assert.ok(ids.has(postOutsider1), `expected AuthorA repost (${mode})`);
      assert.ok(ids.has(postOutsider2), `expected AuthorB repost (${mode})`);
      assert.ok(
        ids.has(postAReply),
        `expected AuthorA reply when followingHideReplies=false (${mode})`,
      );
    }

    // 2. Per-account hideReposts on AuthorA: hides postOutsider1, keeps postAOrig1 and postOutsider2
    await req(`/api/users/${authorAId}/follow-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideReposts: true }),
    });
    for (const mode of ['', 'since=2026-12-26']) {
      const data = await fetchFollowingIds(mode);
      const ids = new Set(data.posts.map((p) => p.id));
      assert.ok(ids.has(postAOrig1), `AuthorA original kept (${mode})`);
      assert.ok(!ids.has(postOutsider1), `AuthorA repost hidden (${mode})`);
      assert.ok(ids.has(postOutsider2), `AuthorB repost kept (${mode})`);
    }
    // Reset AuthorA hideReposts
    await req(`/api/users/${authorAId}/follow-preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hideReposts: false }),
    });

    // 3. Global followingHideReposts = true: hides both postOutsider1 and postOutsider2
    await req('/api/users/me/feed-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        followingHideReposts: true,
        followingHideReplies: false,
        followingHideQuotes: false,
      }),
    });
    for (const mode of ['', 'since=2026-12-26']) {
      const data = await fetchFollowingIds(mode);
      const ids = new Set(data.posts.map((p) => p.id));
      assert.ok(ids.has(postAOrig1));
      assert.ok(ids.has(postAQuote));
      assert.ok(
        ids.has(postAReply),
        `reply still visible when followingHideReplies=false (${mode})`,
      );
      assert.ok(!ids.has(postOutsider1), `global hide reposts (${mode})`);
      assert.ok(!ids.has(postOutsider2), `global hide reposts (${mode})`);
    }

    // 4. Global followingHideQuotes = true + followingHideReplies = true + followingHideReposts = true
    await req('/api/users/me/feed-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        followingHideReposts: true,
        followingHideReplies: true,
        followingHideQuotes: true,
      }),
    });
    for (const mode of ['', 'since=2026-12-26']) {
      const data = await fetchFollowingIds(mode);
      const ids = data.posts.map((p) => p.id);
      assert.ok(!ids.includes(postOutsider1));
      assert.ok(!ids.includes(postOutsider2));
      assert.ok(!ids.includes(postAQuote), `quote post hidden (${mode})`);
      assert.ok(!ids.includes(postAReply), `reply post hidden (${mode})`);
      // Expected exactly 5 original posts: postBOrig2, postBOrig1, postAOrig3, postAOrig2, postAOrig1
      assert.deepEqual(ids, [
        postBOrig2,
        postBOrig1,
        postAOrig3,
        postAOrig2,
        postAOrig1,
      ]);
    }

    // 5. Verify pagination accuracy (limit=2 across pages 0, 2, 4) with all 3 filters active
    const page1 = (await (
      await req('/api/posts?sort=following&limit=2&offset=0')
    ).json()) as { posts: Array<{ id: string }>; hasMore: boolean };
    const page2 = (await (
      await req('/api/posts?sort=following&limit=2&offset=2')
    ).json()) as { posts: Array<{ id: string }>; hasMore: boolean };
    const page3 = (await (
      await req('/api/posts?sort=following&limit=2&offset=4')
    ).json()) as { posts: Array<{ id: string }>; hasMore: boolean };

    assert.equal(page1.posts.length, 2);
    assert.equal(page1.hasMore, true);
    assert.equal(page2.posts.length, 2);
    assert.equal(page2.hasMore, true);
    assert.equal(page3.posts.length, 1);
    assert.equal(page3.hasMore, false);

    const combinedIds = [
      ...page1.posts.map((p) => p.id),
      ...page2.posts.map((p) => p.id),
      ...page3.posts.map((p) => p.id),
    ];
    assert.deepEqual(combinedIds, [
      postBOrig2,
      postBOrig1,
      postAOrig3,
      postAOrig2,
      postAOrig1,
    ]);

    // 6. Verify other timelines (latest, custom list) are NOT affected by following feed preferences
    const latestRes = await req(
      '/api/posts?sort=latest&limit=30&since=2026-12-26',
    );
    assert.equal(latestRes.status, 200);
    const latestJson = (await latestRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(
      latestJson.posts.some((p) => p.id === postAQuote),
      'latest feed should still include quote posts',
    );

    const listRes = await req(
      `/api/posts?listId=${encodeURIComponent(listId)}&limit=20`,
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      posts: Array<{ id: string }>;
    };
    const listIds = new Set(listJson.posts.map((p) => p.id));
    assert.ok(
      listIds.has(postAQuote),
      'custom list feed should still include quote posts',
    );
    assert.ok(
      listIds.has(postOutsider1),
      'custom list feed should still include reposts',
    );
    assert.ok(
      listIds.has(postAReply),
      'custom list feed with default replies_policy=list should include replies to list members regardless of followingHideReplies',
    );

    // 7. Reset followingHideReplies=false and verify latest/hot feeds still exclude replies while list follows replies_policy
    await req('/api/users/me/feed-preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        followingHideReposts: false,
        followingHideReplies: false,
        followingHideQuotes: false,
      }),
    });

    const latestAfterResetRes = await req(
      '/api/posts?sort=latest&limit=30&since=2026-12-26',
    );
    assert.equal(latestAfterResetRes.status, 200);
    const latestAfterResetJson = (await latestAfterResetRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(
      !latestAfterResetJson.posts.some((p) => p.id === postAReply),
      'latest feed should never leak replies when followingHideReplies=false',
    );

    const hotAfterResetRes = await req(
      '/api/posts?sort=hot&limit=30&since=2026-12-26',
    );
    assert.equal(hotAfterResetRes.status, 200);
    const hotAfterResetJson = (await hotAfterResetRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(
      !hotAfterResetJson.posts.some((p) => p.id === postAReply),
      'hot feed should never leak replies when followingHideReplies=false',
    );

    const listAfterResetRes = await req(
      `/api/posts?listId=${encodeURIComponent(listId)}&limit=20`,
    );
    assert.equal(listAfterResetRes.status, 200);
    const listAfterResetJson = (await listAfterResetRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.ok(
      listAfterResetJson.posts.some((p) => p.id === postAReply),
      'custom list feed with default replies_policy=list should include replies to list members',
    );
  });
});
