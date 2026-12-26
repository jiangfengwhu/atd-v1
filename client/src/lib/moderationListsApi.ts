import { requestJson } from '@/lib/apiClient';
import type {
  ModerationListActionMode,
  ModerationListItem,
  ModerationListLimits,
  ModerationListMemberItem,
} from '@/lib/apiTypes';

export const listMyModerationLists = () =>
  requestJson<{
    ownedLists: ModerationListItem[];
    subscriptions: ModerationListItem[];
    limits: ModerationListLimits;
  }>('/api/moderation-lists/mine');

export const getModerationList = (listId: string) =>
  requestJson<{ list: ModerationListItem }>(
    `/api/moderation-lists/${encodeURIComponent(listId)}`,
  );

export const listModerationListMembers = (
  listId: string,
  params?: { limit?: number; offset?: number },
) => {
  const query = new URLSearchParams();
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.offset) query.set('offset', String(params.offset));
  const qs = query.toString();
  return requestJson<{
    listId: string;
    members: ModerationListMemberItem[];
    total: number;
    hasMore: boolean;
    limit: number;
    offset: number;
  }>(
    `/api/moderation-lists/${encodeURIComponent(listId)}/members${qs ? `?${qs}` : ''}`,
  );
};

export const checkModerationListMembers = (
  listId: string,
  userIds: string[],
) => {
  const query = new URLSearchParams();
  if (userIds.length > 0) {
    query.set('userIds', userIds.join(','));
  }
  const qs = query.toString();
  return requestJson<{
    listId: string;
    memberIds: string[];
  }>(
    `/api/moderation-lists/${encodeURIComponent(listId)}/members/check${qs ? `?${qs}` : ''}`,
  );
};

export const createModerationList = (payload: {
  name: string;
  description?: string;
  recommendedMode?: ModerationListActionMode;
}) =>
  requestJson<{ ok: true; list: ModerationListItem }>('/api/moderation-lists', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateModerationList = (
  listId: string,
  payload: {
    name?: string;
    description?: string;
    recommendedMode?: ModerationListActionMode;
  },
) =>
  requestJson<{ ok: true; list: ModerationListItem }>(
    `/api/moderation-lists/${encodeURIComponent(listId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const deleteModerationList = (listId: string) =>
  requestJson<{ ok: true; id: string }>(
    `/api/moderation-lists/${encodeURIComponent(listId)}`,
    {
      method: 'DELETE',
    },
  );

export const addModerationListMember = (listId: string, userId: string) =>
  requestJson<{
    ok: true;
    alreadyMember: boolean;
    listId: string;
    membersCount: number;
    member: ModerationListMemberItem;
  }>(`/api/moderation-lists/${encodeURIComponent(listId)}/members`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });

export const removeModerationListMember = (listId: string, userId: string) =>
  requestJson<{
    ok: true;
    listId: string;
    userId: string;
    membersCount: number;
  }>(
    `/api/moderation-lists/${encodeURIComponent(listId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    },
  );

export const subscribeModerationList = (
  listId: string,
  actionMode: ModerationListActionMode,
) =>
  requestJson<{
    ok: true;
    listId: string;
    subscribed: true;
    actionMode: ModerationListActionMode;
    subscribersCount: number;
    createdAt: string;
    updatedAt: string;
  }>(`/api/moderation-lists/${encodeURIComponent(listId)}/subscription`, {
    method: 'PUT',
    body: JSON.stringify({ actionMode }),
  });

export const unsubscribeModerationList = (listId: string) =>
  requestJson<{
    ok: true;
    listId: string;
    subscribed: false;
    subscribersCount: number;
  }>(`/api/moderation-lists/${encodeURIComponent(listId)}/subscription`, {
    method: 'DELETE',
  });
