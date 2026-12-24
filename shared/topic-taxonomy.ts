import taxonomyData from './topic-taxonomy.json';

export const CANONICAL_PILLAR_TOPICS: readonly string[] = Object.freeze([
  ...taxonomyData.pillarTopics,
]);

export const CANONICAL_PILLAR_TOPIC_SET: ReadonlySet<string> = new Set(
  CANONICAL_PILLAR_TOPICS,
);

const CANONICAL_PILLAR_TOPIC_LOWER_SET: ReadonlySet<string> = new Set(
  CANONICAL_PILLAR_TOPICS.map((tag) => tag.toLowerCase()),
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

/**
 * If `rawTag` is a deprecated topic alias (case-insensitive), returns its canonical target tag.
 * Otherwise returns `null`.
 */
export function findTopicAliasTarget(rawTag: string): string | null {
  if (typeof rawTag !== 'string') return null;
  const cleaned = rawTag.trim().replace(/^#+/, '').trim();
  if (!cleaned) return null;
  return TOPIC_ALIAS_LOWER_MAP.get(cleaned.toLowerCase()) ?? null;
}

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

/**
 * Checks whether a topic tag belongs to the curated canonical pillar topic vocabulary.
 */
export function isCanonicalPillarTopic(rawTag: string): boolean {
  if (typeof rawTag !== 'string') return false;
  const cleaned = rawTag.trim().replace(/^#+/, '').trim();
  if (!cleaned) return false;
  return CANONICAL_PILLAR_TOPIC_LOWER_SET.has(cleaned.toLowerCase());
}

/**
 * Normalizes a list of topic tags by mapping aliases to canonical tags,
 * trimming whitespace, and deduplicating while preserving first-seen order.
 */
export function normalizeTopicTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const canonical = resolveCanonicalTopicTag(raw);
    if (!canonical) continue;
    const key = canonical.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(canonical);
  }
  return out;
}
