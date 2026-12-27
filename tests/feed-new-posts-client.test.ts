import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  canPollNewPosts,
  computeNewPostsFromPublicHead,
  executeApplyNewPosts,
  executeDismissNewPosts,
  FEED_NEW_POSTS_BASE_POLL_MS,
  FEED_NEW_POSTS_MAX_POLL_MS,
  type FeedCursor,
  getFeedTopCursor,
  getLatestCursorFromPollResponse,
  getNextPollDelayMs,
  getPostFeedSortTimestamp,
  pickNewerFeedCursor,
} from '../client/src/hooks/useFeedNewPostsPoller';
import type { PostItem } from '../client/src/lib/apiTypes';
import { checkNewPosts } from '../client/src/lib/feedApi';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: overrides.id ?? 'p1',
    content: 'hello',
    imageUrl: '',
    images: [],
    tags: [],
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    quotesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    createdAt: overrides.createdAt ?? '2026-12-26T10:00:00.000Z',
    author: {
      id: 'u1',
      nickname: 'Alice',
      avatarSeed: 'u1',
      avatarUrl: '',
    },
    ...overrides,
  };
}

describe('feed new posts client helpers & API', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('checkNewPosts builds query string and parses response', async () => {
    let requestedUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrl = typeof input === 'string' ? input : input.toString();
      return new Response(
        JSON.stringify({
          mode: 'count',
          count: 3,
          hasMore: false,
          latestPostId: 'p9',
          latestAt: '2026-12-26T12:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const res = await checkNewPosts({
      sort: 'following',
      tag: 'frontend',
      lang: 'zh',
      afterAt: '2026-12-26T11:00:00.000Z',
      afterId: 'p5',
    });

    assert.match(requestedUrl, /^\/api\/posts\/new-count\?/);
    assert.match(requestedUrl, /sort=following/);
    assert.match(requestedUrl, /tag=frontend/);
    assert.match(requestedUrl, /lang=zh/);
    assert.match(requestedUrl, /afterAt=2026-12-26T11%3A00%3A00\.000Z/);
    assert.match(requestedUrl, /afterId=p5/);
    assert.equal(res.mode, 'count');
    if (res.mode === 'count') {
      assert.equal(res.count, 3);
      assert.equal(res.hasMore, false);
    }
  });

  it('getPostFeedSortTimestamp prefers repostedBy.repostedAt over createdAt', () => {
    const normal = makePost({
      id: 'p1',
      createdAt: '2026-12-26T10:00:00.000Z',
    });
    assert.equal(getPostFeedSortTimestamp(normal), '2026-12-26T10:00:00.000Z');

    const reposted = makePost({
      id: 'p2',
      createdAt: '2026-12-26T09:00:00.000Z',
      repostedBy: {
        userId: 'u2',
        nickname: 'Bob',
        avatarSeed: 'u2',
        avatarUrl: '',
        repostedAt: '2026-12-26T11:30:00.000Z',
      },
    });
    assert.equal(
      getPostFeedSortTimestamp(reposted),
      '2026-12-26T11:30:00.000Z',
    );
    assert.deepEqual(getFeedTopCursor([reposted, normal]), {
      afterAt: '2026-12-26T11:30:00.000Z',
      afterId: 'p2',
    });
  });

  it('computeNewPostsFromPublicHead deduplicates existing IDs, respects baseline cursor, and caps at 20+', () => {
    const baseline = {
      afterAt: '2026-12-26T10:00:00.000Z',
      afterId: 'p5',
    };
    const existingIds = new Set(['p5', 'p_own']);

    const head = [
      { id: 'p8', createdAt: '2026-12-26T10:03:00.000Z' },
      { id: 'p_own', createdAt: '2026-12-26T10:02:00.000Z' },
      { id: 'p7', createdAt: '2026-12-26T10:00:00.000Z' }, // same timestamp, id 'p7' > 'p5'
      { id: 'p5', createdAt: '2026-12-26T10:00:00.000Z' }, // baseline itself
      { id: 'p4', createdAt: '2026-12-26T10:00:00.000Z' }, // same timestamp, id 'p4' < 'p5'
      { id: 'p3', createdAt: '2026-12-26T09:59:00.000Z' }, // older
    ];

    assert.deepEqual(
      computeNewPostsFromPublicHead(head, baseline, existingIds),
      { count: 2, hasMore: false },
    );

    const twentyNew = Array.from({ length: 20 }, (_, i) => ({
      id: `n_${i}`,
      createdAt: `2026-12-26T11:${String(i).padStart(2, '0')}:00.000Z`,
    }));
    assert.deepEqual(
      computeNewPostsFromPublicHead(twentyNew, baseline, new Set()),
      { count: 20, hasMore: true },
    );
  });

  it('canPollNewPosts pauses on background, offline, non-feed, hot sort, page > 1, until, search, or unauth private views', () => {
    const base = {
      activeNav: 'feed',
      loading: false,
      hasLoaded: true,
      sort: 'latest' as const,
      activeListId: '',
      page: 1,
      activeQuery: '',
      authorFilter: '',
      untilFilter: '',
      authLoaded: true,
      isAuthenticated: false,
      isDocumentHidden: false,
      isOnline: true,
    };

    assert.equal(canPollNewPosts(base), true);
    assert.equal(canPollNewPosts({ ...base, isDocumentHidden: true }), false);
    assert.equal(canPollNewPosts({ ...base, isOnline: false }), false);
    assert.equal(canPollNewPosts({ ...base, activeNav: 'post' }), false);
    assert.equal(canPollNewPosts({ ...base, sort: 'hot' }), false);
    assert.equal(canPollNewPosts({ ...base, page: 2 }), false);
    assert.equal(
      canPollNewPosts({ ...base, untilFilter: '2026-12-20' }),
      false,
    );
    assert.equal(canPollNewPosts({ ...base, activeQuery: 'react' }), false);
    assert.equal(canPollNewPosts({ ...base, authorFilter: 'alice' }), false);
    assert.equal(canPollNewPosts({ ...base, sort: 'following' }), false);
    assert.equal(
      canPollNewPosts({ ...base, sort: 'following', isAuthenticated: true }),
      true,
    );
    assert.equal(
      canPollNewPosts({
        ...base,
        sort: 'hot',
        activeListId: 'list-1',
        isAuthenticated: true,
      }),
      true,
    );
  });

  it('getNextPollDelayMs applies exponential backoff and caps at max delay', () => {
    assert.equal(getNextPollDelayMs(0), FEED_NEW_POSTS_BASE_POLL_MS);
    assert.equal(getNextPollDelayMs(1), FEED_NEW_POSTS_BASE_POLL_MS * 2);
    assert.equal(getNextPollDelayMs(2), FEED_NEW_POSTS_BASE_POLL_MS * 4);
    assert.equal(getNextPollDelayMs(3), FEED_NEW_POSTS_MAX_POLL_MS);
    assert.equal(getNextPollDelayMs(10), FEED_NEW_POSTS_MAX_POLL_MS);
  });

  it('getLatestCursorFromPollResponse and pickNewerFeedCursor resolve newest cursor across count and public-head modes', () => {
    assert.deepEqual(
      getLatestCursorFromPollResponse({
        mode: 'count',
        count: 2,
        hasMore: false,
        latestPostId: 'p9',
        latestAt: '2026-12-26T12:00:00.000Z',
      }),
      { afterAt: '2026-12-26T12:00:00.000Z', afterId: 'p9' },
    );

    assert.deepEqual(
      getLatestCursorFromPollResponse({
        mode: 'public-head',
        latestPostId: null,
        latestAt: null,
        items: [
          { id: 'p5', createdAt: '2026-12-26T10:00:00.000Z' },
          { id: 'p8', createdAt: '2026-12-26T11:30:00.000Z' },
          { id: 'p7', createdAt: '2026-12-26T11:30:00.000Z' },
        ],
      }),
      { afterAt: '2026-12-26T11:30:00.000Z', afterId: 'p8' },
    );

    assert.deepEqual(
      pickNewerFeedCursor(
        { afterAt: '2026-12-26T10:00:00.000Z', afterId: 'p5' },
        { afterAt: '2026-12-26T10:00:00.000Z', afterId: 'p7' },
      ),
      { afterAt: '2026-12-26T10:00:00.000Z', afterId: 'p7' },
    );
  });

  it('executeApplyNewPosts preserves pending state and triggers error callback on refresh failure, then clears on retry success', async () => {
    let feedKey = 'feed:latest';
    let applying = false;
    let pendingNewCount = 5;
    let pendingHasMore = true;
    let scrollToTopCalls = 0;
    let errorCalls = 0;
    let invalidateCalls = 0;
    let clearTimerCalls = 0;
    let scheduleNextCalls = 0;
    let refreshResult: 'false' | 'throw' | 'true' = 'false';

    const runApply = () =>
      executeApplyNewPosts({
        getFeedKey: () => feedKey,
        isApplying: () => applying,
        setApplying: (next) => {
          applying = next;
        },
        invalidatePendingChecks: () => {
          invalidateCalls += 1;
        },
        clearScheduledTimer: () => {
          clearTimerCalls += 1;
        },
        scheduleNext: () => {
          scheduleNextCalls += 1;
        },
        onRefreshFeed: async () => {
          if (refreshResult === 'throw') {
            throw new Error('network offline');
          }
          return refreshResult === 'true';
        },
        onRefreshSuccess: () => {
          pendingNewCount = 0;
          pendingHasMore = false;
          scrollToTopCalls += 1;
        },
        onRefreshError: () => {
          errorCalls += 1;
        },
      });

    // 1. Silent refresh returns false (network/timeout error swallowed by usePaginatedList)
    const firstAttempt = await runApply();
    assert.equal(firstAttempt, false);
    assert.equal(applying, false);
    assert.equal(pendingNewCount, 5);
    assert.equal(pendingHasMore, true);
    assert.equal(scrollToTopCalls, 0);
    assert.equal(errorCalls, 1);
    assert.equal(invalidateCalls, 1);
    assert.equal(clearTimerCalls, 1);
    assert.equal(scheduleNextCalls, 1);

    // 2. Refresh callback rejects directly
    refreshResult = 'throw';
    const secondAttempt = await runApply();
    assert.equal(secondAttempt, false);
    assert.equal(applying, false);
    assert.equal(pendingNewCount, 5);
    assert.equal(pendingHasMore, true);
    assert.equal(scrollToTopCalls, 0);
    assert.equal(errorCalls, 2);
    assert.equal(scheduleNextCalls, 2);

    // 3. Network recovers and retry succeeds
    refreshResult = 'true';
    const thirdAttempt = await runApply();
    assert.equal(thirdAttempt, true);
    assert.equal(applying, false);
    assert.equal(pendingNewCount, 0);
    assert.equal(pendingHasMore, false);
    assert.equal(scrollToTopCalls, 1);
    assert.equal(errorCalls, 2);
    assert.equal(scheduleNextCalls, 3);

    // 4. Stale feedKey switched mid-refresh should ignore both success and error callbacks
    pendingNewCount = 2;
    refreshResult = 'false';
    const staleAttempt = await executeApplyNewPosts({
      getFeedKey: () => feedKey,
      isApplying: () => applying,
      setApplying: (next) => {
        applying = next;
      },
      invalidatePendingChecks: () => {
        invalidateCalls += 1;
      },
      clearScheduledTimer: () => {
        clearTimerCalls += 1;
      },
      scheduleNext: () => {
        scheduleNextCalls += 1;
      },
      onRefreshFeed: async () => {
        feedKey = 'feed:following';
        return false;
      },
      onRefreshSuccess: () => {
        scrollToTopCalls += 1;
      },
      onRefreshError: () => {
        errorCalls += 1;
      },
    });
    assert.equal(staleAttempt, false);
    assert.equal(scrollToTopCalls, 1);
    assert.equal(errorCalls, 2);
  });

  it('executeDismissNewPosts clears banner and advances baseline so dismissed posts do not re-trigger', () => {
    let pendingNewCount = 3;
    let pendingHasMore = false;
    let baselineOverride: FeedCursor | null = null;
    let invalidateCalls = 0;
    let checkedAtCalls = 0;
    let scheduleNextCalls = 0;

    const existingListTop: FeedCursor = {
      afterAt: '2026-12-26T10:00:00.000Z',
      afterId: 'p5',
    };
    const headItems = [
      { id: 'p8', createdAt: '2026-12-26T10:03:00.000Z' },
      { id: 'p7', createdAt: '2026-12-26T10:02:00.000Z' },
      { id: 'p6', createdAt: '2026-12-26T10:01:00.000Z' },
      { id: 'p5', createdAt: '2026-12-26T10:00:00.000Z' },
    ];
    const latestDetected = getLatestCursorFromPollResponse({
      mode: 'public-head',
      items: headItems,
      latestPostId: 'p8',
      latestAt: '2026-12-26T10:03:00.000Z',
    });

    const nextBaseline = executeDismissNewPosts({
      currentBaseline: baselineOverride,
      latestDetectedCursor: latestDetected,
      listTopCursor: existingListTop,
      invalidatePendingChecks: () => {
        invalidateCalls += 1;
      },
      setBaselineOverride: (cursor) => {
        baselineOverride = cursor;
      },
      clearPending: () => {
        pendingNewCount = 0;
        pendingHasMore = false;
      },
      markCheckedNow: () => {
        checkedAtCalls += 1;
      },
      scheduleNext: () => {
        scheduleNextCalls += 1;
      },
    });

    assert.equal(pendingNewCount, 0);
    assert.equal(pendingHasMore, false);
    assert.equal(invalidateCalls, 1);
    assert.equal(checkedAtCalls, 1);
    assert.equal(scheduleNextCalls, 1);
    assert.deepEqual(nextBaseline, {
      afterAt: '2026-12-26T10:03:00.000Z',
      afterId: 'p8',
    });
    assert.deepEqual(baselineOverride, nextBaseline);

    // Same batch of posts should no longer produce pending count
    assert.deepEqual(
      computeNewPostsFromPublicHead(
        headItems,
        baselineOverride,
        new Set(['p5']),
      ),
      { count: 0, hasMore: false },
    );

    // A genuinely newer post arriving later should still be counted
    const headWithNewerPost = [
      { id: 'p9', createdAt: '2026-12-26T10:05:00.000Z' },
      ...headItems,
    ];
    assert.deepEqual(
      computeNewPostsFromPublicHead(
        headWithNewerPost,
        baselineOverride,
        new Set(['p5']),
      ),
      { count: 1, hasMore: false },
    );
  });
});
