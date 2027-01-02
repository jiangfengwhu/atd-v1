import * as React from 'react';
import { ApiError } from '@/lib/apiClient';

export type ProfileCurationToastFn = (
  msg: string,
  variant?: 'success' | 'error' | 'info',
) => void;

export interface ProfileCurationLoadContext {
  isMountedRef: React.MutableRefObject<boolean>;
}

export interface UseProfileCurationListOptions<T> {
  initialItems?: T[];
  loadItems: (ctx: ProfileCurationLoadContext) => Promise<T[]>;
  loadErrorMessage: string;
  reorderItems: (nextItems: T[]) => Promise<T[]>;
  onItemsSynced?: (nextItems: T[]) => void;
  onToast?: ProfileCurationToastFn;
  busy?: boolean;
}

export function moveCurationItem<T>(
  items: readonly T[],
  index: number,
  direction: -1 | 1,
): T[] | null {
  const targetIndex = index + direction;
  if (
    index < 0 ||
    index >= items.length ||
    targetIndex < 0 ||
    targetIndex >= items.length
  ) {
    return null;
  }
  const nextOrder = [...items];
  const [moved] = nextOrder.splice(index, 1);
  nextOrder.splice(targetIndex, 0, moved);
  return nextOrder;
}

export function useProfileCurationList<T>({
  initialItems,
  loadItems,
  loadErrorMessage,
  reorderItems,
  onItemsSynced,
  onToast,
  busy = false,
}: UseProfileCurationListOptions<T>) {
  const [items, setItems] = React.useState<T[]>(initialItems ?? []);
  const [loading, setLoading] = React.useState(false);
  const [reordering, setReordering] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isMountedRef = React.useRef(true);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const syncItems = React.useCallback(
    (nextItems: T[]) => {
      setItems(nextItems);
      onItemsSynced?.(nextItems);
    },
    [onItemsSynced],
  );

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const nextItems = await loadItems({ isMountedRef });
      if (!isMountedRef.current) return;
      setItems(nextItems);
    } catch (err) {
      if (!isMountedRef.current) return;
      setError(err instanceof ApiError ? err.message : loadErrorMessage);
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [loadItems, loadErrorMessage]);

  const handleMove = React.useCallback(
    async (index: number, direction: -1 | 1) => {
      if (busy || reordering) {
        return;
      }
      const nextOrder = moveCurationItem(items, index, direction);
      if (!nextOrder) {
        return;
      }
      const prevItems = items;
      setReordering(true);
      setError(null);
      setItems(nextOrder);
      try {
        const syncedItems = await reorderItems(nextOrder);
        if (!isMountedRef.current) return;
        syncItems(syncedItems);
      } catch (err) {
        if (!isMountedRef.current) return;
        setItems(prevItems);
        const msg =
          err instanceof ApiError ? err.message : '更新排序失败，请稍后重试';
        setError(msg);
        onToast?.(msg, 'error');
      } finally {
        if (isMountedRef.current) {
          setReordering(false);
        }
      }
    },
    [busy, items, onToast, reorderItems, reordering, syncItems],
  );

  return {
    items,
    setItems,
    syncItems,
    loading,
    reordering,
    error,
    setError,
    isMountedRef,
    loadData,
    handleMove,
  };
}
