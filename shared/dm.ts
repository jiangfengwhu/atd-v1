export const DM_MAX_IMAGES = 4;
export const DM_RECALL_WINDOW_MS = 2 * 60 * 1000; // 2 minutes

export const DM_SEARCH_MAX_QUERY_LENGTH = 100;
export const DM_SEARCH_MAX_TERMS = 4;
export const DM_SEARCH_DEFAULT_LIMIT = 20;
export const DM_SEARCH_MAX_LIMIT = 50;

export function parseDmSearchTerms(rawQuery: string): string[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];
  const rawTerms = trimmed.split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of rawTerms) {
    const lower = term.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    terms.push(term);
    if (terms.length >= DM_SEARCH_MAX_TERMS) {
      break;
    }
  }
  return terms;
}

export type DmRequestStatus = 'accepted' | 'request' | 'declined';
export type DmConversationBox = 'inbox' | 'requests';
export type DmReadAllBox = DmConversationBox | 'all';

export const DM_REQUEST_STATUSES: readonly DmRequestStatus[] = [
  'accepted',
  'request',
  'declined',
] as const;

const DM_REQUEST_STATUS_SET = new Set<string>(DM_REQUEST_STATUSES);

export function normalizeDmRequestStatus(value: unknown): DmRequestStatus {
  return typeof value === 'string' && DM_REQUEST_STATUS_SET.has(value)
    ? (value as DmRequestStatus)
    : 'accepted';
}

export function isValidDmConversationBox(
  value: unknown,
): value is DmConversationBox {
  return value === 'inbox' || value === 'requests';
}

export function isValidDmReadAllBox(value: unknown): value is DmReadAllBox {
  return value === 'inbox' || value === 'requests' || value === 'all';
}

export const DM_REACTION_EMOJIS = [
  '👍',
  '❤️',
  '😂',
  '😮',
  '😢',
  '🔥',
  '👏',
  '🎉',
] as const;

const DM_REACTION_EMOJI_SET = new Set<string>(DM_REACTION_EMOJIS);

export function isValidDmReactionEmoji(emoji: unknown): emoji is string {
  return typeof emoji === 'string' && DM_REACTION_EMOJI_SET.has(emoji);
}

export function isWithinDmRecallWindow(
  createdAt: string,
  nowMs = Date.now(),
): boolean {
  const createdMs = Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs <= DM_RECALL_WINDOW_MS;
}

export type DmReplyToStatus = 'available' | 'recalled' | 'unavailable';

export interface DmReplyToSummary {
  id: string;
  senderId: string | null;
  senderNickname: string | null;
  contentPreview: string;
  imagesCount: number;
  hasSharedPost: boolean;
  status: DmReplyToStatus;
}

export const DM_REPLY_PREVIEW_MAX_CHARS = 120;

export function truncateDmReplyPreview(
  rawContent: string,
  maxChars = DM_REPLY_PREVIEW_MAX_CHARS,
): string {
  const normalized = rawContent.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const chars = Array.from(normalized);
  if (chars.length <= maxChars) return normalized;
  return `${chars.slice(0, maxChars).join('')}…`;
}
