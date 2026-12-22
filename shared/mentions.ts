export const URL_MASK_PATTERN =
  /https?:\/\/[^\s<>"'`\u3000-\u303f\u4e00-\u9fa5\uff00-\uffef]+/gi;

export const MENTION_PATTERN =
  /(?:^|(?<![a-zA-Z0-9._%+-/@]))@([\u4e00-\u9fa5a-zA-Z0-9_-]{1,30})(?!\.[a-zA-Z0-9])/g;

export const MAX_MENTIONS_PER_POST = 20;

export const OFFICIAL_FEEDBACK_ALIASES: readonly string[] = [
  'official_feedback',
  '官方反馈',
  '官方',
  '官方账号',
  'official',
];

/**
 * Extract unique @mention candidate tokens from content while ignoring
 * email addresses (e.g. user@example.com), URLs, and domain-like tokens.
 */
export function extractMentionTokens(content: string): string[] {
  if (!content) return [];
  const sanitized = content.replace(URL_MASK_PATTERN, (m) =>
    ' '.repeat(m.length),
  );
  const seenLower = new Set<string>();
  const tokens: string[] = [];

  for (const match of sanitized.matchAll(MENTION_PATTERN)) {
    const token = match[1]?.trim();
    if (!token) continue;
    const key = token.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    tokens.push(token);
    if (tokens.length >= MAX_MENTIONS_PER_POST) break;
  }

  return tokens;
}
