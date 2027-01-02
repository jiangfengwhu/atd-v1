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
  hasNewerItemsAboveMarker,
  mergeAnchorContextIntoFeed,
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
});
