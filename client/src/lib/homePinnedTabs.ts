import {
  getHomePinnedTabTargetKey,
  type HomePinnedTabType,
  moveHomePinnedTabByDelta,
  normalizeHomePinnedTargetId,
} from '@shared/home-pinned-tabs';
import type { HomePinnedTabItem, UserListItem } from '@/lib/apiTypes';

export interface ActiveFeedSelectionState {
  activeListId: string;
  activeTag: string;
  hasCurrentSearchCriteria: boolean;
  currentSearchKey: string;
}

export function findActiveHomePinnedTab(
  tabs: readonly HomePinnedTabItem[],
  selection: ActiveFeedSelectionState,
): HomePinnedTabItem | null {
  if (selection.activeListId) {
    return (
      tabs.find(
        (tab) =>
          tab.targetType === 'list' && tab.targetId === selection.activeListId,
      ) ?? null
    );
  }
  if (selection.activeTag) {
    const normalizedTag = normalizeHomePinnedTargetId(
      'topic',
      selection.activeTag,
    );
    return (
      tabs.find(
        (tab) =>
          tab.targetType === 'topic' &&
          normalizeHomePinnedTargetId(
            'topic',
            tab.topic?.tag ?? tab.targetId,
          ) === normalizedTag,
      ) ?? null
    );
  }
  if (selection.hasCurrentSearchCriteria && selection.currentSearchKey) {
    return (
      tabs.find(
        (tab) =>
          tab.targetType === 'saved_search' &&
          tab.savedSearch?.normalizedKey === selection.currentSearchKey,
      ) ?? null
    );
  }
  return null;
}

export function findHomePinnedTabByTarget(
  tabs: readonly HomePinnedTabItem[],
  targetType: HomePinnedTabType,
  targetId: string,
): HomePinnedTabItem | null {
  const key = getHomePinnedTabTargetKey(targetType, targetId);
  return (
    tabs.find(
      (tab) => getHomePinnedTabTargetKey(tab.targetType, tab.targetId) === key,
    ) ?? null
  );
}

export function removeHomePinnedTabByTarget(
  tabs: readonly HomePinnedTabItem[],
  targetType: HomePinnedTabType,
  targetId: string,
): HomePinnedTabItem[] {
  const key = getHomePinnedTabTargetKey(targetType, targetId);
  return tabs.filter(
    (tab) => getHomePinnedTabTargetKey(tab.targetType, tab.targetId) !== key,
  );
}

export function syncListsWithHomePinnedTabs(
  lists: readonly UserListItem[],
  tabs: readonly HomePinnedTabItem[],
  options: { isSubscription?: boolean } = {},
): UserListItem[] {
  const listOrderMap = new Map<string, number>();
  for (const tab of tabs) {
    if (tab.targetType === 'list') {
      listOrderMap.set(tab.targetId, tab.pinOrder);
    }
  }

  return lists.map((item) => {
    const pinOrder = listOrderMap.get(item.id);
    const isPinned = pinOrder !== undefined;
    if (options.isSubscription) {
      if (
        Boolean(item.subscription?.isPinned ?? item.isPinned) === isPinned &&
        (item.subscription?.pinOrder ?? item.pinOrder ?? 0) === (pinOrder ?? 0)
      ) {
        return item;
      }
      return {
        ...item,
        isPinned,
        pinOrder: pinOrder ?? 0,
        subscription: item.subscription
          ? {
              ...item.subscription,
              isPinned,
              pinOrder: pinOrder ?? 0,
            }
          : undefined,
      };
    }
    if (item.isPinned === isPinned && item.pinOrder === (pinOrder ?? 0)) {
      return item;
    }
    return {
      ...item,
      isPinned,
      pinOrder: pinOrder ?? 0,
    };
  });
}

export function buildOptimisticMovedHomeTabs(
  tabs: readonly HomePinnedTabItem[],
  tabId: string,
  delta: -1 | 1,
): HomePinnedTabItem[] {
  const moved = moveHomePinnedTabByDelta(tabs, tabId, delta);
  return moved.map((item, idx) => ({
    ...item,
    pinOrder: idx + 1,
  }));
}

export function buildFallbackPinnedTabsFromLists(
  ownedLists: readonly UserListItem[],
  subscribedLists: readonly UserListItem[],
): HomePinnedTabItem[] {
  const ownedPinned = ownedLists.filter((item) => item.isPinned);
  const subPinned = subscribedLists.filter((item) =>
    Boolean(item.subscription?.isPinned ?? item.isPinned),
  );
  return [...ownedPinned, ...subPinned]
    .sort((a, b) => {
      const aOrder = a.subscription?.pinOrder ?? a.pinOrder ?? 0;
      const bOrder = b.subscription?.pinOrder ?? b.pinOrder ?? 0;
      return aOrder - bOrder;
    })
    .map((item, idx) => ({
      id: `list:local:${item.id}`,
      targetType: 'list' as const,
      targetId: item.id,
      pinOrder: item.subscription?.pinOrder ?? item.pinOrder ?? idx + 1,
      label: item.name,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      list: {
        id: item.id,
        name: item.name,
        visibility: item.visibility ?? 'private',
        isOwner: item.isOwner !== false,
        ownerNickname: item.owner?.nickname ?? '',
        membersCount: item.membersCount,
      },
    }));
}
