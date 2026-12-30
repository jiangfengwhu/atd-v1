export const MAX_HOME_PINNED_TABS = 12;

export const HOME_PINNED_TAB_TYPES = ['list', 'topic', 'saved_search'] as const;

export type HomePinnedTabType = (typeof HOME_PINNED_TAB_TYPES)[number];

const VALID_HOME_PINNED_TAB_TYPE_SET = new Set<string>(HOME_PINNED_TAB_TYPES);

export function isValidHomePinnedTabType(
  raw: unknown,
): raw is HomePinnedTabType {
  return typeof raw === 'string' && VALID_HOME_PINNED_TAB_TYPE_SET.has(raw);
}

export function normalizeHomePinnedTopicKey(rawTag: string): string {
  return rawTag.trim().replace(/^#+/, '').trim().toLowerCase();
}

export function normalizeHomePinnedTargetId(
  targetType: HomePinnedTabType,
  rawTargetId: unknown,
): string {
  if (typeof rawTargetId !== 'string') return '';
  if (targetType === 'topic') {
    return normalizeHomePinnedTopicKey(rawTargetId);
  }
  return rawTargetId.trim();
}

export function getHomePinnedTabTargetKey(
  targetType: HomePinnedTabType,
  targetId: string,
): string {
  return `${targetType}:${normalizeHomePinnedTargetId(targetType, targetId)}`;
}

export function reorderHomePinnedTabIds(
  currentIds: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= currentIds.length ||
    toIndex >= currentIds.length ||
    fromIndex === toIndex
  ) {
    return [...currentIds];
  }
  const next = [...currentIds];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export function moveHomePinnedTabByDelta<T extends { id: string }>(
  tabs: readonly T[],
  tabId: string,
  delta: -1 | 1,
): T[] {
  const fromIndex = tabs.findIndex((item) => item.id === tabId);
  if (fromIndex < 0) return [...tabs];
  const toIndex = fromIndex + delta;
  if (toIndex < 0 || toIndex >= tabs.length) return [...tabs];
  const next = [...tabs];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}
