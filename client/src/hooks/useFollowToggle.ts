import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import { ApiError } from '@/lib/apiClient';
import type { UserProfile } from '@/lib/apiTypes';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { toggleFollow } from '@/lib/userApi';
import { invalidateUserHoverCardCache } from '@/lib/userHoverCardCache';

export interface FollowToggleResult {
  ok: true;
  following: boolean;
  requested?: boolean;
  followRequestStatus?: 'none' | 'pending';
  followersCount: number;
  followingCount: number;
}

export interface FollowStateInput {
  isFollowing: boolean;
  hasRequestedFollow?: boolean;
  followRequestStatus?: 'none' | 'pending' | null;
  isPrivate?: boolean;
}

export interface OptimisticFollowState {
  prevFollowing: boolean;
  prevRequested: boolean;
  isPrivateTarget: boolean;
  nextFollowing: boolean;
  nextRequested: boolean;
  optimisticDelta: number;
}

export interface ResolvedFollowToggleResponse {
  following: boolean;
  requested: boolean;
  followRequestStatus: 'none' | 'pending';
}

export function computeOptimisticFollowState(
  input: FollowStateInput,
): OptimisticFollowState {
  const prevFollowing = Boolean(input.isFollowing);
  const prevRequested = Boolean(
    !prevFollowing &&
      (input.hasRequestedFollow || input.followRequestStatus === 'pending'),
  );
  const isPrivateTarget = Boolean(input.isPrivate);
  const nextFollowing = prevFollowing ? false : !isPrivateTarget;
  const nextRequested = prevFollowing
    ? false
    : isPrivateTarget
      ? !prevRequested
      : false;
  const optimisticDelta = (nextFollowing ? 1 : 0) - (prevFollowing ? 1 : 0);

  return {
    prevFollowing,
    prevRequested,
    isPrivateTarget,
    nextFollowing,
    nextRequested,
    optimisticDelta,
  };
}

export function resolveFollowToggleResponse(
  res: Pick<
    FollowToggleResult,
    'following' | 'requested' | 'followRequestStatus'
  >,
): ResolvedFollowToggleResponse {
  const following = Boolean(res.following);
  const requested = Boolean(
    !following && (res.requested || res.followRequestStatus === 'pending'),
  );
  return {
    following,
    requested,
    followRequestStatus: requested ? 'pending' : 'none',
  };
}

export function computeFollowCountDeltaCorrection(
  prevFollowing: boolean,
  optimisticDelta: number,
  actualFollowing: boolean,
): number {
  const actualDelta = (actualFollowing ? 1 : 0) - (prevFollowing ? 1 : 0);
  return actualDelta - optimisticDelta;
}

export function getFollowRequestToastMessage(
  prev: { prevFollowing: boolean; prevRequested: boolean },
  res: Pick<
    FollowToggleResult,
    'following' | 'requested' | 'followRequestStatus'
  >,
): string | null {
  const wasFollowing = Boolean(prev.prevFollowing);
  const wasRequested = Boolean(!wasFollowing && prev.prevRequested);
  const resolved = resolveFollowToggleResponse(res);

  if (!wasFollowing && resolved.requested && !wasRequested) {
    return '已发送关注申请，等待对方审批';
  }
  if (wasRequested && !resolved.requested && !resolved.following) {
    return '已撤回关注申请';
  }
  return null;
}

export interface UseFollowToggleOptions {
  currentUser: UserProfile | null;
  onRequireAuth?: RequireAuthHandler;
  onToast?: ShowToastFn;
}

export interface ToggleFollowParams {
  targetId: string;
  prevFollowing?: boolean;
  prevRequested?: boolean;
  invalidateHoverCard?: boolean;
  onOptimistic?: () => void;
  onSuccess?: (result: FollowToggleResult) => void;
  onRollback?: () => void;
}

export interface UseFollowToggleReturn {
  pendingIds: Set<string>;
  isFollowPending: (targetId: string) => boolean;
  toggleFollow: (params: ToggleFollowParams) => Promise<void>;
}

export interface ExecuteFollowToggleDeps {
  toggleFollowApi?: (targetId: string) => Promise<FollowToggleResult>;
  invalidateHoverCardCache?: (userId?: string) => void;
  getLatestOptions?: () => UseFollowToggleOptions;
}

async function runFollowToggleRequest(
  params: ToggleFollowParams,
  getOptions: () => UseFollowToggleOptions,
  inFlight: Set<string>,
  onPendingChange?: (targetId: string, pending: boolean) => void,
  deps: ExecuteFollowToggleDeps = {},
): Promise<void> {
  const {
    targetId,
    prevFollowing,
    prevRequested,
    invalidateHoverCard = true,
    onOptimistic,
    onSuccess,
    onRollback,
  } = params;
  const toggleFollowApi = deps.toggleFollowApi ?? toggleFollow;
  const invalidateHoverCardCache =
    deps.invalidateHoverCardCache ?? invalidateUserHoverCardCache;

  if (inFlight.has(targetId)) {
    return;
  }

  inFlight.add(targetId);
  onPendingChange?.(targetId, true);

  try {
    onOptimistic?.();
    const res = await toggleFollowApi(targetId);
    if (invalidateHoverCard) {
      invalidateHoverCardCache(targetId);
    }
    onSuccess?.(res);
    if (prevFollowing !== undefined || prevRequested !== undefined) {
      const toastMessage = getFollowRequestToastMessage(
        {
          prevFollowing: Boolean(prevFollowing),
          prevRequested: Boolean(prevRequested),
        },
        res,
      );
      if (toastMessage) {
        getOptions().onToast?.(toastMessage);
      }
    }
  } catch (err) {
    onRollback?.();
    if (err instanceof ApiError && err.kind === 'unauthorized') {
      return;
    }
    getOptions().onToast?.(
      err instanceof ApiError ? err.message : '关注操作失败，请稍后重试',
      'error',
    );
  } finally {
    inFlight.delete(targetId);
    onPendingChange?.(targetId, false);
  }
}

export async function executeFollowToggle(
  params: ToggleFollowParams,
  options: UseFollowToggleOptions,
  inFlight: Set<string>,
  onPendingChange?: (targetId: string, pending: boolean) => void,
  deps: ExecuteFollowToggleDeps = {},
): Promise<void> {
  const getOptions = deps.getLatestOptions ?? (() => options);
  const { currentUser, onRequireAuth } = getOptions();

  if (!currentUser) {
    onRequireAuth?.(() => {
      void runFollowToggleRequest(
        params,
        getOptions,
        inFlight,
        onPendingChange,
        deps,
      );
    }, AUTH_PROMPT_CONTEXTS.follow);
    return;
  }

  await runFollowToggleRequest(
    params,
    getOptions,
    inFlight,
    onPendingChange,
    deps,
  );
}

export function useFollowToggle(
  options: UseFollowToggleOptions,
): UseFollowToggleReturn {
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const [pendingIds, setPendingIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const inFlightRef = React.useRef<Set<string>>(new Set());

  const isFollowPending = React.useCallback(
    (targetId: string) => pendingIds.has(targetId),
    [pendingIds],
  );

  const toggleFollow = React.useCallback(async (params: ToggleFollowParams) => {
    await executeFollowToggle(
      params,
      optionsRef.current,
      inFlightRef.current,
      (targetId, pending) => {
        setPendingIds((prev) => {
          if (pending) {
            const next = new Set(prev);
            next.add(targetId);
            return next;
          }
          if (!prev.has(targetId)) return prev;
          const next = new Set(prev);
          next.delete(targetId);
          return next;
        });
      },
      {
        getLatestOptions: () => optionsRef.current,
      },
    );
  }, []);

  return {
    pendingIds,
    isFollowPending,
    toggleFollow,
  };
}
