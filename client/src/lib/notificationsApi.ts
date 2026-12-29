import { requestJson } from '@/lib/apiClient';
import type {
  NotificationActorSummary,
  NotificationItem,
  NotificationPreferences,
  NotificationType,
  UnreadByType,
} from '@/lib/apiTypes';

export const listNotifications = (params?: {
  type?: 'all' | 'filtered' | NotificationType;
  limit?: number;
  offset?: number;
  grouped?: boolean;
  unreadOnly?: boolean;
}) => {
  const sp = new URLSearchParams();
  if (params?.type) sp.set('type', params.type);
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  if (params?.offset !== undefined) sp.set('offset', String(params.offset));
  if (params?.grouped !== undefined) {
    sp.set('grouped', params.grouped ? 'true' : 'false');
  }
  if (params?.unreadOnly) {
    sp.set('unreadOnly', '1');
  }
  const qs = sp.toString();
  return requestJson<{
    notifications: NotificationItem[];
    total: number;
    unreadCount: number;
    unreadByType: UnreadByType;
    filteredCount?: number;
  }>(`/api/notifications${qs ? `?${qs}` : ''}`);
};

export const listNotificationGroupActors = (
  groupKey: string,
  params?: { limit?: number; offset?: number },
) => {
  const sp = new URLSearchParams();
  if (params?.limit !== undefined) sp.set('limit', String(params.limit));
  if (params?.offset !== undefined) sp.set('offset', String(params.offset));
  const qs = sp.toString();
  return requestJson<{
    groupKey: string;
    actors: NotificationActorSummary[];
    total: number;
    hasMore: boolean;
  }>(
    `/api/notifications/groups/${encodeURIComponent(groupKey)}/actors${qs ? `?${qs}` : ''}`,
  );
};

export const getUnreadCount = () =>
  requestJson<{
    notificationsUnread: number;
    unreadByType: UnreadByType;
    filteredCount?: number;
    messagesUnread: number;
    totalUnread: number;
  }>('/api/notifications/unread-count');

export const approveFilteredNotification = (id: string) =>
  requestJson<{
    ok: true;
    id: string;
    alreadyApproved?: boolean;
    notification: NotificationItem | null;
    unreadCount: number;
    unreadByType: UnreadByType;
    filteredCount: number;
  }>(`/api/notifications/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
  });

export const dismissFilteredNotification = (id: string) =>
  requestJson<{
    ok: true;
    id: string;
    filteredCount: number;
  }>(`/api/notifications/filtered/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

export const clearFilteredNotifications = () =>
  requestJson<{
    ok: true;
    deletedCount: number;
    filteredCount: number;
  }>('/api/notifications/filtered', {
    method: 'DELETE',
  });

export const dismissNotification = (
  id: string,
  options?: { groupKey?: string },
) => {
  const sp = new URLSearchParams();
  if (options?.groupKey) {
    sp.set('groupKey', options.groupKey);
  }
  const qs = sp.toString();
  return requestJson<{
    ok: true;
    id: string;
    groupKey?: string;
    deletedCount: number;
    unreadCount: number;
    unreadByType: UnreadByType;
  }>(`/api/notifications/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`, {
    method: 'DELETE',
  });
};

export const clearNotifications = (params?: {
  type?: 'all' | NotificationType;
  unreadOnly?: boolean;
}) => {
  const sp = new URLSearchParams();
  if (params?.type && params.type !== 'all') {
    sp.set('type', params.type);
  }
  if (params?.unreadOnly) {
    sp.set('unreadOnly', 'true');
  }
  const qs = sp.toString();
  return requestJson<{
    ok: true;
    deletedCount: number;
    unreadCount: number;
    unreadByType: UnreadByType;
  }>(`/api/notifications${qs ? `?${qs}` : ''}`, {
    method: 'DELETE',
  });
};

export const markNotificationsRead = (
  payload:
    | { all: true }
    | { ids: string[] }
    | { groupKey: string }
    | { type: 'all' | NotificationType },
) =>
  requestJson<{ ok: true; unreadCount: number; unreadByType: UnreadByType }>(
    '/api/notifications/read',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const markNotificationsUnread = (
  payload: { ids: string[] } | { groupKey: string },
) =>
  requestJson<{ ok: true; unreadCount: number; unreadByType: UnreadByType }>(
    '/api/notifications/unread',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const getNotificationPreferences = () =>
  requestJson<{ preferences: NotificationPreferences }>(
    '/api/notifications/preferences',
  );

export const updateNotificationPreferences = (
  payload: NotificationPreferences,
) =>
  requestJson<{ ok: true; preferences: NotificationPreferences }>(
    '/api/notifications/preferences',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
