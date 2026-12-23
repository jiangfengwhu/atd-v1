import { type Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { USER_SESSION_COOKIE, USER_SESSION_VAULT_COOKIE } from '../lib/cookies';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

const DISCOVER_TOPICS_CACHE_CONTROL =
  'public, s-maxage=60, stale-while-revalidate=120';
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
  followers_count: number;
  posts_count: number;
}

interface StarterPackUserRow extends RecommendedUserRow {
  topic_posts_count?: number;
}

function mapStarterPackUser(u: StarterPackUserRow) {
  const isOfficial = Boolean(u.is_official);
  return {
    id: u.id,
    nickname: u.nickname,
    avatarSeed: u.avatar_seed,
    avatarUrl: u.avatar_url ?? '',
    bio: u.bio ?? '',
    isOfficial,
    ...(isOfficial ? { officialBadge: u.official_badge || '官方' } : {}),
    followersCount: Number(u.followers_count ?? 0),
    postsCount: Number(u.posts_count ?? 0),
    topicPostsCount: Number(u.topic_posts_count ?? 0),
    isFollowing: false,
  };
}

export const DISCOVER_RECOMMENDED_USERS_QUERIES = {
  guest: `SELECT
       u.id,
       u.nickname,
       u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
       COALESCE(oa.badge_label, '') AS official_badge,
       u.followers_count,
       u.posts_count
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     ORDER BY u.followers_count DESC, u.posts_count DESC, u.created_at DESC
     LIMIT ?`,
  authenticated: `SELECT
       u.id,
       u.nickname,
       u.avatar_seed,
       COALESCE(up.avatar_url, '') AS avatar_url,
       COALESCE(up.bio, '') AS bio,
       CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
       COALESCE(oa.badge_label, '') AS official_badge,
       u.followers_count,
       u.posts_count
     FROM users u
     LEFT JOIN user_follows uf2
       ON uf2.follower_id = ? AND uf2.following_id = u.id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id
     WHERE u.id != ?
       AND uf2.following_id IS NULL
     ORDER BY u.followers_count DESC, u.posts_count DESC, u.created_at DESC
     LIMIT ?`,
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

discoverRoutes.get('/topics', async (c) => {
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 6;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 12) {
    return c.json({ error: 'limit 参数需为 1 到 12 的整数' }, 400);
  }

  let topicStatRows: TopicAggregateRow[] = [];
  let trendFallbackRows: TrendTopicTagRow[] = [];

  try {
    const [topicStatsRes, trendFallbackRes] = await c.env.DB.batch([
      c.env.DB.prepare(DISCOVER_TOPICS_QUERIES.topicStats).bind(limit),
      c.env.DB.prepare(DISCOVER_TOPICS_QUERIES.trendFallback).bind(limit * 2),
    ]);
    topicStatRows = (topicStatsRes.results ?? []) as TopicAggregateRow[];
    trendFallbackRows = (trendFallbackRes.results ?? []) as TrendTopicTagRow[];
  } catch (err) {
    // Smoothly fall back if trend_topics table is not yet migrated in an isolated test
    console.warn('Failed to query trend_topics for discover fallback:', err);
    const fallbackRes = await c.env.DB.prepare(
      DISCOVER_TOPICS_QUERIES.topicStats,
    )
      .bind(limit)
      .all<TopicAggregateRow>();
    topicStatRows = fallbackRes.results ?? [];
  }

  const topics = topicStatRows.map((r) => ({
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

  c.header('Cache-Control', DISCOVER_TOPICS_CACHE_CONTROL);
  return c.json({ topics });
});

discoverRoutes.get('/recommended-users', async (c) => {
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 5;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 10) {
    return c.json({ error: 'limit 参数需为 1 到 10 的整数' }, 400);
  }

  const hasCookie = hasSessionCookies(c);
  const sessionUser = hasCookie ? await getSessionUser(c) : null;
  const viewerId = sessionUser?.id ?? '';

  const rows = viewerId
    ? await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated)
        .bind(viewerId, viewerId, limit)
        .all<RecommendedUserRow>()
    : await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.guest)
        .bind(limit)
        .all<RecommendedUserRow>();

  applySessionAwareCacheHeaders(c, !hasCookie && !sessionUser);
  return c.json({
    users: (rows.results ?? []).map((u) => {
      const isOfficial = Boolean(u.is_official);
      return {
        id: u.id,
        nickname: u.nickname,
        avatarSeed: u.avatar_seed,
        avatarUrl: u.avatar_url ?? '',
        bio: u.bio ?? '',
        isOfficial,
        ...(isOfficial ? { officialBadge: u.official_badge || '官方' } : {}),
        followersCount: Number(u.followers_count ?? 0),
        postsCount: Number(u.posts_count ?? 0),
        isFollowing: false,
      };
    }),
  });
});

export const DISCOVER_STARTER_PACK_QUERIES = {
  topicUsersGuest: `WITH recent_topic_posts AS (
    SELECT post_id
    FROM post_tags
    WHERE tag = ?
    ORDER BY post_created_at DESC, post_id ASC
    LIMIT ?
  )
  SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    u.followers_count,
    u.posts_count,
    COUNT(DISTINCT rtp.post_id) AS topic_posts_count
  FROM recent_topic_posts rtp
  JOIN posts p ON p.id = rtp.post_id
  JOIN users u ON u.id = p.author_id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  GROUP BY u.id
  ORDER BY u.followers_count DESC, topic_posts_count DESC, u.posts_count DESC, u.created_at DESC
  LIMIT ?`,
  topicUsersAuth: `WITH recent_topic_posts AS (
    SELECT post_id
    FROM post_tags
    WHERE tag = ?
    ORDER BY post_created_at DESC, post_id ASC
    LIMIT ?
  )
  SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    u.followers_count,
    u.posts_count,
    COUNT(DISTINCT rtp.post_id) AS topic_posts_count
  FROM recent_topic_posts rtp
  JOIN posts p ON p.id = rtp.post_id
  JOIN users u ON u.id = p.author_id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  LEFT JOIN user_follows uf
    ON uf.follower_id = ? AND uf.following_id = u.id
  WHERE u.id != ?
    AND uf.following_id IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks ub
      WHERE ub.blocker_id = ? AND ub.blocked_id = u.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks ub
      WHERE ub.blocker_id = u.id AND ub.blocked_id = ?
    )
  GROUP BY u.id
  ORDER BY u.followers_count DESC, topic_posts_count DESC, u.posts_count DESC, u.created_at DESC
  LIMIT ?`,
  fallbackUsersAuth: `SELECT
    u.id,
    u.nickname,
    u.avatar_seed,
    COALESCE(up.avatar_url, '') AS avatar_url,
    COALESCE(up.bio, '') AS bio,
    CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
    COALESCE(oa.badge_label, '') AS official_badge,
    u.followers_count,
    u.posts_count
  FROM users u
  LEFT JOIN user_follows uf2
    ON uf2.follower_id = ? AND uf2.following_id = u.id
  LEFT JOIN user_profiles up ON up.user_id = u.id
  LEFT JOIN official_accounts oa ON oa.user_id = u.id
  WHERE u.id != ?
    AND uf2.following_id IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks ub
      WHERE ub.blocker_id = ? AND ub.blocked_id = u.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks ub
      WHERE ub.blocker_id = u.id AND ub.blocked_id = ?
    )
  ORDER BY u.followers_count DESC, u.posts_count DESC, u.created_at DESC
  LIMIT ?`,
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
  const sessionUser = hasCookie ? await getSessionUser(c) : null;
  const viewerId = sessionUser?.id ?? '';
  const fallbackPoolLimit = Math.max(usersPerPack * 2, 16);

  const [topicsRes, fallbackUsersRes] = await c.env.DB.batch([
    c.env.DB.prepare(DISCOVER_TOPICS_QUERIES.topicStats).bind(limit),
    viewerId
      ? c.env.DB.prepare(DISCOVER_STARTER_PACK_QUERIES.fallbackUsersAuth).bind(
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
  ).map((u) => mapStarterPackUser(u));

  const packs: Array<{
    id: string;
    tag: string;
    title: string;
    description: string;
    postsCount: number;
    heatScore: number;
    users: ReturnType<typeof mapStarterPackUser>[];
  }> = [];

  if (topicRows.length > 0) {
    const topicUserResults = await c.env.DB.batch(
      topicRows.map((topic) =>
        viewerId
          ? c.env.DB.prepare(DISCOVER_STARTER_PACK_QUERIES.topicUsersAuth).bind(
              topic.tag,
              STARTER_PACK_TOPIC_POST_WINDOW,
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
      const packUsers = rawUsers.map((u) => mapStarterPackUser(u));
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
});
