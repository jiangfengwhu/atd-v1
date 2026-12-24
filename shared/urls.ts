export const URL_PATTERN =
  /https?:\/\/[^\s<>"'`\u3000-\u303f\u4e00-\u9fa5\uff00-\uffef]+/gi;

export const EXTERNAL_LINK_REL = 'ugc nofollow noopener noreferrer';

const TRAILING_PUNCTUATION = new Set([
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  '"',
  "'",
  '`',
  ']',
  '}',
  '>',
]);

export interface UrlTextPart {
  type: 'text' | 'url';
  value: string;
}

/**
 * Trim trailing punctuation from a raw URL match while keeping balanced
 * parentheses (e.g. Wikipedia URLs like https://en.wikipedia.org/wiki/Foo_(bar)).
 */
export function stripTrailingPunctuation(raw: string): string {
  let result = raw;
  while (result.length > 0) {
    const last = result[result.length - 1];
    if (TRAILING_PUNCTUATION.has(last)) {
      result = result.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const openCount = (result.match(/\(/g) ?? []).length;
      const closeCount = (result.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        result = result.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return result;
}

/**
 * Validate and normalize an http/https URL string. Returns null if invalid or unsafe.
 */
export function normalizeExternalUrl(raw: string): string | null {
  const cleaned = stripTrailingPunctuation(raw.trim());
  if (!cleaned || cleaned.length > 1024) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname?.includes('.')) {
      // Allow localhost for dev testing while rejecting malformed hostnames like "https://a"
      if (parsed.hostname !== 'localhost') {
        return null;
      }
    }
    return cleaned;
  } catch {
    return null;
  }
}

/**
 * Split content into plain text and validated http/https URL parts for safe rendering.
 */
export function splitTextByUrls(content: string): UrlTextPart[] {
  if (!content) return [];
  const parts: UrlTextPart[] = [];
  let lastIndex = 0;

  for (const match of content.matchAll(URL_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const rawMatch = match[0];
    const cleaned = stripTrailingPunctuation(rawMatch);
    const valid = normalizeExternalUrl(cleaned);
    if (!valid) continue;

    if (matchIndex > lastIndex) {
      parts.push({
        type: 'text',
        value: content.slice(lastIndex, matchIndex),
      });
    }

    parts.push({
      type: 'url',
      value: valid,
    });

    lastIndex = matchIndex + cleaned.length;
  }

  if (lastIndex < content.length) {
    parts.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }

  return parts;
}

/**
 * Extract unique valid http/https URLs from arbitrary text (linear scan, loop-safe).
 */
export function extractUrlsFromContent(text: string, maxUrls = 8): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of text.matchAll(URL_PATTERN)) {
    const normalized = normalizeExternalUrl(match[0]);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
    if (out.length >= maxUrls) break;
  }
  return out;
}

/**
 * Return the first valid external URL present in content for link-preview card rendering.
 */
export function getPrimaryPreviewUrl(content: string): string | null {
  const urls = extractUrlsFromContent(content, 1);
  return urls[0] ?? null;
}
