import { requestJson } from '@/lib/apiClient';
import type {
  BlockedUserItem,
  HiddenPostsListResponse,
  HidePostResponse,
  MutedThreadsListResponse,
  MutedUserItem,
  MutedWordAction,
  MutedWordActorScope,
  MutedWordContext,
  MutedWordItem,
  MutedWordTarget,
  MuteThreadResponse,
  MyReportsListResponse,
  ReportReasonCategory,
  ReportStatus,
  ReportTargetType,
} from '@/lib/apiTypes';

export const blockUser = (userId: string) =>
  requestJson<{
    ok: true;
    blocked: true;
    isFollowing: false;
    followersCount: number;
    followingCount: number;
  }>(`/api/users/${encodeURIComponent(userId)}/block`, {
    method: 'POST',
  });

export const unblockUser = (userId: string) =>
  requestJson<{ ok: true; blocked: false }>(
    `/api/users/${encodeURIComponent(userId)}/block`,
    { method: 'DELETE' },
  );

export const muteUser = (
  userId: string,
  payload?: { muteNotifications?: boolean; durationHours?: number | null },
) =>
  requestJson<{
    ok: true;
    muted: true;
    muteNotifications: boolean;
    expiresAt: string | null;
  }>(`/api/users/${encodeURIComponent(userId)}/mute`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });

export const unmuteUser = (userId: string) =>
  requestJson<{ ok: true; muted: false }>(
    `/api/users/${encodeURIComponent(userId)}/mute`,
    { method: 'DELETE' },
  );

export const listBlockedUsers = () =>
  requestJson<{ users: BlockedUserItem[] }>('/api/users/me/blocks');

export const listMutedUsers = () =>
  requestJson<{ users: MutedUserItem[] }>('/api/users/me/mutes');

export const listMutedWords = () =>
  requestJson<{ rules: MutedWordItem[]; maxRules: number }>(
    '/api/users/me/muted-words',
  );

export interface MutedWordPayload {
  keyword: string;
  target?: MutedWordTarget;
  actorScope?: MutedWordActorScope;
  action?: MutedWordAction;
  contexts?: MutedWordContext[];
  muteNotifications?: boolean;
  wholeWord?: boolean;
  durationHours?: number | null;
}

export const createMutedWord = (payload: MutedWordPayload) =>
  requestJson<{ ok: true; updated: boolean; rule: MutedWordItem }>(
    '/api/users/me/muted-words',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );

export const updateMutedWord = (ruleId: string, payload: MutedWordPayload) =>
  requestJson<{ ok: true; updated: true; rule: MutedWordItem }>(
    `/api/users/me/muted-words/${encodeURIComponent(ruleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );

export const deleteMutedWord = (ruleId: string) =>
  requestJson<{ ok: true; deleted: boolean }>(
    `/api/users/me/muted-words/${encodeURIComponent(ruleId)}`,
    { method: 'DELETE' },
  );

export const muteThread = (postId: string) =>
  requestJson<MuteThreadResponse>(
    `/api/posts/${encodeURIComponent(postId)}/mute-thread`,
    { method: 'POST' },
  );

export const unmuteThread = (postId: string) =>
  requestJson<MuteThreadResponse>(
    `/api/posts/${encodeURIComponent(postId)}/mute-thread`,
    { method: 'DELETE' },
  );

export const listMutedThreads = (params?: {
  limit?: number;
  offset?: number;
}) => {
  const query = new URLSearchParams();
  if (params?.limit !== undefined) query.set('limit', String(params.limit));
  if (params?.offset !== undefined) query.set('offset', String(params.offset));
  const qs = query.toString();
  return requestJson<MutedThreadsListResponse>(
    `/api/safety/muted-threads${qs ? `?${qs}` : ''}`,
  );
};

export const hidePost = (postId: string) =>
  requestJson<HidePostResponse>(
    `/api/posts/${encodeURIComponent(postId)}/hide`,
    { method: 'POST' },
  );

export const unhidePost = (postId: string) =>
  requestJson<HidePostResponse>(
    `/api/posts/${encodeURIComponent(postId)}/hide`,
    { method: 'DELETE' },
  );

export const listHiddenPosts = (params?: {
  limit?: number;
  offset?: number;
}) => {
  const query = new URLSearchParams();
  if (params?.limit !== undefined) query.set('limit', String(params.limit));
  if (params?.offset !== undefined) query.set('offset', String(params.offset));
  const qs = query.toString();
  return requestJson<HiddenPostsListResponse>(
    `/api/safety/hidden-posts${qs ? `?${qs}` : ''}`,
  );
};

export const submitReport = (payload: {
  targetType: ReportTargetType;
  targetId: string;
  reasonCategory: ReportReasonCategory;
  details?: string;
}) =>
  requestJson<{
    ok: true;
    duplicate: boolean;
    message: string;
    report: {
      id: string;
      targetType: ReportTargetType;
      targetId: string;
      reasonCategory: ReportReasonCategory;
      reasonLabel: string;
      status: ReportStatus;
      statusLabel: string;
      createdAt: string;
    };
  }>('/api/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const listMyReports = (params?: {
  status?: 'all' | ReportStatus;
  limit?: number;
  offset?: number;
}) => {
  const query = new URLSearchParams();
  if (params?.status) query.set('status', params.status);
  if (params?.limit !== undefined) query.set('limit', String(params.limit));
  if (params?.offset !== undefined) query.set('offset', String(params.offset));
  const qs = query.toString();
  return requestJson<MyReportsListResponse>(
    `/api/reports/mine${qs ? `?${qs}` : ''}`,
  );
};
