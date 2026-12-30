import type {
  ReadingMarkersMap,
  ReadingMarkersUpdatePayload,
  ReadingMarkerTimeline,
} from '@shared/reading-markers';
import { requestJson } from '@/lib/apiClient';

export const getReadingMarkers = (
  timelines: readonly ReadingMarkerTimeline[] = ['home', 'notifications'],
) => {
  const sp = new URLSearchParams();
  for (const timeline of timelines) {
    sp.append('timeline[]', timeline);
  }
  const qs = sp.toString();
  return requestJson<ReadingMarkersMap>(`/api/markers${qs ? `?${qs}` : ''}`, {
    skipUnauthorizedEvent: true,
  });
};

export const updateReadingMarkers = (
  payload: ReadingMarkersUpdatePayload,
  options?: { keepalive?: boolean },
) =>
  requestJson<ReadingMarkersMap>('/api/markers', {
    method: 'POST',
    body: JSON.stringify(payload),
    skipUnauthorizedEvent: true,
    keepalive: options?.keepalive,
  });

export function sendReadingMarkersBeacon(
  payload: ReadingMarkersUpdatePayload,
): boolean {
  const serialized = JSON.stringify(payload);
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.sendBeacon === 'function'
  ) {
    try {
      const blob = new Blob([serialized], { type: 'application/json' });
      if (navigator.sendBeacon('/api/markers', blob)) {
        return true;
      }
    } catch {
      // Fall through to keepalive fetch
    }
  }

  if (typeof fetch === 'function') {
    try {
      void fetch('/api/markers', {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: serialized,
      }).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
