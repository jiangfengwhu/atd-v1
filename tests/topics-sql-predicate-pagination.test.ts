import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  isIndexableTopic,
  type TopicIndexabilityThresholds,
} from '../shared/topic-taxonomy';
import {
  buildHomeSeoDocument,
  buildTopicsIndexSeoDocument,
  TOPICS_INDEX_SEO_PAGE_SIZE,
} from '../src/lib/edge-seo';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import { discoverRoutes } from '../src/routes/discover';
import type { AppEnv } from '../src/types';

interface SqliteMemoryDb {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: unknown[]): Array<Record<string, unknown>>;
    get(...params: unknown[]): Record<string, unknown> | undefined;
    run(...params: unknown[]): unknown;
  };
  close(): void;
}

interface RecordedQuery {
  sql: string;
  params: unknown[];
}

async function openFullMigratedMemoryDb(): Promise<SqliteMemoryDb> {
  const sqliteModName = 'node:sqlite';
  const { DatabaseSync } = (await import(sqliteModName)) as {
    DatabaseSync: new (filename: string) => SqliteMemoryDb;
  };
  const memDb = new DatabaseSync(':memory:');
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    memDb.exec(sql);
  }
  return memDb;
}

function createSqliteD1Adapter(memDb: SqliteMemoryDb) {
  const recordedQueries: RecordedQuery[] = [];
  const recordedBatches: RecordedQuery[][] = [];

  const db = {
    prepare(sql: string) {
      const makeStmt = (params: unknown[]) => ({
        sql,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first<T = unknown>(): Promise<T | null> {
          recordedQueries.push({ sql, params });
          const row = memDb.prepare(sql).get(...params);
          return (row ?? null) as T | null;
        },
        async all<T = unknown>(): Promise<D1Result<T>> {
          recordedQueries.push({ sql, params });
          const results = memDb.prepare(sql).all(...params) as T[];
          return {
            results,
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
        async run(): Promise<D1Result> {
          recordedQueries.push({ sql, params });
          memDb.prepare(sql).run(...params);
          return {
            results: [],
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      const batchLog: RecordedQuery[] = [];
      const results = statements.map((stmt) => {
        const raw = stmt as unknown as { sql: string; params: unknown[] };
        const entry = { sql: raw.sql, params: raw.params };
        recordedQueries.push(entry);
        batchLog.push(entry);
        const rows = memDb.prepare(raw.sql).all(...raw.params) as T[];
        return {
          results: rows,
          success: true as const,
          meta: {} as D1Result['meta'],
        };
      });
      recordedBatches.push(batchLog);
      return results;
    },
  } as unknown as D1Database;

  return { db, recordedQueries, recordedBatches };
}

function explainQueryPlan(
  memDb: SqliteMemoryDb,
  sql: string,
  params: unknown[],
): string {
  return memDb
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...params)
    .map((row) => String(row.detail ?? ''))
    .join('\n');
}

describe('topics SQL predicate pushdown, CROSS JOIN ordering, and DB-side pagination', () => {
  it('verifies EXPLAIN QUERY PLAN for /topics and /api/discover/topics/directory on full migrated schema', async () => {
    invalidatePublicApiCache('discover:topics-directory');
    const memDb = await openFullMigratedMemoryDb();
    try {
      const { db, recordedBatches } = createSqliteD1Adapter(memDb);

      // 1. /topics Edge SEO query plan
      const doc = await buildTopicsIndexSeoDocument(
        db,
        'https://example.com',
        new URLSearchParams('page=2'),
        { visitorMode: 'crawler' },
      );
      assert.equal(doc.status, 200);
      assert.equal(
        recordedBatches.length,
        1,
        'Expected buildTopicsIndexSeoDocument to execute a single db.batch',
      );
      const topicsBatch = recordedBatches[0];
      assert.equal(
        topicsBatch.length,
        3,
        'Expected 3 statements in buildTopicsIndexSeoDocument batch (site_name, COUNT, paged SELECT)',
      );

      const topicsCountQuery = topicsBatch[1];
      const topicsPageQuery = topicsBatch[2];
      assert.match(topicsCountQuery.sql, /SELECT\s+COUNT\(\*\)\s+AS\s+cnt/i);
      assert.match(topicsPageQuery.sql, /\bLIMIT\s+\?\s+OFFSET\s+\?/i);
      assert.ok(
        topicsCountQuery.params.length === 2,
        `Expected 2 threshold bind params for COUNT, got ${topicsCountQuery.params.length}`,
      );
      assert.ok(
        topicsPageQuery.params.length === 4,
        `Expected 4 bind params (pillarMin, nonPillarMin, limit, offset), got ${topicsPageQuery.params.length}`,
      );
      assert.equal(topicsPageQuery.params[2], TOPICS_INDEX_SEO_PAGE_SIZE);
      assert.equal(topicsPageQuery.params[3], TOPICS_INDEX_SEO_PAGE_SIZE);

      for (const [label, q] of [
        ['topics COUNT(*)', topicsCountQuery],
        ['topics paged SELECT', topicsPageQuery],
      ] as const) {
        const plan = explainQueryPlan(memDb, q.sql, q.params);
        const ptIdx = plan.indexOf(
          'SEARCH pt USING COVERING INDEX idx_post_tags_tag_created (tag=?)',
        );
        const pIdx = plan.indexOf('SEARCH p USING INDEX');
        const uIdx = plan.indexOf('SEARCH u USING INDEX');
        assert.ok(
          ptIdx !== -1,
          `Expected ${label} to drive EXISTS via idx_post_tags_tag_created, got:\n${plan}`,
        );
        assert.ok(
          pIdx > ptIdx && uIdx > pIdx,
          `Expected ${label} inner join order post_tags -> posts -> users, got:\n${plan}`,
        );
        assert.ok(
          !plan.includes('idx_posts_visibility_updated_at'),
          `Expected ${label} NOT to scan idx_posts_visibility_updated_at, got:\n${plan}`,
        );
        assert.ok(
          !plan.includes('USE TEMP B-TREE FOR ORDER BY'),
          `Expected ${label} NOT to use temp B-tree sort, got:\n${plan}`,
        );
      }

      const topicsPagePlan = explainQueryPlan(
        memDb,
        topicsPageQuery.sql,
        topicsPageQuery.params,
      );
      assert.match(
        topicsPagePlan,
        /SCAN ts USING INDEX idx_topic_stats_rank/,
        `Expected /topics paged query to scan idx_topic_stats_rank, got:\n${topicsPagePlan}`,
      );

      // 2. /api/discover/topics/directory query plan
      const app = new Hono<AppEnv>();
      app.route('/api/discover', discoverRoutes);
      const dirRes = await app.fetch(
        new Request(
          'https://example.com/api/discover/topics/directory?page=2&limit=10',
        ),
        { DB: db } as never,
      );
      assert.equal(dirRes.status, 200);
      assert.equal(
        recordedBatches.length,
        2,
        'Expected /api/discover/topics/directory to execute a single db.batch',
      );
      const dirBatch = recordedBatches[1];
      assert.equal(
        dirBatch.length,
        2,
        'Expected 2 statements in /api/discover/topics/directory batch (COUNT, paged SELECT)',
      );

      const dirCountQuery = dirBatch[0];
      const dirPageQuery = dirBatch[1];
      assert.match(dirCountQuery.sql, /SELECT\s+COUNT\(\*\)\s+AS\s+cnt/i);
      assert.match(dirPageQuery.sql, /\bLIMIT\s+\?\s+OFFSET\s+\?/i);
      assert.match(
        dirPageQuery.sql,
        /EXISTS\s*\(\s*SELECT\s+1\s+FROM\s+post_tags\s+pt/i,
        'Expected /api/discover/topics/directory to verify public indexable post existence via INDEXABLE_TOPICS_FROM_WHERE',
      );
      assert.deepEqual(dirPageQuery.params.slice(2), [10, 10]);

      for (const [label, q] of [
        ['/api/discover/topics/directory COUNT', dirCountQuery],
        ['/api/discover/topics/directory PAGE', dirPageQuery],
      ] as const) {
        const plan = explainQueryPlan(memDb, q.sql, q.params);
        assert.match(
          plan,
          /SEARCH pt USING COVERING INDEX idx_post_tags_tag_created/,
          `Expected ${label} EXISTS to use idx_post_tags_tag_created, got:\n${plan}`,
        );
        assert.ok(
          !plan.includes('idx_posts_visibility_updated_at'),
          `Expected ${label} NOT to scan idx_posts_visibility_updated_at, got:\n${plan}`,
        );
        assert.ok(
          !plan.includes('USE TEMP B-TREE FOR ORDER BY'),
          `Expected ${label} NOT to use temp B-tree sort, got:\n${plan}`,
        );
      }

      const dirPagePlan = explainQueryPlan(
        memDb,
        dirPageQuery.sql,
        dirPageQuery.params,
      );
      assert.match(
        dirPagePlan,
        /idx_topic_stats_rank/,
        `Expected /api/discover/topics/directory paged query to use idx_topic_stats_rank, got:\n${dirPagePlan}`,
      );
      assert.ok(
        !dirPagePlan.includes('USE TEMP B-TREE FOR ORDER BY'),
        `Expected /api/discover/topics/directory NOT to use temp B-tree sort, got:\n${dirPagePlan}`,
      );
    } finally {
      memDb.close();
    }
  });

  it('enforces pillar/non-pillar boundaries, case/# normalization, author visibility, dynamic thresholds, and pagination across /topics and /api/discover/topics/directory', async () => {
    invalidatePublicApiCache('discover:topics-directory');
    const memDb = await openFullMigratedMemoryDb();
    try {
      memDb.exec(`
        DELETE FROM post_tags;
        DELETE FROM topic_stats;
        DELETE FROM posts;
        DELETE FROM users;
      `);

      const baseTs = '2026-09-01T00:00:00.000Z';
      memDb.exec(`
        INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, posts_count, created_at, updated_at) VALUES
          ('u_active', 'a@example.com', 'Active', 's1', 'active', 0, 0, 0, 10, '${baseTs}', '${baseTs}'),
          ('u_noindex', 'n@example.com', 'NoIndex', 's2', 'active', 0, 1, 0, 10, '${baseTs}', '${baseTs}'),
          ('u_hidden', 'h@example.com', 'Hidden', 's3', 'active', 0, 0, 1, 10, '${baseTs}', '${baseTs}'),
          ('u_deact', 'd@example.com', 'Deact', 's4', 'deactivated', 0, 0, 0, 10, '${baseTs}', '${baseTs}');

        INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at) VALUES
          ('p_pub', 'u_active', 'public post', 'public', '${baseTs}', '${baseTs}'),
          ('p_followers', 'u_active', 'followers post', 'followers', '${baseTs}', '${baseTs}'),
          ('p_noindex', 'u_noindex', 'noindex author post', 'public', '${baseTs}', '${baseTs}'),
          ('p_hidden', 'u_hidden', 'hidden author post', 'public', '${baseTs}', '${baseTs}'),
          ('p_deact', 'u_deact', 'deact author post', 'public', '${baseTs}', '${baseTs}');
      `);

      const fixtures: Array<{
        tag: string;
        postsCount: number;
        heatScore: number;
        postId: string;
        hasIndexablePublicPost: boolean;
      }> = [
        {
          tag: '网络安全',
          postsCount: 2,
          heatScore: 1000,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: 'openai',
          postsCount: 2,
          heatScore: 950,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: ' #Claude ',
          postsCount: 3,
          heatScore: 900,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: 'GTA6',
          postsCount: 1,
          heatScore: 880,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: '非支柱四帖',
          postsCount: 4,
          heatScore: 860,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: '非支柱五帖',
          postsCount: 5,
          heatScore: 840,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: '非支柱八帖',
          postsCount: 8,
          heatScore: 820,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: '###',
          postsCount: 20,
          heatScore: 9999,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: '   ',
          postsCount: 20,
          heatScore: 9998,
          postId: 'p_pub',
          hasIndexablePublicPost: true,
        },
        {
          tag: '仅私密帖话题',
          postsCount: 10,
          heatScore: 9900,
          postId: 'p_followers',
          hasIndexablePublicPost: false,
        },
        {
          tag: '仅Noindex作者',
          postsCount: 10,
          heatScore: 9800,
          postId: 'p_noindex',
          hasIndexablePublicPost: false,
        },
        {
          tag: '仅登出隐藏作者',
          postsCount: 10,
          heatScore: 9700,
          postId: 'p_hidden',
          hasIndexablePublicPost: false,
        },
        {
          tag: '仅停用作者',
          postsCount: 10,
          heatScore: 9600,
          postId: 'p_deact',
          hasIndexablePublicPost: false,
        },
      ];

      for (const f of fixtures) {
        memDb
          .prepare(
            'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, ?, ?, ?)',
          )
          .run(f.tag, f.postsCount, f.heatScore, baseTs);
        memDb
          .prepare(
            'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .run(f.postId, f.tag, baseTs);
      }

      const { db } = createSqliteD1Adapter(memDb);
      const app = new Hono<AppEnv>();
      app.route('/api/discover', discoverRoutes);

      const thresholdConfigs: Array<{
        label: string;
        thresholds: TopicIndexabilityThresholds;
        envOverrides: Record<string, string>;
      }> = [
        {
          label: 'default (2/5)',
          thresholds: { pillarMinPosts: 2, nonPillarMinPosts: 5 },
          envOverrides: {},
        },
        {
          label: 'stricter (3/6)',
          thresholds: { pillarMinPosts: 3, nonPillarMinPosts: 6 },
          envOverrides: {
            MIN_INDEXABLE_TOPIC_POSTS: '3',
            MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '6',
          },
        },
        {
          label: 'inverted (4/2)',
          thresholds: { pillarMinPosts: 4, nonPillarMinPosts: 2 },
          envOverrides: {
            MIN_INDEXABLE_TOPIC_POSTS: '4',
            MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '2',
          },
        },
      ];

      for (const cfg of thresholdConfigs) {
        invalidatePublicApiCache('discover:topics-directory');

        const expectedSeoTags = fixtures
          .filter(
            (f) =>
              f.hasIndexablePublicPost &&
              isIndexableTopic(f.tag, f.postsCount, cfg.thresholds),
          )
          .sort(
            (a, b) =>
              b.heatScore - a.heatScore ||
              b.postsCount - a.postsCount ||
              a.tag.localeCompare(b.tag),
          )
          .map((f) => f.tag);

        const seoDoc = await buildTopicsIndexSeoDocument(
          db,
          'https://example.com',
          new URLSearchParams(),
          {
            visitorMode: 'crawler',
            minIndexableTopicPosts: cfg.thresholds.pillarMinPosts,
            minIndexableNonPillarTopicPosts: cfg.thresholds.nonPillarMinPosts,
          },
        );
        assert.equal(seoDoc.status, 200);
        const mainEntity = seoDoc.jsonLd?.mainEntity as {
          numberOfItems: number;
          itemListElement: Array<{ name: string }>;
        };
        assert.equal(
          mainEntity.numberOfItems,
          expectedSeoTags.length,
          `Mismatch in /topics total for ${cfg.label}`,
        );
        assert.deepEqual(
          mainEntity.itemListElement.map((item) => item.name.slice(1)),
          expectedSeoTags,
          `Mismatch in /topics tags for ${cfg.label}`,
        );

        const expectedDirTags = expectedSeoTags;

        const dirRes = await app.fetch(
          new Request(
            'https://example.com/api/discover/topics/directory?page=1&limit=50',
          ),
          { DB: db, ...cfg.envOverrides } as never,
        );
        assert.equal(dirRes.status, 200);
        const dirBody = (await dirRes.json()) as {
          topics: Array<{ tag: string }>;
          pagination: { total: number; totalPages: number };
        };
        assert.equal(
          dirBody.pagination.total,
          expectedDirTags.length,
          `Mismatch in /api/discover/topics/directory total for ${cfg.label}`,
        );
        assert.deepEqual(
          dirBody.topics.map((t) => t.tag),
          expectedDirTags,
          `Mismatch in /api/discover/topics/directory tags for ${cfg.label}`,
        );
      }

      // Pagination boundary checks on /api/discover/topics/directory (limit=2)
      invalidatePublicApiCache('discover:topics-directory');
      const page1Res = await app.fetch(
        new Request(
          'https://example.com/api/discover/topics/directory?page=1&limit=2',
        ),
        { DB: db } as never,
      );
      const page1Body = (await page1Res.json()) as {
        topics: Array<{ tag: string }>;
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
          hasPrev: boolean;
          hasNext: boolean;
        };
      };
      assert.equal(page1Body.topics.length, 2);
      assert.equal(page1Body.pagination.page, 1);
      assert.equal(page1Body.pagination.hasPrev, false);
      assert.equal(page1Body.pagination.hasNext, true);

      const lastPage = page1Body.pagination.totalPages;
      const lastPageRes = await app.fetch(
        new Request(
          `https://example.com/api/discover/topics/directory?page=${lastPage}&limit=2`,
        ),
        { DB: db } as never,
      );
      const lastPageBody = (await lastPageRes.json()) as {
        topics: Array<{ tag: string }>;
        pagination: { hasPrev: boolean; hasNext: boolean };
      };
      assert.ok(lastPageBody.topics.length >= 1);
      assert.equal(lastPageBody.pagination.hasPrev, true);
      assert.equal(lastPageBody.pagination.hasNext, false);

      const outOfRangeRes = await app.fetch(
        new Request(
          `https://example.com/api/discover/topics/directory?page=${lastPage + 5}&limit=2`,
        ),
        { DB: db } as never,
      );
      const outOfRangeBody = (await outOfRangeRes.json()) as {
        topics: Array<{ tag: string }>;
        pagination: {
          page: number;
          total: number;
          totalPages: number;
          hasPrev: boolean;
          hasNext: boolean;
        };
      };
      assert.deepEqual(outOfRangeBody.topics, []);
      assert.equal(outOfRangeBody.pagination.total, page1Body.pagination.total);
      assert.equal(outOfRangeBody.pagination.totalPages, lastPage);
      assert.equal(outOfRangeBody.pagination.hasPrev, false);
      assert.equal(outOfRangeBody.pagination.hasNext, false);

      // Pagination boundary checks on /topics Edge SEO (first page, last page, out-of-range)
      for (let i = 1; i <= 30; i += 1) {
        const tag = `分页测试话题_${String(i).padStart(2, '0')}`;
        memDb
          .prepare(
            'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, ?, ?, ?)',
          )
          .run(tag, 5, 500 - i, baseTs);
        memDb
          .prepare(
            'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .run('p_pub', tag, baseTs);
      }

      const seoPage1 = await buildTopicsIndexSeoDocument(
        db,
        'https://example.com',
        new URLSearchParams('page=1'),
        { visitorMode: 'crawler' },
      );
      const seoPage1Entity = seoPage1.jsonLd?.mainEntity as {
        numberOfItems: number;
        itemListElement: Array<{ position: number }>;
      };
      assert.equal(seoPage1Entity.numberOfItems, 35);
      assert.equal(
        seoPage1Entity.itemListElement.length,
        TOPICS_INDEX_SEO_PAGE_SIZE,
      );
      assert.equal(seoPage1.prevUrl, undefined);
      assert.equal(seoPage1.nextUrl, 'https://example.com/topics?page=2');

      const seoPage2 = await buildTopicsIndexSeoDocument(
        db,
        'https://example.com',
        new URLSearchParams('page=2'),
        { visitorMode: 'crawler' },
      );
      const seoPage2Entity = seoPage2.jsonLd?.mainEntity as {
        numberOfItems: number;
        itemListElement: Array<{ position: number }>;
      };
      assert.equal(seoPage2Entity.numberOfItems, 35);
      assert.equal(
        seoPage2Entity.itemListElement.length,
        35 - TOPICS_INDEX_SEO_PAGE_SIZE,
      );
      assert.equal(
        seoPage2Entity.itemListElement[0].position,
        TOPICS_INDEX_SEO_PAGE_SIZE + 1,
      );
      assert.equal(seoPage2.prevUrl, 'https://example.com/topics');
      assert.equal(seoPage2.nextUrl, undefined);

      const seoOutOfRange = await buildTopicsIndexSeoDocument(
        db,
        'https://example.com',
        new URLSearchParams('page=9'),
        { visitorMode: 'crawler' },
      );
      const seoOutEntity = seoOutOfRange.jsonLd?.mainEntity as {
        numberOfItems: number;
        itemListElement: Array<unknown>;
      };
      assert.equal(seoOutOfRange.status, 200);
      assert.equal(seoOutOfRange.robots, 'noindex, follow');
      assert.equal(seoOutEntity.numberOfItems, 35);
      assert.deepEqual(seoOutEntity.itemListElement, []);
    } finally {
      memDb.close();
    }
  });

  it('excludes stale topic_stats and noindex-only topics from fetchIndexableTagsForPosts on real migrated SQLite', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      memDb.exec(`
        DELETE FROM post_tags;
        DELETE FROM topic_stats;
        DELETE FROM posts;
        DELETE FROM users;
      `);

      const baseTs = '2026-09-01T00:00:00.000Z';
      memDb.exec(`
        INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, posts_count, created_at, updated_at) VALUES
          ('u_active', 'a@example.com', 'Active', 's1', 'active', 0, 0, 0, 5, '${baseTs}', '${baseTs}'),
          ('u_noindex', 'n@example.com', 'NoIndex', 's2', 'active', 0, 1, 0, 5, '${baseTs}', '${baseTs}');
        INSERT INTO posts (id, author_id, content, tags_json, visibility, created_at, updated_at) VALUES
          ('p_home', 'u_active', '公开首页帖子', '["有效话题","幽灵话题","不可索引作者话题"]', 'public', '${baseTs}', '${baseTs}'),
          ('p_noindex', 'u_noindex', '不可索引作者的公开帖', '["不可索引作者话题"]', 'public', '${baseTs}', '${baseTs}');
        INSERT INTO post_tags (post_id, tag, post_created_at) VALUES
          ('p_home', '有效话题', '${baseTs}'),
          ('p_noindex', '不可索引作者话题', '${baseTs}');
        INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES
          ('有效话题', 6, 100, '${baseTs}'),
          ('幽灵话题', 12, 200, '${baseTs}'),
          ('不可索引作者话题', 8, 150, '${baseTs}');
      `);

      const { db } = createSqliteD1Adapter(memDb);
      const homeDoc = await buildHomeSeoDocument(
        db,
        'https://example.com',
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );

      assert.equal(
        homeDoc.fallbackHtml.includes(
          `<li><a href="/topics/${encodeURIComponent('有效话题')}">#有效话题</a></li>`,
        ),
        true,
      );
      assert.equal(
        homeDoc.fallbackHtml.includes('<li><span>#幽灵话题</span></li>'),
        true,
      );
      assert.equal(
        homeDoc.fallbackHtml.includes(
          '<li><span>#不可索引作者话题</span></li>',
        ),
        true,
      );
      assert.equal(
        homeDoc.fallbackHtml.includes(
          `/topics/${encodeURIComponent('幽灵话题')}`,
        ),
        false,
      );
      assert.equal(
        homeDoc.fallbackHtml.includes(
          `/topics/${encodeURIComponent('不可索引作者话题')}`,
        ),
        false,
      );
    } finally {
      memDb.close();
    }
  });
});
