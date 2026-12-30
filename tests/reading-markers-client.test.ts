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
  ReadingMarkerTracker,
  resolveReadingMarkerDivider,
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
  });
});
