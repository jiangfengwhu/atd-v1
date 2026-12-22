import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, test } from '@playwright/test';

interface SqliteStatement {
  all(...params: unknown[]): Array<Record<string, unknown>>;
  get(...params: unknown[]): Record<string, unknown> | undefined;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (
    path: string,
    options?: { readOnly?: boolean },
  ) => SqliteDatabase;
};

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(CURRENT_DIR, '..', '..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'migrations');
const WRANGLER_D1_DIR = path.join(
  ROOT_DIR,
  '.wrangler/state/v3/d1/miniflare-D1DatabaseObject',
);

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

function findWranglerD1SqliteFile(): string {
  const files = fs
    .readdirSync(WRANGLER_D1_DIR)
    .filter((f) => f.endsWith('.sqlite'))
    .map((f) => path.join(WRANGLER_D1_DIR, f));
  if (files.length === 0) {
    throw new Error(
      `No local Wrangler D1 sqlite file found under ${WRANGLER_D1_DIR}`,
    );
  }
  files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return files[0];
}

function assertTopicStatsEqualRecomputation(tags?: string[]) {
  const dbPath = findWranglerD1SqliteFile();
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const recomputed = db
      .prepare(
        `SELECT
           je.value AS tag,
           COUNT(DISTINCT p.id) AS posts_count,
           SUM(
             10
             + COALESCE(p.likes_count, 0) * 3
             + COALESCE(p.comments_count, 0) * 4
             + COALESCE(pm.views_count, 0)
             + COALESCE(pm.bookmarks_count, 0) * 3
             + COALESCE(pm.shares_count, 0) * 3
           ) AS heat_score
         FROM posts p
         JOIN json_each(CASE WHEN json_valid(p.tags_json) THEN p.tags_json ELSE '[]' END) je
         LEFT JOIN post_metrics pm ON pm.post_id = p.id
         WHERE je.type = 'text' AND trim(je.value) != ''
         GROUP BY je.value
         ORDER BY heat_score DESC, posts_count DESC, je.value ASC`,
      )
      .all() as Array<{ tag: string; posts_count: number; heat_score: number }>;

    const actual = db
      .prepare(
        `SELECT tag, posts_count, heat_score
         FROM topic_stats
         WHERE posts_count > 0
         ORDER BY heat_score DESC, posts_count DESC, tag ASC`,
      )
      .all() as Array<{ tag: string; posts_count: number; heat_score: number }>;

    const filterSet = tags ? new Set(tags) : null;
    const filteredRecomputed = filterSet
      ? recomputed.filter((r) => filterSet.has(r.tag))
      : recomputed;
    const filteredActual = filterSet
      ? actual.filter((r) => filterSet.has(r.tag))
      : actual;

    expect(filteredActual).toEqual(filteredRecomputed);

    // Ensure no negative counters exist in topic_stats
    const negativeRow = db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM topic_stats WHERE posts_count < 0 OR heat_score < 0',
      )
      .get() as { cnt: number };
    expect(negativeRow.cnt).toBe(0);

    return new Map(filteredActual.map((r) => [r.tag, r]));
  } finally {
    db.close();
  }
}

test.describe
  .serial('post_tags index & topic_stats rollup verification', () => {
    test('1. Regression: EXPLAIN QUERY PLAN uses covering indexes and routes never scan json_each', async () => {
      const discoverSource = fs.readFileSync(
        path.join(ROOT_DIR, 'src/routes/discover.ts'),
        'utf8',
      );
      const postsSource = fs.readFileSync(
        path.join(ROOT_DIR, 'src/routes/posts.ts'),
        'utf8',
      );

      expect(
        discoverSource,
        'discover.ts must not revert to json_each',
      ).not.toContain('json_each');
      expect(
        postsSource,
        'posts.ts must not revert to json_each',
      ).not.toContain('json_each');

      const db = new DatabaseSync(':memory:');
      try {
        const migrationFiles = fs
          .readdirSync(MIGRATIONS_DIR)
          .filter((f) => f.endsWith('.sql'))
          .sort();
        for (const file of migrationFiles) {
          db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
        }

        // Re-running migration 0011 must be idempotent
        const tagMigration = migrationFiles.find((f) => f.startsWith('0011_'));
        expect(tagMigration).toBeTruthy();
        db.exec(
          fs.readFileSync(path.join(MIGRATIONS_DIR, tagMigration!), 'utf8'),
        );

        const topicsPlan = db
          .prepare(
            `EXPLAIN QUERY PLAN
           SELECT tag, posts_count, heat_score
           FROM topic_stats
           WHERE posts_count > 0
           ORDER BY heat_score DESC, posts_count DESC, tag ASC
           LIMIT ?`,
          )
          .all(6)
          .map((r) => String(r.detail))
          .join('\n');

        expect(topicsPlan).toContain(
          'SCAN topic_stats USING COVERING INDEX idx_topic_stats_rank',
        );
        expect(topicsPlan).not.toMatch(/TEMP B-TREE|json_each/i);

        const countPlan = db
          .prepare(
            `EXPLAIN QUERY PLAN
           SELECT COUNT(*) AS total
           FROM post_tags pt
           WHERE pt.tag = ?`,
          )
          .all('摄影美学')
          .map((r) => String(r.detail))
          .join('\n');

        expect(countPlan).toContain(
          'SEARCH pt USING COVERING INDEX idx_post_tags_tag_created',
        );
        expect(countPlan).not.toMatch(/json_each|SCAN p\b/i);

        const listPlan = db
          .prepare(
            `EXPLAIN QUERY PLAN
           SELECT p.id, p.author_id, p.content, p.image_url, p.tags_json,
                  p.likes_count, p.comments_count, p.created_at,
                  COALESCE(pm.views_count, 0) AS views_count,
                  COALESCE(pm.bookmarks_count, 0) AS bookmarks_count,
                  COALESCE(pm.shares_count, 0) AS shares_count,
                  u.nickname AS author_nickname, u.avatar_seed AS author_avatar_seed,
                  COALESCE(up.avatar_url, '') AS author_avatar_url,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                  COALESCE(oa.badge_label, '') AS author_official_badge,
                  0 AS liked_by_me,
                  0 AS bookmarked_by_me
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           JOIN users u ON u.id = p.author_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           LEFT JOIN post_metrics pm ON pm.post_id = p.id
           WHERE pt.tag = ?
           ORDER BY pt.post_created_at DESC
           LIMIT ? OFFSET ?`,
          )
          .all('摄影美学', 24, 0)
          .map((r) => String(r.detail))
          .join('\n');

        expect(listPlan).toContain(
          'SEARCH pt USING COVERING INDEX idx_post_tags_tag_created',
        );
        expect(listPlan).not.toMatch(/TEMP B-TREE|json_each|SCAN p\b/i);
      } finally {
        db.close();
      }
    });

    test('2. Lifecycle: create, like/unlike, bookmark/unbookmark, comment/reply, view, share, and delete keep topic_stats equal to recomputation', async ({
      page,
      browser,
    }) => {
      const suffix = Date.now().toString().slice(-6);
      const tagA = `索引话题A${suffix}`;
      const tagB = `索引话题B${suffix}`;

      const otherCtx = await browser.newContext();
      try {
        await loginUser(page.request, makeEmail('tag-author'), '标签作者');
        await loginUser(otherCtx.request, makeEmail('tag-reader'), '标签读者');

        // 1. Create post with two tags -> base heat_score = 10, posts_count = 1
        const createRes = await page.request.post('/api/posts', {
          data: {
            content: `测试 post_tags 与 topic_stats 实时一致性 #${tagA}`,
            tags: [tagA, tagB, tagA], // duplicate tagA must be deduplicated
          },
        });
        expect(createRes.status()).toBe(201);
        const created = await createRes.json();
        const postId = created.post.id as string;
        expect(created.post.tags).toEqual([tagA, tagB]);

        let statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)).toEqual({
          tag: tagA,
          posts_count: 1,
          heat_score: 10,
        });
        expect(statsMap.get(tagB)).toEqual({
          tag: tagB,
          posts_count: 1,
          heat_score: 10,
        });

        // Verify tag-filtered feed (latest & hot)
        const latestFeed = await (
          await page.request.get(
            `/api/posts?tag=${encodeURIComponent(tagA)}&sort=latest`,
          )
        ).json();
        expect(latestFeed.total).toBe(1);
        expect(latestFeed.posts[0].id).toBe(postId);

        const hotFeed = await (
          await page.request.get(
            `/api/posts?tag=${encodeURIComponent(tagB)}&sort=hot`,
          )
        ).json();
        expect(hotFeed.total).toBe(1);
        expect(hotFeed.posts[0].id).toBe(postId);

        // 2. Like (+3 -> 13) then unlike (-3 -> 10) then like (+3 -> 13)
        expect(
          (await otherCtx.request.post(`/api/posts/${postId}/like`)).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(13);

        expect(
          (await otherCtx.request.post(`/api/posts/${postId}/like`)).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(10);

        expect(
          (await otherCtx.request.post(`/api/posts/${postId}/like`)).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(13);

        // 3. Bookmark (+3 -> 16) then unbookmark (-3 -> 13) then bookmark (+3 -> 16)
        expect(
          (
            await otherCtx.request.post(`/api/posts/${postId}/bookmark`)
          ).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(16);

        expect(
          (
            await otherCtx.request.post(`/api/posts/${postId}/bookmark`)
          ).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(13);

        expect(
          (
            await otherCtx.request.post(`/api/posts/${postId}/bookmark`)
          ).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(16);

        // 4. Add comment (+4 -> 20) and reply (+4 -> 24)
        const commentRes = await otherCtx.request.post(
          `/api/posts/${postId}/comments`,
          {
            data: { content: '这是一条测试评论' },
          },
        );
        expect(commentRes.status()).toBe(201);
        const commentId = (await commentRes.json()).comment.id as string;
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(20);

        const replyRes = await page.request.post(
          `/api/posts/${postId}/comments/${commentId}/replies`,
          { data: { content: '这是一条测试回复' } },
        );
        expect(replyRes.status()).toBe(201);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(24);

        // 5. Record views (+1 each -> 26)
        expect(
          (await page.request.post(`/api/posts/${postId}/view`)).status(),
        ).toBe(200);
        expect(
          (await otherCtx.request.post(`/api/posts/${postId}/view`)).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(26);

        // 6. Record share (+3 -> 29)
        expect(
          (
            await otherCtx.request.post(`/api/posts/${postId}/share`, {
              data: { channel: 'copy_link' },
            })
          ).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.get(tagA)?.heat_score).toBe(29);
        expect(statsMap.get(tagB)?.heat_score).toBe(29);

        // Also verify entire topic_stats table matches full recomputation
        assertTopicStatsEqualRecomputation();

        // 7. Delete post -> topic_stats removes tagA & tagB, feed returns 0
        expect(
          (await page.request.delete(`/api/posts/${postId}`)).status(),
        ).toBe(200);
        statsMap = assertTopicStatsEqualRecomputation([tagA, tagB]);
        expect(statsMap.has(tagA)).toBe(false);
        expect(statsMap.has(tagB)).toBe(false);

        const afterDeleteFeed = await (
          await page.request.get(`/api/posts?tag=${encodeURIComponent(tagA)}`)
        ).json();
        expect(afterDeleteFeed.total).toBe(0);
        expect(afterDeleteFeed.posts).toHaveLength(0);

        // Verify entire topic_stats table still matches full recomputation
        assertTopicStatsEqualRecomputation();
      } finally {
        await otherCtx.close();
      }
    });
  });
