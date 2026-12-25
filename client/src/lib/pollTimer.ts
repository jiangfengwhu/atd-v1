export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const MAX_POLL_TIMER_DELAY_MS = DAY_MS;

export function isPollExpired(
  expiresAt: string,
  expired: boolean,
  nowMs: number = Date.now(),
): boolean {
  if (expired) {
    return true;
  }
  const expiresAtMs = Date.parse(expiresAt);
  return Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs;
}

export function formatPollRemaining(
  expiresAt: string,
  expired: boolean,
  nowMs: number = Date.now(),
): string {
  const diffMs = Date.parse(expiresAt) - nowMs;
  if (expired || !Number.isFinite(diffMs) || diffMs <= 0) {
    return '已结束';
  }
  const totalMinutes = Math.ceil(diffMs / MINUTE_MS);
  if (totalMinutes < 60) {
    return totalMinutes <= 1 ? '剩余不到 1 分钟' : `剩余 ${totalMinutes} 分钟`;
  }
  const totalHours = Math.ceil(diffMs / HOUR_MS);
  if (totalHours < 24) {
    return `剩余 ${totalHours} 小时`;
  }
  const totalDays = Math.ceil(diffMs / DAY_MS);
  return `剩余 ${totalDays} 天`;
}

/**
 * Computes the exact delay (in ms) until `formatPollRemaining` or `isPollExpired`
 * changes its output, capped at `MAX_POLL_TIMER_DELAY_MS` (24h) to avoid 32-bit
 * signed integer timer overflow in browsers.
 *
 * Returns `null` when the poll is already expired or `expiresAt` is invalid.
 */
export function getNextPollRefreshDelayMs(
  expiresAt: string,
  expired: boolean,
  nowMs: number = Date.now(),
): number | null {
  if (expired) {
    return null;
  }
  const expiresAtMs = Date.parse(expiresAt);
  const diffMs = expiresAtMs - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return null;
  }

  let delayMs: number;
  if (diffMs <= MINUTE_MS) {
    delayMs = diffMs;
  } else if (diffMs <= 59 * MINUTE_MS) {
    const totalMinutes = Math.ceil(diffMs / MINUTE_MS);
    delayMs = diffMs - (totalMinutes - 1) * MINUTE_MS;
  } else if (diffMs <= HOUR_MS) {
    delayMs = diffMs - 59 * MINUTE_MS;
  } else if (diffMs <= 23 * HOUR_MS) {
    const totalHours = Math.ceil(diffMs / HOUR_MS);
    delayMs = diffMs - (totalHours - 1) * HOUR_MS;
  } else if (diffMs <= DAY_MS) {
    delayMs = diffMs - 23 * HOUR_MS;
  } else {
    const totalDays = Math.ceil(diffMs / DAY_MS);
    delayMs = diffMs - (totalDays - 1) * DAY_MS;
  }

  return Math.min(Math.max(1, Math.ceil(delayMs)), MAX_POLL_TIMER_DELAY_MS);
}

export interface VisibilityTargetLike {
  readonly visibilityState: string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

export interface SchedulePollRefreshOptions {
  expiresAt: string;
  expired: boolean;
  nowMs?: number;
  onTick: (nowMs: number) => void;
  now?: () => number;
  visibilityTarget?: VisibilityTargetLike | null;
  setTimeoutFn?: typeof globalThis.setTimeout;
  clearTimeoutFn?: typeof globalThis.clearTimeout;
}

/**
 * Schedules a single `setTimeout` for the next poll countdown transition and
 * subscribes to `visibilitychange` so returning to the foreground immediately
 * syncs `nowMs`. Returns a cleanup function that releases both resources.
 */
export function schedulePollRefresh({
  expiresAt,
  expired,
  nowMs,
  onTick,
  now = () => Date.now(),
  visibilityTarget = typeof document !== 'undefined' ? document : null,
  setTimeoutFn = globalThis.setTimeout,
  clearTimeoutFn = globalThis.clearTimeout,
}: SchedulePollRefreshOptions): () => void {
  const currentNowMs = nowMs ?? now();
  const delayMs = getNextPollRefreshDelayMs(expiresAt, expired, currentNowMs);
  if (delayMs === null) {
    return () => {};
  }

  let disposed = false;
  const timerId = setTimeoutFn(() => {
    if (!disposed) {
      onTick(now());
    }
  }, delayMs);

  const handleVisibilityChange = () => {
    if (!disposed && visibilityTarget?.visibilityState === 'visible') {
      onTick(now());
    }
  };

  visibilityTarget?.addEventListener(
    'visibilitychange',
    handleVisibilityChange,
  );

  return () => {
    disposed = true;
    clearTimeoutFn(timerId);
    visibilityTarget?.removeEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );
  };
}
