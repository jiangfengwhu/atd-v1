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
  followersCount: number;
  postsCount: number;
  isFollowing: boolean;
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
    followersCount: Number(u.followers_count ?? 0),
    postsCount: Number(u.posts_count ?? 0),
    isFollowing: false,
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
       u.followers_count,
       u.posts_count`;

const RECOMMENDED_USER_PROFILE_JOINS = `LEFT JOIN user_profiles up ON up.user_id = u.id
     LEFT JOIN official_accounts oa ON oa.user_id = u.id`;

const RECOMMENDED_USER_AUTH_FOLLOW_JOIN = `LEFT JOIN user_follows uf
       ON uf.follower_id = ? AND uf.following_id = u.id`;

const RECOMMENDED_USER_AUTH_BLOCK_JOINS = `LEFT JOIN user_blocks ub_out
       ON ub_out.blocker_id = ? AND ub_out.blocked_id = u.id
     LEFT JOIN user_blocks ub_in
       ON ub_in.blocker_id = u.id AND ub_in.blocked_id = ?`;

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
    ...(options.extraSelect ?? []),
  ];
  const joins = [
    ...(options.authenticated
      ? [RECOMMENDED_USER_AUTH_FOLLOW_JOIN, RECOMMENDED_USER_AUTH_BLOCK_JOINS]
      : []),
    RECOMMENDED_USER_PROFILE_JOINS,
  ];
  const whereParts = [
    ...(options.whereClauses ?? []),
    ...(options.authenticated ? RECOMMENDED_USER_AUTH_WHERE_CLAUSES : []),
  ];

  const clauses = [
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
  guest: buildRecommendedUsersQuery({ authenticated: false }),
  authenticated: buildRecommendedUsersQuery({ authenticated: true }),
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

  const sessionUser = await getSessionUser(c);
  const viewerId = sessionUser?.id ?? '';

  const rows = viewerId
    ? await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated)
        .bind(viewerId, viewerId, viewerId, viewerId, limit)
        .all<RecommendedUserRow>()
    : await c.env.DB.prepare(DISCOVER_RECOMMENDED_USERS_QUERIES.guest)
        .bind(limit)
        .all<RecommendedUserRow>();

  return c.json({
    users: (rows.results ?? []).map((u) => mapRecommendedUser(u)),
  });
});

const STARTER_PACK_TOPIC_FROM_CLAUSE = `FROM post_tags pt
     JOIN posts p ON p.id = pt.post_id
     JOIN users u ON u.id = p.author_id`;

const STARTER_PACK_TOPIC_ORDER_BY =
  'u.followers_count DESC, topic_posts_count DESC, u.posts_count DESC, u.created_at DESC';

const STARTER_PACK_TOPIC_USERS_GUEST_SQL = buildRecommendedUsersQuery({
  authenticated: false,
  extraSelect: ['COUNT(DISTINCT pt.post_id) AS topic_posts_count'],
  fromClause: STARTER_PACK_TOPIC_FROM_CLAUSE,
  whereClauses: ['pt.tag = ?'],
  groupBy: 'u.id',
  orderBy: STARTER_PACK_TOPIC_ORDER_BY,
});

const STARTER_PACK_TOPIC_USERS_AUTH_SQL = buildRecommendedUsersQuery({
  authenticated: true,
  extraSelect: ['COUNT(DISTINCT pt.post_id) AS topic_posts_count'],
  fromClause: STARTER_PACK_TOPIC_FROM_CLAUSE,
  whereClauses: ['pt.tag = ?'],
  groupBy: 'u.id',
  orderBy: STARTER_PACK_TOPIC_ORDER_BY,
});

const STARTER_PACK_FALLBACK_USERS_AUTH_SQL =
  DISCOVER_RECOMMENDED_USERS_QUERIES.authenticated;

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

  const sessionUser = await getSessionUser(c);
  const viewerId = sessionUser?.id ?? '';
  const fallbackPoolLimit = Math.max(usersPerPack * 2, 16);

  const [topicsRes, fallbackUsersRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT tag, posts_count, heat_score
       FROM topic_stats
       WHERE posts_count > 0
       ORDER BY heat_score DESC, posts_count DESC, tag ASC
       LIMIT ?`,
    ).bind(limit),
    viewerId
      ? c.env.DB.prepare(STARTER_PACK_FALLBACK_USERS_AUTH_SQL).bind(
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
          ? c.env.DB.prepare(STARTER_PACK_TOPIC_USERS_AUTH_SQL).bind(
              viewerId,
              viewerId,
              viewerId,
              topic.tag,
              viewerId,
              usersPerPack,
            )
          : c.env.DB.prepare(STARTER_PACK_TOPIC_USERS_GUEST_SQL).bind(
              topic.tag,
              usersPerPack,
            ),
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

  return c.json({ packs });
});
