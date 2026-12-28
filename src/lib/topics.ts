import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { MAX_HASHTAG_LENGTH } from '../../shared/hashtags';
import {
  isIndexableTopic,
  type TopicIndexabilityThresholds,
} from '../../shared/topic-taxonomy';
import { SEO_INDEXABLE_USER_CLAUSE } from './user-visibility';

export const MAX_FOLLOWED_TOPICS = 100;
export const DEFAULT_RELATED_TOPICS_LIMIT = 8;
export const MAX_RELATED_TOPICS_LIMIT = 12;
export const RELATED_TOPICS_CANDIDATE_MAX_LIMIT = 48;
export const RELATED_TOPICS_RECENT_POST_WINDOW = 500;

const VALID_TOPIC_TAG_REGEX = /^[\u4e00-\u9fa5a-zA-Z0-9_-]+$/;

export interface RelatedTopicRow {
  tag: string;
  co_occurrence_count: number;
  posts_count: number;
  heat_score: number;
}

export interface RelatedTopicItem {
  tag: string;
  coOccurrenceCount: number;
  postsCount: number;
  heatScore: number;
}

/**
 * Shared SQL query for co-occurring indexable related topics.
 * Caps the self-join to the most recent public posts by SEO-indexable authors via
 * idx_post_tags_tag_created (tag, post_created_at DESC, post_id) and enforces
 * topic_stats.posts_count >= minIndexableTopicPosts.
 */
export const RELATED_TOPICS_SQL = `WITH recent_topic_posts AS (
  SELECT pt1.post_id
  FROM post_tags pt1
  JOIN posts p ON p.id = pt1.post_id
  JOIN users u ON u.id = p.author_id
  WHERE pt1.tag = ?
    AND p.visibility = 'public'
    AND ${SEO_INDEXABLE_USER_CLAUSE('u')}
  ORDER BY pt1.post_created_at DESC, pt1.post_id ASC
  LIMIT ?
)
SELECT
  pt2.tag AS tag,
  COUNT(*) AS co_occurrence_count,
  ts.posts_count AS posts_count,
  ts.heat_score AS heat_score
FROM recent_topic_posts rtp
JOIN post_tags pt2
  ON pt2.post_id = rtp.post_id
 AND pt2.tag != ?
 AND LOWER(pt2.tag) != LOWER(?)
JOIN topic_stats ts ON ts.tag = pt2.tag
WHERE TRIM(pt2.tag) != ''
  AND ts.posts_count >= ?
GROUP BY pt2.tag, ts.posts_count, ts.heat_score
ORDER BY co_occurrence_count DESC, ts.posts_count DESC, ts.heat_score DESC, pt2.tag ASC
LIMIT ?`;

export function resolveRelatedTopicsCandidateLimit(
  limit: number = DEFAULT_RELATED_TOPICS_LIMIT,
): number {
  const safeLimit = Math.max(
    1,
    Math.min(MAX_RELATED_TOPICS_LIMIT, Math.floor(limit)),
  );
  return Math.min(RELATED_TOPICS_CANDIDATE_MAX_LIMIT, safeLimit * 4);
}

export function buildRelatedTopicsStatement(
  db: D1Database,
  tag: string,
  minIndexableTopicPosts: number,
  limit = DEFAULT_RELATED_TOPICS_LIMIT,
  recentPostWindow = RELATED_TOPICS_RECENT_POST_WINDOW,
  maxLimit = MAX_RELATED_TOPICS_LIMIT,
): D1PreparedStatement {
  const safeLimit = Math.max(1, Math.min(maxLimit, Math.floor(limit)));
  const safeWindow = Math.max(
    1,
    Math.floor(
      Number.isFinite(recentPostWindow)
        ? recentPostWindow
        : RELATED_TOPICS_RECENT_POST_WINDOW,
    ),
  );
  return db
    .prepare(RELATED_TOPICS_SQL)
    .bind(tag, safeWindow, tag, tag, minIndexableTopicPosts, safeLimit);
}

export function filterIndexableRelatedTopics(
  items: readonly RelatedTopicItem[],
  thresholds: TopicIndexabilityThresholds,
  limit: number = DEFAULT_RELATED_TOPICS_LIMIT,
): RelatedTopicItem[] {
  const safeLimit = Math.max(
    1,
    Math.min(MAX_RELATED_TOPICS_LIMIT, Math.floor(limit)),
  );
  return items
    .filter((item) => isIndexableTopic(item.tag, item.postsCount, thresholds))
    .slice(0, safeLimit);
}

export function mapRelatedTopicRows(
  rows: readonly RelatedTopicRow[],
): RelatedTopicItem[] {
  const out: RelatedTopicItem[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const tag = typeof row.tag === 'string' ? row.tag.trim() : '';
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      tag,
      coOccurrenceCount: Number(row.co_occurrence_count ?? 0),
      postsCount: Number(row.posts_count ?? 0),
      heatScore: Number(row.heat_score ?? 0),
    });
  }
  return out;
}

/**
 * Normalize a raw topic tag input (e.g. from URL param or UI):
 * - trims surrounding whitespace
 * - strips leading `#` characters
 * - validates non-empty, length <= MAX_HASHTAG_LENGTH, and allowed hashtag characters
 */
export function normalizeTopicTag(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^#+/, '').trim();
  if (!cleaned || cleaned.length > MAX_HASHTAG_LENGTH) {
    return null;
  }
  if (!VALID_TOPIC_TAG_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}
