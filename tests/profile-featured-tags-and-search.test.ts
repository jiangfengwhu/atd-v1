import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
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

interface FeaturedTagResponseItem {
  tag: string;
  postsCount: number;
  position: number;
  createdAt: string;
}

interface ProfileResponse {
  user: {
    id: string;
    postsCount: number;
    mediaCount: number;
    featuredTags: FeaturedTagResponseItem[];
    isBlockedByMe: boolean;
    hasBlockedMe: boolean;
  };
}

interface ActivityResponse {
  tab: string;
  items: Array<{ id: string; content: string; authorId?: string }>;
  total: number;
}

describe('Profile featured tags CRUD, visibility isolation, and in-profile search/tag filtering', () => {
  let disposeProxy: (() => Promise<void>) | null = null;
  let db: D1Database;

  const prefix = `pft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const userCreator = `${prefix}_creator`;
  const userFollower = `${prefix}_follower`;
  const userPending = `${prefix}_pending`;
  const userStranger = `${prefix}_stranger`;
  const userOther = `${prefix}_other`;
  const allUsers = [
    userCreator,
    userFollower,
    userPending,
    userStranger,
    userOther,
  ];

  const tokCreator = `${prefix}_tok_creator_1234567890`;
  const tokFollower = `${prefix}_tok_follower_1234567890`;
  const tokPending = `${prefix}_tok_pending_1234567890`;
  const tokStranger = `${prefix}_tok_stranger_1234567890`;

  const cookieCreator = `session_token=${tokCreator}`;
  const cookieFollower = `session_token=${tokFollower}`;
  const cookiePending = `session_token=${tokPending}`;
  const cookieStranger = `session_token=${tokStranger}`;

  const postPubPhoto = `${prefix}_post_pub_photo`;
  const postPubTech = `${prefix}_post_pub_tech`;
  const postFolPhoto = `${prefix}_post_fol_photo`;
  const postPubMuted = `${prefix}_post_pub_muted`;
  const postOtherAuthor = `${prefix}_post_other_author`;
  const allPosts = [
    postPubPhoto,
    postPubTech,
    postFolPhoto,
    postPubMuted,
    postOtherAuthor,
  ];

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve('wrangler.toml'),
      persist: { path: path.resolve('.wrangler/state/v3') },
    });
    disposeProxy = proxy.dispose;
    db = proxy.env.DB;

    const nowIso = new Date().toISOString();
    const futureIso = new Date(Date.now() + 3600_000).toISOString();

    for (const [id, nick, isPrivate] of [
      [userCreator, '创作者小王', 1],
      [userFollower, '已批准粉丝', 0],
      [userPending, '待审批访客', 0],
      [userStranger, '路人访客', 0],
      [userOther, '其他作者', 0],
    ] as const) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(id, `${id}@example.com`, nick, id, isPrivate, nowIso, nowIso)
        .run();
      await db
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', '', ?)`,
        )
        .bind(id, nowIso)
        .run();
    }

    for (const [token, uid] of [
      [tokCreator, userCreator],
      [tokFollower, userFollower],
      [tokPending, userPending],
      [tokStranger, userStranger],
    ] as const) {
      const hash = await sha256Hex(token);
      await db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(hash, uid, futureIso, nowIso)
        .run();
    }

    // Approved follower
    await db
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(userFollower, userCreator, nowIso)
      .run();

    // Pending follow request (private account, not yet approved)
    await db
      .prepare(
        `INSERT INTO follow_requests (requester_id, target_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(userPending, userCreator, nowIso)
      .run();

    // Seed posts with varied visibility, media, and tags
    const t1 = '2026-12-20T10:00:00.000Z';
    const t2 = '2026-12-21T10:00:00.000Z';
    const t3 = '2026-12-22T10:00:00.000Z';
    const t4 = '2026-12-23T10:00:00.000Z';
    const t5 = '2026-12-24T10:00:00.000Z';

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'public', ?, ?)`,
      )
      .bind(
        postPubPhoto,
        userCreator,
        '京都清晨街道胶片摄影记录 #摄影 #旅行',
        '/api/uploads/kyoto.png',
        JSON.stringify([{ url: '/api/uploads/kyoto.png', alt: '京都街道' }]),
        JSON.stringify(['摄影', '旅行']),
        t1,
        t1,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, 'public', ?, ?)`,
      )
      .bind(
        postPubTech,
        userCreator,
        'Cloudflare D1 与 TypeScript 性能优化心得 #TypeScript',
        JSON.stringify(['TypeScript']),
        t2,
        t2,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'followers', ?, ?)`,
      )
      .bind(
        postFolPhoto,
        userCreator,
        '仅关注者可见的胶片暗房摄影笔记 #摄影',
        '/api/uploads/darkroom.png',
        JSON.stringify([{ url: '/api/uploads/darkroom.png', alt: '暗房' }]),
        JSON.stringify(['摄影']),
        t3,
        t3,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, 'public', ?, ?)`,
      )
      .bind(
        postPubMuted,
        userCreator,
        '包含剧透关键词的摄影评测 #摄影',
        JSON.stringify(['摄影']),
        t4,
        t4,
      )
      .run();

    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, '', '[]', ?, 'public', ?, ?)`,
      )
      .bind(
        postOtherAuthor,
        userOther,
        '其他作者关于京都胶片的帖子 #摄影',
        JSON.stringify(['摄影']),
        t5,
        t5,
      )
      .run();

    // Repost by creator of other author's post (to verify unfiltered backward compatibility)
    await db
      .prepare(
        `INSERT INTO post_reposts (user_id, post_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(userCreator, postOtherAuthor, t5)
      .run();

    // Sync post_tags and user_tag_stats
    for (const [postId, authorId, tag, visibility, createdAt] of [
      [postPubPhoto, userCreator, '摄影', 'public', t1],
      [postPubPhoto, userCreator, '旅行', 'public', t1],
      [postPubTech, userCreator, 'TypeScript', 'public', t2],
      [postFolPhoto, userCreator, '摄影', 'followers', t3],
      [postPubMuted, userCreator, '摄影', 'public', t4],
      [postOtherAuthor, userOther, '摄影', 'public', t5],
    ] as const) {
      const publicUnlistedDelta = visibility === 'followers' ? 0 : 1;
      await db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(postId, tag, createdAt)
        .run();
      await db
        .prepare(
          `INSERT INTO user_tag_stats (author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at)
           VALUES (?, ?, ?, 1, ?)
           ON CONFLICT(author_id, tag) DO UPDATE SET
             public_unlisted_posts_count = user_tag_stats.public_unlisted_posts_count + excluded.public_unlisted_posts_count,
             total_posts_count = user_tag_stats.total_posts_count + 1,
             last_used_at = MAX(user_tag_stats.last_used_at, excluded.last_used_at)`,
        )
        .bind(authorId, tag, publicUnlistedDelta, createdAt)
        .run();
    }

    // Muted word for stranger: "剧透"
    await db
      .prepare(
        `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
         VALUES (?, ?, '剧透', 'both', 'all', 0, NULL, ?)`,
      )
      .bind(`${prefix}_mw_1`, userStranger, nowIso)
      .run();
  });

  after(async () => {
    try {
      for (const pid of allPosts) {
        await db
          .prepare('DELETE FROM post_tags WHERE post_id = ?')
          .bind(pid)
          .run();
        await db
          .prepare('DELETE FROM post_reposts WHERE post_id = ?')
          .bind(pid)
          .run();
        await db.prepare('DELETE FROM posts WHERE id = ?').bind(pid).run();
      }
      for (const uid of allUsers) {
        await db
          .prepare('DELETE FROM user_featured_tags WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM user_tag_stats WHERE author_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare(
            'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare(
            'DELETE FROM follow_requests WHERE requester_id = ? OR target_id = ?',
          )
          .bind(uid, uid)
          .run();
        await db
          .prepare('DELETE FROM sessions WHERE user_id = ?')
          .bind(uid)
          .run();
        await db
          .prepare('DELETE FROM user_profiles WHERE user_id = ?')
          .bind(uid)
          .run();
        await db.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
      }
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('enforces auth, validation, canonical casing, case-insensitive deduplication, ordering, suggestions, and 10-tag limit', async () => {
    // 1. Unauthenticated requests return 401
    const unauthRes = await app.request(
      '/api/users/me/featured-tags',
      { method: 'GET' },
      { DB: db },
    );
    assert.equal(unauthRes.status, 401);

    // 2. Suggestions return creator's historical tags sorted by count DESC
    const suggRes1 = await app.request(
      '/api/users/me/featured-tags/suggestions',
      { headers: { Cookie: cookieCreator } },
      { DB: db },
    );
    assert.equal(suggRes1.status, 200);
    const suggData1 = (await suggRes1.json()) as {
      suggestions: Array<{ tag: string; postsCount: number }>;
    };
    assert.equal(suggData1.suggestions[0]?.tag, '摄影');
    assert.equal(suggData1.suggestions[0]?.postsCount, 3);
    assert.ok(suggData1.suggestions.some((s) => s.tag === 'TypeScript'));

    // 3. Invalid tag inputs rejected with 400
    const invalidRes = await app.request(
      '/api/users/me/featured-tags',
      {
        method: 'POST',
        headers: {
          Cookie: cookieCreator,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tag: '#12345' }),
      },
      { DB: db },
    );
    assert.equal(invalidRes.status, 400);

    // 4. Add featured tag "摄影" and lowercase "#typescript" (resolves to canonical "TypeScript")
    const add1 = await app.request(
      '/api/users/me/featured-tags',
      {
        method: 'POST',
        headers: {
          Cookie: cookieCreator,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tag: '#摄影' }),
      },
      { DB: db },
    );
    assert.equal(add1.status, 201);
    const add1Data = (await add1.json()) as {
      ok: true;
      featuredTag: FeaturedTagResponseItem;
      featuredTags: FeaturedTagResponseItem[];
    };
    assert.equal(add1Data.featuredTag.tag, '摄影');
    assert.equal(add1Data.featuredTag.postsCount, 3);

    const add2 = await app.request(
      '/api/users/me/featured-tags',
      {
        method: 'POST',
        headers: {
          Cookie: cookieCreator,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tag: 'typescript' }),
      },
      { DB: db },
    );
    assert.equal(add2.status, 201);
    const add2Data = (await add2.json()) as {
      ok: true;
      featuredTag: FeaturedTagResponseItem;
      featuredTags: FeaturedTagResponseItem[];
    };
    assert.equal(add2Data.featuredTag.tag, 'TypeScript');
    assert.equal(add2Data.featuredTag.postsCount, 1);

    // 5. Case-insensitive duplicate returns 409
    const dupRes = await app.request(
      '/api/users/me/featured-tags',
      {
        method: 'POST',
        headers: {
          Cookie: cookieCreator,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tag: 'TYPESCRIPT' }),
      },
      { DB: db },
    );
    assert.equal(dupRes.status, 409);

    // 6. Suggestions now exclude already-featured tags
    const suggRes2 = await app.request(
      '/api/users/me/featured-tags/suggestions',
      { headers: { Cookie: cookieCreator } },
      { DB: db },
    );
    const suggData2 = (await suggRes2.json()) as {
      suggestions: Array<{ tag: string; postsCount: number }>;
    };
    assert.deepEqual(
      suggData2.suggestions.map((s) => s.tag),
      ['旅行'],
    );

    // 7. Reorder tags
    const reorderRes = await app.request(
      '/api/users/me/featured-tags/order',
      {
        method: 'PUT',
        headers: {
          Cookie: cookieCreator,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tags: ['TypeScript', '摄影'] }),
      },
      { DB: db },
    );
    assert.equal(reorderRes.status, 200);
    const reorderData = (await reorderRes.json()) as {
      featuredTags: FeaturedTagResponseItem[];
    };
    assert.deepEqual(
      reorderData.featuredTags.map((t) => t.tag),
      ['TypeScript', '摄影'],
    );

    // 8. Fill up to 10 tags and verify 11th is rejected with 400
    for (let i = 1; i <= 8; i++) {
      const r = await app.request(
        '/api/users/me/featured-tags',
        {
          method: 'POST',
          headers: {
            Cookie: cookieCreator,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ tag: `Topic_${i}` }),
        },
        { DB: db },
      );
      assert.equal(r.status, 201);
    }

    const overLimitRes = await app.request(
      '/api/users/me/featured-tags',
      {
        method: 'POST',
        headers: {
          Cookie: cookieCreator,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tag: 'Topic_11' }),
      },
      { DB: db },
    );
    assert.equal(overLimitRes.status, 400);

    // 9. Clean up extra 8 tags and verify deleting non-existent returns 404
    for (let i = 1; i <= 8; i++) {
      const del = await app.request(
        `/api/users/me/featured-tags/${encodeURIComponent(`topic_${i}`)}`,
        {
          method: 'DELETE',
          headers: { Cookie: cookieCreator },
        },
        { DB: db },
      );
      assert.equal(del.status, 200);
    }

    const delMissing = await app.request(
      '/api/users/me/featured-tags/DoesNotExist',
      {
        method: 'DELETE',
        headers: { Cookie: cookieCreator },
      },
      { DB: db },
    );
    assert.equal(delMissing.status, 404);
  });

  it('isolates featuredTags counts by post visibility, private approval status, and bidirectional blocks', async () => {
    // Creator sees all 3 "摄影" posts (2 public + 1 followers-only)
    const selfRes = await app.request(
      `/api/users/${userCreator}`,
      { headers: { Cookie: cookieCreator } },
      { DB: db },
    );
    assert.equal(selfRes.status, 200);
    const selfData = (await selfRes.json()) as ProfileResponse;
    assert.deepEqual(
      selfData.user.featuredTags.map((t) => [t.tag, t.postsCount]),
      [
        ['TypeScript', 1],
        ['摄影', 3],
      ],
    );

    // Approved follower also sees followers-only post in count
    const followerRes = await app.request(
      `/api/users/${userCreator}`,
      { headers: { Cookie: cookieFollower } },
      { DB: db },
    );
    const followerData = (await followerRes.json()) as ProfileResponse;
    assert.deepEqual(
      followerData.user.featuredTags.map((t) => [t.tag, t.postsCount]),
      [
        ['TypeScript', 1],
        ['摄影', 3],
      ],
    );

    // Pending private follow requester must NOT see followers-only post count
    const pendingRes = await app.request(
      `/api/users/${userCreator}`,
      { headers: { Cookie: cookiePending } },
      { DB: db },
    );
    const pendingData = (await pendingRes.json()) as ProfileResponse;
    assert.deepEqual(
      pendingData.user.featuredTags.map((t) => [t.tag, t.postsCount]),
      [
        ['TypeScript', 1],
        ['摄影', 2],
      ],
    );

    // Anonymous visitor sees only public posts
    const anonRes = await app.request(
      `/api/users/${userCreator}`,
      {},
      { DB: db },
    );
    const anonData = (await anonRes.json()) as ProfileResponse;
    assert.deepEqual(
      anonData.user.featuredTags.map((t) => [t.tag, t.postsCount]),
      [
        ['TypeScript', 1],
        ['摄影', 2],
      ],
    );

    // Bidirectional block: creator blocks stranger -> featuredTags returns []
    await db
      .prepare(
        `INSERT INTO user_blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(userCreator, userStranger, new Date().toISOString())
      .run();

    try {
      const blockedRes = await app.request(
        `/api/users/${userCreator}`,
        { headers: { Cookie: cookieStranger } },
        { DB: db },
      );
      const blockedData = (await blockedRes.json()) as ProfileResponse;
      assert.deepEqual(blockedData.user.featuredTags, []);
    } finally {
      await db
        .prepare(
          'DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
        )
        .bind(userCreator, userStranger)
        .run();
    }
  });

  it('filters posts and media by q and tag while enforcing author scope, visibility, muted words, and unfiltered compatibility', async () => {
    // 1. Unfiltered posts tab still includes repost (backward compatible)
    const unfilteredRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts`,
      { headers: { Cookie: cookieCreator } },
      { DB: db },
    );
    assert.equal(unfilteredRes.status, 200);
    const unfilteredData = (await unfilteredRes.json()) as ActivityResponse;
    assert.equal(unfilteredData.total, 5);
    assert.ok(unfilteredData.items.some((i) => i.id === postOtherAuthor));

    // 2. Tag filter on posts for creator (sees all 3 #摄影 posts, excludes other author's repost)
    const tagCreatorRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&tag=${encodeURIComponent('摄影')}`,
      { headers: { Cookie: cookieCreator } },
      { DB: db },
    );
    assert.equal(tagCreatorRes.status, 200);
    const tagCreatorData = (await tagCreatorRes.json()) as ActivityResponse;
    assert.equal(tagCreatorData.total, 3);
    assert.deepEqual(
      tagCreatorData.items.map((i) => i.id),
      [postPubMuted, postFolPhoto, postPubPhoto],
    );

    // 3. Pagination on filtered posts (limit=1&offset=1)
    const pagedRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&tag=${encodeURIComponent('摄影')}&limit=1&offset=1`,
      { headers: { Cookie: cookieCreator } },
      { DB: db },
    );
    const pagedData = (await pagedRes.json()) as ActivityResponse;
    assert.equal(pagedData.total, 3);
    assert.deepEqual(
      pagedData.items.map((i) => i.id),
      [postFolPhoto],
    );

    // 4. Combined q + tag filter on posts
    const comboRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&tag=${encodeURIComponent('摄影')}&q=${encodeURIComponent('胶片')}`,
      { headers: { Cookie: cookieFollower } },
      { DB: db },
    );
    const comboData = (await comboRes.json()) as ActivityResponse;
    assert.equal(comboData.total, 2);
    assert.deepEqual(
      comboData.items.map((i) => i.id),
      [postFolPhoto, postPubPhoto],
    );

    // 5. Pending private requester cannot see followers-only post in filtered posts or media
    const pendingPostsRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&tag=${encodeURIComponent('摄影')}&q=${encodeURIComponent('胶片')}`,
      { headers: { Cookie: cookiePending } },
      { DB: db },
    );
    const pendingPostsData = (await pendingPostsRes.json()) as ActivityResponse;
    assert.equal(pendingPostsData.total, 1);
    assert.deepEqual(
      pendingPostsData.items.map((i) => i.id),
      [postPubPhoto],
    );

    const pendingMediaRes = await app.request(
      `/api/users/${userCreator}/activity?tab=media&tag=${encodeURIComponent('摄影')}`,
      { headers: { Cookie: cookiePending } },
      { DB: db },
    );
    const pendingMediaData = (await pendingMediaRes.json()) as ActivityResponse;
    assert.equal(pendingMediaData.total, 1);
    assert.deepEqual(
      pendingMediaData.items.map((i) => i.id),
      [postPubPhoto],
    );

    // 6. Approved follower sees both media posts under #摄影, and keyword filter narrows to 1
    const followerMediaRes = await app.request(
      `/api/users/${userCreator}/activity?tab=media&tag=${encodeURIComponent('摄影')}&q=${encodeURIComponent('暗房')}`,
      { headers: { Cookie: cookieFollower } },
      { DB: db },
    );
    const followerMediaData =
      (await followerMediaRes.json()) as ActivityResponse;
    assert.equal(followerMediaData.total, 1);
    assert.deepEqual(
      followerMediaData.items.map((i) => i.id),
      [postFolPhoto],
    );

    // 7. Muted words respected for stranger ("剧透" post hidden even when matching #摄影)
    const strangerTagRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&tag=${encodeURIComponent('摄影')}`,
      { headers: { Cookie: cookieStranger } },
      { DB: db },
    );
    const strangerTagData = (await strangerTagRes.json()) as ActivityResponse;
    assert.equal(strangerTagData.total, 1);
    assert.deepEqual(
      strangerTagData.items.map((i) => i.id),
      [postPubPhoto],
    );

    // 8. Cross-author `from:` operator cannot widen scope to other users' posts
    const crossAuthorRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&q=${encodeURIComponent('from:其他作者 京都')}`,
      { headers: { Cookie: cookieStranger } },
      { DB: db },
    );
    const crossAuthorData = (await crossAuthorRes.json()) as ActivityResponse;
    assert.equal(crossAuthorData.total, 1);
    assert.deepEqual(
      crossAuthorData.items.map((i) => i.id),
      [postPubPhoto],
    );

    // 9. Too many keywords (> 8) rejected with 400 by parsePostSearchQuery
    const tooManyRes = await app.request(
      `/api/users/${userCreator}/activity?tab=posts&q=${encodeURIComponent('a b c d e f g h i')}`,
      {},
      { DB: db },
    );
    assert.equal(tooManyRes.status, 400);
  });
});
