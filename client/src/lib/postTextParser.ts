import { MAX_HASHTAG_LENGTH } from '@shared/hashtags';
import { normalizeExternalUrl, stripTrailingPunctuation } from '@shared/urls';
import type { PostMentionItem } from '@/lib/api';
import { buildMentionLookup } from '@/lib/mentions';
import { getPerfHook } from '@/lib/perfHook';

export type ParsedTextNode =
  | { type: 'url'; key: string; value: string }
  | { type: 'tag'; key: string; value: string; raw: string }
  | { type: 'mention'; key: string; raw: string; mention: PostMentionItem }
  | { type: 'plain'; key: string; value: string };

export interface ParsedPostContent {
  nodes: ParsedTextNode[];
  inlineTags: Set<string>;
  primaryPreviewUrl: string | null;
}

const COMBINED_TOKEN_PATTERN =
  /(https?:\/\/[^\s<>"'`\u3000-\u303f\u4e00-\u9fa5\uff00-\uffef]+)|(?:^|(?<![a-zA-Z0-9_/[]))#((?=[\u4e00-\u9fa5a-zA-Z0-9_-]*[\u4e00-\u9fa5a-zA-Z])[\u4e00-\u9fa5a-zA-Z0-9_-]+)|(?:^|(?<![a-zA-Z0-9._%+-/@]))@([\u4e00-\u9fa5a-zA-Z0-9_-]{1,30})(?!\.[a-zA-Z0-9])/gi;

/**
 * Single-pass tokenizer that parses URLs, #hashtags, and resolved @mentions
 * while simultaneously collecting inline hashtag names and the primary preview URL.
 */
export function parsePostContent(
  content: string,
  mentions?: PostMentionItem[],
): ParsedPostContent {
  getPerfHook()?.onHashtagTextParse?.(content);

  const nodes: ParsedTextNode[] = [];
  const inlineTags = new Set<string>();
  let primaryPreviewUrl: string | null = null;

  if (!content) {
    return { nodes, inlineTags, primaryPreviewUrl };
  }

  const mentionLookup = buildMentionLookup(mentions);
  const regex = new RegExp(
    COMBINED_TOKEN_PATTERN.source,
    COMBINED_TOKEN_PATTERN.flags,
  );
  let cursor = 0;

  while (true) {
    const match = regex.exec(content);
    if (!match) break;

    const matchIndex = match.index;
    const rawUrl = match[1];
    const rawTag = match[2];
    const rawMention = match[3];

    if (rawUrl !== undefined) {
      const cleaned = stripTrailingPunctuation(rawUrl);
      const validUrl = normalizeExternalUrl(cleaned);
      if (!validUrl) {
        regex.lastIndex = matchIndex + 1;
        continue;
      }

      if (matchIndex > cursor) {
        nodes.push({
          type: 'plain',
          key: `plain-${cursor}`,
          value: content.slice(cursor, matchIndex),
        });
      }

      nodes.push({
        type: 'url',
        key: `url-${matchIndex}-${validUrl}`,
        value: validUrl,
      });
      if (primaryPreviewUrl === null) {
        primaryPreviewUrl = validUrl;
      }

      cursor = matchIndex + cleaned.length;
      regex.lastIndex = cursor;
      continue;
    }

    if (rawTag !== undefined) {
      const tagClean = rawTag.trim().slice(0, MAX_HASHTAG_LENGTH);
      if (!tagClean) continue;

      if (matchIndex > cursor) {
        nodes.push({
          type: 'plain',
          key: `plain-${cursor}`,
          value: content.slice(cursor, matchIndex),
        });
      }

      const rawFull = match[0];
      nodes.push({
        type: 'tag',
        key: `tag-${matchIndex}-${rawFull}`,
        value: tagClean,
        raw: rawFull,
      });
      inlineTags.add(tagClean);

      cursor = matchIndex + rawFull.length;
      continue;
    }

    if (rawMention !== undefined) {
      if (mentionLookup.size === 0) continue;
      const token = rawMention.trim();
      if (!token) continue;
      const resolved = mentionLookup.get(token.toLowerCase());
      if (!resolved) continue;

      if (matchIndex > cursor) {
        nodes.push({
          type: 'plain',
          key: `plain-${cursor}`,
          value: content.slice(cursor, matchIndex),
        });
      }

      const rawFull = match[0];
      nodes.push({
        type: 'mention',
        key: `mention-${resolved.userId}-${matchIndex}`,
        raw: rawFull,
        mention: resolved,
      });

      cursor = matchIndex + rawFull.length;
    }
  }

  if (cursor < content.length) {
    nodes.push({
      type: 'plain',
      key: `plain-${cursor}`,
      value: content.slice(cursor),
    });
  }

  return { nodes, inlineTags, primaryPreviewUrl };
}
