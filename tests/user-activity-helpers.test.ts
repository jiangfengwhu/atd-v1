import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { buildPostSelectQuery } from '../src/lib/posts-query';
import { PROFILE_ACTIVITY_QUERIES, userRoutes } from '../src/routes/users';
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

function createBatchTrackingDb(rawDb: D1Database): {
  db: D1Database;
  batchStatementCounts: number[];
} {
  const batchStatementCounts: number[] = [];
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === 'batch') {
        return <T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> => {
          batchStatementCounts.push(statements.length);
          return target.batch<T>(statements);
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
  return { db, batchStatementCounts };
}

describe('User activity batch & dual-mode query helpers', () => {
  let disposeProxy: (() => Promise<void>) | null = null;
  let rawDb: D1Database;

  const prefix = `ua_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const userMain = `${prefix}_main`;
  const userOther = `${prefix}_other`;
  const userEmpty = `${prefix}_empty`;
  const sessionTokenMain = `${prefix}_tok_main_1234567890`;
  const sessionTokenEmpty = `${prefix}_tok_empty_1234567890`;
  const cookieMain = `session_token=${sessionTokenMain}`;
  const cookieEmpty = `session_token=${sessionTokenEmpty}`;

  const postIds = [`${prefix}_p1`, `${prefix}_p2`, `${prefix}_p3`];
  const commentIds = [`${prefix}_c1`, `${prefix}_c2`, `${prefix}_c3`];
  const replyIds = [`${prefix}_r1`, `${prefix}_r2`, `${prefix}_r3`];

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const now = '2026-03-01T00:00:00.000Z';
    const tokenHashMain = await sha256Hex(sessionTokenMain);
    const tokenHashEmpty = await sha256Hex(sessionTokenEmpty);

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'ActivityMain', 'seedM', ?, ?)`,
        )
        .bind(userMain, `${userMain}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'ActivityOther', 'seedO', ?, ?)`,
        )
        .bind(userOther, `${userOther}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'ActivityEmpty', 'seedE', ?, ?)`,
        )
        .bind(userEmpty, `${userEmpty}@example.com`, now, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', 'Main bio', ?)`,
        )
        .bind(userMain, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', 'Other bio', ?)`,
        )
        .bind(userOther, now),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
           VALUES (?, '', 'Empty bio', ?)`,
        )
        .bind(userEmpty, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(tokenHashMain, userMain, now),
      rawDb
        .prepare(
          `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
           VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
        )
        .bind(tokenHashEmpty, userEmpty, now),
    ]);

    const seedStmts: D1PreparedStatement[] = [];
    for (let i = 0; i < 3; i += 1) {
      const ts = `2026-03-01T01:0${i}:00.000Z`;
      seedStmts.push(
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, ?, '', '[]', 1, 1, ?, ?)`,
          )
          .bind(postIds[i], userMain, `Activity post ${i + 1}`, ts, ts),
        rawDb
          .prepare(
            `INSERT INTO post_likes (post_id, user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(postIds[i], userMain, ts),
        rawDb
          .prepare(
            `INSERT INTO post_bookmarks (post_id, user_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(postIds[i], userMain, ts),
        rawDb
          .prepare(
            `INSERT INTO comments (id, post_id, author_id, content, created_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(
            commentIds[i],
            postIds[i],
            userMain,
            `Activity comment ${i + 1}`,
            ts,
          ),
        rawDb
          .prepare(
            `INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            replyIds[i],
            commentIds[i],
            postIds[i],
            i === 2 ? userOther : userMain,
            i === 2 ? userMain : userOther,
            `Activity reply ${i + 1}`,
            ts,
          ),
      );
    }
    await rawDb.batch(seedStmts);
  });

  after(async () => {
    try {
      const cleanup: D1PreparedStatement[] = [
        ...replyIds.map((id) =>
          rawDb.prepare('DELETE FROM comment_replies WHERE id = ?').bind(id),
        ),
        ...commentIds.map((id) =>
          rawDb.prepare('DELETE FROM comments WHERE id = ?').bind(id),
        ),
        ...postIds.map((id) =>
          rawDb
            .prepare('DELETE FROM post_bookmarks WHERE post_id = ?')
            .bind(id),
        ),
        ...postIds.map((id) =>
          rawDb.prepare('DELETE FROM post_likes WHERE post_id = ?').bind(id),
        ),
        ...postIds.map((id) =>
          rawDb.prepare('DELETE FROM posts WHERE id = ?').bind(id),
        ),
        ...[userMain, userOther, userEmpty].map((uid) =>
          rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
        ),
        ...[userMain, userOther, userEmpty].map((uid) =>
          rawDb
            .prepare('DELETE FROM user_profiles WHERE user_id = ?')
            .bind(uid),
        ),
        ...[userMain, userOther, userEmpty].map((uid) =>
          rawDb.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        ),
      ];
      await rawDb.batch(cleanup);
    } finally {
      if (disposeProxy) {
        await disposeProxy();
      }
    }
  });

  it('PROFILE_ACTIVITY_QUERIES preserves all exported keys and exact SQL equivalence', () => {
    const expectedKeys = [
      'profileLikesCount',
      'profileCommentsCount',
      'profileRepliesCount',
      'activityPostsListAuth',
      'activityPostsListAnon',
      'activityLikesCount',
      'activityLikesListAuth',
      'activityLikesListAnon',
      'activityCommentsCount',
      'activityCommentsList',
      'activityRepliesCount',
      'activityRepliesList',
    ].sort();
    assert.deepEqual(
      Object.keys(PROFILE_ACTIVITY_QUERIES).sort(),
      expectedKeys,
    );

    assert.equal(
      PROFILE_ACTIVITY_QUERIES.activityPostsListAuth,
      buildPostSelectQuery({
        includeViewerState: true,
        whereClause: 'WHERE p.author_id = ?',
        orderByClause: 'ORDER BY p.created_at DESC',
        limitClause: 'LIMIT ? OFFSET ?',
      }),
    );
    assert.equal(
      PROFILE_ACTIVITY_QUERIES.activityPostsListAnon,
      buildPostSelectQuery({
        includeViewerState: false,
        whereClause: 'WHERE p.author_id = ?',
        orderByClause: 'ORDER BY p.created_at DESC',
        limitClause: 'LIMIT ? OFFSET ?',
      }),
    );
    assert.equal(
      PROFILE_ACTIVITY_QUERIES.activityLikesListAuth,
      buildPostSelectQuery({
        fromClause: 'FROM post_likes pl JOIN posts p ON p.id = pl.post_id',
        includeViewerState: true,
        whereClause: 'WHERE pl.user_id = ?',
        orderByClause: 'ORDER BY pl.created_at DESC',
        limitClause: 'LIMIT ? OFFSET ?',
      }),
    );
    assert.equal(
      PROFILE_ACTIVITY_QUERIES.activityLikesListAnon,
      buildPostSelectQuery({
        fromClause: 'FROM post_likes pl JOIN posts p ON p.id = pl.post_id',
        includeViewerState: false,
        whereClause: 'WHERE pl.user_id = ?',
        orderByClause: 'ORDER BY pl.created_at DESC',
        limitClause: 'LIMIT ? OFFSET ?',
      }),
    );
  });

  it('paginates all five activity tabs with 3-statement DB.batch and exact ordering', async () => {
    const cases: Array<{
      tab: 'bookmarks' | 'posts' | 'likes' | 'comments' | 'replies';
      auth: boolean;
      expectedDescIds: string[];
    }> = [
      {
        tab: 'bookmarks',
        auth: true,
        expectedDescIds: [postIds[2], postIds[1], postIds[0]],
      },
      {
        tab: 'posts',
        auth: true,
        expectedDescIds: [postIds[2], postIds[1], postIds[0]],
      },
      {
        tab: 'likes',
        auth: false,
        expectedDescIds: [postIds[2], postIds[1], postIds[0]],
      },
      {
        tab: 'comments',
        auth: false,
        expectedDescIds: [commentIds[2], commentIds[1], commentIds[0]],
      },
      {
        tab: 'replies',
        auth: false,
        expectedDescIds: [replyIds[2], replyIds[1], replyIds[0]],
      },
    ];

    for (const { tab, auth, expectedDescIds } of cases) {
      const tracker1 = createBatchTrackingDb(rawDb);
      const page1Res = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userMain}/activity?tab=${tab}&limit=2&offset=0`,
          { headers: auth ? { cookie: cookieMain } : {} },
        ),
        { DB: tracker1.db } as never,
      );
      assert.equal(page1Res.status, 200, `page 1 status for ${tab}`);
      assert.equal(
        tracker1.batchStatementCounts[0],
        3,
        `expected 3-statement batch for ${tab}`,
      );
      const page1 = (await page1Res.json()) as {
        tab: string;
        items: Array<{ id: string; direction?: string }>;
        total: number;
      };
      assert.equal(page1.tab, tab);
      assert.equal(page1.total, 3);
      assert.deepEqual(
        page1.items.map((item) => item.id),
        expectedDescIds.slice(0, 2),
      );
      if (tab === 'replies') {
        assert.equal(page1.items[0].direction, 'received');
        assert.equal(page1.items[1].direction, 'sent');
      }

      const page2Res = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userMain}/activity?tab=${tab}&limit=2&offset=2`,
          { headers: auth ? { cookie: cookieMain } : {} },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(page2Res.status, 200, `page 2 status for ${tab}`);
      const page2 = (await page2Res.json()) as {
        tab: string;
        items: Array<{ id: string }>;
        total: number;
      };
      assert.equal(page2.tab, tab);
      assert.equal(page2.total, 3);
      assert.deepEqual(
        page2.items.map((item) => item.id),
        expectedDescIds.slice(2),
      );
    }
  });

  it('returns 404 for nonexistent user across public tabs and enforces bookmarks 401/403 before DB.batch', async () => {
    for (const tab of ['posts', 'likes', 'comments', 'replies'] as const) {
      const res = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${prefix}_missing_user/activity?tab=${tab}`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(res.status, 404, `expected 404 for ${tab}`);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, '用户不存在');
    }

    // Bookmarks unauthenticated -> 401 with zero DB.batch calls
    const anonTracker = createBatchTrackingDb(rawDb);
    const anonBookmarksRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/users/${userMain}/activity?tab=bookmarks`,
      ),
      { DB: anonTracker.db } as never,
    );
    assert.equal(anonBookmarksRes.status, 401);
    assert.equal(anonTracker.batchStatementCounts.length, 0);

    // Bookmarks cross-user -> 403 with zero DB.batch calls
    const crossTracker = createBatchTrackingDb(rawDb);
    const crossBookmarksRes = await app.fetch(
      new Request(
        `http://127.0.0.1/api/users/${userOther}/activity?tab=bookmarks`,
        { headers: { cookie: cookieMain } },
      ),
      { DB: crossTracker.db } as never,
    );
    assert.equal(crossBookmarksRes.status, 403);
    assert.equal(crossTracker.batchStatementCounts.length, 0);
  });

  it('returns total=0 and empty items array when user has no activity in any tab', async () => {
    for (const tab of [
      'bookmarks',
      'posts',
      'likes',
      'comments',
      'replies',
    ] as const) {
      const res = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userEmpty}/activity?tab=${tab}`,
          { headers: tab === 'bookmarks' ? { cookie: cookieEmpty } : {} },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(res.status, 200, `expected 200 for empty ${tab}`);
      const body = (await res.json()) as {
        tab: string;
        items: unknown[];
        total: number;
      };
      assert.equal(body.tab, tab);
      assert.deepEqual(body.items, []);
      assert.equal(body.total, 0);
    }
  });

  it('supports tab=media with author-only media filtering, visibility, muted words, pagination, and profile mediaCount', async () => {
    const mediaPrefix = `${prefix}_media`;
    const userFollower = `${mediaPrefix}_follower`;
    const userStranger = `${mediaPrefix}_stranger`;
    const tokFollower = `${mediaPrefix}_tok_f_1234567890`;
    const tokStranger = `${mediaPrefix}_tok_s_1234567890`;
    const cookieFollower = `session_token=${tokFollower}`;
    const cookieStranger = `session_token=${tokStranger}`;
    const [hashFollower, hashStranger] = await Promise.all([
      sha256Hex(tokFollower),
      sha256Hex(tokStranger),
    ]);

    const pLegacyImg = `${mediaPrefix}_legacy_img`;
    const pJsonImgs = `${mediaPrefix}_json_imgs`;
    const pEmptyJson = `${mediaPrefix}_empty_json`;
    const pFollowersImg = `${mediaPrefix}_followers_img`;
    const pMutedImg = `${mediaPrefix}_muted_img`;
    const pOtherImg = `${mediaPrefix}_other_img`;
    const mutedWordId = `${mediaPrefix}_mw_1`;
    const createdPostIds = [
      pLegacyImg,
      pJsonImgs,
      pEmptyJson,
      pFollowersImg,
      pMutedImg,
      pOtherImg,
    ];
    const now = '2026-03-02T00:00:00.000Z';

    try {
      await rawDb.batch([
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, 'MediaFollower', 'seedF', ?, ?)`,
          )
          .bind(userFollower, `${userFollower}@example.com`, now, now),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
             VALUES (?, ?, 'MediaStranger', 'seedS', ?, ?)`,
          )
          .bind(userStranger, `${userStranger}@example.com`, now, now),
        rawDb
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
             VALUES (?, '', 'Follower bio', ?)`,
          )
          .bind(userFollower, now),
        rawDb
          .prepare(
            `INSERT INTO user_profiles (user_id, avatar_url, bio, updated_at)
             VALUES (?, '', 'Stranger bio', ?)`,
          )
          .bind(userStranger, now),
        rawDb
          .prepare(
            `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
             VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
          )
          .bind(hashFollower, userFollower, now),
        rawDb
          .prepare(
            `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
             VALUES (?, ?, '2030-01-01T00:00:00.000Z', ?)`,
          )
          .bind(hashStranger, userStranger, now),
        rawDb
          .prepare(
            `INSERT INTO user_follows (follower_id, following_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(userFollower, userMain, now),
        // 1. Legacy image_url only (oldest media post)
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, is_sensitive, created_at, updated_at)
             VALUES (?, ?, 'Legacy image post', '/api/uploads/legacy.png', '', '[]', 'public', 0, '2026-03-02T01:00:00.000Z', '2026-03-02T01:00:00.000Z')`,
          )
          .bind(pLegacyImg, userMain),
        // 2. images_json only (empty image_url)
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, is_sensitive, content_warning, created_at, updated_at)
             VALUES (?, ?, 'Multi image post', '', ?, '[]', 'public', 1, '剧透提醒', '2026-03-02T02:00:00.000Z', '2026-03-02T02:00:00.000Z')`,
          )
          .bind(
            pJsonImgs,
            userMain,
            JSON.stringify([
              { url: '/api/uploads/multi1.png', alt: 'first' },
              { url: '/api/uploads/multi2.png', alt: 'second' },
            ]),
          ),
        // 3. Empty images_json '[]' and empty image_url -> must be excluded
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, 'Empty array text post', '', '[]', '[]', 'public', '2026-03-02T02:30:00.000Z', '2026-03-02T02:30:00.000Z')`,
          )
          .bind(pEmptyJson, userMain),
        // 4. Followers-only media post
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, 'Followers only photo', '/api/uploads/followers.png', '', '[]', 'followers', '2026-03-02T03:00:00.000Z', '2026-03-02T03:00:00.000Z')`,
          )
          .bind(pFollowersImg, userMain),
        // 5. Public media post containing a word muted by userFollower
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, 'Contains spoilerword secret photo', '/api/uploads/muted.png', '', '[]', 'public', '2026-03-02T04:00:00.000Z', '2026-03-02T04:00:00.000Z')`,
          )
          .bind(pMutedImg, userMain),
        // 6. Another author's media post reposted by userMain -> must be excluded from userMain's media tab
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
             VALUES (?, ?, 'Other author photo', '/api/uploads/other.png', '', '[]', 'public', '2026-03-02T05:00:00.000Z', '2026-03-02T05:00:00.000Z')`,
          )
          .bind(pOtherImg, userOther),
        rawDb
          .prepare(
            `INSERT INTO post_reposts (post_id, user_id, created_at)
             VALUES (?, ?, '2026-03-02T05:05:00.000Z')`,
          )
          .bind(pOtherImg, userMain),
        // Muted word for userFollower
        rawDb
          .prepare(
            `INSERT INTO user_muted_words (id, user_id, keyword, target, actor_scope, mute_notifications, expires_at, created_at)
             VALUES (?, ?, 'spoilerword', 'both', 'all', 0, NULL, ?)`,
          )
          .bind(mutedWordId, userFollower, now),
      ]);

      // 1) Self profile mediaCount should include all 4 own media posts (excluding text-only, '[]', and repost)
      const selfProfileRes = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userMain}`, {
          headers: { cookie: cookieMain },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(selfProfileRes.status, 200);
      const selfProfile = (await selfProfileRes.json()) as {
        user: { mediaCount: number };
      };
      assert.equal(selfProfile.user.mediaCount, 4);

      // 2) Anonymous & stranger profile mediaCount should exclude followers-only media post (3 visible)
      const anonProfileRes = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userMain}`),
        { DB: rawDb } as never,
      );
      assert.equal(anonProfileRes.status, 200);
      const anonProfile = (await anonProfileRes.json()) as {
        user: { mediaCount: number };
      };
      assert.equal(anonProfile.user.mediaCount, 3);

      const followerProfileRes = await app.fetch(
        new Request(`http://127.0.0.1/api/users/${userMain}`, {
          headers: { cookie: cookieFollower },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(followerProfileRes.status, 200);
      const followerProfile = (await followerProfileRes.json()) as {
        user: { mediaCount: number };
      };
      assert.equal(followerProfile.user.mediaCount, 4);

      // 3) Self tab=media pagination + 3-statement DB.batch + DESC ordering + sensitive/CW hydration
      const selfTracker = createBatchTrackingDb(rawDb);
      const selfPage1Res = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userMain}/activity?tab=media&limit=2&offset=0`,
          { headers: { cookie: cookieMain } },
        ),
        { DB: selfTracker.db } as never,
      );
      assert.equal(selfPage1Res.status, 200);
      assert.equal(selfTracker.batchStatementCounts[0], 3);
      const selfPage1 = (await selfPage1Res.json()) as {
        tab: string;
        total: number;
        items: Array<{
          id: string;
          isSensitive: boolean;
          contentWarning: string;
          images: Array<{ url: string; alt: string }>;
        }>;
      };
      assert.equal(selfPage1.tab, 'media');
      assert.equal(selfPage1.total, 4);
      assert.deepEqual(
        selfPage1.items.map((p) => p.id),
        [pMutedImg, pFollowersImg],
      );

      const selfPage2Res = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userMain}/activity?tab=media&limit=2&offset=2`,
          { headers: { cookie: cookieMain } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(selfPage2Res.status, 200);
      const selfPage2 = (await selfPage2Res.json()) as {
        tab: string;
        total: number;
        items: Array<{
          id: string;
          isSensitive: boolean;
          contentWarning: string;
          images: Array<{ url: string; alt: string }>;
        }>;
      };
      assert.equal(selfPage2.total, 4);
      assert.deepEqual(
        selfPage2.items.map((p) => p.id),
        [pJsonImgs, pLegacyImg],
      );
      assert.equal(selfPage2.items[0].isSensitive, true);
      assert.equal(selfPage2.items[0].contentWarning, '剧透提醒');
      assert.equal(selfPage2.items[0].images.length, 2);

      // 4) Stranger viewer cannot see followers-only media post
      const strangerMediaRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userMain}/activity?tab=media&limit=20&offset=0`,
          { headers: { cookie: cookieStranger } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(strangerMediaRes.status, 200);
      const strangerMedia = (await strangerMediaRes.json()) as {
        total: number;
        items: Array<{ id: string }>;
      };
      assert.equal(strangerMedia.total, 3);
      assert.deepEqual(
        strangerMedia.items.map((p) => p.id),
        [pMutedImg, pJsonImgs, pLegacyImg],
      );

      // 5) Follower viewer sees followers-only media post, but muted word filters out pMutedImg
      const followerMediaRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userMain}/activity?tab=media&limit=20&offset=0`,
          { headers: { cookie: cookieFollower } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(followerMediaRes.status, 200);
      const followerMedia = (await followerMediaRes.json()) as {
        total: number;
        items: Array<{ id: string }>;
      };
      assert.equal(followerMedia.total, 3);
      assert.deepEqual(
        followerMedia.items.map((p) => p.id),
        [pFollowersImg, pJsonImgs, pLegacyImg],
      );

      // 6) Nonexistent user returns 404, user with no media returns empty list & total=0
      const missingRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${prefix}_missing_user/activity?tab=media`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(missingRes.status, 404);

      const emptyRes = await app.fetch(
        new Request(
          `http://127.0.0.1/api/users/${userEmpty}/activity?tab=media`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(emptyRes.status, 200);
      const emptyBody = (await emptyRes.json()) as {
        tab: string;
        items: unknown[];
        total: number;
      };
      assert.equal(emptyBody.tab, 'media');
      assert.deepEqual(emptyBody.items, []);
      assert.equal(emptyBody.total, 0);
    } finally {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM user_muted_words WHERE id = ?')
          .bind(mutedWordId),
        rawDb
          .prepare('DELETE FROM post_reposts WHERE post_id = ? AND user_id = ?')
          .bind(pOtherImg, userMain),
        rawDb
          .prepare(
            'DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?',
          )
          .bind(userFollower, userMain),
        ...createdPostIds.map((id) =>
          rawDb.prepare('DELETE FROM posts WHERE id = ?').bind(id),
        ),
        ...[userFollower, userStranger].map((uid) =>
          rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
        ),
        ...[userFollower, userStranger].map((uid) =>
          rawDb
            .prepare('DELETE FROM user_profiles WHERE user_id = ?')
            .bind(uid),
        ),
        ...[userFollower, userStranger].map((uid) =>
          rawDb.prepare('DELETE FROM users WHERE id = ?').bind(uid),
        ),
      ]);
    }
  });
});
