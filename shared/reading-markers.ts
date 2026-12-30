export const CORE_READING_MARKER_TIMELINES = ['home', 'notifications'] as const;

export type CoreReadingMarkerTimeline =
  (typeof CORE_READING_MARKER_TIMELINES)[number];

export type ReadingMarkerTimeline =
  CoreReadingMarkerTimeline | `list:${string}`;

export interface ReadingMarker {
  last_read_id: string;
  last_read_at: string;
  version: number;
  updated_at: string;
}

export type ReadingMarkersMap = Partial<Record<string, ReadingMarker>>;

export interface ReadingMarkerUpdateInput {
  last_read_id?: string;
  lastReadId?: string;
  last_read_at?: string;
  lastReadAt?: string;
  version?: number;
  reset?: boolean;
}

export type ReadingMarkersUpdatePayload = Record<
  string,
  ReadingMarkerUpdateInput
>;

const LIST_TIMELINE_RE = /^list:[a-zA-Z0-9_-]{1,64}$/;
export const MAX_MARKER_ID_LENGTH = 128;
export const MAX_MARKER_TIMESTAMP_LENGTH = 64;

export function isValidReadingMarkerTimeline(
  value: string,
): value is ReadingMarkerTimeline {
  if (value === 'home' || value === 'notifications') {
    return true;
  }
  return LIST_TIMELINE_RE.test(value);
}

export function normalizeMarkerIsoTimestamp(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_MARKER_TIMESTAMP_LENGTH) {
    return null;
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) {
    return null;
  }
  return new Date(ms).toISOString();
}

export interface ReadingCursorPosition {
  lastReadAt: string;
  lastReadId: string;
}

/**
 * Compares two reading cursor positions monotonically.
 * Returns > 0 if `a` is newer (further forward) than `b`,
 * < 0 if `a` is older than `b`, and 0 if equal.
 */
export function compareReadingPositions(
  a: ReadingCursorPosition,
  b: ReadingCursorPosition,
): number {
  const aMs = Date.parse(a.lastReadAt);
  const bMs = Date.parse(b.lastReadAt);
  if (!Number.isNaN(aMs) && !Number.isNaN(bMs)) {
    if (aMs !== bMs) {
      return aMs > bMs ? 1 : -1;
    }
  } else if (a.lastReadAt !== b.lastReadAt) {
    return a.lastReadAt > b.lastReadAt ? 1 : -1;
  }
  if (a.lastReadId === b.lastReadId) {
    return 0;
  }
  return a.lastReadId > b.lastReadId ? 1 : -1;
}
