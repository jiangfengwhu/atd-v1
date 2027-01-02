import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  ReadingMarker,
  ReadingMarkersMap,
  ReadingMarkersUpdatePayload,
} from '@shared/reading-markers';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ReadingMarkerDivider,
  ReadingMarkerJumpBanner,
} from '@/components/ReadingMarkerDivider';
import {
  shouldEnableTopicFollow,
  shouldInitHomeReadingMarker,
  shouldLoadUserLists,
} from '@/lib/postLoginInitGating';
import {
  hasNewerItemsAboveMarker,
  mergeAnchorContextIntoFeed,
  ReadingMarkerIntersectionController,
  type ReadingMarkerObserverContainer,
  ReadingMarkerTracker,
  resolveReadingMarkerDivider,
  scanPagesForReadingMarker,
} from '@/lib/readingMarkers';

interface MockItem {
  id: string;
  createdAt: string;
}

describe('Reading markers client tracker, divider resolution, and UI components', () => {
  it('throttles and coalesces monotonic cursor updates and flushes with beacon on hide/dispose', async () => {
    const sentUpdates: ReadingMarkersUpdatePayload[] = [];
    const sentBeacons: ReadingMarkersUpdatePayload[] = [];

    const tracker = new ReadingMarkerTracker({
      timeline: 'home',
      throttleMs: 30,
      sendUpdate: async (payload): Promise<ReadingMarkersMap> => {
        sentUpdates.push(payload);
        const home = payload.home;
        return {
          home: {
            last_read_id: home?.last_read_id ?? '',
            last_read_at: home?.last_read_at ?? '',
            version: (home?.version ?? 0) + 1,
            updated_at: '2026-12-29T12:00:00.000Z',
          },
        };
      },
      sendBeacon: (payload) => {
        sentBeacons.push(payload);
        return true;
      },
    });

    // Seed from server at v2
    tracker.seedFromServer({
      last_read_id: 'post-2',
      last_read_at: '2026-12-29T10:00:00.000Z',
      version: 2,
      updated_at: '2026-12-29T10:00:05.000Z',
    });

    // Older item should be ignored (no regression)
    assert.equal(
      tracker.observe({
        lastReadId: 'post-1',
        lastReadAt: '2026-12-29T09:55:00.000Z',
      }),
      false,
    );
    assert.equal(tracker.hasPending(), false);

    // Rapid forward scroll bursts should coalesce to the latest position
    assert.equal(
      tracker.observe({
        lastReadId: 'post-3',
        lastReadAt: '2026-12-29T10:05:00.000Z',
      }),
      true,
    );
    assert.equal(
      tracker.observe({
        lastReadId: 'post-4',
        lastReadAt: '2026-12-29T10:10:00.000Z',
      }),
      true,
    );

    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.equal(sentUpdates.length, 1);
    assert.equal(sentUpdates[0].home?.last_read_id, 'post-4');
    assert.equal(sentUpdates[0].home?.version, 2);

    // Next advance flushed via beacon on pagehide / dispose
    assert.equal(
      tracker.observe({
        lastReadId: 'post-5',
        lastReadAt: '2026-12-29T10:15:00.000Z',
      }),
      true,
    );
    tracker.dispose({ flushWithBeacon: true });

    assert.equal(sentBeacons.length, 1);
    assert.equal(sentBeacons[0].home?.last_read_id, 'post-5');
    assert.equal(sentBeacons[0].home?.version, 3);
  });

  it('resolves exact anchor, deleted-anchor timestamp fallback, off-page anchor, and top degradation', () => {
    const items: MockItem[] = [
      { id: 'p5', createdAt: '2026-12-29T10:05:00.000Z' },
      { id: 'p4', createdAt: '2026-12-29T10:04:00.000Z' },
      { id: 'p3', createdAt: '2026-12-29T10:03:00.000Z' },
      { id: 'p2', createdAt: '2026-12-29T10:02:00.000Z' },
    ];

    // Exact match
    const exactMarker: ReadingMarker = {
      last_read_id: 'p3',
      last_read_at: '2026-12-29T10:03:00.000Z',
      version: 1,
      updated_at: '2026-12-29T10:03:01.000Z',
    };
    const exact = resolveReadingMarkerDivider(items, exactMarker, {
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
      hasMore: true,
    });
    assert.deepEqual(exact, {
      index: 2,
      targetItemId: 'p3',
      exactMatch: true,
      fallbackByTimestamp: false,
      offPage: false,
    });

    // Deleted anchor within loaded time range -> timestamp fallback to p3
    const deletedMarker: ReadingMarker = {
      last_read_id: 'p-deleted',
      last_read_at: '2026-12-29T10:03:30.000Z',
      version: 1,
      updated_at: '2026-12-29T10:03:31.000Z',
    };
    const fallback = resolveReadingMarkerDivider(items, deletedMarker, {
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
      hasMore: true,
    });
    assert.deepEqual(fallback, {
      index: 2,
      targetItemId: 'p3',
      exactMatch: false,
      fallbackByTimestamp: true,
      offPage: false,
    });

    // Off-page anchor older than oldest loaded item when hasMore is true
    const offPageMarker: ReadingMarker = {
      last_read_id: 'p-old',
      last_read_at: '2026-12-29T09:00:00.000Z',
      version: 1,
      updated_at: '2026-12-29T09:00:01.000Z',
    };
    const offPage = resolveReadingMarkerDivider(items, offPageMarker, {
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
      hasMore: true,
    });
    assert.deepEqual(offPage, {
      index: -1,
      targetItemId: 'p-old',
      exactMatch: false,
      fallbackByTimestamp: false,
      offPage: true,
    });

    // No more pages and older than all loaded items -> null (smooth degradation to top)
    const topFallback = resolveReadingMarkerDivider(items, offPageMarker, {
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
      hasMore: false,
    });
    assert.equal(topFallback, null);
  });

  it('renders ReadingMarkerDivider and ReadingMarkerJumpBanner with expected Chinese labels', () => {
    const dividerHtml = renderToStaticMarkup(
      React.createElement(ReadingMarkerDivider, {
        testId: 'home-reading-marker-divider',
        newerCount: 3,
      }),
    );
    assert.match(dividerHtml, /<hr\b/);
    assert.match(dividerHtml, /以上有 3 条更新 · 上次读到这里/);

    const fallbackDividerHtml = renderToStaticMarkup(
      React.createElement(ReadingMarkerDivider, {
        fallbackByTimestamp: true,
      }),
    );
    assert.match(fallbackDividerHtml, /原内容已删除，已定位至最接近时间点/);

    const jumpHtml = renderToStaticMarkup(
      React.createElement(ReadingMarkerJumpBanner, {
        newerCount: 5,
        onJump: () => {},
        onDismiss: () => {},
      }),
    );
    assert.match(jumpHtml, /跳转到上次读到这里/);
    assert.match(jumpHtml, /上方新增 5 条/);

    const anchorCtxHtml = renderToStaticMarkup(
      React.createElement(ReadingMarkerJumpBanner, {
        inAnchorContext: true,
        hasNewerInContext: true,
        newerCount: 12,
        returnTopLabel: '返回最新动态',
        onJump: () => {},
        onReturnToLatest: () => {},
      }),
    );
    assert.match(anchorCtxHtml, /返回最新动态/);
    assert.match(anchorCtxHtml, /上方还有 12 条更新/);

    const anchorWithLoadNewerHtml = renderToStaticMarkup(
      React.createElement(ReadingMarkerJumpBanner, {
        testId: 'home-reading-marker-jump-banner',
        inAnchorContext: true,
        hasNewerInContext: true,
        newerCount: 9,
        returnTopLabel: '返回最新动态',
        onJump: () => {},
        onLoadNewer: () => {},
        onReturnToLatest: () => {},
      }),
    );
    assert.match(
      anchorWithLoadNewerHtml,
      /data-testid="home-reading-marker-jump-banner-load-newer"/,
    );
    assert.match(anchorWithLoadNewerHtml, /加载上方更新（9）/);

    const startLatestHtml = renderToStaticMarkup(
      React.createElement(ReadingMarkerJumpBanner, {
        testId: 'home-reading-marker-jump-banner',
        newerCount: 4,
        onJump: () => {},
        onStartFromLatest: () => {},
        onDismiss: () => {},
      }),
    );
    assert.match(
      startLatestHtml,
      /data-testid="home-reading-marker-jump-banner-start-latest"/,
    );
    assert.match(startLatestHtml, /从最新内容开始/);
  });

  it('blocks observe, timer flush, and sendBeacon while disarmed and unlocks cleanly on arm()', async () => {
    const sentUpdates: ReadingMarkersUpdatePayload[] = [];
    const sentBeacons: ReadingMarkersUpdatePayload[] = [];

    const tracker = new ReadingMarkerTracker({
      timeline: 'home',
      throttleMs: 25,
      initiallyArmed: false,
      sendUpdate: async (payload): Promise<ReadingMarkersMap> => {
        sentUpdates.push(payload);
        const home = payload.home;
        return {
          home: {
            last_read_id: home?.last_read_id ?? '',
            last_read_at: home?.last_read_at ?? '',
            version: (home?.version ?? 0) + 1,
            updated_at: '2026-12-29T12:00:00.000Z',
          },
        };
      },
      sendBeacon: (payload) => {
        sentBeacons.push(payload);
        return true;
      },
    });

    assert.equal(tracker.isArmed(), false);

    tracker.seedFromServer({
      last_read_id: 'post-2',
      last_read_at: '2026-12-29T10:00:00.000Z',
      version: 4,
      updated_at: '2026-12-29T10:00:05.000Z',
    });

    // Top-of-feed newer post must be intercepted while disarmed
    assert.equal(
      tracker.observe({
        lastReadId: 'post-10',
        lastReadAt: '2026-12-29T11:00:00.000Z',
      }),
      false,
    );
    assert.equal(tracker.hasPending(), false);

    // Waiting past throttleMs and flushing via visibilitychange/pagehide beacon must NOT write
    await new Promise((resolve) => setTimeout(resolve, 45));
    assert.equal(await tracker.flush({ useBeacon: true }), false);
    assert.equal(sentUpdates.length, 0);
    assert.equal(sentBeacons.length, 0);

    // Unlocking via arm() does not retroactively flush blocked top items
    tracker.arm();
    assert.equal(tracker.isArmed(), true);
    assert.equal(tracker.hasPending(), false);
    assert.equal(await tracker.flush({ useBeacon: true }), false);
    assert.equal(sentBeacons.length, 0);

    // Subsequent observation advances monotonically from anchor (post-2 -> post-3)
    assert.equal(
      tracker.observe({
        lastReadId: 'post-3',
        lastReadAt: '2026-12-29T10:05:00.000Z',
      }),
      true,
    );
    await new Promise((resolve) => setTimeout(resolve, 45));
    assert.equal(sentUpdates.length, 1);
    assert.equal(sentUpdates[0].home?.last_read_id, 'post-3');
    assert.equal(sentUpdates[0].home?.version, 4);

    // Disarming clears queued pending work so dispose({ flushWithBeacon: true }) does not send
    assert.equal(
      tracker.observe({
        lastReadId: 'post-4',
        lastReadAt: '2026-12-29T10:10:00.000Z',
      }),
      true,
    );
    assert.equal(tracker.hasPending(), true);
    tracker.disarm();
    assert.equal(tracker.hasPending(), false);
    tracker.dispose({ flushWithBeacon: true });
    assert.equal(sentBeacons.length, 0);
  });

  it('detects newer items above marker and merges anchor context into regular feed without duplicates', () => {
    const marker: ReadingMarker = {
      last_read_id: 'p3',
      last_read_at: '2026-12-29T10:03:00.000Z',
      version: 1,
      updated_at: '2026-12-29T10:03:01.000Z',
    };

    assert.equal(
      hasNewerItemsAboveMarker(
        marker,
        { id: 'p5', createdAt: '2026-12-29T10:05:00.000Z' },
        { getId: (i) => i.id, getCreatedAt: (i) => i.createdAt },
      ),
      true,
    );
    assert.equal(
      hasNewerItemsAboveMarker(
        marker,
        { id: 'p3', createdAt: '2026-12-29T10:03:00.000Z' },
        { getId: (i) => i.id, getCreatedAt: (i) => i.createdAt },
      ),
      false,
    );
    assert.equal(
      hasNewerItemsAboveMarker(
        null,
        { id: 'p5', createdAt: '2026-12-29T10:05:00.000Z' },
        { getId: (i) => i.id, getCreatedAt: (i) => i.createdAt },
      ),
      false,
    );

    const anchorItems: MockItem[] = [
      { id: 'p5', createdAt: '2026-12-29T10:05:00.000Z' },
      { id: 'p4', createdAt: '2026-12-29T10:04:00.000Z' },
      { id: 'p3', createdAt: '2026-12-29T10:03:00.000Z' },
      { id: 'p2', createdAt: '2026-12-29T10:02:00.000Z' },
    ];
    const regularItems: MockItem[] = [
      { id: 'p6', createdAt: '2026-12-29T10:06:00.000Z' },
      { id: 'p5', createdAt: '2026-12-29T10:05:00.000Z' },
      { id: 'p4', createdAt: '2026-12-29T10:04:00.000Z' },
    ];

    const merged = mergeAnchorContextIntoFeed(anchorItems, regularItems, {
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
    });
    assert.deepEqual(
      merged.map((i) => i.id),
      ['p6', 'p5', 'p4', 'p3', 'p2'],
    );
  });

  it('scans past 3 pages for off-page notification markers and supports continuable batches without false missing', async () => {
    const baseMs = Date.parse('2026-12-29T10:00:00.000Z');
    // 6 pages * 2 items = 12 items (n11 newest .. n00 oldest)
    const allPages: MockItem[][] = [];
    for (let pageIdx = 0; pageIdx < 6; pageIdx += 1) {
      const page: MockItem[] = [];
      for (let j = 0; j < 2; j += 1) {
        const num = 11 - (pageIdx * 2 + j);
        page.push({
          id: `n${String(num).padStart(2, '0')}`,
          createdAt: new Date(baseMs + num * 60_000).toISOString(),
        });
      }
      allPages.push(page);
    }

    // Target is on page 5 (index 4 -> n03, n02), which is > 3 pages away from page 0
    const targetMarker: ReadingMarker = {
      last_read_id: 'n02',
      last_read_at: new Date(baseMs + 2 * 60_000).toISOString(),
      version: 1,
      updated_at: new Date(baseMs + 2 * 60_000).toISOString(),
    };

    let loadedPageCount = 1;
    let loadedItems = [...allPages[0]];
    const loadMore = async () => {
      if (loadedPageCount < allPages.length) {
        loadedItems = [...loadedItems, ...allPages[loadedPageCount]];
        loadedPageCount += 1;
      }
    };

    // With default batch size (10), finds marker 4 pages deep in one call
    const foundDirect = await scanPagesForReadingMarker({
      marker: targetMarker,
      getItems: () => loadedItems,
      getHasMore: () => loadedPageCount < allPages.length,
      loadMore,
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
    });
    assert.equal(foundDirect.status, 'found');
    assert.equal(foundDirect.pagesLoaded, 4);
    assert.equal(foundDirect.resolution.targetItemId, 'n02');

    // With smaller batch cap (2), returns 'continue' (never false 'missing') and succeeds on next call
    loadedPageCount = 1;
    loadedItems = [...allPages[0]];
    const batch1 = await scanPagesForReadingMarker({
      marker: targetMarker,
      getItems: () => loadedItems,
      getHasMore: () => loadedPageCount < allPages.length,
      loadMore,
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
      maxPagesPerBatch: 2,
    });
    assert.equal(batch1.status, 'continue');
    assert.equal(batch1.pagesLoaded, 2);

    const batch2 = await scanPagesForReadingMarker({
      marker: targetMarker,
      getItems: () => loadedItems,
      getHasMore: () => loadedPageCount < allPages.length,
      loadMore,
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
      maxPagesPerBatch: 2,
    });
    assert.equal(batch2.status, 'found');
    assert.equal(batch2.resolution.targetItemId, 'n02');

    // Truly missing marker older than all pages only returns 'missing' once hasMore is false
    const missingMarker: ReadingMarker = {
      last_read_id: 'n_ancient',
      last_read_at: new Date(baseMs - 600_000).toISOString(),
      version: 1,
      updated_at: new Date(baseMs - 600_000).toISOString(),
    };
    const missingResult = await scanPagesForReadingMarker({
      marker: missingMarker,
      getItems: () => loadedItems,
      getHasMore: () => loadedPageCount < allPages.length,
      loadMore,
      getId: (i) => i.id,
      getCreatedAt: (i) => i.createdAt,
    });
    assert.equal(missingResult.status, 'missing');
  });

  it('gates home reading marker initialization to activeNav === "feed", preserves same-session beacon flush, and resets on account switch/logout', async () => {
    const fetchCalls: string[] = [];
    const sentBeacons: Array<{
      userId: string;
      payload: ReadingMarkersUpdatePayload;
    }> = [];

    // Mirrors CommunityPage.tsx two-effect home reading marker lifecycle
    const state: {
      currentUserId: string | null;
      initializedUserId: string | null;
      initSeq: number;
      activeTracker: ReadingMarkerTracker | null;
      teardownTracker: (() => void) | null;
      homeMarkerLoaded: boolean;
      homeMarkerSnapshot: ReadingMarker | null;
    } = {
      currentUserId: null,
      initializedUserId: null,
      initSeq: 0,
      activeTracker: null,
      teardownTracker: null,
      homeMarkerLoaded: false,
      homeMarkerSnapshot: null,
    };

    const teardown = (flushWithBeacon: boolean) => {
      state.initSeq += 1;
      state.initializedUserId = null;
      const fn = state.teardownTracker;
      state.teardownTracker = null;
      if (fn) {
        fn();
      } else {
        state.activeTracker?.dispose(
          flushWithBeacon ? { flushWithBeacon: true } : undefined,
        );
        state.activeTracker = null;
      }
    };

    const setAccount = (nextUserId: string | null) => {
      if (state.currentUserId && state.currentUserId !== nextUserId) {
        teardown(true);
      }
      state.currentUserId = nextUserId;
      state.homeMarkerSnapshot = null;
      state.homeMarkerLoaded = false;
      if (!nextUserId) {
        teardown(false);
      }
    };

    const syncRoute = async (
      activeNav: string,
      serverMarker: ReadingMarker | null,
    ) => {
      if (
        !shouldInitHomeReadingMarker({
          userId: state.currentUserId,
          activeNav,
        })
      ) {
        return;
      }
      if (
        !state.currentUserId ||
        state.initializedUserId === state.currentUserId
      ) {
        return;
      }
      const targetUserId = state.currentUserId;
      const seq = ++state.initSeq;
      state.initializedUserId = targetUserId;
      const tracker = new ReadingMarkerTracker({
        timeline: 'home',
        initiallyArmed: true,
        throttleMs: 10_000,
        sendUpdate: async () => ({}),
        sendBeacon: (payload) => {
          sentBeacons.push({ userId: targetUserId, payload });
          return true;
        },
      });
      state.activeTracker = tracker;
      state.teardownTracker = () => {
        tracker.dispose({ flushWithBeacon: true });
        if (state.activeTracker === tracker) {
          state.activeTracker = null;
        }
      };

      fetchCalls.push(`${targetUserId}:${activeNav}`);
      await Promise.resolve();
      if (state.initSeq !== seq || state.currentUserId !== targetUserId) {
        return;
      }
      if (serverMarker) {
        tracker.seedFromServer(serverMarker);
        state.homeMarkerSnapshot = serverMarker;
      }
      state.homeMarkerLoaded = true;
    };

    const getActiveTracker = (): ReadingMarkerTracker | null =>
      state.activeTracker;
    const getHomeMarkerSnapshot = (): ReadingMarker | null =>
      state.homeMarkerSnapshot;

    // 1. Direct navigation to non-feed routes does NOT fetch home reading markers or create a tracker
    setAccount('user-a');
    for (const nonFeedNav of [
      'notifications',
      'messages',
      'bookmarks',
      'post',
      'profile',
    ]) {
      await syncRoute(nonFeedNav, null);
    }
    assert.equal(fetchCalls.length, 0);
    assert.equal(getActiveTracker(), null);
    assert.equal(state.homeMarkerLoaded, false);

    // 2. Navigating to home feed initializes tracker and fetches once
    const markerA: ReadingMarker = {
      last_read_id: 'p-10',
      last_read_at: '2026-12-29T10:00:00.000Z',
      version: 1,
      updated_at: '2026-12-29T10:00:00.000Z',
    };
    await syncRoute('feed', markerA);
    assert.deepEqual(fetchCalls, ['user-a:feed']);
    assert.equal(state.homeMarkerLoaded, true);
    assert.equal(getHomeMarkerSnapshot()?.last_read_id, 'p-10');
    const trackerA = getActiveTracker();
    assert.ok(trackerA !== null);

    // 3. Leaving feed and returning within the same account session does not refetch and preserves tracker
    trackerA.observe({
      lastReadId: 'p-11',
      lastReadAt: '2026-12-29T10:05:00.000Z',
    });
    await syncRoute('post', markerA);
    await syncRoute('feed', markerA);
    assert.deepEqual(fetchCalls, ['user-a:feed']);
    assert.equal(getActiveTracker(), trackerA);

    // 4. Switching account while on a non-feed route flushes/disposes user-a and does not eagerly fetch for user-b
    setAccount('user-b');
    assert.equal(sentBeacons.length, 1);
    assert.equal(sentBeacons[0].userId, 'user-a');
    assert.equal(sentBeacons[0].payload.home?.last_read_id, 'p-11');
    assert.equal(getActiveTracker(), null);
    assert.equal(state.homeMarkerLoaded, false);
    assert.equal(getHomeMarkerSnapshot(), null);

    await syncRoute('notifications', null);
    assert.deepEqual(fetchCalls, ['user-a:feed']);

    // 5. Navigating user-b to feed fetches user-b's home marker fresh
    const markerB: ReadingMarker = {
      last_read_id: 'p-99',
      last_read_at: '2026-12-30T10:00:00.000Z',
      version: 3,
      updated_at: '2026-12-30T10:00:00.000Z',
    };
    await syncRoute('feed', markerB);
    assert.deepEqual(fetchCalls, ['user-a:feed', 'user-b:feed']);
    assert.equal(getHomeMarkerSnapshot()?.last_read_id, 'p-99');

    // 6. Logout disposes user-b tracker cleanly
    setAccount(null);
    assert.equal(getActiveTracker(), null);
    assert.equal(state.homeMarkerLoaded, false);
    assert.equal(getHomeMarkerSnapshot(), null);
  });

  it('gates followed topics and user lists requests to consuming views and interactive panels', () => {
    // Non-feed direct navigation: neither followed topics nor user lists nor home marker should trigger
    for (const activeNav of [
      'notifications',
      'messages',
      'bookmarks',
      'post',
    ]) {
      assert.equal(
        shouldEnableTopicFollow({
          activeNav,
          activeTag: '',
          listMenuOpen: false,
          discoverDrawerOpen: false,
        }),
        false,
        `Expected topic follow disabled on ${activeNav}`,
      );
      assert.equal(
        shouldLoadUserLists({
          activeNav,
          sort: 'latest',
          activeListId: '',
          listMenuOpen: false,
          listsManagerOpen: false,
        }),
        false,
        `Expected user lists disabled on ${activeNav}`,
      );
      assert.equal(
        shouldInitHomeReadingMarker({ userId: 'u1', activeNav }),
        false,
        `Expected home reading marker disabled on ${activeNav}`,
      );
    }

    // Default home feed (sort === 'latest') enables topic follow & home marker, but does NOT eagerly fetch /api/lists
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'feed',
        activeTag: '',
        listMenuOpen: false,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldInitHomeReadingMarker({ userId: 'u1', activeNav: 'feed' }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'feed',
        sort: 'latest',
        activeListId: '',
        listMenuOpen: false,
        listsManagerOpen: false,
      }),
      false,
    );

    // Switching to following feed, opening list menu, opening lists manager, or viewing activeListId enables /api/lists
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'feed',
        sort: 'following',
        activeListId: '',
        listMenuOpen: false,
        listsManagerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'feed',
        sort: 'latest',
        activeListId: 'list-1',
        listMenuOpen: false,
        listsManagerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'notifications',
        sort: 'latest',
        activeListId: '',
        listMenuOpen: true,
        listsManagerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldLoadUserLists({
        activeNav: 'notifications',
        sort: 'latest',
        activeListId: '',
        listMenuOpen: false,
        listsManagerOpen: true,
      }),
      true,
    );

    // Topic follow enables on search, activeTag, listMenuOpen, or discoverDrawerOpen
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'search',
        activeTag: '',
        listMenuOpen: false,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'notifications',
        activeTag: 'TypeScript',
        listMenuOpen: false,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'notifications',
        activeTag: '',
        listMenuOpen: true,
        discoverDrawerOpen: false,
      }),
      true,
    );
    assert.equal(
      shouldEnableTopicFollow({
        activeNav: 'notifications',
        activeTag: '',
        listMenuOpen: false,
        discoverDrawerOpen: true,
      }),
      true,
    );
  });

  it('keeps home reading marker IntersectionObserver stable on single-post state updates, incrementally binds paginated nodes, and cleans up on removal/reset', () => {
    interface FakeElement {
      getAttribute(name: string): string | null;
    }

    const createFakeNode = (attr: string, id: string): Element =>
      ({
        getAttribute(name: string) {
          return name === attr ? id : null;
        },
      }) as FakeElement as Element;

    class MockIntersectionObserver {
      static instances: MockIntersectionObserver[] = [];
      readonly callback: IntersectionObserverCallback;
      readonly options: IntersectionObserverInit | undefined;
      readonly observed: Element[] = [];
      readonly unobserved: Element[] = [];
      readonly activeNodes = new Set<Element>();
      disconnectCount = 0;

      constructor(
        callback: IntersectionObserverCallback,
        options?: IntersectionObserverInit,
      ) {
        this.callback = callback;
        this.options = options;
        MockIntersectionObserver.instances.push(this);
      }

      observe(target: Element): void {
        this.observed.push(target);
        this.activeNodes.add(target);
      }

      unobserve(target: Element): void {
        this.unobserved.push(target);
        this.activeNodes.delete(target);
      }

      disconnect(): void {
        this.disconnectCount += 1;
        this.activeNodes.clear();
      }

      triggerIntersect(target: Element, isIntersecting = true): void {
        this.callback(
          [
            {
              target,
              isIntersecting,
            } as IntersectionObserverEntry,
          ],
          this as unknown as IntersectionObserver,
        );
      }
    }

    const originalIntersectionObserver = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;

    try {
      interface MockPost extends MockItem {
        liked: boolean;
        bookmarked: boolean;
      }

      const observedPositions: Array<{ id: string; at: string }> = [];
      const tracker = new ReadingMarkerTracker({
        timeline: 'home',
        initiallyArmed: true,
        throttleMs: 60_000,
        sendUpdate: async () => ({}),
      });
      const origObserve = tracker.observe.bind(tracker);
      tracker.observe = (pos) => {
        const accepted = origObserve(pos);
        if (accepted) {
          observedPositions.push({ id: pos.lastReadId, at: pos.lastReadAt });
        }
        return accepted;
      };

      const postByIdRef = { current: new Map<string, MockPost>() };
      const updatePostMap = (items: readonly MockPost[]) => {
        const next = new Map<string, MockPost>();
        for (const item of items) {
          next.set(item.id, item);
        }
        postByIdRef.current = next;
      };

      let domNodes: Element[] = [
        createFakeNode('data-post-id', 'p1'),
        createFakeNode('data-post-id', 'p2'),
      ];
      let queryCount = 0;
      const container: ReadingMarkerObserverContainer = {
        querySelectorAll(selector: string) {
          assert.equal(selector, '[data-post-id]');
          queryCount += 1;
          return domNodes;
        },
      };

      const initialPosts: MockPost[] = [
        {
          id: 'p1',
          createdAt: '2026-12-29T10:01:00.000Z',
          liked: false,
          bookmarked: false,
        },
        {
          id: 'p2',
          createdAt: '2026-12-29T10:02:00.000Z',
          liked: false,
          bookmarked: false,
        },
      ];
      updatePostMap(initialPosts);

      const controller = new ReadingMarkerIntersectionController<MockPost>({
        itemIdAttribute: 'data-post-id',
        getTracker: () => tracker,
        getItemById: (id) => postByIdRef.current.get(id),
      });

      controller.connect(container, initialPosts);
      assert.equal(MockIntersectionObserver.instances.length, 1);
      const observer1 = MockIntersectionObserver.instances[0];
      assert.equal(queryCount, 1);
      assert.deepEqual(observer1.observed, domNodes);
      assert.equal(controller.getObservedNodeCount(), 2);

      // Single-post like & bookmark produces a new array reference with identical IDs:
      // must NOT recreate observer, disconnect, rescan DOM, or re-observe existing nodes.
      const likedPosts: MockPost[] = initialPosts.map((p) =>
        p.id === 'p1' ? { ...p, liked: true, bookmarked: true } : p,
      );
      updatePostMap(likedPosts);
      controller.sync(container, likedPosts);

      assert.equal(MockIntersectionObserver.instances.length, 1);
      assert.equal(observer1.disconnectCount, 0);
      assert.equal(queryCount, 1);
      assert.equal(observer1.observed.length, 2);
      assert.equal(observer1.unobserved.length, 0);

      // Intersection callback still reads latest post metadata via ref map and advances tracker
      observer1.triggerIntersect(domNodes[1]);
      assert.deepEqual(observedPositions, [
        { id: 'p2', at: '2026-12-29T10:02:00.000Z' },
      ]);

      // Infinite scroll appends p3 and p4: only new nodes are observed on the same observer
      const node3 = createFakeNode('data-post-id', 'p3');
      const node4 = createFakeNode('data-post-id', 'p4');
      domNodes = [...domNodes, node3, node4];
      const paginatedPosts: MockPost[] = [
        ...likedPosts,
        {
          id: 'p3',
          createdAt: '2026-12-29T10:03:00.000Z',
          liked: false,
          bookmarked: false,
        },
        {
          id: 'p4',
          createdAt: '2026-12-29T10:04:00.000Z',
          liked: false,
          bookmarked: false,
        },
      ];
      updatePostMap(paginatedPosts);
      controller.sync(container, paginatedPosts);

      assert.equal(MockIntersectionObserver.instances.length, 1);
      assert.equal(observer1.disconnectCount, 0);
      assert.equal(queryCount, 2);
      assert.deepEqual(observer1.observed.slice(2), [node3, node4]);
      assert.equal(observer1.unobserved.length, 0);
      assert.equal(controller.getObservedNodeCount(), 4);

      // Intersecting newly appended p4 advances the reading cursor
      observer1.triggerIntersect(node4);
      assert.deepEqual(observedPositions, [
        { id: 'p2', at: '2026-12-29T10:02:00.000Z' },
        { id: 'p4', at: '2026-12-29T10:04:00.000Z' },
      ]);

      // Deleting/unmounting p2 calls unobserve only for p2 without re-observing survivors
      const removedNode = domNodes[1];
      domNodes = [domNodes[0], node3, node4];
      const afterRemoval = paginatedPosts.filter((p) => p.id !== 'p2');
      updatePostMap(afterRemoval);
      controller.sync(container, afterRemoval);

      assert.equal(MockIntersectionObserver.instances.length, 1);
      assert.deepEqual(observer1.unobserved, [removedNode]);
      assert.equal(observer1.observed.length, 4);
      assert.equal(controller.getObservedNodeCount(), 3);

      // Switching feed/anchor context disconnects cleanly and rebinds fresh container nodes
      controller.disconnect();
      assert.equal(observer1.disconnectCount, 1);
      assert.equal(controller.isConnected(), false);
      assert.equal(controller.getObservedNodeCount(), 0);

      const resetNode = createFakeNode('data-post-id', 'p10');
      const resetContainer: ReadingMarkerObserverContainer = {
        querySelectorAll: () => [resetNode],
      };
      const resetPosts: MockPost[] = [
        {
          id: 'p10',
          createdAt: '2026-12-29T10:10:00.000Z',
          liked: false,
          bookmarked: false,
        },
      ];
      updatePostMap(resetPosts);
      controller.connect(resetContainer, resetPosts);

      assert.equal(MockIntersectionObserver.instances.length, 2);
      const observer2 = MockIntersectionObserver.instances[1];
      assert.deepEqual(observer2.observed, [resetNode]);
      assert.equal(controller.getObservedNodeCount(), 1);

      controller.disconnect();
      tracker.dispose();
    } finally {
      globalThis.IntersectionObserver = originalIntersectionObserver;
    }
  });

  it('keeps notifications reading marker observer stable on mark-read updates and handles empty-to-populated container mount/unmount', () => {
    const createFakeNode = (id: string): Element =>
      ({
        getAttribute(name: string) {
          return name === 'data-notification-id' ? id : null;
        },
      }) as unknown as Element;

    class MockIntersectionObserver {
      static instances: MockIntersectionObserver[] = [];
      readonly callback: IntersectionObserverCallback;
      readonly observed: Element[] = [];
      readonly unobserved: Element[] = [];
      disconnectCount = 0;

      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
        MockIntersectionObserver.instances.push(this);
      }

      observe(target: Element): void {
        this.observed.push(target);
      }

      unobserve(target: Element): void {
        this.unobserved.push(target);
      }

      disconnect(): void {
        this.disconnectCount += 1;
      }

      triggerIntersect(target: Element): void {
        this.callback(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
    }

    const originalIntersectionObserver = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;

    try {
      interface MockNotification extends MockItem {
        isRead: boolean;
      }

      const observedIds: string[] = [];
      const tracker = new ReadingMarkerTracker({
        timeline: 'notifications',
        initiallyArmed: true,
        throttleMs: 60_000,
        sendUpdate: async () => ({}),
      });
      const origObserve = tracker.observe.bind(tracker);
      tracker.observe = (pos) => {
        const accepted = origObserve(pos);
        if (accepted) {
          observedIds.push(pos.lastReadId);
        }
        return accepted;
      };

      const notificationByIdRef = {
        current: new Map<string, MockNotification>(),
      };
      const updateNotificationMap = (items: readonly MockNotification[]) => {
        const next = new Map<string, MockNotification>();
        for (const item of items) {
          next.set(item.id, item);
        }
        notificationByIdRef.current = next;
      };

      const controller =
        new ReadingMarkerIntersectionController<MockNotification>({
          itemIdAttribute: 'data-notification-id',
          getTracker: () => tracker,
          getItemById: (id) => notificationByIdRef.current.get(id),
        });

      // Initially empty list: container <ul> is not mounted yet (null)
      controller.connect(null, []);
      assert.equal(MockIntersectionObserver.instances.length, 1);
      const observer = MockIntersectionObserver.instances[0];
      assert.equal(controller.getObservedNodeCount(), 0);

      // Notifications arrive and <ul> mounts: same observer binds initial nodes
      let listNodes = [createFakeNode('n1'), createFakeNode('n2')];
      let scanCount = 0;
      const listContainer: ReadingMarkerObserverContainer = {
        querySelectorAll(selector: string) {
          assert.equal(selector, '[data-notification-id]');
          scanCount += 1;
          return listNodes;
        },
      };

      const initialItems: MockNotification[] = [
        { id: 'n1', createdAt: '2026-12-29T10:01:00.000Z', isRead: false },
        { id: 'n2', createdAt: '2026-12-29T10:02:00.000Z', isRead: false },
      ];
      updateNotificationMap(initialItems);
      controller.sync(listContainer, initialItems);

      assert.equal(MockIntersectionObserver.instances.length, 1);
      assert.equal(scanCount, 1);
      assert.deepEqual(observer.observed, listNodes);

      // Marking n1 as read updates array reference without changing IDs: no rebuild, no DOM scan
      const readUpdated: MockNotification[] = initialItems.map((n) =>
        n.id === 'n1' ? { ...n, isRead: true } : n,
      );
      updateNotificationMap(readUpdated);
      controller.sync(listContainer, readUpdated);

      assert.equal(MockIntersectionObserver.instances.length, 1);
      assert.equal(observer.disconnectCount, 0);
      assert.equal(scanCount, 1);
      assert.equal(observer.observed.length, 2);

      // Paginated append adds n3: only n3 is observed and triggers cursor update
      const node3 = createFakeNode('n3');
      listNodes = [...listNodes, node3];
      const appendedItems: MockNotification[] = [
        ...readUpdated,
        { id: 'n3', createdAt: '2026-12-29T10:03:00.000Z', isRead: false },
      ];
      updateNotificationMap(appendedItems);
      controller.sync(listContainer, appendedItems);

      assert.equal(MockIntersectionObserver.instances.length, 1);
      assert.equal(scanCount, 2);
      assert.deepEqual(observer.observed.slice(2), [node3]);
      observer.triggerIntersect(node3);
      assert.deepEqual(observedIds, ['n3']);

      // Clearing list / unmounting <ul> unobserves all tracked nodes to avoid leaking stale refs
      updateNotificationMap([]);
      controller.sync(null, []);
      assert.equal(observer.unobserved.length, 3);
      assert.equal(controller.getObservedNodeCount(), 0);

      controller.disconnect();
      tracker.dispose();
    } finally {
      globalThis.IntersectionObserver = originalIntersectionObserver;
    }
  });
});
