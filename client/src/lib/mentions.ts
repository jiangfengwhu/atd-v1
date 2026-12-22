import {
  extractMentionTokens,
  MENTION_PATTERN,
  OFFICIAL_FEEDBACK_ALIASES,
  URL_MASK_PATTERN,
} from '@shared/mentions';
import type { MentionCandidateItem, PostMentionItem } from '@/lib/api';

const MENTION_TRIGGER_PATTERN =
  /(?:^|(?<![a-zA-Z0-9._%+-/@]))@([\u4e00-\u9fa5a-zA-Z0-9_-]{0,30})$/;

export const OFFICIAL_MENTION_ALIASES = new Set(OFFICIAL_FEEDBACK_ALIASES);
export { extractMentionTokens };

export interface MentionTrigger {
  start: number;
  end: number;
  query: string;
}

export type MentionSegment =
  | { type: 'text'; value: string }
  | { type: 'mention'; raw: string; mention: PostMentionItem };

export type EditorMentionSegment =
  | { type: 'text'; value: string }
  | {
      type: 'mention';
      raw: string;
      token: string;
      candidate: MentionCandidateItem | null;
    };

/**
 * Detect an active @mention query right before the textarea caret.
 * Ignores email prefixes like "user@" or URL paths like "https://x.com/@".
 */
export function extractMentionTriggerBeforeCaret(
  content: string,
  caretPos: number,
): MentionTrigger | null {
  if (caretPos < 1 || caretPos > content.length) return null;
  const beforeCaret = content.slice(0, caretPos);
  const match = MENTION_TRIGGER_PATTERN.exec(beforeCaret);
  if (!match) return null;
  const query = match[1] ?? '';
  const start = caretPos - query.length - 1;
  if (start < 0 || content[start] !== '@') return null;
  return {
    start,
    end: caretPos,
    query,
  };
}

/**
 * Split editor text for synchronized mention highlighting without altering character metrics.
 * Masks URLs before scanning so URL paths containing "@" are never mis-highlighted.
 */
export function splitEditorTextByMentions(
  content: string,
  resolvedLookup: ReadonlyMap<string, MentionCandidateItem>,
): EditorMentionSegment[] {
  if (!content) return [];
  const masked = content.replace(URL_MASK_PATTERN, (m) => ' '.repeat(m.length));

  const segments: EditorMentionSegment[] = [];
  let lastIndex = 0;

  for (const match of masked.matchAll(MENTION_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const token = match[1]?.trim();
    if (!token) continue;

    if (matchIndex > lastIndex) {
      segments.push({
        type: 'text',
        value: content.slice(lastIndex, matchIndex),
      });
    }

    const raw = content.slice(matchIndex, matchIndex + match[0].length);
    const candidate = resolvedLookup.get(token.toLowerCase()) ?? null;
    segments.push({
      type: 'mention',
      raw,
      token,
      candidate,
    });

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < content.length) {
    segments.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }

  return segments;
}

/**
 * Build a case-insensitive mention lookup map once per mentions array so callers
 * splitting multiple text segments can reuse it without per-segment allocations.
 */
export function buildMentionLookup(
  mentions?: PostMentionItem[],
): ReadonlyMap<string, PostMentionItem> {
  const lookup = new Map<string, PostMentionItem>();
  if (!mentions || mentions.length === 0) {
    return lookup;
  }

  for (const item of mentions) {
    if (item.matchedText) {
      lookup.set(item.matchedText.toLowerCase(), item);
    }
    if (item.nickname) {
      lookup.set(item.nickname.toLowerCase(), item);
    }
    if (item.isOfficial) {
      for (const alias of OFFICIAL_MENTION_ALIASES) {
        lookup.set(alias, item);
      }
    }
  }

  return lookup;
}

/**
 * Split plain text into plain segments and resolved clickable @mention segments.
 * Accepts either a raw mentions array or a pre-built lookup map from buildMentionLookup.
 * Unresolved @tokens and email addresses remain untouched plain text.
 */
export function splitContentByMentions(
  content: string,
  mentions?: PostMentionItem[] | ReadonlyMap<string, PostMentionItem>,
): MentionSegment[] {
  if (!content) return [];
  if (!mentions) {
    return [{ type: 'text', value: content }];
  }

  const lookup = Array.isArray(mentions)
    ? buildMentionLookup(mentions)
    : mentions;
  if (lookup.size === 0) {
    return [{ type: 'text', value: content }];
  }

  const segments: MentionSegment[] = [];
  let lastIndex = 0;

  for (const match of content.matchAll(MENTION_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const token = match[1]?.trim();
    if (!token) continue;
    const resolved = lookup.get(token.toLowerCase());
    if (!resolved) continue;

    if (matchIndex > lastIndex) {
      segments.push({
        type: 'text',
        value: content.slice(lastIndex, matchIndex),
      });
    }

    segments.push({
      type: 'mention',
      raw: match[0],
      mention: resolved,
    });

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < content.length) {
    segments.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }

  return segments;
}
