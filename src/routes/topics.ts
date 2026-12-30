import { Hono } from 'hono';
import {
  getLowerTopicIndexabilityThreshold,
  resolveCanonicalTopicTag,
  resolveTopicIndexabilityThresholds,
} from '../../shared/topic-taxonomy';
import { buildRemoveHomePinnedTabStatement } from '../lib/home-pinned-tabs';
import { withPublicApiCache } from '../lib/public-api-cache';
import {
  buildRelatedTopicsStatement,
  DEFAULT_RELATED_TOPICS_LIMIT,
  filterIndexableRelatedTopics,
  MAX_FOLLOWED_TOPICS,
  MAX_RELATED_TOPICS_LIMIT,
  mapRelatedTopicRows,
  normalizeTopicTag,
  RELATED_TOPICS_SQL,
  type RelatedTopicRow,
  resolveRelatedTopicsCandidateLimit,
} from '../lib/topics';
import type { AppEnv } from '../types';
import { getSessionUser } from './auth';

const RELATED_TOPICS_CACHE_TTL_SECONDS = 60;
const RELATED_TOPICS_CACHE_SWR_SECONDS = 120;
const RELATED_TOPICS_CACHE_CONTROL =
  'public, max-age=60, s-maxage=120, stale-while-revalidate=300';

interface FollowedTopicRow {
  tag: string;
  created_at: string;
  posts_count: number | null;
  heat_score: number | null;
}

export const TOPIC_QUERIES = {
  canonicalLookup: `SELECT tag, posts_count, heat_score
       FROM topic_stats
       WHERE LOWER(tag) = LOWER(?)
       ORDER BY CASE WHEN tag = ? THEN 0 ELSE 1 END, posts_count DESC
       LIMIT 1`,
  relatedTopics: RELATED_TOPICS_SQL,
} as const;

export const topicRoutes = new Hono<AppEnv>();

topicRoutes.get('/:tag/related', async (c) => {
  const rawTag = c.req.param('tag');
  let decodedTag = rawTag;
  try {
    decodedTag = decodeURIComponent(rawTag);
  } catch {
    decodedTag = rawTag;
  }

  const normalizedTag = normalizeTopicTag(decodedTag);
  if (!normalizedTag) {
    return c.json({ error: '话题标签格式无效' }, 400);
  }

  const limitRaw = c.req.query('limit');
  const limit =
    limitRaw !== undefined ? Number(limitRaw) : DEFAULT_RELATED_TOPICS_LIMIT;
  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_RELATED_TOPICS_LIMIT
  ) {
    return c.json(
      { error: `limit 参数需为 1 到 ${MAX_RELATED_TOPICS_LIMIT} 的整数` },
      400,
    );
  }

  const taxonomyTag = resolveCanonicalTopicTag(normalizedTag);
  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: c.env.MIN_INDEXABLE_TOPIC_POSTS,
    minIndexableNonPillarTopicPosts: c.env.MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  });
  const lowerThreshold = getLowerTopicIndexabilityThreshold(topicThresholds);

  return withPublicApiCache(
    c,
    {
      prefix: 'topics:related',
      routePath: `/api/topics/${encodeURIComponent(taxonomyTag)}/related`,
      queryParams: {
        limit,
        minPosts: topicThresholds.pillarMinPosts,
        minNonPillarPosts: topicThresholds.nonPillarMinPosts,
      },
      ttlSeconds: RELATED_TOPICS_CACHE_TTL_SECONDS,
      swrSeconds: RELATED_TOPICS_CACHE_SWR_SECONDS,
      cacheControl: RELATED_TOPICS_CACHE_CONTROL,
    },
    async () => {
      const canonicalRow = await c.env.DB.prepare(TOPIC_QUERIES.canonicalLookup)
        .bind(taxonomyTag, taxonomyTag)
        .first<{ tag: string }>();
      const canonicalTag = canonicalRow?.tag || taxonomyTag;

      const candidateLimit = resolveRelatedTopicsCandidateLimit(limit);
      const relatedRes = await buildRelatedTopicsStatement(
        c.env.DB,
        canonicalTag,
        lowerThreshold,
        candidateLimit,
        undefined,
        candidateLimit,
      ).all<RelatedTopicRow>();

      const topics = filterIndexableRelatedTopics(
        mapRelatedTopicRows(relatedRes.results ?? []),
        topicThresholds,
        limit,
      );

      return new Response(
        JSON.stringify({
          tag: canonicalTag,
          topics,
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': RELATED_TOPICS_CACHE_CONTROL,
          },
        },
      );
    },
  );
});

topicRoutes.get('/following', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const limitRaw = c.req.query('limit');
  const offsetRaw = c.req.query('offset');
  const limit = limitRaw !== undefined ? Number(limitRaw) : MAX_FOLLOWED_TOPICS;
  const offset = offsetRaw !== undefined ? Number(offsetRaw) : 0;

  if (
    limitRaw === '' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_FOLLOWED_TOPICS
  ) {
    return c.json(
      { error: `limit 参数需为 1 到 ${MAX_FOLLOWED_TOPICS} 的整数` },
      400,
    );
  }
  if (offsetRaw === '' || !Number.isInteger(offset) || offset < 0) {
    return c.json({ error: 'offset 参数需为非负整数' }, 400);
  }

  const [listRes, countRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT
         uft.tag,
         uft.created_at,
         COALESCE(ts.posts_count, 0) AS posts_count,
         COALESCE(ts.heat_score, 0) AS heat_score
       FROM user_followed_tags uft
       LEFT JOIN topic_stats ts ON ts.tag = uft.tag
       WHERE uft.user_id = ?
       ORDER BY uft.created_at DESC, uft.tag ASC
       LIMIT ? OFFSET ?`,
    ).bind(user.id, limit, offset),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS total FROM user_followed_tags WHERE user_id = ?',
    ).bind(user.id),
  ]);

  const rows = (listRes.results ?? []) as FollowedTopicRow[];
  const totalRow = (countRes.results?.[0] as { total: number } | undefined) ?? {
    total: 0,
  };

  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
  return c.json({
    topics: rows.map((row) => ({
      tag: row.tag,
      postsCount: Number(row.posts_count ?? 0),
      heatScore: Number(row.heat_score ?? 0),
      followedAt: row.created_at,
      isFollowing: true as const,
    })),
    total: Number(totalRow.total ?? 0),
    maxLimit: MAX_FOLLOWED_TOPICS,
  });
});

topicRoutes.post('/:tag/follow', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawTag = c.req.param('tag');
  let decodedTag = rawTag;
  try {
    decodedTag = decodeURIComponent(rawTag);
  } catch {
    decodedTag = rawTag;
  }

  const normalizedTag = normalizeTopicTag(decodedTag);
  if (!normalizedTag) {
    return c.json({ error: '话题标签格式无效' }, 400);
  }

  const [existingRes, countRes, canonicalRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT uft.tag, uft.created_at, COALESCE(ts.posts_count, 0) AS posts_count, COALESCE(ts.heat_score, 0) AS heat_score
       FROM user_followed_tags uft
       LEFT JOIN topic_stats ts ON ts.tag = uft.tag
       WHERE uft.user_id = ? AND (uft.tag = ? OR LOWER(uft.tag) = LOWER(?))
       LIMIT 1`,
    ).bind(user.id, normalizedTag, normalizedTag),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS total FROM user_followed_tags WHERE user_id = ?',
    ).bind(user.id),
    c.env.DB.prepare(TOPIC_QUERIES.canonicalLookup).bind(
      normalizedTag,
      normalizedTag,
    ),
  ]);

  const existing = (existingRes.results?.[0] ??
    null) as FollowedTopicRow | null;
  const currentTotal = Number(
    (countRes.results?.[0] as { total: number } | undefined)?.total ?? 0,
  );

  if (existing) {
    return c.json({
      ok: true,
      tag: existing.tag,
      following: true,
      alreadyFollowing: true,
      postsCount: Number(existing.posts_count ?? 0),
      heatScore: Number(existing.heat_score ?? 0),
      followedAt: existing.created_at,
      followedCount: currentTotal,
    });
  }

  if (currentTotal >= MAX_FOLLOWED_TOPICS) {
    return c.json(
      {
        error: `最多只能关注 ${MAX_FOLLOWED_TOPICS} 个话题，请先取消部分已关注话题`,
      },
      400,
    );
  }

  const canonicalRow = (canonicalRes.results?.[0] ?? null) as {
    tag: string;
    posts_count: number;
    heat_score: number;
  } | null;
  const canonicalTag = canonicalRow?.tag || normalizedTag;
  const nowIso = new Date().toISOString();

  const [, updatedCountRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO user_followed_tags (user_id, tag, created_at)
       VALUES (?, ?, ?)`,
    ).bind(user.id, canonicalTag, nowIso),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS total FROM user_followed_tags WHERE user_id = ?',
    ).bind(user.id),
  ]);

  const updatedCountRow = (updatedCountRes.results?.[0] ?? null) as {
    total: number;
  } | null;

  return c.json({
    ok: true,
    tag: canonicalTag,
    following: true,
    alreadyFollowing: false,
    postsCount: Number(canonicalRow?.posts_count ?? 0),
    heatScore: Number(canonicalRow?.heat_score ?? 0),
    followedAt: nowIso,
    followedCount: Number(updatedCountRow?.total ?? currentTotal + 1),
  });
});

topicRoutes.delete('/:tag/follow', async (c) => {
  const user = await getSessionUser(c);
  if (!user) {
    return c.json({ error: '请先登录' }, 401);
  }

  const rawTag = c.req.param('tag');
  let decodedTag = rawTag;
  try {
    decodedTag = decodeURIComponent(rawTag);
  } catch {
    decodedTag = rawTag;
  }

  const normalizedTag = normalizeTopicTag(decodedTag);
  if (!normalizedTag) {
    return c.json({ error: '话题标签格式无效' }, 400);
  }

  const [, , countRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `DELETE FROM user_followed_tags
       WHERE user_id = ? AND (tag = ? OR LOWER(tag) = LOWER(?))`,
    ).bind(user.id, normalizedTag, normalizedTag),
    buildRemoveHomePinnedTabStatement(
      c.env.DB,
      user.id,
      'topic',
      normalizedTag,
    ),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS total FROM user_followed_tags WHERE user_id = ?',
    ).bind(user.id),
  ]);

  const countRow = (countRes.results?.[0] ?? null) as {
    total: number;
  } | null;

  return c.json({
    ok: true,
    tag: normalizedTag,
    following: false,
    followedCount: Number(countRow?.total ?? 0),
  });
});
