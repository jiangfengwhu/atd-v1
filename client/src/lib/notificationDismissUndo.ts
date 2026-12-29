import type { NotificationType, UnreadByType } from './apiTypes';
import {
  getNotificationItemKey,
  isGroupedNotificationCard,
  type NotificationItemLike,
} from './notificationGrouping';

export const DISMISS_UNDO_DELAY_MS = 5000;

export interface ClearNotificationsCopy {
  buttonLabel: string;
  dialogTitle: string;
  dialogDescription: string;
  confirmLabel: string;
  successToast: string;
}

export function getClearNotificationsCopy(params: {
  filter: 'all' | NotificationType;
  tabLabel: string;
  unreadOnly: boolean;
}): ClearNotificationsCopy {
  const { filter, tabLabel, unreadOnly } = params;
  const isAllScope = filter === 'all';

  if (unreadOnly) {
    return {
      buttonLabel: '清空未读通知',
      dialogTitle: isAllScope
        ? '确认清空未读通知？'
        : `确认清空「${tabLabel}」未读通知？`,
      dialogDescription: isAllScope
        ? '仅永久清空主通知流中的当前未读通知，已读历史通知将完整保留，清空后无法恢复，已过滤通知不受影响。'
        : `仅永久清空主通知流中「${tabLabel}」分类下的当前未读通知，已读历史通知与其他分类将完整保留，清空后无法恢复。`,
      confirmLabel: '确认清空未读',
      successToast: isAllScope
        ? '已清空全部未读通知，已读历史已保留'
        : `已清空「${tabLabel}」中的未读通知，已读历史已保留`,
    };
  }

  return {
    buttonLabel: '清空通知',
    dialogTitle: isAllScope
      ? '确认清空全部通知？'
      : `确认清空全部「${tabLabel}」通知？`,
    dialogDescription: isAllScope
      ? '将永久清空主通知流中含已读历史在内的全部通知，清空后无法恢复，已过滤通知不受影响。'
      : `将永久清空主通知流中含已读历史在内的全部「${tabLabel}」通知，清空后无法恢复，其他分类与已过滤通知不受影响。`,
    confirmLabel: '确认清空',
    successToast: isAllScope
      ? '已清空全部通知'
      : `已清空全部「${tabLabel}」通知`,
  };
}

export function getNotificationGroupedCount(
  item: Pick<NotificationItemLike, 'actorCount' | 'notificationCount'>,
): number {
  return Math.max(1, item.notificationCount ?? item.actorCount ?? 1);
}

export function shouldUseGroupDismiss(item: NotificationItemLike): boolean {
  return (
    Boolean(item.groupKey) &&
    (isGroupedNotificationCard(item) || (item.notificationCount ?? 1) > 1)
  );
}

export function computeDismissUnreadDelta(
  item: Pick<
    NotificationItemLike,
    'isRead' | 'type' | 'actorCount' | 'notificationCount' | 'groupKey'
  >,
  unreadByType: UnreadByType,
): number {
  if (item.isRead) return 0;
  const typeUnread = unreadByType[item.type] ?? 0;
  if (typeUnread <= 0) return 0;
  const isGrouped =
    Boolean(item.groupKey) &&
    ((item.notificationCount ?? 1) > 1 || (item.actorCount ?? 1) > 1);
  const estimated = isGrouped ? getNotificationGroupedCount(item) : 1;
  return Math.min(typeUnread, estimated);
}

export function applyUnreadDelta(
  unreadCount: number,
  unreadByType: UnreadByType,
  type: NotificationType,
  delta: number,
): { unreadCount: number; unreadByType: UnreadByType } {
  if (delta === 0) {
    return { unreadCount, unreadByType };
  }
  const nextUnreadCount = Math.max(0, unreadCount + delta);
  const nextTypeCount = Math.max(0, (unreadByType[type] ?? 0) + delta);
  return {
    unreadCount: nextUnreadCount,
    unreadByType: {
      ...unreadByType,
      [type]: nextTypeCount,
    },
  };
}

export function insertNotificationAtIndex<T extends NotificationItemLike>(
  items: T[],
  item: T,
  index: number,
): { items: T[]; inserted: boolean } {
  const itemKey = getNotificationItemKey(item);
  const existingIdx = items.findIndex(
    (existing) => getNotificationItemKey(existing) === itemKey,
  );
  if (existingIdx !== -1) {
    const next = [...items];
    next[existingIdx] = item;
    return { items: next, inserted: false };
  }
  const clampedIndex = Math.max(0, Math.min(index, items.length));
  const next = [
    ...items.slice(0, clampedIndex),
    item,
    ...items.slice(clampedIndex),
  ];
  return { items: next, inserted: true };
}

export function formatDismissUndoBannerMessage(params: {
  isGrouped: boolean;
  groupedCount: number;
  remainingSeconds: number;
}): string {
  const sec = Math.max(1, Math.ceil(params.remainingSeconds));
  if (params.isGrouped && params.groupedCount > 1) {
    return `已移除这组 ${params.groupedCount} 条通知（${sec} 秒后永久删除）`;
  }
  return `已移除该通知（${sec} 秒后永久删除）`;
}
