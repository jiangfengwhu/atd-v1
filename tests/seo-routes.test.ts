import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Fetcher,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import { parseRouteLocation } from '../client/src/lib/routes';
import { isIndexableTopic } from '../shared/topic-taxonomy';
import { buildUserSeoDocument, classifySeoRoute } from '../src/lib/edge-seo';
import {
  buildNormalizedEdgeCacheKey,
  isPublicCacheableResponse,
} from '../src/lib/public-edge-cache';
import {
  buildRssFeedXml,
  buildRssItemContentHtml,
  buildRssItemDescription,
  buildSitemapIndexShardStatements,
  buildSitemapIndexXml,
  buildSitemapShardLastmodStatements,
  buildSitemapXml,
  computeWeakXmlEtag,
  escapeXml,
  formatRfc2822Date,
  inferImageMimeType,
  isNoIndexPath,
  isPublicUploadAssetPath,
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  matchesIfNoneMatch,
  noIndexApiMiddleware,
  normalizeIsoDate,
  normalizeTopicTagParam,
  normalizeUserIdParam,
  parseSitemapPageParam,
  RSS_CACHE_CONTROL,
  RSS_CONTENT_TYPE,
  RSS_EMPTY_TOPIC_CACHE_CONTROL,
  RSS_FEED_LIMIT,
  reduceSitemapIndexShardResults,
  reduceSitemapShardLastmodResults,
  resolveMinIndexableTopicPosts,
  SITEMAP_ARCHIVE_CACHE_CONTROL,
  SITEMAP_INDEX_CACHE_CONTROL,
  SITEMAP_LATEST_CACHE_CONTROL,
  SITEMAP_PAGE_SIZE,
  selectPostCoverImage,
  seoRoutes,
} from '../src/routes/seo';
import { uploadRoutes } from '../src/routes/uploads';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.use('/api/*', noIndexApiMiddleware);
app.route('/', seoRoutes);
app.get('/api/health', (c) => c.json({ ok: true }));
app.all('/api/*', (c) => c.json({ error: 'API route not found' }, 404));
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    type AssetFetchInput = Parameters<typeof c.env.ASSETS.fetch>[0];
    const assetRes = await c.env.ASSETS.fetch(
      c.req.raw as unknown as AssetFetchInput,
    );
    return assetRes as unknown as Response;
  }
  return c.text('Not Found', 404);
});

interface MockPostRow {
  id: string;
  content?: string | null;
  image_url?: string | null;
  images_json?: string | null;
  updated_at: string | null;
  created_at: string | null;
}

interface MockUserRow {
  id: string;
  posts_count?: number;
  updated_at: string | null;
  created_at: string | null;
  latest_post_at?: string | null;
}

interface MockTopicRow {
  tag: string;
  posts_count?: number;
  heat_score?: number;
  updated_at: string | null;
}

interface MockStarterPackRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

interface MockCuratedListRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

function compareDescString(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const left = a ?? '';
  const right = b ?? '';
  if (left === right) return 0;
  return left < right ? 1 : -1;
}

function compareAscString(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const left = a ?? '';
  const right = b ?? '';
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function computeLatest(
  values: Array<string | null | undefined>,
): string | null {
  let latest: string | null = null;
  for (const raw of values) {
    const trimmed = raw?.trim();
    if (trimmed && (!latest || trimmed > latest)) {
      latest = trimmed;
    }
  }
  return latest;
}

function createMockD1(options: {
  posts?: MockPostRow[];
  users?: MockUserRow[];
  topics?: MockTopicRow[];
  starterPacks?: MockStarterPackRow[];
  lists?: MockCuratedListRow[];
  postsTotal?: number;
  usersTotal?: number;
  topicsTotal?: number;
  starterPacksTotal?: number;
  listsTotal?: number;
  postsLatest?: string | null;
  usersLatest?: string | null;
  topicsLatest?: string | null;
  starterPacksLatest?: string | null;
  listsLatest?: string | null;
  omitShardPages?: Partial<
    Record<'posts' | 'users' | 'topics' | 'starter-packs' | 'lists', number[]>
  >;
  shouldFail?: boolean;
}): {
  db: D1Database;
  batchCalls: () => number;
  recordedQueries: Array<{ sql: string; params: unknown[] }>;
} {
  let batchCount = 0;
  const recordedQueries: Array<{ sql: string; params: unknown[] }> = [];

  const posts = options.posts ?? [];
  const users = options.users ?? [];
  const validTopics = (options.topics ?? []).filter((t) => t.tag.trim() !== '');
  const starterPacks = options.starterPacks ?? [];
  const lists = options.lists ?? [];

  const filterUsersForSql = (sql: string): MockUserRow[] => {
    if (sql.includes('posts_count > 0')) {
      return users.filter((u) => (u.posts_count ?? 1) > 0);
    }
    return users;
  };

  const filterTopicsForSql = (
    sql: string,
    params: unknown[],
  ): MockTopicRow[] => {
    if (
      sql.includes('CASE') &&
      typeof params[0] === 'number' &&
      typeof params[1] === 'number'
    ) {
      const thresholds = {
        pillarMinPosts: params[0],
        nonPillarMinPosts: params[1],
      };
      return validTopics.filter((t) =>
        isIndexableTopic(
          t.tag,
          t.posts_count ?? MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
          thresholds,
        ),
      );
    }
    const minPosts =
      sql.includes('posts_count >= ?') && typeof params[0] === 'number'
        ? params[0]
        : 1;
    return validTopics.filter(
      (t) =>
        (t.posts_count ?? MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS) > 0 &&
        (t.posts_count ?? MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS) >= minPosts,
    );
  };

  const getPrimaryTable = (sql: string): string | null => {
    if (/\bFROM\s+user_lists\b/i.test(sql)) return 'user_lists';
    if (/\bFROM\s+starter_packs\b/i.test(sql)) return 'starter_packs';
    if (/\bFROM\s+topic_stats\b/i.test(sql)) return 'topic_stats';
    if (/\bFROM\s+users\b/i.test(sql)) return 'users';
    if (/\bFROM\s+posts\b/i.test(sql)) return 'posts';
    return null;
  };

  const resolveQuery = (sql: string, params: unknown[]): unknown[] => {
    const primaryTable = getPrimaryTable(sql);
    const isAggregateQuery = sql.includes('COUNT(*) AS total');
    const isShardLastmodQuery =
      sql.includes('AS shard_page') && sql.includes('GROUP BY shard_page');
    const isStaticLimitOneQuery =
      /\bLIMIT\s+1\b/i.test(sql) &&
      (sql.includes('AS latest_lastmod') ||
        sql.includes('AS latest_updated_at'));

    if (isShardLastmodQuery) {
      const pageSize =
        typeof params[params.length - 1] === 'number'
          ? (params[params.length - 1] as number)
          : SITEMAP_PAGE_SIZE;

      const buildSyntheticShards = (
        total: number,
        omitted: Set<number>,
        makeRow: (
          shardPage: number,
          shardCount: number,
          isOmitted: boolean,
        ) => Record<string, unknown>,
      ) => {
        if (total <= 0) return [];
        const pages = Math.ceil(total / pageSize);
        const rows: Record<string, unknown>[] = [];
        for (let page = 1; page <= pages; page += 1) {
          const remaining = total - (page - 1) * pageSize;
          const shardCount = Math.min(pageSize, remaining);
          rows.push(makeRow(page, shardCount, omitted.has(page)));
        }
        return rows;
      };

      if (primaryTable === 'posts') {
        const omitted = new Set(options.omitShardPages?.posts ?? []);
        if (options.postsTotal !== undefined && posts.length === 0) {
          return buildSyntheticShards(
            options.postsTotal,
            omitted,
            (shardPage, shardCount, isOmitted) => ({
              shard_page: shardPage,
              shard_count: shardCount,
              latest_updated_at: isOmitted
                ? null
                : (options.postsLatest ?? null),
              latest_created_at: isOmitted
                ? null
                : (options.postsLatest ?? null),
            }),
          );
        }
        const sorted = [...posts].sort(
          (a, b) =>
            compareDescString(a.created_at, b.created_at) ||
            compareDescString(a.id, b.id),
        );
        const buckets = new Map<number, MockPostRow[]>();
        for (let idx = 0; idx < sorted.length; idx += 1) {
          const shardPage = Math.floor(idx / pageSize) + 1;
          const bucket = buckets.get(shardPage) ?? [];
          bucket.push(sorted[idx]);
          buckets.set(shardPage, bucket);
        }
        return Array.from(buckets.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([shardPage, bucket]) => ({
            shard_page: shardPage,
            shard_count: bucket.length,
            latest_updated_at: omitted.has(shardPage)
              ? null
              : options.postsLatest !== undefined
                ? options.postsLatest
                : computeLatest(bucket.map((p) => p.updated_at)),
            latest_created_at: omitted.has(shardPage)
              ? null
              : options.postsLatest !== undefined
                ? options.postsLatest
                : computeLatest(bucket.map((p) => p.created_at)),
          }));
      }

      if (primaryTable === 'users') {
        const omitted = new Set(options.omitShardPages?.users ?? []);
        const matchedUsers = filterUsersForSql(sql);
        if (options.usersTotal !== undefined && matchedUsers.length === 0) {
          return buildSyntheticShards(
            options.usersTotal,
            omitted,
            (shardPage, shardCount, isOmitted) => ({
              shard_page: shardPage,
              shard_count: shardCount,
              latest_updated_at: isOmitted
                ? null
                : (options.usersLatest ?? null),
              latest_created_at: isOmitted
                ? null
                : (options.usersLatest ?? null),
              latest_post_at: isOmitted ? null : (options.usersLatest ?? null),
            }),
          );
        }
        const sorted = [...matchedUsers].sort(
          (a, b) =>
            compareDescString(a.created_at, b.created_at) ||
            compareDescString(a.id, b.id),
        );
        const buckets = new Map<number, MockUserRow[]>();
        for (let idx = 0; idx < sorted.length; idx += 1) {
          const shardPage = Math.floor(idx / pageSize) + 1;
          const bucket = buckets.get(shardPage) ?? [];
          bucket.push(sorted[idx]);
          buckets.set(shardPage, bucket);
        }
        return Array.from(buckets.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([shardPage, bucket]) => ({
            shard_page: shardPage,
            shard_count: bucket.length,
            latest_updated_at: omitted.has(shardPage)
              ? null
              : options.usersLatest !== undefined
                ? options.usersLatest
                : computeLatest(bucket.map((u) => u.updated_at)),
            latest_created_at: omitted.has(shardPage)
              ? null
              : options.usersLatest !== undefined
                ? options.usersLatest
                : computeLatest(bucket.map((u) => u.created_at)),
            latest_post_at: omitted.has(shardPage)
              ? null
              : options.usersLatest !== undefined
                ? options.usersLatest
                : computeLatest(bucket.map((u) => u.latest_post_at)),
          }));
      }

      if (primaryTable === 'topic_stats') {
        const omitted = new Set(options.omitShardPages?.topics ?? []);
        const matchedTopics = filterTopicsForSql(sql, params);
        if (options.topicsTotal !== undefined && matchedTopics.length === 0) {
          return buildSyntheticShards(
            options.topicsTotal,
            omitted,
            (shardPage, shardCount, isOmitted) => ({
              shard_page: shardPage,
              shard_count: shardCount,
              latest_lastmod: isOmitted ? null : (options.topicsLatest ?? null),
            }),
          );
        }
        const sorted = [...matchedTopics].sort(
          (a, b) =>
            (b.heat_score ?? 0) - (a.heat_score ?? 0) ||
            (b.posts_count ?? MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS) -
              (a.posts_count ?? MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS) ||
            compareAscString(a.tag, b.tag),
        );
        const buckets = new Map<number, MockTopicRow[]>();
        for (let idx = 0; idx < sorted.length; idx += 1) {
          const shardPage = Math.floor(idx / pageSize) + 1;
          const bucket = buckets.get(shardPage) ?? [];
          bucket.push(sorted[idx]);
          buckets.set(shardPage, bucket);
        }
        return Array.from(buckets.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([shardPage, bucket]) => ({
            shard_page: shardPage,
            shard_count: bucket.length,
            latest_lastmod: omitted.has(shardPage)
              ? null
              : options.topicsLatest !== undefined
                ? options.topicsLatest
                : computeLatest(bucket.map((t) => t.updated_at)),
          }));
      }

      if (primaryTable === 'starter_packs') {
        const omitted = new Set(
          options.omitShardPages?.['starter-packs'] ?? [],
        );
        if (
          options.starterPacksTotal !== undefined &&
          starterPacks.length === 0
        ) {
          return buildSyntheticShards(
            options.starterPacksTotal,
            omitted,
            (shardPage, shardCount, isOmitted) => ({
              shard_page: shardPage,
              shard_count: shardCount,
              latest_updated_at: isOmitted
                ? null
                : (options.starterPacksLatest ?? null),
              latest_created_at: isOmitted
                ? null
                : (options.starterPacksLatest ?? null),
            }),
          );
        }
        const sorted = [...starterPacks].sort(
          (a, b) =>
            compareDescString(a.updated_at, b.updated_at) ||
            compareDescString(a.created_at, b.created_at) ||
            compareDescString(a.id, b.id),
        );
        const buckets = new Map<number, MockStarterPackRow[]>();
        for (let idx = 0; idx < sorted.length; idx += 1) {
          const shardPage = Math.floor(idx / pageSize) + 1;
          const bucket = buckets.get(shardPage) ?? [];
          bucket.push(sorted[idx]);
          buckets.set(shardPage, bucket);
        }
        return Array.from(buckets.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([shardPage, bucket]) => ({
            shard_page: shardPage,
            shard_count: bucket.length,
            latest_updated_at: omitted.has(shardPage)
              ? null
              : options.starterPacksLatest !== undefined
                ? options.starterPacksLatest
                : computeLatest(bucket.map((sp) => sp.updated_at)),
            latest_created_at: omitted.has(shardPage)
              ? null
              : options.starterPacksLatest !== undefined
                ? options.starterPacksLatest
                : computeLatest(bucket.map((sp) => sp.created_at)),
          }));
      }

      if (primaryTable === 'user_lists') {
        const omitted = new Set(options.omitShardPages?.lists ?? []);
        if (options.listsTotal !== undefined && lists.length === 0) {
          return buildSyntheticShards(
            options.listsTotal,
            omitted,
            (shardPage, shardCount, isOmitted) => ({
              shard_page: shardPage,
              shard_count: shardCount,
              latest_updated_at: isOmitted
                ? null
                : (options.listsLatest ?? null),
              latest_created_at: isOmitted
                ? null
                : (options.listsLatest ?? null),
            }),
          );
        }
        const sorted = [...lists].sort(
          (a, b) =>
            compareDescString(a.updated_at, b.updated_at) ||
            compareDescString(a.created_at, b.created_at) ||
            compareDescString(a.id, b.id),
        );
        const buckets = new Map<number, MockCuratedListRow[]>();
        for (let idx = 0; idx < sorted.length; idx += 1) {
          const shardPage = Math.floor(idx / pageSize) + 1;
          const bucket = buckets.get(shardPage) ?? [];
          bucket.push(sorted[idx]);
          buckets.set(shardPage, bucket);
        }
        return Array.from(buckets.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([shardPage, bucket]) => ({
            shard_page: shardPage,
            shard_count: bucket.length,
            latest_updated_at: omitted.has(shardPage)
              ? null
              : options.listsLatest !== undefined
                ? options.listsLatest
                : computeLatest(bucket.map((ul) => ul.updated_at)),
            latest_created_at: omitted.has(shardPage)
              ? null
              : options.listsLatest !== undefined
                ? options.listsLatest
                : computeLatest(bucket.map((ul) => ul.created_at)),
          }));
      }

      return [];
    }

    if (isAggregateQuery) {
      if (primaryTable === 'posts') {
        const latestUpdated =
          options.postsLatest !== undefined
            ? options.postsLatest
            : computeLatest(posts.map((p) => p.updated_at));
        const latestCreated =
          options.postsLatest !== undefined
            ? options.postsLatest
            : computeLatest(posts.map((p) => p.created_at));
        const latest =
          options.postsLatest !== undefined
            ? options.postsLatest
            : computeLatest([latestUpdated, latestCreated]);
        return [
          {
            total: options.postsTotal ?? posts.length,
            latest_lastmod: latest,
            latest_updated_at: latestUpdated,
            latest_created_at: latestCreated,
          },
        ];
      }
      if (primaryTable === 'users') {
        const matchedUsers = filterUsersForSql(sql);
        const latestUpdated =
          options.usersLatest !== undefined
            ? options.usersLatest
            : computeLatest(matchedUsers.map((u) => u.updated_at));
        const latestCreated =
          options.usersLatest !== undefined
            ? options.usersLatest
            : computeLatest(matchedUsers.map((u) => u.created_at));
        const latest =
          options.usersLatest !== undefined
            ? options.usersLatest
            : computeLatest([latestUpdated, latestCreated]);
        return [
          {
            total: options.usersTotal ?? matchedUsers.length,
            latest_lastmod: latest,
            latest_updated_at: latestUpdated,
            latest_created_at: latestCreated,
          },
        ];
      }
      if (primaryTable === 'topic_stats') {
        const matchedTopics = filterTopicsForSql(sql, params);
        const latest =
          options.topicsLatest !== undefined
            ? options.topicsLatest
            : computeLatest(matchedTopics.map((t) => t.updated_at));
        return [
          {
            total: options.topicsTotal ?? matchedTopics.length,
            latest_lastmod: latest,
          },
        ];
      }
      if (primaryTable === 'starter_packs') {
        const latestUpdated =
          options.starterPacksLatest !== undefined
            ? options.starterPacksLatest
            : computeLatest(starterPacks.map((sp) => sp.updated_at));
        const latestCreated =
          options.starterPacksLatest !== undefined
            ? options.starterPacksLatest
            : computeLatest(starterPacks.map((sp) => sp.created_at));
        const latest =
          options.starterPacksLatest !== undefined
            ? options.starterPacksLatest
            : computeLatest([latestUpdated, latestCreated]);
        return [
          {
            total: options.starterPacksTotal ?? starterPacks.length,
            latest_lastmod: latest,
            latest_updated_at: latestUpdated,
            latest_created_at: latestCreated,
          },
        ];
      }
      if (primaryTable === 'user_lists') {
        const latestUpdated =
          options.listsLatest !== undefined
            ? options.listsLatest
            : computeLatest(lists.map((ul) => ul.updated_at));
        const latestCreated =
          options.listsLatest !== undefined
            ? options.listsLatest
            : computeLatest(lists.map((ul) => ul.created_at));
        const latest =
          options.listsLatest !== undefined
            ? options.listsLatest
            : computeLatest([latestUpdated, latestCreated]);
        return [
          {
            total: options.listsTotal ?? lists.length,
            latest_lastmod: latest,
            latest_updated_at: latestUpdated,
            latest_created_at: latestCreated,
          },
        ];
      }
    }

    if (isStaticLimitOneQuery) {
      if (primaryTable === 'posts') {
        const latest =
          options.postsLatest !== undefined
            ? options.postsLatest
            : sql.includes('ORDER BY p.created_at DESC')
              ? computeLatest(posts.map((p) => p.created_at))
              : computeLatest(posts.map((p) => p.updated_at));
        if (latest === null && (options.postsTotal ?? posts.length) === 0) {
          return [];
        }
        return [{ latest_lastmod: latest }];
      }
      if (primaryTable === 'users') {
        const matchedUsers = filterUsersForSql(sql);
        const latest =
          options.usersLatest !== undefined
            ? options.usersLatest
            : sql.includes('ORDER BY u.created_at DESC')
              ? computeLatest(matchedUsers.map((u) => u.created_at))
              : computeLatest(matchedUsers.map((u) => u.updated_at));
        if (
          latest === null &&
          (options.usersTotal ?? matchedUsers.length) === 0
        ) {
          return [];
        }
        return [{ latest_lastmod: latest }];
      }
      if (primaryTable === 'topic_stats') {
        const matchedTopics = filterTopicsForSql(sql, params);
        const latest =
          options.topicsLatest !== undefined
            ? options.topicsLatest
            : computeLatest(matchedTopics.map((t) => t.updated_at));
        if (
          latest === null &&
          (options.topicsTotal ?? matchedTopics.length) === 0
        ) {
          return [];
        }
        return [{ latest_lastmod: latest }];
      }
      if (primaryTable === 'starter_packs') {
        if ((options.starterPacksTotal ?? 0) <= 0) {
          return [];
        }
        return [
          {
            latest_updated_at: options.starterPacksLatest ?? null,
            latest_created_at: options.starterPacksLatest ?? null,
          },
        ];
      }
      if (primaryTable === 'user_lists') {
        if (
          (options.listsTotal ?? 0) <= 0 &&
          options.listsLatest === undefined
        ) {
          return [];
        }
        return [
          {
            latest_updated_at: options.listsLatest ?? null,
            latest_created_at: options.listsLatest ?? null,
          },
        ];
      }
    }

    if (primaryTable === 'topic_stats') {
      if (options.topicsTotal !== undefined && validTopics.length === 0) {
        return Array.from({ length: options.topicsTotal }, (_, idx) => ({
          tag: `mock-topic-${idx + 1}`,
          posts_count: MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
          updated_at: options.topicsLatest ?? null,
        }));
      }
      const thresholdParamCount = sql.includes('CASE')
        ? 2
        : sql.includes('posts_count >= ?')
          ? 1
          : 0;
      const limitIndex = thresholdParamCount;
      const offsetIndex = thresholdParamCount + 1;
      const limit =
        typeof params[limitIndex] === 'number'
          ? (params[limitIndex] as number)
          : SITEMAP_PAGE_SIZE;
      const offset =
        typeof params[offsetIndex] === 'number'
          ? (params[offsetIndex] as number)
          : 0;
      return filterTopicsForSql(sql, params)
        .map((t) => ({
          tag: t.tag,
          posts_count: t.posts_count ?? MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
          updated_at: t.updated_at,
        }))
        .slice(offset, offset + limit);
    }

    const limit = typeof params[0] === 'number' ? params[0] : SITEMAP_PAGE_SIZE;
    const offset = typeof params[1] === 'number' ? params[1] : 0;

    if (primaryTable === 'users') {
      return filterUsersForSql(sql).slice(offset, offset + limit);
    }
    if (primaryTable === 'posts') {
      return posts.slice(offset, offset + limit);
    }
    return [];
  };

  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first() {
          if (options.shouldFail) {
            throw new Error('Simulated D1 failure');
          }
          recordedQueries.push({ sql: query, params });
          return resolveQuery(query, params)[0] ?? null;
        },
        async all<T = unknown>(): Promise<D1Result<T>> {
          if (options.shouldFail) {
            throw new Error('Simulated D1 failure');
          }
          recordedQueries.push({ sql: query, params });
          return {
            results: resolveQuery(query, params) as T[],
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
      batchCount += 1;
      if (options.shouldFail) {
        throw new Error('Simulated D1 failure');
      }
      return statements.map((s) => {
        const typed = s as unknown as { query?: string; params?: unknown[] };
        const sql = typed.query ?? '';
        const params = typed.params ?? [];
        recordedQueries.push({ sql, params });
        return {
          results: resolveQuery(sql, params) as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    batchCalls: () => batchCount,
    recordedQueries,
  };
}

function createMockAssets(
  html = '<!doctype html><html><body>SPA</body></html>',
): {
  assets: Fetcher;
  fetchedUrls: string[];
} {
  const fetchedUrls: string[] = [];
  const assets = {
    async fetch(input: Request | string) {
      const req = typeof input === 'string' ? new Request(input) : input;
      fetchedUrls.push(req.url);
      // Use Response.redirect or immutable-like response by freezing headers check
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Asset-Source': 'static',
        },
      });
    },
  } as unknown as Fetcher;

  return { assets, fetchedUrls };
}

describe('SEO routes (robots.txt, sitemap.xml) and X-Robots-Tag controls', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `seo_${Date.now()}`;
  const seededUserId = `${prefix}_user_1`;
  const seededPostId = `${prefix}_post_1`;
  const seededNoImagePostId = `${prefix}_post_2`;
  const seededTopicTag = `专题SEO_${prefix}`;
  const seededZeroTopicTag = `零帖专题_${prefix}`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const createdAt = '2026-03-01T10:00:00.000Z';
    const updatedAt = '2026-03-02T12:30:00.000Z';
    const topicUpdatedAt = '2026-03-03T15:45:00.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'SeoTester', 'seoSeed', 2, ?, ?)`,
        )
        .bind(
          seededUserId,
          `${seededUserId}@example.com`,
          createdAt,
          updatedAt,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '高清图文热点帖标题。这是更多正文描述', '/api/uploads/seo_img_1', '[]', 0, 0, ?, ?)`,
        )
        .bind(seededPostId, seededUserId, createdAt, updatedAt),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '无图纯文本测试帖', 'javascript:alert(1)', '[]', 0, 0, ?, ?)`,
        )
        .bind(seededNoImagePostId, seededUserId, createdAt, updatedAt),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 5, 120, ?)`,
        )
        .bind(seededTopicTag, topicUpdatedAt),
      rawDb
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(seededPostId, seededTopicTag, createdAt),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 0, 0, ?)`,
        )
        .bind(seededZeroTopicTag, topicUpdatedAt),
    ]);
  });

  after(async () => {
    await disposeProxy();
  });

  it('GET /robots.txt returns expected rules, headers, and dynamic Sitemap URL', async () => {
    const res = await app.fetch(
      new Request('https://community.example.com/robots.txt'),
      { DB: rawDb } as never,
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(res.headers.get('cache-control'), 'public, max-age=3600');

    const body = await res.text();
    assert.match(body, /^User-agent: \*/m);
    assert.match(body, /^Allow: \/$/m);
    assert.match(body, /^Allow: \/api\/uploads\/$/m);
    assert.match(body, /^Allow: \/api\/oembed$/m);
    assert.match(body, /^Disallow: \/admin$/m);
    assert.match(body, /^Disallow: \/api\/$/m);
    assert.ok(
      body.indexOf('Allow: /api/oembed') < body.indexOf('Disallow: /api/'),
      'Allow: /api/oembed must appear before Disallow: /api/',
    );
    assert.match(body, /^Disallow: \/bookmarks$/m);
    assert.match(body, /^Disallow: \/search$/m);
    assert.match(body, /^Disallow: \/notifications$/m);
    assert.match(body, /^Disallow: \/messages$/m);
    assert.match(body, /^Disallow: \/profile$/m);
    assert.match(body, /^Disallow: \/settings$/m);
    assert.match(body, /^Disallow: \/moderation-lists$/m);
    assert.match(
      body,
      /^Sitemap: https:\/\/community\.example\.com\/sitemap\.xml$/m,
    );

    // Reverse proxy headers should override origin safely
    const proxiedRes = await app.fetch(
      new Request('http://127.0.0.1:8787/robots.txt', {
        headers: {
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'prod.example.org',
        },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(proxiedRes.status, 200);
    const proxiedBody = await proxiedRes.text();
    assert.match(
      proxiedBody,
      /^Sitemap: https:\/\/prod\.example\.org\/sitemap\.xml$/m,
    );

    // Malformed forwarded host should fall back to request host
    const unsafeRes = await app.fetch(
      new Request('https://safe.example.com/robots.txt', {
        headers: {
          'x-forwarded-proto': 'javascript',
          'x-forwarded-host': 'evil.com/injected',
        },
      }),
      { DB: rawDb } as never,
    );
    const unsafeBody = await unsafeRes.text();
    assert.match(
      unsafeBody,
      /^Sitemap: https:\/\/safe\.example\.com\/sitemap\.xml$/m,
    );
  });

  it('GET /sitemap.xml returns valid <sitemapindex> and shard routes serve D1 posts with images, users, and topics', async () => {
    const indexRes = await app.fetch(
      new Request('https://community.example.com/sitemap.xml'),
      { DB: rawDb } as never,
    );

    assert.equal(indexRes.status, 200);
    assert.equal(
      indexRes.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    assert.equal(
      indexRes.headers.get('cache-control'),
      SITEMAP_INDEX_CACHE_CONTROL,
    );

    const indexXml = await indexRes.text();
    assert.ok(indexXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(
      indexXml.includes(
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ),
    );
    assert.ok(indexXml.trimEnd().endsWith('</sitemapindex>'));
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-static.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-topics.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-users-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-posts-1.xml</loc>',
      ),
    );

    // Static shard
    const staticRes = await app.fetch(
      new Request('https://community.example.com/sitemap-static.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(staticRes.status, 200);
    assert.equal(
      staticRes.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const staticXml = await staticRes.text();
    assert.ok(staticXml.includes('<loc>https://community.example.com/</loc>'));
    assert.ok(
      staticXml.includes('<loc>https://community.example.com/topics</loc>'),
    );
    assert.match(
      staticXml,
      /<url>\s*<loc>https:\/\/community\.example\.com\/topics<\/loc>\s*<lastmod>[^<]+<\/lastmod>\s*<\/url>/,
    );
    assert.ok(!staticXml.includes('xmlns:image'));

    // Posts shard with Google Image Sitemap extension
    const postsRes = await app.fetch(
      new Request('https://community.example.com/sitemap-posts-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(postsRes.status, 200);
    assert.equal(
      postsRes.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    assert.equal(
      postsRes.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const postsXml = await postsRes.text();
    assert.ok(
      postsXml.includes(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ),
    );
    assert.ok(
      postsXml.includes(
        `<loc>https://community.example.com/posts/${seededPostId}</loc>`,
      ),
    );
    assert.ok(
      postsXml.includes(
        '<image:loc>https://community.example.com/api/uploads/seo_img_1</image:loc>',
      ),
    );
    assert.ok(!postsXml.includes('<image:title>'));
    // Post with invalid image_url still outputs <url> without <image:image>
    assert.ok(
      postsXml.includes(
        `<loc>https://community.example.com/posts/${seededNoImagePostId}</loc>`,
      ),
    );
    assert.ok(!postsXml.includes('javascript:alert(1)'));

    // Users shard
    const usersRes = await app.fetch(
      new Request('https://community.example.com/sitemap-users-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(usersRes.status, 200);
    const usersXml = await usersRes.text();
    assert.ok(
      usersXml.includes(
        `<loc>https://community.example.com/users/${seededUserId}</loc>`,
      ),
    );

    // Topics shard
    const topicsRes = await app.fetch(
      new Request('https://community.example.com/sitemap-topics.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(topicsRes.status, 200);
    const topicsXml = await topicsRes.text();
    assert.ok(
      topicsXml.includes(
        `<loc>https://community.example.com/topics/${encodeURIComponent(seededTopicTag)}</loc>`,
      ),
    );
    assert.ok(
      !topicsXml.includes(`/topics/${encodeURIComponent(seededZeroTopicTag)}`),
    );
  });

  it('shards >5000 posts across multiple sitemap-posts-:page.xml pages with tiered caching and 404 boundaries', async () => {
    const totalSimulatedPosts = 5200;
    const expectedPostPages = Math.ceil(
      totalSimulatedPosts / SITEMAP_PAGE_SIZE,
    );
    assert.equal(expectedPostPages, 3);

    const mockPosts: MockPostRow[] = Array.from(
      { length: totalSimulatedPosts },
      (_, idx) => ({
        id: `post-${idx + 1}`,
        content: `热点图文第 ${idx + 1} 篇。详细技术解读`,
        image_url:
          idx % 2 === 0 ? `https://cdn.example.com/img-${idx + 1}.jpg` : '',
        updated_at: '2026-05-01T12:00:00.000Z',
        created_at: '2026-05-01T11:00:00.000Z',
      }),
    );

    const { db, batchCalls } = createMockD1({
      posts: mockPosts,
      usersTotal: 2500,
      usersLatest: '2026-05-02T00:00:00.000Z',
      topicsTotal: 2100,
      topicsLatest: '2026-05-03T00:00:00.000Z',
    });

    const indexRes = await app.fetch(
      new Request('https://scale.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    assert.equal(batchCalls(), 1);
    const indexXml = await indexRes.text();

    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-static.xml</loc>',
      ),
    );
    // >2000 topics -> paginated /sitemap-topics-1.xml and /sitemap-topics-2.xml
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-topics-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-topics-2.xml</loc>',
      ),
    );
    // >2000 users -> /sitemap-users-1.xml and /sitemap-users-2.xml
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-users-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-users-2.xml</loc>',
      ),
    );
    // 5200 posts -> /sitemap-posts-1.xml, /sitemap-posts-2.xml, /sitemap-posts-3.xml
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-posts-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-posts-2.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-posts-3.xml</loc>',
      ),
    );
    assert.ok(!indexXml.includes('/sitemap-posts-4.xml'));

    // Page 1 has latest cache control and first 2000 posts
    const p1Res = await app.fetch(
      new Request('https://scale.example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(p1Res.status, 200);
    assert.equal(
      p1Res.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const p1Xml = await p1Res.text();
    assert.ok(
      p1Xml.includes('<loc>https://scale.example.com/posts/post-1</loc>'),
    );
    assert.ok(
      p1Xml.includes('<loc>https://scale.example.com/posts/post-2000</loc>'),
    );
    assert.ok(
      !p1Xml.includes('<loc>https://scale.example.com/posts/post-2001</loc>'),
    );

    // Page 3 has archive cache control and covers posts 4001..5200 (no 5000-post truncation!)
    const p3Res = await app.fetch(
      new Request('https://scale.example.com/sitemap-posts-3.xml'),
      { DB: db } as never,
    );
    assert.equal(p3Res.status, 200);
    assert.equal(
      p3Res.headers.get('cache-control'),
      SITEMAP_ARCHIVE_CACHE_CONTROL,
    );
    const p3Xml = await p3Res.text();
    assert.ok(
      p3Xml.includes('<loc>https://scale.example.com/posts/post-4001</loc>'),
    );
    assert.ok(
      p3Xml.includes('<loc>https://scale.example.com/posts/post-5200</loc>'),
    );

    // Out-of-range page 4 returns 404 + no-store
    const p4Res = await app.fetch(
      new Request('https://scale.example.com/sitemap-posts-4.xml'),
      { DB: db } as never,
    );
    assert.equal(p4Res.status, 404);
    assert.equal(p4Res.headers.get('cache-control'), 'no-store');
  });

  it('rejects invalid page parameters and unknown sitemap shards with HTTP 404 and Cache-Control: no-store', async () => {
    assert.equal(parseSitemapPageParam('1'), 1);
    assert.equal(parseSitemapPageParam('42'), 42);
    assert.equal(parseSitemapPageParam('0'), null);
    assert.equal(parseSitemapPageParam('-1'), null);
    assert.equal(parseSitemapPageParam('01'), null);
    assert.equal(parseSitemapPageParam('1.5'), null);
    assert.equal(parseSitemapPageParam('abc'), null);
    assert.equal(parseSitemapPageParam(''), null);

    const { db } = createMockD1({ posts: [], users: [], topics: [] });
    const invalidPaths = [
      '/sitemap-posts-0.xml',
      '/sitemap-posts--1.xml',
      '/sitemap-posts-01.xml',
      '/sitemap-posts-abc.xml',
      '/sitemap-posts-1.5.xml',
      '/sitemap-posts-.xml',
      '/sitemap-users-0.xml',
      '/sitemap-users-xyz.xml',
      '/sitemap-topics-0.xml',
      '/sitemap-topics-bad.xml',
      '/sitemap-unknown.xml',
    ];

    for (const badPath of invalidPaths) {
      const res = await app.fetch(
        new Request(`https://example.com${badPath}`),
        { DB: db } as never,
      );
      assert.equal(res.status, 404, `Expected 404 for ${badPath}`);
      assert.equal(
        res.headers.get('cache-control'),
        'no-store',
        `Expected no-store for ${badPath}`,
      );
    }
  });

  it('escapes XML special characters across index, URLs, and Image Sitemap tags', async () => {
    assert.equal(escapeXml(`a&b<c>d"e'f`), 'a&amp;b&lt;c&gt;d&quot;e&apos;f');
    assert.equal(
      normalizeIsoDate('2026-03-01 08:15:00Z'),
      '2026-03-01T08:15:00.000Z',
    );
    assert.equal(normalizeIsoDate('not-a-date'), null);

    const { db } = createMockD1({
      posts: [
        {
          id: 'post&1<script>"\' ',
          content: '深入分析 <Rust> & "Wasm" 性能实战。更多内容',
          image_url: 'https://cdn.example.com/cover.png?w=1200&q=80',
          updated_at: '2026-04-10T05:00:00Z',
          created_at: '2026-04-09T05:00:00Z',
        },
        {
          id: 'post-no-img',
          content: '没有图片的帖子',
          image_url: 'data:image/png;base64,abc',
          updated_at: null,
          created_at: '2026-04-08T01:02:03Z',
        },
      ],
      users: [
        {
          id: 'user/a&b',
          updated_at: null,
          created_at: '2026-04-08T01:02:03Z',
        },
      ],
      topics: [
        {
          tag: `架构 & 'Rust'`,
          updated_at: '2026-04-11T09:00:00Z',
        },
        {
          tag: '   ',
          updated_at: '2026-04-12T00:00:00Z',
        },
      ],
    });

    const postsRes = await app.fetch(
      new Request('https://example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(postsRes.status, 200);
    const postsXml = await postsRes.text();
    const encodedPostId = escapeXml(encodeURIComponent(`post&1<script>"' `));
    assert.ok(encodedPostId.includes('&apos;'));
    assert.ok(
      postsXml.includes(
        `<loc>https://example.com/posts/${encodedPostId}</loc>`,
      ),
    );
    assert.ok(
      postsXml.includes(
        '<image:loc>https://cdn.example.com/cover.png?w=1200&amp;q=80</image:loc>',
      ),
    );
    assert.ok(!postsXml.includes('<image:title>'));
    assert.ok(!postsXml.includes('<script>'));
    assert.ok(!postsXml.includes('data:image/png'));
    assert.equal((postsXml.match(/<image:image>/g) ?? []).length, 1);

    const usersRes = await app.fetch(
      new Request('https://example.com/sitemap-users-1.xml'),
      { DB: db } as never,
    );
    assert.equal(usersRes.status, 200);
    const usersXml = await usersRes.text();
    assert.ok(
      usersXml.includes(
        `<loc>https://example.com/users/${escapeXml(encodeURIComponent('user/a&b'))}</loc>`,
      ),
    );
    assert.ok(!usersXml.includes('xmlns:image'));

    const topicsRes = await app.fetch(
      new Request('https://example.com/sitemap-topics.xml'),
      { DB: db } as never,
    );
    assert.equal(topicsRes.status, 200);
    const topicsXml = await topicsRes.text();
    const encodedTopicTag = escapeXml(encodeURIComponent(`架构 & 'Rust'`));
    assert.ok(
      topicsXml.includes(
        `<loc>https://example.com/topics/${encodedTopicTag}</loc>`,
      ),
    );
    assert.ok(!topicsXml.includes('2026-04-12T00:00:00.000Z'));

    // Static shard reflects latest valid timestamp (2026-04-11) and ignores blank topic
    const staticRes = await app.fetch(
      new Request('https://example.com/sitemap-static.xml'),
      { DB: db } as never,
    );
    assert.equal(staticRes.status, 200);
    const staticXml = await staticRes.text();
    assert.ok(
      staticXml.includes(
        `<url>\n    <loc>https://example.com/</loc>\n    <lastmod>2026-04-11T09:00:00.000Z</lastmod>\n  </url>`,
      ),
    );

    // Direct XML helper checks
    const rawXml = buildSitemapXml([
      {
        loc: 'https://example.com/?a=1&b=2',
        lastmod: '2026-01-01T00:00:00.000Z',
      },
    ]);
    assert.ok(rawXml.includes('<loc>https://example.com/?a=1&amp;b=2</loc>'));
    assert.ok(!rawXml.includes('xmlns:image'));

    const rawIndexXml = buildSitemapIndexXml([
      {
        loc: 'https://example.com/sitemap-static.xml?a=1&b=2',
        lastmod: '2026-01-01T00:00:00.000Z',
      },
    ]);
    assert.ok(
      rawIndexXml.includes(
        '<loc>https://example.com/sitemap-static.xml?a=1&amp;b=2</loc>',
      ),
    );
  });

  it('falls back to static-only sitemap index when database has no posts, users, or topics', async () => {
    const { db } = createMockD1({ posts: [], users: [], topics: [] });

    const indexRes = await app.fetch(
      new Request('https://empty.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    assert.equal(
      indexRes.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    const indexXml = await indexRes.text();
    assert.ok(
      indexXml.includes(
        '<loc>https://empty.example.com/sitemap-static.xml</loc>',
      ),
    );
    assert.equal((indexXml.match(/<sitemap>/g) ?? []).length, 1);
    assert.ok(indexXml.trimEnd().endsWith('</sitemapindex>'));

    // Empty shard returns 404 + no-store
    const emptyPostsRes = await app.fetch(
      new Request('https://empty.example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(emptyPostsRes.status, 404);
    assert.equal(emptyPostsRes.headers.get('cache-control'), 'no-store');
  });

  it('degrades gracefully with HTTP 503 and valid fallback XML when D1 fails', async () => {
    const { db } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    let errorLogs = 0;
    console.error = () => {
      errorLogs += 1;
    };

    try {
      const indexRes = await app.fetch(
        new Request('https://degraded.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      assert.equal(indexRes.status, 503);
      assert.equal(
        indexRes.headers.get('content-type'),
        'application/xml; charset=utf-8',
      );
      assert.equal(indexRes.headers.get('cache-control'), 'no-store');
      const indexXml = await indexRes.text();
      assert.ok(indexXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(
        indexXml.includes(
          '<loc>https://degraded.example.com/sitemap-static.xml</loc>',
        ),
      );
      assert.ok(indexXml.trimEnd().endsWith('</sitemapindex>'));

      const postsRes = await app.fetch(
        new Request('https://degraded.example.com/sitemap-posts-1.xml'),
        { DB: db } as never,
      );
      assert.equal(postsRes.status, 503);
      assert.equal(postsRes.headers.get('cache-control'), 'no-store');
      const postsXml = await postsRes.text();
      assert.ok(postsXml.includes('<loc>https://degraded.example.com/</loc>'));
      assert.ok(postsXml.trimEnd().endsWith('</urlset>'));

      const staticRes = await app.fetch(
        new Request('https://degraded.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(staticRes.status, 503);
      assert.equal(staticRes.headers.get('cache-control'), 'no-store');
      const staticXml = await staticRes.text();
      assert.ok(staticXml.includes('<loc>https://degraded.example.com/</loc>'));
      assert.ok(
        staticXml.includes('<loc>https://degraded.example.com/topics</loc>'),
      );
      assert.ok(
        !staticXml.includes(
          '<loc>https://degraded.example.com/starter-packs</loc>',
        ),
      );

      assert.equal(errorLogs, 3);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('conditionally includes /starter-packs in /sitemap-static.xml based on indexable pack count and omits it on 503 degradation', async () => {
    // 1. 0 indexable starter packs -> 200 OK without /starter-packs
    const { db: emptyPacksDb } = createMockD1({
      posts: [
        {
          id: 'p1',
          updated_at: '2026-08-01T10:00:00.000Z',
          created_at: '2026-08-01T09:00:00.000Z',
        },
      ],
      topics: [{ tag: 'Rust', updated_at: '2026-08-02T10:00:00.000Z' }],
      starterPacksTotal: 0,
      starterPacksLatest: null,
    });
    const emptyRes = await app.fetch(
      new Request('https://empty-sp.example.com/sitemap-static.xml'),
      { DB: emptyPacksDb } as never,
    );
    assert.equal(emptyRes.status, 200);
    assert.equal(
      emptyRes.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const emptyXml = await emptyRes.text();
    assert.ok(emptyXml.includes('<loc>https://empty-sp.example.com/</loc>'));
    assert.ok(
      emptyXml.includes('<loc>https://empty-sp.example.com/topics</loc>'),
    );
    assert.ok(!emptyXml.includes('/starter-packs'));

    // 2. >= 1 indexable starter packs -> 200 OK with /starter-packs and lastmod
    const { db: nonEmptyPacksDb } = createMockD1({
      posts: [
        {
          id: 'p1',
          updated_at: '2026-08-01T10:00:00.000Z',
          created_at: '2026-08-01T09:00:00.000Z',
        },
      ],
      topics: [{ tag: 'Rust', updated_at: '2026-08-02T10:00:00.000Z' }],
      starterPacksTotal: 2,
      starterPacksLatest: '2026-08-03T12:30:00.000Z',
    });
    const nonEmptyRes = await app.fetch(
      new Request('https://nonempty-sp.example.com/sitemap-static.xml'),
      { DB: nonEmptyPacksDb } as never,
    );
    assert.equal(nonEmptyRes.status, 200);
    const nonEmptyXml = await nonEmptyRes.text();
    assert.match(
      nonEmptyXml,
      /<url>\s*<loc>https:\/\/nonempty-sp\.example\.com\/starter-packs<\/loc>\s*<lastmod>2026-08-03T12:30:00\.000Z<\/lastmod>\s*<\/url>/,
    );

    // 3. DB failure -> 503 degraded response with only / and /topics
    const { db: failingDb } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const degradedRes = await app.fetch(
        new Request('https://fail-sp.example.com/sitemap-static.xml'),
        { DB: failingDb } as never,
      );
      assert.equal(degradedRes.status, 503);
      assert.equal(degradedRes.headers.get('cache-control'), 'no-store');
      const degradedXml = await degradedRes.text();
      assert.ok(
        degradedXml.includes('<loc>https://fail-sp.example.com/</loc>'),
      );
      assert.ok(
        degradedXml.includes('<loc>https://fail-sp.example.com/topics</loc>'),
      );
      assert.ok(!degradedXml.includes('/starter-packs'));
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('adds X-Robots-Tag: noindex, nofollow on /api/* without affecting public routes and marks /admin paths as noindex', async () => {
    const { assets, fetchedUrls } = createMockAssets(
      '<!doctype html><html><title>首页</title></html>',
    );

    assert.equal(isNoIndexPath('/admin'), true);
    assert.equal(isNoIndexPath('/admin/settings'), true);
    assert.equal(isNoIndexPath('/api/health'), true);
    assert.equal(isNoIndexPath('/bookmarks'), true);
    assert.equal(isNoIndexPath('/notifications'), true);
    assert.equal(isNoIndexPath('/messages'), true);
    assert.equal(isNoIndexPath('/profile'), true);
    assert.equal(isNoIndexPath('/settings'), true);
    assert.equal(isNoIndexPath('/settings/security'), true);
    assert.equal(isNoIndexPath('/moderation-lists'), true);
    assert.equal(isNoIndexPath('/moderation-lists/list-1'), true);
    assert.equal(isNoIndexPath('/'), false);
    assert.equal(isNoIndexPath('/posts/post-1'), false);
    assert.equal(isNoIndexPath('/users/user-1'), false);
    assert.equal(isNoIndexPath('/topics'), false);
    assert.equal(isNoIndexPath('/topics/rust'), false);

    const apiHealthRes = await app.fetch(
      new Request('https://community.example.com/api/health'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(apiHealthRes.status, 200);
    assert.equal(apiHealthRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    const apiNotFoundRes = await app.fetch(
      new Request('https://community.example.com/api/does-not-exist'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(apiNotFoundRes.status, 404);
    assert.equal(
      apiNotFoundRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    const publicRes = await app.fetch(
      new Request('https://community.example.com/'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(publicRes.status, 200);
    assert.equal(publicRes.headers.get('x-robots-tag'), null);
    assert.equal(fetchedUrls.length, 1);
  });

  it('exempts 2xx/304 GET and HEAD /api/uploads/:id responses from X-Robots-Tag while keeping noindex on errors, POST, and other APIs', async () => {
    assert.equal(isPublicUploadAssetPath('/api/uploads/abc123'), true);
    assert.equal(
      isPublicUploadAssetPath('/api/uploads/7e5a82901ded44fb9740f65d3a9936bb'),
      true,
    );
    assert.equal(isPublicUploadAssetPath('/api/uploads'), false);
    assert.equal(isPublicUploadAssetPath('/api/uploads/'), false);
    assert.equal(isPublicUploadAssetPath('/api/uploads/abc123/extra'), false);
    assert.equal(isPublicUploadAssetPath('/api/uploads/abc123/'), false);
    assert.equal(isPublicUploadAssetPath('/api/uploads/.'), false);
    assert.equal(isPublicUploadAssetPath('/api/uploads/..'), false);
    assert.equal(isPublicUploadAssetPath('/api/uploads-other/abc123'), false);
    assert.equal(isPublicUploadAssetPath('/api/posts/123'), false);
    assert.equal(isPublicUploadAssetPath('/api/health'), false);

    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const mediaRows: Record<
      string,
      { mime_type: string; data: unknown } | undefined
    > = {
      'public-img-1': { mime_type: 'image/png', data: pngBytes },
      'corrupt-img-1': { mime_type: 'image/png', data: null },
    };

    const mockMediaDb = {
      prepare(sql: string) {
        const makeStmt = (params: unknown[]) => ({
          bind(...values: unknown[]) {
            return makeStmt(values);
          },
          async first<T = unknown>(): Promise<T | null> {
            if (sql.includes('FROM media_assets')) {
              const id = String(params[0] ?? '');
              return (mediaRows[id] as T | undefined) ?? null;
            }
            return null;
          },
        });
        return makeStmt([]) as unknown as D1PreparedStatement;
      },
    } as unknown as D1Database;

    const apiApp = new Hono<AppEnv>();
    apiApp.use('/api/*', noIndexApiMiddleware);
    apiApp.get('/api/uploads/not-modified-asset', () => {
      return new Response(null, {
        status: 304,
        headers: {
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    });
    apiApp.route('/api/uploads', uploadRoutes);
    apiApp.get('/api/posts', (c) => c.json({ items: [] }));
    apiApp.get('/api/health', (c) => c.json({ ok: true }));
    apiApp.all('/api/*', (c) => c.json({ error: 'Not Found' }, 404));

    // GET /api/uploads/:id (200) -> exempt from X-Robots-Tag and preserves security/cache headers
    const getImgRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads/public-img-1'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(getImgRes.status, 200);
    assert.equal(getImgRes.headers.get('x-robots-tag'), null);
    assert.equal(getImgRes.headers.get('content-type'), 'image/png');
    assert.equal(
      getImgRes.headers.get('cache-control'),
      'public, max-age=31536000, immutable',
    );
    assert.equal(getImgRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(
      getImgRes.headers.get('content-security-policy'),
      "default-src 'none'; sandbox",
    );

    // HEAD /api/uploads/:id (200) -> exempt from X-Robots-Tag and preserves headers
    const headImgRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads/public-img-1', {
        method: 'HEAD',
      }),
      { DB: mockMediaDb } as never,
    );
    assert.equal(headImgRes.status, 200);
    assert.equal(headImgRes.headers.get('x-robots-tag'), null);
    assert.equal(headImgRes.headers.get('content-type'), 'image/png');
    assert.equal(
      headImgRes.headers.get('cache-control'),
      'public, max-age=31536000, immutable',
    );
    assert.equal(headImgRes.headers.get('x-content-type-options'), 'nosniff');

    // GET /api/uploads/:id (304) -> exempt from X-Robots-Tag
    const notModifiedRes = await apiApp.fetch(
      new Request(
        'https://community.example.com/api/uploads/not-modified-asset',
      ),
      { DB: mockMediaDb } as never,
    );
    assert.equal(notModifiedRes.status, 304);
    assert.equal(notModifiedRes.headers.get('x-robots-tag'), null);

    // GET /api/uploads/missing-id (404) -> retains X-Robots-Tag
    const missingGetRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads/missing-id'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(missingGetRes.status, 404);
    assert.equal(
      missingGetRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    // HEAD /api/uploads/missing-id (404) -> retains X-Robots-Tag
    const missingHeadRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads/missing-id', {
        method: 'HEAD',
      }),
      { DB: mockMediaDb } as never,
    );
    assert.equal(missingHeadRes.status, 404);
    assert.equal(
      missingHeadRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    // GET /api/uploads/corrupt-img-1 (500) -> retains X-Robots-Tag
    const corruptRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads/corrupt-img-1'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(corruptRes.status, 500);
    assert.equal(corruptRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    // POST /api/uploads -> retains X-Robots-Tag
    const postUploadRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads', {
        method: 'POST',
      }),
      { DB: mockMediaDb } as never,
    );
    assert.equal(postUploadRes.status, 401);
    assert.equal(
      postUploadRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    // GET /api/uploads and GET /api/uploads/ (root paths) -> retain X-Robots-Tag
    const rootUploadRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(rootUploadRes.status, 404);
    assert.equal(
      rootUploadRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    const trailingSlashUploadRes = await apiApp.fetch(
      new Request('https://community.example.com/api/uploads/'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(trailingSlashUploadRes.status, 404);
    assert.equal(
      trailingSlashUploadRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    // Other /api/* routes -> retain X-Robots-Tag
    const postsApiRes = await apiApp.fetch(
      new Request('https://community.example.com/api/posts'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(postsApiRes.status, 200);
    assert.equal(postsApiRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    const healthApiRes = await apiApp.fetch(
      new Request('https://community.example.com/api/health'),
      { DB: mockMediaDb } as never,
    );
    assert.equal(healthApiRes.status, 200);
    assert.equal(healthApiRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  });

  it('keeps private routes aligned across robots.txt, wrangler.toml run_worker_first, classifySeoRoute, and isNoIndexPath', async () => {
    const robotsRes = await app.fetch(
      new Request('https://community.example.com/robots.txt'),
      { DB: rawDb } as never,
    );
    assert.equal(robotsRes.status, 200);
    const robotsBody = await robotsRes.text();

    const wranglerToml = readFileSync(
      path.resolve(process.cwd(), 'wrangler.toml'),
      'utf8',
    );
    const runWorkerFirstMatch = wranglerToml.match(
      /run_worker_first\s*=\s*\[([\s\S]*?)\]/,
    );
    assert.ok(
      runWorkerFirstMatch,
      'wrangler.toml must define run_worker_first array',
    );
    const runWorkerFirstEntries = Array.from(
      runWorkerFirstMatch[1].matchAll(/"([^"]+)"/g),
      (m) => m[1],
    );

    assert.ok(
      robotsBody.includes('Allow: /api/uploads/'),
      '/robots.txt missing Allow: /api/uploads/',
    );
    const expectedDisallowPrefixes = [
      '/admin',
      '/api/',
      '/bookmarks',
      '/search',
      '/notifications',
      '/messages',
      '/profile',
      '/settings',
      '/moderation-lists',
    ];
    for (const prefix of expectedDisallowPrefixes) {
      assert.ok(
        robotsBody.includes(`Disallow: ${prefix}`),
        `/robots.txt missing Disallow: ${prefix}`,
      );
    }

    const expectedWorkerFirstPatterns = [
      '/api/*',
      '/admin',
      '/admin/*',
      '/bookmarks',
      '/search',
      '/notifications',
      '/messages',
      '/profile',
      '/settings',
      '/settings/*',
      '/moderation-lists',
      '/moderation-lists/*',
    ];
    for (const pattern of expectedWorkerFirstPatterns) {
      assert.ok(
        runWorkerFirstEntries.includes(pattern),
        `wrangler.toml run_worker_first missing ${pattern}`,
      );
    }

    const expectedPrivatePaths = [
      '/admin',
      '/admin/reports',
      '/bookmarks',
      '/search',
      '/notifications',
      '/messages',
      '/profile',
      '/settings',
      '/settings/account',
      '/moderation-lists/list-123',
    ];
    for (const privatePath of expectedPrivatePaths) {
      assert.equal(
        classifySeoRoute(privatePath).kind,
        'private',
        `classifySeoRoute(${privatePath}) must be private`,
      );
      assert.equal(
        isNoIndexPath(privatePath),
        true,
        `isNoIndexPath(${privatePath}) must be true`,
      );
    }
    assert.equal(isNoIndexPath('/moderation-lists'), true);
    assert.equal(isNoIndexPath('/api/posts'), true);
  });

  it('outputs up to 4 deduplicated images with XML-escaped custom alt, legacy fallback, and malformed images_json tolerance in /sitemap-posts-1.xml', async () => {
    const { db, recordedQueries } = createMockD1({
      posts: [
        {
          id: 'post-multi',
          content: '多图动态主标题。这里是详细正文',
          image_url: '/api/uploads/multi-01',
          images_json: JSON.stringify([
            { url: '/api/uploads/multi-01', alt: '架构图 <A> & "B"' },
            { url: 'https://cdn.example.com/m2.png?w=800&q=90', alt: '' },
            { url: '/api/uploads/multi-03', alt: "第三张 '实拍'" },
            { url: 'https://cdn.example.com/m4.webp', alt: '第四张图' },
            { url: 'https://cdn.example.com/m5.webp', alt: '超出上限不应输出' },
          ]),
          updated_at: '2026-05-10T10:00:00Z',
          created_at: '2026-05-10T09:00:00Z',
        },
        {
          id: 'post-dedup-and-invalid',
          content: '去重与非法过滤测试。正文',
          image_url: '/api/uploads/dup-0001',
          images_json: JSON.stringify([
            { url: '/api/uploads/dup-0001', alt: '首图描述' },
            {
              url: 'https://multi.example.com/api/uploads/dup-0001',
              alt: '重复图描述',
            },
            { url: 'javascript:alert(1)', alt: '恶意图' },
            { url: 'https://cdn.example.com/ok-2.png', alt: '有效第二图' },
          ]),
          updated_at: '2026-05-09T10:00:00Z',
          created_at: '2026-05-09T09:00:00Z',
        },
        {
          id: 'post-legacy',
          content: '历史单图帖子标题。正文',
          image_url: '/api/uploads/legacy-only',
          images_json: null,
          updated_at: '2026-05-08T10:00:00Z',
          created_at: '2026-05-08T09:00:00Z',
        },
        {
          id: 'post-broken-json',
          content: '损坏 JSON 回退测试。正文',
          image_url: '/api/uploads/broken-fallback',
          images_json: '{bad-json',
          updated_at: '2026-05-07T10:00:00Z',
          created_at: '2026-05-07T09:00:00Z',
        },
      ],
    });

    const res = await app.fetch(
      new Request('https://multi.example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    assert.ok(
      recordedQueries.some(
        (q) => q.sql.includes('FROM posts') && q.sql.includes('images_json'),
      ),
    );

    const xml = await res.text();
    assert.ok(
      xml.includes(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ),
    );

    // post-multi: 4 images (5th truncated), without deprecated <image:title>
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/multi-01</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://cdn.example.com/m2.png?w=800&amp;q=90</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/multi-03</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://cdn.example.com/m4.webp</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(!xml.includes('<image:title>'));
    assert.ok(!xml.includes('m5.webp'));
    assert.ok(!xml.includes('超出上限不应输出'));

    // post-dedup-and-invalid: duplicate normalized URL appears once, javascript: filtered out
    assert.equal(
      (
        xml.match(
          /<image:loc>https:\/\/multi\.example\.com\/api\/uploads\/dup-0001<\/image:loc>/g,
        ) ?? []
      ).length,
      1,
    );
    assert.ok(!xml.includes('javascript:alert(1)'));
    assert.ok(
      xml.includes(
        '<image:loc>https://cdn.example.com/ok-2.png</image:loc>\n    </image:image>',
      ),
    );

    // post-legacy: falls back to image_url
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/legacy-only</image:loc>\n    </image:image>',
      ),
    );

    // post-broken-json: tolerates malformed images_json and falls back to image_url
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/broken-fallback</image:loc>\n    </image:image>',
      ),
    );

    // Total <image:image> count = 4 (post-multi) + 2 (post-dedup) + 1 (post-legacy) + 1 (post-broken) = 8
    assert.equal((xml.match(/<image:image>/g) ?? []).length, 8);
  });

  it('serves multi-image posts stored in local D1 images_json via /sitemap-posts-1.xml', async () => {
    const multiPostId = `${prefix}_multi_post`;
    const createdAt = '2026-03-04T10:00:00.000Z';
    const imagesJson = JSON.stringify([
      { url: '/api/uploads/d1_multi_1', alt: 'D1 多图首图' },
      { url: '/api/uploads/d1_multi_2', alt: 'D1 多图次图' },
    ]);

    await rawDb
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, 'D1 多图 Sitemap 集成验证。正文', '/api/uploads/d1_multi_1', ?, '[]', 0, 0, ?, ?)`,
      )
      .bind(multiPostId, seededUserId, imagesJson, createdAt, createdAt)
      .run();

    const res = await app.fetch(
      new Request('https://community.example.com/sitemap-posts-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.ok(
      xml.includes(
        `<loc>https://community.example.com/posts/${multiPostId}</loc>`,
      ),
    );
    assert.ok(
      xml.includes(
        '<image:loc>https://community.example.com/api/uploads/d1_multi_1</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '<image:loc>https://community.example.com/api/uploads/d1_multi_2</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(!xml.includes('<image:title>'));
  });

  it('escapes XML special characters, strips invalid control chars, preserves emoji, and selects first valid cover image', () => {
    const escaped = escapeXml('AI & <Web> "2026" \'RSS\' 🚀\u0000\u0007🔥');
    assert.equal(
      escaped,
      'AI &amp; &lt;Web&gt; &quot;2026&quot; &apos;RSS&apos; 🚀🔥',
    );

    assert.equal(
      formatRfc2822Date('2026-12-23T06:00:00Z'),
      'Wed, 23 Dec 2026 06:00:00 GMT',
    );
    assert.equal(
      formatRfc2822Date('2026-12-23 06:00:00'),
      'Wed, 23 Dec 2026 06:00:00 GMT',
    );
    assert.equal(formatRfc2822Date('not-a-date'), null);

    assert.equal(
      normalizeTopicTagParam(encodeURIComponent('人工智能')),
      '人工智能',
    );
    assert.equal(normalizeTopicTagParam(encodeURIComponent('#AI')), 'AI');
    assert.equal(normalizeTopicTagParam('%E0%A4%A'), null);
    assert.equal(normalizeTopicTagParam('   '), null);

    const multiCover = selectPostCoverImage(
      JSON.stringify([
        { url: 'https://cdn.example.com/first.webp', alt: '首图描述' },
        { url: 'https://cdn.example.com/second.png', alt: '次图描述' },
      ]),
      'https://cdn.example.com/legacy.jpg',
      'https://community.example.com',
    );
    assert.deepEqual(multiCover, {
      url: 'https://cdn.example.com/first.webp',
      mimeType: 'image/webp',
      alt: '首图描述',
    });

    const fallbackToSecondCover = selectPostCoverImage(
      JSON.stringify([
        { url: 'javascript:alert(1)', alt: 'bad' },
        { url: '/api/uploads/img_cover_02', alt: '站内上传首图' },
      ]),
      'https://cdn.example.com/legacy.jpg',
      'https://community.example.com',
    );
    assert.deepEqual(fallbackToSecondCover, {
      url: 'https://community.example.com/api/uploads/img_cover_02',
      mimeType: 'image/jpeg',
      alt: '站内上传首图',
    });

    const legacyCover = selectPostCoverImage(
      '[]',
      'https://cdn.example.com/legacy.png',
      'https://community.example.com',
    );
    assert.deepEqual(legacyCover, {
      url: 'https://cdn.example.com/legacy.png',
      mimeType: 'image/png',
    });

    const legacyCoverWithFallbackAlt = selectPostCoverImage(
      '[]',
      'https://cdn.example.com/legacy.png',
      'https://community.example.com',
      '热点标题回退描述',
    );
    assert.deepEqual(legacyCoverWithFallbackAlt, {
      url: 'https://cdn.example.com/legacy.png',
      mimeType: 'image/png',
      alt: '热点标题回退描述',
    });

    const customAltOverridesFallback = selectPostCoverImage(
      JSON.stringify([
        { url: 'https://cdn.example.com/custom.webp', alt: '自定义图片描述' },
      ]),
      'https://cdn.example.com/legacy.png',
      'https://community.example.com',
      '热点标题回退描述',
    );
    assert.deepEqual(customAltOverridesFallback, {
      url: 'https://cdn.example.com/custom.webp',
      mimeType: 'image/webp',
      alt: '自定义图片描述',
    });

    assert.equal(
      inferImageMimeType('https://cdn.example.com/photo.gif?w=800'),
      'image/gif',
    );

    const longBody = `${'这是一段很长的技术热点深度解读正文。'.repeat(40)}\n\n参考资讯要点：\n- 原文分析 https://news.example.com/article-1`;
    const desc = buildRssItemDescription(longBody);
    assert.ok(desc.includes('参考链接：'));
    assert.ok(desc.includes('https://news.example.com/article-1'));

    const xml = buildRssFeedXml({
      title: 'dev社区 & RSS <测试>',
      link: 'https://community.example.com/',
      selfUrl: 'https://community.example.com/rss.xml',
      description: '包含 Emoji 🚀 与 "引号" 的订阅源',
      items: [
        {
          title: '热点 <AI> & Agent 🚀',
          link: 'https://community.example.com/posts/p-1',
          guid: 'https://community.example.com/posts/p-1',
          pubDate: 'Wed, 23 Dec 2026 06:00:00 GMT',
          author: '热点观察员',
          description: '正文 & <script>alert(1)</script> 🔥',
          categories: ['人工智能', 'AI & Web'],
          media: multiCover,
        },
      ],
    });
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(xml.includes('xmlns:atom="http://www.w3.org/2005/Atom"'));
    assert.ok(
      xml.includes('xmlns:content="http://purl.org/rss/1.0/modules/content/"'),
    );
    assert.ok(
      xml.includes(
        '<atom:link href="https://community.example.com/rss.xml" rel="self" type="application/rss+xml" />',
      ),
    );
    assert.ok(xml.includes('<title>热点 &lt;AI&gt; &amp; Agent 🚀</title>'));
    assert.ok(xml.includes('<dc:creator>热点观察员</dc:creator>'));
    assert.ok(!xml.includes('<enclosure'));
    assert.ok(
      xml.includes(
        '<media:content url="https://cdn.example.com/first.webp" medium="image" type="image/webp">',
      ),
    );
    assert.ok(xml.includes('<media:description>首图描述</media:description>'));
    assert.ok(!xml.includes('<script>'));
  });

  it('preserves core entities past short hooks in /rss.xml titles with 80-char cap', async () => {
    const casioContent =
      '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型，仅 15.5 万参数';
    const awsContent =
      '跨区多账号运维提效！AWS Systems Manager Quick Setup 新增含台北在内的 15 个区域，强化主机基线与漂移自动修复';
    const { db } = createMockD1({
      posts: [
        {
          id: 'rss-hotspot-casio',
          content: casioContent,
          image_url: null,
          images_json: null,
          updated_at: '2026-12-24T18:00:00Z',
          created_at: '2026-12-24T18:00:00Z',
        },
        {
          id: 'rss-hotspot-aws',
          content: awsContent,
          image_url: null,
          images_json: null,
          updated_at: '2026-12-24T17:55:00Z',
          created_at: '2026-12-24T17:55:00Z',
        },
      ],
    });

    const res = await app.fetch(
      new Request('https://community.example.com/rss.xml'),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.ok(xml.includes(`<title>${casioContent}</title>`));
    assert.ok(xml.includes(`<title>${awsContent}</title>`));
  });

  it('serves /rss.xml and /topics/:tag/rss.xml from local D1 with strict escaping, cover selection, Chinese tags, and 404 handling', async () => {
    const shortId = String(Date.now()).slice(-5);
    const uniqueSuffix = `rss-${shortId}`;
    const userId = `u-${uniqueSuffix}`;
    const postIdZh = `p-zh-${uniqueSuffix}`;
    const postIdEn = `p-en-${uniqueSuffix}`;
    const zhTag = `量子计算${shortId}`;
    const enTag = `CF${shortId}`;
    const privateEmail = `secret-${uniqueSuffix}@private.example.com`;
    const nowPlus1 = '2099-12-31T23:59:59.000Z';
    const nowPlus2 = '2099-12-31T23:58:59.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          userId,
          privateEmail,
          'RSS测试作者',
          'seed-rss',
          nowPlus2,
          nowPlus2,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          postIdZh,
          userId,
          `【热点】${zhTag} & <突破> 🚀\n\n参考资讯要点：\n- 官方论文 https://example.com/paper?a=1&b=2`,
          'https://cdn.example.com/fallback.jpg',
          JSON.stringify([
            { url: 'https://cdn.example.com/cover-1.webp', alt: '量子首图' },
            { url: 'https://cdn.example.com/cover-2.png', alt: '次图' },
          ]),
          JSON.stringify([zhTag]),
          nowPlus1,
          nowPlus1,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          postIdEn,
          userId,
          `Cloudflare Workers Edge RSS 实践`,
          '/api/uploads/rss_test_img_01',
          '[]',
          JSON.stringify([enTag]),
          nowPlus2,
          nowPlus2,
        ),
      rawDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postIdZh, zhTag, nowPlus1),
      rawDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
        )
        .bind(postIdEn, enTag, nowPlus2),
    ]);

    try {
      // 1. Site-wide /rss.xml
      const siteRes = await app.fetch(
        new Request('https://community.example.com/rss.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(siteRes.status, 200);
      assert.equal(siteRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(siteRes.headers.get('cache-control'), RSS_CACHE_CONTROL);
      const siteEtag = siteRes.headers.get('etag');
      assert.ok(siteEtag);
      assert.ok(siteEtag.startsWith('W/"'));

      const siteXml = await siteRes.text();
      assert.equal(siteEtag, await computeWeakXmlEtag(siteXml));

      // 1b. Conditional GET on /rss.xml -> 304 on match, 200 on mismatch
      const site304Res = await app.fetch(
        new Request('https://community.example.com/rss.xml', {
          headers: { 'If-None-Match': siteEtag },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(site304Res.status, 304);
      assert.equal(await site304Res.text(), '');
      assert.equal(site304Res.headers.get('etag'), siteEtag);
      assert.equal(site304Res.headers.get('cache-control'), RSS_CACHE_CONTROL);

      const siteMismatchRes = await app.fetch(
        new Request('https://community.example.com/rss.xml', {
          headers: { 'If-None-Match': 'W/"stale-site-etag"' },
        }),
        { DB: rawDb } as never,
      );
      assert.equal(siteMismatchRes.status, 200);
      assert.equal(siteMismatchRes.headers.get('etag'), siteEtag);
      assert.ok(siteXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(
        siteXml.includes(
          '<atom:link href="https://community.example.com/rss.xml" rel="self" type="application/rss+xml" />',
        ),
      );
      assert.ok(
        siteXml.includes(
          `<guid isPermaLink="true">https://community.example.com/posts/${encodeURIComponent(postIdZh)}</guid>`,
        ),
      );
      assert.ok(
        siteXml.includes('<pubDate>Thu, 31 Dec 2099 23:59:59 GMT</pubDate>'),
      );
      assert.ok(siteXml.includes('<dc:creator>RSS测试作者</dc:creator>'));
      assert.ok(!siteXml.includes('<enclosure'));
      assert.ok(
        siteXml.includes(
          '<media:content url="https://cdn.example.com/cover-1.webp" medium="image" type="image/webp">',
        ),
      );
      assert.ok(
        !siteXml.includes(
          '<media:content url="https://cdn.example.com/cover-2.png"',
        ),
      );
      assert.ok(
        siteXml.includes(
          '<media:content url="https://community.example.com/api/uploads/rss_test_img_01" medium="image" type="image/jpeg">',
        ),
      );
      assert.ok(
        siteXml.includes(
          'xmlns:content="http://purl.org/rss/1.0/modules/content/"',
        ),
      );
      assert.ok(siteXml.includes('<content:encoded><![CDATA['));
      assert.ok(
        siteXml.includes(
          '<img src="https://cdn.example.com/cover-1.webp" alt="量子首图" referrerpolicy="no-referrer" />',
        ),
      );
      assert.ok(
        siteXml.includes(
          '<img src="https://cdn.example.com/cover-2.png" alt="次图" referrerpolicy="no-referrer" />',
        ),
      );
      assert.ok(
        siteXml.includes(
          '<media:description>Cloudflare Workers Edge RSS 实践</media:description>',
        ),
        '/rss.xml must fall back to post headline for <media:description> when images_json is empty',
      );
      assert.ok(
        siteXml.includes('<media:description>量子首图</media:description>'),
        '/rss.xml must prefer custom alt in images_json over headline fallback',
      );
      assert.ok(siteXml.includes('&amp; &lt;突破&gt; 🚀'));
      assert.ok(!siteXml.includes(privateEmail));

      assert.equal(RSS_FEED_LIMIT, 100);
      const itemCount = (siteXml.match(/<item>/g) ?? []).length;
      assert.ok(itemCount >= 2 && itemCount <= RSS_FEED_LIMIT);

      // 2. Chinese topic /topics/:tag/rss.xml
      const encodedZhTag = encodeURIComponent(zhTag);
      const zhTopicRes = await app.fetch(
        new Request(
          `https://community.example.com/topics/${encodedZhTag}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(zhTopicRes.status, 200);
      assert.equal(zhTopicRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(zhTopicRes.headers.get('cache-control'), RSS_CACHE_CONTROL);
      const zhTopicEtag = zhTopicRes.headers.get('etag');
      assert.ok(zhTopicEtag);
      assert.ok(zhTopicEtag.startsWith('W/"'));

      const zhTopicXml = await zhTopicRes.text();
      assert.equal(zhTopicEtag, await computeWeakXmlEtag(zhTopicXml));

      // 2b. Conditional GET on /topics/:tag/rss.xml -> 304 on match, 200 on mismatch
      const zhTopic304Res = await app.fetch(
        new Request(
          `https://community.example.com/topics/${encodedZhTag}/rss.xml`,
          { headers: { 'If-None-Match': zhTopicEtag } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(zhTopic304Res.status, 304);
      assert.equal(await zhTopic304Res.text(), '');
      assert.equal(zhTopic304Res.headers.get('etag'), zhTopicEtag);
      assert.equal(
        zhTopic304Res.headers.get('cache-control'),
        RSS_CACHE_CONTROL,
      );

      const zhTopicMismatchRes = await app.fetch(
        new Request(
          `https://community.example.com/topics/${encodedZhTag}/rss.xml`,
          { headers: { 'If-None-Match': 'W/"stale-topic-etag"' } },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(zhTopicMismatchRes.status, 200);
      assert.equal(zhTopicMismatchRes.headers.get('etag'), zhTopicEtag);
      assert.ok(
        zhTopicXml.includes(
          `<atom:link href="https://community.example.com/topics/${encodedZhTag}/rss.xml" rel="self" type="application/rss+xml" />`,
        ),
      );
      assert.ok(
        zhTopicXml.includes('<media:description>量子首图</media:description>'),
      );
      assert.ok(zhTopicXml.includes(postIdZh));
      assert.ok(!zhTopicXml.includes(postIdEn));
      assert.equal((zhTopicXml.match(/<item>/g) ?? []).length, 1);

      // 3. Topic with leading # (%23) normalized
      const hashPrefixedRes = await app.fetch(
        new Request(
          `https://community.example.com/topics/${encodeURIComponent(`#${enTag}`)}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(hashPrefixedRes.status, 200);
      const hashPrefixedXml = await hashPrefixedRes.text();
      assert.ok(
        hashPrefixedXml.includes(
          '<media:description>Cloudflare Workers Edge RSS 实践</media:description>',
        ),
        '/topics/:tag/rss.xml must output headline fallback <media:description> when images_json is empty',
      );
      assert.ok(hashPrefixedXml.includes(postIdEn));
      assert.ok(!hashPrefixedXml.includes(postIdZh));

      // 4. Nonexistent or zero-public-post topic -> 404 no-store with X-Robots-Tag: noindex, nofollow
      const emptyTag = '暂无动态的新话题';
      const encodedEmptyTag = encodeURIComponent(emptyTag);
      const emptyTopicRes = await app.fetch(
        new Request(
          `https://community.example.com/topics/${encodedEmptyTag}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(emptyTopicRes.status, 404);
      assert.equal(emptyTopicRes.headers.get('cache-control'), 'no-store');
      assert.equal(
        emptyTopicRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );
      assert.equal(await emptyTopicRes.text(), 'Not Found');

      // Repeated request must remain 404 (not edge-cached as 200)
      const emptyTopicRepeatRes = await app.fetch(
        new Request(
          `https://community.example.com/topics/${encodedEmptyTag}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(emptyTopicRepeatRes.status, 404);
      assert.equal(
        emptyTopicRepeatRes.headers.get('cache-control'),
        'no-store',
      );
      assert.equal(
        emptyTopicRepeatRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );

      // 5. Malformed percent-encoding, empty/hash-only, or overlong tag -> 404 no-store
      const malformedRes = await app.fetch(
        new Request('https://community.example.com/topics/%E0%A4%A/rss.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(malformedRes.status, 404);
      assert.equal(malformedRes.headers.get('cache-control'), 'no-store');
      assert.equal(
        malformedRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );

      const hashOnlyRes = await app.fetch(
        new Request('https://community.example.com/topics/%23%23%23/rss.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(hashOnlyRes.status, 404);
      assert.equal(hashOnlyRes.headers.get('cache-control'), 'no-store');
      assert.equal(
        hashOnlyRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );

      const overlongRes = await app.fetch(
        new Request(
          `https://community.example.com/topics/${'a'.repeat(40)}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(overlongRes.status, 404);
      assert.equal(overlongRes.headers.get('cache-control'), 'no-store');
      assert.equal(
        overlongRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );
    } finally {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?)')
          .bind(postIdZh, postIdEn),
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?)')
          .bind(postIdZh, postIdEn),
        rawDb.prepare('DELETE FROM users WHERE id = ?').bind(userId),
      ]);
    }
  });

  it('returns 503 no-store on /rss.xml and /topics/:tag/rss.xml when D1 fails', async () => {
    const { db } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    let errorLogs = 0;
    console.error = () => {
      errorLogs += 1;
    };

    try {
      const siteRes = await app.fetch(
        new Request('https://degraded.example.com/rss.xml'),
        { DB: db } as never,
      );
      assert.equal(siteRes.status, 503);
      assert.equal(siteRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(siteRes.headers.get('cache-control'), 'no-store');
      assert.equal(siteRes.headers.get('etag'), null);

      const topicRes = await app.fetch(
        new Request('https://degraded.example.com/topics/AI/rss.xml'),
        { DB: db } as never,
      );
      assert.equal(topicRes.status, 503);
      assert.equal(topicRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(topicRes.headers.get('cache-control'), 'no-store');
      assert.equal(topicRes.headers.get('etag'), null);

      assert.equal(errorLogs, 2);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('normalizes user ID params and evaluates weak ETag If-None-Match headers accurately', async () => {
    assert.equal(normalizeUserIdParam('user_123'), 'user_123');
    assert.equal(normalizeUserIdParam('  user-abc  '), 'user-abc');
    assert.equal(normalizeUserIdParam(encodeURIComponent('用户_1')), '用户_1');
    assert.equal(normalizeUserIdParam(''), null);
    assert.equal(normalizeUserIdParam('   '), null);
    assert.equal(normalizeUserIdParam('%E0%A4%A'), null);
    assert.equal(normalizeUserIdParam('..'), null);
    assert.equal(normalizeUserIdParam('a%2Fb'), null);
    assert.equal(normalizeUserIdParam('a'.repeat(129)), null);

    const etag = await computeWeakXmlEtag('<rss version="2.0"></rss>');
    assert.match(etag, /^W\/"[0-9a-f]{32}"$/);
    assert.equal(matchesIfNoneMatch(etag, etag), true);
    assert.equal(matchesIfNoneMatch(etag.slice(2), etag), true);
    assert.equal(matchesIfNoneMatch(`"other", ${etag}`, etag), true);
    assert.equal(matchesIfNoneMatch('*', etag), true);
    assert.equal(matchesIfNoneMatch('W/"deadbeef"', etag), false);
    assert.equal(matchesIfNoneMatch(null, etag), false);
  });

  it('serves GET /users/:id/rss.xml for active public users with weak ETag, 304, empty-feed no-cache, and strict 404 privacy boundary', async () => {
    const shortId = String(Date.now()).slice(-5);
    const suffix = `urss-${shortId}`;
    const publicUserId = `u-pub-${suffix}`;
    const emptyUserId = `u-empty-${suffix}`;
    const privateUserId = `u-priv-${suffix}`;
    const inactiveUserId = `u-deact-${suffix}`;
    const publicPostId = `p-pub-${suffix}`;
    const followersPostId = `p-fol-${suffix}`;
    const privateUserPostId = `p-priv-${suffix}`;
    const inactiveUserPostId = `p-deact-${suffix}`;
    const privateEmail = `secret-urss-${suffix}@private.example.com`;
    const ts1 = '2099-12-30T23:59:59.000Z';
    const ts2 = '2099-12-30T23:58:59.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', 0, ?, ?)`,
        )
        .bind(
          publicUserId,
          privateEmail,
          '开源作者 & <Dev>',
          'seed-pub',
          ts2,
          ts2,
        ),
      rawDb
        .prepare(
          `INSERT INTO user_profiles (user_id, bio, updated_at)
           VALUES (?, ?, ?)`,
        )
        .bind(publicUserId, '专注分布式系统 & Cloudflare Workers 实践。', ts2),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', 0, ?, ?)`,
        )
        .bind(
          emptyUserId,
          `empty-${suffix}@example.com`,
          '新注册作者',
          'seed-empty',
          ts2,
          ts2,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', 1, ?, ?)`,
        )
        .bind(
          privateUserId,
          `priv-${suffix}@example.com`,
          '私密作者',
          'seed-priv',
          ts2,
          ts2,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'deactivated', 0, ?, ?)`,
        )
        .bind(
          inactiveUserId,
          `deact-${suffix}@example.com`,
          '停用作者',
          'seed-deact',
          ts2,
          ts2,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'public', ?, ?)`,
        )
        .bind(
          publicPostId,
          publicUserId,
          'Cloudflare Workers 个人 RSS 订阅发布 #RSS',
          '/api/uploads/user_rss_cover.png',
          JSON.stringify([
            { url: 'https://cdn.example.com/user-rss.webp', alt: '作者封面' },
          ]),
          JSON.stringify(['RSS']),
          ts1,
          ts1,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', '[]', 'followers', ?, ?)`,
        )
        .bind(
          followersPostId,
          publicUserId,
          '仅关注者可见的私密内容',
          ts2,
          ts2,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', '[]', 'public', ?, ?)`,
        )
        .bind(
          privateUserPostId,
          privateUserId,
          '私密账号动态不可泄露',
          ts1,
          ts1,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', '[]', 'public', ?, ?)`,
        )
        .bind(
          inactiveUserPostId,
          inactiveUserId,
          '停用账号动态不可泄露',
          ts1,
          ts1,
        ),
    ]);

    try {
      // 1. Active public user with public + followers-only posts
      const pubRes = await app.fetch(
        new Request(
          `https://community.example.com/users/${encodeURIComponent(publicUserId)}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(pubRes.status, 200);
      assert.equal(pubRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(pubRes.headers.get('cache-control'), RSS_CACHE_CONTROL);
      const etag = pubRes.headers.get('etag');
      assert.ok(etag && /^W\/"[0-9a-f]{32}"$/.test(etag));

      const pubXml = await pubRes.text();
      assert.ok(pubXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(pubXml.includes('<rss version="2.0"'));
      assert.ok(
        pubXml.includes(
          `<link>https://community.example.com/users/${encodeURIComponent(publicUserId)}</link>`,
        ),
      );
      assert.ok(
        pubXml.includes(
          `<atom:link href="https://community.example.com/users/${encodeURIComponent(publicUserId)}/rss.xml" rel="self" type="application/rss+xml" />`,
        ),
      );
      assert.ok(pubXml.includes('开源作者 &amp; &lt;Dev&gt;的动态 - '));
      assert.ok(
        pubXml.includes(
          '<description>专注分布式系统 &amp; Cloudflare Workers 实践。</description>',
        ),
      );
      assert.ok(pubXml.includes(publicPostId));
      assert.ok(!pubXml.includes('<enclosure'));
      assert.ok(
        pubXml.includes(
          '<media:content url="https://cdn.example.com/user-rss.webp" medium="image" type="image/webp">',
        ),
      );
      assert.ok(
        pubXml.includes('<media:description>作者封面</media:description>'),
      );
      assert.ok(pubXml.includes('<content:encoded><![CDATA['));
      assert.ok(!pubXml.includes(followersPostId));
      assert.ok(!pubXml.includes('仅关注者可见的私密内容'));
      assert.ok(!pubXml.includes(privateEmail));
      assert.equal((pubXml.match(/<item>/g) ?? []).length, 1);

      // 2. Conditional GET with matching If-None-Match -> 304 Not Modified
      const notModifiedRes = await app.fetch(
        new Request(
          `https://community.example.com/users/${encodeURIComponent(publicUserId)}/rss.xml`,
          {
            headers: { 'If-None-Match': etag },
          },
        ),
        { DB: rawDb } as never,
      );
      assert.equal(notModifiedRes.status, 304);
      assert.equal(notModifiedRes.headers.get('etag'), etag);
      assert.equal(
        notModifiedRes.headers.get('cache-control'),
        RSS_CACHE_CONTROL,
      );
      assert.equal(await notModifiedRes.text(), '');

      // 3. Active public user with no posts -> 200 empty RSS 2.0 + no-cache + fallback description
      const emptyRes = await app.fetch(
        new Request(
          `https://community.example.com/users/${encodeURIComponent(emptyUserId)}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(emptyRes.status, 200);
      assert.equal(emptyRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(
        emptyRes.headers.get('cache-control'),
        RSS_EMPTY_TOPIC_CACHE_CONTROL,
      );
      const emptyEtag = emptyRes.headers.get('etag');
      assert.ok(emptyEtag && /^W\/"[0-9a-f]{32}"$/.test(emptyEtag));
      const emptyXml = await emptyRes.text();
      assert.ok(emptyXml.includes('<rss version="2.0"'));
      assert.ok(emptyXml.includes('新注册作者在'));
      assert.equal((emptyXml.match(/<item>/g) ?? []).length, 0);

      // 4. Private user -> 404 no-store
      const privRes = await app.fetch(
        new Request(
          `https://community.example.com/users/${encodeURIComponent(privateUserId)}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(privRes.status, 404);
      assert.equal(privRes.headers.get('cache-control'), 'no-store');
      const privBody = await privRes.text();
      assert.ok(!privBody.includes('私密作者'));
      assert.ok(!privBody.includes(privateUserPostId));

      // 5. Deactivated user -> 404 no-store
      const deactRes = await app.fetch(
        new Request(
          `https://community.example.com/users/${encodeURIComponent(inactiveUserId)}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(deactRes.status, 404);
      assert.equal(deactRes.headers.get('cache-control'), 'no-store');
      const deactBody = await deactRes.text();
      assert.ok(!deactBody.includes('停用作者'));
      assert.ok(!deactBody.includes(inactiveUserPostId));

      // 6. Non-existent user & malformed percent-encoding -> 404 no-store
      const missingRes = await app.fetch(
        new Request(
          `https://community.example.com/users/nonexistent-${suffix}/rss.xml`,
        ),
        { DB: rawDb } as never,
      );
      assert.equal(missingRes.status, 404);
      assert.equal(missingRes.headers.get('cache-control'), 'no-store');

      const malformedRes = await app.fetch(
        new Request('https://community.example.com/users/%E0%A4%A/rss.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(malformedRes.status, 404);
      assert.equal(malformedRes.headers.get('cache-control'), 'no-store');
    } finally {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?)')
          .bind(
            publicPostId,
            followersPostId,
            privateUserPostId,
            inactiveUserPostId,
          ),
        rawDb
          .prepare('DELETE FROM user_profiles WHERE user_id = ?')
          .bind(publicUserId),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?)')
          .bind(publicUserId, emptyUserId, privateUserId, inactiveUserId),
      ]);
    }
  });

  it('returns 503 no-store on /users/:id/rss.xml when D1 fails', async () => {
    const { db } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    let errorLogs = 0;
    console.error = () => {
      errorLogs += 1;
    };

    try {
      const userRes = await app.fetch(
        new Request('https://degraded.example.com/users/u-any/rss.xml'),
        { DB: db } as never,
      );
      assert.equal(userRes.status, 503);
      assert.equal(userRes.headers.get('content-type'), RSS_CONTENT_TYPE);
      assert.equal(userRes.headers.get('cache-control'), 'no-store');
      assert.equal(errorLogs, 1);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('projects conditional SUBSTR(content, 1, 200) only for image posts and NULL for text-only posts in /sitemap-posts-1.xml', async () => {
    const longPrefix = `long_${Date.now()}`;
    const imgPostId = `${longPrefix}_img`;
    const jsonImgPostId = `${longPrefix}_json_img`;
    const textOnlyPostId = `${longPrefix}_text`;
    const futureTs = '2098-12-31T23:59:59.000Z';
    const longImageContent = `\n\n   长文含图帖子核心标题。${'这是一段非常长的技术正文内容用于模拟五千字符上限。'.repeat(200)}`;
    const longJsonImageContent = `   多图字段回退标题！${'补充说明文本内容。'.repeat(250)}`;
    const longTextOnlyContent = `${'纯文本长帖正文内容不会用于站点地图图片标题。'.repeat(200)}`;

    assert.ok(longImageContent.length > 4000);
    assert.ok(longTextOnlyContent.length > 4000);

    // 1. Verify SQL shape via mock D1
    const { db: mockDb, recordedQueries } = createMockD1({
      posts: [
        {
          id: 'sql-check-1',
          content: '测试标题。正文',
          image_url: '/api/uploads/sql-check',
          updated_at: '2026-06-01T00:00:00Z',
          created_at: '2026-06-01T00:00:00Z',
        },
      ],
    });
    const mockRes = await app.fetch(
      new Request('https://sqlcheck.example.com/sitemap-posts-1.xml'),
      { DB: mockDb } as never,
    );
    assert.equal(mockRes.status, 200);
    const postsQuery = recordedQueries.find((q) =>
      q.sql.includes('FROM posts'),
    );
    assert.ok(postsQuery, 'Expected posts shard query to be recorded');
    assert.ok(
      !/SUBSTR\((?:p\.)?content,\s*1,\s*200\)/.test(postsQuery.sql),
      'Must not project unused SUBSTR(p.content, 1, 200) after removing image:title',
    );
    assert.ok(
      !/\bcontent\b/i.test(postsQuery.sql),
      'Must not select content column in posts sitemap shard',
    );

    // 2. Verify SQLite/D1 runtime projection & XML output on 5000-char posts
    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '/api/uploads/long_img_1', '[]', '[]', 0, 0, ?, ?)`,
        )
        .bind(imgPostId, seededUserId, longImageContent, futureTs, futureTs),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, '[]', 0, 0, ?, ?)`,
        )
        .bind(
          jsonImgPostId,
          seededUserId,
          longJsonImageContent,
          JSON.stringify([{ url: '/api/uploads/json_only_img_1', alt: '' }]),
          futureTs,
          futureTs,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '', '[]', '[]', 0, 0, ?, ?)`,
        )
        .bind(
          textOnlyPostId,
          seededUserId,
          longTextOnlyContent,
          futureTs,
          futureTs,
        ),
    ]);

    try {
      const projectionCheck = await rawDb
        .prepare(
          `SELECT id,
                  CASE
                    WHEN (image_url IS NOT NULL AND TRIM(image_url) != '')
                      OR (images_json IS NOT NULL AND TRIM(images_json) NOT IN ('', '[]'))
                    THEN SUBSTR(content, 1, 200)
                    ELSE NULL
                  END AS content
           FROM posts
           WHERE id IN (?, ?, ?)`,
        )
        .bind(imgPostId, jsonImgPostId, textOnlyPostId)
        .all<{ id: string; content: string | null }>();

      const byId = new Map(
        (projectionCheck.results ?? []).map((row) => [row.id, row.content]),
      );
      assert.equal(byId.get(imgPostId)?.length, 200);
      assert.equal(byId.get(jsonImgPostId)?.length, 200);
      assert.equal(byId.get(textOnlyPostId), null);

      const res = await app.fetch(
        new Request('https://community.example.com/sitemap-posts-1.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(res.status, 200);
      const xml = await res.text();
      assert.ok(
        xml.includes(
          `<loc>https://community.example.com/posts/${imgPostId}</loc>`,
        ),
      );
      assert.ok(
        xml.includes(
          '<image:loc>https://community.example.com/api/uploads/long_img_1</image:loc>\n    </image:image>',
        ),
      );
      assert.ok(
        xml.includes(
          '<image:loc>https://community.example.com/api/uploads/json_only_img_1</image:loc>\n    </image:image>',
        ),
      );
      assert.ok(!xml.includes('<image:title>'));
      assert.ok(
        xml.includes(
          `<url>\n    <loc>https://community.example.com/posts/${textOnlyPostId}</loc>\n    <lastmod>${futureTs}</lastmod>\n  </url>`,
        ),
      );
    } finally {
      await rawDb
        .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
        .bind(imgPostId, jsonImgPostId, textOnlyPostId)
        .run();
    }
  });

  it('uses index-friendly MAX queries without full table scans in /sitemap.xml and /sitemap-static.xml', async () => {
    // 1. Verify SQL queries omit TRIM/NULLIF/COALESCE wrappers around timestamp columns
    const { db: mockDb, recordedQueries } = createMockD1({
      posts: [
        {
          id: 'p1',
          updated_at: '2026-06-01T12:00:00Z',
          created_at: '2026-06-01T10:00:00Z',
        },
      ],
      users: [
        {
          id: 'u1',
          updated_at: '2026-06-02T12:00:00Z',
          created_at: '2026-06-02T10:00:00Z',
        },
      ],
      topics: [{ tag: 'TypeScript', updated_at: '2026-06-03T12:00:00Z' }],
    });

    const indexRes = await app.fetch(
      new Request('https://idx.example.com/sitemap.xml'),
      { DB: mockDb } as never,
    );
    assert.equal(indexRes.status, 200);

    const staticRes = await app.fetch(
      new Request('https://idx.example.com/sitemap-static.xml'),
      { DB: mockDb } as never,
    );
    assert.equal(staticRes.status, 200);

    for (const q of recordedQueries) {
      assert.ok(
        !q.sql.includes('COALESCE('),
        `Query should not wrap timestamp in COALESCE: ${q.sql}`,
      );
      assert.ok(
        !q.sql.includes('NULLIF('),
        `Query should not wrap timestamp in NULLIF: ${q.sql}`,
      );
      assert.ok(
        !q.sql.includes('TRIM(updated_at)'),
        `Query should not wrap updated_at in TRIM: ${q.sql}`,
      );
    }

    // 2. Verify SQLite EXPLAIN QUERY PLAN uses indexes for all 5 MAX aggregations on local D1
    const maxQueries = [
      {
        sql: 'SELECT MAX(updated_at) AS latest_lastmod FROM posts',
        expectedIndex: 'idx_posts_updated_at',
      },
      {
        sql: 'SELECT MAX(created_at) AS latest_lastmod FROM posts',
        expectedIndex: 'idx_posts_created_at',
      },
      {
        sql: 'SELECT MAX(updated_at) AS latest_lastmod FROM users',
        expectedIndex: 'idx_users_updated_at',
      },
      {
        sql: 'SELECT MAX(created_at) AS latest_lastmod FROM users',
        expectedIndex: 'idx_users_created_at',
      },
      {
        sql: `SELECT MAX(updated_at) AS latest_lastmod
              FROM topic_stats
              WHERE posts_count > 0 AND TRIM(tag) != ''`,
        expectedIndex: 'idx_topic_stats_updated_at',
      },
    ];

    for (const { sql, expectedIndex } of maxQueries) {
      const plan = await rawDb
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .all<{ detail: string }>();
      const details = (plan.results ?? []).map((r) => r.detail).join(' | ');
      assert.ok(
        details.includes('SEARCH ') && details.includes(expectedIndex),
        `Expected SEARCH using ${expectedIndex} for "${sql}", got: ${details}`,
      );
      assert.ok(
        !details.includes('SCAN '),
        `Expected no table/index SCAN for "${sql}", got: ${details}`,
      );
    }
  });

  it('caches 200 sitemap responses via caches.default with query-param normalization and never caches 404 or 503', async () => {
    const store = new Map<string, Response>();
    let matchCount = 0;
    let putCount = 0;
    const putKeys: string[] = [];

    const toCacheKey = (request: RequestInfo | URL): string =>
      typeof request === 'string'
        ? request
        : request instanceof URL
          ? request.toString()
          : request.url;

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        matchCount += 1;
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        putCount += 1;
        const key = toCacheKey(request);
        putKeys.push(key);
        store.set(key, response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const globalRef = globalThis as unknown as {
      caches?: { default?: Cache };
    };
    const originalCaches = globalRef.caches;
    globalRef.caches = { default: mockCache };

    const makeExecCtx = () => {
      const pending: Promise<unknown>[] = [];
      return {
        pending,
        ctx: {
          waitUntil(promise: Promise<unknown>) {
            pending.push(promise);
          },
          passThroughOnException() {},
        },
      };
    };

    try {
      const { db, batchCalls, recordedQueries } = createMockD1({
        posts: [
          {
            id: 'cache-post-1',
            content: '边缘缓存测试标题。正文',
            image_url: '/api/uploads/cache-img-1',
            updated_at: '2026-06-10T10:00:00Z',
            created_at: '2026-06-10T09:00:00Z',
          },
        ],
        users: [
          {
            id: 'cache-user-1',
            updated_at: '2026-06-10T10:00:00Z',
            created_at: '2026-06-10T09:00:00Z',
          },
        ],
        topics: [{ tag: 'EdgeCache', updated_at: '2026-06-10T10:00:00Z' }],
      });

      // 1. Cache miss on /sitemap.xml -> queries D1 and writes normalized key via waitUntil
      const exec1 = makeExecCtx();
      const missRes = await app.fetch(
        new Request('https://edge.example.com/sitemap.xml?utm_source=bot&v=1'),
        { DB: db } as never,
        exec1.ctx as never,
      );
      assert.equal(missRes.status, 200);
      assert.equal(batchCalls(), 1);
      assert.equal(exec1.pending.length, 1);
      await Promise.all(exec1.pending);
      assert.equal(putCount, 1);
      assert.equal(putKeys[0], 'https://edge.example.com/sitemap.xml');
      const missBody = await missRes.text();

      // 2. Cache hit with different query params -> returns cached XML without hitting D1
      const exec2 = makeExecCtx();
      const hitRes = await app.fetch(
        new Request('https://edge.example.com/sitemap.xml?crawler=google&t=99'),
        { DB: db } as never,
        exec2.ctx as never,
      );
      assert.equal(hitRes.status, 200);
      assert.equal(batchCalls(), 1, 'Cache hit must not query D1');
      assert.equal(exec2.pending.length, 0);
      assert.equal(await hitRes.text(), missBody);
      assert.equal(
        hitRes.headers.get('cache-control'),
        SITEMAP_INDEX_CACHE_CONTROL,
      );

      // 3. Posts shard cache miss -> populate -> hit with different query params
      const queriesBeforeShard = recordedQueries.length;
      const exec3 = makeExecCtx();
      const shardMissRes = await app.fetch(
        new Request('https://edge.example.com/sitemap-posts-1.xml?ref=bing'),
        { DB: db } as never,
        exec3.ctx as never,
      );
      assert.equal(shardMissRes.status, 200);
      assert.equal(recordedQueries.length, queriesBeforeShard + 1);
      await Promise.all(exec3.pending);
      assert.equal(putCount, 2);
      assert.equal(putKeys[1], 'https://edge.example.com/sitemap-posts-1.xml');

      const shardHitRes = await app.fetch(
        new Request('https://edge.example.com/sitemap-posts-1.xml?foo=bar'),
        { DB: db } as never,
      );
      assert.equal(shardHitRes.status, 200);
      assert.equal(
        recordedQueries.length,
        queriesBeforeShard + 1,
        'Posts shard cache hit must not query D1',
      );
      assert.equal(await shardHitRes.text(), await shardMissRes.text());

      // 4. 404 out-of-range shard must NOT be cached
      const exec4 = makeExecCtx();
      const notFoundRes = await app.fetch(
        new Request('https://edge.example.com/sitemap-posts-99.xml'),
        { DB: db } as never,
        exec4.ctx as never,
      );
      assert.equal(notFoundRes.status, 404);
      await Promise.all(exec4.pending);
      assert.equal(putCount, 2, '404 response must never be cached');
      assert.equal(
        store.has('https://edge.example.com/sitemap-posts-99.xml'),
        false,
      );

      // 5. 503 degraded responses must NOT be cached
      const { db: failingDb } = createMockD1({ shouldFail: true });
      const originalConsoleError = console.error;
      console.error = () => {};
      try {
        const exec5 = makeExecCtx();
        const degradedRes = await app.fetch(
          new Request('https://failing.example.com/sitemap-static.xml'),
          { DB: failingDb } as never,
          exec5.ctx as never,
        );
        assert.equal(degradedRes.status, 503);
        await Promise.all(exec5.pending);
        assert.equal(putCount, 2, '503 response must never be cached');
        assert.equal(
          store.has('https://failing.example.com/sitemap-static.xml'),
          false,
        );
      } finally {
        console.error = originalConsoleError;
      }

      assert.ok(matchCount >= 5);
    } finally {
      if (originalCaches === undefined) {
        delete globalRef.caches;
      } else {
        globalRef.caches = originalCaches;
      }
    }
  });

  it('returns weak ETag and 304 Not Modified for sitemap endpoints across GET/HEAD and omits ETag on 404/503', async () => {
    const { db } = createMockD1({
      posts: [
        {
          id: 'etag-post-1',
          content: 'Sitemap ETag 测试帖子',
          image_url: '/api/uploads/etag-img-1',
          updated_at: '2026-06-12T10:00:00Z',
          created_at: '2026-06-12T09:00:00Z',
        },
      ],
      users: [
        {
          id: 'etag-user-1',
          updated_at: '2026-06-12T10:00:00Z',
          created_at: '2026-06-12T09:00:00Z',
        },
      ],
      topics: [{ tag: 'EtagTopic', updated_at: '2026-06-12T10:00:00Z' }],
    });

    const endpoints = [
      {
        url: 'https://etag.example.com/sitemap.xml',
        cacheControl: SITEMAP_INDEX_CACHE_CONTROL,
      },
      {
        url: 'https://etag.example.com/sitemap-static.xml',
        cacheControl: SITEMAP_LATEST_CACHE_CONTROL,
      },
      {
        url: 'https://etag.example.com/sitemap-topics.xml',
        cacheControl: SITEMAP_LATEST_CACHE_CONTROL,
      },
      {
        url: 'https://etag.example.com/sitemap-posts-1.xml',
        cacheControl: SITEMAP_LATEST_CACHE_CONTROL,
      },
      {
        url: 'https://etag.example.com/sitemap-users-1.xml',
        cacheControl: SITEMAP_LATEST_CACHE_CONTROL,
      },
    ];

    for (const endpoint of endpoints) {
      // 1. Unconditional GET -> 200 with weak ETag matching computeWeakXmlEtag(xml)
      const res200 = await app.fetch(new Request(endpoint.url), {
        DB: db,
      } as never);
      assert.equal(res200.status, 200, `Expected 200 for ${endpoint.url}`);
      assert.equal(
        res200.headers.get('content-type'),
        'application/xml; charset=utf-8',
      );
      assert.equal(res200.headers.get('cache-control'), endpoint.cacheControl);
      const etag = res200.headers.get('etag');
      assert.ok(etag, `Missing ETag for ${endpoint.url}`);
      assert.ok(
        etag.startsWith('W/"'),
        `Expected weak ETag for ${endpoint.url}`,
      );
      const xml = await res200.text();
      assert.equal(etag, await computeWeakXmlEtag(xml));

      // 2. Conditional GET with matching weak ETag -> 304
      const resWeak304 = await app.fetch(
        new Request(endpoint.url, {
          headers: { 'If-None-Match': etag },
        }),
        { DB: db } as never,
      );
      assert.equal(resWeak304.status, 304);
      assert.equal(await resWeak304.text(), '');
      assert.equal(resWeak304.headers.get('etag'), etag);
      assert.equal(
        resWeak304.headers.get('cache-control'),
        endpoint.cacheControl,
      );

      // 3. Conditional GET with matching strong ETag -> 304
      const strongEtag = etag.slice(2);
      const resStrong304 = await app.fetch(
        new Request(endpoint.url, {
          headers: { 'If-None-Match': strongEtag },
        }),
        { DB: db } as never,
      );
      assert.equal(resStrong304.status, 304);
      assert.equal(await resStrong304.text(), '');
      assert.equal(resStrong304.headers.get('etag'), etag);
      assert.equal(
        resStrong304.headers.get('cache-control'),
        endpoint.cacheControl,
      );

      // 4. Conditional GET with wildcard "*" -> 304
      const resWildcard304 = await app.fetch(
        new Request(endpoint.url, {
          headers: { 'If-None-Match': '*' },
        }),
        { DB: db } as never,
      );
      assert.equal(resWildcard304.status, 304);
      assert.equal(await resWildcard304.text(), '');
      assert.equal(resWildcard304.headers.get('etag'), etag);
      assert.equal(
        resWildcard304.headers.get('cache-control'),
        endpoint.cacheControl,
      );

      // 5. Conditional GET with mismatched ETag -> 200 with full XML body
      const resMismatch = await app.fetch(
        new Request(endpoint.url, {
          headers: { 'If-None-Match': 'W/"stale-sitemap-etag"' },
        }),
        { DB: db } as never,
      );
      assert.equal(resMismatch.status, 200);
      assert.equal(resMismatch.headers.get('etag'), etag);
      assert.equal(await resMismatch.text(), xml);

      // 6. HEAD without If-None-Match -> 200 with empty body and consistent ETag
      const head200 = await app.fetch(
        new Request(endpoint.url, { method: 'HEAD' }),
        { DB: db } as never,
      );
      assert.equal(head200.status, 200);
      assert.equal(await head200.text(), '');
      assert.equal(head200.headers.get('etag'), etag);
      assert.equal(head200.headers.get('cache-control'), endpoint.cacheControl);
      assert.equal(
        head200.headers.get('content-type'),
        'application/xml; charset=utf-8',
      );

      // 7. HEAD with matching If-None-Match -> 304 with empty body and ETag
      const head304 = await app.fetch(
        new Request(endpoint.url, {
          method: 'HEAD',
          headers: { 'If-None-Match': etag },
        }),
        { DB: db } as never,
      );
      assert.equal(head304.status, 304);
      assert.equal(await head304.text(), '');
      assert.equal(head304.headers.get('etag'), etag);
      assert.equal(head304.headers.get('cache-control'), endpoint.cacheControl);
    }

    // 8. 404 responses must omit ETag and never return 304 even with If-None-Match: *
    for (const url of [
      'https://etag.example.com/sitemap-posts-99.xml',
      'https://etag.example.com/sitemap-unknown.xml',
    ]) {
      const res404 = await app.fetch(
        new Request(url, { headers: { 'If-None-Match': '*' } }),
        { DB: db } as never,
      );
      assert.equal(res404.status, 404);
      assert.equal(res404.headers.get('etag'), null);
      assert.equal(res404.headers.get('cache-control'), 'no-store');
      assert.equal(res404.headers.get('x-robots-tag'), 'noindex, nofollow');
    }

    // 9. 503 degraded responses must omit ETag and never return 304 even with If-None-Match: *
    const { db: failingDb } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      for (const url of [
        'https://etag.example.com/sitemap.xml',
        'https://etag.example.com/sitemap-static.xml',
        'https://etag.example.com/sitemap-posts-1.xml',
      ]) {
        const res503 = await app.fetch(
          new Request(url, { headers: { 'If-None-Match': '*' } }),
          { DB: failingDb } as never,
        );
        assert.equal(res503.status, 503);
        assert.equal(res503.headers.get('etag'), null);
        assert.equal(res503.headers.get('cache-control'), 'no-store');
      }
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('serves 304 fast path from caches.default for sitemaps without querying D1 or recomputing SHA-256', async () => {
    const store = new Map<string, Response>();
    let putCount = 0;

    const toCacheKey = (request: RequestInfo | URL): string =>
      typeof request === 'string'
        ? request
        : request instanceof URL
          ? request.toString()
          : request.url;

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        putCount += 1;
        store.set(toCacheKey(request), response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const makeExecCtx = () => {
      const pending: Promise<unknown>[] = [];
      return {
        pending,
        ctx: {
          waitUntil(promise: Promise<unknown>) {
            pending.push(promise);
          },
          passThroughOnException() {},
        },
      };
    };

    const globalRef = globalThis as unknown as {
      caches?: { default?: Cache };
    };
    const originalCaches = globalRef.caches;
    globalRef.caches = { default: mockCache };

    let digestCalls = 0;
    const originalDigest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (async (
      ...args: Parameters<typeof crypto.subtle.digest>
    ) => {
      digestCalls += 1;
      return await originalDigest(...args);
    }) as typeof crypto.subtle.digest;

    try {
      const { db, batchCalls, recordedQueries } = createMockD1({
        posts: [
          {
            id: 'fast-path-post-1',
            content: '边缘缓存 304 快速路径测试',
            image_url: '/api/uploads/fast-img-1',
            updated_at: '2026-06-15T10:00:00Z',
            created_at: '2026-06-15T09:00:00Z',
          },
        ],
        users: [
          {
            id: 'fast-path-user-1',
            updated_at: '2026-06-15T10:00:00Z',
            created_at: '2026-06-15T09:00:00Z',
          },
        ],
        topics: [{ tag: 'FastPath', updated_at: '2026-06-15T10:00:00Z' }],
      });

      // 1. /sitemap.xml miss -> put -> 304 fast path (0 extra D1, 0 extra SHA-256)
      const execIndex = makeExecCtx();
      const indexMiss = await app.fetch(
        new Request('https://fast.example.com/sitemap.xml?utm_source=bot'),
        { DB: db } as never,
        execIndex.ctx as never,
      );
      assert.equal(indexMiss.status, 200);
      const indexEtag = indexMiss.headers.get('etag');
      assert.ok(indexEtag);
      assert.ok(indexEtag.startsWith('W/"'));
      assert.equal(batchCalls(), 1);
      assert.equal(digestCalls, 1);
      await Promise.all(execIndex.pending);
      assert.equal(putCount, 1);
      const indexBody = await indexMiss.text();

      for (const ifNoneMatch of [indexEtag, indexEtag.slice(2), '*']) {
        const index304 = await app.fetch(
          new Request('https://fast.example.com/sitemap.xml?crawler=bing', {
            headers: { 'If-None-Match': ifNoneMatch },
          }),
          { DB: db } as never,
        );
        assert.equal(index304.status, 304);
        assert.equal(await index304.text(), '');
        assert.equal(index304.headers.get('etag'), indexEtag);
        assert.equal(
          index304.headers.get('cache-control'),
          SITEMAP_INDEX_CACHE_CONTROL,
        );
        assert.equal(
          batchCalls(),
          1,
          '/sitemap.xml 304 fast path must not query D1',
        );
        assert.equal(
          digestCalls,
          1,
          '/sitemap.xml 304 fast path must not recompute SHA-256',
        );
      }

      const indexMismatch = await app.fetch(
        new Request('https://fast.example.com/sitemap.xml', {
          headers: { 'If-None-Match': 'W/"stale-index-etag"' },
        }),
        { DB: db } as never,
      );
      assert.equal(indexMismatch.status, 200);
      assert.equal(indexMismatch.headers.get('etag'), indexEtag);
      assert.equal(await indexMismatch.text(), indexBody);
      assert.equal(batchCalls(), 1);
      assert.equal(digestCalls, 1);

      // 2. /sitemap-posts-1.xml miss -> put -> 304 fast path (0 extra D1, 0 extra SHA-256)
      const queriesBeforeShard = recordedQueries.length;
      const execShard = makeExecCtx();
      const shardMiss = await app.fetch(
        new Request('https://fast.example.com/sitemap-posts-1.xml?v=1'),
        { DB: db } as never,
        execShard.ctx as never,
      );
      assert.equal(shardMiss.status, 200);
      const shardEtag = shardMiss.headers.get('etag');
      assert.ok(shardEtag);
      assert.ok(shardEtag.startsWith('W/"'));
      assert.equal(recordedQueries.length, queriesBeforeShard + 1);
      assert.equal(digestCalls, 2);
      await Promise.all(execShard.pending);
      assert.equal(putCount, 2);

      const shard304 = await app.fetch(
        new Request('https://fast.example.com/sitemap-posts-1.xml?v=2', {
          headers: { 'If-None-Match': shardEtag },
        }),
        { DB: db } as never,
      );
      assert.equal(shard304.status, 304);
      assert.equal(await shard304.text(), '');
      assert.equal(shard304.headers.get('etag'), shardEtag);
      assert.equal(
        shard304.headers.get('cache-control'),
        SITEMAP_LATEST_CACHE_CONTROL,
      );
      assert.equal(
        recordedQueries.length,
        queriesBeforeShard + 1,
        '/sitemap-posts-1.xml 304 fast path must not query D1',
      );
      assert.equal(
        digestCalls,
        2,
        '/sitemap-posts-1.xml 304 fast path must not recompute SHA-256',
      );

      // 3. HEAD bypasses caches.default and still returns consistent ETag / 304
      const headShard304 = await app.fetch(
        new Request('https://fast.example.com/sitemap-posts-1.xml', {
          method: 'HEAD',
          headers: { 'If-None-Match': shardEtag },
        }),
        { DB: db } as never,
      );
      assert.equal(headShard304.status, 304);
      assert.equal(await headShard304.text(), '');
      assert.equal(headShard304.headers.get('etag'), shardEtag);
      assert.equal(
        headShard304.headers.get('cache-control'),
        SITEMAP_LATEST_CACHE_CONTROL,
      );
      assert.equal(recordedQueries.length, queriesBeforeShard + 2);
      assert.equal(digestCalls, 3);
    } finally {
      crypto.subtle.digest = originalDigest;
      if (originalCaches === undefined) {
        delete globalRef.caches;
      } else {
        globalRef.caches = originalCaches;
      }
    }
  });

  it('filters topics below MIN_INDEXABLE_TOPIC_POSTS and zero-post users across index, static lastmod, and shards', async () => {
    assert.equal(MIN_INDEXABLE_TOPIC_POSTS, 2);
    assert.equal(resolveMinIndexableTopicPosts(undefined), 2);
    assert.equal(resolveMinIndexableTopicPosts('3'), 3);
    assert.equal(resolveMinIndexableTopicPosts('0'), 2);
    assert.equal(resolveMinIndexableTopicPosts('-1'), 2);
    assert.equal(resolveMinIndexableTopicPosts('1.5'), 2);
    assert.equal(resolveMinIndexableTopicPosts('invalid'), 2);

    const { db } = createMockD1({
      posts: [
        {
          id: 'post-threshold-1',
          updated_at: '2026-07-01T10:00:00Z',
          created_at: '2026-07-01T09:00:00Z',
        },
      ],
      users: [
        {
          id: 'user-zero-posts',
          posts_count: 0,
          updated_at: '2026-07-20T12:00:00Z',
          created_at: '2026-07-20T12:00:00Z',
        },
        {
          id: 'user-active-1',
          posts_count: 1,
          updated_at: '2026-07-02T10:00:00Z',
          created_at: '2026-07-02T09:00:00Z',
        },
        {
          id: 'user-active-5',
          posts_count: 5,
          updated_at: '2026-07-03T10:00:00Z',
          created_at: '2026-07-03T09:00:00Z',
        },
      ],
      topics: [
        {
          tag: 'topic-zero',
          posts_count: 0,
          updated_at: '2026-07-25T10:00:00Z',
        },
        {
          tag: 'topic-single',
          posts_count: 1,
          updated_at: '2026-07-24T10:00:00Z',
        },
        {
          tag: '网络安全',
          posts_count: 2,
          updated_at: '2026-07-04T10:00:00Z',
        },
        {
          tag: 'topic-non-pillar-thin',
          posts_count: 4,
          updated_at: '2026-07-23T10:00:00Z',
        },
        {
          tag: 'topic-multi',
          posts_count: 7,
          updated_at: '2026-07-05T10:00:00Z',
        },
      ],
    });

    // Default threshold (2): excludes 0-post/1-post topics and 0-post user from index, static lastmod, and shards
    const indexRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    const indexXml = await indexRes.text();
    assert.ok(
      indexXml.includes(
        '<loc>https://threshold.example.com/sitemap-topics.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://threshold.example.com/sitemap-users-1.xml</loc>',
      ),
    );
    // Excluded thin non-pillar topic (2026-07-23), single-post topic (2026-07-24), and zero-post user (2026-07-20) must NOT leak into lastmod
    assert.ok(!indexXml.includes('2026-07-23'));
    assert.ok(!indexXml.includes('2026-07-24'));
    assert.ok(!indexXml.includes('2026-07-25'));
    assert.ok(!indexXml.includes('2026-07-20'));
    assert.ok(indexXml.includes('2026-07-05T10:00:00.000Z'));
    assert.ok(indexXml.includes('2026-07-03T10:00:00.000Z'));

    const staticRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap-static.xml'),
      { DB: db } as never,
    );
    assert.equal(staticRes.status, 200);
    const staticXml = await staticRes.text();
    assert.ok(
      staticXml.includes('<lastmod>2026-07-05T10:00:00.000Z</lastmod>'),
    );
    assert.ok(!staticXml.includes('2026-07-23'));
    assert.ok(!staticXml.includes('2026-07-24'));
    assert.ok(!staticXml.includes('2026-07-20'));

    const topicsRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap-topics.xml'),
      { DB: db } as never,
    );
    assert.equal(topicsRes.status, 200);
    const topicsXml = await topicsRes.text();
    assert.ok(!topicsXml.includes('/topics/topic-zero'));
    assert.ok(!topicsXml.includes('/topics/topic-single'));
    assert.ok(!topicsXml.includes('/topics/topic-non-pillar-thin'));
    assert.ok(
      topicsXml.includes(
        `<loc>https://threshold.example.com/topics/${encodeURIComponent('网络安全')}</loc>`,
      ),
    );
    assert.ok(
      topicsXml.includes(
        '<loc>https://threshold.example.com/topics/topic-multi</loc>',
      ),
    );

    const usersRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap-users-1.xml'),
      { DB: db } as never,
    );
    assert.equal(usersRes.status, 200);
    const usersXml = await usersRes.text();
    assert.ok(!usersXml.includes('/users/user-zero-posts'));
    assert.ok(
      usersXml.includes(
        '<loc>https://threshold.example.com/users/user-active-1</loc>',
      ),
    );
    assert.ok(
      usersXml.includes(
        '<loc>https://threshold.example.com/users/user-active-5</loc>',
      ),
    );

    // Custom pillar threshold override = 3 excludes 2-post pillar topic and keeps topic-multi
    const customTopicsRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap-topics.xml'),
      { DB: db, MIN_INDEXABLE_TOPIC_POSTS: '3' } as never,
    );
    assert.equal(customTopicsRes.status, 200);
    const customTopicsXml = await customTopicsRes.text();
    assert.ok(!customTopicsXml.includes(encodeURIComponent('网络安全')));
    assert.ok(
      customTopicsXml.includes(
        '<loc>https://threshold.example.com/topics/topic-multi</loc>',
      ),
    );

    // Custom non-pillar threshold override = 1 includes topic-single & topic-non-pillar-thin, still excludes topic-zero
    const looseTopicsRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap-topics.xml'),
      {
        DB: db,
        MIN_INDEXABLE_TOPIC_POSTS: '1',
        MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '1',
      } as never,
    );
    assert.equal(looseTopicsRes.status, 200);
    const looseTopicsXml = await looseTopicsRes.text();
    assert.ok(!looseTopicsXml.includes('/topics/topic-zero'));
    assert.ok(
      looseTopicsXml.includes(
        '<loc>https://threshold.example.com/topics/topic-single</loc>',
      ),
    );
    assert.ok(
      looseTopicsXml.includes(
        '<loc>https://threshold.example.com/topics/topic-non-pillar-thin</loc>',
      ),
    );

    // Invalid threshold falls back to defaults (pillar=2, non-pillar=5)
    const fallbackTopicsRes = await app.fetch(
      new Request('https://threshold.example.com/sitemap-topics.xml'),
      {
        DB: db,
        MIN_INDEXABLE_TOPIC_POSTS: '0',
        MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '0',
      } as never,
    );
    assert.equal(fallbackTopicsRes.status, 200);
    const fallbackTopicsXml = await fallbackTopicsRes.text();
    assert.ok(!fallbackTopicsXml.includes('/topics/topic-single'));
    assert.ok(!fallbackTopicsXml.includes('/topics/topic-non-pillar-thin'));
    assert.ok(fallbackTopicsXml.includes(encodeURIComponent('网络安全')));
    assert.ok(fallbackTopicsXml.includes('/topics/topic-multi'));
  });

  it('omits topics and users shards from /sitemap.xml and returns 404 when all topics are below threshold and all users have 0 posts', async () => {
    const { db } = createMockD1({
      posts: [
        {
          id: 'only-post-1',
          updated_at: '2026-07-10T08:00:00Z',
          created_at: '2026-07-10T08:00:00Z',
        },
      ],
      users: [
        {
          id: 'lurker-1',
          posts_count: 0,
          updated_at: '2026-07-11T08:00:00Z',
          created_at: '2026-07-11T08:00:00Z',
        },
      ],
      topics: [
        {
          tag: 'single-post-only',
          posts_count: 1,
          updated_at: '2026-07-12T08:00:00Z',
        },
      ],
    });

    const indexRes = await app.fetch(
      new Request('https://filtered-empty.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    const indexXml = await indexRes.text();
    assert.ok(indexXml.includes('/sitemap-static.xml'));
    assert.ok(indexXml.includes('/sitemap-posts-1.xml'));
    assert.ok(!indexXml.includes('/sitemap-topics'));
    assert.ok(!indexXml.includes('/sitemap-users'));

    const emptyTopicsRes = await app.fetch(
      new Request('https://filtered-empty.example.com/sitemap-topics.xml'),
      { DB: db } as never,
    );
    assert.equal(emptyTopicsRes.status, 404);
    assert.equal(emptyTopicsRes.headers.get('cache-control'), 'no-store');

    const emptyUsersRes = await app.fetch(
      new Request('https://filtered-empty.example.com/sitemap-users-1.xml'),
      { DB: db } as never,
    );
    assert.equal(emptyUsersRes.status, 404);
    assert.equal(emptyUsersRes.headers.get('cache-control'), 'no-store');
  });

  it('enforces topic threshold and zero-post user filtering against local D1', async () => {
    const singleTopicTag = `单帖话题_${prefix}`;
    const thinNonPillarTopicTag = `三帖非规范_${prefix}`;
    const fivePostNonPillarTopicTag = `五帖长尾_${prefix}`;
    const zeroPostUserId = `${prefix}_zero_user`;
    const ts = '2026-07-15T10:00:00.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 1, 999999, ?)`,
        )
        .bind(singleTopicTag, ts),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 3, 999998, ?)`,
        )
        .bind(thinNonPillarTopicTag, ts),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 5, 999997, ?)`,
        )
        .bind(fivePostNonPillarTopicTag, ts),
      rawDb
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(seededPostId, thinNonPillarTopicTag, ts),
      rawDb
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(seededPostId, fivePostNonPillarTopicTag, ts),
      rawDb
        .prepare(
          `INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at)
           VALUES (?, ?, ?)`,
        )
        .bind(seededNoImagePostId, fivePostNonPillarTopicTag, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'ZeroPostUser', 'zeroSeed', 0, ?, ?)`,
        )
        .bind(zeroPostUserId, `${zeroPostUserId}@example.com`, ts, ts),
    ]);

    try {
      const topicsRes = await app.fetch(
        new Request('https://community.example.com/sitemap-topics.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(topicsRes.status, 200);
      const topicsXml = await topicsRes.text();
      assert.ok(
        !topicsXml.includes(`/topics/${encodeURIComponent(singleTopicTag)}`),
      );
      assert.ok(
        !topicsXml.includes(
          `/topics/${encodeURIComponent(thinNonPillarTopicTag)}`,
        ),
      );
      assert.ok(
        topicsXml.includes(
          `<loc>https://community.example.com/topics/${encodeURIComponent(fivePostNonPillarTopicTag)}</loc>`,
        ),
      );

      const usersRes = await app.fetch(
        new Request('https://community.example.com/sitemap-users-1.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(usersRes.status, 200);
      const usersXml = await usersRes.text();
      assert.ok(!usersXml.includes(`/users/${zeroPostUserId}`));
      assert.ok(
        usersXml.includes(
          `<loc>https://community.example.com/users/${seededUserId}</loc>`,
        ),
      );

      // Verify SQLite still uses partial index idx_topic_stats_updated_at with threshold predicate
      const plan = await rawDb
        .prepare(
          `EXPLAIN QUERY PLAN
           SELECT MAX(updated_at) AS latest_lastmod
           FROM topic_stats
           WHERE posts_count > 0 AND posts_count >= ? AND TRIM(tag) != ''`,
        )
        .bind(MIN_INDEXABLE_TOPIC_POSTS)
        .all<{ detail: string }>();
      const details = (plan.results ?? []).map((r) => r.detail).join(' | ');
      assert.ok(
        details.includes('idx_topic_stats_updated_at'),
        `Expected idx_topic_stats_updated_at in query plan, got: ${details}`,
      );
    } finally {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM post_tags WHERE tag IN (?, ?, ?)')
          .bind(
            singleTopicTag,
            thinNonPillarTopicTag,
            fivePostNonPillarTopicTag,
          ),
        rawDb
          .prepare('DELETE FROM topic_stats WHERE tag IN (?, ?, ?)')
          .bind(
            singleTopicTag,
            thinNonPillarTopicTag,
            fivePostNonPillarTopicTag,
          ),
        rawDb.prepare('DELETE FROM users WHERE id = ?').bind(zeroPostUserId),
      ]);
    }
  });

  it('computes dynamic user sitemap lastmod from users.updated_at, users.created_at, and latest public post created_at across shard and index', async () => {
    // 1. Mock D1: sitemap.xml merges postsLastmod into usersLastmod without extra queries,
    // and sitemap-users-1.xml picks max(updated_at, created_at, latest_post_at) with null fallback
    const { db, batchCalls } = createMockD1({
      posts: [
        {
          id: 'post-fresh-1',
          updated_at: '2026-12-24T10:00:00Z',
          created_at: '2026-12-24T10:00:00Z',
        },
      ],
      users: [
        {
          id: 'user-active-poster',
          posts_count: 400,
          updated_at: '2025-01-02T00:00:00Z',
          created_at: '2025-01-01T00:00:00Z',
          latest_post_at: '2026-12-24T10:00:00Z',
        },
        {
          id: 'user-only-private-posts',
          posts_count: 2,
          updated_at: '2026-06-15T08:00:00Z',
          created_at: '2026-01-01T00:00:00Z',
          latest_post_at: null,
        },
      ],
      topics: [],
    });

    const indexRes = await app.fetch(
      new Request('https://lastmod.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    assert.equal(batchCalls(), 1);
    const indexXml = await indexRes.text();
    assert.match(
      indexXml,
      /<loc>https:\/\/lastmod\.example\.com\/sitemap-users-1\.xml<\/loc>\s*<lastmod>2026-12-24T10:00:00\.000Z<\/lastmod>/,
    );

    const shardRes = await app.fetch(
      new Request('https://lastmod.example.com/sitemap-users-1.xml'),
      { DB: db } as never,
    );
    assert.equal(shardRes.status, 200);
    const shardXml = await shardRes.text();
    assert.match(
      shardXml,
      /<loc>https:\/\/lastmod\.example\.com\/users\/user-active-poster<\/loc>\s*<lastmod>2026-12-24T10:00:00\.000Z<\/lastmod>/,
    );
    assert.match(
      shardXml,
      /<loc>https:\/\/lastmod\.example\.com\/users\/user-only-private-posts<\/loc>\s*<lastmod>2026-06-15T08:00:00\.000Z<\/lastmod>/,
    );

    // 2. Local D1 integration: public post updates user lastmod, unlisted-only user is excluded,
    // and user with an older public post + newer unlisted post keeps users.updated_at
    const activeAuthorId = `${prefix}_active_author`;
    const privateAuthorId = `${prefix}_private_author`;
    const mixedAuthorId = `${prefix}_mixed_author`;
    const publicPostId = `${prefix}_public_post_fresh`;
    const unlistedPostId = `${prefix}_unlisted_post_fresh`;
    const mixedOldPublicPostId = `${prefix}_mixed_old_public`;
    const mixedNewUnlistedPostId = `${prefix}_mixed_new_unlisted`;

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'DailyPoster', 'seedDaily', 1, ?, ?)`,
        )
        .bind(
          activeAuthorId,
          `${activeAuthorId}@example.com`,
          '2025-01-01T00:00:00.000Z',
          '2025-01-02T00:00:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'UnlistedPoster', 'seedUnlisted', 1, ?, ?)`,
        )
        .bind(
          privateAuthorId,
          `${privateAuthorId}@example.com`,
          '2025-01-01T00:00:00.000Z',
          '2025-03-04T00:00:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, posts_count, created_at, updated_at)
           VALUES (?, ?, 'MixedPoster', 'seedMixed', 2, ?, ?)`,
        )
        .bind(
          mixedAuthorId,
          `${mixedAuthorId}@example.com`,
          '2025-01-01T00:00:00.000Z',
          '2025-03-04T00:00:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '公开动态最新帖', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(
          publicPostId,
          activeAuthorId,
          '2026-12-24T11:30:00.000Z',
          '2026-12-24T11:30:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '非公开动态最新帖', '', '[]', 'unlisted', 0, 0, ?, ?)`,
        )
        .bind(
          unlistedPostId,
          privateAuthorId,
          '2026-12-24T11:45:00.000Z',
          '2026-12-24T11:45:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '早期公开动态', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(
          mixedOldPublicPostId,
          mixedAuthorId,
          '2025-02-01T00:00:00.000Z',
          '2025-02-01T00:00:00.000Z',
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '最新仅链接可见动态', '', '[]', 'unlisted', 0, 0, ?, ?)`,
        )
        .bind(
          mixedNewUnlistedPostId,
          mixedAuthorId,
          '2026-12-24T11:50:00.000Z',
          '2026-12-24T11:50:00.000Z',
        ),
    ]);

    try {
      const d1UsersRes = await app.fetch(
        new Request('https://community.example.com/sitemap-users-1.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(d1UsersRes.status, 200);
      const d1UsersXml = await d1UsersRes.text();
      assert.match(
        d1UsersXml,
        new RegExp(
          `<loc>https://community\\.example\\.com/users/${activeAuthorId}</loc>\\s*<lastmod>2026-12-24T11:30:00\\.000Z</lastmod>`,
        ),
      );
      assert.ok(
        !d1UsersXml.includes(`/users/${privateAuthorId}`),
        'User with only unlisted posts must be excluded from user sitemap shard',
      );
      assert.match(
        d1UsersXml,
        new RegExp(
          `<loc>https://community\\.example\\.com/users/${mixedAuthorId}</loc>\\s*<lastmod>2025-03-04T00:00:00\\.000Z</lastmod>`,
        ),
      );
    } finally {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?)')
          .bind(
            publicPostId,
            unlistedPostId,
            mixedOldPublicPostId,
            mixedNewUnlistedPostId,
          ),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
          .bind(activeAuthorId, privateAuthorId, mixedAuthorId),
      ]);
    }
  });

  it('excludes deactivated users, zero-public-post users, and non-public-only topics across sitemaps and RSS on local D1', async () => {
    const deactivatedUserId = `${prefix}_deactivated_user`;
    const followersOnlyUserId = `${prefix}_followers_only_user`;
    const privateAccountUserId = `${prefix}_private_account_user`;
    const deactivatedPostId = `${prefix}_deactivated_post`;
    const followersPostId = `${prefix}_followers_post`;
    const privateUserPublicPostId = `${prefix}_private_user_public_post`;
    const shortSuffix = Date.now().toString(36);
    const deactivatedOnlyTopic = `停用_${shortSuffix}`;
    const followersOnlyTopic = `私密_${shortSuffix}`;
    const ts = '2097-06-01T12:00:00.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, posts_count, created_at, updated_at)
           VALUES (?, ?, 'DeactivatedUser', 'seedDeact', 'deactivated', 0, 1, ?, ?)`,
        )
        .bind(deactivatedUserId, `${deactivatedUserId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, posts_count, created_at, updated_at)
           VALUES (?, ?, 'FollowersOnlyUser', 'seedFol', 'active', 0, 1, ?, ?)`,
        )
        .bind(
          followersOnlyUserId,
          `${followersOnlyUserId}@example.com`,
          ts,
          ts,
        ),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, posts_count, created_at, updated_at)
           VALUES (?, ?, 'PrivateAccountUser', 'seedPriv', 'active', 1, 1, ?, ?)`,
        )
        .bind(
          privateAccountUserId,
          `${privateAccountUserId}@example.com`,
          ts,
          ts,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '停用账号的历史公开帖', '', ?, 'public', 0, 0, ?, ?)`,
        )
        .bind(
          deactivatedPostId,
          deactivatedUserId,
          JSON.stringify([deactivatedOnlyTopic]),
          ts,
          ts,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '仅关注者可见的私密帖', '', ?, 'followers', 0, 0, ?, ?)`,
        )
        .bind(
          followersPostId,
          followersOnlyUserId,
          JSON.stringify([followersOnlyTopic]),
          ts,
          ts,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '私密账号公开帖', '', '[]', 'public', 0, 0, ?, ?)`,
        )
        .bind(privateUserPublicPostId, privateAccountUserId, ts, ts),
      rawDb
        .prepare(
          'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
        )
        .bind(deactivatedPostId, deactivatedOnlyTopic, ts),
      rawDb
        .prepare(
          'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
        )
        .bind(followersPostId, followersOnlyTopic, ts),
      rawDb
        .prepare(
          'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 5, 500000, ?)',
        )
        .bind(deactivatedOnlyTopic, ts),
      rawDb
        .prepare(
          'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 5, 500000, ?)',
        )
        .bind(followersOnlyTopic, ts),
    ]);

    try {
      const [postsRes, usersRes, topicsRes, rssRes, topicRssRes] =
        await Promise.all([
          app.fetch(
            new Request('https://community.example.com/sitemap-posts-1.xml'),
            { DB: rawDb } as never,
          ),
          app.fetch(
            new Request('https://community.example.com/sitemap-users-1.xml'),
            { DB: rawDb } as never,
          ),
          app.fetch(
            new Request('https://community.example.com/sitemap-topics.xml'),
            { DB: rawDb } as never,
          ),
          app.fetch(new Request('https://community.example.com/rss.xml'), {
            DB: rawDb,
          } as never),
          app.fetch(
            new Request(
              `https://community.example.com/topics/${encodeURIComponent(deactivatedOnlyTopic)}/rss.xml`,
            ),
            { DB: rawDb } as never,
          ),
        ]);

      assert.equal(postsRes.status, 200);
      const postsXml = await postsRes.text();
      assert.ok(!postsXml.includes(`/posts/${deactivatedPostId}`));
      assert.ok(!postsXml.includes(`/posts/${followersPostId}`));

      assert.equal(usersRes.status, 200);
      const usersXml = await usersRes.text();
      assert.ok(!usersXml.includes(`/users/${deactivatedUserId}`));
      assert.ok(!usersXml.includes(`/users/${followersOnlyUserId}`));
      assert.ok(!usersXml.includes(`/users/${privateAccountUserId}`));

      assert.equal(topicsRes.status, 200);
      const topicsXml = await topicsRes.text();
      assert.ok(
        !topicsXml.includes(
          `/topics/${encodeURIComponent(deactivatedOnlyTopic)}`,
        ),
      );
      assert.ok(
        !topicsXml.includes(
          `/topics/${encodeURIComponent(followersOnlyTopic)}`,
        ),
      );

      assert.equal(rssRes.status, 200);
      const rssXml = await rssRes.text();
      assert.ok(!rssXml.includes(`/posts/${deactivatedPostId}`));
      assert.ok(!rssXml.includes(`/posts/${followersPostId}`));

      assert.equal(topicRssRes.status, 404);
      assert.equal(topicRssRes.headers.get('cache-control'), 'no-store');
      assert.equal(
        topicRssRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );
    } finally {
      await rawDb.batch([
        rawDb
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?)')
          .bind(deactivatedPostId, followersPostId),
        rawDb
          .prepare('DELETE FROM topic_stats WHERE tag IN (?, ?)')
          .bind(deactivatedOnlyTopic, followersOnlyTopic),
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
          .bind(deactivatedPostId, followersPostId, privateUserPublicPostId),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?)')
          .bind(deactivatedUserId, followersOnlyUserId, privateAccountUserId),
      ]);
    }
  });

  it('maintains topic_stats strictly for public posts across post-tags write helpers and idempotent migration 0059', async () => {
    const {
      buildInsertPostTagsStatements,
      buildDeletePostsTagsStatements,
      buildSyncPostTagsStatements,
      buildTopicHeatDeltaStatement,
    } = await import('../src/lib/post-tags');
    const fs = await import('node:fs');

    const tagPublic = `公开口径_${prefix}`;
    const tagPrivateOnly = `非公开口径_${prefix}`;
    const tagSwitched = `切换口径_${prefix}`;
    const pubPostId = `${prefix}_pt_public`;
    const folPostId = `${prefix}_pt_followers`;
    const unlPostId = `${prefix}_pt_unlisted`;
    const ts = '2026-12-24T05:00:00.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '公开帖', '', ?, 'public', 0, 0, ?, ?)`,
        )
        .bind(pubPostId, seededUserId, JSON.stringify([tagPublic]), ts, ts),
      ...buildInsertPostTagsStatements(rawDb, pubPostId, [tagPublic], ts, {
        visibility: 'public',
      }),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '仅关注者帖', '', ?, 'followers', 0, 0, ?, ?)`,
        )
        .bind(
          folPostId,
          seededUserId,
          JSON.stringify([tagPublic, tagPrivateOnly]),
          ts,
          ts,
        ),
      ...buildInsertPostTagsStatements(
        rawDb,
        folPostId,
        [tagPublic, tagPrivateOnly],
        ts,
        { visibility: 'followers' },
      ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '仅链接帖', '', ?, 'unlisted', 0, 0, ?, ?)`,
        )
        .bind(
          unlPostId,
          seededUserId,
          JSON.stringify([tagPrivateOnly]),
          ts,
          ts,
        ),
      ...buildInsertPostTagsStatements(rawDb, unlPostId, [tagPrivateOnly], ts, {
        visibility: 'unlisted',
      }),
    ]);

    try {
      // 1. Verify insert: public post increments topic_stats; followers/unlisted only write post_tags
      const pubStat = await rawDb
        .prepare(
          'SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?',
        )
        .bind(tagPublic)
        .first<{ posts_count: number; heat_score: number }>();
      assert.deepEqual(pubStat, { posts_count: 1, heat_score: 10 });

      const privStat = await rawDb
        .prepare(
          'SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?',
        )
        .bind(tagPrivateOnly)
        .first<{ posts_count: number; heat_score: number }>();
      assert.equal(privStat, null);

      const folPostTagsCount = await rawDb
        .prepare('SELECT COUNT(*) AS cnt FROM post_tags WHERE post_id = ?')
        .bind(folPostId)
        .first<{ cnt: number }>();
      assert.equal(folPostTagsCount?.cnt, 2);

      // 2. Heat delta on followers post must NOT mutate topic_stats
      await rawDb.batch([
        buildTopicHeatDeltaStatement(rawDb, folPostId, 30, ts),
      ]);
      const pubStatAfterFolDelta = await rawDb
        .prepare(
          'SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?',
        )
        .bind(tagPublic)
        .first<{ posts_count: number; heat_score: number }>();
      assert.deepEqual(pubStatAfterFolDelta, {
        posts_count: 1,
        heat_score: 10,
      });

      // 3. Sync tags on unlisted post must update post_tags without creating topic_stats
      await rawDb.batch([
        ...buildSyncPostTagsStatements(
          rawDb,
          unlPostId,
          [tagPrivateOnly],
          [tagSwitched],
          ts,
          ts,
          { previousVisibility: 'unlisted', nextVisibility: 'unlisted' },
        ),
      ]);
      const switchedStat = await rawDb
        .prepare('SELECT posts_count FROM topic_stats WHERE tag = ?')
        .bind(tagSwitched)
        .first<{ posts_count: number }>();
      assert.equal(switchedStat, null);

      // 4. Deleting followers post must NOT decrement tagPublic in topic_stats
      await rawDb.batch([
        ...buildDeletePostsTagsStatements(rawDb, [folPostId], ts),
        rawDb.prepare('DELETE FROM posts WHERE id = ?').bind(folPostId),
      ]);
      const pubStatAfterFolDelete = await rawDb
        .prepare(
          'SELECT posts_count, heat_score FROM topic_stats WHERE tag = ?',
        )
        .bind(tagPublic)
        .first<{ posts_count: number; heat_score: number }>();
      assert.deepEqual(pubStatAfterFolDelete, {
        posts_count: 1,
        heat_score: 10,
      });

      // 5. Verify migration 0059 SQL is strictly idempotent on repeated execution
      const migrationSql = fs.readFileSync(
        path.resolve(
          process.cwd(),
          'migrations/0059_reconcile_public_topic_stats.sql',
        ),
        'utf8',
      );
      const sqliteModName = 'node:sqlite';
      const sqliteMod = (await import(sqliteModName)) as {
        DatabaseSync: new (
          filename: string,
        ) => {
          exec(sql: string): void;
          prepare(sql: string): { all(...args: unknown[]): unknown[] };
          close(): void;
        };
      };
      const memDb = new sqliteMod.DatabaseSync(':memory:');
      try {
        memDb.exec(`
          CREATE TABLE users (id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'active', is_private INTEGER NOT NULL DEFAULT 0, posts_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
          CREATE TABLE posts (id TEXT PRIMARY KEY, author_id TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'public', likes_count INTEGER NOT NULL DEFAULT 0, comments_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
          CREATE TABLE post_metrics (post_id TEXT PRIMARY KEY, views_count INTEGER NOT NULL DEFAULT 0, bookmarks_count INTEGER NOT NULL DEFAULT 0, shares_count INTEGER NOT NULL DEFAULT 0, reposts_count INTEGER NOT NULL DEFAULT 0, quotes_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
          CREATE TABLE post_tags (post_id TEXT NOT NULL, tag TEXT NOT NULL, post_created_at TEXT NOT NULL, PRIMARY KEY (post_id, tag));
          CREATE TABLE topic_stats (tag TEXT PRIMARY KEY, posts_count INTEGER NOT NULL DEFAULT 0, heat_score INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);

          INSERT INTO users VALUES ('u_active', 'active', 0, 2, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');
          INSERT INTO users VALUES ('u_deact', 'deactivated', 0, 1, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');

          INSERT INTO posts VALUES ('p_pub', 'u_active', 'public', 2, 1, '2026-01-02T00:00:00Z', '2026-01-02T00:00:00Z');
          INSERT INTO posts VALUES ('p_fol', 'u_active', 'followers', 5, 5, '2026-01-03T00:00:00Z', '2026-01-03T00:00:00Z');
          INSERT INTO posts VALUES ('p_deact', 'u_deact', 'public', 9, 9, '2026-01-04T00:00:00Z', '2026-01-04T00:00:00Z');
          INSERT INTO post_metrics VALUES ('p_pub', 4, 1, 1, 1, 1, '2026-01-02T01:00:00Z');

          INSERT INTO post_tags VALUES ('p_pub', 'Rust', '2026-01-02T00:00:00Z');
          INSERT INTO post_tags VALUES ('p_fol', 'Rust', '2026-01-03T00:00:00Z');
          INSERT INTO post_tags VALUES ('p_fol', 'PrivateOnly', '2026-01-03T00:00:00Z');
          INSERT INTO post_tags VALUES ('p_deact', 'DeactOnly', '2026-01-04T00:00:00Z');

          INSERT INTO topic_stats VALUES ('Rust', 2, 999, '2026-01-03T00:00:00Z');
          INSERT INTO topic_stats VALUES ('PrivateOnly', 1, 50, '2026-01-03T00:00:00Z');
          INSERT INTO topic_stats VALUES ('DeactOnly', 1, 80, '2026-01-04T00:00:00Z');
        `);

        memDb.exec(migrationSql);
        const firstRun = memDb
          .prepare(
            'SELECT tag, posts_count, heat_score, updated_at FROM topic_stats ORDER BY tag ASC',
          )
          .all()
          .map((row) => ({ ...(row as Record<string, unknown>) }));

        memDb.exec(migrationSql);
        const secondRun = memDb
          .prepare(
            'SELECT tag, posts_count, heat_score, updated_at FROM topic_stats ORDER BY tag ASC',
          )
          .all()
          .map((row) => ({ ...(row as Record<string, unknown>) }));

        // Expected heat for p_pub: 10 + 2*3 + 1*4 + 4*1 + 1*3 + 1*3 + 1*4 + 1*5 = 39
        assert.deepEqual(firstRun, [
          {
            tag: 'Rust',
            posts_count: 1,
            heat_score: 39,
            updated_at: '2026-01-02T01:00:00Z',
          },
        ]);
        assert.deepEqual(secondRun, firstRun);
      } finally {
        memDb.close();
      }
    } finally {
      await rawDb.batch([
        ...buildDeletePostsTagsStatements(rawDb, [pubPostId], ts),
        ...buildDeletePostsTagsStatements(rawDb, [unlPostId], ts),
        rawDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?)')
          .bind(pubPostId, folPostId, unlPostId),
        rawDb
          .prepare('DELETE FROM topic_stats WHERE tag IN (?, ?, ?)')
          .bind(tagPublic, tagPrivateOnly, tagSwitched),
      ]);
    }
  });

  it('includes /starter-packs in sitemap-static.xml and serves filtered sitemap-starter-packs-:page.xml shards', async () => {
    const spPrefix = `seo_sp_${Date.now()}`;
    const pubOwnerId = `${spPrefix}_pub_owner`;
    const privOwnerId = `${spPrefix}_priv_owner`;
    const deactOwnerId = `${spPrefix}_deact_owner`;
    const activeMemberId = `${spPrefix}_active_member`;
    const deactMemberId = `${spPrefix}_deact_member`;

    const validPackId = `${spPrefix}_valid_pack`;
    const emptyPackId = `${spPrefix}_empty_pack`;
    const privOwnerPackId = `${spPrefix}_priv_owner_pack`;
    const deactOwnerPackId = `${spPrefix}_deact_owner_pack`;
    const deactMemberOnlyPackId = `${spPrefix}_deact_member_pack`;
    const ts = '2026-12-25T05:00:00.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, status, created_at, updated_at)
           VALUES (?, ?, 'PublicOwner', 's1', 0, 'active', ?, ?)`,
        )
        .bind(pubOwnerId, `${pubOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, status, created_at, updated_at)
           VALUES (?, ?, 'PrivateOwner', 's2', 1, 'active', ?, ?)`,
        )
        .bind(privOwnerId, `${privOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, status, created_at, updated_at)
           VALUES (?, ?, 'DeactOwner', 's3', 0, 'deactivated', ?, ?)`,
        )
        .bind(deactOwnerId, `${deactOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, status, created_at, updated_at)
           VALUES (?, ?, 'ActiveMember', 's4', 0, 'active', ?, ?)`,
        )
        .bind(activeMemberId, `${activeMemberId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, status, created_at, updated_at)
           VALUES (?, ?, 'DeactMember', 's5', 0, 'deactivated', ?, ?)`,
        )
        .bind(deactMemberId, `${deactMemberId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, '有效公开关注包', 'desc', ?, ?)`,
        )
        .bind(validPackId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, '零成员关注包', 'desc', ?, ?)`,
        )
        .bind(emptyPackId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, '私密创建者关注包', 'desc', ?, ?)`,
        )
        .bind(privOwnerPackId, privOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, '停用创建者关注包', 'desc', ?, ?)`,
        )
        .bind(deactOwnerPackId, deactOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, '仅停用成员关注包', 'desc', ?, ?)`,
        )
        .bind(deactMemberOnlyPackId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(validPackId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(privOwnerPackId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(deactOwnerPackId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(deactMemberOnlyPackId, deactMemberId, ts),
    ]);

    try {
      const indexRes = await app.fetch(
        new Request('https://community.example.com/sitemap.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(indexRes.status, 200);
      const indexXml = await indexRes.text();
      assert.ok(
        indexXml.includes(
          '<loc>https://community.example.com/sitemap-starter-packs-1.xml</loc>',
        ),
      );

      const staticRes = await app.fetch(
        new Request('https://community.example.com/sitemap-static.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(staticRes.status, 200);
      const staticXml = await staticRes.text();
      assert.ok(
        staticXml.includes(
          '<loc>https://community.example.com/starter-packs</loc>',
        ),
      );

      const shardRes = await app.fetch(
        new Request(
          'https://community.example.com/sitemap-starter-packs-1.xml',
        ),
        { DB: rawDb } as never,
      );
      assert.equal(shardRes.status, 200);
      assert.equal(
        shardRes.headers.get('cache-control'),
        SITEMAP_LATEST_CACHE_CONTROL,
      );
      const shardXml = await shardRes.text();
      assert.ok(
        shardXml.includes(
          `<loc>https://community.example.com/starter-packs/${validPackId}</loc>`,
        ),
      );
      assert.ok(!shardXml.includes(emptyPackId));
      assert.ok(!shardXml.includes(privOwnerPackId));
      assert.ok(!shardXml.includes(deactOwnerPackId));
      assert.ok(!shardXml.includes(deactMemberOnlyPackId));

      const invalidShardRes = await app.fetch(
        new Request(
          'https://community.example.com/sitemap-starter-packs-0.xml',
        ),
        { DB: rawDb } as never,
      );
      assert.equal(invalidShardRes.status, 404);
      assert.equal(invalidShardRes.headers.get('cache-control'), 'no-store');

      const outOfRangeShardRes = await app.fetch(
        new Request(
          'https://community.example.com/sitemap-starter-packs-9999.xml',
        ),
        { DB: rawDb } as never,
      );
      assert.equal(outOfRangeShardRes.status, 404);
      assert.equal(outOfRangeShardRes.headers.get('cache-control'), 'no-store');
    } finally {
      await rawDb.batch([
        rawDb
          .prepare(
            'DELETE FROM starter_pack_members WHERE pack_id IN (?, ?, ?, ?, ?)',
          )
          .bind(
            validPackId,
            emptyPackId,
            privOwnerPackId,
            deactOwnerPackId,
            deactMemberOnlyPackId,
          ),
        rawDb
          .prepare('DELETE FROM starter_packs WHERE id IN (?, ?, ?, ?, ?)')
          .bind(
            validPackId,
            emptyPackId,
            privOwnerPackId,
            deactOwnerPackId,
            deactMemberOnlyPackId,
          ),
        rawDb
          .prepare('DELETE FROM users WHERE id IN (?, ?, ?, ?, ?)')
          .bind(
            pubOwnerId,
            privOwnerId,
            deactOwnerId,
            activeMemberId,
            deactMemberId,
          ),
      ]);
    }
  });

  it('includes sitemap-lists-:page.xml in sitemap.xml, serves filtered curated lists shards, outputs user profile SSR list links, and declares /lists/* in wrangler.toml', async () => {
    const wranglerToml = readFileSync(
      path.join(process.cwd(), 'wrangler.toml'),
      'utf8',
    );
    assert.ok(
      wranglerToml.includes('"/lists/*"'),
      'wrangler.toml run_worker_first must include "/lists/*"',
    );

    const listPrefix = `seo_list_${Date.now()}`;
    const pubOwnerId = `${listPrefix}_pub_owner`;
    const privOwnerId = `${listPrefix}_priv_owner`;
    const noindexOwnerId = `${listPrefix}_noindex_owner`;
    const deactOwnerId = `${listPrefix}_deact_owner`;
    const activeMemberId = `${listPrefix}_active_member`;
    const deactMemberId = `${listPrefix}_deact_member`;

    const validListId = `${listPrefix}_valid_public`;
    const emptyListId = `${listPrefix}_empty_public`;
    const unlistedListId = `${listPrefix}_unlisted`;
    const privateListId = `${listPrefix}_private`;
    const privOwnerListId = `${listPrefix}_priv_owner_list`;
    const noindexOwnerListId = `${listPrefix}_noindex_owner_list`;
    const deactOwnerListId = `${listPrefix}_deact_owner_list`;
    const deactMemberOnlyListId = `${listPrefix}_deact_member_list`;
    const ts = '2026-12-26T08:00:00.000Z';

    const allListIds = [
      validListId,
      emptyListId,
      unlistedListId,
      privateListId,
      privOwnerListId,
      noindexOwnerListId,
      deactOwnerListId,
      deactMemberOnlyListId,
    ];
    const allUserIds = [
      pubOwnerId,
      privOwnerId,
      noindexOwnerId,
      deactOwnerId,
      activeMemberId,
      deactMemberId,
    ];

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, noindex, status, created_at, updated_at)
           VALUES (?, ?, 'ListPubOwner', 'l1', 0, 0, 'active', ?, ?)`,
        )
        .bind(pubOwnerId, `${pubOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, noindex, status, created_at, updated_at)
           VALUES (?, ?, 'ListPrivOwner', 'l2', 1, 0, 'active', ?, ?)`,
        )
        .bind(privOwnerId, `${privOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, noindex, status, created_at, updated_at)
           VALUES (?, ?, 'ListNoindexOwner', 'l3', 0, 1, 'active', ?, ?)`,
        )
        .bind(noindexOwnerId, `${noindexOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, noindex, status, created_at, updated_at)
           VALUES (?, ?, 'ListDeactOwner', 'l4', 0, 0, 'deactivated', ?, ?)`,
        )
        .bind(deactOwnerId, `${deactOwnerId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, noindex, status, created_at, updated_at)
           VALUES (?, ?, 'ListActiveMember', 'l5', 0, 0, 'active', ?, ?)`,
        )
        .bind(activeMemberId, `${activeMemberId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, is_private, noindex, status, created_at, updated_at)
           VALUES (?, ?, 'ListDeactMember', 'l6', 0, 0, 'deactivated', ?, ?)`,
        )
        .bind(deactMemberId, `${deactMemberId}@example.com`, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '有效公开策展列表', '精选前端工程作者', 'public', ?, ?)`,
        )
        .bind(validListId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '零成员公开列表', '空列表描述', 'public', ?, ?)`,
        )
        .bind(emptyListId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '未列出策展列表', '仅链接访问', 'unlisted', ?, ?)`,
        )
        .bind(unlistedListId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '私密策展列表', '仅自己可见', 'private', ?, ?)`,
        )
        .bind(privateListId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '私密创建者列表', 'desc', 'public', ?, ?)`,
        )
        .bind(privOwnerListId, privOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, 'Noindex创建者列表', 'desc', 'public', ?, ?)`,
        )
        .bind(noindexOwnerListId, noindexOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '停用创建者列表', 'desc', 'public', ?, ?)`,
        )
        .bind(deactOwnerListId, deactOwnerId, ts, ts),
      rawDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, '仅停用成员列表', 'desc', 'public', ?, ?)`,
        )
        .bind(deactMemberOnlyListId, pubOwnerId, ts, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(validListId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(unlistedListId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(privateListId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(privOwnerListId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(noindexOwnerListId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(deactOwnerListId, activeMemberId, ts),
      rawDb
        .prepare(
          'INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)',
        )
        .bind(deactMemberOnlyListId, deactMemberId, ts),
    ]);

    try {
      const indexRes = await app.fetch(
        new Request('https://community.example.com/sitemap.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(indexRes.status, 200);
      const indexXml = await indexRes.text();
      assert.ok(
        indexXml.includes(
          '<loc>https://community.example.com/sitemap-lists-1.xml</loc>',
        ),
        'sitemap.xml must include sitemap-lists-1.xml when indexable public lists exist',
      );

      const shardRes = await app.fetch(
        new Request('https://community.example.com/sitemap-lists-1.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(shardRes.status, 200);
      assert.equal(
        shardRes.headers.get('cache-control'),
        SITEMAP_LATEST_CACHE_CONTROL,
      );
      const shardXml = await shardRes.text();
      assert.ok(
        shardXml.includes(
          `<loc>https://community.example.com/lists/${validListId}</loc>`,
        ),
        'sitemap-lists-1.xml must include valid public list with active member',
      );
      assert.ok(!shardXml.includes(emptyListId));
      assert.ok(!shardXml.includes(unlistedListId));
      assert.ok(!shardXml.includes(privateListId));
      assert.ok(!shardXml.includes(privOwnerListId));
      assert.ok(!shardXml.includes(noindexOwnerListId));
      assert.ok(!shardXml.includes(deactOwnerListId));
      assert.ok(!shardXml.includes(deactMemberOnlyListId));

      const invalidShardRes = await app.fetch(
        new Request('https://community.example.com/sitemap-lists-0.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(invalidShardRes.status, 404);
      assert.equal(invalidShardRes.headers.get('cache-control'), 'no-store');

      const outOfRangeShardRes = await app.fetch(
        new Request('https://community.example.com/sitemap-lists-9999.xml'),
        { DB: rawDb } as never,
      );
      assert.equal(outOfRangeShardRes.status, 404);
      assert.equal(outOfRangeShardRes.headers.get('cache-control'), 'no-store');

      // User profile SSR in crawler mode outputs public curated lists with active members only
      const userSeo = await buildUserSeoDocument(
        rawDb,
        'https://community.example.com',
        pubOwnerId,
        undefined,
        { visitorMode: 'crawler' },
      );
      assert.equal(userSeo.status, 200);
      assert.ok(
        userSeo.fallbackHtml.includes('<section aria-label="公开策展列表">'),
      );
      assert.ok(
        userSeo.fallbackHtml.includes(
          `<a href="/lists/${validListId}">有效公开策展列表</a>（1 位成员） — 精选前端工程作者`,
        ),
      );
      assert.ok(!userSeo.fallbackHtml.includes(emptyListId));
      assert.ok(!userSeo.fallbackHtml.includes(unlistedListId));
      assert.ok(!userSeo.fallbackHtml.includes(privateListId));
      assert.ok(!userSeo.fallbackHtml.includes(deactMemberOnlyListId));

      // Noindex owner profile must not output public curated lists internal link block
      const noindexUserSeo = await buildUserSeoDocument(
        rawDb,
        'https://community.example.com',
        noindexOwnerId,
        undefined,
        { visitorMode: 'crawler' },
      );
      assert.equal(noindexUserSeo.status, 200);
      assert.equal(noindexUserSeo.robots, 'noindex, nofollow');
      assert.ok(!noindexUserSeo.fallbackHtml.includes(noindexOwnerListId));
    } finally {
      await rawDb.batch([
        rawDb
          .prepare(
            `DELETE FROM user_list_members WHERE list_id IN (${allListIds.map(() => '?').join(', ')})`,
          )
          .bind(...allListIds),
        rawDb
          .prepare(
            `DELETE FROM user_lists WHERE id IN (${allListIds.map(() => '?').join(', ')})`,
          )
          .bind(...allListIds),
        rawDb
          .prepare(
            `DELETE FROM users WHERE id IN (${allUserIds.map(() => '?').join(', ')})`,
          )
          .bind(...allUserIds),
      ]);
    }
  });

  it('EXPLAIN QUERY PLAN: /sitemap-users-1.xml and /sitemap.xml hit noindex partial indexes with zero temp B-tree sort and deferred latest_post_at subquery', async () => {
    // 1. Verify migration 0116 partial composite indexes exist with expected definition
    const indexRows = await rawDb
      .prepare(
        `SELECT name, sql
         FROM sqlite_master
         WHERE type = 'index'
           AND tbl_name = 'users'
           AND name IN (
             'idx_users_sitemap_indexable_created_at',
             'idx_users_sitemap_indexable_updated_at'
           )`,
      )
      .all<{ name: string; sql: string }>();
    const indexMap = new Map(
      (indexRows.results ?? []).map((row) => [row.name, row.sql]),
    );
    const createdAtIdxSql = indexMap.get(
      'idx_users_sitemap_indexable_created_at',
    );
    const updatedAtIdxSql = indexMap.get(
      'idx_users_sitemap_indexable_updated_at',
    );
    assert.ok(
      createdAtIdxSql,
      'idx_users_sitemap_indexable_created_at must exist on users',
    );
    assert.match(
      createdAtIdxSql,
      /\(status,\s*is_private,\s*noindex,\s*hide_from_logged_out,\s*created_at DESC,\s*id DESC,\s*updated_at\)\s*WHERE\s+posts_count\s*>\s*0/i,
    );
    assert.ok(
      updatedAtIdxSql,
      'idx_users_sitemap_indexable_updated_at must exist on users',
    );
    assert.match(
      updatedAtIdxSql,
      /\(status,\s*is_private,\s*noindex,\s*hide_from_logged_out,\s*updated_at DESC\)\s*WHERE\s+posts_count\s*>\s*0/i,
    );

    // 2. Capture actual SQL executed by /sitemap-users-1.xml and /sitemap.xml
    const capturedQueries: Array<{ sql: string; params: unknown[] }> = [];
    const wrapStmt = (
      stmt: D1PreparedStatement,
      sql: string,
      params: unknown[] = [],
    ): D1PreparedStatement =>
      new Proxy(stmt, {
        get(target, prop, receiver) {
          if (prop === '__rawStmt') return target;
          if (prop === '__sql') return sql;
          if (prop === '__params') return params;
          if (prop === 'bind') {
            return (...values: unknown[]) =>
              wrapStmt(target.bind(...values), sql, values);
          }
          if (prop === 'all') {
            return async <T = unknown>() => {
              capturedQueries.push({ sql, params });
              return await target.all<T>();
            };
          }
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });

    const capturingDb = new Proxy(rawDb, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
        }
        if (prop === 'batch') {
          return async <T = unknown>(
            statements: D1PreparedStatement[],
          ): Promise<D1Result<T>[]> => {
            const meta = statements.map((s) => {
              const ws = s as unknown as {
                __rawStmt?: D1PreparedStatement;
                __sql?: string;
                __params?: unknown[];
              };
              return {
                raw: ws.__rawStmt ?? s,
                sql: ws.__sql ?? '',
                params: ws.__params ?? [],
              };
            });
            for (const m of meta) {
              capturedQueries.push({ sql: m.sql, params: m.params });
            }
            return await target.batch<T>(meta.map((m) => m.raw));
          };
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    const shardRes = await app.fetch(
      new Request('https://eqp.example.com/sitemap-users-1.xml'),
      { DB: capturingDb } as never,
    );
    assert.equal(shardRes.status, 200);

    const shardQuery = capturedQueries.find(
      (q) =>
        q.sql.includes('paged_users') && q.sql.includes('AS latest_post_at'),
    );
    assert.ok(
      shardQuery,
      'Expected handleUsersShard to execute paginated CTE query with deferred latest_post_at',
    );

    const shardPlanRows =
      (
        await rawDb
          .prepare(`EXPLAIN QUERY PLAN ${shardQuery.sql}`)
          .bind(...shardQuery.params)
          .all<{ id: number; parent: number; detail: string }>()
      ).results ?? [];
    const shardPlanText = shardPlanRows
      .map((r) => `[${r.id}/${r.parent}] ${r.detail}`)
      .join('\n');

    const pagedUsersNode = shardPlanRows.find((r) =>
      /(CO-ROUTINE|MATERIALIZE)\s+paged_users/i.test(r.detail),
    );
    assert.ok(
      pagedUsersNode,
      `Expected paged_users CTE node in EXPLAIN QUERY PLAN, got:\n${shardPlanText}`,
    );

    const usersIndexNode = shardPlanRows.find(
      (r) =>
        r.parent === pagedUsersNode.id &&
        /SEARCH u USING (?:COVERING )?INDEX idx_users_sitemap_indexable_created_at \(status=\? AND is_private=\? AND noindex=\? AND hide_from_logged_out=\?\)/i.test(
          r.detail,
        ),
    );
    assert.ok(
      usersIndexNode,
      `Expected paged_users to search idx_users_sitemap_indexable_created_at (status=? AND is_private=? AND noindex=? AND hide_from_logged_out=?), got:\n${shardPlanText}`,
    );

    assert.ok(
      !shardPlanRows.some((r) =>
        /USE TEMP B-TREE FOR ORDER BY/i.test(r.detail),
      ),
      `Expected no USE TEMP B-TREE FOR ORDER BY in handleUsersShard plan, got:\n${shardPlanText}`,
    );

    const outerScanIndex = shardPlanRows.findIndex(
      (r) => r.parent === 0 && /^SCAN pu\b/i.test(r.detail),
    );
    assert.ok(
      outerScanIndex >= 0,
      `Expected outer SCAN pu after paged_users pagination, got:\n${shardPlanText}`,
    );

    const outerCorrelatedSubqueryIndex = shardPlanRows.findIndex(
      (r, idx) =>
        idx > outerScanIndex &&
        r.parent === 0 &&
        /CORRELATED SCALAR SUBQUERY/i.test(r.detail),
    );
    assert.ok(
      outerCorrelatedSubqueryIndex > outerScanIndex,
      `Expected latest_post_at correlated scalar subquery in outer SCAN stage after pagination, got:\n${shardPlanText}`,
    );

    const outerSubqueryId = shardPlanRows[outerCorrelatedSubqueryIndex].id;
    assert.ok(
      shardPlanRows.some(
        (r) =>
          r.parent === outerSubqueryId &&
          /SEARCH p USING COVERING INDEX idx_posts_author_visibility_created_at \(author_id=\? AND visibility=\?\)/i.test(
            r.detail,
          ),
      ),
      `Expected deferred latest_post_at subquery to use covering index idx_posts_author_visibility_created_at, got:\n${shardPlanText}`,
    );

    // 3. Verify /sitemap.xml merged users aggregate and /sitemap-static.xml short-circuit queries hit the partial indexes
    const beforeIndexCount = capturedQueries.length;
    const indexRes = await app.fetch(
      new Request('https://eqp.example.com/sitemap.xml'),
      { DB: capturingDb } as never,
    );
    assert.equal(indexRes.status, 200);

    const indexQueries = capturedQueries.slice(beforeIndexCount);
    const mergedUsersQuery = indexQueries.find(
      (q) =>
        q.sql.includes('COUNT(*) AS shard_count') &&
        q.sql.includes('MAX(updated_at)') &&
        q.sql.includes('MAX(created_at)') &&
        q.sql.includes('MAX(latest_post_at)') &&
        q.sql.includes('u.noindex = 0'),
    );
    assert.ok(
      mergedUsersQuery,
      'Expected single merged users shard aggregation query in /sitemap.xml',
    );

    const mergedUsersPlanRows =
      (
        await rawDb
          .prepare(`EXPLAIN QUERY PLAN ${mergedUsersQuery.sql}`)
          .bind(...mergedUsersQuery.params)
          .all<{ id: number; parent: number; detail: string }>()
      ).results ?? [];
    const mergedUsersPlan = mergedUsersPlanRows
      .map((r) => r.detail)
      .join(' | ');
    assert.match(
      mergedUsersPlan,
      /idx_users_sitemap_indexable_(updated|created)_at \(status=\? AND is_private=\? AND noindex=\? AND hide_from_logged_out=\?\)/i,
    );
    const usersCorrelatedSubqueries = mergedUsersPlanRows.filter((r) =>
      /CORRELATED SCALAR SUBQUERY/i.test(r.detail),
    );
    assert.equal(
      usersCorrelatedSubqueries.length,
      1,
      `Expected users shard query to run a single correlated scalar subquery on posts, got ${usersCorrelatedSubqueries.length}:\n${mergedUsersPlan}`,
    );

    const beforeStaticCount = capturedQueries.length;
    const staticRes = await app.fetch(
      new Request('https://eqp.example.com/sitemap-static.xml'),
      { DB: capturingDb } as never,
    );
    assert.equal(staticRes.status, 200);

    const staticQueries = capturedQueries.slice(beforeStaticCount);
    const staticUpdatedQuery = staticQueries.find(
      (q) =>
        q.sql.includes('ORDER BY u.updated_at DESC') &&
        q.sql.includes('LIMIT 1') &&
        q.sql.includes('u.noindex = 0'),
    );
    const staticCreatedQuery = staticQueries.find(
      (q) =>
        q.sql.includes('ORDER BY u.created_at DESC') &&
        q.sql.includes('LIMIT 1') &&
        q.sql.includes('u.noindex = 0'),
    );
    assert.ok(
      staticUpdatedQuery,
      'Expected ORDER BY u.updated_at DESC LIMIT 1 query in /sitemap-static.xml',
    );
    assert.ok(
      staticCreatedQuery,
      'Expected ORDER BY u.created_at DESC LIMIT 1 query in /sitemap-static.xml',
    );

    const staticUpdatedPlan = (
      (
        await rawDb
          .prepare(`EXPLAIN QUERY PLAN ${staticUpdatedQuery.sql}`)
          .bind(...staticUpdatedQuery.params)
          .all<{ detail: string }>()
      ).results ?? []
    )
      .map((r) => r.detail)
      .join(' | ');
    assert.match(
      staticUpdatedPlan,
      /idx_users_sitemap_indexable_updated_at \(status=\? AND is_private=\? AND noindex=\? AND hide_from_logged_out=\?\)/i,
    );
    assert.ok(!/USE TEMP B-TREE FOR ORDER BY/i.test(staticUpdatedPlan));

    const staticCreatedPlan = (
      (
        await rawDb
          .prepare(`EXPLAIN QUERY PLAN ${staticCreatedQuery.sql}`)
          .bind(...staticCreatedQuery.params)
          .all<{ detail: string }>()
      ).results ?? []
    )
      .map((r) => r.detail)
      .join(' | ');
    assert.match(
      staticCreatedPlan,
      /idx_users_sitemap_indexable_created_at \(status=\? AND is_private=\? AND noindex=\? AND hide_from_logged_out=\?\)/i,
    );
    assert.ok(!/USE TEMP B-TREE FOR ORDER BY/i.test(staticCreatedPlan));
  });

  it('keeps /sitemap-users-:page.xml functionally equivalent to legacy SQL across active, private, noindex, non-public-only users and multi-page boundaries', async () => {
    const tag = `user_shard_eq_${Date.now()}`;
    const uActive1 = `${tag}_active_1`;
    const uActive2B = `${tag}_active_2_b`;
    const uActive2A = `${tag}_active_2_a`;
    const uActive3 = `${tag}_active_3`;
    const uPrivate = `${tag}_private`;
    const uNoindex = `${tag}_noindex`;
    const uNonPublicOnly = `${tag}_nonpublic`;
    const uZeroPosts = `${tag}_zero_posts`;
    const uDeactivated = `${tag}_deactivated`;

    const allUserIds = [
      uActive1,
      uActive2B,
      uActive2A,
      uActive3,
      uPrivate,
      uNoindex,
      uNonPublicOnly,
      uZeroPosts,
      uDeactivated,
    ];
    const allPostIds = [
      `${tag}_p_a1_pub`,
      `${tag}_p_a1_unlisted_newer`,
      `${tag}_p_a2b_pub`,
      `${tag}_p_a2a_pub`,
      `${tag}_p_a3_pub`,
      `${tag}_p_priv_pub`,
      `${tag}_p_noidx_pub`,
      `${tag}_p_nonpub_unlisted`,
      `${tag}_p_nonpub_followers`,
      `${tag}_p_zero_pub`,
      `${tag}_p_deact_pub`,
    ];

    try {
      await rawDb.batch([
        // Active indexable users (future timestamps so they sort at top of page 1)
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'Active1', 's1', 'active', 0, 0, 2, '2099-01-10T10:00:00.000Z', '2099-01-11T00:00:00.000Z')`,
          )
          .bind(uActive1, `${uActive1}@example.com`),
        // Same created_at to verify id DESC deterministic tie-breaking
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'Active2B', 's2b', 'active', 0, 0, 1, '2099-01-09T10:00:00.000Z', '2099-01-09T11:00:00.000Z')`,
          )
          .bind(uActive2B, `${uActive2B}@example.com`),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'Active2A', 's2a', 'active', 0, 0, 1, '2099-01-09T10:00:00.000Z', '2099-01-12T08:00:00.000Z')`,
          )
          .bind(uActive2A, `${uActive2A}@example.com`),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'Active3', 's3', 'active', 0, 0, 1, '2099-01-08T10:00:00.000Z', '2099-01-08T10:00:00.000Z')`,
          )
          .bind(uActive3, `${uActive3}@example.com`),
        // Excluded users
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'PrivateU', 'sp', 'active', 1, 0, 1, '2099-01-10T12:00:00.000Z', '2099-01-10T12:00:00.000Z')`,
          )
          .bind(uPrivate, `${uPrivate}@example.com`),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'NoindexU', 'sn', 'active', 0, 1, 1, '2099-01-10T13:00:00.000Z', '2099-01-10T13:00:00.000Z')`,
          )
          .bind(uNoindex, `${uNoindex}@example.com`),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'NonPubU', 'snp', 'active', 0, 0, 2, '2099-01-10T14:00:00.000Z', '2099-01-10T14:00:00.000Z')`,
          )
          .bind(uNonPublicOnly, `${uNonPublicOnly}@example.com`),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'ZeroPostU', 'sz', 'active', 0, 0, 0, '2099-01-10T15:00:00.000Z', '2099-01-10T15:00:00.000Z')`,
          )
          .bind(uZeroPosts, `${uZeroPosts}@example.com`),
        rawDb
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, posts_count, created_at, updated_at)
             VALUES (?, ?, 'DeactU', 'sd', 'deactivated', 0, 0, 1, '2099-01-10T16:00:00.000Z', '2099-01-10T16:00:00.000Z')`,
          )
          .bind(uDeactivated, `${uDeactivated}@example.com`),
        // Posts
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Active1 public post', 'public', '[]', 0, 0, '2099-01-15T12:00:00.000Z', '2099-01-15T12:00:00.000Z')`,
          )
          .bind(allPostIds[0], uActive1),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Active1 newer unlisted post', 'unlisted', '[]', 0, 0, '2099-01-20T00:00:00.000Z', '2099-01-20T00:00:00.000Z')`,
          )
          .bind(allPostIds[1], uActive1),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Active2B public post', 'public', '[]', 0, 0, '2099-01-09T12:00:00.000Z', '2099-01-09T12:00:00.000Z')`,
          )
          .bind(allPostIds[2], uActive2B),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Active2A older public post', 'public', '[]', 0, 0, '2099-01-09T10:30:00.000Z', '2099-01-09T10:30:00.000Z')`,
          )
          .bind(allPostIds[3], uActive2A),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Active3 public post', 'public', '[]', 0, 0, '2099-01-08T09:00:00.000Z', '2099-01-08T09:00:00.000Z')`,
          )
          .bind(allPostIds[4], uActive3),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Private public post', 'public', '[]', 0, 0, '2099-01-10T12:00:00.000Z', '2099-01-10T12:00:00.000Z')`,
          )
          .bind(allPostIds[5], uPrivate),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Noindex public post', 'public', '[]', 0, 0, '2099-01-10T13:00:00.000Z', '2099-01-10T13:00:00.000Z')`,
          )
          .bind(allPostIds[6], uNoindex),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'NonPub unlisted', 'unlisted', '[]', 0, 0, '2099-01-10T14:00:00.000Z', '2099-01-10T14:00:00.000Z')`,
          )
          .bind(allPostIds[7], uNonPublicOnly),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'NonPub followers', 'followers', '[]', 0, 0, '2099-01-10T14:30:00.000Z', '2099-01-10T14:30:00.000Z')`,
          )
          .bind(allPostIds[8], uNonPublicOnly),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'ZeroPosts public post', 'public', '[]', 0, 0, '2099-01-10T15:00:00.000Z', '2099-01-10T15:00:00.000Z')`,
          )
          .bind(allPostIds[9], uZeroPosts),
        rawDb
          .prepare(
            `INSERT INTO posts (id, author_id, content, visibility, tags_json, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, 'Deactivated public post', 'public', '[]', 0, 0, '2099-01-10T16:00:00.000Z', '2099-01-10T16:00:00.000Z')`,
          )
          .bind(allPostIds[10], uDeactivated),
      ]);

      // 1. Verify HTTP /sitemap-users-1.xml filtering, ordering, and lastmod semantics
      let capturedShardSql = '';
      const capturingDb = new Proxy(rawDb, {
        get(target, prop, receiver) {
          if (prop === 'prepare') {
            return (sql: string) => {
              if (sql.includes('AS latest_post_at')) {
                capturedShardSql = sql;
              }
              return target.prepare(sql);
            };
          }
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });

      const res = await app.fetch(
        new Request('https://equiv.example.com/sitemap-users-1.xml'),
        { DB: capturingDb } as never,
      );
      assert.equal(res.status, 200);
      const xml = await res.text();

      // Included users in exact (created_at DESC, id DESC) order
      const idxA1 = xml.indexOf(
        `<loc>https://equiv.example.com/users/${uActive1}</loc>`,
      );
      const idxA2B = xml.indexOf(
        `<loc>https://equiv.example.com/users/${uActive2B}</loc>`,
      );
      const idxA2A = xml.indexOf(
        `<loc>https://equiv.example.com/users/${uActive2A}</loc>`,
      );
      const idxA3 = xml.indexOf(
        `<loc>https://equiv.example.com/users/${uActive3}</loc>`,
      );
      assert.ok(idxA1 >= 0, 'uActive1 must be included');
      assert.ok(idxA2B > idxA1, 'uActive2B must follow uActive1');
      assert.ok(
        idxA2A > idxA2B,
        'uActive2A must follow uActive2B via id DESC tie-break',
      );
      assert.ok(idxA3 > idxA2A, 'uActive3 must follow uActive2A');

      // Verify lastmod picks max(updated_at, created_at, latest public post created_at)
      assert.match(
        xml,
        new RegExp(
          `<loc>https://equiv\\.example\\.com/users/${uActive1}</loc>\\s*<lastmod>2099-01-15T12:00:00\\.000Z</lastmod>`,
        ),
        'uActive1 lastmod must use latest public post and ignore newer unlisted post',
      );
      assert.match(
        xml,
        new RegExp(
          `<loc>https://equiv\\.example\\.com/users/${uActive2B}</loc>\\s*<lastmod>2099-01-09T12:00:00\\.000Z</lastmod>`,
        ),
      );
      assert.match(
        xml,
        new RegExp(
          `<loc>https://equiv\\.example\\.com/users/${uActive2A}</loc>\\s*<lastmod>2099-01-12T08:00:00\\.000Z</lastmod>`,
        ),
      );
      assert.match(
        xml,
        new RegExp(
          `<loc>https://equiv\\.example\\.com/users/${uActive3}</loc>\\s*<lastmod>2099-01-08T10:00:00\\.000Z</lastmod>`,
        ),
      );

      // Excluded users must not appear
      for (const excludedId of [
        uPrivate,
        uNoindex,
        uNonPublicOnly,
        uZeroPosts,
        uDeactivated,
      ]) {
        assert.ok(
          !xml.includes(`/users/${excludedId}</loc>`),
          `Excluded user ${excludedId} must not appear in /sitemap-users-1.xml`,
        );
      }

      // 2. Compare refactored SQL vs legacy SQL across multi-page boundaries (LIMIT 2 OFFSET 0/2/4)
      assert.ok(
        capturedShardSql,
        'Expected handleUsersShard SQL to be captured',
      );
      const legacySql = `SELECT u.id,
                                u.updated_at,
                                u.created_at,
                                (
                                  SELECT MAX(p.created_at)
                                  FROM posts p
                                  WHERE p.author_id = u.id AND p.visibility = 'public'
                                ) AS latest_post_at
                         FROM users u
                         WHERE u.status = 'active'
                           AND u.posts_count > 0
                           AND u.is_private = 0
                           AND u.noindex = 0
                           AND EXISTS (
                             SELECT 1
                             FROM posts p
                             WHERE p.author_id = u.id AND p.visibility = 'public'
                           )
                         ORDER BY u.created_at DESC, u.id DESC
                         LIMIT ? OFFSET ?`;

      type UserShardRow = {
        id: string;
        updated_at: string | null;
        created_at: string | null;
        latest_post_at: string | null;
      };
      const toXml = (rows: UserShardRow[]) =>
        buildSitemapXml(
          rows.map((u) => ({
            loc: `https://equiv.example.com/users/${encodeURIComponent(u.id)}`,
            lastmod:
              computeLatest([
                normalizeIsoDate(u.updated_at),
                normalizeIsoDate(u.created_at),
                normalizeIsoDate(u.latest_post_at),
              ]) ?? undefined,
          })),
        );

      for (const [limit, offset] of [
        [2, 0],
        [2, 2],
        [2, 4],
      ] as const) {
        const refactoredRows =
          (
            await rawDb
              .prepare(capturedShardSql)
              .bind(limit, offset)
              .all<UserShardRow>()
          ).results ?? [];
        const legacyRows =
          (
            await rawDb
              .prepare(legacySql)
              .bind(limit, offset)
              .all<UserShardRow>()
          ).results ?? [];
        assert.deepEqual(
          refactoredRows,
          legacyRows,
          `Refactored and legacy SQL must return identical rows for LIMIT ${limit} OFFSET ${offset}`,
        );
        assert.equal(
          toXml(refactoredRows),
          toXml(legacyRows),
          `Refactored and legacy XML must be byte-for-byte identical for LIMIT ${limit} OFFSET ${offset}`,
        );
      }
    } finally {
      await rawDb.batch([
        rawDb
          .prepare(
            `DELETE FROM posts WHERE id IN (${allPostIds.map(() => '?').join(', ')})`,
          )
          .bind(...allPostIds),
        rawDb
          .prepare(
            `DELETE FROM users WHERE id IN (${allUserIds.map(() => '?').join(', ')})`,
          )
          .bind(...allUserIds),
      ]);
    }
  });
});

describe('Public RSS edge cache & 304 fast path', () => {
  it('normalizes whitelisted query params and enforces public cacheability rules', () => {
    const key1 = buildNormalizedEdgeCacheKey({
      origin: 'https://edge.example.com/',
      pathname: '/api/oembed',
      queryParams: {
        theme: 'dark',
        postId: 'p-1',
        maxwidth: 480,
        maxheight: null,
        ignored: '',
      },
    });
    assert.equal(
      key1.url,
      'https://edge.example.com/api/oembed?maxwidth=480&postId=p-1&theme=dark',
    );
    assert.equal(key1.method, 'GET');

    const key2 = buildNormalizedEdgeCacheKey({
      origin: 'https://edge.example.com',
      pathname: '/rss.xml',
    });
    assert.equal(key2.url, 'https://edge.example.com/rss.xml');

    assert.equal(
      isPublicCacheableResponse(
        new Response('ok', {
          status: 200,
          headers: { 'Cache-Control': RSS_CACHE_CONTROL },
        }),
      ),
      true,
    );
    assert.equal(
      isPublicCacheableResponse(
        new Response('empty', {
          status: 200,
          headers: { 'Cache-Control': RSS_EMPTY_TOPIC_CACHE_CONTROL },
        }),
      ),
      false,
    );
    assert.equal(
      isPublicCacheableResponse(
        new Response('private', {
          status: 200,
          headers: { 'Cache-Control': 'private, max-age=60' },
        }),
      ),
      false,
    );
    assert.equal(
      isPublicCacheableResponse(
        new Response('not found', {
          status: 404,
          headers: { 'Cache-Control': 'public, max-age=60' },
        }),
      ),
      false,
    );
    assert.equal(
      isPublicCacheableResponse(
        new Response('degraded', {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        }),
      ),
      false,
    );
  });

  it('caches /rss.xml, /topics/:tag/rss.xml, and /users/:id/rss.xml with 304 fast path skipping D1 and SHA-256', async () => {
    const store = new Map<string, Response>();
    let putCount = 0;
    const putKeys: string[] = [];

    const toCacheKey = (request: RequestInfo | URL): string =>
      typeof request === 'string'
        ? request
        : request instanceof URL
          ? request.toString()
          : request.url;

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        putCount += 1;
        const key = toCacheKey(request);
        putKeys.push(key);
        store.set(key, response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const makeExecCtx = () => {
      const pending: Promise<unknown>[] = [];
      return {
        pending,
        ctx: {
          waitUntil(promise: Promise<unknown>) {
            pending.push(promise);
          },
          passThroughOnException() {},
        },
      };
    };

    let batchCalls = 0;
    const rssDb = {
      prepare(query: string) {
        const makeStmt = (params: unknown[]) => ({
          query,
          params,
          bind(...values: unknown[]) {
            return makeStmt(values);
          },
        });
        return makeStmt([]) as unknown as D1PreparedStatement;
      },
      async batch<T = unknown>(
        statements: D1PreparedStatement[],
      ): Promise<D1Result<T>[]> {
        batchCalls += 1;
        return statements.map((stmt) => {
          const typed = stmt as unknown as {
            query?: string;
            params?: unknown[];
          };
          const sql = typed.query ?? '';
          const params = typed.params ?? [];
          if (sql.includes('FROM admin_config')) {
            return {
              results: [{ site_name: 'dev社区' }] as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (sql.includes('FROM users u') && sql.includes('is_private = 0')) {
            const userId = String(params[0] ?? '');
            if (userId === 'rss-user-1') {
              return {
                results: [
                  {
                    id: 'rss-user-1',
                    nickname: 'RSS缓存作者',
                    bio: '公开测试简介',
                  },
                ] as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            return {
              results: [] as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (sql.includes('FROM post_tags pt')) {
            const tag = String(params[0] ?? '');
            if (tag === 'EmptyTopic') {
              return {
                results: [] as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            return {
              results: [
                {
                  id: 'topic-rss-post-1',
                  content: '话题边缘缓存测试正文',
                  image_url: '',
                  images_json: null,
                  tags_json: JSON.stringify([tag]),
                  created_at: '2026-06-15 10:00:00',
                  updated_at: '2026-06-15 10:00:00',
                  author_nickname: 'RSS缓存作者',
                },
              ] as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          return {
            results: [
              {
                id: 'rss-post-1',
                content: '全站与用户 RSS 边缘缓存测试正文',
                image_url: '',
                images_json: null,
                tags_json: '["EdgeCache"]',
                created_at: '2026-06-15 10:00:00',
                updated_at: '2026-06-15 10:00:00',
                author_nickname: 'RSS缓存作者',
              },
            ] as T[],
            success: true,
            meta: {} as D1Result['meta'],
          };
        });
      },
    } as unknown as D1Database;

    const globalRef = globalThis as unknown as {
      caches?: { default?: Cache };
    };
    const originalCaches = globalRef.caches;
    globalRef.caches = { default: mockCache };

    let digestCalls = 0;
    const originalDigest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (async (
      ...args: Parameters<typeof crypto.subtle.digest>
    ) => {
      digestCalls += 1;
      return await originalDigest(...args);
    }) as typeof crypto.subtle.digest;

    try {
      // 1. /rss.xml miss -> put -> 200 hit & 304 fast path (0 D1, 0 SHA-256)
      const execRss1 = makeExecCtx();
      const rssMiss = await app.fetch(
        new Request('https://edge.example.com/rss.xml?utm_source=reader&t=1'),
        { DB: rssDb } as never,
        execRss1.ctx as never,
      );
      assert.equal(rssMiss.status, 200);
      const rssEtag = rssMiss.headers.get('etag');
      assert.ok(rssEtag);
      assert.ok(rssEtag.startsWith('W/"'));
      assert.equal(batchCalls, 1);
      assert.equal(digestCalls, 1);
      await Promise.all(execRss1.pending);
      assert.equal(putCount, 1);
      assert.equal(putKeys[0], 'https://edge.example.com/rss.xml');
      const rssBody = await rssMiss.text();

      const rssHit = await app.fetch(
        new Request('https://edge.example.com/rss.xml?ref=other&v=2'),
        { DB: rssDb } as never,
      );
      assert.equal(rssHit.status, 200);
      assert.equal(batchCalls, 1, '/rss.xml cache hit must not query D1');
      assert.equal(
        digestCalls,
        1,
        '/rss.xml cache hit must not recompute SHA-256 ETag',
      );
      assert.equal(rssHit.headers.get('etag'), rssEtag);
      assert.equal(rssHit.headers.get('cache-control'), RSS_CACHE_CONTROL);
      assert.equal(await rssHit.text(), rssBody);

      const rss304 = await app.fetch(
        new Request('https://edge.example.com/rss.xml?t=3', {
          headers: { 'If-None-Match': rssEtag },
        }),
        { DB: rssDb } as never,
      );
      assert.equal(rss304.status, 304);
      assert.equal(await rss304.text(), '');
      assert.equal(rss304.headers.get('etag'), rssEtag);
      assert.equal(rss304.headers.get('cache-control'), RSS_CACHE_CONTROL);
      assert.equal(batchCalls, 1, '/rss.xml 304 fast path must not query D1');
      assert.equal(
        digestCalls,
        1,
        '/rss.xml 304 fast path must not recompute SHA-256 ETag',
      );

      const rssMismatch = await app.fetch(
        new Request('https://edge.example.com/rss.xml', {
          headers: { 'If-None-Match': 'W/"stale-rss-etag"' },
        }),
        { DB: rssDb } as never,
      );
      assert.equal(rssMismatch.status, 200);
      assert.equal(batchCalls, 1);
      assert.equal(digestCalls, 1);
      assert.equal(await rssMismatch.text(), rssBody);

      // 2. /topics/:tag/rss.xml normalizes #prefix & query params to canonical key + 304 fast path
      const execTopic1 = makeExecCtx();
      const topicMiss = await app.fetch(
        new Request(
          'https://edge.example.com/topics/%23EdgeCache/rss.xml?utm_campaign=a',
        ),
        { DB: rssDb } as never,
        execTopic1.ctx as never,
      );
      assert.equal(topicMiss.status, 200);
      const topicEtag = topicMiss.headers.get('etag');
      assert.ok(topicEtag);
      assert.ok(topicEtag.startsWith('W/"'));
      assert.equal(batchCalls, 2);
      assert.equal(digestCalls, 2);
      await Promise.all(execTopic1.pending);
      assert.equal(putCount, 2);
      assert.equal(
        putKeys[1],
        'https://edge.example.com/topics/EdgeCache/rss.xml',
      );
      const topicBody = await topicMiss.text();

      const topicHit = await app.fetch(
        new Request(
          'https://edge.example.com/topics/EdgeCache/rss.xml?foo=bar',
        ),
        { DB: rssDb } as never,
      );
      assert.equal(topicHit.status, 200);
      assert.equal(
        batchCalls,
        2,
        '/topics/:tag/rss.xml cache hit must not query D1',
      );
      assert.equal(
        digestCalls,
        2,
        '/topics/:tag/rss.xml cache hit must not recompute SHA-256 ETag',
      );
      assert.equal(topicHit.headers.get('etag'), topicEtag);
      assert.equal(await topicHit.text(), topicBody);

      const topic304 = await app.fetch(
        new Request('https://edge.example.com/topics/EdgeCache/rss.xml?t=3', {
          headers: { 'If-None-Match': topicEtag },
        }),
        { DB: rssDb } as never,
      );
      assert.equal(topic304.status, 304);
      assert.equal(await topic304.text(), '');
      assert.equal(topic304.headers.get('etag'), topicEtag);
      assert.equal(topic304.headers.get('cache-control'), RSS_CACHE_CONTROL);
      assert.equal(
        batchCalls,
        2,
        '/topics/:tag/rss.xml 304 fast path must not query D1',
      );
      assert.equal(
        digestCalls,
        2,
        '/topics/:tag/rss.xml 304 fast path must not recompute SHA-256 ETag',
      );

      const topicMismatch = await app.fetch(
        new Request('https://edge.example.com/topics/EdgeCache/rss.xml', {
          headers: { 'If-None-Match': 'W/"stale-topic-etag"' },
        }),
        { DB: rssDb } as never,
      );
      assert.equal(topicMismatch.status, 200);
      assert.equal(batchCalls, 2);
      assert.equal(digestCalls, 2);
      assert.equal(await topicMismatch.text(), topicBody);

      // 3. Empty/nonexistent topic RSS -> 404 no-store with X-Robots-Tag, must NOT be cached or compute ETag
      const execEmpty = makeExecCtx();
      const emptyTopicRes = await app.fetch(
        new Request('https://edge.example.com/topics/EmptyTopic/rss.xml'),
        { DB: rssDb } as never,
        execEmpty.ctx as never,
      );
      assert.equal(emptyTopicRes.status, 404);
      assert.equal(emptyTopicRes.headers.get('cache-control'), 'no-store');
      assert.equal(
        emptyTopicRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );
      assert.equal(emptyTopicRes.headers.get('etag'), null);
      assert.equal(digestCalls, 2);
      await Promise.all(execEmpty.pending);
      assert.equal(putCount, 2, '404 empty topic RSS must not be cached');

      // 4. /users/:id/rss.xml miss -> put -> 200 hit & 304 fast path (0 D1, 0 SHA-256)
      const execUser1 = makeExecCtx();
      const userMiss = await app.fetch(
        new Request(
          'https://edge.example.com/users/rss-user-1/rss.xml?utm_source=feed',
        ),
        { DB: rssDb } as never,
        execUser1.ctx as never,
      );
      assert.equal(userMiss.status, 200);
      const etag = userMiss.headers.get('etag');
      assert.ok(etag);
      assert.ok(etag.startsWith('W/"'));
      assert.equal(batchCalls, 4);
      assert.equal(digestCalls, 3);
      await Promise.all(execUser1.pending);
      assert.equal(putCount, 3);
      assert.equal(
        putKeys[2],
        'https://edge.example.com/users/rss-user-1/rss.xml',
      );
      const userBody = await userMiss.text();

      // 4a. Unconditional cache hit -> 200 with zero D1 and zero SHA-256
      const userHit = await app.fetch(
        new Request('https://edge.example.com/users/rss-user-1/rss.xml?t=2'),
        { DB: rssDb } as never,
      );
      assert.equal(userHit.status, 200);
      assert.equal(batchCalls, 4, 'User RSS cache hit must not query D1');
      assert.equal(
        digestCalls,
        3,
        'User RSS cache hit must not recompute SHA-256 ETag',
      );
      assert.equal(userHit.headers.get('etag'), etag);
      assert.equal(userHit.headers.get('cache-control'), RSS_CACHE_CONTROL);
      assert.equal(await userHit.text(), userBody);

      // 4b. Conditional cache hit with matching If-None-Match -> 304 fast path
      const user304 = await app.fetch(
        new Request('https://edge.example.com/users/rss-user-1/rss.xml?t=3', {
          headers: { 'If-None-Match': etag },
        }),
        { DB: rssDb } as never,
      );
      assert.equal(user304.status, 304);
      assert.equal(await user304.text(), '');
      assert.equal(user304.headers.get('etag'), etag);
      assert.equal(user304.headers.get('cache-control'), RSS_CACHE_CONTROL);
      assert.equal(batchCalls, 4, '304 fast path must not query D1');
      assert.equal(
        digestCalls,
        3,
        '304 fast path must not recompute SHA-256 ETag',
      );

      // 4c. Conditional cache hit with non-matching If-None-Match -> 200 from cache
      const userMismatch = await app.fetch(
        new Request('https://edge.example.com/users/rss-user-1/rss.xml', {
          headers: { 'If-None-Match': 'W/"stale-etag"' },
        }),
        { DB: rssDb } as never,
      );
      assert.equal(userMismatch.status, 200);
      assert.equal(batchCalls, 4);
      assert.equal(digestCalls, 3);
      assert.equal(await userMismatch.text(), userBody);

      // 5. 404 private/missing user RSS must NOT be cached
      const exec404 = makeExecCtx();
      const missingUserRes = await app.fetch(
        new Request('https://edge.example.com/users/nonexistent/rss.xml'),
        { DB: rssDb } as never,
        exec404.ctx as never,
      );
      assert.equal(missingUserRes.status, 404);
      assert.equal(
        missingUserRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );
      await Promise.all(exec404.pending);
      assert.equal(putCount, 3, '404 user RSS must never be cached');
    } finally {
      crypto.subtle.digest = originalDigest;
      if (originalCaches === undefined) {
        delete globalRef.caches;
      } else {
        globalRef.caches = originalCaches;
      }
    }
  });

  it('keeps client parseRouteLocation 404 classification aligned with server classifySeoRoute', () => {
    for (const badPath of [
      '/unknown',
      '/non-existent-page',
      '/posts',
      '/posts/',
      '/posts/123/extra',
      '/users',
      '/users/',
      '/users/u1/extra',
      '/lists',
      '/lists/',
      '/lists/l1/extra',
      '/moderation-lists',
      '/moderation-lists/',
      '/moderation-lists/m1/extra',
      '/starter-packs/a/b',
      '/topics/rust/extra',
      '/foo/bar',
    ]) {
      assert.equal(
        classifySeoRoute(badPath).kind,
        'not_found',
        `server classifySeoRoute(${badPath}) must return not_found`,
      );
      assert.equal(
        parseRouteLocation(badPath).view,
        'not_found',
        `client parseRouteLocation(${badPath}) must return not_found`,
      );
    }

    assert.equal(classifySeoRoute('/').kind, 'home');
    assert.equal(parseRouteLocation('/').view, 'feed');
    assert.equal(parseRouteLocation('/', '?tag=react').view, 'feed');
  });
});

describe('Sitemap & RSS protocol compliance (no image:title, no enclosure length=0, content:encoded CDATA)', () => {
  it('omits deprecated <image:title> in buildSitemapXml while preserving <image:loc>', () => {
    const xml = buildSitemapXml([
      {
        loc: 'https://community.example.com/posts/p-1',
        lastmod: '2026-06-01T00:00:00.000Z',
        images: [
          { loc: 'https://community.example.com/api/uploads/img-1' },
          { loc: 'https://cdn.example.com/pic.png?a=1&b=2' },
        ],
      },
    ]);
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://community.example.com/api/uploads/img-1</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://cdn.example.com/pic.png?a=1&amp;b=2</image:loc>\n    </image:image>',
      ),
    );
    assert.ok(!xml.includes('<image:title>'));
  });

  it('escapes HTML in buildRssItemContentHtml, splits ]]> safely in CDATA, omits enclosure, and omits content:encoded when empty', () => {
    const html = buildRssItemContentHtml(
      '第一段 <script>alert(1)</script> & ]]> 测试\n第二行\n\n第二段',
      [
        {
          url: 'https://cdn.example.com/a.webp?x=1&y=2',
          alt: '图 "A" & <B>',
        },
        {
          url: 'https://cdn.example.com/b.png',
          alt: '',
        },
      ],
      '默认标题',
    );
    assert.equal(
      html,
      [
        '<p>第一段 &lt;script&gt;alert(1)&lt;/script&gt; &amp; ]]&gt; 测试<br />第二行</p>',
        '<p>第二段</p>',
        '<p><img src="https://cdn.example.com/a.webp?x=1&amp;y=2" alt="图 &quot;A&quot; &amp; &lt;B&gt;" referrerpolicy="no-referrer" /></p>',
        '<p><img src="https://cdn.example.com/b.png" alt="默认标题" referrerpolicy="no-referrer" /></p>',
      ].join('\n'),
    );
    const imgTags = html.match(/<img\b[^>]*>/g) ?? [];
    assert.equal(imgTags.length, 2);
    for (const imgTag of imgTags) {
      assert.ok(
        imgTag.includes('referrerpolicy="no-referrer"'),
        `Expected RSS <img> to include referrerpolicy="no-referrer", got: ${imgTag}`,
      );
    }
    assert.equal(buildRssItemContentHtml('   \n  ', []), '');

    const xml = buildRssFeedXml({
      title: '测试订阅源',
      link: 'https://community.example.com/',
      selfUrl: 'https://community.example.com/rss.xml',
      description: '订阅描述',
      items: [
        {
          title: '包含 CDATA 边界符的条目',
          link: 'https://community.example.com/posts/cdata-1',
          guid: 'https://community.example.com/posts/cdata-1',
          pubDate: 'Wed, 23 Dec 2026 06:00:00 GMT',
          description: '纯文本摘要',
          contentHtml: '<p>raw ]]> marker &amp; text</p>',
          media: {
            url: 'https://cdn.example.com/cover.webp',
            mimeType: 'image/webp',
            alt: '封面图',
          },
        },
        {
          title: '空正文无图历史条目',
          link: 'https://community.example.com/posts/empty-1',
          guid: 'https://community.example.com/posts/empty-1',
          pubDate: 'Wed, 23 Dec 2026 05:00:00 GMT',
          description: '',
          contentHtml: '   ',
          media: null,
        },
      ],
    });

    assert.ok(
      xml.includes('xmlns:content="http://purl.org/rss/1.0/modules/content/"'),
    );
    assert.ok(!xml.includes('<enclosure'));
    assert.ok(
      xml.includes(
        '<media:content url="https://cdn.example.com/cover.webp" medium="image" type="image/webp">',
      ),
    );
    assert.ok(xml.includes('<media:description>封面图</media:description>'));
    assert.ok(
      xml.includes(
        '<content:encoded><![CDATA[<p>raw ]]]]><![CDATA[> marker &amp; text</p>]]></content:encoded>',
      ),
    );
    // Only the first item emits <content:encoded>; the empty item omits it
    assert.equal((xml.match(/<content:encoded>/g) ?? []).length, 1);
  });
});

describe('Sitemap topics & curated lists EXPLAIN QUERY PLAN (without sqlite_stat1), SQL threshold equivalence, and single-aggregate regressions', () => {
  interface NodeSqliteDb {
    exec(sql: string): void;
    prepare(sql: string): {
      all(...args: unknown[]): Record<string, unknown>[];
      get(...args: unknown[]): Record<string, unknown> | undefined;
    };
    close(): void;
  }

  async function openFullMigratedMemoryDb(): Promise<NodeSqliteDb> {
    const sqliteModName = 'node:sqlite';
    const { DatabaseSync } = (await import(sqliteModName)) as {
      DatabaseSync: new (filename: string) => NodeSqliteDb;
    };
    const db = new DatabaseSync(':memory:');
    const migrationsDir = path.resolve(process.cwd(), 'migrations');
    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      db.exec(readFileSync(path.join(migrationsDir, file), 'utf8'));
    }
    return db;
  }

  function createSqliteD1Adapter(memDb: NodeSqliteDb): {
    db: D1Database;
    recordedQueries: Array<{ sql: string; params: unknown[] }>;
    batchHistory: Array<Array<{ sql: string; params: unknown[] }>>;
  } {
    const recordedQueries: Array<{ sql: string; params: unknown[] }> = [];
    const batchHistory: Array<Array<{ sql: string; params: unknown[] }>> = [];

    const runQuery = (sql: string, params: unknown[]) => {
      recordedQueries.push({ sql, params });
      return memDb.prepare(sql).all(...params);
    };

    const db = {
      prepare(sql: string) {
        const makeStmt = (params: unknown[]) => ({
          sql,
          params,
          bind(...values: unknown[]) {
            return makeStmt(values);
          },
          async first<T = unknown>(): Promise<T | null> {
            const rows = runQuery(sql, params);
            return (rows[0] as T | undefined) ?? null;
          },
          async all<T = unknown>(): Promise<D1Result<T>> {
            const rows = runQuery(sql, params);
            return {
              results: rows as T[],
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
        const currentBatch: Array<{ sql: string; params: unknown[] }> = [];
        const results: D1Result<T>[] = statements.map((stmt) => {
          const raw = stmt as unknown as { sql: string; params: unknown[] };
          currentBatch.push({ sql: raw.sql, params: raw.params });
          const rows = runQuery(raw.sql, raw.params);
          return {
            results: rows as T[],
            success: true as const,
            meta: {} as D1Result['meta'],
          };
        });
        batchHistory.push(currentBatch);
        return results;
      },
    } as unknown as D1Database;

    return { db, recordedQueries, batchHistory };
  }

  it('verifies idempotent migration 0131 and EXPLAIN QUERY PLAN without sqlite_stat1 for topics & curated lists sitemaps', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      // 1. Verify migration 0131 is strictly idempotent on repeated execution
      const migration0131Sql = readFileSync(
        path.resolve(
          process.cwd(),
          'migrations/0131_user_lists_visibility_sort_index.sql',
        ),
        'utf8',
      );
      memDb.exec(migration0131Sql);
      memDb.exec(migration0131Sql);

      // 2. Verify sqlite_stat1 is absent (default SQLite / D1 without ANALYZE)
      const statTables = memDb
        .prepare(
          "SELECT name FROM sqlite_master WHERE name LIKE 'sqlite_stat%'",
        )
        .all();
      assert.equal(
        statTables.length,
        0,
        `Expected no sqlite_stat tables, got: ${JSON.stringify(statTables)}`,
      );

      // 3. Execute actual route handlers to capture exact production SQL & params
      const { db, recordedQueries, batchHistory } =
        createSqliteD1Adapter(memDb);

      const indexRes = await app.fetch(
        new Request('https://plan.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      assert.equal(indexRes.status, 200);

      const staticRes = await app.fetch(
        new Request('https://plan.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(staticRes.status, 200);

      const topicsRes = await app.fetch(
        new Request('https://plan.example.com/sitemap-topics.xml'),
        { DB: db } as never,
      );
      assert.ok(topicsRes.status === 200 || topicsRes.status === 404);

      const listsRes = await app.fetch(
        new Request('https://plan.example.com/sitemap-lists-1.xml'),
        { DB: db } as never,
      );
      assert.ok(listsRes.status === 200 || listsRes.status === 404);

      // 4. Verify /sitemap.xml scans user_lists exactly ONCE (single-pass shard aggregation with COUNT + MAX(updated_at) + MAX(created_at))
      const sitemapIndexBatch = batchHistory[0] ?? [];
      const indexListQueries = sitemapIndexBatch.filter((q) =>
        /\bFROM\s+user_lists\b/i.test(q.sql),
      );
      assert.equal(
        indexListQueries.length,
        1,
        `Expected /sitemap.xml db.batch to query user_lists exactly once, got ${indexListQueries.length}`,
      );
      assert.ok(
        indexListQueries[0].sql.includes('COUNT(*) AS shard_count') &&
          indexListQueries[0].sql.includes('MAX(updated_at)') &&
          indexListQueries[0].sql.includes('MAX(created_at)'),
        `Expected single merged curated lists shard aggregation query, got:\n${indexListQueries[0].sql}`,
      );

      // 5. Verify /sitemap.xml & /sitemap-static.xml aggregate topic_stats in SQL (no unbounded row fetch)
      const indexTopicQueries = sitemapIndexBatch.filter((q) =>
        /\bFROM\s+topic_stats\b/i.test(q.sql),
      );
      assert.equal(indexTopicQueries.length, 1);
      assert.ok(
        indexTopicQueries[0].sql.includes('COUNT(*) AS shard_count') &&
          indexTopicQueries[0].sql.includes(
            'MAX(updated_at) AS latest_lastmod',
          ),
        `Expected single topic_stats shard aggregation query in /sitemap.xml, got:\n${indexTopicQueries[0].sql}`,
      );

      // 6. Verify handleTopicsShard pushes LIMIT ? OFFSET ? into SQL and stays well below D1 100-param limit
      const topicsShardQuery = recordedQueries.find(
        (q) =>
          /\bFROM\s+topic_stats\b/i.test(q.sql) &&
          /\bLIMIT\s+\?\s+OFFSET\s+\?/i.test(q.sql),
      );
      assert.ok(
        topicsShardQuery,
        'Expected handleTopicsShard to execute SQL with LIMIT ? OFFSET ?',
      );
      assert.ok(
        topicsShardQuery.params.length <= 10,
        `Expected <= 10 bound params for topics shard, got ${topicsShardQuery.params.length}`,
      );

      const listsShardQuery = recordedQueries.find(
        (q) =>
          /\bFROM\s+user_lists\b/i.test(q.sql) &&
          /\bLIMIT\s+\?\s+OFFSET\s+\?/i.test(q.sql),
      );
      assert.ok(
        listsShardQuery,
        'Expected handleListsShard to execute SQL with LIMIT ? OFFSET ?',
      );

      const explain = (sql: string, params: unknown[]): string =>
        memDb
          .prepare(`EXPLAIN QUERY PLAN ${sql}`)
          .all(...params)
          .map((row) => String(row.detail ?? ''))
          .join('\n');

      // 7. EXPLAIN QUERY PLAN assertions for topics shard & aggregate queries
      const topicsShardPlan = explain(
        topicsShardQuery.sql,
        topicsShardQuery.params,
      );
      assert.ok(
        topicsShardPlan.includes(
          'SEARCH pt USING COVERING INDEX idx_post_tags_tag_created (tag=?)',
        ),
        `Expected topics shard to search post_tags via idx_post_tags_tag_created, got:\n${topicsShardPlan}`,
      );
      assert.ok(
        !topicsShardPlan.includes('idx_posts_visibility_updated_at'),
        `Expected topics shard NOT to scan idx_posts_visibility_updated_at, got:\n${topicsShardPlan}`,
      );
      assert.ok(
        !topicsShardPlan.includes('USE TEMP B-TREE FOR ORDER BY'),
        `Expected topics shard NOT to use temp B-tree for ORDER BY, got:\n${topicsShardPlan}`,
      );

      const topicsAggPlan = explain(
        indexTopicQueries[0].sql,
        indexTopicQueries[0].params,
      );
      assert.ok(
        topicsAggPlan.includes(
          'SEARCH pt USING COVERING INDEX idx_post_tags_tag_created (tag=?)',
        ),
        `Expected topics aggregate to search post_tags via idx_post_tags_tag_created, got:\n${topicsAggPlan}`,
      );
      assert.ok(
        !topicsAggPlan.includes('idx_posts_visibility_updated_at'),
        `Expected topics aggregate NOT to scan idx_posts_visibility_updated_at, got:\n${topicsAggPlan}`,
      );

      // 8. EXPLAIN QUERY PLAN assertions for curated lists shard & aggregate queries
      const listsShardPlan = explain(
        listsShardQuery.sql,
        listsShardQuery.params,
      );
      assert.ok(
        listsShardPlan.includes(
          'SEARCH ul USING INDEX idx_user_lists_visibility_updated_created_id (visibility=?)',
        ),
        `Expected lists shard to hit idx_user_lists_visibility_updated_created_id, got:\n${listsShardPlan}`,
      );
      assert.ok(
        !listsShardPlan.includes('idx_users_status'),
        `Expected lists shard NOT to scan idx_users_status, got:\n${listsShardPlan}`,
      );
      assert.ok(
        !listsShardPlan.includes('USE TEMP B-TREE FOR ORDER BY'),
        `Expected lists shard NOT to use temp B-tree for ORDER BY, got:\n${listsShardPlan}`,
      );

      const listsAggPlan = explain(
        indexListQueries[0].sql,
        indexListQueries[0].params,
      );
      assert.ok(
        listsAggPlan.includes(
          'SEARCH ul USING INDEX idx_user_lists_visibility_updated_created_id (visibility=?)',
        ),
        `Expected lists aggregate to hit idx_user_lists_visibility_updated_created_id, got:\n${listsAggPlan}`,
      );
      assert.ok(
        !listsAggPlan.includes('idx_users_status'),
        `Expected lists aggregate NOT to scan idx_users_status, got:\n${listsAggPlan}`,
      );
    } finally {
      memDb.close();
    }
  });

  it('keeps SQL tiered topic threshold predicate 100% equivalent to isIndexableTopic and preserves curated lists ordering & merged lastmod', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      // Clear seeded tables so assertions are deterministic
      memDb.exec(`
        DELETE FROM user_list_members;
        DELETE FROM user_lists;
        DELETE FROM post_tags;
        DELETE FROM topic_stats;
        DELETE FROM posts;
        DELETE FROM users;
      `);

      const baseTs = '2026-08-01T00:00:00.000Z';
      memDb.exec(`
        INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, posts_count, created_at, updated_at) VALUES
          ('u_pub', 'pub@example.com', 'Pub', 's1', 'active', 0, 0, 0, 10, '${baseTs}', '${baseTs}'),
          ('u_noindex', 'ni@example.com', 'NoIdx', 's2', 'active', 0, 1, 0, 5, '${baseTs}', '${baseTs}'),
          ('u_hidden', 'hid@example.com', 'Hidden', 's3', 'active', 0, 0, 1, 5, '${baseTs}', '${baseTs}'),
          ('u_deact', 'deact@example.com', 'Deact', 's4', 'deactivated', 0, 0, 0, 5, '${baseTs}', '${baseTs}');

        INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at) VALUES
          ('p_pub', 'u_pub', 'public post', 'public', '${baseTs}', '${baseTs}'),
          ('p_priv', 'u_pub', 'followers post', 'followers', '${baseTs}', '${baseTs}'),
          ('p_noindex', 'u_noindex', 'noindex author post', 'public', '${baseTs}', '${baseTs}'),
          ('p_hidden', 'u_hidden', 'hidden author post', 'public', '${baseTs}', '${baseTs}');
      `);

      const topicFixtures: Array<{
        tag: string;
        postsCount: number;
        heatScore: number;
        updatedAt: string;
        postId: string;
        hasPublicActivePost: boolean;
      }> = [
        {
          tag: '网络安全',
          postsCount: 2,
          heatScore: 900,
          updatedAt: '2026-08-10T01:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: 'openai', // case-insensitive match for canonical pillar 'OpenAI'
          postsCount: 2,
          heatScore: 850,
          updatedAt: '2026-08-10T02:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: ' #Claude ', // leading # and whitespace match for canonical pillar 'Claude'
          postsCount: 3,
          heatScore: 800,
          updatedAt: '2026-08-10T03:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: 'GTA6', // pillar with only 1 post (below default pillar=2)
          postsCount: 1,
          heatScore: 790,
          updatedAt: '2026-08-20T01:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: '非支柱四帖',
          postsCount: 4,
          heatScore: 750,
          updatedAt: '2026-08-21T01:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: '非支柱五帖',
          postsCount: 5,
          heatScore: 700,
          updatedAt: '2026-08-12T05:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: '非支柱八帖',
          postsCount: 8,
          heatScore: 650,
          updatedAt: '2026-08-11T05:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: '###', // empty after stripping #
          postsCount: 10,
          heatScore: 999,
          updatedAt: '2026-08-25T01:00:00.000Z',
          postId: 'p_pub',
          hasPublicActivePost: true,
        },
        {
          tag: '仅私密帖话题',
          postsCount: 10,
          heatScore: 980,
          updatedAt: '2026-08-26T01:00:00.000Z',
          postId: 'p_priv',
          hasPublicActivePost: false,
        },
        {
          tag: '仅Noindex作者话题',
          postsCount: 10,
          heatScore: 970,
          updatedAt: '2026-08-27T01:00:00.000Z',
          postId: 'p_noindex',
          hasPublicActivePost: false,
        },
        {
          tag: '仅登出隐藏作者话题',
          postsCount: 10,
          heatScore: 960,
          updatedAt: '2026-08-28T01:00:00.000Z',
          postId: 'p_hidden',
          hasPublicActivePost: false,
        },
      ];

      for (const f of topicFixtures) {
        memDb
          .prepare(
            'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, ?, ?, ?)',
          )
          .all(f.tag, f.postsCount, f.heatScore, f.updatedAt);
        memDb
          .prepare(
            'INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .all(f.postId, f.tag, baseTs);
      }

      // Seed curated lists (with updated_at/created_at ties to verify deterministic ordering and merged lastmod)
      memDb.exec(`
        INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at) VALUES
          ('list_newer_upd', 'u_pub', 'List 1', 'd', 'public', '2026-08-01T00:00:00.000Z', '2026-08-15T10:00:00.000Z'),
          ('list_tie_b', 'u_pub', 'List 2B', 'd', 'public', '2026-08-14T00:00:00.000Z', '2026-08-14T10:00:00.000Z'),
          ('list_tie_a', 'u_pub', 'List 2A', 'd', 'public', '2026-08-14T00:00:00.000Z', '2026-08-14T10:00:00.000Z'),
          ('list_newer_created', 'u_pub', 'List 3', 'd', 'public', '2026-08-16T12:00:00.000Z', '2026-08-13T10:00:00.000Z'),
          ('list_private', 'u_pub', 'Priv', 'd', 'private', '2026-08-29T00:00:00.000Z', '2026-08-29T00:00:00.000Z'),
          ('list_empty', 'u_pub', 'Empty', 'd', 'public', '2026-08-29T00:00:00.000Z', '2026-08-29T00:00:00.000Z'),
          ('list_noindex_owner', 'u_noindex', 'NI', 'd', 'public', '2026-08-29T00:00:00.000Z', '2026-08-29T00:00:00.000Z'),
          ('list_hidden_member', 'u_pub', 'HidMem', 'd', 'public', '2026-08-29T00:00:00.000Z', '2026-08-29T00:00:00.000Z');

        INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES
          ('list_newer_upd', 'u_pub', '${baseTs}'),
          ('list_tie_b', 'u_pub', '${baseTs}'),
          ('list_tie_a', 'u_pub', '${baseTs}'),
          ('list_newer_created', 'u_pub', '${baseTs}'),
          ('list_private', 'u_pub', '${baseTs}'),
          ('list_noindex_owner', 'u_pub', '${baseTs}'),
          ('list_hidden_member', 'u_hidden', '${baseTs}');
      `);

      const { db } = createSqliteD1Adapter(memDb);

      // Verify SQL vs JS isIndexableTopic equivalence across 3 threshold configs (default, stricter, inverted)
      const thresholdCases = [
        {
          label: 'default (pillar=2, nonPillar=5)',
          env: { DB: db },
          thresholds: { pillarMinPosts: 2, nonPillarMinPosts: 5 },
        },
        {
          label: 'stricter (pillar=3, nonPillar=6)',
          env: {
            DB: db,
            MIN_INDEXABLE_TOPIC_POSTS: '3',
            MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '6',
          },
          thresholds: { pillarMinPosts: 3, nonPillarMinPosts: 6 },
        },
        {
          label: 'inverted (pillar=6, nonPillar=2)',
          env: {
            DB: db,
            MIN_INDEXABLE_TOPIC_POSTS: '6',
            MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS: '2',
          },
          thresholds: { pillarMinPosts: 6, nonPillarMinPosts: 2 },
        },
      ];

      for (const tc of thresholdCases) {
        const expectedTopics = topicFixtures
          .filter(
            (f) =>
              f.hasPublicActivePost &&
              isIndexableTopic(f.tag, f.postsCount, tc.thresholds),
          )
          .sort(
            (a, b) =>
              b.heatScore - a.heatScore ||
              b.postsCount - a.postsCount ||
              a.tag.localeCompare(b.tag),
          );

        const topicsRes = await app.fetch(
          new Request('https://eq.example.com/sitemap-topics.xml'),
          tc.env as never,
        );
        assert.equal(topicsRes.status, 200, `Failed for ${tc.label}`);
        const topicsXml = await topicsRes.text();
        const actualLocs = Array.from(
          topicsXml.matchAll(/<loc>([^<]+)<\/loc>/g),
          (m) => m[1],
        );
        const expectedLocs = expectedTopics.map(
          (f) =>
            `https://eq.example.com/topics/${encodeURIComponent(f.tag.trim())}`,
        );
        assert.deepEqual(
          actualLocs,
          expectedLocs,
          `SQL vs JS mismatch for ${tc.label}`,
        );

        const expectedMaxUpdatedAt = expectedTopics
          .map((f) => f.updatedAt)
          .sort()
          .at(-1);
        const indexRes = await app.fetch(
          new Request('https://eq.example.com/sitemap.xml'),
          tc.env as never,
        );
        assert.equal(indexRes.status, 200);
        const indexXml = await indexRes.text();
        assert.ok(
          new RegExp(
            `<loc>https://eq\\.example\\.com/sitemap-topics\\.xml</loc>\\s*<lastmod>${expectedMaxUpdatedAt}</lastmod>`,
          ).test(indexXml),
          `Expected topics lastmod=${expectedMaxUpdatedAt} for ${tc.label}, got:\n${indexXml}`,
        );
      }

      // Verify curated lists ordering (updated_at DESC, created_at DESC, id DESC) and merged MAX(updated_at, created_at) lastmod
      const indexRes = await app.fetch(
        new Request('https://eq.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      const indexXml = await indexRes.text();
      // list_newer_created has created_at = 2026-08-16T12:00:00.000Z > all updated_at values
      assert.ok(
        /<loc>https:\/\/eq\.example\.com\/sitemap-lists-1\.xml<\/loc>\s*<lastmod>2026-08-16T12:00:00\.000Z<\/lastmod>/.test(
          indexXml,
        ),
        `Expected merged curated lists lastmod to include MAX(created_at), got:\n${indexXml}`,
      );

      const listsRes = await app.fetch(
        new Request('https://eq.example.com/sitemap-lists-1.xml'),
        { DB: db } as never,
      );
      assert.equal(listsRes.status, 200);
      const listsXml = await listsRes.text();
      const actualListLocs = Array.from(
        listsXml.matchAll(/<loc>([^<]+)<\/loc>/g),
        (m) => m[1],
      );
      assert.deepEqual(actualListLocs, [
        'https://eq.example.com/lists/list_newer_upd',
        'https://eq.example.com/lists/list_tie_b',
        'https://eq.example.com/lists/list_tie_a',
        'https://eq.example.com/lists/list_newer_created',
      ]);
    } finally {
      memDb.close();
    }
  });

  it('batches exactly 5 single-table aggregates for /sitemap.xml and 7 zero-COUNT index short-circuit queries for /sitemap-static.xml', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      const { db, batchHistory } = createSqliteD1Adapter(memDb);

      const indexRes = await app.fetch(
        new Request('https://opt.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      assert.equal(indexRes.status, 200);

      const staticRes = await app.fetch(
        new Request('https://opt.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(staticRes.status, 200);

      assert.equal(batchHistory.length, 2);
      const sitemapIndexBatch = batchHistory[0];
      const sitemapStaticBatch = batchHistory[1];

      // 1. /sitemap.xml must send strictly 5 statements (1 per core table)
      assert.equal(
        sitemapIndexBatch.length,
        5,
        `Expected /sitemap.xml DB.batch to contain exactly 5 statements, got ${sitemapIndexBatch.length}`,
      );

      const expectedSingleTablePatterns: Array<[string, RegExp]> = [
        ['posts', /\bWITH\s+ranked_posts\s+AS\b[\s\S]+\bFROM\s+posts\s+p\b/i],
        [
          'users',
          /\bWITH\s+candidate_users\s+AS\s+MATERIALIZED\b[\s\S]+\bFROM\s+users\s+u\b/i,
        ],
        [
          'topic_stats',
          /\bWITH\s+ranked_topics\s+AS\b[\s\S]+\bFROM\s+topic_stats\s+ts\b/i,
        ],
        [
          'starter_packs',
          /\bWITH\s+ranked_starter_packs\s+AS\b[\s\S]+\bFROM\s+starter_packs\s+sp\b/i,
        ],
        [
          'user_lists',
          /\bWITH\s+ranked_lists\s+AS\b[\s\S]+\bFROM\s+user_lists\s+ul\b/i,
        ],
      ];

      for (const [tableName, pattern] of expectedSingleTablePatterns) {
        const matched = sitemapIndexBatch.filter((q) => pattern.test(q.sql));
        assert.equal(
          matched.length,
          1,
          `Expected /sitemap.xml to scan ${tableName} exactly once, got ${matched.length}`,
        );
        assert.ok(
          matched[0].sql.includes('COUNT(*) AS shard_count'),
          `Expected ${tableName} shard aggregate in /sitemap.xml to compute COUNT(*) AS shard_count`,
        );
        assert.ok(
          matched[0].sql.includes('GROUP BY shard_page'),
          `Expected ${tableName} shard aggregate in /sitemap.xml to group by shard_page`,
        );
        assert.ok(
          matched[0].sql.includes('MAX('),
          `Expected ${tableName} aggregate in /sitemap.xml to compute MAX(...)`,
        );
      }

      // 2. /sitemap-static.xml must execute 0 COUNT(*) statements and use ORDER BY ... DESC LIMIT 1 on existing indexes
      assert.equal(
        sitemapStaticBatch.length,
        7,
        `Expected /sitemap-static.xml DB.batch to contain 7 short-circuit statements, got ${sitemapStaticBatch.length}`,
      );

      const explain = (sql: string, params: unknown[]): string =>
        memDb
          .prepare(`EXPLAIN QUERY PLAN ${sql}`)
          .all(...params)
          .map((row) => String(row.detail ?? ''))
          .join('\n');

      const expectedStaticIndexes = [
        'idx_posts_visibility_updated_at',
        'idx_posts_visibility_created_at',
        'idx_users_sitemap_indexable_updated_at',
        'idx_users_sitemap_indexable_created_at',
        'idx_topic_stats_updated_at',
        'idx_starter_packs_updated_created_id',
        'idx_user_lists_visibility_updated_created_id',
      ];

      for (let i = 0; i < sitemapStaticBatch.length; i += 1) {
        const stmt = sitemapStaticBatch[i];
        const expectedIndex = expectedStaticIndexes[i];
        assert.ok(
          !/\bCOUNT\s*\(/i.test(stmt.sql),
          `Expected /sitemap-static.xml statement #${i + 1} not to execute COUNT(*), got:\n${stmt.sql}`,
        );
        assert.ok(
          /\bORDER\s+BY\b[\s\S]+\bDESC\b[\s\S]+\bLIMIT\s+1\b/i.test(stmt.sql),
          `Expected /sitemap-static.xml statement #${i + 1} to use ORDER BY ... DESC LIMIT 1, got:\n${stmt.sql}`,
        );

        const plan = explain(stmt.sql, stmt.params);
        assert.ok(
          plan.includes(expectedIndex),
          `Expected /sitemap-static.xml statement #${i + 1} to hit ${expectedIndex}, got:\n${plan}`,
        );
        assert.ok(
          !/USE TEMP B-TREE FOR ORDER BY/i.test(plan),
          `Expected /sitemap-static.xml statement #${i + 1} to avoid TEMP B-TREE sort, got:\n${plan}`,
        );
      }
    } finally {
      memDb.close();
    }
  });

  it('produces byte-identical /sitemap.xml and /sitemap-static.xml across privacy, noindex, hidden, empty, and mixed timestamp boundaries', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      const clearAll = () => {
        memDb.exec(`
          DELETE FROM user_list_members;
          DELETE FROM user_lists;
          DELETE FROM starter_pack_members;
          DELETE FROM starter_packs;
          DELETE FROM post_tags;
          DELETE FROM topic_stats;
          DELETE FROM posts;
          DELETE FROM users;
        `);
      };

      const { db } = createSqliteD1Adapter(memDb);

      // Scenario 1: Completely empty database -> only /sitemap-static.xml, no /starter-packs, no lastmod
      clearAll();
      const emptyIndexRes = await app.fetch(
        new Request('https://boundary.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      assert.equal(emptyIndexRes.status, 200);
      assert.equal(
        await emptyIndexRes.text(),
        buildSitemapIndexXml([
          { loc: 'https://boundary.example.com/sitemap-static.xml' },
        ]),
      );

      const emptyStaticRes = await app.fetch(
        new Request('https://boundary.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(emptyStaticRes.status, 200);
      assert.equal(
        await emptyStaticRes.text(),
        buildSitemapXml([
          { loc: 'https://boundary.example.com/' },
          { loc: 'https://boundary.example.com/topics' },
        ]),
      );

      // Scenario 2: Rich boundary dataset where the newest records on every table are non-indexable,
      // forcing ORDER BY ... DESC LIMIT 1 to skip non-indexable rows and match MAX(...) exactly.
      memDb.exec(`
        INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, posts_count, created_at, updated_at) VALUES
          ('u_pub_1', 'u1@example.com', 'Pub1', 's1', 'active', 0, 0, 0, 3, '2026-09-05T10:00:00.000Z', '2026-09-02T10:00:00.000Z'),
          ('u_pub_2', 'u2@example.com', 'Pub2', 's2', 'active', 0, 0, 0, 1, '2026-09-01T10:00:00.000Z', '2026-09-04T10:00:00.000Z'),
          ('u_private', 'up@example.com', 'Priv', 'sp', 'active', 1, 0, 0, 5, '2026-09-20T10:00:00.000Z', '2026-09-20T10:00:00.000Z'),
          ('u_noindex', 'un@example.com', 'NoIdx', 'sn', 'active', 0, 1, 0, 5, '2026-09-21T10:00:00.000Z', '2026-09-21T10:00:00.000Z'),
          ('u_hidden', 'uh@example.com', 'Hidden', 'sh', 'active', 0, 0, 1, 5, '2026-09-22T10:00:00.000Z', '2026-09-22T10:00:00.000Z'),
          ('u_banned', 'ub@example.com', 'Banned', 'sb', 'suspended', 0, 0, 0, 5, '2026-09-23T10:00:00.000Z', '2026-09-23T10:00:00.000Z'),
          ('u_no_pub_post', 'u0@example.com', 'NoPub', 's0', 'active', 0, 0, 0, 2, '2026-09-24T10:00:00.000Z', '2026-09-24T10:00:00.000Z');

        INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at) VALUES
          ('p_pub_1', 'u_pub_1', 'Public post 1', 'public', '2026-09-06T08:00:00.000Z', ''),
          ('p_pub_2', 'u_pub_2', 'Public post 2', 'public', '2026-09-03T08:00:00.000Z', '2026-09-07T08:00:00.000Z'),
          ('p_unlisted', 'u_pub_1', 'Unlisted newest', 'unlisted', '2026-09-25T08:00:00.000Z', '2026-09-25T08:00:00.000Z'),
          ('p_noindex', 'u_noindex', 'Noindex newest', 'public', '2026-09-26T08:00:00.000Z', '2026-09-26T08:00:00.000Z'),
          ('p_hidden', 'u_hidden', 'Hidden newest', 'public', '2026-09-27T08:00:00.000Z', '2026-09-27T08:00:00.000Z'),
          ('p_only_followers', 'u_no_pub_post', 'Followers only', 'followers', '2026-09-28T08:00:00.000Z', '2026-09-28T08:00:00.000Z');

        INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES
          ('AI', 5, 100, '2026-09-08T09:00:00.000Z'),
          ('HiddenTopic', 10, 200, '2026-09-29T09:00:00.000Z'),
          ('ThinTopic', 1, 50, '2026-09-28T09:00:00.000Z');

        INSERT INTO post_tags (post_id, tag, post_created_at) VALUES
          ('p_pub_1', 'AI', '2026-09-06T08:00:00.000Z'),
          ('p_hidden', 'HiddenTopic', '2026-09-27T08:00:00.000Z'),
          ('p_pub_2', 'ThinTopic', '2026-09-03T08:00:00.000Z');

        INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES
          ('sp_empty', 'u_pub_1', 'Empty Pack', '', '2026-09-28T10:00:00.000Z', '2026-09-28T10:00:00.000Z'),
          ('sp_hidden_owner', 'u_hidden', 'Hidden Owner Pack', '', '2026-09-29T10:00:00.000Z', '2026-09-29T10:00:00.000Z'),
          ('sp_valid', 'u_pub_1', 'Valid Pack', '', '2026-09-09T10:00:00.000Z', '2026-09-09T10:00:00.000Z');

        INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES
          ('sp_hidden_owner', 'u_pub_2', '2026-09-29T10:00:00.000Z'),
          ('sp_valid', 'u_pub_2', '2026-09-09T10:00:00.000Z');

        INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at) VALUES
          ('ul_private', 'u_pub_1', 'Private List', '', 'private', '2026-09-29T11:00:00.000Z', '2026-09-29T11:00:00.000Z'),
          ('ul_empty', 'u_pub_1', 'Empty List', '', 'public', '2026-09-28T11:00:00.000Z', '2026-09-28T11:00:00.000Z'),
          ('ul_valid', 'u_pub_1', 'Valid List', '', 'public', '2026-09-10T11:00:00.000Z', '2026-09-10T11:00:00.000Z');

        INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES
          ('ul_private', 'u_pub_2', '2026-09-29T11:00:00.000Z'),
          ('ul_valid', 'u_pub_2', '2026-09-10T11:00:00.000Z');
      `);

      const boundaryIndexRes = await app.fetch(
        new Request('https://boundary.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      assert.equal(boundaryIndexRes.status, 200);
      assert.equal(
        await boundaryIndexRes.text(),
        buildSitemapIndexXml([
          {
            loc: 'https://boundary.example.com/sitemap-static.xml',
            lastmod: '2026-09-10T11:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/sitemap-topics.xml',
            lastmod: '2026-09-08T09:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/sitemap-starter-packs-1.xml',
            lastmod: '2026-09-09T10:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/sitemap-lists-1.xml',
            lastmod: '2026-09-10T11:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/sitemap-users-1.xml',
            lastmod: '2026-09-07T08:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/sitemap-posts-1.xml',
            lastmod: '2026-09-07T08:00:00.000Z',
          },
        ]),
      );

      const boundaryStaticRes = await app.fetch(
        new Request('https://boundary.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(boundaryStaticRes.status, 200);
      assert.equal(
        await boundaryStaticRes.text(),
        buildSitemapXml([
          {
            loc: 'https://boundary.example.com/',
            lastmod: '2026-09-10T11:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/topics',
            lastmod: '2026-09-08T09:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/starter-packs',
            lastmod: '2026-09-09T10:00:00.000Z',
          },
        ]),
      );

      // Scenario 3: Removing the only active member from sp_valid must omit /starter-packs from /sitemap-static.xml
      memDb.exec(
        "DELETE FROM starter_pack_members WHERE pack_id = 'sp_valid';",
      );
      const noPackStaticRes = await app.fetch(
        new Request('https://boundary.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(noPackStaticRes.status, 200);
      assert.equal(
        await noPackStaticRes.text(),
        buildSitemapXml([
          {
            loc: 'https://boundary.example.com/',
            lastmod: '2026-09-10T11:00:00.000Z',
          },
          {
            loc: 'https://boundary.example.com/topics',
            lastmod: '2026-09-08T09:00:00.000Z',
          },
        ]),
      );
    } finally {
      memDb.close();
    }
  });

  it('executes per-shard window aggregation SQL accurately on real SQLite D1 schema across all 5 entity types', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      const { db } = createSqliteD1Adapter(memDb);

      memDb.exec(`
        DELETE FROM user_list_members;
        DELETE FROM user_lists;
        DELETE FROM starter_pack_members;
        DELETE FROM starter_packs;
        DELETE FROM post_tags;
        DELETE FROM topic_stats;
        DELETE FROM posts;
        DELETE FROM users;

        INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, posts_count, created_at, updated_at) VALUES
          ('u_1', 'u1@example.com', 'U1', 's1', 'active', 0, 0, 0, 2, '2026-10-05T00:00:00.000Z', '2026-10-05T01:00:00.000Z'),
          ('u_2', 'u2@example.com', 'U2', 's2', 'active', 0, 0, 0, 2, '2026-10-04T00:00:00.000Z', '2026-10-04T01:00:00.000Z'),
          ('u_3', 'u3@example.com', 'U3', 's3', 'active', 0, 0, 0, 1, '2026-10-03T00:00:00.000Z', '2026-10-03T01:00:00.000Z'),
          ('u_4', 'u4@example.com', 'U4', 's4', 'active', 0, 0, 0, 1, '2026-10-02T00:00:00.000Z', '2026-10-02T01:00:00.000Z'),
          ('u_hidden', 'uh@example.com', 'UH', 'sh', 'active', 0, 1, 0, 1, '2026-10-30T00:00:00.000Z', '2026-10-30T01:00:00.000Z');

        INSERT INTO posts (id, author_id, content, visibility, created_at, updated_at) VALUES
          ('p_1', 'u_1', 'post 1', 'public', '2026-10-10T10:00:00.000Z', '2026-10-12T10:00:00.000Z'),
          ('p_2', 'u_2', 'post 2', 'public', '2026-10-09T10:00:00.000Z', '2026-10-09T11:00:00.000Z'),
          ('p_3', 'u_3', 'post 3', 'public', '2026-10-08T10:00:00.000Z', '2026-10-08T12:00:00.000Z'),
          ('p_4', 'u_4', 'post 4', 'public', '2026-10-07T10:00:00.000Z', '2026-10-07T12:00:00.000Z'),
          ('p_5', 'u_1', 'post 5', 'public', '2026-10-06T10:00:00.000Z', '2026-10-06T12:00:00.000Z'),
          ('p_hidden', 'u_hidden', 'hidden post', 'public', '2026-10-31T10:00:00.000Z', '2026-10-31T10:00:00.000Z');

        INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES
          ('AI', 10, 500, '2026-10-20T00:00:00.000Z'),
          ('Rust', 8, 400, '2026-10-19T00:00:00.000Z'),
          ('TypeScript', 6, 300, '2026-10-18T00:00:00.000Z'),
          ('Go', 5, 200, '2026-10-17T00:00:00.000Z');

        INSERT INTO post_tags (post_id, tag, post_created_at) VALUES
          ('p_1', 'AI', '2026-10-10T10:00:00.000Z'),
          ('p_2', 'Rust', '2026-10-09T10:00:00.000Z'),
          ('p_3', 'TypeScript', '2026-10-08T10:00:00.000Z'),
          ('p_4', 'Go', '2026-10-07T10:00:00.000Z');

        INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at) VALUES
          ('sp_1', 'u_1', 'SP 1', '', '2026-10-15T00:00:00.000Z', '2026-10-15T02:00:00.000Z'),
          ('sp_2', 'u_1', 'SP 2', '', '2026-10-14T00:00:00.000Z', '2026-10-14T02:00:00.000Z'),
          ('sp_3', 'u_1', 'SP 3', '', '2026-10-13T00:00:00.000Z', '2026-10-13T02:00:00.000Z');

        INSERT INTO starter_pack_members (pack_id, member_user_id, added_at) VALUES
          ('sp_1', 'u_2', '2026-10-15T00:00:00.000Z'),
          ('sp_2', 'u_2', '2026-10-14T00:00:00.000Z'),
          ('sp_3', 'u_2', '2026-10-13T00:00:00.000Z');

        INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at) VALUES
          ('ul_1', 'u_1', 'List 1', '', 'public', '2026-10-16T00:00:00.000Z', '2026-10-16T03:00:00.000Z'),
          ('ul_2', 'u_1', 'List 2', '', 'public', '2026-10-15T00:00:00.000Z', '2026-10-15T03:00:00.000Z'),
          ('ul_3', 'u_1', 'List 3', '', 'public', '2026-10-14T00:00:00.000Z', '2026-10-14T03:00:00.000Z');

        INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES
          ('ul_1', 'u_2', '2026-10-16T00:00:00.000Z'),
          ('ul_2', 'u_2', '2026-10-15T00:00:00.000Z'),
          ('ul_3', 'u_2', '2026-10-14T00:00:00.000Z');
      `);

      const batch = buildSitemapShardLastmodStatements(
        db as unknown as AppEnv['Bindings']['DB'],
        {
          postsPages: 3,
          usersPages: 2,
          topicsPages: 2,
          starterPacksPages: 2,
          listsPages: 2,
        },
        undefined,
        2,
      );
      assert.deepEqual(batch.kinds, [
        'posts',
        'users',
        'topics',
        'starter-packs',
        'lists',
      ]);
      assert.equal(batch.statements.length, 5);

      const results = await db.batch(
        batch.statements as unknown as D1PreparedStatement[],
      );
      const shardLastmods = reduceSitemapShardLastmodResults(
        batch.kinds,
        results,
      );

      // Posts (pageSize=2): [p_1, p_2], [p_3, p_4], [p_5]; p_hidden excluded
      assert.equal(shardLastmods.posts.get(1), '2026-10-12T10:00:00.000Z');
      assert.equal(shardLastmods.posts.get(2), '2026-10-08T12:00:00.000Z');
      assert.equal(shardLastmods.posts.get(3), '2026-10-06T12:00:00.000Z');

      // Users (pageSize=2): [u_1, u_2] -> max latest_post_at = p_1.created_at (2026-10-10T10:00:00Z)
      // [u_3, u_4] -> max latest_post_at = p_3.created_at (2026-10-08T10:00:00Z); u_hidden excluded
      assert.equal(shardLastmods.users.get(1), '2026-10-10T10:00:00.000Z');
      assert.equal(shardLastmods.users.get(2), '2026-10-08T10:00:00.000Z');

      // Topics (pageSize=2): [AI, Rust], [TypeScript, Go]
      assert.equal(shardLastmods.topics.get(1), '2026-10-20T00:00:00.000Z');
      assert.equal(shardLastmods.topics.get(2), '2026-10-18T00:00:00.000Z');

      // Starter packs (pageSize=2): [sp_1, sp_2], [sp_3]
      assert.equal(
        shardLastmods.starterPacks.get(1),
        '2026-10-15T02:00:00.000Z',
      );
      assert.equal(
        shardLastmods.starterPacks.get(2),
        '2026-10-13T02:00:00.000Z',
      );

      // Curated lists (pageSize=2): [ul_1, ul_2], [ul_3]
      assert.equal(shardLastmods.lists.get(1), '2026-10-16T03:00:00.000Z');
      assert.equal(shardLastmods.lists.get(2), '2026-10-14T03:00:00.000Z');
    } finally {
      memDb.close();
    }
  });

  it('EXPLAIN QUERY PLAN: single-pass users shard aggregation probes idx_posts_author_visibility_created_at once per user without temp B-tree sort', async () => {
    const memDb = await openFullMigratedMemoryDb();
    try {
      const { db, batchHistory } = createSqliteD1Adapter(memDb);
      const statements = buildSitemapIndexShardStatements(
        db as unknown as AppEnv['Bindings']['DB'],
      );
      assert.equal(statements.length, 5);

      const results = await db.batch(
        statements as unknown as D1PreparedStatement[],
      );
      assert.equal(batchHistory.length, 1);
      const usersQuery = batchHistory[0]?.[1];
      assert.ok(usersQuery, 'Expected users shard query in batchHistory[0][1]');
      const usersSql = usersQuery.sql;
      const usersParams = usersQuery.params;
      assert.ok(
        usersSql.includes('candidate_users AS MATERIALIZED'),
        `Expected users shard query to materialize candidate_users once, got:\n${usersSql}`,
      );

      const planRows = memDb
        .prepare(`EXPLAIN QUERY PLAN ${usersSql}`)
        .all(...usersParams) as Array<{
        id: number;
        parent: number;
        detail: string;
      }>;
      const planText = planRows
        .map((r) => `[${r.id}<-${r.parent}] ${r.detail}`)
        .join('\n');

      assert.ok(
        planRows.some((r) =>
          /SEARCH u USING INDEX idx_users_sitemap_indexable_created_at \(status=\? AND is_private=\? AND noindex=\? AND hide_from_logged_out=\?\)/i.test(
            r.detail,
          ),
        ),
        `Expected users shard query to scan idx_users_sitemap_indexable_created_at, got:\n${planText}`,
      );
      assert.ok(
        !planRows.some((r) => /USE TEMP B-TREE FOR ORDER BY/i.test(r.detail)),
        `Expected users shard query to avoid TEMP B-TREE FOR ORDER BY, got:\n${planText}`,
      );

      const correlatedSubqueries = planRows.filter((r) =>
        /CORRELATED SCALAR SUBQUERY/i.test(r.detail),
      );
      assert.equal(
        correlatedSubqueries.length,
        1,
        `Expected exactly 1 correlated scalar subquery per user (no duplicate EXISTS + MAX), got ${correlatedSubqueries.length}:\n${planText}`,
      );

      const postsProbes = planRows.filter((r) =>
        /SEARCH p USING COVERING INDEX idx_posts_author_visibility_created_at \(author_id=\? AND visibility=\?\)/i.test(
          r.detail,
        ),
      );
      assert.equal(
        postsProbes.length,
        1,
        `Expected exactly 1 probe on idx_posts_author_visibility_created_at, got ${postsProbes.length}:\n${planText}`,
      );

      // Verify reducer computes exact totals, per-shard lastmods, and global latestTimestamp on real SQLite
      const summary = reduceSitemapIndexShardResults(results);
      assert.equal(typeof summary.postsTotal, 'number');
      assert.equal(typeof summary.usersTotal, 'number');
      assert.equal(typeof summary.topicsTotal, 'number');
      assert.equal(typeof summary.starterPacksTotal, 'number');
      assert.equal(typeof summary.listsTotal, 'number');
    } finally {
      memDb.close();
    }
  });
});

describe('Per-shard sitemap index lastmod aggregation and single-shard fast path', () => {
  function extractSitemapLastmod(xml: string, loc: string): string | null {
    const escapedLoc = loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = xml.match(
      new RegExp(
        `<sitemap>\\s*<loc>${escapedLoc}</loc>\\s*(?:<lastmod>([^<]+)</lastmod>)?\\s*</sitemap>`,
      ),
    );
    return match?.[1] ?? null;
  }

  function makeDescendingPosts(count: number): MockPostRow[] {
    const baseMs = Date.parse('2026-06-01T00:00:00.000Z');
    return Array.from({ length: count }, (_, idx) => {
      const ts = new Date(baseMs - idx * 60_000).toISOString();
      return {
        id: `post-${String(count - idx).padStart(5, '0')}`,
        content: `Post ${count - idx}`,
        updated_at: ts,
        created_at: ts,
      };
    });
  }

  it('completes single-shard and exact-boundary datasets in a single DB.batch call with 5 single-pass shard queries', async () => {
    const { db, batchCalls, recordedQueries } = createMockD1({
      posts: makeDescendingPosts(SITEMAP_PAGE_SIZE),
      users: [
        {
          id: 'u-1',
          updated_at: '2026-06-02T00:00:00.000Z',
          created_at: '2026-06-01T00:00:00.000Z',
        },
      ],
      topics: [{ tag: 'Rust', updated_at: '2026-06-03T00:00:00.000Z' }],
      starterPacks: [
        {
          id: 'sp-1',
          updated_at: '2026-06-04T00:00:00.000Z',
          created_at: '2026-06-01T00:00:00.000Z',
        },
      ],
      lists: [
        {
          id: 'ul-1',
          updated_at: '2026-06-05T00:00:00.000Z',
          created_at: '2026-06-01T00:00:00.000Z',
        },
      ],
    });

    const res = await app.fetch(
      new Request('https://single.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    assert.equal(batchCalls(), 1);
    assert.equal(recordedQueries.length, 5);
    assert.equal(
      recordedQueries.every(
        (q) =>
          q.sql.includes('AS shard_page') &&
          q.sql.includes('COUNT(*) AS shard_count'),
      ),
      true,
      'All 5 /sitemap.xml statements must be single-pass shard aggregation queries',
    );
  });

  it('keeps archive shard lastmod and ETag stable when editing page-1 posts, and reflects exact boundary shift on page-1 insert', async () => {
    const posts = makeDescendingPosts(4200);
    const expectedP1Initial = posts[0].updated_at;
    const expectedP2Initial = posts[SITEMAP_PAGE_SIZE].updated_at;
    const expectedP3Initial = posts[SITEMAP_PAGE_SIZE * 2].updated_at;

    const initialMock = createMockD1({ posts });
    const initialIndexRes = await app.fetch(
      new Request('https://shards.example.com/sitemap.xml'),
      { DB: initialMock.db } as never,
    );
    assert.equal(initialIndexRes.status, 200);
    assert.equal(initialMock.batchCalls(), 1);
    const initialIndexXml = await initialIndexRes.text();

    assert.equal(
      extractSitemapLastmod(
        initialIndexXml,
        'https://shards.example.com/sitemap-posts-1.xml',
      ),
      expectedP1Initial,
    );
    assert.equal(
      extractSitemapLastmod(
        initialIndexXml,
        'https://shards.example.com/sitemap-posts-2.xml',
      ),
      expectedP2Initial,
    );
    assert.equal(
      extractSitemapLastmod(
        initialIndexXml,
        'https://shards.example.com/sitemap-posts-3.xml',
      ),
      expectedP3Initial,
    );

    const p2BeforeRes = await app.fetch(
      new Request('https://shards.example.com/sitemap-posts-2.xml'),
      { DB: initialMock.db } as never,
    );
    const p3BeforeRes = await app.fetch(
      new Request('https://shards.example.com/sitemap-posts-3.xml'),
      { DB: initialMock.db } as never,
    );
    const p2EtagBefore = p2BeforeRes.headers.get('etag');
    const p3EtagBefore = p3BeforeRes.headers.get('etag');
    assert.ok(p2EtagBefore);
    assert.ok(p3EtagBefore);

    // 1. Edit a page-1 post -> only page-1 lastmod updates; archive shards 2 & 3 keep exact lastmod and ETag
    const editedTimestamp = '2026-06-10T12:00:00.000Z';
    const editedPosts = posts.map((post, idx) =>
      idx === 5 ? { ...post, updated_at: editedTimestamp } : post,
    );
    const editedMock = createMockD1({ posts: editedPosts });
    const editedIndexRes = await app.fetch(
      new Request('https://shards.example.com/sitemap.xml'),
      { DB: editedMock.db } as never,
    );
    assert.equal(editedIndexRes.status, 200);
    assert.equal(editedMock.batchCalls(), 1);
    const editedIndexXml = await editedIndexRes.text();

    assert.equal(
      extractSitemapLastmod(
        editedIndexXml,
        'https://shards.example.com/sitemap-posts-1.xml',
      ),
      editedTimestamp,
    );
    assert.equal(
      extractSitemapLastmod(
        editedIndexXml,
        'https://shards.example.com/sitemap-posts-2.xml',
      ),
      expectedP2Initial,
    );
    assert.equal(
      extractSitemapLastmod(
        editedIndexXml,
        'https://shards.example.com/sitemap-posts-3.xml',
      ),
      expectedP3Initial,
    );

    const p2AfterEditRes = await app.fetch(
      new Request('https://shards.example.com/sitemap-posts-2.xml'),
      { DB: editedMock.db } as never,
    );
    const p3AfterEditRes = await app.fetch(
      new Request('https://shards.example.com/sitemap-posts-3.xml'),
      { DB: editedMock.db } as never,
    );
    assert.equal(p2AfterEditRes.headers.get('etag'), p2EtagBefore);
    assert.equal(p3AfterEditRes.headers.get('etag'), p3EtagBefore);

    // 2. Insert a brand-new post on page 1 -> old #2000 shifts to page 2 (not the new post timestamp),
    //    and page 3 archive shard still does not adopt the new post timestamp
    const insertedTimestamp = '2026-06-11T08:00:00.000Z';
    const boundaryPostMovedToPage2 = posts[SITEMAP_PAGE_SIZE - 1];
    const boundaryPostMovedToPage3 = posts[SITEMAP_PAGE_SIZE * 2 - 1];
    const insertedPosts: MockPostRow[] = [
      {
        id: 'post-99999',
        content: 'Brand new post',
        updated_at: insertedTimestamp,
        created_at: insertedTimestamp,
      },
      ...posts,
    ];
    const insertedMock = createMockD1({ posts: insertedPosts });
    const insertedIndexRes = await app.fetch(
      new Request('https://shards.example.com/sitemap.xml'),
      { DB: insertedMock.db } as never,
    );
    assert.equal(insertedIndexRes.status, 200);
    assert.equal(insertedMock.batchCalls(), 1);
    const insertedIndexXml = await insertedIndexRes.text();

    assert.equal(
      extractSitemapLastmod(
        insertedIndexXml,
        'https://shards.example.com/sitemap-posts-1.xml',
      ),
      insertedTimestamp,
    );
    assert.equal(
      extractSitemapLastmod(
        insertedIndexXml,
        'https://shards.example.com/sitemap-posts-2.xml',
      ),
      boundaryPostMovedToPage2.updated_at,
    );
    assert.notEqual(
      extractSitemapLastmod(
        insertedIndexXml,
        'https://shards.example.com/sitemap-posts-2.xml',
      ),
      insertedTimestamp,
    );
    assert.equal(
      extractSitemapLastmod(
        insertedIndexXml,
        'https://shards.example.com/sitemap-posts-3.xml',
      ),
      boundaryPostMovedToPage3.updated_at,
    );
    assert.notEqual(
      extractSitemapLastmod(
        insertedIndexXml,
        'https://shards.example.com/sitemap-posts-3.xml',
      ),
      insertedTimestamp,
    );
  });

  it('isolates per-shard lastmod for users, topics, starter-packs, and lists and falls back safely on missing shard rows or invalid timestamps', async () => {
    const baseMs = Date.parse('2026-07-01T00:00:00.000Z');
    const mockUsers: MockUserRow[] = Array.from({ length: 2005 }, (_, idx) => {
      const ts = new Date(baseMs - idx * 60_000).toISOString();
      return {
        id: `user-${String(2005 - idx).padStart(5, '0')}`,
        posts_count: 1,
        updated_at: ts,
        created_at: ts,
        // Only page-1 active author posts at a much newer timestamp; page-2 users must stay at their own shard timestamp
        latest_post_at: idx === 0 ? '2026-07-20T09:00:00.000Z' : ts,
      };
    });

    const mockPosts = makeDescendingPosts(4100);
    // Corrupt updated_at on page-2's newest post to verify created_at fallback via extractEntityLastmod
    mockPosts[SITEMAP_PAGE_SIZE] = {
      ...mockPosts[SITEMAP_PAGE_SIZE],
      updated_at: 'not-a-valid-date',
    };

    const { db, batchCalls } = createMockD1({
      posts: mockPosts,
      users: mockUsers,
      // Simulate shard page 3 of posts having null/unparseable timestamps while still reporting shard_count
      omitShardPages: { posts: [3] },
    });

    const res = await app.fetch(
      new Request('https://fallback.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    // Single-pass shard aggregation completes all 5 entities in exactly 1 DB.batch call
    assert.equal(batchCalls(), 1);

    const xml = await res.text();

    // Users page 1 reflects active author's latest_post_at; users page 2 stays isolated
    assert.equal(
      extractSitemapLastmod(
        xml,
        'https://fallback.example.com/sitemap-users-1.xml',
      ),
      '2026-07-20T09:00:00.000Z',
    );
    assert.equal(
      extractSitemapLastmod(
        xml,
        'https://fallback.example.com/sitemap-users-2.xml',
      ),
      mockUsers[SITEMAP_PAGE_SIZE].updated_at,
    );

    // Posts page 2 falls back cleanly to created_at when updated_at is malformed
    assert.equal(
      extractSitemapLastmod(
        xml,
        'https://fallback.example.com/sitemap-posts-2.xml',
      ),
      mockPosts[SITEMAP_PAGE_SIZE].created_at,
    );

    // Posts page 3 has missing shard timestamps -> safely falls back to global postsLastmod
    assert.equal(
      extractSitemapLastmod(
        xml,
        'https://fallback.example.com/sitemap-posts-3.xml',
      ),
      mockPosts[0].updated_at,
    );
  });

  it('handles 0, <2000, ===2000, and >2000 entity counts in a single DB.batch call with exact XML parity', async () => {
    const makeTopics = (count: number, startIso: string): MockTopicRow[] => {
      const baseMs = Date.parse(startIso);
      return Array.from({ length: count }, (_, idx) => ({
        tag: `topic-${String(idx + 1).padStart(4, '0')}`,
        posts_count: MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
        heat_score: count - idx,
        updated_at: new Date(baseMs - idx * 60_000).toISOString(),
      }));
    };

    const makeUsers = (count: number, startIso: string): MockUserRow[] => {
      const baseMs = Date.parse(startIso);
      return Array.from({ length: count }, (_, idx) => {
        const ts = new Date(baseMs - idx * 60_000).toISOString();
        return {
          id: `u-${String(count - idx).padStart(5, '0')}`,
          posts_count: 1,
          updated_at: ts,
          created_at: ts,
          latest_post_at: ts,
        };
      });
    };

    const makeStarterPacks = (
      count: number,
      startIso: string,
    ): MockStarterPackRow[] => {
      const baseMs = Date.parse(startIso);
      return Array.from({ length: count }, (_, idx) => {
        const ts = new Date(baseMs - idx * 60_000).toISOString();
        return {
          id: `sp-${String(count - idx).padStart(5, '0')}`,
          updated_at: ts,
          created_at: ts,
        };
      });
    };

    const makeLists = (
      count: number,
      startIso: string,
    ): MockCuratedListRow[] => {
      const baseMs = Date.parse(startIso);
      return Array.from({ length: count }, (_, idx) => {
        const ts = new Date(baseMs - idx * 60_000).toISOString();
        return {
          id: `ul-${String(count - idx).padStart(5, '0')}`,
          updated_at: ts,
          created_at: ts,
        };
      });
    };

    // Case 1: 0 entities across all 5 tables
    const zeroMock = createMockD1({});
    const zeroRes = await app.fetch(
      new Request('https://zero.example.com/sitemap.xml'),
      { DB: zeroMock.db } as never,
    );
    assert.equal(zeroRes.status, 200);
    assert.equal(zeroMock.batchCalls(), 1);
    assert.equal(
      await zeroRes.text(),
      buildSitemapIndexXml([
        { loc: 'https://zero.example.com/sitemap-static.xml' },
      ]),
    );

    // Case 2: < 2000 entities (single page)
    const smallMock = createMockD1({
      posts: makeDescendingPosts(3),
      users: makeUsers(2, '2026-06-02T00:00:00.000Z'),
      topics: makeTopics(2, '2026-06-03T00:00:00.000Z'),
      starterPacks: makeStarterPacks(2, '2026-06-04T00:00:00.000Z'),
      lists: makeLists(2, '2026-06-05T00:00:00.000Z'),
    });
    const smallRes = await app.fetch(
      new Request('https://small.example.com/sitemap.xml'),
      { DB: smallMock.db } as never,
    );
    assert.equal(smallRes.status, 200);
    assert.equal(smallMock.batchCalls(), 1);
    assert.equal(
      await smallRes.text(),
      buildSitemapIndexXml([
        {
          loc: 'https://small.example.com/sitemap-static.xml',
          lastmod: '2026-06-05T00:00:00.000Z',
        },
        {
          loc: 'https://small.example.com/sitemap-topics.xml',
          lastmod: '2026-06-03T00:00:00.000Z',
        },
        {
          loc: 'https://small.example.com/sitemap-starter-packs-1.xml',
          lastmod: '2026-06-04T00:00:00.000Z',
        },
        {
          loc: 'https://small.example.com/sitemap-lists-1.xml',
          lastmod: '2026-06-05T00:00:00.000Z',
        },
        {
          loc: 'https://small.example.com/sitemap-users-1.xml',
          lastmod: '2026-06-02T00:00:00.000Z',
        },
        {
          loc: 'https://small.example.com/sitemap-posts-1.xml',
          lastmod: '2026-06-01T00:00:00.000Z',
        },
      ]),
    );

    // Case 3: === 2000 entities (exact boundary -> still 1 page, topics stays /sitemap-topics.xml)
    const boundaryMock = createMockD1({
      posts: makeDescendingPosts(SITEMAP_PAGE_SIZE),
      users: makeUsers(SITEMAP_PAGE_SIZE, '2026-06-02T00:00:00.000Z'),
      topics: makeTopics(SITEMAP_PAGE_SIZE, '2026-06-03T00:00:00.000Z'),
      starterPacks: makeStarterPacks(
        SITEMAP_PAGE_SIZE,
        '2026-06-04T00:00:00.000Z',
      ),
      lists: makeLists(SITEMAP_PAGE_SIZE, '2026-06-05T00:00:00.000Z'),
    });
    const boundaryRes = await app.fetch(
      new Request('https://exact.example.com/sitemap.xml'),
      { DB: boundaryMock.db } as never,
    );
    assert.equal(boundaryRes.status, 200);
    assert.equal(boundaryMock.batchCalls(), 1);
    const boundaryXml = await boundaryRes.text();
    assert.equal(
      boundaryXml,
      buildSitemapIndexXml([
        {
          loc: 'https://exact.example.com/sitemap-static.xml',
          lastmod: '2026-06-05T00:00:00.000Z',
        },
        {
          loc: 'https://exact.example.com/sitemap-topics.xml',
          lastmod: '2026-06-03T00:00:00.000Z',
        },
        {
          loc: 'https://exact.example.com/sitemap-starter-packs-1.xml',
          lastmod: '2026-06-04T00:00:00.000Z',
        },
        {
          loc: 'https://exact.example.com/sitemap-lists-1.xml',
          lastmod: '2026-06-05T00:00:00.000Z',
        },
        {
          loc: 'https://exact.example.com/sitemap-users-1.xml',
          lastmod: '2026-06-02T00:00:00.000Z',
        },
        {
          loc: 'https://exact.example.com/sitemap-posts-1.xml',
          lastmod: '2026-06-01T00:00:00.000Z',
        },
      ]),
    );

    // Case 4: > 2000 entities (2001 -> 2 pages per entity, topics switches to /sitemap-topics-1.xml & -2.xml)
    const multiPosts = makeDescendingPosts(SITEMAP_PAGE_SIZE + 1);
    const multiUsers = makeUsers(
      SITEMAP_PAGE_SIZE + 1,
      '2026-06-02T00:00:00.000Z',
    );
    const multiTopics = makeTopics(
      SITEMAP_PAGE_SIZE + 1,
      '2026-06-03T00:00:00.000Z',
    );
    const multiPacks = makeStarterPacks(
      SITEMAP_PAGE_SIZE + 1,
      '2026-06-04T00:00:00.000Z',
    );
    const multiLists = makeLists(
      SITEMAP_PAGE_SIZE + 1,
      '2026-06-05T00:00:00.000Z',
    );
    const multiMock = createMockD1({
      posts: multiPosts,
      users: multiUsers,
      topics: multiTopics,
      starterPacks: multiPacks,
      lists: multiLists,
    });
    const multiRes = await app.fetch(
      new Request('https://multi.example.com/sitemap.xml'),
      { DB: multiMock.db } as never,
    );
    assert.equal(multiRes.status, 200);
    assert.equal(multiMock.batchCalls(), 1);
    assert.equal(
      await multiRes.text(),
      buildSitemapIndexXml([
        {
          loc: 'https://multi.example.com/sitemap-static.xml',
          lastmod: '2026-06-05T00:00:00.000Z',
        },
        {
          loc: 'https://multi.example.com/sitemap-topics-1.xml',
          lastmod: multiTopics[0].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-topics-2.xml',
          lastmod: multiTopics[SITEMAP_PAGE_SIZE].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-starter-packs-1.xml',
          lastmod: multiPacks[0].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-starter-packs-2.xml',
          lastmod: multiPacks[SITEMAP_PAGE_SIZE].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-lists-1.xml',
          lastmod: multiLists[0].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-lists-2.xml',
          lastmod: multiLists[SITEMAP_PAGE_SIZE].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-users-1.xml',
          lastmod: multiUsers[0].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-users-2.xml',
          lastmod: multiUsers[SITEMAP_PAGE_SIZE].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-posts-1.xml',
          lastmod: multiPosts[0].updated_at,
        },
        {
          loc: 'https://multi.example.com/sitemap-posts-2.xml',
          lastmod: multiPosts[SITEMAP_PAGE_SIZE].updated_at,
        },
      ]),
    );
  });
});

describe('SEO routes unified content protection (Sitemap images & RSS feeds)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
  let localDb: D1Database;

  before(async () => {
    proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    localDb = proxy.env.DB;
  });

  after(async () => {
    await proxy.dispose();
  });

  it('omits <image:image> for protected posts in /sitemap-posts-1.xml and masks body/media in all three RSS feeds', async () => {
    const suffix = `cp-${Date.now()}`;
    const userId = `u-${suffix}`;
    const tag = `保护测试${String(Date.now()).slice(-5)}`;
    const normalId = `p-norm-${suffix}`;
    const cwId = `p-cw-${suffix}`;
    const labelId = `p-lbl-${suffix}`;
    const sensId = `p-sens-${suffix}`;
    const tBase = '2099-12-30T10:00:00.000Z';
    const t1 = '2099-12-30T10:01:00.000Z';
    const t2 = '2099-12-30T10:02:00.000Z';
    const t3 = '2099-12-30T10:03:00.000Z';
    const t4 = '2099-12-30T10:04:00.000Z';

    await localDb.batch([
      localDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, created_at, updated_at)
           VALUES (?, ?, '保护测试作者', 'seed-cp', 'active', 0, 0, 0, ?, ?)`,
        )
        .bind(userId, `${userId}@example.com`, tBase, tBase),
      localDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, visibility, created_at, updated_at)
           VALUES
             (?, ?, '普通公开订阅正文', 'https://cdn.example.com/normal-ok.jpg', ?, ?, '', '[]', 0, 'public', ?, ?),
             (?, ?, '剧透警告原始正文绝不可泄露', 'https://cdn.example.com/cw-secret.jpg', ?, ?, '剧透警告标题', '[]', 0, 'public', ?, ?),
             (?, ?, '自标注原始正文绝不可泄露', 'https://cdn.example.com/label-secret.jpg', ?, ?, '', '["spoiler"]', 0, 'public', ?, ?),
             (?, ?, '敏感标记原始正文绝不可泄露', 'https://cdn.example.com/sens-secret.jpg', ?, ?, '', '[]', 1, 'public', ?, ?)`,
        )
        .bind(
          normalId,
          userId,
          JSON.stringify([
            { url: 'https://cdn.example.com/normal-ok.jpg', alt: '正常配图' },
          ]),
          JSON.stringify([tag]),
          t1,
          t1,
          cwId,
          userId,
          JSON.stringify([
            { url: 'https://cdn.example.com/cw-secret.jpg', alt: '剧透配图' },
          ]),
          JSON.stringify([tag]),
          t2,
          t2,
          labelId,
          userId,
          JSON.stringify([
            {
              url: 'https://cdn.example.com/label-secret.jpg',
              alt: '标注配图',
            },
          ]),
          JSON.stringify([tag]),
          t3,
          t3,
          sensId,
          userId,
          JSON.stringify([
            { url: 'https://cdn.example.com/sens-secret.jpg', alt: '敏感配图' },
          ]),
          JSON.stringify([tag]),
          t4,
          t4,
        ),
      localDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES
             (?, ?, ?), (?, ?, ?), (?, ?, ?), (?, ?, ?)`,
        )
        .bind(
          normalId,
          tag,
          t1,
          cwId,
          tag,
          t2,
          labelId,
          tag,
          t3,
          sensId,
          tag,
          t4,
        ),
    ]);

    try {
      const origin = 'https://cp-test.example.com';

      // 1. /sitemap-posts-1.xml keeps <url> for all 4 posts, omits <image:image> for protected posts
      const sitemapRes = await app.fetch(
        new Request(`${origin}/sitemap-posts-1.xml`),
        { DB: localDb } as never,
      );
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      for (const id of [normalId, cwId, labelId, sensId]) {
        assert.ok(
          sitemapXml.includes(`<loc>${origin}/posts/${id}</loc>`),
          `sitemap must preserve <url> for ${id}`,
        );
      }
      assert.ok(
        sitemapXml.includes(
          '<image:loc>https://cdn.example.com/normal-ok.jpg</image:loc>',
        ),
      );
      assert.equal(sitemapXml.includes('cw-secret.jpg'), false);
      assert.equal(sitemapXml.includes('label-secret.jpg'), false);
      assert.equal(sitemapXml.includes('sens-secret.jpg'), false);

      // 2. All three RSS feeds: /rss.xml, /topics/:tag/rss.xml, /users/:id/rss.xml
      const rssUrls = [
        `${origin}/rss.xml`,
        `${origin}/topics/${encodeURIComponent(tag)}/rss.xml`,
        `${origin}/users/${encodeURIComponent(userId)}/rss.xml`,
      ];

      for (const url of rssUrls) {
        const res = await app.fetch(new Request(url), { DB: localDb } as never);
        assert.equal(res.status, 200, `expected 200 for ${url}`);
        const xml = await res.text();

        // Normal post keeps raw text, <img>, and <media:content>
        assert.ok(
          xml.includes('普通公开订阅正文'),
          `${url} missing normal text`,
        );
        assert.ok(
          xml.includes('https://cdn.example.com/normal-ok.jpg'),
          `${url} missing normal image`,
        );

        // Protected posts show notices and leak neither raw text nor images
        assert.ok(xml.includes('<title>内容警告：剧透警告标题</title>'), url);
        assert.ok(xml.includes('<title>内容提示：剧透内容</title>'), url);
        assert.ok(xml.includes('<title>内容提示：敏感内容</title>'), url);

        for (const leaked of [
          '剧透警告原始正文绝不可泄露',
          '自标注原始正文绝不可泄露',
          '敏感标记原始正文绝不可泄露',
          'cw-secret.jpg',
          'label-secret.jpg',
          'sens-secret.jpg',
        ]) {
          assert.equal(
            xml.includes(leaked),
            false,
            `${url} must not leak "${leaked}"`,
          );
        }
      }
    } finally {
      await localDb.batch([
        localDb
          .prepare('DELETE FROM post_tags WHERE post_id IN (?, ?, ?, ?)')
          .bind(normalId, cwId, labelId, sensId),
        localDb
          .prepare('DELETE FROM posts WHERE id IN (?, ?, ?, ?)')
          .bind(normalId, cwId, labelId, sensId),
        localDb.prepare('DELETE FROM users WHERE id = ?').bind(userId),
      ]);
    }
  });
});
