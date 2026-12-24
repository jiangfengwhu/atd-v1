import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { USER_SESSION_COOKIE } from '../src/lib/cookies';
import { sha256Hex } from '../src/lib/crypto';
import {
  buildQuotedPostsStatementsForIds,
  hydratePosts,
  type PostRow,
} from '../src/lib/posts-query';
import { bookmarkCollectionRoutes } from '../src/routes/bookmark-collections';
import { postRoutes } from '../src/routes/posts';
import { userRoutes } from '../src/routes/users';
import type { AppEnv } from '../src/types';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/posts', postRoutes);
  app.route('/api/users', userRoutes);
  app.route('/api/bookmark-collections', bookmarkCollectionRoutes);
  return app;
}

async function seedUserWithSession(
  db: D1Database,
  id: string,
  nickname: string,
): Promise<string> {
  const now = new Date().toISOString();
  const email = `${id}@test.local`;
  const token = `tok_${id}_${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + 86400 * 1000).toISOString();

  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO users (id, email, nickname, nickname_lower, avatar_seed, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, email, nickname, nickname.toLowerCase(), id, now, now),
    db
      .prepare(
        `INSERT OR REPLACE INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(`sess_${id}`, id, tokenHash, expiresAt, now),
  ]);

  return `${USER_SESSION_COOKIE}=${token}`;
}

async function seedPost(
  db: D1Database,
  opts: {
    id: string;
    authorId: string;
    content: string;
    imageUrl?: string;
    tags?: string[];
    quotedPostId?: string | null;
    visibility?: 'public' | 'unlisted' | 'followers';
    createdAt: string;
  },
) {
  const tags = opts.tags ?? [];
  await db
    .prepare(
      `INSERT INTO posts (id, author_id, content, image_url, tags_json, quoted_post_id, visibility, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      opts.id,
      opts.authorId,
      opts.content,
      opts.imageUrl ?? '',
      JSON.stringify(tags),
      opts.quotedPostId ?? null,
      opts.visibility ?? 'public',
      opts.createdAt,
      opts.createdAt,
    )
    .run();

  for (const tag of tags) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
         VALUES (?, ?, ?)`,
      )
      .bind(opts.id, tag, opts.createdAt)
      .run();
  }
}

describe('buildQuotedPostsStatementsForIds SQL generation', () => {
  it('omits safety clauses when viewerId is not provided and includes block/mute/muted-word clauses when viewerId is provided', () => {
    const captured: Array<{ sql: string; params: unknown[] }> = [];
    const mockDb = {
      prepare(sql: string) {
        return {
          bind(...params: unknown[]) {
            captured.push({ sql, params });
            return { sql, params };
          },
        };
      },
    } as unknown as D1Database;

    buildQuotedPostsStatementsForIds(mockDb, ['q1', 'q2']);
    assert.equal(captured.length, 1);
    assert.doesNotMatch(captured[0].sql, /user_blocks/);
    assert.doesNotMatch(captured[0].sql, /user_mutes/);
    assert.doesNotMatch(captured[0].sql, /user_muted_words/);
    assert.deepEqual(captured[0].params, ['q1', 'q2']);

    captured.length = 0;
    const nowIso = '2026-12-24T12:00:00.000Z';
    buildQuotedPostsStatementsForIds(mockDb, ['q1', 'q2'], {
      viewerId: 'viewer-1',
      nowIso,
    });
    assert.equal(captured.length, 1);
    assert.match(captured[0].sql, /user_blocks/);
    assert.match(captured[0].sql, /user_mutes/);
    assert.match(captured[0].sql, /user_muted_words/);
    assert.match(captured[0].sql, /post_tags/);
    assert.equal(captured[0].params.length, 2 + 4 + 4);

    captured.length = 0;
    buildQuotedPostsStatementsForIds(mockDb, ['q1'], {
      viewerId: 'viewer-1',
      nowIso,
      includeMutedWordsFilter: false,
    });
    assert.equal(captured.length, 1);
    assert.match(captured[0].sql, /user_blocks/);
    assert.match(captured[0].sql, /user_mutes/);
    assert.doesNotMatch(captured[0].sql, /user_muted_words/);
    assert.equal(captured[0].params.length, 1 + 4);
  });
});

describe('quoted post safety filtering & bookmark safety/access controls', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let db: D1Database;
  const app = createTestApp();
  const runId = crypto.randomUUID().slice(0, 8);

  const viewerId = `qbs_viewer_${runId}`;
  const friendId = `qbs_friend_${runId}`;
  const blockedByViewerId = `qbs_blocked_by_v_${runId}`;
  const blockedViewerId = `qbs_blocked_v_${runId}`;
  const mutedActiveId = `qbs_muted_act_${runId}`;
  const mutedExpiredId = `qbs_muted_exp_${runId}`;
  const wordAuthorId = `qbs_word_auth_${runId}`;
  const followedWordAuthorId = `qbs_fol_word_auth_${runId}`;
  const privateAuthorId = `qbs_priv_auth_${runId}`;

  const qBlockedByViewerId = `qbs_q_blkv_${runId}`;
  const qBlockedViewerId = `qbs_q_vblk_${runId}`;
  const qMutedActiveId = `qbs_q_mact_${runId}`;
  const qMutedExpiredId = `qbs_q_mexp_${runId}`;
  const qMutedWordContentId = `qbs_q_mwc_${runId}`;
  const qMutedWordTagId = `qbs_q_mwt_${runId}`;
  const qMutedWordFollowedId = `qbs_q_mwf_${runId}`;
  const qSelfMutedWordId = `qbs_q_selfmw_${runId}`;

  const outerBlockedByViewerId = `qbs_o_blkv_${runId}`;
  const outerBlockedViewerId = `qbs_o_vblk_${runId}`;
  const outerMutedActiveId = `qbs_o_mact_${runId}`;
  const outerMutedExpiredId = `qbs_o_mexp_${runId}`;
  const outerMutedWordContentId = `qbs_o_mwc_${runId}`;
  const outerMutedWordTagId = `qbs_o_mwt_${runId}`;
  const outerMutedWordFollowedId = `qbs_o_mwf_${runId}`;
  const outerSelfMutedWordId = `qbs_o_selfmw_${runId}`;

  const followersOnlyPostId = `qbs_fol_only_${runId}`;
  const publicBlockedPostId = `qbs_pub_blk_${runId}`;
  const publicBlockedByMePostId = `qbs_pub_blkme_${runId}`;
  const viewerOwnFollowersPostId = `qbs_own_fol_${runId}`;

  let viewerCookie = '';

  const allUserIds = [
    viewerId,
    friendId,
    blockedByViewerId,
    blockedViewerId,
    mutedActiveId,
    mutedExpiredId,
    wordAuthorId,
    followedWordAuthorId,
    privateAuthorId,
  ];

  const allPostIds = [
    qBlockedByViewerId,
    qBlockedViewerId,
    qMutedActiveId,
    qMutedExpiredId,
    qMutedWordContentId,
    qMutedWordTagId,
    qMutedWordFollowedId,
    qSelfMutedWordId,
    outerBlockedByViewerId,
    outerBlockedViewerId,
    outerMutedActiveId,
    outerMutedExpiredId,
    outerMutedWordContentId,
    outerMutedWordTagId,
    outerMutedWordFollowedId,
    outerSelfMutedWordId,
    followersOnlyPostId,
    publicBlockedPostId,
    publicBlockedByMePostId,
    viewerOwnFollowersPostId,
  ];

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = proxy.env.DB;

    viewerCookie = await seedUserWithSession(db, viewerId, `Viewer_${runId}`);
    await seedUserWithSession(db, friendId, `Friend_${runId}`);
    await seedUserWithSession(db, blockedByViewerId, `BlockedByV_${runId}`);
    await seedUserWithSession(db, blockedViewerId, `BlockedV_${runId}`);
    await seedUserWithSession(db, mutedActiveId, `MutedAct_${runId}`);
    await seedUserWithSession(db, mutedExpiredId, `MutedExp_${runId}`);
    await seedUserWithSession(db, wordAuthorId, `WordAuth_${runId}`);
    await seedUserWithSession(db, followedWordAuthorId, `FolWordAuth_${runId}`);
    await seedUserWithSession(db, privateAuthorId, `PrivAuth_${runId}`);

    const now = new Date().toISOString();
    const future = new Date(Date.now() + 86400 * 1000).toISOString();
    const past = new Date(Date.now() - 86400 * 1000).toISOString();

    await db.batch([
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, blockedByViewerId, now),
      db
        .prepare(
          'INSERT INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(blockedViewerId, viewerId, now),
      db
        .prepare(
          'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, ?, ?)',
        )
        .bind(viewerId, mutedActiveId, future, now),
      db
        .prepare(
          'INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at) VALUES (?, ?, 1, ?, ?)',
        )
        .bind(viewerId, mutedExpiredId, past, now),
      db
        .prepare(
          'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(viewerId, followedWordAuthorId, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'content', 'all', 1, NULL, ?)`,
        )
        .bind(`mw_content_${runId}`, viewerId, `spoiler_${runId}`, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'tag', 'all', 1, NULL, ?)`,
        )
        .bind(`mw_tag_${runId}`, viewerId, `secret_${runId}`, now),
      db
        .prepare(
          `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
           VALUES (?, ?, ?, 'content', 'exclude_following', 1, NULL, ?)`,
        )
        .bind(`mw_exfol_${runId}`, viewerId, `scope_${runId}`, now),
    ]);

    // Seed quoted posts
    await seedPost(db, {
      id: qBlockedByViewerId,
      authorId: blockedByViewerId,
      content: `Secret from blocked-by-viewer ${runId}`,
      imageUrl: 'https://example.com/blocked1.png',
      createdAt: '2026-12-20T01:00:00.000Z',
    });
    await seedPost(db, {
      id: qBlockedViewerId,
      authorId: blockedViewerId,
      content: `Secret from user-who-blocked-viewer ${runId}`,
      imageUrl: 'https://example.com/blocked2.png',
      createdAt: '2026-12-20T01:01:00.000Z',
    });
    await seedPost(db, {
      id: qMutedActiveId,
      authorId: mutedActiveId,
      content: `Secret from actively muted author ${runId}`,
      imageUrl: 'https://example.com/muted.png',
      createdAt: '2026-12-20T01:02:00.000Z',
    });
    await seedPost(db, {
      id: qMutedExpiredId,
      authorId: mutedExpiredId,
      content: `Visible from expired mute author ${runId}`,
      createdAt: '2026-12-20T01:03:00.000Z',
    });
    await seedPost(db, {
      id: qMutedWordContentId,
      authorId: wordAuthorId,
      content: `Contains SPOILER_${runId} in body`,
      imageUrl: 'https://example.com/spoiler.png',
      createdAt: '2026-12-20T01:04:00.000Z',
    });
    await seedPost(db, {
      id: qMutedWordTagId,
      authorId: wordAuthorId,
      content: `Benign body with muted tag ${runId}`,
      tags: [`Secret_${runId}`],
      createdAt: '2026-12-20T01:05:00.000Z',
    });
    await seedPost(db, {
      id: qMutedWordFollowedId,
      authorId: followedWordAuthorId,
      content: `Followed author mentions scope_${runId}`,
      createdAt: '2026-12-20T01:06:00.000Z',
    });
    await seedPost(db, {
      id: qSelfMutedWordId,
      authorId: viewerId,
      content: `My own post with spoiler_${runId}`,
      createdAt: '2026-12-20T01:07:00.000Z',
    });

    // Seed outer quoting posts by friendId (who is neither blocked nor muted)
    await seedPost(db, {
      id: outerBlockedByViewerId,
      authorId: friendId,
      content: `Outer quote blockedByViewer ${runId}`,
      quotedPostId: qBlockedByViewerId,
      createdAt: '2026-12-21T01:00:00.000Z',
    });
    await seedPost(db, {
      id: outerBlockedViewerId,
      authorId: friendId,
      content: `Outer quote blockedViewer ${runId}`,
      quotedPostId: qBlockedViewerId,
      createdAt: '2026-12-21T01:01:00.000Z',
    });
    await seedPost(db, {
      id: outerMutedActiveId,
      authorId: friendId,
      content: `Outer quote mutedActive ${runId}`,
      quotedPostId: qMutedActiveId,
      createdAt: '2026-12-21T01:02:00.000Z',
    });
    await seedPost(db, {
      id: outerMutedExpiredId,
      authorId: friendId,
      content: `Outer quote mutedExpired ${runId}`,
      quotedPostId: qMutedExpiredId,
      createdAt: '2026-12-21T01:03:00.000Z',
    });
    await seedPost(db, {
      id: outerMutedWordContentId,
      authorId: friendId,
      content: `Outer quote mutedWordContent ${runId}`,
      quotedPostId: qMutedWordContentId,
      createdAt: '2026-12-21T01:04:00.000Z',
    });
    await seedPost(db, {
      id: outerMutedWordTagId,
      authorId: friendId,
      content: `Outer quote mutedWordTag ${runId}`,
      quotedPostId: qMutedWordTagId,
      createdAt: '2026-12-21T01:05:00.000Z',
    });
    await seedPost(db, {
      id: outerMutedWordFollowedId,
      authorId: friendId,
      content: `Outer quote mutedWordFollowed ${runId}`,
      quotedPostId: qMutedWordFollowedId,
      createdAt: '2026-12-21T01:06:00.000Z',
    });
    await seedPost(db, {
      id: outerSelfMutedWordId,
      authorId: friendId,
      content: `Outer quote selfMutedWord ${runId}`,
      quotedPostId: qSelfMutedWordId,
      createdAt: '2026-12-21T01:07:00.000Z',
    });

    // Posts for bookmark collection access tests
    await seedPost(db, {
      id: followersOnlyPostId,
      authorId: privateAuthorId,
      content: `Followers-only post ${runId}`,
      visibility: 'followers',
      createdAt: '2026-12-21T02:00:00.000Z',
    });
    await seedPost(db, {
      id: publicBlockedPostId,
      authorId: blockedViewerId,
      content: `Public post by blocker ${runId}`,
      visibility: 'public',
      createdAt: '2026-12-21T02:01:00.000Z',
    });
    await seedPost(db, {
      id: publicBlockedByMePostId,
      authorId: blockedByViewerId,
      content: `Public post by user I blocked ${runId}`,
      visibility: 'public',
      createdAt: '2026-12-21T02:02:00.000Z',
    });
    await seedPost(db, {
      id: viewerOwnFollowersPostId,
      authorId: viewerId,
      content: `Viewer own followers-only post ${runId}`,
      visibility: 'followers',
      createdAt: '2026-12-21T02:03:00.000Z',
    });
  });

  after(async () => {
    try {
      const uPh = allUserIds.map(() => '?').join(',');
      const pPh = allPostIds.map(() => '?').join(',');
      await db.batch([
        db
          .prepare(
            `DELETE FROM bookmark_collection_items WHERE user_id IN (${uPh})`,
          )
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM bookmark_collections WHERE owner_id IN (${uPh})`,
          )
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM post_bookmarks WHERE user_id IN (${uPh})`)
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM post_metrics WHERE post_id IN (${pPh})`)
          .bind(...allPostIds),
        db
          .prepare(`DELETE FROM post_tags WHERE post_id IN (${pPh})`)
          .bind(...allPostIds),
        db
          .prepare(`DELETE FROM posts WHERE id IN (${pPh})`)
          .bind(...allPostIds),
        db
          .prepare(`DELETE FROM user_muted_words WHERE user_id IN (${uPh})`)
          .bind(...allUserIds),
        db
          .prepare(
            `DELETE FROM user_mutes WHERE muter_id IN (${uPh}) OR muted_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_blocks WHERE blocker_id IN (${uPh}) OR blocked_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(
            `DELETE FROM user_follows WHERE follower_id IN (${uPh}) OR following_id IN (${uPh})`,
          )
          .bind(...allUserIds, ...allUserIds),
        db
          .prepare(`DELETE FROM sessions WHERE user_id IN (${uPh})`)
          .bind(...allUserIds),
        db
          .prepare(`DELETE FROM users WHERE id IN (${uPh})`)
          .bind(...allUserIds),
      ]);
    } finally {
      await proxy.dispose();
    }
  });

  it('hydratePosts degrades blocked, actively muted, and muted-word quoted posts to unavailable while preserving self/expired/exclude_following exemptions', async () => {
    const outerRows: PostRow[] = [
      {
        id: outerBlockedByViewerId,
        author_id: friendId,
        content: `Outer quote blockedByViewer ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qBlockedByViewerId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:00:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerBlockedViewerId,
        author_id: friendId,
        content: `Outer quote blockedViewer ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qBlockedViewerId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:01:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerMutedActiveId,
        author_id: friendId,
        content: `Outer quote mutedActive ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qMutedActiveId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:02:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerMutedExpiredId,
        author_id: friendId,
        content: `Outer quote mutedExpired ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qMutedExpiredId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:03:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerMutedWordContentId,
        author_id: friendId,
        content: `Outer quote mutedWordContent ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qMutedWordContentId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:04:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerMutedWordTagId,
        author_id: friendId,
        content: `Outer quote mutedWordTag ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qMutedWordTagId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:05:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerMutedWordFollowedId,
        author_id: friendId,
        content: `Outer quote mutedWordFollowed ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qMutedWordFollowedId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:06:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
      {
        id: outerSelfMutedWordId,
        author_id: friendId,
        content: `Outer quote selfMutedWord ${runId}`,
        image_url: '',
        tags_json: '[]',
        quoted_post_id: qSelfMutedWordId,
        likes_count: 0,
        comments_count: 0,
        created_at: '2026-12-21T01:07:00.000Z',
        author_nickname: `Friend_${runId}`,
        author_avatar_seed: friendId,
      },
    ];

    const hydrated = await hydratePosts(db, outerRows, viewerId);
    const byId = new Map(hydrated.map((p) => [p.id, p]));

    for (const hiddenOuterId of [
      outerBlockedByViewerId,
      outerBlockedViewerId,
      outerMutedActiveId,
      outerMutedWordContentId,
      outerMutedWordTagId,
    ]) {
      const post = byId.get(hiddenOuterId);
      assert.ok(post, `outer post ${hiddenOuterId} should remain visible`);
      assert.equal(post.quotedPost?.unavailable, true);
      assert.equal(post.quotedPost?.content, '');
      assert.equal(post.quotedPost?.imageUrl, '');
      assert.deepEqual(post.quotedPost?.images, []);
      assert.deepEqual(post.quotedPost?.tags, []);
      assert.equal(post.quotedPost?.author, null);
    }

    for (const visibleOuterId of [
      outerMutedExpiredId,
      outerMutedWordFollowedId,
      outerSelfMutedWordId,
    ]) {
      const post = byId.get(visibleOuterId);
      assert.ok(post);
      assert.equal(post.quotedPost?.unavailable, false);
      assert.ok(post.quotedPost?.content.length);
      assert.ok(post.quotedPost?.author?.id);
    }
  });

  it('GET /api/posts/:id (detail) degrades blocked, muted, and muted-word quoted posts to unavailable', async () => {
    for (const outerId of [
      outerBlockedByViewerId,
      outerMutedActiveId,
      outerMutedWordContentId,
      outerMutedWordTagId,
    ]) {
      const res = await app.request(
        `http://localhost/api/posts/${outerId}`,
        { headers: { Cookie: viewerCookie } },
        { DB: db },
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        post: {
          id: string;
          quotedPost: {
            unavailable: boolean;
            content: string;
            imageUrl: string;
            author: unknown;
          } | null;
        };
      };
      assert.equal(data.post.id, outerId);
      assert.equal(data.post.quotedPost?.unavailable, true);
      assert.equal(data.post.quotedPost?.content, '');
      assert.equal(data.post.quotedPost?.imageUrl, '');
      assert.equal(data.post.quotedPost?.author, null);
    }

    // Self-authored quoted post with viewer's own muted word stays visible in detail view
    const selfRes = await app.request(
      `http://localhost/api/posts/${outerSelfMutedWordId}`,
      { headers: { Cookie: viewerCookie } },
      { DB: db },
    );
    assert.equal(selfRes.status, 200);
    const selfData = (await selfRes.json()) as {
      post: { quotedPost: { unavailable: boolean; content: string } | null };
    };
    assert.equal(selfData.post.quotedPost?.unavailable, false);
    assert.match(selfData.post.quotedPost?.content ?? '', /My own post/);
  });

  it('GET /api/users/me/activity?tab=bookmarks excludes bidirectionally blocked and actively muted authors from items and total, and degrades restricted quoted posts', async () => {
    const now = new Date().toISOString();
    // Seed bookmarks directly (simulating historical bookmarks before block/mute took effect)
    await db.batch([
      db
        .prepare(
          'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(qBlockedByViewerId, viewerId, '2026-12-22T01:00:00.000Z'),
      db
        .prepare(
          'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(qBlockedViewerId, viewerId, '2026-12-22T01:01:00.000Z'),
      db
        .prepare(
          'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(qMutedActiveId, viewerId, '2026-12-22T01:02:00.000Z'),
      db
        .prepare(
          'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(qMutedExpiredId, viewerId, '2026-12-22T01:03:00.000Z'),
      db
        .prepare(
          'INSERT OR IGNORE INTO post_bookmarks (post_id, user_id, created_at) VALUES (?, ?, ?)',
        )
        .bind(outerBlockedByViewerId, viewerId, now),
    ]);

    const res = await app.request(
      'http://localhost/api/users/me/activity?tab=bookmarks&limit=20&offset=0',
      { headers: { Cookie: viewerCookie } },
      { DB: db },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      items: Array<{
        id: string;
        quotedPost: { unavailable: boolean; content: string } | null;
      }>;
      total: number;
    };

    const returnedIds = body.items.map((p) => p.id);
    assert.equal(body.total, 2);
    assert.equal(body.items.length, 2);
    assert.ok(returnedIds.includes(qMutedExpiredId));
    assert.ok(returnedIds.includes(outerBlockedByViewerId));
    assert.equal(returnedIds.includes(qBlockedByViewerId), false);
    assert.equal(returnedIds.includes(qBlockedViewerId), false);
    assert.equal(returnedIds.includes(qMutedActiveId), false);

    const outerInBookmarks = body.items.find(
      (p) => p.id === outerBlockedByViewerId,
    );
    assert.equal(outerInBookmarks?.quotedPost?.unavailable, true);
    assert.equal(outerInBookmarks?.quotedPost?.content, '');
  });

  it('POST /api/bookmark-collections/:id/items enforces checkPostViewAccess and bidirectional user_blocks without writing to DB on rejection', async () => {
    const createColRes = await app.request(
      'http://localhost/api/bookmark-collections',
      {
        method: 'POST',
        headers: {
          Cookie: viewerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: `SafeCol_${runId}` }),
      },
      { DB: db },
    );
    assert.equal(createColRes.status, 201);
    const { collection } = (await createColRes.json()) as {
      collection: { id: string };
    };

    // 1. Followers-only post from non-followed author -> 404, no DB writes
    const folRes = await app.request(
      `http://localhost/api/bookmark-collections/${collection.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: viewerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: followersOnlyPostId }),
      },
      { DB: db },
    );
    assert.equal(folRes.status, 404);

    // 2. Public post from user who blocked viewer -> 403, no DB writes
    const blockedRes1 = await app.request(
      `http://localhost/api/bookmark-collections/${collection.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: viewerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: publicBlockedPostId }),
      },
      { DB: db },
    );
    assert.equal(blockedRes1.status, 403);

    // 3. Public post from user whom viewer blocked -> 403, no DB writes
    const blockedRes2 = await app.request(
      `http://localhost/api/bookmark-collections/${collection.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: viewerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: publicBlockedByMePostId }),
      },
      { DB: db },
    );
    assert.equal(blockedRes2.status, 403);

    // Verify neither post_bookmarks nor bookmark_collection_items received any of those 3 posts
    const forbiddenIds = [
      followersOnlyPostId,
      publicBlockedPostId,
      publicBlockedByMePostId,
    ];
    const [bmCount, colItemCount] = await db.batch([
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM post_bookmarks WHERE user_id = ? AND post_id IN (?, ?, ?)`,
        )
        .bind(viewerId, ...forbiddenIds),
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM bookmark_collection_items WHERE user_id = ? AND post_id IN (?, ?, ?)`,
        )
        .bind(viewerId, ...forbiddenIds),
    ]);
    assert.equal(
      Number((bmCount.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0),
      0,
    );
    assert.equal(
      Number(
        (colItemCount.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
      ),
      0,
    );

    // 4. Viewer's own followers-only post -> 200 OK
    const ownFolRes = await app.request(
      `http://localhost/api/bookmark-collections/${collection.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: viewerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: viewerOwnFollowersPostId }),
      },
      { DB: db },
    );
    assert.equal(ownFolRes.status, 200);

    // 5. After following privateAuthorId, followers-only post -> 200 OK
    await db
      .prepare(
        'INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
      )
      .bind(viewerId, privateAuthorId, new Date().toISOString())
      .run();

    const folAllowedRes = await app.request(
      `http://localhost/api/bookmark-collections/${collection.id}/items`,
      {
        method: 'POST',
        headers: {
          Cookie: viewerCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ postId: followersOnlyPostId }),
      },
      { DB: db },
    );
    assert.equal(folAllowedRes.status, 200);
  });
});
