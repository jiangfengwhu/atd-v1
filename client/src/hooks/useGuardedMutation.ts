import * as React from 'react';
import { ApiError } from '@/lib/api';
import { toPlainErrorMessage, useToast } from '@/components/ui/toast';

export interface GuardedMutationOptions<TResult, TSnapshot = void> {
  /** Unique key per entity+action (e.g. `like:${postId}`) to prevent double-submit races. */
  key: string;
  /** Async API request to execute. */
  mutationFn: () => Promise<TResult>;
  /** Optional optimistic UI update executed immediately before awaiting mutationFn. */
  onOptimistic?: () => TSnapshot;
  /** Applied when mutationFn resolves. */
  onSuccess?: (result: TResult) => void;
  /** Restores prior UI state when mutationFn rejects. */
  onRollback?: (snapshot: TSnapshot) => void;
  /** Called when the server responds with HTTP 401. */
  onUnauthorized?: () => void;
  /** Plain-language Chinese fallback error copy for non-401 failures. */
  errorMessage: string;
  /** Whether to show a retry action button in the error toast (default: true). */
  retryable?: boolean;
}

export function useGuardedMutation() {
  const { showToast } = useToast();
  const inFlightRef = React.useRef<Set<string>>(new Set());
  const [pendingKeys, setPendingKeys] = React.useState<Set<string>>(() => new Set());

  const isPending = React.useCallback(
    (key: string) => pendingKeys.has(key),
    [pendingKeys]
  );

  const run = React.useCallback(
    async <TResult, TSnapshot = void>(
      options: GuardedMutationOptions<TResult, TSnapshot>
    ): Promise<TResult | undefined> => {
      const { key } = options;
      if (inFlightRef.current.has(key)) {
        return undefined;
      }

      inFlightRef.current.add(key);
      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });

      const snapshot = options.onOptimistic?.();

      try {
        const result = await options.mutationFn();
        options.onSuccess?.(result);
        return result;
      } catch (err) {
        options.onRollback?.(snapshot as TSnapshot);

        if (err instanceof ApiError && err.status === 401) {
          options.onUnauthorized?.();
          return undefined;
        }

        const message = toPlainErrorMessage(err, options.errorMessage);
        showToast({
          message,
          variant: 'error',
          action:
            options.retryable === false
              ? undefined
              : {
                  label: '重试',
                  onClick: () => {
                    void run(options);
                  },
                },
        });
        return undefined;
      } finally {
        inFlightRef.current.delete(key);
        setPendingKeys((prev) => {
          if (!prev.has(key)) return prev;
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [showToast]
  );

  return { run, isPending };
}
