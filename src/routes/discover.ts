import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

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

export const discoverRoutes = new Hono<AppEnv>();

discoverRoutes.get('/topics', async (c) => {
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 6;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 12) {
    return c.json({ error: 'limit 参数需为 1 到 12 的整数' }, 400);
  }

  const rows = await c.env.DB.prepare(
    `SELECT
       tag,
       posts_count,
       heat_score
     FROM topic_stats
     WHERE posts_count > 0
     ORDER BY heat_score DESC, posts_count DESC, tag ASC
     LIMIT ?`,
  )
    .bind(limit)
    .all<TopicAggregateRow>();

  const topics = (rows.results ?? []).map((r) => ({
    tag: r.tag,
    postsCount: Number(r.posts_count ?? 0),
    heatScore: Number(r.heat_score ?? 0),
  }));

  if (topics.length < limit) {
    const existingTags = new Set(topics.map((t) => t.tag));

    // Prefer recent active trend_topics tags before developer static fallbacks
    try {
      const trendRows = await c.env.DB.prepare(
        `SELECT normalized_tag
         FROM trend_topics
         WHERE status != 'removed'
           AND normalized_tag != ''
         ORDER BY last_seen_at DESC, approx_traffic_num DESC
         LIMIT ?`,
      )
        .bind(limit * 2)
        .all<TrendTopicTagRow>();

      for (const row of trendRows.results ?? []) {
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
    } catch (err) {
      // Smoothly fall back if trend_topics table is not yet migrated in an isolated test
      console.warn('Failed to query trend_topics for discover fallback:', err);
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

  return c.json({ topics });
});

discoverRoutes.get('/recommended-users', async (c) => {
  const limitRaw = c.req.query('limit');
  const limit = limitRaw !== undefined ? Number(limitRaw) : 5;

  if (limitRaw === '' || !Number.isInteger(limit) || limit < 1 || limit > 10) {
    return c.json({ error: 'limit 参数需为 1 到 10 的整数' }, 400);
  }

  const sessionUser = await getSessionUser(c.env.DB, c.req.header('cookie'));
  const viewerId = sessionUser?.id ?? '';

  const rows = viewerId
    ? await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated)
        .bind(viewerId, viewerId, limit)
        .all<RecommendedUserRow>()
    : await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.guest)
        .bind(limit)
        .all<RecommendedUserRow>();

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
