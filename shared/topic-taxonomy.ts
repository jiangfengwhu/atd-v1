import taxonomyData from './topic-taxonomy.json';

export const CANONICAL_PILLAR_TOPICS: readonly string[] = Object.freeze([
  ...taxonomyData.pillarTopics,
]);

export const TOPIC_ALIAS_MAP: Readonly<Record<string, string>> = Object.freeze({
  ...taxonomyData.aliasMap,
});

export const TOPIC_ALIAS_LOWER_MAP: ReadonlyMap<string, string> = new Map(
  Object.entries(TOPIC_ALIAS_MAP).map(([alias, canonical]) => [
    alias.toLowerCase(),
    canonical,
  ]),
);

/**
 * Resolves a topic tag to its canonical form if it matches an alias,
 * otherwise returns the trimmed tag unchanged.
 */
export function resolveCanonicalTopicTag(rawTag: string): string {
  if (typeof rawTag !== 'string') return '';
  const cleaned = rawTag.trim().replace(/^#+/, '').trim();
  if (!cleaned) return '';
  return TOPIC_ALIAS_LOWER_MAP.get(cleaned.toLowerCase()) ?? cleaned;
}
