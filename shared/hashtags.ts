export const HASHTAG_PATTERN =
  /(?:^|(?<![a-zA-Z0-9_/]))#([\u4e00-\u9fa5a-zA-Z0-9_-]+)/g;

export const MAX_HASHTAGS_PER_POST = 8;
export const MAX_HASHTAG_LENGTH = 20;

/**
 * Extract unique #hashtag names from post content (max 8, max 20 chars each).
 */
export function extractHashtagsFromContent(content: string): string[] {
  if (!content) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of content.matchAll(HASHTAG_PATTERN)) {
    const clean = match[1].trim().slice(0, MAX_HASHTAG_LENGTH);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_HASHTAGS_PER_POST) break;
  }
  return out;
}
