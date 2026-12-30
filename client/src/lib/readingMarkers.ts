import {
  compareReadingPositions,
  type ReadingCursorPosition,
  type ReadingMarker,
  type ReadingMarkersMap,
  type ReadingMarkersUpdatePayload,
  type ReadingMarkerTimeline,
} from '@shared/reading-markers';

export const DEFAULT_MARKER_THROTTLE_MS = 4000;

export interface ReadingMarkerDividerResolution {
  /** Index in the loaded list where the "上次读到这里" divider should be rendered right above. */
  index: number;
  /** ID of the item directly below the divider. */
  targetItemId: string;
  /** True if `marker.last_read_id` matched an item in the loaded list directly. */
  exactMatch: boolean;
  /** True if the exact anchor was missing (likely deleted/hidden) and we fell back by `last_read_at`. */
  fallbackByTimestamp: boolean;
  /** True if the anchor is older than all currently loaded items and may exist on a later page. */
  offPage: boolean;
}

export function resolveReadingMarkerDivider<T>(
  items: readonly T[],
  marker: ReadingMarker | null,
  options: {
    getId: (item: T) => string;
    getCreatedAt: (item: T) => string;
    hasMore?: boolean;
  },
): ReadingMarkerDividerResolution | null {
  if (!marker || items.length === 0) {
    return null;
  }

  const exactIndex = items.findIndex(
    (item) => options.getId(item) === marker.last_read_id,
  );
  if (exactIndex >= 0) {
    return {
      index: exactIndex,
      targetItemId: options.getId(items[exactIndex]),
      exactMatch: true,
      fallbackByTimestamp: false,
      offPage: false,
    };
  }

  const markerMs = Date.parse(marker.last_read_at);
  if (Number.isNaN(markerMs)) {
    return null;
  }

  const oldestItem = items[items.length - 1];
  const oldestMs = oldestItem
    ? Date.parse(options.getCreatedAt(oldestItem))
    : Number.NaN;

  // If the marker timestamp is strictly older than our oldest loaded item and more pages exist,
  // treat it as off-page so the user can jump directly via anchor-context / paging.
  if (options.hasMore && !Number.isNaN(oldestMs) && markerMs < oldestMs) {
    return {
      index: -1,
      targetItemId: marker.last_read_id,
      exactMatch: false,
      fallbackByTimestamp: false,
      offPage: true,
    };
  }

  // Otherwise, the anchor post/notification was likely deleted or hidden;
  // locate the closest item at or before `marker.last_read_at`.
  for (let i = 0; i < items.length; i += 1) {
    const itemMs = Date.parse(options.getCreatedAt(items[i]));
    if (!Number.isNaN(itemMs) && itemMs <= markerMs) {
      return {
        index: i,
        targetItemId: options.getId(items[i]),
        exactMatch: false,
        fallbackByTimestamp: true,
        offPage: false,
      };
    }
  }

  // All loaded items are newer than `marker.last_read_at` and no more pages exist;
  // degrade smoothly to top (no broken divider).
  return null;
}

export interface ReadingMarkerTrackerOptions {
  timeline: ReadingMarkerTimeline;
  throttleMs?: number;
  sendUpdate: (
    payload: ReadingMarkersUpdatePayload,
    options?: { keepalive?: boolean },
  ) => Promise<ReadingMarkersMap>;
  sendBeacon?: (payload: ReadingMarkersUpdatePayload) => boolean;
  onSynced?: (marker: ReadingMarker) => void;
  now?: () => number;
}

/**
 * Throttled & coalesced monotonic reading cursor tracker.
 * - Only queues updates when `(lastReadAt, lastReadId)` advances forward.
 * - Coalesces bursts into at most one network write per `throttleMs` (3-5s).
 * - Supports immediate `sendBeacon` / `keepalive` flush on page hide or unmount.
 */
export class ReadingMarkerTracker {
  private readonly timeline: ReadingMarkerTimeline;
  private readonly throttleMs: number;
  private readonly sendUpdate: ReadingMarkerTrackerOptions['sendUpdate'];
  private readonly sendBeacon?: ReadingMarkerTrackerOptions['sendBeacon'];
  private readonly onSynced?: ReadingMarkerTrackerOptions['onSynced'];
  private readonly now: () => number;

  private confirmed: ReadingCursorPosition | null = null;
  private pending: ReadingCursorPosition | null = null;
  private version: number | undefined;
  private lastFlushAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private disposed = false;

  constructor(options: ReadingMarkerTrackerOptions) {
    this.timeline = options.timeline;
    this.throttleMs = options.throttleMs ?? DEFAULT_MARKER_THROTTLE_MS;
    this.sendUpdate = options.sendUpdate;
    this.sendBeacon = options.sendBeacon;
    this.onSynced = options.onSynced;
    this.now = options.now ?? (() => Date.now());
  }

  seedFromServer(marker: ReadingMarker | null): void {
    if (!marker) return;
    const serverPos: ReadingCursorPosition = {
      lastReadId: marker.last_read_id,
      lastReadAt: marker.last_read_at,
    };
    if (
      !this.confirmed ||
      compareReadingPositions(serverPos, this.confirmed) >= 0
    ) {
      this.confirmed = serverPos;
    }
    if (
      this.version === undefined ||
      (Number.isInteger(marker.version) && marker.version >= this.version)
    ) {
      this.version = marker.version;
    }
    if (this.pending && compareReadingPositions(this.pending, serverPos) <= 0) {
      this.pending = null;
      this.clearTimer();
    }
  }

  observe(candidate: ReadingCursorPosition): boolean {
    if (this.disposed) return false;
    const id = candidate.lastReadId.trim();
    const at = candidate.lastReadAt.trim();
    if (!id || !at || Number.isNaN(Date.parse(at))) {
      return false;
    }
    const normalized: ReadingCursorPosition = {
      lastReadId: id,
      lastReadAt: new Date(Date.parse(at)).toISOString(),
    };

    const baseline = this.pending ?? this.confirmed;
    if (baseline && compareReadingPositions(normalized, baseline) <= 0) {
      return false;
    }

    this.pending = normalized;
    this.scheduleFlush();
    return true;
  }

  hasPending(): boolean {
    return this.pending !== null;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleFlush(): void {
    if (this.disposed || this.timer !== null || this.inFlight) {
      return;
    }
    const elapsed = this.now() - this.lastFlushAt;
    const delay =
      this.lastFlushAt === 0
        ? this.throttleMs
        : Math.max(0, this.throttleMs - elapsed);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, delay);
  }

  private buildPayload(
    target: ReadingCursorPosition,
  ): ReadingMarkersUpdatePayload {
    return {
      [this.timeline]: {
        last_read_id: target.lastReadId,
        last_read_at: target.lastReadAt,
        ...(this.version !== undefined ? { version: this.version } : {}),
      },
    };
  }

  async flush(options?: { useBeacon?: boolean }): Promise<boolean> {
    this.clearTimer();
    const target = this.pending;
    if (!target) {
      return false;
    }

    const payload = this.buildPayload(target);
    this.pending = null;
    this.lastFlushAt = this.now();

    if (options?.useBeacon) {
      this.confirmed = target;
      if (this.sendBeacon) {
        return this.sendBeacon(payload);
      }
      try {
        await this.sendUpdate(payload, { keepalive: true });
        return true;
      } catch {
        return false;
      }
    }

    if (this.inFlight) {
      // Re-queue so the in-flight completion will pick it up.
      this.pending = target;
      return false;
    }

    this.inFlight = true;
    try {
      const res = await this.sendUpdate(payload);
      const synced = res[this.timeline];
      if (synced) {
        this.seedFromServer(synced);
        this.onSynced?.(synced);
      } else {
        this.confirmed = target;
      }
      return true;
    } catch {
      // Preserve pending if nothing newer superseded it so a future flush or hide can retry.
      if (!this.pending || compareReadingPositions(target, this.pending) > 0) {
        this.pending = target;
      }
      return false;
    } finally {
      this.inFlight = false;
      if (!this.disposed && this.pending) {
        this.scheduleFlush();
      }
    }
  }

  dispose(options?: { flushWithBeacon?: boolean }): void {
    if (options?.flushWithBeacon && this.pending) {
      void this.flush({ useBeacon: true });
    }
    this.disposed = true;
    this.clearTimer();
    this.pending = null;
  }
}
