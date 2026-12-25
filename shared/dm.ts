export const DM_MAX_IMAGES = 4;
export const DM_RECALL_WINDOW_MS = 2 * 60 * 1000; // 2 minutes

export type DmRequestStatus = 'accepted' | 'request' | 'declined';
export type DmConversationBox = 'inbox' | 'requests';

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
