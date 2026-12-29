import {
  CANONICAL_PILLAR_TOPICS,
  type TopicIndexabilityThresholds,
} from '../../shared/topic-taxonomy';
import { SEO_INDEXABLE_USER_CLAUSE } from './user-visibility';

/**
 * SQL-escaped lowercase list of canonical pillar topics derived from
 * `shared/topic-taxonomy.ts`, used to evaluate tiered indexability thresholds
 * directly in SQLite/D1 without exceeding D1's 100 bind-parameter limit.
 */
export const CANONICAL_PILLAR_TOPICS_SQL_LIST = CANONICAL_PILLAR_TOPICS.map(
  (topic) => `'${topic.toLowerCase().replaceAll("'", "''")}'`,
).join(', ');

/**
 * SQL threshold predicate on `topic_stats ts` that is strictly equivalent to
 * `isIndexableTopic(ts.tag, ts.posts_count, thresholds)` in
 * `shared/topic-taxonomy.ts`.
 *
 * Requires two bound parameters in order:
 *   1. `thresholds.pillarMinPosts`
 *   2. `thresholds.nonPillarMinPosts`
 */
export const INDEXABLE_TOPIC_THRESHOLD_PREDICATE =
  CANONICAL_PILLAR_TOPICS_SQL_LIST.length > 0
    ? `ts.posts_count >= CASE
    WHEN LOWER(TRIM(LTRIM(TRIM(ts.tag), '#'))) IN (${CANONICAL_PILLAR_TOPICS_SQL_LIST}) THEN ?
    ELSE ?
  END`
    : 'ts.posts_count >= CASE WHEN 0 = 1 THEN ? ELSE ? END';

/**
 * Shared `FROM ... WHERE ...` fragment for `topic_stats ts` using only
 * pre-aggregated counts (no `post_tags`/`posts`/`users` join).
 *
 * Bind parameters: `getIndexableTopicThresholdBindParams(thresholds)`.
 */
export const INDEXABLE_TOPIC_STATS_FROM_WHERE = `FROM topic_stats ts
WHERE ts.posts_count > 0
  AND TRIM(ts.tag) != ''
  AND TRIM(LTRIM(TRIM(ts.tag), '#')) != ''
  AND ${INDEXABLE_TOPIC_THRESHOLD_PREDICATE}`;

/**
 * Correlated `EXISTS` predicate verifying that a topic has at least one public
 * post authored by an SEO-indexable user.
 *
 * Uses `CROSS JOIN` to lock SQLite's join order to `post_tags -> posts -> users`
 * via `idx_post_tags_tag_created (tag=?)`, preventing the optimizer from
 * reordering the inner loop to scan `idx_posts_visibility_updated_at` (`O(T*P)`).
 */
export const INDEXABLE_TOPIC_EXISTS_PUBLIC_POST_CLAUSE = `EXISTS (
    SELECT 1
    FROM post_tags pt
    CROSS JOIN posts p ON p.id = pt.post_id
    CROSS JOIN users u ON u.id = p.author_id
    WHERE pt.tag = ts.tag
      AND p.visibility = 'public'
      AND ${SEO_INDEXABLE_USER_CLAUSE('u')}
  )`;

/**
 * Full `FROM ... WHERE ...` fragment for SEO-indexable topics across sitemaps
 * and `/topics` SSR directory pages.
 *
 * Bind parameters: `getIndexableTopicThresholdBindParams(thresholds)`.
 */
export const INDEXABLE_TOPICS_FROM_WHERE = `${INDEXABLE_TOPIC_STATS_FROM_WHERE}
  AND ${INDEXABLE_TOPIC_EXISTS_PUBLIC_POST_CLAUSE}`;

/**
 * Returns the `[pillarMinPosts, nonPillarMinPosts]` bind tuple expected by
 * `INDEXABLE_TOPIC_THRESHOLD_PREDICATE`, `INDEXABLE_TOPIC_STATS_FROM_WHERE`,
 * and `INDEXABLE_TOPICS_FROM_WHERE`.
 */
export function getIndexableTopicThresholdBindParams(
  thresholds: TopicIndexabilityThresholds,
): [number, number] {
  return [thresholds.pillarMinPosts, thresholds.nonPillarMinPosts];
}
