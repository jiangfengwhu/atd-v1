import {
  compareReadingPositions,
  type ReadingCursorPosition,
  type ReadingMarker,
  type ReadingMarkersMap,
  type ReadingMarkersUpdatePayload,
  type ReadingMarkerTimeline,
} from '@shared/reading-markers';

export const DEFAULT_MARKER_THROTTLE_MS = 4000;
export const READING_MARKER_SCROLL_UNLOCK_THRESHOLD_PX = 240;
export const DEFAULT_MARKER_SCAN_BATCH_PAGES = 10;

export function hasNewerItemsAboveMarker<T>(
  marker: ReadingMarker | null,
  topItem: T | null | undefined,
  options: {
    getId: (item: T) => string;
    getCreatedAt: (item: T) => string;
  },
): boolean {
  if (!marker || !topItem) {
    return false;
  }
  const topId = options.getId(topItem).trim();
  const topAt = options.getCreatedAt(topItem).trim();
  if (!topId || !topAt || Number.isNaN(Date.parse(topAt))) {
    return false;
  }
  return (
    compareReadingPositions(
      { lastReadId: topId, lastReadAt: topAt },
      { lastReadId: marker.last_read_id, lastReadAt: marker.last_read_at },
    ) > 0
  );
}

export function mergeAnchorContextIntoFeed<T>(
  anchorItems: readonly T[],
  regularItems: readonly T[],
  options: {
    getId: (item: T) => string;
    getCreatedAt: (item: T) => string;
  },
): T[] {
  const seen = new Set<string>();
  const combined: T[] = [];
  for (const item of anchorItems) {
    const id = options.getId(item);
    if (!seen.has(id)) {
      seen.add(id);
      combined.push(item);
    }
  }
  for (const item of regularItems) {
    const id = options.getId(item);
    if (!seen.has(id)) {
      seen.add(id);
      combined.push(item);
    }
  }
  combined.sort((a, b) =>
    compareReadingPositions(
      { lastReadId: options.getId(b), lastReadAt: options.getCreatedAt(b) },
      { lastReadId: options.getId(a), lastReadAt: options.getCreatedAt(a) },
    ),
  );
  return combined;
}

export type ReadingMarkerPageScanResult =
  | {
      status: 'found';
      resolution: ReadingMarkerDividerResolution;
      pagesLoaded: number;
    }
  | {
      status: 'continue';
      pagesLoaded: number;
    }
  | {
      status: 'missing';
      pagesLoaded: number;
    }
  | {
      status: 'error';
      pagesLoaded: number;
    };

export async function scanPagesForReadingMarker<T>(options: {
  marker: ReadingMarker;
  getItems: () => readonly T[];
  getHasMore: () => boolean;
  loadMore: () => Promise<void>;
  getLoadMoreError?: () => string | null;
  getId: (item: T) => string;
  getCreatedAt: (item: T) => string;
  maxPagesPerBatch?: number;
}): Promise<ReadingMarkerPageScanResult> {
  const maxPages = Math.max(
    1,
    options.maxPagesPerBatch ?? DEFAULT_MARKER_SCAN_BATCH_PAGES,
  );

  const initial = resolveReadingMarkerDivider(
    options.getItems(),
    options.marker,
    {
      getId: options.getId,
      getCreatedAt: options.getCreatedAt,
      hasMore: options.getHasMore(),
    },
  );
  if (initial && !initial.offPage) {
    return { status: 'found', resolution: initial, pagesLoaded: 0 };
  }

  let pagesLoaded = 0;
  for (let attempt = 0; attempt < maxPages; attempt += 1) {
    if (!options.getHasMore()) {
      break;
    }
    const prevCount = options.getItems().length;
    try {
      await options.loadMore();
    } catch {
      return { status: 'error', pagesLoaded };
    }
    if (options.getLoadMoreError?.()) {
      return { status: 'error', pagesLoaded };
    }
    pagesLoaded += 1;

    const currentItems = options.getItems();
    const resolved = resolveReadingMarkerDivider(currentItems, options.marker, {
      getId: options.getId,
      getCreatedAt: options.getCreatedAt,
      hasMore: options.getHasMore(),
    });
    if (resolved && !resolved.offPage) {
      return { status: 'found', resolution: resolved, pagesLoaded };
    }
    if (currentItems.length <= prevCount && !options.getHasMore()) {
      break;
    }
    if (currentItems.length <= prevCount) {
      return { status: 'error', pagesLoaded };
    }
  }

  if (options.getHasMore()) {
    return { status: 'continue', pagesLoaded };
  }

  const finalResolved = resolveReadingMarkerDivider(
    options.getItems(),
    options.marker,
    {
      getId: options.getId,
      getCreatedAt: options.getCreatedAt,
      hasMore: false,
    },
  );
  if (finalResolved) {
    return { status: 'found', resolution: finalResolved, pagesLoaded };
  }
  return { status: 'missing', pagesLoaded };
}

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
  /** Whether the tracker starts armed (unlocked) for immediate observation. Defaults to true. */
  initiallyArmed?: boolean;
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
 * - Supports interaction gating (`armed` lock) so revisiting with unread items above
 *   the server marker never auto-overwrites progress before user interaction.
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

  private armed: boolean;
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
    this.armed = options.initiallyArmed ?? true;
    this.sendUpdate = options.sendUpdate;
    this.sendBeacon = options.sendBeacon;
    this.onSynced = options.onSynced;
    this.now = options.now ?? (() => Date.now());
  }

  isArmed(): boolean {
    return this.armed;
  }

  arm(): void {
    if (this.disposed) return;
    this.armed = true;
  }

  disarm(): void {
    this.armed = false;
    this.pending = null;
    this.clearTimer();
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
    if (this.disposed || !this.armed) return false;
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
    if (this.disposed || !this.armed || this.timer !== null || this.inFlight) {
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
    if (!this.armed) {
      this.pending = null;
      return false;
    }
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
      if (!this.disposed && this.armed && this.pending) {
        this.scheduleFlush();
      }
    }
  }

  dispose(options?: { flushWithBeacon?: boolean }): void {
    if (this.armed && options?.flushWithBeacon && this.pending) {
      void this.flush({ useBeacon: true });
    }
    this.disposed = true;
    this.clearTimer();
    this.pending = null;
  }
}

export interface ReadingMarkerObservableItem {
  id: string;
  createdAt: string;
}

export interface ReadingMarkerObserverContainer {
  querySelectorAll(selector: string): Iterable<Element>;
}

export interface ReadingMarkerIntersectionControllerOptions<
  T extends ReadingMarkerObservableItem,
> {
  itemIdAttribute: string;
  getTracker: () => ReadingMarkerTracker | null;
  getItemById: (id: string) => T | undefined;
  threshold?: number;
  root?: Element | Document | null;
}

/**
 * Manages a single IntersectionObserver instance across list updates and
 * incrementally binds/unbinds item DOM nodes only when the container or item ID
 * sequence changes.
 */
export class ReadingMarkerIntersectionController<
  T extends ReadingMarkerObservableItem,
> {
  private readonly itemIdAttribute: string;
  private readonly getTracker: () => ReadingMarkerTracker | null;
  private readonly getItemById: (id: string) => T | undefined;
  private readonly threshold: number;
  private readonly root: Element | Document | null;

  private observer: IntersectionObserver | null = null;
  private observedNodes = new Set<Element>();
  private syncedIds: string[] = [];
  private lastContainer: ReadingMarkerObserverContainer | null = null;

  constructor(options: ReadingMarkerIntersectionControllerOptions<T>) {
    this.itemIdAttribute = options.itemIdAttribute;
    this.getTracker = options.getTracker;
    this.getItemById = options.getItemById;
    this.threshold = options.threshold ?? 0.35;
    this.root = options.root ?? null;
  }

  connect(
    container: ReadingMarkerObserverContainer | null,
    items: readonly T[],
  ): void {
    this.disconnect();
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const tracker = this.getTracker();
        if (!tracker) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.getAttribute(this.itemIdAttribute);
          if (!id) continue;
          const item = this.getItemById(id);
          if (!item) continue;
          tracker.observe({
            lastReadId: item.id,
            lastReadAt: item.createdAt,
          });
        }
      },
      {
        root: this.root,
        threshold: this.threshold,
      },
    );

    this.observer = observer;
    this.syncNodes(container, items, { force: true });
  }

  sync(
    container: ReadingMarkerObserverContainer | null,
    items: readonly T[],
  ): void {
    if (!this.observer) {
      return;
    }
    this.syncNodes(container, items, { force: false });
  }

  disconnect(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    this.observedNodes.clear();
    this.syncedIds = [];
    this.lastContainer = null;
  }

  getObservedNodeCount(): number {
    return this.observedNodes.size;
  }

  isConnected(): boolean {
    return this.observer !== null;
  }

  private syncNodes(
    container: ReadingMarkerObserverContainer | null,
    items: readonly T[],
    options: { force: boolean },
  ): void {
    const observer = this.observer;
    if (!observer) return;

    if (!container || items.length === 0) {
      if (this.observedNodes.size > 0) {
        for (const node of this.observedNodes) {
          observer.unobserve(node);
        }
        this.observedNodes.clear();
      }
      this.syncedIds = [];
      this.lastContainer = container;
      return;
    }

    const sameContainer = container === this.lastContainer;
    if (
      !options.force &&
      sameContainer &&
      this.observedNodes.size > 0 &&
      this.hasSameItemIds(items)
    ) {
      return;
    }

    const queriedNodes = container.querySelectorAll(
      `[${this.itemIdAttribute}]`,
    );
    const currentNodes = new Set<Element>();

    for (const node of queriedNodes) {
      currentNodes.add(node);
      if (!this.observedNodes.has(node)) {
        observer.observe(node);
        this.observedNodes.add(node);
      }
    }

    for (const node of this.observedNodes) {
      if (!currentNodes.has(node)) {
        observer.unobserve(node);
        this.observedNodes.delete(node);
      }
    }

    this.syncedIds = items.map((item) => item.id);
    this.lastContainer = container;
  }

  private hasSameItemIds(items: readonly T[]): boolean {
    if (this.syncedIds.length !== items.length) {
      return false;
    }
    for (let i = 0; i < items.length; i += 1) {
      if (this.syncedIds[i] !== items[i].id) {
        return false;
      }
    }
    return true;
  }
}
