import { isValidHashtag, MAX_HASHTAG_LENGTH } from './hashtags';

export const MAX_FEATURED_TAGS = 10;

const FEATURED_TAG_ALLOWED_CHARS_REGEX = /^[\u4e00-\u9fa5a-zA-Z0-9_-]+$/;

export interface FeaturedTagItem {
  tag: string;
  postsCount: number;
  position: number;
  createdAt: string;
}

export interface FeaturedTagSuggestionItem {
  tag: string;
  postsCount: number;
}

export interface FeaturedTagValidationResult {
  ok: boolean;
  tag: string;
  error?: string;
}

/**
 * Normalize and validate a user-entered featured tag name.
 * Strips leading '#' characters and surrounding whitespace, enforces hashtag
 * character set and max length (20 chars), and requires at least one Chinese
 * character or ASCII letter (consistent with post hashtag rules).
 */
export function normalizeFeaturedTagInput(
  raw: string,
): FeaturedTagValidationResult {
  const cleaned = raw.trim().replace(/^#+/, '').trim();
  if (!cleaned) {
    return { ok: false, tag: '', error: '请输入话题名称' };
  }
  if (cleaned.length > MAX_HASHTAG_LENGTH) {
    return {
      ok: false,
      tag: '',
      error: `话题名称不能超过 ${MAX_HASHTAG_LENGTH} 个字符`,
    };
  }
  if (
    !FEATURED_TAG_ALLOWED_CHARS_REGEX.test(cleaned) ||
    !isValidHashtag(cleaned)
  ) {
    return {
      ok: false,
      tag: '',
      error:
        '话题仅支持中英文、数字、下划线或短横线，且需包含至少一个文字或字母',
    };
  }
  return { ok: true, tag: cleaned };
}
