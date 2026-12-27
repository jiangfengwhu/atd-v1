import taxonomyData from './topic-taxonomy.json';

export const CANONICAL_PILLAR_TOPICS: readonly string[] = Object.freeze([
  ...taxonomyData.pillarTopics,
]);

export const CANONICAL_PILLAR_TOPICS_LOWER_SET: ReadonlySet<string> = new Set(
  CANONICAL_PILLAR_TOPICS.map((topic) => topic.toLowerCase()),
);

export const TOPIC_ALIAS_MAP: Readonly<Record<string, string>> = Object.freeze({
  ...taxonomyData.aliasMap,
});

export const TOPIC_ALIAS_LOWER_MAP: ReadonlyMap<string, string> = new Map(
  Object.entries(TOPIC_ALIAS_MAP).map(([alias, canonical]) => [
    alias.toLowerCase(),
    canonical,
  ]),
);

export const MIN_INDEXABLE_TOPIC_POSTS = 2;
export const MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS = 5;

export interface TopicIndexabilityThresholds {
  pillarMinPosts: number;
  nonPillarMinPosts: number;
}

export interface TopicIndexabilityThresholdOptions {
  minIndexableTopicPosts?: string | number | null;
  minIndexableNonPillarTopicPosts?: string | number | null;
}

function normalizeTopicLookupKey(rawTag: string): string {
  if (typeof rawTag !== 'string') return '';
  return rawTag.trim().replace(/^#+/, '').trim();
}

/**
 * Resolves a topic tag to its canonical form if it matches an alias,
 * otherwise returns the trimmed tag unchanged.
 */
export function resolveCanonicalTopicTag(rawTag: string): string {
  const cleaned = normalizeTopicLookupKey(rawTag);
  if (!cleaned) return '';
  return TOPIC_ALIAS_LOWER_MAP.get(cleaned.toLowerCase()) ?? cleaned;
}

/**
 * Checks whether a topic tag matches a canonical pillar topic (case-insensitive).
 */
export function isCanonicalPillarTopic(rawTag: string): boolean {
  const cleaned = normalizeTopicLookupKey(rawTag);
  if (!cleaned) return false;
  return CANONICAL_PILLAR_TOPICS_LOWER_SET.has(cleaned.toLowerCase());
}

/**
 * Parses a positive safe integer threshold with a fallback default.
 */
export function resolveMinIndexableTopicPosts(
  value?: string | number | null,
  fallback: number = MIN_INDEXABLE_TOPIC_POSTS,
): number {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 1 ? value : fallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed) && parsed >= 1) {
        return parsed;
      }
    }
  }
  return fallback;
}

/**
 * Parses the non-pillar long-tail topic indexability threshold (defaults to 5).
 */
export function resolveMinIndexableNonPillarTopicPosts(
  value?: string | number | null,
): number {
  return resolveMinIndexableTopicPosts(
    value,
    MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  );
}

/**
 * Resolves the tiered topic indexability thresholds for canonical pillar topics
 * and non-pillar long-tail topics.
 */
export function resolveTopicIndexabilityThresholds(
  options?: TopicIndexabilityThresholdOptions,
): TopicIndexabilityThresholds {
  return {
    pillarMinPosts: resolveMinIndexableTopicPosts(
      options?.minIndexableTopicPosts,
      MIN_INDEXABLE_TOPIC_POSTS,
    ),
    nonPillarMinPosts: resolveMinIndexableNonPillarTopicPosts(
      options?.minIndexableNonPillarTopicPosts,
    ),
  };
}

/**
 * Returns the minimum post count required for a given topic tag to be indexable.
 */
export function getMinIndexablePostsForTopic(
  rawTag: string,
  thresholds?: Partial<TopicIndexabilityThresholds>,
): number {
  const pillarMinPosts = resolveMinIndexableTopicPosts(
    thresholds?.pillarMinPosts,
    MIN_INDEXABLE_TOPIC_POSTS,
  );
  const nonPillarMinPosts = resolveMinIndexableNonPillarTopicPosts(
    thresholds?.nonPillarMinPosts,
  );
  return isCanonicalPillarTopic(rawTag) ? pillarMinPosts : nonPillarMinPosts;
}

/**
 * Determines whether a topic tag with the given post count meets the tiered
 * indexability threshold (canonical pillar >= pillarMinPosts, non-pillar >= nonPillarMinPosts).
 */
export function isIndexableTopic(
  rawTag: string,
  postsCount: number,
  thresholds?: Partial<TopicIndexabilityThresholds>,
): boolean {
  const cleaned = normalizeTopicLookupKey(rawTag);
  if (!cleaned) return false;
  if (!Number.isFinite(postsCount) || postsCount <= 0) return false;
  return postsCount >= getMinIndexablePostsForTopic(cleaned, thresholds);
}

/**
 * Returns the lower bound across pillar and non-pillar thresholds so D1 SQL queries
 * can pre-filter cheaply with a single bound parameter before in-memory tiered filtering.
 */
export function getLowerTopicIndexabilityThreshold(
  thresholds: TopicIndexabilityThresholds,
): number {
  return Math.min(thresholds.pillarMinPosts, thresholds.nonPillarMinPosts);
}
