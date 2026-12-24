export const HASHTAG_PATTERN =
  /(?:^|(?<![a-zA-Z0-9_/[]))#((?=[\u4e00-\u9fa5a-zA-Z0-9_-]*[\u4e00-\u9fa5a-zA-Z])[\u4e00-\u9fa5a-zA-Z0-9_-]+)/g;

export const MAX_HASHTAGS_PER_POST = 8;
export const MAX_HASHTAG_LENGTH = 20;

const HASHTAG_MEANINGFUL_CHAR_PATTERN = /[\u4e00-\u9fa5a-zA-Z]/;

/**
 * Returns true if the hashtag contains at least one Chinese character or ASCII letter
 * (rejects empty strings, pure digits like #106/#2026, and symbol-only noise like #___).
 */
export function isValidHashtag(tag: string): boolean {
  const clean = tag.trim().replace(/^#+/, '').slice(0, MAX_HASHTAG_LENGTH);
  if (!clean) return false;
  return HASHTAG_MEANINGFUL_CHAR_PATTERN.test(clean);
}

/**
 * Extract unique #hashtag names from post content (max 8, max 20 chars each).
 */
export function extractHashtagsFromContent(content: string): string[] {
  if (!content) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of content.matchAll(HASHTAG_PATTERN)) {
    const clean = match[1].trim().slice(0, MAX_HASHTAG_LENGTH);
    if (!clean || !isValidHashtag(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_HASHTAGS_PER_POST) break;
  }
  return out;
}
