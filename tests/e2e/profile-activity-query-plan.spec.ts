import fs from 'node:fs';
import path from 'node:path';
import { type APIRequestContext, expect, test } from '@playwright/test';
import { PROFILE_ACTIVITY_QUERIES } from '../../src/routes/users';

interface SqliteStatement {
  all(...params: unknown[]): Array<Record<string, unknown>>;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

async function openInMemorySqlite(): Promise<SqliteDatabase> {
  const specifier = `node:${'sqlite'}`;
  const mod = (await import(specifier)) as {
    DatabaseSync: new (filename: string) => SqliteDatabase;
  };
  return new mod.DatabaseSync(':memory:');
}

function applyAllMigrations(db: SqliteDatabase): void {
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    db.exec(sql);
  }
}

function explainQueryPlan(
  db: SqliteDatabase,
  sql: string,
  params: unknown[],
): string[] {
  const rows = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params);
  return rows.map((row) => String(row.detail ?? ''));
}

function assertNoTableScan(
  plan: string[],
  forbiddenAliases: string[],
  queryName: string,
): void {
  for (const line of plan) {
    for (const alias of forbiddenAliases) {
      const pattern = new RegExp(`^SCAN\\s+${alias}(\\b|$)`, 'i');
      expect(
        pattern.test(line),
        `[${queryName}] unexpected full table scan "${line}" for "${alias}". Full plan:\n${plan.join('\n')}`,
      ).toBe(false);
    }
  }
}

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe('Profile & activity query plan and UNION replies regression suite', () => {
  test('EXPLAIN QUERY PLAN uses composite indexes and UNION CTE with zero full table scans', async () => {
    const db = await openInMemorySqlite();
    try {
      applyAllMigrations(db);

      // 1) GET /api/users/:id — likes count
      const likesCountPlan = explainQueryPlan(
        db,
        PROFILE_ACTIVITY_QUERIES.profileLikesCount,
        ['u-1'],
      );
      assertNoTableScan(likesCountPlan, ['post_likes'], 'profileLikesCount');
      expect(likesCountPlan.join('\n')).toContain(
        'SEARCH post_likes USING COVERING INDEX idx_post_likes_user_created',
      );

      // 2) GET /api/users/:id — comments count
      const commentsCountPlan = explainQueryPlan(
        db,
        PROFILE_ACTIVITY_QUERIES.profileCommentsCount,
        ['u-1'],
      );
      assertNoTableScan(
        commentsCountPlan,
        ['comments'],
        'profileCommentsCount',
      );
      expect(commentsCountPlan.join('\n')).toContain(
        'SEARCH comments USING COVERING INDEX idx_comments_author_created',
      );

      // 3) GET /api/users/:id/activity?tab=posts (auth & anon)
      for (const [name, sql, params] of [
        [
          'activityPostsListAuth',
          PROFILE_ACTIVITY_QUERIES.activityPostsListAuth,
          ['u-viewer', 'u-viewer', 'u-1', 20, 0],
        ],
        [
          'activityPostsListAnon',
          PROFILE_ACTIVITY_QUERIES.activityPostsListAnon,
          ['u-1', 20, 0],
        ],
      ] as const) {
        const plan = explainQueryPlan(db, sql, [...params]);
        assertNoTableScan(plan, ['posts', 'p'], name);
        expect(
          plan.join('\n'),
          `${name} should use idx_posts_author_created`,
        ).toContain('idx_posts_author_created');
        expect(
          plan.join('\n'),
          `${name} should not use temp B-tree for ORDER BY`,
        ).not.toContain('USE TEMP B-TREE FOR ORDER BY');
      }

      // 4) GET /api/users/:id/activity?tab=likes (count, auth & anon)
      const activityLikesCountPlan = explainQueryPlan(
        db,
        PROFILE_ACTIVITY_QUERIES.activityLikesCount,
        ['u-1'],
      );
      assertNoTableScan(
        activityLikesCountPlan,
        ['post_likes', 'pl'],
        'activityLikesCount',
      );
      expect(activityLikesCountPlan.join('\n')).toContain(
        'idx_post_likes_user_created',
      );

      for (const [name, sql, params] of [
        [
          'activityLikesListAuth',
          PROFILE_ACTIVITY_QUERIES.activityLikesListAuth,
          ['u-viewer', 'u-viewer', 'u-1', 20, 0],
        ],
        [
          'activityLikesListAnon',
          PROFILE_ACTIVITY_QUERIES.activityLikesListAnon,
          ['u-1', 20, 0],
        ],
      ] as const) {
        const plan = explainQueryPlan(db, sql, [...params]);
        assertNoTableScan(plan, ['post_likes', 'pl', 'posts', 'p'], name);
        expect(
          plan.join('\n'),
          `${name} should use idx_post_likes_user_created`,
        ).toContain('idx_post_likes_user_created');
        expect(
          plan.join('\n'),
          `${name} should not use temp B-tree for ORDER BY`,
        ).not.toContain('USE TEMP B-TREE FOR ORDER BY');
      }

      // 5) GET /api/users/:id/activity?tab=comments (count & list)
      const activityCommentsCountPlan = explainQueryPlan(
        db,
        PROFILE_ACTIVITY_QUERIES.activityCommentsCount,
        ['u-1'],
      );
      assertNoTableScan(
        activityCommentsCountPlan,
        ['comments', 'cm'],
        'activityCommentsCount',
      );
      expect(activityCommentsCountPlan.join('\n')).toContain(
        'idx_comments_author_created',
      );

      const activityCommentsListPlan = explainQueryPlan(
        db,
        PROFILE_ACTIVITY_QUERIES.activityCommentsList,
        ['u-1', 20, 0],
      );
      assertNoTableScan(
        activityCommentsListPlan,
        ['comments', 'cm', 'posts', 'p'],
        'activityCommentsList',
      );
      expect(activityCommentsListPlan.join('\n')).toContain(
        'idx_comments_author_created',
      );
      expect(activityCommentsListPlan.join('\n')).not.toContain(
        'USE TEMP B-TREE FOR ORDER BY',
      );

      // 6 & 7) Replies count (profile & activity) and replies list
      for (const [name, sql, params] of [
        [
          'profileRepliesCount',
          PROFILE_ACTIVITY_QUERIES.profileRepliesCount,
          ['u-1', 'u-1', 'u-1'],
        ],
        [
          'activityRepliesCount',
          PROFILE_ACTIVITY_QUERIES.activityRepliesCount,
          ['u-1', 'u-1', 'u-1'],
        ],
        [
          'activityRepliesList',
          PROFILE_ACTIVITY_QUERIES.activityRepliesList,
          ['u-1', 'u-1', 'u-1', 20, 0],
        ],
      ] as const) {
        const plan = explainQueryPlan(db, sql, [...params]);
        const joined = plan.join('\n');
        assertNoTableScan(
          plan,
          ['comment_replies', 'cr', 'comments', 'cm', 'posts', 'p'],
          name,
        );
        expect(
          joined,
          `${name} should seek idx_comment_replies_author`,
        ).toContain('idx_comment_replies_author');
        expect(
          joined,
          `${name} should seek idx_comment_replies_reply_to_created`,
        ).toContain('idx_comment_replies_reply_to_created');
        expect(
          joined,
          `${name} should seek idx_comments_author_created`,
        ).toContain('idx_comments_author_created');
        expect(
          joined,
          `${name} should seek idx_comment_replies_comment`,
        ).toContain('idx_comment_replies_comment');
      }
    } finally {
      db.close();
    }
  });

  test('UNION replies queries deduplicate self-replies and preserve orphan filtering', async () => {
    const db = await openInMemorySqlite();
    try {
      applyAllMigrations(db);

      const now = '2026-01-01T00:00:00.000Z';
      db.prepare(
        'INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run('u-a', 'a@example.com', 'UserA', 'seed-a', now, now);
      db.prepare(
        'INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run('u-b', 'b@example.com', 'UserB', 'seed-b', now, now);
      db.prepare(
        'INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run('p-1', 'u-a', 'Post 1', '', '[]', 0, 1, now, now);
      db.prepare(
        'INSERT INTO comments (id, post_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run('c-1', 'p-1', 'u-a', 'Comment by A', now);

      // Self-reply matching all 3 UNION branches: cr.author_id=u-a, cm.author_id=u-a, cr.reply_to_user_id=u-a
      db.prepare(
        'INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(
        'r-self',
        'c-1',
        'p-1',
        'u-a',
        'u-a',
        'Self reply',
        '2026-01-01T00:01:00.000Z',
      );

      // Received reply from UserB on UserA's comment
      db.prepare(
        'INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(
        'r-recv',
        'c-1',
        'p-1',
        'u-b',
        'u-a',
        'Reply from B',
        '2026-01-01T00:02:00.000Z',
      );

      // Orphan reply pointing to a missing comment (must be excluded by both profile and activity counts)
      db.prepare(
        'INSERT INTO comment_replies (id, comment_id, post_id, author_id, reply_to_user_id, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(
        'r-orphan',
        'c-missing',
        'p-1',
        'u-a',
        null,
        'Orphan',
        '2026-01-01T00:03:00.000Z',
      );

      const profileCount = db
        .prepare(PROFILE_ACTIVITY_QUERIES.profileRepliesCount)
        .get('u-a', 'u-a', 'u-a');
      expect(Number(profileCount?.cnt)).toBe(2);

      const activityCount = db
        .prepare(PROFILE_ACTIVITY_QUERIES.activityRepliesCount)
        .get('u-a', 'u-a', 'u-a');
      expect(Number(activityCount?.total)).toBe(2);

      const activityRows = db
        .prepare(PROFILE_ACTIVITY_QUERIES.activityRepliesList)
        .all('u-a', 'u-a', 'u-a', 20, 0);
      expect(activityRows.map((r) => r.id)).toEqual(['r-recv', 'r-self']);
    } finally {
      db.close();
    }
  });

  test('GET /api/users/:id and /activity return exact counts, order, and self-reply deduplication', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    try {
      const userA = await loginUser(
        ctxA.request,
        makeEmail('idx-a'),
        'IndexUserA',
      );
      const userB = await loginUser(
        ctxB.request,
        makeEmail('idx-b'),
        'IndexUserB',
      );

      // User A creates a post
      const postRes = await ctxA.request.post('/api/posts', {
        data: { content: 'Indexed profile activity test post' },
      });
      expect(postRes.status()).toBe(201);
      const { post } = await postRes.json();

      // User B likes User A's post
      const likeRes = await ctxB.request.post(`/api/posts/${post.id}/like`);
      expect(likeRes.status()).toBe(200);

      // User A comments on their own post
      const commentRes = await ctxA.request.post(
        `/api/posts/${post.id}/comments`,
        {
          data: { content: 'Top-level comment by A' },
        },
      );
      expect(commentRes.status()).toBe(201);
      const { comment } = await commentRes.json();

      // User A replies to their own comment (self-reply matching multiple UNION branches)
      const selfReplyRes = await ctxA.request.post(
        `/api/posts/${post.id}/comments/${comment.id}/replies`,
        { data: { content: 'Self reply by A', replyToUserId: userA.id } },
      );
      expect(selfReplyRes.status()).toBe(201);

      // User B replies to User A's comment
      const bReplyRes = await ctxB.request.post(
        `/api/posts/${post.id}/comments/${comment.id}/replies`,
        { data: { content: 'Reply from B to A', replyToUserId: userA.id } },
      );
      expect(bReplyRes.status()).toBe(201);

      // Verify GET /api/users/:id counts for User A
      const profileRes = await ctxA.request.get(`/api/users/${userA.id}`);
      expect(profileRes.status()).toBe(200);
      const profileJson = await profileRes.json();
      expect(profileJson.user.postsCount).toBe(1);
      expect(profileJson.user.commentsCount).toBe(1);
      expect(profileJson.user.repliesCount).toBe(2);

      // Verify GET /api/users/:id/activity?tab=replies deduplication & direction
      const repliesRes = await ctxA.request.get(
        `/api/users/${userA.id}/activity?tab=replies`,
      );
      expect(repliesRes.status()).toBe(200);
      const repliesJson = await repliesRes.json();
      expect(repliesJson.total).toBe(2);
      expect(repliesJson.items).toHaveLength(2);
      expect(repliesJson.items[0].content).toBe('Reply from B to A');
      expect(repliesJson.items[0].direction).toBe('received');
      expect(repliesJson.items[1].content).toBe('Self reply by A');
      expect(repliesJson.items[1].direction).toBe('sent');

      // Verify User B likes tab
      const likesRes = await ctxB.request.get(
        `/api/users/${userB.id}/activity?tab=likes`,
      );
      expect(likesRes.status()).toBe(200);
      const likesJson = await likesRes.json();
      expect(likesJson.total).toBe(1);
      expect(likesJson.items[0].id).toBe(post.id);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('switching to another user profile from likes tab sends only 1 activity request with tab=posts', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Math.random().toString(36).slice(2, 6);
    const userANick = `切人源用户${suffix}`;
    const userBNick = `切人目标用户${suffix}`;
    const postMarker = `切人标签竞态验证帖-${Date.now()}-${suffix}`;

    let userBId = '';
    const ctxB = await browser.newContext();
    try {
      const userB = await loginUser(
        ctxB.request,
        makeEmail('tab-race-b'),
        userBNick,
      );
      userBId = userB.id;
      const createRes = await ctxB.request.post('/api/posts', {
        data: {
          content: `${postMarker} 验证从 likes 标签跳转作者主页无竞态请求`,
        },
      });
      expect(createRes.status()).toBe(201);
      const { post } = await createRes.json();

      await loginUser(page.request, makeEmail('tab-race-a'), userANick);
      const likeRes = await page.request.post(`/api/posts/${post.id}/like`);
      expect(likeRes.status()).toBe(200);
    } finally {
      await ctxB.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: userANick })).toBeVisible({
      timeout: 10000,
    });

    // Switch to likes tab and wait for User B's liked post card
    await page.getByRole('tab', { name: /点赞/ }).click();
    const likedCard = page
      .locator('main article:visible')
      .filter({ hasText: postMarker })
      .first();
    await expect(likedCard).toBeVisible({ timeout: 10000 });

    // Record all activity requests for User B after clicking their author link
    const userBActivityTabs: string[] = [];
    const encodedUserBId = encodeURIComponent(userBId);
    page.on('request', (req) => {
      if (req.method() !== 'GET') return;
      const url = new URL(req.url());
      if (url.pathname === `/api/users/${encodedUserBId}/activity`) {
        userBActivityTabs.push(url.searchParams.get('tab') ?? '');
      }
    });

    // Click User B's author button/link inside the liked post card
    await likedCard.getByText(userBNick, { exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/users/${encodedUserBId}$`));
    await expect(page.getByRole('heading', { name: userBNick })).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page
        .locator('main article:visible')
        .filter({ hasText: postMarker })
        .first(),
    ).toBeVisible({ timeout: 10000 });

    // Give any stray effect a moment to fire if there were a race
    await page.waitForTimeout(300);

    // Must have sent exactly 1 activity request with tab=posts and 0 with tab=likes
    expect(userBActivityTabs).toEqual(['posts']);
    expect(pageErrors).toEqual([]);
  });
});
