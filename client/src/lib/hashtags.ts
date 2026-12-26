import { isValidHashtag, MAX_HASHTAG_LENGTH } from '@shared/hashtags';
import { URL_MASK_PATTERN } from '@shared/mentions';
import type { TrendingTopicItem } from '@/lib/api';

const HASHTAG_TRIGGER_PATTERN = new RegExp(
  `(?:^|(?<![a-zA-Z0-9_/[#]))#([\\u4e00-\\u9fa5a-zA-Z0-9_-]{0,${MAX_HASHTAG_LENGTH}})$`,
);

export interface HashtagTrigger {
  start: number;
  end: number;
  query: string;
}

export interface HashtagCandidateItem {
  tag: string;
  postsCount: number;
  heatScore: number;
  isFollowing?: boolean;
}

/**
 * Detect an active #hashtag query right before the textarea caret.
 * Masks URLs before scanning so URL fragments like "https://example.com/#id"
 * and identifier-middle "#" (e.g. "foo#bar", "C#") are ignored.
 */
export function extractHashtagTriggerBeforeCaret(
  content: string,
  caretPos: number,
): HashtagTrigger | null {
  if (caretPos < 1 || caretPos > content.length) return null;
  const beforeCaret = content.slice(0, caretPos);
  const masked = beforeCaret.replace(URL_MASK_PATTERN, (m) =>
    ' '.repeat(m.length),
  );
  const match = HASHTAG_TRIGGER_PATTERN.exec(masked);
  if (!match) return null;

  const query = match[1] ?? '';
  const start = caretPos - query.length - 1;
  if (start < 0 || content[start] !== '#') return null;

  return {
    start,
    end: caretPos,
    query,
  };
}

/**
 * Merge and deduplicate topics from discover & directory endpoints,
 * filter by query (case-insensitive), and rank with priority for
 * exact/prefix match, followed status, and heat/post counts.
 */
export function mergeAndRankHashtagCandidates(
  discoverTopics: readonly TrendingTopicItem[],
  directoryTopics: readonly TrendingTopicItem[],
  query: string,
  limit = 8,
): HashtagCandidateItem[] {
  const deduped = new Map<string, HashtagCandidateItem>();

  const ingest = (list: readonly TrendingTopicItem[]) => {
    for (const item of list) {
      const cleanTag = item.tag
        ?.trim()
        .replace(/^#+/, '')
        .slice(0, MAX_HASHTAG_LENGTH);
      if (!cleanTag || !isValidHashtag(cleanTag)) continue;
      const key = cleanTag.toLowerCase();
      const existing = deduped.get(key);
      if (!existing) {
        deduped.set(key, {
          tag: cleanTag,
          postsCount: Math.max(0, Number(item.postsCount) || 0),
          heatScore: Math.max(0, Number(item.heatScore) || 0),
          isFollowing: Boolean(item.isFollowing),
        });
      } else {
        existing.postsCount = Math.max(
          existing.postsCount,
          Math.max(0, Number(item.postsCount) || 0),
        );
        existing.heatScore = Math.max(
          existing.heatScore,
          Math.max(0, Number(item.heatScore) || 0),
        );
        if (item.isFollowing) {
          existing.isFollowing = true;
        }
      }
    }
  };

  ingest(discoverTopics);
  ingest(directoryTopics);

  const normalizedQuery = query.trim().toLowerCase();
  const candidates = Array.from(deduped.values()).filter((item) => {
    if (!normalizedQuery) return true;
    return item.tag.toLowerCase().includes(normalizedQuery);
  });

  candidates.sort((a, b) => {
    if (normalizedQuery) {
      const aLower = a.tag.toLowerCase();
      const bLower = b.tag.toLowerCase();
      const aExact = aLower === normalizedQuery ? 1 : 0;
      const bExact = bLower === normalizedQuery ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;

      const aPrefix = aLower.startsWith(normalizedQuery) ? 1 : 0;
      const bPrefix = bLower.startsWith(normalizedQuery) ? 1 : 0;
      if (aPrefix !== bPrefix) return bPrefix - aPrefix;
    }

    const aFollow = a.isFollowing ? 1 : 0;
    const bFollow = b.isFollowing ? 1 : 0;
    if (aFollow !== bFollow) return bFollow - aFollow;

    if (a.heatScore !== b.heatScore) return b.heatScore - a.heatScore;
    if (a.postsCount !== b.postsCount) return b.postsCount - a.postsCount;
    return a.tag.localeCompare(b.tag, 'zh-Hans-CN');
  });

  return candidates.slice(0, Math.max(0, limit));
}
