export interface SlidingWindowRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  nextAvailableAt: string | null;
}

export function computeWindowStartIso(
  nowMs: number,
  windowSeconds: number,
): string {
  return new Date(nowMs - windowSeconds * 1000).toISOString();
}

export function evaluateSlidingWindowRateLimit(
  recentTimestampsAsc: readonly string[],
  windowSeconds: number,
  maxPerWindow: number,
  nowMs: number,
): SlidingWindowRateLimitResult {
  if (recentTimestampsAsc.length < maxPerWindow) {
    return {
      allowed: true,
      retryAfterSeconds: 0,
      nextAvailableAt: null,
    };
  }

  const oldestMs = Date.parse(recentTimestampsAsc[0] ?? '');
  const nextMs = Number.isFinite(oldestMs)
    ? oldestMs + windowSeconds * 1000
    : nowMs + windowSeconds * 1000;
  const retryAfterSeconds = Math.max(1, Math.ceil((nextMs - nowMs) / 1000));

  return {
    allowed: false,
    retryAfterSeconds,
    nextAvailableAt: new Date(nextMs).toISOString(),
  };
}
