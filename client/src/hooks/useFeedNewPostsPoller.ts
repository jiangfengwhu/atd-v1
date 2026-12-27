import * as React from 'react';
import type { PostItem } from '@/lib/apiTypes';
import {
  type CheckNewPostsParams,
  type CheckNewPostsResponse,
  checkNewPosts,
  type FeedNewPostsHeadItem,
} from '@/lib/feedApi';

export const FEED_NEW_POSTS_BASE_POLL_MS = 45_000;
export const FEED_NEW_POSTS_MAX_POLL_MS = 300_000;
export const FEED_NEW_POSTS_VISIBILITY_THROTTLE_MS = 15_000;
export const FEED_NEW_POSTS_HEAD_CAP = 20;

export interface FeedCursor {
  afterAt: string;
  afterId: string;
}

export function getPostFeedSortTimestamp(post: PostItem): string | null {
  return post.repostedBy?.repostedAt || post.createdAt || null;
}

export function compareFeedCursors(a: FeedCursor, b: FeedCursor): number {
  if (a.afterAt !== b.afterAt) {
    return a.afterAt > b.afterAt ? 1 : -1;
  }
  if (a.afterId !== b.afterId) {
    return a.afterId > b.afterId ? 1 : -1;
  }
  return 0;
}

export function pickNewerFeedCursor(
  a: FeedCursor | null,
  b: FeedCursor | null,
): FeedCursor | null {
  if (!a) return b;
  if (!b) return a;
  return compareFeedCursors(a, b) >= 0 ? a : b;
}

export function getLatestCursorFromPollResponse(
  response: CheckNewPostsResponse,
): FeedCursor | null {
  let latest: FeedCursor | null =
    response.latestAt && response.latestPostId
      ? { afterAt: response.latestAt, afterId: response.latestPostId }
      : null;

  if (response.mode === 'public-head') {
    for (const item of response.items) {
      if (!item.createdAt || !item.id) continue;
      latest = pickNewerFeedCursor(latest, {
        afterAt: item.createdAt,
        afterId: item.id,
      });
    }
  }

  return latest;
}

export function getFeedTopCursor(
  posts: readonly PostItem[],
): FeedCursor | null {
  for (const post of posts) {
    const ts = getPostFeedSortTimestamp(post);
    if (ts) {
      return { afterAt: ts, afterId: post.id };
    }
  }
  return null;
}

export function computeNewPostsFromPublicHead(
  items: readonly FeedNewPostsHeadItem[],
  baseline: FeedCursor | null,
  existingIds: ReadonlySet<string>,
): { count: number; hasMore: boolean } {
  let count = 0;
  for (const item of items) {
    if (existingIds.has(item.id)) {
      continue;
    }
    if (!baseline) {
      count += 1;
      continue;
    }
    const isNewer =
      item.createdAt > baseline.afterAt ||
      (item.createdAt === baseline.afterAt && item.id > baseline.afterId);
    if (isNewer) {
      count += 1;
    }
  }
  const hasMore =
    items.length >= FEED_NEW_POSTS_HEAD_CAP && count >= FEED_NEW_POSTS_HEAD_CAP;
  return {
    count: Math.min(count, FEED_NEW_POSTS_HEAD_CAP),
    hasMore,
  };
}

export interface CanPollNewPostsOptions {
  activeNav: string;
  loading: boolean;
  hasLoaded: boolean;
  sort: 'latest' | 'hot' | 'following';
  activeListId: string;
  page: number;
  activeQuery: string;
  authorFilter: string;
  untilFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  authLoaded: boolean;
  isAuthenticated: boolean;
  isDocumentHidden: boolean;
  isOnline: boolean;
}

export function canPollNewPosts(options: CanPollNewPostsOptions): boolean {
  if (options.activeNav !== 'feed') return false;
  if (options.loading || !options.hasLoaded) return false;
  if (!options.activeListId && options.sort === 'hot') return false;
  if (options.page > 1) return false;
  if (options.activeQuery.trim().length > 0) return false;
  if (options.authorFilter.trim().length > 0) return false;
  if (options.untilFilter.trim().length > 0) return false;
  if ((options.hasFilter ?? '').trim().length > 0) return false;
  if ((options.excludeFilter ?? '').trim().length > 0) return false;
  if ((options.mentionsFilter ?? '').trim().length > 0) return false;
  if ((options.domainFilter ?? '').trim().length > 0) return false;
  if (
    (options.sort === 'following' || Boolean(options.activeListId)) &&
    (!options.authLoaded || !options.isAuthenticated)
  ) {
    return false;
  }
  if (options.isDocumentHidden) return false;
  if (!options.isOnline) return false;
  return true;
}

export function getNextPollDelayMs(consecutiveErrors: number): number {
  if (consecutiveErrors <= 0) {
    return FEED_NEW_POSTS_BASE_POLL_MS;
  }
  const backoff =
    FEED_NEW_POSTS_BASE_POLL_MS * 2 ** Math.min(consecutiveErrors, 4);
  return Math.min(backoff, FEED_NEW_POSTS_MAX_POLL_MS);
}

export interface ApplyNewPostsExecutionContext {
  getFeedKey: () => string;
  isApplying: () => boolean;
  setApplying: (applying: boolean) => void;
  invalidatePendingChecks: () => void;
  clearScheduledTimer: () => void;
  scheduleNext: () => void;
  onRefreshFeed: () => Promise<boolean>;
  onRefreshSuccess: () => void;
  onRefreshError?: () => void;
}

export async function executeApplyNewPosts(
  ctx: ApplyNewPostsExecutionContext,
): Promise<boolean> {
  if (ctx.isApplying()) return false;
  const expectedFeedKey = ctx.getFeedKey();
  ctx.invalidatePendingChecks();
  ctx.setApplying(true);
  ctx.clearScheduledTimer();

  try {
    let refreshed = false;
    try {
      refreshed = Boolean(await ctx.onRefreshFeed());
    } catch {
      refreshed = false;
    }

    if (ctx.getFeedKey() !== expectedFeedKey) {
      return false;
    }

    if (refreshed) {
      ctx.onRefreshSuccess();
      return true;
    }

    ctx.onRefreshError?.();
    return false;
  } finally {
    ctx.setApplying(false);
    ctx.scheduleNext();
  }
}

export interface DismissNewPostsExecutionContext {
  currentBaseline: FeedCursor | null;
  latestDetectedCursor: FeedCursor | null;
  listTopCursor: FeedCursor | null;
  invalidatePendingChecks: () => void;
  setBaselineOverride: (cursor: FeedCursor | null) => void;
  clearPending: () => void;
  markCheckedNow: () => void;
  scheduleNext: () => void;
}

export function executeDismissNewPosts(
  ctx: DismissNewPostsExecutionContext,
): FeedCursor | null {
  ctx.invalidatePendingChecks();
  const nextBaseline = pickNewerFeedCursor(
    ctx.currentBaseline,
    pickNewerFeedCursor(ctx.latestDetectedCursor, ctx.listTopCursor),
  );
  ctx.setBaselineOverride(nextBaseline);
  ctx.clearPending();
  ctx.markCheckedNow();
  ctx.scheduleNext();
  return nextBaseline;
}

export interface UseFeedNewPostsPollerOptions {
  currentFeedKey: string;
  activeNav: string;
  loading: boolean;
  hasLoaded: boolean;
  sort: 'latest' | 'hot' | 'following';
  activeListId: string;
  activeTag: string;
  langFilter: string;
  page: number;
  activeQuery: string;
  authorFilter: string;
  untilFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  authLoaded: boolean;
  isAuthenticated: boolean;
  posts: readonly PostItem[];
  onRefreshFeed: () => Promise<boolean>;
  onRefreshError?: () => void;
  onScrollToTop: () => void;
  fetcher?: (params: CheckNewPostsParams) => Promise<CheckNewPostsResponse>;
}

export interface UseFeedNewPostsPollerReturn {
  pendingNewCount: number;
  pendingHasMore: boolean;
  loadingNewPosts: boolean;
  applyNewPosts: () => Promise<boolean>;
  dismissNewPosts: () => void;
  syncBaseline: (post?: PostItem) => void;
  resetPending: () => void;
}

export function useFeedNewPostsPoller({
  currentFeedKey,
  activeNav,
  loading,
  hasLoaded,
  sort,
  activeListId,
  activeTag,
  langFilter,
  page,
  activeQuery,
  authorFilter,
  untilFilter,
  hasFilter = '',
  excludeFilter = '',
  mentionsFilter = '',
  domainFilter = '',
  authLoaded,
  isAuthenticated,
  posts,
  onRefreshFeed,
  onRefreshError,
  onScrollToTop,
  fetcher = checkNewPosts,
}: UseFeedNewPostsPollerOptions): UseFeedNewPostsPollerReturn {
  const [pendingNewCount, setPendingNewCount] = React.useState(0);
  const [pendingHasMore, setPendingHasMore] = React.useState(false);
  const [loadingNewPosts, setLoadingNewPosts] = React.useState(false);

  const feedKeyRef = React.useRef(currentFeedKey);
  const requestSeqRef = React.useRef(0);
  const inFlightRef = React.useRef(false);
  const applyingRef = React.useRef(false);
  const lastCheckedAtRef = React.useRef(0);
  const errorCountRef = React.useRef(0);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const baselineOverrideRef = React.useRef<FeedCursor | null>(null);
  const latestDetectedCursorRef = React.useRef<FeedCursor | null>(null);
  const ownCreatedIdsRef = React.useRef<Set<string>>(new Set());

  const postsRef = React.useRef(posts);
  postsRef.current = posts;
  const fetcherRef = React.useRef(fetcher);
  fetcherRef.current = fetcher;
  const onRefreshFeedRef = React.useRef(onRefreshFeed);
  onRefreshFeedRef.current = onRefreshFeed;
  const onRefreshErrorRef = React.useRef(onRefreshError);
  onRefreshErrorRef.current = onRefreshError;
  const onScrollToTopRef = React.useRef(onScrollToTop);
  onScrollToTopRef.current = onScrollToTop;

  const clearScheduledTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetPending = React.useCallback(() => {
    requestSeqRef.current += 1;
    inFlightRef.current = false;
    setPendingNewCount(0);
    setPendingHasMore(false);
  }, []);

  // Immediately clear pending banner & invalidate in-flight checks when feed context changes
  React.useEffect(() => {
    feedKeyRef.current = currentFeedKey;
    baselineOverrideRef.current = null;
    latestDetectedCursorRef.current = null;
    ownCreatedIdsRef.current.clear();
    errorCountRef.current = 0;
    lastCheckedAtRef.current = Date.now();
    resetPending();
    clearScheduledTimer();
  }, [currentFeedKey, resetPending, clearScheduledTimer]);

  const syncBaseline = React.useCallback((post?: PostItem) => {
    requestSeqRef.current += 1;
    inFlightRef.current = false;
    setPendingNewCount(0);
    setPendingHasMore(false);
    lastCheckedAtRef.current = Date.now();
    if (post) {
      ownCreatedIdsRef.current.add(post.id);
      const ts = getPostFeedSortTimestamp(post);
      if (ts) {
        const nextCursor: FeedCursor = { afterAt: ts, afterId: post.id };
        if (
          !baselineOverrideRef.current ||
          compareFeedCursors(nextCursor, baselineOverrideRef.current) > 0
        ) {
          baselineOverrideRef.current = nextCursor;
        }
      }
    } else {
      baselineOverrideRef.current = getFeedTopCursor(postsRef.current);
    }
  }, []);

  const isEligibleNow = React.useCallback(() => {
    const isDocumentHidden =
      typeof document !== 'undefined'
        ? document.visibilityState === 'hidden'
        : false;
    const isOnline =
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;
    return canPollNewPosts({
      activeNav,
      loading,
      hasLoaded,
      sort,
      activeListId,
      page,
      activeQuery,
      authorFilter,
      untilFilter,
      hasFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
      authLoaded,
      isAuthenticated,
      isDocumentHidden,
      isOnline,
    });
  }, [
    activeNav,
    loading,
    hasLoaded,
    sort,
    activeListId,
    page,
    activeQuery,
    authorFilter,
    untilFilter,
    hasFilter,
    excludeFilter,
    mentionsFilter,
    domainFilter,
    authLoaded,
    isAuthenticated,
  ]);

  const runCheckRef = React.useRef<() => Promise<void>>(async () => {});
  const scheduleNextRef = React.useRef<() => void>(() => {});

  const scheduleNext = React.useCallback(() => {
    clearScheduledTimer();
    if (!isEligibleNow()) return;
    const delay = getNextPollDelayMs(errorCountRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void runCheckRef.current();
    }, delay);
  }, [clearScheduledTimer, isEligibleNow]);

  scheduleNextRef.current = scheduleNext;

  const runCheck = React.useCallback(async () => {
    if (!isEligibleNow() || inFlightRef.current) {
      return;
    }

    const expectedFeedKey = feedKeyRef.current;
    const seq = ++requestSeqRef.current;
    inFlightRef.current = true;
    lastCheckedAtRef.current = Date.now();

    const currentPosts = postsRef.current;
    const listTopCursor = getFeedTopCursor(currentPosts);
    let baseline = listTopCursor;
    if (baselineOverrideRef.current) {
      baseline =
        !baseline ||
        compareFeedCursors(baselineOverrideRef.current, baseline) > 0
          ? baselineOverrideRef.current
          : baseline;
    }

    const effectiveSort: 'latest' | 'following' = activeListId
      ? 'latest'
      : sort === 'following'
        ? 'following'
        : 'latest';
    const isAnonymousPublicLatest =
      !isAuthenticated &&
      !activeListId &&
      effectiveSort === 'latest' &&
      !activeTag &&
      !langFilter;

    const params: CheckNewPostsParams = {
      sort: effectiveSort,
      ...(activeListId ? { listId: activeListId } : {}),
      ...(activeTag ? { tag: activeTag } : {}),
      ...(langFilter ? { lang: langFilter } : {}),
      ...(!isAnonymousPublicLatest && baseline
        ? { afterAt: baseline.afterAt, afterId: baseline.afterId }
        : {}),
    };

    try {
      const response = await fetcherRef.current(params);
      if (
        seq !== requestSeqRef.current ||
        feedKeyRef.current !== expectedFeedKey
      ) {
        return;
      }

      errorCountRef.current = 0;
      const responseCursor = getLatestCursorFromPollResponse(response);
      if (responseCursor) {
        latestDetectedCursorRef.current = pickNewerFeedCursor(
          latestDetectedCursorRef.current,
          responseCursor,
        );
      }

      if (response.mode === 'public-head') {
        const existingIds = new Set<string>(ownCreatedIdsRef.current);
        for (const post of postsRef.current) {
          existingIds.add(post.id);
        }
        const result = computeNewPostsFromPublicHead(
          response.items,
          baseline,
          existingIds,
        );
        setPendingNewCount(result.count);
        setPendingHasMore(result.hasMore);
      } else {
        const safeCount = Math.max(0, Math.floor(response.count || 0));
        setPendingNewCount(safeCount);
        setPendingHasMore(Boolean(response.hasMore));
      }
    } catch {
      if (
        seq !== requestSeqRef.current ||
        feedKeyRef.current !== expectedFeedKey
      ) {
        return;
      }
      errorCountRef.current += 1;
    } finally {
      if (seq === requestSeqRef.current) {
        inFlightRef.current = false;
        scheduleNextRef.current();
      }
    }
  }, [
    isEligibleNow,
    activeListId,
    sort,
    isAuthenticated,
    activeTag,
    langFilter,
  ]);

  runCheckRef.current = runCheck;

  // Manage polling schedule & visibilitychange / online listeners
  React.useEffect(() => {
    if (!isEligibleNow()) {
      clearScheduledTimer();
      return;
    }

    scheduleNext();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearScheduledTimer();
        return;
      }
      if (!isEligibleNow()) return;
      const elapsed = Date.now() - lastCheckedAtRef.current;
      if (elapsed >= FEED_NEW_POSTS_VISIBILITY_THROTTLE_MS) {
        clearScheduledTimer();
        void runCheckRef.current();
      } else {
        scheduleNextRef.current();
      }
    };

    const handleOnline = () => {
      if (!isEligibleNow()) return;
      clearScheduledTimer();
      void runCheckRef.current();
    };

    const handleOffline = () => {
      clearScheduledTimer();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearScheduledTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isEligibleNow, scheduleNext, clearScheduledTimer]);

  const applyNewPosts = React.useCallback(async (): Promise<boolean> => {
    return executeApplyNewPosts({
      getFeedKey: () => feedKeyRef.current,
      isApplying: () => applyingRef.current,
      setApplying: (applying) => {
        applyingRef.current = applying;
        setLoadingNewPosts(applying);
      },
      invalidatePendingChecks: () => {
        requestSeqRef.current += 1;
        inFlightRef.current = false;
      },
      clearScheduledTimer,
      scheduleNext: () => scheduleNextRef.current(),
      onRefreshFeed: () => onRefreshFeedRef.current(),
      onRefreshSuccess: () => {
        baselineOverrideRef.current = null;
        latestDetectedCursorRef.current = null;
        ownCreatedIdsRef.current.clear();
        errorCountRef.current = 0;
        lastCheckedAtRef.current = Date.now();
        setPendingNewCount(0);
        setPendingHasMore(false);
        onScrollToTopRef.current();
      },
      onRefreshError: () => {
        onRefreshErrorRef.current?.();
      },
    });
  }, [clearScheduledTimer]);

  const dismissNewPosts = React.useCallback(() => {
    executeDismissNewPosts({
      currentBaseline: baselineOverrideRef.current,
      latestDetectedCursor: latestDetectedCursorRef.current,
      listTopCursor: getFeedTopCursor(postsRef.current),
      invalidatePendingChecks: () => {
        requestSeqRef.current += 1;
        inFlightRef.current = false;
      },
      setBaselineOverride: (cursor) => {
        baselineOverrideRef.current = cursor;
      },
      clearPending: () => {
        setPendingNewCount(0);
        setPendingHasMore(false);
      },
      markCheckedNow: () => {
        lastCheckedAtRef.current = Date.now();
      },
      scheduleNext: () => scheduleNextRef.current(),
    });
  }, []);

  return {
    pendingNewCount,
    pendingHasMore,
    loadingNewPosts,
    applyNewPosts,
    dismissNewPosts,
    syncBaseline,
    resetPending,
  };
}
