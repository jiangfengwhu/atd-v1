import {
  ApiError,
  type UserProfile,
  type UserStarterPackMember,
} from '@/lib/api';

export type StarterPackLoadStatus = 'loading' | 'ready' | 'not_found' | 'error';

export const DEFAULT_LOAD_ERROR_MESSAGE = '加载关注包详情失败，请重试';

export function classifyStarterPackLoadError(err: unknown): {
  status: 'not_found' | 'error';
  errorMessage: string | null;
} {
  if (err instanceof ApiError && err.status === 404) {
    return { status: 'not_found', errorMessage: null };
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

export interface StarterPackSeqCoordinator {
  nextSeq(): number;
  isCurrent(seq: number): boolean;
  invalidate(): void;
  readonly hasPendingPostAuth: boolean;
  runPostAuth(
    action: () => Promise<void>,
    silentRefresh: () => Promise<void>,
  ): Promise<void>;
}

export function createStarterPackSeqCoordinator(): StarterPackSeqCoordinator {
  let seq = 0;
  let pendingPostAuth = false;

  return {
    nextSeq() {
      seq += 1;
      return seq;
    },
    isCurrent(candidate: number) {
      return candidate === seq;
    },
    invalidate() {
      seq += 1;
    },
    get hasPendingPostAuth() {
      return pendingPostAuth;
    },
    async runPostAuth(action, silentRefresh) {
      pendingPostAuth = true;
      seq += 1;
      const actionSeq = seq;
      try {
        await action();
        if (seq === actionSeq) {
          await silentRefresh();
        }
      } finally {
        pendingPostAuth = false;
      }
    },
  };
}
