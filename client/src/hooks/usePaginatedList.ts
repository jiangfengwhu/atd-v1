import * as React from 'react';
import { ApiError } from '@/lib/apiClient';

export interface PaginatedPageResult<T> {
  items: T[];
  total: number;
  hasMore?: boolean;
}

export interface UsePaginatedListOptions<T> {
  pageSize: number;
  getId: (item: T) => string;
  fetchPage: (
    offset: number,
    limit: number,
    isCurrent: () => boolean,
  ) => Promise<PaginatedPageResult<T>>;
  defaultErrorMessage?: string;
  initialLoading?: boolean;
}

export interface UsePaginatedListReturn<T> {
  items: T[];
  total: number;
  baseOffset: number;
  hasMore: boolean;
  hasLoaded: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  errorStatus: number | null;
  loadMoreError: string | null;
  loadInitial: (
    overrideFetch?: (
      offset: number,
      limit: number,
      isCurrent: () => boolean,
    ) => Promise<PaginatedPageResult<T>>,
    initialOffset?: number,
  ) => Promise<void>;
  refreshSilent: (
    overrideFetch?: (
      offset: number,
      limit: number,
      isCurrent: () => boolean,
    ) => Promise<PaginatedPageResult<T>>,
    options?: { preserveTail?: boolean },
  ) => Promise<boolean>;
  loadMore: () => Promise<void>;
  reset: () => void;
  setItems: React.Dispatch<React.SetStateAction<T[]>>;
  setTotal: React.Dispatch<React.SetStateAction<number>>;
  setHasMore: React.Dispatch<React.SetStateAction<boolean>>;
  prependItem: (item: T, incrementTotal?: boolean) => void;
  insertItemAt: (item: T, index: number, incrementTotal?: boolean) => void;
  removeItem: (id: string, decrementTotal?: boolean) => void;
}

function deduplicateItems<T>(
  existing: T[],
  incoming: T[],
  getId: (item: T) => string,
): T[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map(getId));
  const uniqueIncoming: T[] = [];
  for (const item of incoming) {
    const key = getId(item);
    if (!seen.has(key)) {
      seen.add(key);
      uniqueIncoming.push(item);
    }
  }
  if (uniqueIncoming.length === 0) return existing;
  return [...existing, ...uniqueIncoming];
}

export function usePaginatedList<T>({
  pageSize,
  getId,
  fetchPage,
  defaultErrorMessage = '加载失败，请稍后重试',
  initialLoading = false,
}: UsePaginatedListOptions<T>): UsePaginatedListReturn<T> {
  const [items, setItemsState] = React.useState<T[]>([]);
  const [total, setTotalState] = React.useState(0);
  const [baseOffset, setBaseOffset] = React.useState(0);
  const [hasMore, setHasMoreState] = React.useState(false);
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(initialLoading);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errorStatus, setErrorStatus] = React.useState<number | null>(null);
  const [loadMoreError, setLoadMoreError] = React.useState<string | null>(null);

  const itemsRef = React.useRef<T[]>([]);
  const totalRef = React.useRef(0);
  const baseOffsetRef = React.useRef(0);
  const hasMoreRef = React.useRef(false);
  const hasLoadedRef = React.useRef(false);
  const loadingRef = React.useRef(initialLoading);
  const loadingMoreRef = React.useRef(false);
  const requestSeqRef = React.useRef(0);

  const fetchPageRef = React.useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  const getIdRef = React.useRef(getId);
  getIdRef.current = getId;
  const defaultErrorRef = React.useRef(defaultErrorMessage);
  defaultErrorRef.current = defaultErrorMessage;

  React.useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
    };
  }, []);

  const setItems: React.Dispatch<React.SetStateAction<T[]>> = React.useCallback(
    (updater) => {
      setItemsState((prev) => {
        const next =
          typeof updater === 'function'
            ? (updater as (p: T[]) => T[])(prev)
            : updater;
        itemsRef.current = next;
        return next;
      });
    },
    [],
  );

  const setTotal: React.Dispatch<React.SetStateAction<number>> =
    React.useCallback((updater) => {
      setTotalState((prev) => {
        const next =
          typeof updater === 'function'
            ? (updater as (p: number) => number)(prev)
            : updater;
        totalRef.current = next;
        return next;
      });
    }, []);

  const setHasMore: React.Dispatch<React.SetStateAction<boolean>> =
    React.useCallback((updater) => {
      if (typeof updater === 'boolean') {
        hasMoreRef.current = updater;
      }
      setHasMoreState((prev) => {
        const next =
          typeof updater === 'function'
            ? (updater as (p: boolean) => boolean)(prev)
            : updater;
        hasMoreRef.current = next;
        return next;
      });
    }, []);

  const reset = React.useCallback(() => {
    requestSeqRef.current += 1;
    itemsRef.current = [];
    totalRef.current = 0;
    baseOffsetRef.current = 0;
    hasMoreRef.current = false;
    hasLoadedRef.current = false;
    loadingRef.current = false;
    loadingMoreRef.current = false;
    setItemsState([]);
    setTotalState(0);
    setBaseOffset(0);
    setHasMoreState(false);
    setHasLoaded(false);
    setLoading(false);
    setLoadingMore(false);
    setError(null);
    setErrorStatus(null);
    setLoadMoreError(null);
  }, []);

  const loadInitial = React.useCallback(
    async (
      overrideFetch?: (
        offset: number,
        limit: number,
        isCurrent: () => boolean,
      ) => Promise<PaginatedPageResult<T>>,
      initialOffset = 0,
    ) => {
      const seq = ++requestSeqRef.current;
      const isCurrent = () => seq === requestSeqRef.current;
      const safeOffset = Math.max(0, Math.floor(initialOffset));
      loadingRef.current = true;
      loadingMoreRef.current = false;
      itemsRef.current = [];
      totalRef.current = 0;
      baseOffsetRef.current = safeOffset;
      hasMoreRef.current = false;
      hasLoadedRef.current = false;
      setItemsState([]);
      setTotalState(0);
      setBaseOffset(safeOffset);
      setHasMoreState(false);
      setHasLoaded(false);
      setLoading(true);
      setLoadingMore(false);
      setError(null);
      setErrorStatus(null);
      setLoadMoreError(null);

      try {
        const fetcher = overrideFetch ?? fetchPageRef.current;
        const res = await fetcher(safeOffset, pageSize, isCurrent);
        if (!isCurrent()) return;

        const deduped = deduplicateItems([], res.items, getIdRef.current);
        const nextTotal = Math.max(res.total, safeOffset + deduped.length);
        const nextHasMore =
          res.hasMore !== undefined
            ? res.hasMore && res.items.length > 0
            : res.items.length > 0 && safeOffset + res.items.length < nextTotal;

        itemsRef.current = deduped;
        totalRef.current = nextTotal;
        hasMoreRef.current = nextHasMore;
        hasLoadedRef.current = true;
        setItemsState(deduped);
        setTotalState(nextTotal);
        setHasMoreState(nextHasMore);
        setHasLoaded(true);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(
          err instanceof ApiError ? err.message : defaultErrorRef.current,
        );
        setErrorStatus(err instanceof ApiError ? err.status : null);
      } finally {
        if (seq === requestSeqRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [pageSize],
  );

  const refreshSilent = React.useCallback(
    async (
      overrideFetch?: (
        offset: number,
        limit: number,
        isCurrent: () => boolean,
      ) => Promise<PaginatedPageResult<T>>,
      options?: { preserveTail?: boolean },
    ): Promise<boolean> => {
      if (loadingRef.current) return false;
      const seq = ++requestSeqRef.current;
      const isCurrent = () => seq === requestSeqRef.current;
      const safeOffset = baseOffsetRef.current;

      try {
        const fetcher = overrideFetch ?? fetchPageRef.current;
        const res = await fetcher(safeOffset, pageSize, isCurrent);
        if (!isCurrent()) return false;

        const fresh = deduplicateItems([], res.items, getIdRef.current);
        const merged =
          options?.preserveTail || itemsRef.current.length > pageSize
            ? deduplicateItems(fresh, itemsRef.current, getIdRef.current)
            : fresh;
        const nextTotal = Math.max(res.total, safeOffset + merged.length);
        const nextHasMore =
          res.hasMore !== undefined
            ? res.hasMore && res.items.length > 0
            : res.items.length > 0 && safeOffset + merged.length < nextTotal;

        itemsRef.current = merged;
        totalRef.current = nextTotal;
        hasMoreRef.current = nextHasMore;
        setItemsState(merged);
        setTotalState(nextTotal);
        setHasMoreState(nextHasMore);
        setError(null);
        setErrorStatus(null);
        return true;
      } catch {
        // Silent refresh ignores transient network failures without clearing existing items
        return false;
      }
    },
    [pageSize],
  );

  const loadMore = React.useCallback(async () => {
    if (loadingRef.current || loadingMoreRef.current || !hasMoreRef.current) {
      return;
    }

    const seq = requestSeqRef.current;
    const isCurrent = () => seq === requestSeqRef.current;
    const offset = baseOffsetRef.current + itemsRef.current.length;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const res = await fetchPageRef.current(offset, pageSize, isCurrent);
      if (!isCurrent()) return;

      const merged = deduplicateItems(
        itemsRef.current,
        res.items,
        getIdRef.current,
      );
      const nextTotal = Math.max(
        res.total,
        baseOffsetRef.current + merged.length,
      );
      const nextHasMore =
        res.hasMore !== undefined
          ? res.hasMore && res.items.length > 0
          : res.items.length > 0 && offset + res.items.length < nextTotal;

      itemsRef.current = merged;
      totalRef.current = nextTotal;
      hasMoreRef.current = nextHasMore;
      setItemsState(merged);
      setTotalState(nextTotal);
      setHasMoreState(nextHasMore);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setLoadMoreError(
        err instanceof ApiError ? err.message : defaultErrorRef.current,
      );
    } finally {
      if (seq === requestSeqRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [pageSize]);

  const prependItem = React.useCallback((item: T, incrementTotal = true) => {
    const id = getIdRef.current(item);
    const existed = itemsRef.current.some(
      (existing) => getIdRef.current(existing) === id,
    );
    setItemsState((prev) => {
      const without = prev.filter(
        (existing) => getIdRef.current(existing) !== id,
      );
      const next = [item, ...without];
      itemsRef.current = next;
      return next;
    });
    if (incrementTotal && !existed) {
      setTotalState((prev) => {
        const next = prev + 1;
        totalRef.current = next;
        return next;
      });
    }
  }, []);

  const insertItemAt = React.useCallback(
    (item: T, index: number, incrementTotal = true) => {
      const id = getIdRef.current(item);
      const existed = itemsRef.current.some(
        (existing) => getIdRef.current(existing) === id,
      );
      setItemsState((prev) => {
        const existingIdx = prev.findIndex(
          (existing) => getIdRef.current(existing) === id,
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = item;
          itemsRef.current = next;
          return next;
        }
        const safeIndex = Math.max(0, Math.min(index, prev.length));
        const next = [
          ...prev.slice(0, safeIndex),
          item,
          ...prev.slice(safeIndex),
        ];
        itemsRef.current = next;
        return next;
      });
      if (incrementTotal && !existed) {
        setTotalState((prev) => {
          const next = prev + 1;
          totalRef.current = next;
          return next;
        });
      }
    },
    [],
  );

  const removeItem = React.useCallback((id: string, decrementTotal = true) => {
    const nextItems = itemsRef.current.filter(
      (item) => getIdRef.current(item) !== id,
    );
    if (nextItems.length === itemsRef.current.length) return;
    itemsRef.current = nextItems;
    setItemsState(nextItems);
    if (decrementTotal) {
      const nextTotal = Math.max(0, totalRef.current - 1);
      totalRef.current = nextTotal;
      setTotalState(nextTotal);
      if (baseOffsetRef.current + nextItems.length >= nextTotal) {
        hasMoreRef.current = false;
        setHasMoreState(false);
      }
    }
  }, []);

  return {
    items,
    total,
    baseOffset,
    hasMore,
    hasLoaded,
    loading,
    loadingMore,
    error,
    errorStatus,
    loadMoreError,
    loadInitial,
    refreshSilent,
    loadMore,
    reset,
    setItems,
    setTotal,
    setHasMore,
    prependItem,
    insertItemAt,
    removeItem,
  };
}
