import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import { ApiError, api, type UserProfile } from '@/lib/api';
import { invalidateUserHoverCardCache } from '@/lib/userHoverCardCache';

export interface FollowToggleResult {
  ok: true;
  following: boolean;
  requested?: boolean;
  followRequestStatus?: 'none' | 'pending';
  followersCount: number;
  followingCount: number;
}

export interface UseFollowToggleOptions {
  currentUser: UserProfile | null;
  onRequireAuth?: () => void;
  onToast?: ShowToastFn;
}

export interface ToggleFollowParams {
  targetId: string;
  prevFollowing?: boolean;
  prevRequested?: boolean;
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
}

export async function executeFollowToggle(
  params: ToggleFollowParams,
  options: UseFollowToggleOptions,
  inFlight: Set<string>,
  onPendingChange?: (targetId: string, pending: boolean) => void,
  deps: ExecuteFollowToggleDeps = {},
): Promise<void> {
  const {
    targetId,
    prevFollowing,
    prevRequested,
    onOptimistic,
    onSuccess,
    onRollback,
  } = params;
  const { currentUser, onRequireAuth, onToast } = options;
  const toggleFollowApi = deps.toggleFollowApi ?? api.toggleFollow;
  const invalidateHoverCardCache =
    deps.invalidateHoverCardCache ?? invalidateUserHoverCardCache;

  if (!currentUser) {
    onRequireAuth?.();
    return;
  }
  if (inFlight.has(targetId)) {
    return;
  }

  inFlight.add(targetId);
  onPendingChange?.(targetId, true);

  try {
    onOptimistic?.();
    const res = await toggleFollowApi(targetId);
    invalidateHoverCardCache(targetId);
    onSuccess?.(res);
    if (prevFollowing !== undefined || prevRequested !== undefined) {
      const wasFollowing = Boolean(prevFollowing);
      const wasRequested = Boolean(!wasFollowing && prevRequested);
      const resRequested = Boolean(
        !res.following &&
          (res.requested || res.followRequestStatus === 'pending'),
      );
      if (!wasFollowing && resRequested && !wasRequested) {
        onToast?.('已发送关注申请，等待对方审批');
      } else if (wasRequested && !resRequested && !res.following) {
        onToast?.('已撤回关注申请');
      }
    }
  } catch (err) {
    onRollback?.();
    if (err instanceof ApiError && err.kind === 'unauthorized') {
      return;
    }
    onToast?.(
      err instanceof ApiError ? err.message : '关注操作失败，请稍后重试',
      'error',
    );
  } finally {
    inFlight.delete(targetId);
    onPendingChange?.(targetId, false);
  }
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
    );
  }, []);

  return {
    pendingIds,
    isFollowPending,
    toggleFollow,
  };
}
