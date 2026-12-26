import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import { buildHiddenPostFilter } from '../src/lib/safety';
import { postRoutes } from '../src/routes/posts';
import { safetyRoutes } from '../src/routes/safety';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.route('/api/posts', postRoutes);
app.route('/api/safety', safetyRoutes);

describe('Per-user hidden posts backend API and feed filtering', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  const prefix = `hp_${Date.now()}`;
  const viewerId = `${prefix}_viewer`;
  const authorId = `${prefix}_author`;
  const blockedId = `${prefix}_blocked`;
  const privateAuthorId = `${prefix}_private`;
  const otherViewerId = `${prefix}_other`;

  const viewerToken = `${prefix}_viewer_tok`;
  const otherViewerToken = `${prefix}_other_tok`;

  const listId = `${prefix}_list`;
  const uniqueKeyword = `hpkw${Date.now()}`;

  const ownPostId = `${prefix}_own_post`;
  const post1Id = `${prefix}_post_1`;
  const post2Id = `${prefix}_post_2`;
  const cwPostId = `${prefix}_post_cw`;
  const followersOnlyPostId = `${prefix}_followers_only`;
  const blockedPostId = `${prefix}_blocked_post`;

  const now = '2026-12-26T12:00:00.000Z';
  const futureExp = '2099-01-01T00:00:00.000Z';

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
      { DB: db },
    );
  }

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const users = [
      { id: viewerId, nick: `Viewer_${prefix.slice(-5)}`, token: viewerToken },
      { id: authorId, nick: `Author_${prefix.slice(-5)}`, token: null },
      { id: blockedId, nick: `Blocked_${prefix.slice(-5)}`, token: null },
      {
        id: privateAuthorId,
        nick: `Private_${prefix.slice(-5)}`,
        token: null,
      },
      {
        id: otherViewerId,
        nick: `Other_${prefix.slice(-5)}`,
        token: otherViewerToken,
      },
    ];

    for (const u of users) {
      await db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          u.id,
          `${u.id}@example.com`,
          u.nick,
          u.nick.toLowerCase(),
          `seed_${u.id}`,
          now,
          now,
        )
        .run();

      if (u.token) {
        const tokenHash = await sha256Hex(u.token);
        await db
          .prepare(
            `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(tokenHash, u.id, futureExp, now)
          .run();
      }
    }

    // Viewer follows authorId and creates a custom list containing authorId
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerId, authorId, now)
      .run();

    await db
      .prepare(
        `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, ?)`,
      )
      .bind(listId, viewerId, 'Hide Test List', now, now)
      .run();

    await db
      .prepare(
        'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
      )
      .bind(listId, authorId, now)
      .run();

    // Viewer blocks blockedId
    await db
      .prepare(
        'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerId, blockedId, now)
      .run();

    const posts = [
      {
        id: ownPostId,
        authorId: viewerId,
        content: `My own post ${uniqueKeyword}`,
        visibility: 'public',
        cw: '',
        sensitive: 0,
        createdAt: '2026-12-26T11:00:00.000Z',
      },
      {
        id: post1Id,
        authorId,
        content: `Author post one ${uniqueKeyword}`,
        visibility: 'public',
        cw: '',
        sensitive: 0,
        createdAt: '2026-12-26T11:10:00.000Z',
      },
      {
        id: post2Id,
        authorId,
        content: `Author post two ${uniqueKeyword}`,
        visibility: 'public',
        cw: '',
        sensitive: 0,
        createdAt: '2026-12-26T11:20:00.000Z',
      },
      {
        id: cwPostId,
        authorId,
        content: `Sensitive secret spoiler ${uniqueKeyword}`,
        visibility: 'public',
        cw: '剧透预警',
        sensitive: 1,
        createdAt: '2026-12-26T11:30:00.000Z',
      },
      {
        id: followersOnlyPostId,
        authorId: privateAuthorId,
        content: `Followers only post ${uniqueKeyword}`,
        visibility: 'followers',
        cw: '',
        sensitive: 0,
        createdAt: '2026-12-26T11:40:00.000Z',
      },
      {
        id: blockedPostId,
        authorId: blockedId,
        content: `Blocked author post ${uniqueKeyword}`,
        visibility: 'public',
        cw: '',
        sensitive: 0,
        createdAt: '2026-12-26T11:50:00.000Z',
      },
    ];

    for (const p of posts) {
      await db
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, content_warning, is_sensitive, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', ?, ?, ?, ?, ?)`,
        )
        .bind(
          p.id,
          p.authorId,
          p.content,
          p.cw,
          p.sensitive,
          p.visibility,
          p.createdAt,
          p.createdAt,
        )
        .run();
    }
  });

  after(async () => {
    await db
      .prepare('DELETE FROM user_hidden_posts WHERE user_id IN (?, ?)')
      .bind(viewerId, otherViewerId)
      .run();
    await db
      .prepare('DELETE FROM user_list_members WHERE list_id = ?')
      .bind(listId)
      .run();
    await db.prepare('DELETE FROM user_lists WHERE id = ?').bind(listId).run();
    await db
      .prepare('DELETE FROM user_follows WHERE follower_id = ?')
      .bind(viewerId)
      .run();
    await db
      .prepare('DELETE FROM user_blocks WHERE blocker_id = ?')
      .bind(viewerId)
      .run();
    await db
      .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?, ?, ?)')
      .bind(
        ownPostId,
        post1Id,
        post2Id,
        cwPostId,
        followersOnlyPostId,
        blockedPostId,
      )
      .run();
    await db
      .prepare('DELETE FROM sessions WHERE user_id IN (?, ?)')
      .bind(viewerId, otherViewerId)
      .run();
    await db
      .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?, ?)')
      .bind(viewerId, authorId, blockedId, privateAuthorId, otherViewerId)
      .run();
    await disposeProxy();
  });

  it('builds an index-backed NOT EXISTS clause via buildHiddenPostFilter', () => {
    const filter = buildHiddenPostFilter('p.id', 'user-123');
    assert.deepEqual(filter.params, ['user-123']);
    assert.equal(filter.clauses.length, 1);
    assert.ok(filter.clauses[0]?.includes('NOT EXISTS'));
    assert.ok(filter.clauses[0]?.includes('user_hidden_posts'));
    assert.ok(filter.clauses[0]?.includes('uhp.user_id = ?'));
    assert.ok(filter.clauses[0]?.includes('uhp.post_id = p.id'));
  });

  it('enforces auth, accessibility, own-post 400 guard, and idempotency on POST/DELETE /api/posts/:id/hide', async () => {
    // Unauthenticated
    const unauthHide = await req(`/api/posts/${post1Id}/hide`, {
      method: 'POST',
    });
    assert.equal(unauthHide.status, 401);

    const unauthUnhide = await req(`/api/posts/${post1Id}/hide`, {
      method: 'DELETE',
    });
    assert.equal(unauthUnhide.status, 401);

    // Nonexistent post
    const missingRes = await req('/api/posts/nonexistent_post_id/hide', {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(missingRes.status, 404);

    // Followers-only inaccessible post
    const followersOnlyRes = await req(
      `/api/posts/${followersOnlyPostId}/hide`,
      {
        method: 'POST',
        token: viewerToken,
      },
    );
    assert.equal(followersOnlyRes.status, 404);

    // Blocked author's post
    const blockedRes = await req(`/api/posts/${blockedPostId}/hide`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(blockedRes.status, 404);

    // Own post returns 400
    const ownRes = await req(`/api/posts/${ownPostId}/hide`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(ownRes.status, 400);
    const ownData = (await ownRes.json()) as { error: string };
    assert.ok(ownData.error.includes('不能隐藏自己'));

    // Hide other user's post
    const hideRes1 = await req(`/api/posts/${post1Id}/hide`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(hideRes1.status, 200);
    const hideData1 = (await hideRes1.json()) as {
      ok: boolean;
      postId: string;
      isHiddenByMe: boolean;
    };
    assert.equal(hideData1.ok, true);
    assert.equal(hideData1.postId, post1Id);
    assert.equal(hideData1.isHiddenByMe, true);

    // Repeat hide is idempotent
    const hideRes2 = await req(`/api/posts/${post1Id}/hide`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(hideRes2.status, 200);

    const rowCount = await db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_hidden_posts WHERE user_id = ? AND post_id = ?',
      )
      .bind(viewerId, post1Id)
      .first<{ cnt: number }>();
    assert.equal(Number(rowCount?.cnt ?? 0), 1);
  });

  it('filters hidden posts from discover, following, list, and search feeds while keeping direct detail accessible', async () => {
    // post1Id is hidden for viewerId from previous test
    // 1. Search feed (also tests total / hasMore accuracy)
    const viewerSearchRes = await req(
      `/api/posts?q=${encodeURIComponent(uniqueKeyword)}&limit=10&offset=0`,
      { token: viewerToken },
    );
    assert.equal(viewerSearchRes.status, 200);
    const viewerSearch = (await viewerSearchRes.json()) as {
      posts: Array<{ id: string }>;
      total: number;
      hasMore: boolean;
    };
    const viewerSearchIds = viewerSearch.posts.map((p) => p.id);
    assert.equal(viewerSearchIds.includes(post1Id), false);
    assert.equal(viewerSearchIds.includes(post2Id), true);
    assert.equal(viewerSearchIds.includes(ownPostId), true);
    assert.equal(viewerSearch.total, viewerSearch.posts.length);
    assert.equal(viewerSearch.hasMore, false);

    // Other logged-in user and unauthenticated user still see post1Id
    const otherSearchRes = await req(
      `/api/posts?q=${encodeURIComponent(uniqueKeyword)}&limit=10&offset=0`,
      { token: otherViewerToken },
    );
    const otherSearch = (await otherSearchRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(
      otherSearch.posts.some((p) => p.id === post1Id),
      true,
    );

    const anonSearchRes = await req(
      `/api/posts?q=${encodeURIComponent(uniqueKeyword)}&limit=10&offset=0`,
    );
    const anonSearch = (await anonSearchRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(
      anonSearch.posts.some((p) => p.id === post1Id),
      true,
    );

    // 2. Following feed (bounded CTE path)
    const followingRes = await req('/api/posts?sort=following&limit=20', {
      token: viewerToken,
    });
    assert.equal(followingRes.status, 200);
    const followingData = (await followingRes.json()) as {
      posts: Array<{ id: string }>;
    };
    const followingIds = followingData.posts.map((p) => p.id);
    assert.equal(followingIds.includes(post1Id), false);
    assert.equal(followingIds.includes(post2Id), true);

    // 3. List feed (bounded CTE path)
    const listRes = await req(
      `/api/posts?listId=${encodeURIComponent(listId)}&limit=20`,
      { token: viewerToken },
    );
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as {
      posts: Array<{ id: string }>;
    };
    const listIds = listData.posts.map((p) => p.id);
    assert.equal(listIds.includes(post1Id), false);
    assert.equal(listIds.includes(post2Id), true);

    // 4. Direct post detail is NOT blocked by 404 and returns isHiddenByMe: true
    const detailRes = await req(`/api/posts/${post1Id}`, {
      token: viewerToken,
    });
    assert.equal(detailRes.status, 200);
    const detailData = (await detailRes.json()) as {
      post: { id: string; isHiddenByMe?: boolean };
    };
    assert.equal(detailData.post.id, post1Id);
    assert.equal(detailData.post.isHiddenByMe, true);

    const anonDetailRes = await req(`/api/posts/${post1Id}`);
    assert.equal(anonDetailRes.status, 200);
    const anonDetailData = (await anonDetailRes.json()) as {
      post: { id: string; isHiddenByMe?: boolean };
    };
    assert.equal(anonDetailData.post.isHiddenByMe, undefined);
  });

  it('paginates GET /api/safety/hidden-posts with protected content projection and unhides via DELETE', async () => {
    // Unauth returns 401
    const unauthRes = await req('/api/safety/hidden-posts');
    assert.equal(unauthRes.status, 401);

    // Invalid pagination params return 400
    const badLimitRes = await req('/api/safety/hidden-posts?limit=0', {
      token: viewerToken,
    });
    assert.equal(badLimitRes.status, 400);

    const badOffsetRes = await req('/api/safety/hidden-posts?offset=-1', {
      token: viewerToken,
    });
    assert.equal(badOffsetRes.status, 400);

    // Hide cwPostId with a newer timestamp so ordering is deterministic
    await db
      .prepare(
        'UPDATE user_hidden_posts SET created_at = ? WHERE user_id = ? AND post_id = ?',
      )
      .bind('2026-12-26T12:00:00.000Z', viewerId, post1Id)
      .run();

    const hideCwRes = await req(`/api/posts/${cwPostId}/hide`, {
      method: 'POST',
      token: viewerToken,
    });
    assert.equal(hideCwRes.status, 200);
    await db
      .prepare(
        'UPDATE user_hidden_posts SET created_at = ? WHERE user_id = ? AND post_id = ?',
      )
      .bind('2026-12-26T12:05:00.000Z', viewerId, cwPostId)
      .run();

    // Page 1 (limit=1, offset=0) -> should return cwPostId first with protected projection
    const page1Res = await req('/api/safety/hidden-posts?limit=1&offset=0', {
      token: viewerToken,
    });
    assert.equal(page1Res.status, 200);
    const page1 = (await page1Res.json()) as {
      posts: Array<{
        postId: string;
        contentPreview: string;
        contentWarning?: string;
        isSensitive?: boolean;
        author: { id: string; nickname: string };
      }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page1.total, 2);
    assert.equal(page1.hasMore, true);
    assert.equal(page1.posts.length, 1);
    assert.equal(page1.posts[0]?.postId, cwPostId);
    assert.equal(page1.posts[0]?.contentWarning, '剧透预警');
    assert.equal(page1.posts[0]?.isSensitive, true);
    assert.equal(
      page1.posts[0]?.contentPreview.includes('secret spoiler'),
      false,
    );

    // Page 2 (limit=1, offset=1) -> should return post1Id
    const page2Res = await req('/api/safety/hidden-posts?limit=1&offset=1', {
      token: viewerToken,
    });
    assert.equal(page2Res.status, 200);
    const page2 = (await page2Res.json()) as {
      posts: Array<{ postId: string; contentPreview: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(page2.total, 2);
    assert.equal(page2.hasMore, false);
    assert.equal(page2.posts.length, 1);
    assert.equal(page2.posts[0]?.postId, post1Id);
    assert.ok(page2.posts[0]?.contentPreview.includes('Author post one'));

    // Unhide post1Id
    const unhideRes = await req(`/api/posts/${post1Id}/hide`, {
      method: 'DELETE',
      token: viewerToken,
    });
    assert.equal(unhideRes.status, 200);
    const unhideData = (await unhideRes.json()) as {
      ok: boolean;
      postId: string;
      isHiddenByMe: boolean;
    };
    assert.equal(unhideData.ok, true);
    assert.equal(unhideData.isHiddenByMe, false);

    // post1Id reappears in search and detail no longer marks isHiddenByMe
    const searchAfterRes = await req(
      `/api/posts?q=${encodeURIComponent(uniqueKeyword)}&limit=10`,
      { token: viewerToken },
    );
    const searchAfter = (await searchAfterRes.json()) as {
      posts: Array<{ id: string }>;
    };
    assert.equal(
      searchAfter.posts.some((p) => p.id === post1Id),
      true,
    );

    const detailAfterRes = await req(`/api/posts/${post1Id}`, {
      token: viewerToken,
    });
    const detailAfter = (await detailAfterRes.json()) as {
      post: { isHiddenByMe?: boolean };
    };
    assert.equal(detailAfter.post.isHiddenByMe, undefined);

    // Hidden list total drops to 1
    const afterListRes = await req('/api/safety/hidden-posts', {
      token: viewerToken,
    });
    const afterList = (await afterListRes.json()) as {
      posts: Array<{ postId: string }>;
      total: number;
      hasMore: boolean;
    };
    assert.equal(afterList.total, 1);
    assert.equal(afterList.posts.length, 1);
    assert.equal(afterList.posts[0]?.postId, cwPostId);
  });
});
