import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { MAX_HASHTAG_LENGTH } from '../../shared/hashtags';

export const MAX_FOLLOWED_TOPICS = 100;
export const DEFAULT_RELATED_TOPICS_LIMIT = 8;
export const MAX_RELATED_TOPICS_LIMIT = 12;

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
 * Strictly filters public posts by active authors and enforces topic_stats.posts_count >= minIndexableTopicPosts.
 */
export const RELATED_TOPICS_SQL = `SELECT
  pt2.tag AS tag,
  COUNT(DISTINCT pt2.post_id) AS co_occurrence_count,
  ts.posts_count AS posts_count,
  ts.heat_score AS heat_score
FROM post_tags pt1
JOIN post_tags pt2
  ON pt2.post_id = pt1.post_id
 AND pt2.tag != pt1.tag
 AND LOWER(pt2.tag) != LOWER(pt1.tag)
JOIN posts p ON p.id = pt1.post_id
JOIN users u ON u.id = p.author_id
JOIN topic_stats ts ON ts.tag = pt2.tag
WHERE pt1.tag = ?
  AND p.visibility = 'public'
  AND u.status = 'active'
  AND TRIM(pt2.tag) != ''
  AND ts.posts_count >= ?
GROUP BY pt2.tag, ts.posts_count, ts.heat_score
ORDER BY co_occurrence_count DESC, ts.posts_count DESC, ts.heat_score DESC, pt2.tag ASC
LIMIT ?`;

export function buildRelatedTopicsStatement(
  db: D1Database,
  tag: string,
  minIndexableTopicPosts: number,
  limit = DEFAULT_RELATED_TOPICS_LIMIT,
): D1PreparedStatement {
  const safeLimit = Math.max(
    1,
    Math.min(MAX_RELATED_TOPICS_LIMIT, Math.floor(limit)),
  );
  return db
    .prepare(RELATED_TOPICS_SQL)
    .bind(tag, minIndexableTopicPosts, safeLimit);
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
