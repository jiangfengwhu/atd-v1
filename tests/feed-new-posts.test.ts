import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  invalidatePublicApiCache,
  setPublicApiCacheNowForTest,
} from '../src/lib/public-api-cache';
import {
  invalidatePublicPostCountCache,
  postRoutes,
} from '../src/routes/posts';
import type { AppEnv } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/posts', postRoutes);
  return app;
}

describe('GET /api/posts/new-count', () => {
  let db: D1Database;
  let disposeProxy: (() => Promise<void>) | null = null;

  const testPrefix = `fnp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const viewerId = `${testPrefix}_viewer`;
  const authorAId = `${testPrefix}_authorA`;
  const authorBId = `${testPrefix}_authorB`;
  const blockedAuthorId = `${testPrefix}_blocked`;
  const listOwnerId = `${testPrefix}_listOwner`;
  const viewerToken = `${testPrefix}_tok_viewer`;
  const authorAToken = `${testPrefix}_tok_authorA`;
  const listOwnerToken = `${testPrefix}_tok_listOwner`;
  let viewerTokenHash = '';
  let authorATokenHash = '';
  let listOwnerTokenHash = '';
  const privateListId = `${testPrefix}_priv_list`;
  const publicListId = `${testPrefix}_pub_list`;

  const createdUserIds = [
    viewerId,
    authorAId,
    authorBId,
    blockedAuthorId,
    listOwnerId,
  ];
  const createdPostIds: string[] = [];

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    [viewerTokenHash, authorATokenHash, listOwnerTokenHash] = await Promise.all(
      [
        sha256Hex(viewerToken),
        sha256Hex(authorAToken),
        sha256Hex(listOwnerToken),
      ],
    );

    await db.batch([
      ...createdUserIds.map((uid, idx) =>
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            uid,
            `${uid}@example.com`,
            `User_${idx}_${testPrefix}`,
            `user_${idx}_${testPrefix}`.toLowerCase(),
            uid,
            now,
            now,
          ),
      ),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(viewerTokenHash, viewerId, now, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(authorATokenHash, authorAId, now, expiresAt, now),
      db
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_active_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(listOwnerTokenHash, listOwnerId, now, expiresAt, now),
    ]);
  });

  after(async () => {
    setPublicApiCacheNowForTest(null);
    invalidatePublicApiCache();
    try {
      if (db) {
        const stmts = [
          db
            .prepare('DELETE FROM user_list_members WHERE list_id IN (?, ?)')
            .bind(privateListId, publicListId),
          db
            .prepare('DELETE FROM user_lists WHERE id IN (?, ?)')
            .bind(privateListId, publicListId),
          db
            .prepare(
              'DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?',
            )
            .bind(viewerId, viewerId),
          db
            .prepare(
              'DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
            )
            .bind(viewerId, viewerId),
          db
            .prepare('DELETE FROM user_muted_words WHERE user_id = ?')
            .bind(viewerId),
          db
            .prepare('DELETE FROM sessions WHERE token_hash IN (?, ?, ?)')
            .bind(viewerTokenHash, authorATokenHash, listOwnerTokenHash),
          ...createdPostIds.map((pid) =>
            db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(pid),
          ),
          ...createdPostIds.map((pid) =>
            db.prepare('DELETE FROM post_reposts WHERE post_id = ?').bind(pid),
          ),
          ...createdPostIds.map((pid) =>
            db.prepare('DELETE FROM posts WHERE id = ?').bind(pid),
          ),
          db
            .prepare(
              `DELETE FROM posts WHERE author_id IN (${createdUserIds.map(() => '?').join(', ')})`,
            )
            .bind(...createdUserIds),
          ...createdUserIds.map((uid) =>
            db.prepare('DELETE FROM users WHERE id = ?').bind(uid),
          ),
        ];
        await db.batch(stmts);
      }
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  async function insertPost(opts: {
    id: string;
    authorId: string;
    content: string;
    createdAt: string;
    visibility?: 'public' | 'unlisted' | 'followers';
    parentPostId?: string | null;
    language?: string | null;
    tags?: string[];
  }) {
    createdPostIds.push(opts.id);
    await db
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, visibility, parent_post_id, language, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, 0, 0, ?, ?, ?, ?, ?)`,
      )
      .bind(
        opts.id,
        opts.authorId,
        opts.content,
        JSON.stringify(opts.tags ?? []),
        opts.visibility ?? 'public',
        opts.parentPostId ?? null,
        opts.language ?? null,
        opts.createdAt,
        opts.createdAt,
      )
      .run();

    for (const tag of opts.tags ?? []) {
      await db
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(opts.id, tag, opts.createdAt)
        .run();
    }
  }

  it('validates invalid sort and afterAt parameters', async () => {
    const app = createTestApp();
    const resHot = await app.request(
      'https://example.com/api/posts/new-count?sort=hot',
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resHot.status, 400);

    const resBadAfter = await app.request(
      'https://example.com/api/posts/new-count?afterAt=not-a-date',
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resBadAfter.status, 400);

    const resUnauthFollowing = await app.request(
      'https://example.com/api/posts/new-count?sort=following',
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resUnauthFollowing.status, 401);
  });

  it('serves cacheable public-head summary for anonymous latest feed, ignores afterAt cache key, and invalidates on post creation', async () => {
    invalidatePublicPostCountCache();
    const app = createTestApp();
    const t1 = '2099-01-01T00:00:01.000Z';
    const postId1 = `${testPrefix}_pub_1`;
    await insertPost({
      id: postId1,
      authorId: authorAId,
      content: 'Public head test post 1',
      createdAt: t1,
    });

    const res1 = await app.request(
      `https://example.com/api/posts/new-count?sort=latest&afterAt=${encodeURIComponent('2098-01-01T00:00:00.000Z')}`,
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res1.status, 200);
    assert.equal(
      res1.headers.get('cache-control'),
      'public, s-maxage=15, stale-while-revalidate=45',
    );
    assert.equal(res1.headers.get('vary'), 'Cookie');
    const body1 = (await res1.json()) as {
      mode: string;
      items: Array<{ id: string; createdAt: string }>;
      latestPostId: string | null;
      latestAt: string | null;
    };
    assert.equal(body1.mode, 'public-head');
    assert.ok(body1.items.some((item) => item.id === postId1));
    assert.equal(body1.latestPostId, postId1);

    // Different afterAt must hit the same L1 memory cache entry
    const res2 = await app.request(
      `https://example.com/api/posts/new-count?sort=latest&afterAt=${encodeURIComponent('2099-01-01T00:00:00.000Z')}`,
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('x-cache-status'), 'HIT-MEM');

    // Creating a new post via POST /api/posts invalidates the public-head cache
    const createRes = await app.request(
      'https://example.com/api/posts',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `${USER_SESSION_COOKIE}=${authorAToken}`,
        },
        body: JSON.stringify({ content: 'Fresh post triggering invalidation' }),
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      ok: true;
      post: { id: string };
    };
    createdPostIds.push(createdBody.post.id);

    const res3 = await app.request(
      'https://example.com/api/posts/new-count?sort=latest',
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res3.status, 200);
    assert.notEqual(res3.headers.get('x-cache-status'), 'HIT-MEM');
    const body3 = (await res3.json()) as {
      mode: string;
      items: Array<{ id: string; createdAt: string }>;
    };
    assert.equal(body3.mode, 'public-head');
    assert.ok(body3.items.some((item) => item.id === createdBody.post.id));
  });

  it('enforces LIMIT 21 cap (20+ hasMore), blocks, muted words, tag, and language filtering for authenticated latest feed', async () => {
    const app = createTestApp();
    const baseTime = Date.parse('2099-02-01T00:00:00.000Z');
    const baselineIso = new Date(baseTime).toISOString();

    // Viewer blocks blockedAuthorId and mutes keyword "secretmute"
    const now = new Date().toISOString();
    await db.batch([
      db
        .prepare(
          `INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(viewerId, blockedAuthorId, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, expires_at, created_at)
           VALUES (?, ?, 'secretmute', 'both', 'all', 'hide', '["home","discover","profile"]', 0, NULL, ?)`,
        )
        .bind(`${testPrefix}_mw1`, viewerId, now),
    ]);

    const shortTag = `tg${Math.random().toString(36).slice(2, 8)}`;

    // Insert 22 eligible posts + 1 blocked post + 1 muted-word post
    for (let i = 1; i <= 22; i++) {
      const ts = new Date(baseTime + i * 1000).toISOString();
      await insertPost({
        id: `${testPrefix}_cap_${String(i).padStart(2, '0')}`,
        authorId: authorAId,
        content: `Cap test post #${i}`,
        createdAt: ts,
        language: i <= 3 ? 'ja' : 'zh',
        tags: i <= 2 ? [shortTag] : [],
      });
    }
    await insertPost({
      id: `${testPrefix}_blocked_post`,
      authorId: blockedAuthorId,
      content: 'Blocked author post',
      createdAt: new Date(baseTime + 30_000).toISOString(),
    });
    await insertPost({
      id: `${testPrefix}_muted_post`,
      authorId: authorBId,
      content: 'This post contains secretmute word',
      createdAt: new Date(baseTime + 31_000).toISOString(),
    });

    // Unfiltered authenticated latest -> capped at 20 with hasMore: true
    const resCap = await app.request(
      `https://example.com/api/posts/new-count?sort=latest&afterAt=${encodeURIComponent(baselineIso)}`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerToken}` },
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resCap.status, 200);
    assert.equal(resCap.headers.get('cache-control'), 'private, no-store');
    assert.equal(resCap.headers.get('vary'), 'Cookie');
    const capBody = (await resCap.json()) as {
      mode: string;
      count: number;
      hasMore: boolean;
      latestPostId: string | null;
    };
    assert.equal(capBody.mode, 'count');
    assert.equal(capBody.count, 20);
    assert.equal(capBody.hasMore, true);
    // Blocked & muted posts must NOT appear as latestPostId
    assert.equal(capBody.latestPostId, `${testPrefix}_cap_22`);

    // Filter by tag -> exactly 2 posts
    const resTag = await app.request(
      `https://example.com/api/posts/new-count?sort=latest&tag=${encodeURIComponent(shortTag)}&afterAt=${encodeURIComponent(baselineIso)}`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerToken}` },
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resTag.status, 200);
    const tagBody = (await resTag.json()) as {
      count: number;
      hasMore: boolean;
    };
    assert.equal(tagBody.count, 2);
    assert.equal(tagBody.hasMore, false);

    // Filter by lang=ja -> exactly 3 posts
    const resLang = await app.request(
      `https://example.com/api/posts/new-count?sort=latest&lang=ja&afterAt=${encodeURIComponent(baselineIso)}`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerToken}` },
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resLang.status, 200);
    const langBody = (await resLang.json()) as {
      count: number;
      hasMore: boolean;
    };
    assert.equal(langBody.count, 3);
    assert.equal(langBody.hasMore, false);
  });

  it('counts following feed and enforces private list access control & replies policy', async () => {
    const app = createTestApp();
    const now = new Date().toISOString();
    const baseTime = Date.parse('2099-03-01T00:00:00.000Z');
    const baselineIso = new Date(baseTime).toISOString();

    await db.batch([
      db
        .prepare(
          `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)`,
        )
        .bind(viewerId, authorBId, now),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, visibility, replies_policy, created_at, updated_at)
           VALUES (?, ?, 'Private List', 'private', 'none', ?, ?)`,
        )
        .bind(privateListId, listOwnerId, now, now),
      db
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, visibility, replies_policy, created_at, updated_at)
           VALUES (?, ?, 'Public List', 'public', 'none', ?, ?)`,
        )
        .bind(publicListId, listOwnerId, now, now),
      db
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)`,
        )
        .bind(publicListId, authorBId, now),
    ]);

    const rootPostId = `${testPrefix}_follow_root`;
    const replyPostId = `${testPrefix}_follow_reply`;
    await insertPost({
      id: rootPostId,
      authorId: authorBId,
      content: 'Author B root post',
      createdAt: new Date(baseTime + 2000).toISOString(),
    });
    await insertPost({
      id: replyPostId,
      authorId: authorBId,
      content: 'Author B reply post',
      createdAt: new Date(baseTime + 3000).toISOString(),
      parentPostId: rootPostId,
    });

    // Following feed includes authorB's root + reply (default followingHideReplies=0)
    const resFollowing = await app.request(
      `https://example.com/api/posts/new-count?sort=following&afterAt=${encodeURIComponent(baselineIso)}`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerToken}` },
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resFollowing.status, 200);
    const followingBody = (await resFollowing.json()) as {
      count: number;
      hasMore: boolean;
      latestPostId: string | null;
    };
    assert.equal(followingBody.count, 2);
    assert.equal(followingBody.hasMore, false);
    assert.equal(followingBody.latestPostId, replyPostId);

    // Private list cannot be accessed by non-owner (403) or unauthenticated (401)
    const resPrivUnauth = await app.request(
      `https://example.com/api/posts/new-count?listId=${encodeURIComponent(privateListId)}`,
      {},
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resPrivUnauth.status, 401);

    const resPrivForbidden = await app.request(
      `https://example.com/api/posts/new-count?listId=${encodeURIComponent(privateListId)}`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerToken}` },
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resPrivForbidden.status, 403);

    // Public list with replies_policy='none' excludes replyPostId and counts only rootPostId
    const resPubList = await app.request(
      `https://example.com/api/posts/new-count?listId=${encodeURIComponent(publicListId)}&afterAt=${encodeURIComponent(baselineIso)}`,
      {
        headers: { Cookie: `${USER_SESSION_COOKIE}=${viewerToken}` },
      },
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(resPubList.status, 200);
    const pubListBody = (await resPubList.json()) as {
      count: number;
      hasMore: boolean;
      latestPostId: string | null;
    };
    assert.equal(pubListBody.count, 1);
    assert.equal(pubListBody.hasMore, false);
    assert.equal(pubListBody.latestPostId, rootPostId);
  });
});
