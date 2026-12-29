import { type Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import {
  resolveTopicIndexabilityThresholds,
  type TopicIndexabilityThresholds,
} from '../../shared/topic-taxonomy';
import { USER_SESSION_COOKIE, USER_SESSION_VAULT_COOKIE } from '../lib/cookies';
import { TOPICS_INDEX_SEO_PAGE_SIZE } from '../lib/edge-seo';
import { withPublicApiCache } from '../lib/public-api-cache';
import {
  getIndexableTopicThresholdBindParams,
  INDEXABLE_TOPIC_STATS_FROM_WHERE,
} from '../lib/topic-indexability-sql';
import type { AppEnv } from '../types';
import { getSessionFollowedTags, getSessionUser } from './auth';

const DISCOVER_TOPICS_MAX_LIMIT = 12;
const DISCOVER_TOPICS_CACHE_TTL_SECONDS = 60;
const DISCOVER_TOPICS_CACHE_SWR_SECONDS = 120;
const DISCOVER_GUEST_CACHE_TTL_SECONDS = 30;
const DISCOVER_GUEST_CACHE_SWR_SECONDS = 60;

const DISCOVER_TOPICS_CACHE_CONTROL =
  'public, max-age=30, s-maxage=60, stale-while-revalidate=120';
const DISCOVER_GUEST_CACHE_CONTROL =
  'public, s-maxage=30, stale-while-revalidate=60';
const DISCOVER_PRIVATE_CACHE_CONTROL = 'private, no-store';

export const STARTER_PACK_TOPIC_POST_WINDOW = 200;

function hasSessionCookies(c: Context<AppEnv>): boolean {
  return Boolean(
    getCookie(c, USER_SESSION_COOKIE) ||
      getCookie(c, USER_SESSION_VAULT_COOKIE),
  );
}

function applySessionAwareCacheHeaders(
  c: Context<AppEnv>,
  isPublicGuest: boolean,
): void {
  c.header(
    'Cache-Control',
    isPublicGuest
      ? DISCOVER_GUEST_CACHE_CONTROL
      : DISCOVER_PRIVATE_CACHE_CONTROL,
  );
  c.header('Vary', 'Cookie');
}

const FALLBACK_TOPICS = [
  'AI工程',
  'Cloudflare',
  '前端架构',
  '开源工具',
  'TypeScript',
  '全栈开发',
  '大模型应用',
  '云原生',
  '系统设计',
  '性能优化',
  '开发效率',
  '技术趋势',
];

interface TopicAggregateRow {
  tag: string;
  posts_count: number;
  heat_score: number;
}

interface TrendTopicTagRow {
  normalized_tag: string;
}

interface RecommendedUserRow {
  id: string;
  nickname: string;
  avatar_seed: string;
  avatar_url: string;
  bio: string;
  is_official: number;
  official_badge: string;
  is_private?: number;
  followers_count: number;
  posts_count: number;
  has_requested_follow?: number;
  follows_you?: number;
}

interface StarterPackUserRow extends RecommendedUserRow {
  topic_posts_count?: number;
}

interface MappedRecommendedUser {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial: boolean;
  officialBadge?: string;
  isPrivate: boolean;
  followersCount: number;
  postsCount: number;
  isFollowing: boolean;
  hasRequestedFollow: boolean;
  followsYou: boolean;
}

interface MappedStarterPackUser extends MappedRecommendedUser {
  topicPostsCount: number;
}

function mapRecommendedUser(
  u: RecommendedUserRow,
  options?: { includeTopicPostsCount?: false },
): MappedRecommendedUser;
function mapRecommendedUser(
  u: StarterPackUserRow,
  options: { includeTopicPostsCount: true },
): MappedStarterPackUser;
function mapRecommendedUser(
  u: StarterPackUserRow,
  options?: { includeTopicPostsCount?: boolean },
): MappedRecommendedUser | MappedStarterPackUser {
  const isOfficial = Boolean(u.is_official);
  const base: MappedRecommendedUser = {
    id: u.id,
    nickname: u.nickname,
    avatarSeed: u.avatar_seed,
    avatarUrl: u.avatar_url ?? '',
    bio: u.bio ?? '',
    isOfficial,
    ...(isOfficial ? { officialBadge: u.official_badge || '官方' } : {}),
    isPrivate: Boolean(u.is_private),
    followersCount: Number(u.followers_count ?? 0),
    postsCount: Number(u.posts_count ?? 0),
    isFollowing: false,
    hasRequestedFollow: Boolean(u.has_requested_follow),
    followsYou: Boolean(u.follows_you),
  };

  if (options?.includeTopicPostsCount) {
    return {
      ...base,
      topicPostsCount: Number(u.topic_posts_count ?? 0),
    };
  }

  return base;
}

const RECOMMENDED_USER_SELECT_COLUMNS = `u.id,
       u.nickname,
       u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
       COALESCE(oa.badge_label, '') AS official_badge,
       COALESCE(u.is_private, 0) AS is_private,
       u.followers_count,
       u.posts_count`;

const RECOMMENDED_USER_AUTH_RELATION_SELECT_COLUMNS = `CASE WHEN fr.requester_id IS NOT NULL THEN 1 ELSE 0 END AS has_requested_follow,
       CASE WHEN uf_rev.follower_id IS NOT NULL THEN 1 ELSE 0 END AS follows_you`;

const RECOMMENDED_USER_PROFILE_JOINS = `LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id`;

const RECOMMENDED_USER_AUTH_FOLLOW_JOIN = `LEFT JOIN user_follows uf
       ON uf.follower_id = ? AND uf.following_id = u.id`;

const RECOMMENDED_USER_AUTH_BLOCK_JOINS = `LEFT JOIN user_blocks ub_out
       ON ub_out.blocker_id = ? AND ub_out.blocked_id = u.id
     LEFT JOIN user_blocks ub_in
       ON ub_in.blocker_id = u.id AND ub_in.blocked_id = ?`;

const RECOMMENDED_USER_AUTH_RELATION_JOINS = `LEFT JOIN follow_requests fr
       ON fr.requester_id = ? AND fr.target_id = u.id
     LEFT JOIN user_follows uf_rev
       ON uf_rev.follower_id = u.id AND uf_rev.following_id = ?`;

const RECOMMENDED_USER_AUTH_WHERE_CLAUSES = [
  'u.id != ?',
  'uf.following_id IS NULL',
  'ub_out.blocked_id IS NULL',
  'ub_in.blocker_id IS NULL',
];

const RECOMMENDED_USER_DEFAULT_ORDER_BY =
  'u.followers_count DESC, u.posts_count DESC, u.created_at DESC';

interface BuildRecommendedUsersQueryOptions {
  authenticated: boolean;
  cte?: string;
  extraSelect?: string[];
  fromClause?: string;
  whereClauses?: string[];
  groupBy?: string;
  orderBy?: string;
}

function buildRecommendedUsersQuery(
  options: BuildRecommendedUsersQueryOptions,
): string {
  const selectParts = [
    RECOMMENDED_USER_SELECT_COLUMNS,
    ...(options.authenticated
      ? [RECOMMENDED_USER_AUTH_RELATION_SELECT_COLUMNS]
      : []),
    ...(options.extraSelect ?? []),
  ];
  const joins = [
    ...(options.authenticated
      ? [
          RECOMMENDED_USER_AUTH_FOLLOW_JOIN,
          RECOMMENDED_USER_AUTH_BLOCK_JOINS,
          RECOMMENDED_USER_AUTH_RELATION_JOINS,
        ]
      : []),
    RECOMMENDED_USER_PROFILE_JOINS,
  ];
  const whereParts = [
    ...(options.whereClauses ?? []),
    ...(options.authenticated ? RECOMMENDED_USER_AUTH_WHERE_CLAUSES : []),
  ];

  const clauses = [
    ...(options.cte ? [options.cte] : []),
    `SELECT\n       ${selectParts.join(',\n       ')}`,
    options.fromClause ?? 'FROM users u',
    ...joins,
    ...(whereParts.length > 0
      ? [`WHERE ${whereParts.join('\n       AND ')}`]
      : []),
    ...(options.groupBy ? [`GROUP BY ${options.groupBy}`] : []),
    `ORDER BY ${options.orderBy ?? RECOMMENDED_USER_DEFAULT_ORDER_BY}`,
    'LIMIT ?',
  ];

  return clauses.join('\n     ');
}

export const DISCOVER_RECOMMENDED_USERS_QUERIES = {
  guest: buildRecommendedUsersQuery({
    authenticated: false,
    whereClauses: ['COALESCE(u.hide_from_logged_out, 0) = 0'],
  }),
  authenticated: buildRecommendedUsersQuery({ authenticated: true }),
} as const;

export const DISCOVER_TOPICS_QUERIES = {
  topicStats: `SELECT
       tag,
       posts_count,
       heat_score
     FROM topic_stats
     WHERE posts_count > 0
     ORDER BY heat_score DESC, posts_count DESC, tag ASC
     LIMIT ?`,
  trendFallback: `SELECT normalized_tag
     FROM trend_topics
     WHERE status != 'removed'
       AND normalized_tag != ''
     ORDER BY last_seen_at DESC, approx_traffic_num DESC
     LIMIT ?`,
} as const;

export const discoverRoutes = new Hono<AppEnv>();

interface BaseDiscoverTopic {
  tag: string;
  postsCount: number;
  heatScore: number;
}

async function loadBaseDiscoverTopics(
  db: AppEnv['Bindings']['DB'],
  limit: number,
): Promise<BaseDiscoverTopic[]> {
  const topicStatsRes = await db
    .prepare(DISCOVER_TOPICS_QUERIES.topicStats)
    .bind(limit)
    .all<TopicAggregateRow>();
  const topicStatRows = topicStatsRes.results ?? [];

  let trendFallbackRows: TrendTopicTagRow[] = [];
  if (topicStatRows.length < limit) {
    try {
      const trendFallbackRes = await db
        .prepare(DISCOVER_TOPICS_QUERIES.trendFallback)
        .bind(limit * 2)
        .all<TrendTopicTagRow>();
      trendFallbackRows = trendFallbackRes.results ?? [];
    } catch (err) {
      // Smoothly fall back if trend_topics table is not yet migrated in an isolated test
      console.warn('Failed to query trend_topics for discover fallback:', err);
    }
  }

  const topics: BaseDiscoverTopic[] = topicStatRows.map((r) => ({
    tag: r.tag,
    postsCount: Number(r.posts_count ?? 0),
    heatScore: Number(r.heat_score ?? 0),
  }));

  if (topics.length < limit) {
    const existingTags = new Set(topics.map((t) => t.tag));

    // Prefer recent active trend_topics tags before developer static fallbacks
    for (const row of trendFallbackRows) {
      if (topics.length >= limit) break;
      const trendTag = (row.normalized_tag || '').trim();
      if (!trendTag || existingTags.has(trendTag)) continue;
      existingTags.add(trendTag);
      topics.push({
        tag: trendTag,
        postsCount: 0,
        heatScore: 0,
      });
    }

    for (const fallbackTag of FALLBACK_TOPICS) {
      if (topics.length >= limit) break;
      if (!existingTags.has(fallbackTag)) {
        existingTags.add(fallbackTag);
        topics.push({
          tag: fallbackTag,
          postsCount: 0,
          heatScore: 0,
        });
      }
    }
  }

  return topics;
}

interface ParsedBaseTopicsCacheEntry {
  rawBody: string;
  topics: BaseDiscoverTopic[];
  guestJsonByLimit: Map<number, string>;
}

let parsedBaseTopicsCache: ParsedBaseTopicsCacheEntry | null = null;

function getCachedBaseTopicsResponse(c: Context<AppEnv>): Promise<Response> {
  return withPublicApiCache(
    c,
    {
      prefix: 'discover:topics',
      routePath: '/api/discover/topics',
      ttlSeconds: DISCOVER_TOPICS_CACHE_TTL_SECONDS,
      swrSeconds: DISCOVER_TOPICS_CACHE_SWR_SECONDS,
      cacheControl: DISCOVER_TOPICS_CACHE_CONTROL,
      vary: 'Cookie',
    },
    async () => {
      const topics = await loadBaseDiscoverTopics(
        c.env.DB,
        DISCOVER_TOPICS_MAX_LIMIT,
      );
      const rawBody = JSON.stringify({ topics });
      parsedBaseTopicsCache = {
        rawBody,
        topics,
        guestJsonByLimit: new Map([[DISCOVER_TOPICS_MAX_LIMIT, rawBody]]),
      };
      return new Response(rawBody, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': DISCOVER_TOPICS_CACHE_CONTROL,
          Vary: 'Cookie',
        },
      });
    },
  );
}

async function resolveBaseTopicsFromResponse(
  baseRes: Response,
): Promise<ParsedBaseTopicsCacheEntry> {
  const rawBody = await baseRes.text();
  if (parsedBaseTopicsCache && parsedBaseTopicsCache.rawBody === rawBody) {
    return parsedBaseTopicsCache;
  }
  const parsed = JSON.parse(rawBody) as {
    topics?: BaseDiscoverTopic[];
  };
  const topics = Array.isArray(parsed.topics) ? parsed.topics : [];
  const entry: ParsedBaseTopicsCacheEntry = {
    rawBody,
    topics,
    guestJsonByLimit: new Map([[DISCOVER_TOPICS_MAX_LIMIT, rawBody]]),
  };
  parsedBaseTopicsCache = entry;
  return entry;
}

discoverRoutes.get('/topics', async (c) => {
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 6;

  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > DISCOVER_TOPICS_MAX_LIMIT
  ) {
    return c.json({ error: 'limit 参数需为 1 到 12 的整数' }, 400);
  }

  const hasCookie = hasSessionCookies(c);
  if (!hasCookie) {
    const baseRes = await getCachedBaseTopicsResponse(c);
    if (limit === DISCOVER_TOPICS_MAX_LIMIT) {
      return baseRes;
    }
    const entry = await resolveBaseTopicsFromResponse(baseRes);
    let body = entry.guestJsonByLimit.get(limit);
    if (body === undefined) {
      body =
        entry.topics.length <= limit
          ? entry.rawBody
          : JSON.stringify({ topics: entry.topics.slice(0, limit) });
      entry.guestJsonByLimit.set(limit, body);
    }
    return new Response(body, {
      status: baseRes.status,
      headers: baseRes.headers,
    });
  }

  const [baseTopicsRes, sessionFollows] = await Promise.all([
    getCachedBaseTopicsResponse(c),
    getSessionFollowedTags(c),
  ]);
  const entry = await resolveBaseTopicsFromResponse(baseTopicsRes);
  const topics =
    entry.topics.length <= limit ? entry.topics : entry.topics.slice(0, limit);
  const followedLowerSet = sessionFollows.followedTagsLower;

  applySessionAwareCacheHeaders(c, false);
  return c.json({
    topics: topics.map((t) => ({
      ...t,
      isFollowing: followedLowerSet
        ? followedLowerSet.has(t.tag.toLowerCase())
        : false,
    })),
  });
});

interface TopicsDirectoryPayload {
  topics: BaseDiscoverTopic[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasPrev: boolean;
    hasNext: boolean;
  };
}

const MAX_PARSED_TOPICS_DIRECTORY_CACHE_ENTRIES = 16;
const parsedTopicsDirectoryCache = new Map<string, TopicsDirectoryPayload>();

function rememberParsedTopicsDirectory(
  rawBody: string,
  payload: TopicsDirectoryPayload,
): void {
  if (parsedTopicsDirectoryCache.has(rawBody)) {
    parsedTopicsDirectoryCache.delete(rawBody);
  } else if (
    parsedTopicsDirectoryCache.size >= MAX_PARSED_TOPICS_DIRECTORY_CACHE_ENTRIES
  ) {
    const oldestKey = parsedTopicsDirectoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      parsedTopicsDirectoryCache.delete(oldestKey);
    }
  }
  parsedTopicsDirectoryCache.set(rawBody, payload);
}

async function resolveTopicsDirectoryFromResponse(
  baseRes: Response,
): Promise<TopicsDirectoryPayload> {
  const rawBody = await baseRes.text();
  const cached = parsedTopicsDirectoryCache.get(rawBody);
  if (cached) {
    return cached;
  }
  const parsed = JSON.parse(rawBody) as TopicsDirectoryPayload;
  rememberParsedTopicsDirectory(rawBody, parsed);
  return parsed;
}

function getCachedTopicsDirectoryResponse(
  c: Context<AppEnv>,
  page: number,
  limit: number,
  thresholds: TopicIndexabilityThresholds,
): Promise<Response> {
  const thresholdParams = getIndexableTopicThresholdBindParams(thresholds);
  return withPublicApiCache(
    c,
    {
      prefix: 'discover:topics-directory',
      routePath: '/api/discover/topics/directory',
      queryParams: {
        page,
        limit,
        minPosts: thresholds.pillarMinPosts,
        minNonPillarPosts: thresholds.nonPillarMinPosts,
      },
      ttlSeconds: DISCOVER_TOPICS_CACHE_TTL_SECONDS,
      swrSeconds: DISCOVER_TOPICS_CACHE_SWR_SECONDS,
      cacheControl: DISCOVER_TOPICS_CACHE_CONTROL,
      vary: 'Cookie',
    },
    async () => {
      const offset = (page - 1) * limit;
      const [countRes, rowsRes] = await c.env.DB.batch([
        c.env.DB.prepare(
          `SELECT COUNT(*) AS cnt
           ${INDEXABLE_TOPIC_STATS_FROM_WHERE}`,
        ).bind(...thresholdParams),
        c.env.DB.prepare(
          `SELECT ts.tag, ts.posts_count, ts.heat_score
           ${INDEXABLE_TOPIC_STATS_FROM_WHERE}
           ORDER BY ts.heat_score DESC, ts.posts_count DESC, ts.tag ASC
           LIMIT ? OFFSET ?`,
        ).bind(...thresholdParams, limit, offset),
      ]);

      const total = Number(
        (countRes?.results?.[0] as { cnt?: number } | undefined)?.cnt ?? 0,
      );
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const isOutOfRange = page > 1 && page > totalPages;
      const rows = isOutOfRange
        ? []
        : ((rowsRes?.results ?? []) as TopicAggregateRow[]);
      const topics: BaseDiscoverTopic[] = rows.map((r) => ({
        tag: r.tag,
        postsCount: Number(r.posts_count ?? 0),
        heatScore: Number(r.heat_score ?? 0),
      }));

      const payload: TopicsDirectoryPayload = {
        topics,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasPrev: !isOutOfRange && page > 1,
          hasNext: !isOutOfRange && page < totalPages,
        },
      };

      const rawBody = JSON.stringify(payload);
      rememberParsedTopicsDirectory(rawBody, payload);

      return new Response(rawBody, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': DISCOVER_TOPICS_CACHE_CONTROL,
          Vary: 'Cookie',
        },
      });
    },
  );
}

discoverRoutes.get('/topics/directory', async (c) => {
  const pageRaw = c.req.query('page');
  const limitRaw = c.req.query('limit');
  const page = pageRaw !== undefined ? Number(pageRaw) : 1;
  const limit =
    limitRaw !== undefined ? Number(limitRaw) : TOPICS_INDEX_SEO_PAGE_SIZE;

  if (pageRaw === '' || !Number.isSafeInteger(page) || page < 1) {
    return c.json({ error: 'page 参数需为大于等于 1 的整数' }, 400);
  }
  if (
    limitRaw === '' ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    return c.json({ error: 'limit 参数需为 1 到 50 的整数' }, 400);
  }

  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: c.env.MIN_INDEXABLE_TOPIC_POSTS,
    minIndexableNonPillarTopicPosts: c.env.MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  });
  const hasCookie = hasSessionCookies(c);
  if (!hasCookie) {
    return getCachedTopicsDirectoryResponse(c, page, limit, topicThresholds);
  }

  const [baseRes, sessionFollows] = await Promise.all([
    getCachedTopicsDirectoryResponse(c, page, limit, topicThresholds),
    getSessionFollowedTags(c),
  ]);
  const baseData = await resolveTopicsDirectoryFromResponse(baseRes);
  const topics = Array.isArray(baseData.topics) ? baseData.topics : [];
  const followedLowerSet = sessionFollows.followedTagsLower;

  applySessionAwareCacheHeaders(c, false);
  return c.json({
    topics: topics.map((t) => ({
      ...t,
      isFollowing: followedLowerSet
        ? followedLowerSet.has(t.tag.toLowerCase())
        : false,
    })),
    pagination: baseData.pagination,
  });
});

discoverRoutes.get('/recommended-users', async (c) => {
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 5;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 10) {
    return c.json({ error: 'limit 参数需为 1 到 10 的整数' }, 400);
  }

  const hasCookie = hasSessionCookies(c);
  if (!hasCookie) {
    return withPublicApiCache(
      c,
      {
        prefix: 'discover:recommended-users',
        routePath: '/api/discover/recommended-users',
        queryParams: { limit },
        ttlSeconds: DISCOVER_GUEST_CACHE_TTL_SECONDS,
        swrSeconds: DISCOVER_GUEST_CACHE_SWR_SECONDS,
        cacheControl: DISCOVER_GUEST_CACHE_CONTROL,
        vary: 'Cookie',
      },
      async () => {
        const rows = await c.env.DB.prepare(
          DISCOVER_RECOMMENDED_USERS_QUERIES.guest,
        )
          .bind(limit)
          .all<RecommendedUserRow>();

        applySessionAwareCacheHeaders(c, true);
        return c.json({
          users: (rows.results ?? []).map((u) => mapRecommendedUser(u)),
        });
      },
    );
  }

  const sessionUser = await getSessionUser(c);
  const viewerId = sessionUser?.id ?? '';

  const rows = viewerId
    ? await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated)
        .bind(viewerId, viewerId, viewerId, viewerId, viewerId, viewerId, limit)
        .all<RecommendedUserRow>()
    : await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.guest)
        .bind(limit)
        .all<RecommendedUserRow>();

  applySessionAwareCacheHeaders(c, false);
  return c.json({
    users: (rows.results ?? []).map((u) => mapRecommendedUser(u)),
  });
});

const STARTER_PACK_RECENT_TOPIC_POSTS_CTE = `WITH recent_topic_posts AS (
       SELECT post_id
       FROM post_tags
       WHERE tag = ?
       ORDER BY post_created_at DESC, post_id ASC
       LIMIT ?
     )`;

const STARTER_PACK_TOPIC_FROM_CLAUSE = `FROM recent_topic_posts rtp
     JOIN posts p ON p.id = rtp.post_id
     JOIN users u ON u.id = p.author_id`;

const STARTER_PACK_TOPIC_ORDER_BY =
  'u.followers_count DESC, topic_posts_count DESC, u.posts_count DESC, u.created_at DESC';

export const DISCOVER_STARTER_PACK_QUERIES = {
  topicUsersGuest: buildRecommendedUsersQuery({
    authenticated: false,
    cte: STARTER_PACK_RECENT_TOPIC_POSTS_CTE,
    extraSelect: ['COUNT(DISTINCT rtp.post_id) AS topic_posts_count'],
    fromClause: STARTER_PACK_TOPIC_FROM_CLAUSE,
    whereClauses: ['COALESCE(u.hide_from_logged_out, 0) = 0'],
    groupBy: 'u.id',
    orderBy: STARTER_PACK_TOPIC_ORDER_BY,
  }),
  topicUsersAuth: buildRecommendedUsersQuery({
    authenticated: true,
    cte: STARTER_PACK_RECENT_TOPIC_POSTS_CTE,
    extraSelect: ['COUNT(DISTINCT rtp.post_id) AS topic_posts_count'],
    fromClause: STARTER_PACK_TOPIC_FROM_CLAUSE,
    groupBy: 'u.id',
    orderBy: STARTER_PACK_TOPIC_ORDER_BY,
  }),
  fallbackUsersAuth: DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated,
} as const;

discoverRoutes.get('/starter-packs', async (c) => {
  const limitRaw = c.req.query('limit');
  const usersPerPackRaw = c.req.query('usersPerPack');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 4;
  const usersPerPack =
    usersPerPackRaw !== undefined ? Number(usersPerPackRaw) : 6;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 8) {
    return c.json({ error: 'limit 参数需为 1 到 8 的整数' }, 400);
  }
  if (
    usersPerPackRaw === '' ||
    !Number.isInteger(usersPerPack) ||
    usersPerPack < 1 ||
    usersPerPack > 10
  ) {
    return c.json({ error: 'usersPerPack 参数需为 1 到 10 的整数' }, 400);
  }

  const hasCookie = hasSessionCookies(c);
  const loadStarterPacks = async (): Promise<Response> => {
    const sessionUser = hasCookie ? await getSessionUser(c) : null;
    const viewerId = sessionUser?.id ?? '';
    const fallbackPoolLimit = Math.max(usersPerPack * 2, 16);

    const [topicsRes, fallbackUsersRes] = await c.env.DB.batch([
      c.env.DB.prepare(DISCOVER_TOPICS_QUERIES.topicStats).bind(limit),
      viewerId
        ? c.env.DB.prepare(
            DISCOVER_STARTER_PACK_QUERIES.fallbackUsersAuth,
          ).bind(
            viewerId,
            viewerId,
            viewerId,
            viewerId,
            viewerId,
            viewerId,
            fallbackPoolLimit,
          )
        : c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.guest).bind(
            fallbackPoolLimit,
          ),
    ]);

    const topicRows = (topicsRes.results ?? []) as TopicAggregateRow[];
    const fallbackUsers = (
      (fallbackUsersRes.results ?? []) as RecommendedUserRow[]
    ).map((u) => mapRecommendedUser(u, { includeTopicPostsCount: true }));

    const packs: Array<{
      id: string;
      tag: string;
      title: string;
      description: string;
      postsCount: number;
      heatScore: number;
      users: MappedStarterPackUser[];
    }> = [];

    if (topicRows.length > 0) {
      const topicUserResults = await c.env.DB.batch(
        topicRows.map((topic) =>
          viewerId
            ? c.env.DB.prepare(
                DISCOVER_STARTER_PACK_QUERIES.topicUsersAuth,
              ).bind(
                topic.tag,
                STARTER_PACK_TOPIC_POST_WINDOW,
                viewerId,
                viewerId,
                viewerId,
                viewerId,
                viewerId,
                viewerId,
                usersPerPack,
              )
            : c.env.DB.prepare(
                DISCOVER_STARTER_PACK_QUERIES.topicUsersGuest,
              ).bind(topic.tag, STARTER_PACK_TOPIC_POST_WINDOW, usersPerPack),
        ),
      );

      for (let i = 0; i < topicRows.length; i += 1) {
        const topic = topicRows[i];
        const rawUsers = (topicUserResults[i]?.results ??
          []) as StarterPackUserRow[];
        const packUsers = rawUsers.map((u) =>
          mapRecommendedUser(u, { includeTopicPostsCount: true }),
        );
        const seenIds = new Set(packUsers.map((u) => u.id));

        if (packUsers.length < usersPerPack) {
          for (const fallback of fallbackUsers) {
            if (packUsers.length >= usersPerPack) break;
            if (seenIds.has(fallback.id)) continue;
            seenIds.add(fallback.id);
            packUsers.push(fallback);
          }
        }

        if (packUsers.length > 0) {
          const postsCount = Number(topic.posts_count ?? 0);
          packs.push({
            id: `topic:${topic.tag}`,
            tag: topic.tag,
            title: `#${topic.tag} 热门创作者`,
            description: `${postsCount} 篇话题动态 · 精选 ${packUsers.length} 位活跃创作者`,
            postsCount,
            heatScore: Number(topic.heat_score ?? 0),
            users: packUsers,
          });
        }
      }
    } else if (fallbackUsers.length > 0) {
      const featuredUsers = fallbackUsers.slice(0, usersPerPack);
      packs.push({
        id: 'featured',
        tag: '社区精选',
        title: '社区活跃创作者入门包',
        description: `精选 ${featuredUsers.length} 位高活跃度创作者，一键填充关注时间线`,
        postsCount: 0,
        heatScore: 0,
        users: featuredUsers,
      });
    }

    applySessionAwareCacheHeaders(c, !hasCookie && !sessionUser);
    return c.json({ packs });
  };

  if (!hasCookie) {
    return withPublicApiCache(
      c,
      {
        prefix: 'discover:starter-packs',
        routePath: '/api/discover/starter-packs',
        queryParams: { limit, usersPerPack },
        ttlSeconds: DISCOVER_GUEST_CACHE_TTL_SECONDS,
        swrSeconds: DISCOVER_GUEST_CACHE_SWR_SECONDS,
        cacheControl: DISCOVER_GUEST_CACHE_CONTROL,
        vary: 'Cookie',
      },
      loadStarterPacks,
    );
  }

  return loadStarterPacks();
});
