import type { UserProfile, UserStarterPackMember } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  getLoggedOutRestrictedMessage,
  isLoggedOutRestrictedError,
} from '@/lib/restrictedAuth';

export type StarterPackLoadStatus =
  'loading' | 'ready' | 'not_found' | 'auth_required' | 'error';

export const DEFAULT_LOAD_ERROR_MESSAGE = '加载关注包详情失败，请重试';
export const DEFAULT_RESTRICTED_STARTER_PACK_MESSAGE =
  '该关注包创建者已设置对未登录访客隐藏主页与动态，请登录后查看';

export function classifyStarterPackLoadError(err: unknown): {
  status: 'not_found' | 'auth_required' | 'error';
  errorMessage: string | null;
} {
  if (err instanceof ApiError && err.status === 404) {
    return { status: 'not_found', errorMessage: null };
  }
  if (isLoggedOutRestrictedError(err)) {
    return {
      status: 'auth_required',
      errorMessage: getLoggedOutRestrictedMessage(
        err,
        DEFAULT_RESTRICTED_STARTER_PACK_MESSAGE,
      ),
    };
  }
  return {
    status: 'error',
    errorMessage:
      err instanceof ApiError && err.message.trim().length > 0
        ? err.message
        : DEFAULT_LOAD_ERROR_MESSAGE,
  };
}

export function computeStarterPackFollowState(
  user: Pick<UserProfile, 'id'> | null,
  members: ReadonlyArray<
    Pick<UserStarterPackMember, 'isSelf' | 'isFollowing' | 'hasRequestedFollow'>
  >,
): {
  eligibleUnfollowedCount: number;
  isAllFollowed: boolean;
} {
  const eligibleUnfollowedCount = members.filter(
    (m) => !m.isSelf && !m.isFollowing && !m.hasRequestedFollow,
  ).length;
  const isAllFollowed = Boolean(
    user && members.length > 0 && eligibleUnfollowedCount === 0,
  );
  return { eligibleUnfollowedCount, isAllFollowed };
}

export function shouldSkipViewerReload(params: {
  isSamePack: boolean;
  hasPendingPostAuth: boolean;
}): boolean {
  return params.isSamePack && params.hasPendingPostAuth;
}
