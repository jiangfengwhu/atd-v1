import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import { ApiError, api, type UserProfile } from '@/lib/api';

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
  onOptimistic?: () => void;
  onSuccess?: (result: FollowToggleResult) => void;
  onRollback?: () => void;
}

export interface UseFollowToggleReturn {
  pendingIds: Set<string>;
  isFollowPending: (targetId: string) => boolean;
  toggleFollow: (params: ToggleFollowParams) => Promise<void>;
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

  const toggleFollow = React.useCallback(
    async ({
      targetId,
      onOptimistic,
      onSuccess,
      onRollback,
    }: ToggleFollowParams) => {
      const { currentUser, onRequireAuth, onToast } = optionsRef.current;
      if (!currentUser) {
        onRequireAuth?.();
        return;
      }
      if (inFlightRef.current.has(targetId)) {
        return;
      }

      inFlightRef.current.add(targetId);
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.add(targetId);
        return next;
      });

      try {
        onOptimistic?.();
        const res = await api.toggleFollow(targetId);
        onSuccess?.(res);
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
        inFlightRef.current.delete(targetId);
        setPendingIds((prev) => {
          if (!prev.has(targetId)) return prev;
          const next = new Set(prev);
          next.delete(targetId);
          return next;
        });
      }
    },
    [],
  );

  return {
    pendingIds,
    isFollowPending,
    toggleFollow,
  };
}
