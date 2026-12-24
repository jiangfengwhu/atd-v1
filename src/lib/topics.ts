import { MAX_HASHTAG_LENGTH } from '../../shared/hashtags';

export const MAX_FOLLOWED_TOPICS = 100;

const VALID_TOPIC_TAG_REGEX = /^[\u4e00-\u9fa5a-zA-Z0-9_-]+$/;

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

export function normalizeTopicTagKey(tag: string): string {
  return tag.trim().replace(/^#+/, '').trim().toLowerCase();
}
