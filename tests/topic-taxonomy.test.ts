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
  DEFAULT_INDEX_ROBOTS,
  NOINDEX_FOLLOW_ROBOTS,
  resolveRobotsDirective,
} from '../client/src/lib/routes';
import {
  CANONICAL_PILLAR_TOPICS,
  getLowerTopicIndexabilityThreshold,
  getMinIndexablePostsForTopic,
  isCanonicalPillarTopic,
  isIndexableTopic,
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  resolveCanonicalTopicTag,
  resolveMinIndexableNonPillarTopicPosts,
  resolveMinIndexableTopicPosts,
  resolveTopicIndexabilityThresholds,
  TOPIC_ALIAS_MAP,
} from '../shared/topic-taxonomy';
import {
  buildTopicSeoDocument,
  buildTopicsIndexSeoDocument,
  resolveCanonicalTopicRedirectUrl,
} from '../src/lib/edge-seo';
import { invalidatePublicApiCache } from '../src/lib/public-api-cache';
import { discoverRoutes } from '../src/routes/discover';
import { seoRoutes } from '../src/routes/seo';
import { topicRoutes } from '../src/routes/topics';
import type { AppEnv } from '../src/types';

describe('shared/topic-taxonomy tiered thresholds & alias resolution', () => {
  it('identifies canonical pillar topics case-insensitively and handles # prefix/whitespace', () => {
    assert.equal(isCanonicalPillarTopic('网络安全'), true);
    assert.equal(isCanonicalPillarTopic('#网络安全'), true);
    assert.equal(isCanonicalPillarTopic('  openai  '), true);
    assert.equal(isCanonicalPillarTopic('OPENAI'), true);
    assert.equal(isCanonicalPillarTopic('aiagent'), true);
    assert.equal(isCanonicalPillarTopic('PlayStation'), true);
    assert.equal(isCanonicalPillarTopic('playstation'), true);

    // Aliases and non-pillar long-tail tags are not canonical pillar topics directly
    assert.equal(isCanonicalPillarTopic('硬件安全'), false);
    assert.equal(isCanonicalPillarTopic('沙丘3'), false);
    assert.equal(isCanonicalPillarTopic('日常碎碎念'), false);
    assert.equal(isCanonicalPillarTopic(''), false);
    assert.equal(isCanonicalPillarTopic('###'), false);
  });

  it('resolves tiered thresholds with safe positive integer defaults and env overrides', () => {
    assert.equal(MIN_INDEXABLE_TOPIC_POSTS, 2);
    assert.equal(MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS, 5);

    const defaults = resolveTopicIndexabilityThresholds();
    assert.deepEqual(defaults, { pillarMinPosts: 2, nonPillarMinPosts: 5 });
    assert.equal(getLowerTopicIndexabilityThreshold(defaults), 2);

    assert.equal(resolveMinIndexableTopicPosts('3'), 3);
    assert.equal(resolveMinIndexableTopicPosts('0'), 2);
    assert.equal(resolveMinIndexableNonPillarTopicPosts('7'), 7);
    assert.equal(resolveMinIndexableNonPillarTopicPosts('-2'), 5);
    assert.equal(resolveMinIndexableNonPillarTopicPosts('abc'), 5);

    const custom = resolveTopicIndexabilityThresholds({
      minIndexableTopicPosts: '3',
      minIndexableNonPillarTopicPosts: '6',
    });
    assert.deepEqual(custom, { pillarMinPosts: 3, nonPillarMinPosts: 6 });
    assert.equal(getMinIndexablePostsForTopic('网络安全', custom), 3);
    assert.equal(getMinIndexablePostsForTopic('日常碎碎念', custom), 6);
  });

  it('enforces pillar >= 2 and non-pillar >= 5 indexability rules', () => {
    // Pillar topic: 1 -> false, 2+ -> true
    assert.equal(isIndexableTopic('网络安全', 0), false);
    assert.equal(isIndexableTopic('网络安全', 1), false);
    assert.equal(isIndexableTopic('网络安全', 2), true);
    assert.equal(isIndexableTopic('openai', 2), true);

    // Non-pillar topic: 1..4 -> false, 5+ -> true
    assert.equal(isIndexableTopic('日常碎碎念', 1), false);
    assert.equal(isIndexableTopic('日常碎碎念', 2), false);
    assert.equal(isIndexableTopic('日常碎碎念', 3), false);
    assert.equal(isIndexableTopic('日常碎碎念', 4), false);
    assert.equal(isIndexableTopic('日常碎碎念', 5), true);
    assert.equal(isIndexableTopic('沙丘3', 4), false);
    assert.equal(isIndexableTopic('沙丘3', 5), true);
  });

  it('maps unambiguous historical synonym fragments to canonical pillars while preserving one-off events and community tags', () => {
    const pillarSet = new Set(CANONICAL_PILLAR_TOPICS);
    for (const [alias, canonical] of Object.entries(TOPIC_ALIAS_MAP)) {
      assert.ok(
        pillarSet.has(canonical),
        `Alias "${alias}" target "${canonical}" must be in CANONICAL_PILLAR_TOPICS`,
      );
      assert.equal(
        pillarSet.has(alias),
        false,
        `Alias key "${alias}" must not also be in CANONICAL_PILLAR_TOPICS`,
      );
    }

    assert.equal(resolveCanonicalTopicTag('硬件安全'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('固件安全'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('移动安全'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('web安全'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('云安全'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('前端安全'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('零日漏洞'), '网络安全');
    assert.equal(resolveCanonicalTopicTag('智能汽车'), '新能源汽车');
    assert.equal(resolveCanonicalTopicTag('汽车架构'), '汽车产业');
    assert.equal(resolveCanonicalTopicTag('出口管制'), '芯片管制');
    assert.equal(resolveCanonicalTopicTag('金融风控'), '金融安全');
    assert.equal(resolveCanonicalTopicTag('系统宕机'), '高可用架构');
    assert.equal(resolveCanonicalTopicTag('系统架构'), '高可用架构');
    assert.equal(resolveCanonicalTopicTag('具身智能'), '机器人');
    assert.equal(resolveCanonicalTopicTag('黄仁勋'), '英伟达');
    assert.equal(resolveCanonicalTopicTag('samaltman'), 'OpenAI');
    assert.equal(resolveCanonicalTopicTag('iPhone'), '苹果');
    assert.equal(resolveCanonicalTopicTag('iOS更新'), '苹果');
    assert.equal(resolveCanonicalTopicTag('macOS'), '苹果');
    assert.equal(resolveCanonicalTopicTag('PS5'), 'PlayStation');
    assert.equal(resolveCanonicalTopicTag('科技财经'), '资本市场');

    // One-off events and community tags remain unchanged
    assert.equal(resolveCanonicalTopicTag('沙丘3'), '沙丘3');
    assert.equal(resolveCanonicalTopicTag('F1赛车'), 'F1赛车');
    assert.equal(resolveCanonicalTopicTag('迪士尼'), '迪士尼');
    assert.equal(resolveCanonicalTopicTag('日常碎碎念'), '日常碎碎念');

    // Old alias URLs redirect to canonical pillar URL
    assert.equal(
      resolveCanonicalTopicRedirectUrl(
        new URL(`https://example.com/topics/${encodeURIComponent('硬件安全')}`),
        '硬件安全',
      ),
      `https://example.com/topics/${encodeURIComponent('网络安全')}`,
    );
  });

  it('keeps client resolveRobotsDirective aligned with SSR tiered topic thresholds', () => {
    // Pillar topic with 2 posts -> indexable
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: '网络安全',
        totalItems: 2,
      }),
      DEFAULT_INDEX_ROBOTS,
    );

    // Non-pillar topic with 2-4 posts -> noindex, follow
    for (const totalItems of [1, 2, 3, 4]) {
      assert.equal(
        resolveRobotsDirective({
          activeNav: 'feed',
          detailPostId: null,
          viewingUserId: null,
          activeTag: '日常碎碎念',
          totalItems,
        }),
        NOINDEX_FOLLOW_ROBOTS,
      );
    }

    // Non-pillar topic with 5 posts -> indexable
    assert.equal(
      resolveRobotsDirective({
        activeNav: 'feed',
        detailPostId: null,
        viewingUserId: null,
        activeTag: '日常碎碎念',
        totalItems: 5,
      }),
      DEFAULT_INDEX_ROBOTS,
    );
  });
});

describe('tiered topic indexing across sitemap, edge SSR, discover, and topics routes (D1 bind-param safe)', () => {
  it('filters 2-4 post non-pillar topics across /sitemap-topics.xml, /topics, /api/discover/topics/directory, and /api/topics/:tag/related while never exceeding 100 D1 bind params', async () => {
    invalidatePublicApiCache('discover:topics-directory');
    invalidatePublicApiCache('topics:related');

    const boundParamCounts: number[] = [];
    const topicRows = [
      {
        tag: '网络安全',
        posts_count: 2,
        heat_score: 500,
        updated_at: '2026-12-27T01:00:00.000Z',
      },
      {
        tag: '沙丘3',
        posts_count: 3,
        heat_score: 450,
        updated_at: '2026-12-27T02:00:00.000Z',
      },
      {
        tag: '日常碎碎念',
        posts_count: 4,
        heat_score: 400,
        updated_at: '2026-12-27T03:00:00.000Z',
      },
      {
        tag: '社区长尾活跃话题',
        posts_count: 5,
        heat_score: 350,
        updated_at: '2026-12-27T04:00:00.000Z',
      },
    ];

    const relatedRows = [
      {
        tag: 'AI安全',
        co_occurrence_count: 3,
        posts_count: 2,
        heat_score: 300,
      },
      {
        tag: '沙丘3',
        co_occurrence_count: 3,
        posts_count: 3,
        heat_score: 450,
      },
      {
        tag: '社区长尾活跃话题',
        co_occurrence_count: 2,
        posts_count: 5,
        heat_score: 350,
      },
    ];

    const filterMockTopicRows = (sql: string, params: unknown[]) => {
      if (sql.includes('CASE') && params.length >= 2) {
        const pillarMin = Number(params[0] ?? 2);
        const nonPillarMin = Number(params[1] ?? 5);
        return topicRows.filter((r) =>
          isIndexableTopic(r.tag, r.posts_count, {
            pillarMinPosts: pillarMin,
            nonPillarMinPosts: nonPillarMin,
          }),
        );
      }
      const minPosts = Number(params[0] ?? 1);
      return topicRows.filter((r) => r.posts_count >= minPosts);
    };

    const db = {
      prepare(sql: string) {
        const makeStmt = (params: unknown[]) => ({
          sql,
          params,
          bind(...values: unknown[]) {
            boundParamCounts.push(values.length);
            return makeStmt(values);
          },
          async first<T = unknown>(): Promise<T | null> {
            if (sql.includes('FROM admin_config')) {
              return { site_name: 'dev社区' } as T;
            }
            if (
              sql.includes('FROM topic_stats') &&
              sql.includes('LOWER(tag)')
            ) {
              return { tag: String(params[0] ?? '') } as T;
            }
            return null;
          },
          async all<T = unknown>(): Promise<D1Result<T>> {
            if (sql.includes('co_occurrence_count')) {
              return {
                results: relatedRows as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            if (sql.includes('FROM topic_stats')) {
              const filtered = filterMockTopicRows(sql, params);
              if (sql.includes('LIMIT ? OFFSET ?')) {
                const limit = Number(
                  params[params.length - 2] ?? filtered.length,
                );
                const offset = Number(params[params.length - 1] ?? 0);
                return {
                  results: filtered.slice(offset, offset + limit) as T[],
                  success: true,
                  meta: {} as D1Result['meta'],
                };
              }
              return {
                results: filtered as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            return {
              results: [] as T[],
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
        return statements.map((stmt) => {
          const raw = stmt as unknown as { sql: string; params: unknown[] };
          if (raw.sql.includes('FROM admin_config')) {
            return {
              results: [{ site_name: 'dev社区' }] as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (raw.sql.includes('FROM topic_stats')) {
            const filtered = filterMockTopicRows(raw.sql, raw.params);
            if (raw.sql.includes('COUNT(*) AS cnt')) {
              return {
                results: [{ cnt: filtered.length }] as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            if (raw.sql.includes('LIMIT ? OFFSET ?')) {
              const limit = Number(
                raw.params[raw.params.length - 2] ?? filtered.length,
              );
              const offset = Number(raw.params[raw.params.length - 1] ?? 0);
              return {
                results: filtered.slice(offset, offset + limit) as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            return {
              results: filtered as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (raw.sql.includes('COUNT(*) AS cnt')) {
            const tag = String(raw.params[0] ?? '');
            const found = topicRows.find((r) => r.tag === tag);
            return {
              results: [{ cnt: found?.posts_count ?? 0 }] as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (raw.sql.includes('co_occurrence_count')) {
            return {
              results: relatedRows as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (raw.sql.includes('FROM post_tags pt')) {
            return {
              results: [
                {
                  id: 'post-tiered-1',
                  author_id: 'u1',
                  content: '分级话题阈值测试帖子',
                  image_url: null,
                  images_json: '[]',
                  tags_json: JSON.stringify(['网络安全', '沙丘3']),
                  likes_count: 1,
                  comments_count: 0,
                  created_at: '2026-12-27T01:00:00.000Z',
                  author_nickname: 'Tester',
                },
              ] as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          return {
            results: [{ total: 0, latest_lastmod: null }] as T[],
            success: true,
            meta: {} as D1Result['meta'],
          };
        });
      },
    } as unknown as D1Database;

    const app = new Hono<AppEnv>();
    app.route('/', seoRoutes);
    app.route('/api/discover', discoverRoutes);
    app.route('/api/topics', topicRoutes);

    // 1. /sitemap-topics.xml excludes 3-post & 4-post non-pillar tags, includes 2-post pillar & 5-post non-pillar
    const sitemapRes = await app.fetch(
      new Request('https://example.com/sitemap-topics.xml'),
      { DB: db } as never,
    );
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.ok(sitemapXml.includes(encodeURIComponent('网络安全')));
    assert.ok(sitemapXml.includes(encodeURIComponent('社区长尾活跃话题')));
    assert.equal(sitemapXml.includes(encodeURIComponent('沙丘3')), false);
    assert.equal(sitemapXml.includes(encodeURIComponent('日常碎碎念')), false);

    // 2. /topics SSR directory matches sitemap tiered rules
    const topicsIndexDoc = await buildTopicsIndexSeoDocument(
      db,
      'https://example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(topicsIndexDoc.status, 200);
    assert.ok(topicsIndexDoc.fallbackHtml.includes('#网络安全'));
    assert.ok(topicsIndexDoc.fallbackHtml.includes('#社区长尾活跃话题'));
    assert.equal(topicsIndexDoc.fallbackHtml.includes('#沙丘3'), false);
    assert.equal(topicsIndexDoc.fallbackHtml.includes('#日常碎碎念'), false);

    // 3. Topic SSR page returns 200 + noindex, follow for 3-post non-pillar, indexable for 2-post pillar
    const thinNonPillarDoc = await buildTopicSeoDocument(
      db,
      'https://example.com',
      '沙丘3',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(thinNonPillarDoc.status, 200);
    assert.equal(thinNonPillarDoc.robots, 'noindex, follow');

    const pillarDoc = await buildTopicSeoDocument(
      db,
      'https://example.com',
      '网络安全',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(pillarDoc.status, 200);
    assert.equal(pillarDoc.robots, undefined);

    // 4. /api/discover/topics/directory excludes 3-post & 4-post non-pillar topics
    const dirRes = await app.fetch(
      new Request('https://example.com/api/discover/topics/directory'),
      { DB: db } as never,
    );
    assert.equal(dirRes.status, 200);
    const dirBody = (await dirRes.json()) as {
      topics: Array<{ tag: string }>;
      pagination: { total: number };
    };
    assert.equal(dirBody.pagination.total, 2);
    assert.deepEqual(
      dirBody.topics.map((t) => t.tag),
      ['网络安全', '社区长尾活跃话题'],
    );

    // 5. /api/topics/:tag/related excludes 3-post non-pillar co-occurring tag
    const relatedRes = await app.fetch(
      new Request(
        `https://example.com/api/topics/${encodeURIComponent('网络安全')}/related?limit=6`,
      ),
      { DB: db } as never,
    );
    assert.equal(relatedRes.status, 200);
    const relatedBody = (await relatedRes.json()) as {
      topics: Array<{ tag: string }>;
    };
    assert.deepEqual(
      relatedBody.topics.map((t) => t.tag),
      ['AI安全', '社区长尾活跃话题'],
    );

    // 6. D1 100-bind-parameter guardrail: no prepared statement bound > 95 params
    assert.ok(boundParamCounts.length > 0);
    assert.ok(
      boundParamCounts.every((count) => count <= 95),
      `Expected every D1 statement to bind <= 95 params, saw max=${Math.max(...boundParamCounts)}`,
    );
  });
});

describe('migration 0121_consolidate_historical_topic_aliases.sql replay & idempotency', () => {
  it('merges historical synonym aliases without modifying posts.content, deduplicates tags_json, reconciles stats, and is idempotent on rerun', async () => {
    const sqliteModName = 'node:sqlite';
    const { DatabaseSync } = (await import(sqliteModName)) as {
      DatabaseSync: new (
        filename: string,
      ) => {
        exec(sql: string): void;
        prepare(sql: string): {
          all(...params: unknown[]): Array<Record<string, unknown>>;
          get(...params: unknown[]): Record<string, unknown> | undefined;
        };
        close(): void;
      };
    };

    const migrationsDir = path.resolve(process.cwd(), 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();

    const m0121 = '0121_consolidate_historical_topic_aliases.sql';
    assert.ok(files.includes(m0121), `Expected ${m0121} in migrations/`);

    const db = new DatabaseSync(':memory:');
    try {
      // Replay 0001..0120 first and snapshot posts.content
      for (const file of files) {
        if (file === m0121) break;
        db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
      }

      const contentBefore = new Map<string, string>(
        db
          .prepare('SELECT id, content FROM posts ORDER BY id ASC')
          .all()
          .map((row) => [String(row.id), String(row.content)]),
      );

      // Seed a synthetic user_followed_tags row with an alias to verify follow consolidation
      db.exec(
        "INSERT OR IGNORE INTO user_followed_tags (user_id, tag, created_at) VALUES ('official_trends', '硬件安全', '2026-12-26T00:00:00.000Z');",
      );

      const sql0121 = fs.readFileSync(path.join(migrationsDir, m0121), 'utf8');
      db.exec(sql0121);

      // Verify posts.content is 100% untouched
      const contentAfter = new Map<string, string>(
        db
          .prepare('SELECT id, content FROM posts ORDER BY id ASC')
          .all()
          .map((row) => [String(row.id), String(row.content)]),
      );
      assert.deepEqual(contentAfter, contentBefore);

      // Verify user_followed_tags merged '硬件安全' -> '网络安全'
      const followedTags = db
        .prepare(
          "SELECT tag FROM user_followed_tags WHERE user_id = 'official_trends'",
        )
        .all()
        .map((r) => String(r.tag));
      assert.ok(followedTags.includes('网络安全'));
      assert.equal(followedTags.includes('硬件安全'), false);

      // Verify zero deprecated aliases remain in post_tags or topic_stats
      const aliasLowerSet = new Set(
        Object.keys(TOPIC_ALIAS_MAP).map((a) => a.toLowerCase()),
      );
      const remainingPostTags = db
        .prepare('SELECT DISTINCT tag FROM post_tags')
        .all()
        .map((r) => String(r.tag));
      for (const tag of remainingPostTags) {
        assert.equal(
          aliasLowerSet.has(tag.toLowerCase()),
          false,
          `Unexpected deprecated alias "${tag}" remained in post_tags after 0121`,
        );
      }

      // Verify posts.tags_json has no duplicates
      const postTagsJsonRows = db
        .prepare('SELECT id, tags_json FROM posts')
        .all();
      for (const row of postTagsJsonRows) {
        const parsed = JSON.parse(String(row.tags_json ?? '[]')) as string[];
        assert.equal(
          new Set(parsed).size,
          parsed.length,
          `Duplicate tags in posts.tags_json for post ${String(row.id)}: ${JSON.stringify(parsed)}`,
        );
      }

      // Verify one-off event tags are preserved (not deleted) and excluded by tiered threshold
      const topicStatsRows = db
        .prepare(
          'SELECT tag, posts_count, heat_score, updated_at FROM topic_stats ORDER BY tag ASC',
        )
        .all();
      const statsMap = new Map(
        topicStatsRows.map((r) => [String(r.tag), Number(r.posts_count)]),
      );
      assert.ok((statsMap.get('沙丘3') ?? 0) >= 2);
      assert.equal(
        isIndexableTopic('沙丘3', statsMap.get('沙丘3') ?? 0),
        false,
      );

      // Verify 100% of indexable topics after 0121 are canonical pillar topics (0 thin non-pillar tags)
      const indexableAfter0121 = topicStatsRows.filter((r) =>
        isIndexableTopic(String(r.tag), Number(r.posts_count)),
      );
      const thinNonPillarIndexable = indexableAfter0121.filter(
        (r) => !isCanonicalPillarTopic(String(r.tag)),
      );
      assert.equal(thinNonPillarIndexable.length, 0);

      // Snapshot topic_stats & user_tag_stats and verify second execution of 0121 is strictly idempotent
      const userTagStatsPass1 = db
        .prepare(
          'SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at FROM user_tag_stats ORDER BY author_id ASC, tag ASC',
        )
        .all();

      db.exec(sql0121);

      const topicStatsPass2 = db
        .prepare(
          'SELECT tag, posts_count, heat_score, updated_at FROM topic_stats ORDER BY tag ASC',
        )
        .all();
      const userTagStatsPass2 = db
        .prepare(
          'SELECT author_id, tag, public_unlisted_posts_count, total_posts_count, last_used_at FROM user_tag_stats ORDER BY author_id ASC, tag ASC',
        )
        .all();

      assert.deepEqual(topicStatsPass2, topicStatsRows);
      assert.deepEqual(userTagStatsPass2, userTagStatsPass1);
    } finally {
      db.close();
    }
  });
});
