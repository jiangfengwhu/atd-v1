import {
  extractHashtagsFromContent,
  HASHTAG_PATTERN,
  MAX_HASHTAG_LENGTH,
} from '@shared/hashtags';

export { extractHashtagsFromContent };

export interface ContentSegment {
  type: 'text' | 'tag';
  value: string;
  raw: string;
}

/**
 * Split post content into plain text and #hashtag tokens for inline interactive rendering.
 */
export function splitContentByHashtags(content: string): ContentSegment[] {
  if (!content) return [];
  const segments: ContentSegment[] = [];
  let lastIndex = 0;

  for (const match of content.matchAll(HASHTAG_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const fullMatch = match[0];
    const tagRaw = match[1];
    const tagClean = tagRaw.trim().slice(0, MAX_HASHTAG_LENGTH);
    if (!tagClean) continue;

    if (matchIndex > lastIndex) {
      segments.push({
        type: 'text',
        value: content.slice(lastIndex, matchIndex),
        raw: content.slice(lastIndex, matchIndex),
      });
    }

    segments.push({
      type: 'tag',
      value: tagClean,
      raw: fullMatch,
    });

    lastIndex = matchIndex + fullMatch.length;
  }

  if (lastIndex < content.length) {
    const tail = content.slice(lastIndex);
    segments.push({
      type: 'text',
      value: tail,
      raw: tail,
    });
  }

  return segments;
}
