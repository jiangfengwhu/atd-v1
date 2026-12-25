import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAY_MS,
  formatPollRemaining,
  getNextPollRefreshDelayMs,
  HOUR_MS,
  isPollExpired,
  MAX_POLL_TIMER_DELAY_MS,
  MINUTE_MS,
  schedulePollRefresh,
  type VisibilityTargetLike,
} from '../client/src/lib/pollTimer.ts';

class MockVisibilityTarget implements VisibilityTargetLike {
  visibilityState: string = 'visible';
  private listeners = new Set<() => void>();

  addEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.delete(listener);
  }

  emit(nextState: string): void {
    this.visibilityState = nextState;
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}

test('formatPollRemaining and isPollExpired handle seconds, minutes, hours, days, and expiration', () => {
  const base = Date.parse('2026-06-15T12:00:00.000Z');

  assert.equal(
    formatPollRemaining(new Date(base + 30_000).toISOString(), false, base),
    '剩余不到 1 分钟',
  );
  assert.equal(
    formatPollRemaining(new Date(base + MINUTE_MS).toISOString(), false, base),
    '剩余不到 1 分钟',
  );
  assert.equal(
    formatPollRemaining(
      new Date(base + 2 * MINUTE_MS).toISOString(),
      false,
      base,
    ),
    '剩余 2 分钟',
  );
  assert.equal(
    formatPollRemaining(
      new Date(base + 59 * MINUTE_MS).toISOString(),
      false,
      base,
    ),
    '剩余 59 分钟',
  );
  assert.equal(
    formatPollRemaining(
      new Date(base + 59 * MINUTE_MS + 1000).toISOString(),
      false,
      base,
    ),
    '剩余 1 小时',
  );
  assert.equal(
    formatPollRemaining(
      new Date(base + 23 * HOUR_MS).toISOString(),
      false,
      base,
    ),
    '剩余 23 小时',
  );
  assert.equal(
    formatPollRemaining(
      new Date(base + 23 * HOUR_MS + 1000).toISOString(),
      false,
      base,
    ),
    '剩余 1 天',
  );
  assert.equal(
    formatPollRemaining(new Date(base + 3 * DAY_MS).toISOString(), false, base),
    '剩余 3 天',
  );
  assert.equal(
    formatPollRemaining(new Date(base).toISOString(), false, base),
    '已结束',
  );
  assert.equal(
    formatPollRemaining(new Date(base + HOUR_MS).toISOString(), true, base),
    '已结束',
  );
  assert.equal(formatPollRemaining('not-a-date', false, base), '已结束');

  assert.equal(
    isPollExpired(new Date(base + 1).toISOString(), false, base),
    false,
  );
  assert.equal(isPollExpired(new Date(base).toISOString(), false, base), true);
  assert.equal(
    isPollExpired(new Date(base + HOUR_MS).toISOString(), true, base),
    true,
  );
});

test('getNextPollRefreshDelayMs computes exact boundary delays and caps at 24 hours', () => {
  const base = Date.parse('2026-06-15T12:00:00.000Z');

  // Expired or invalid -> null (no timer)
  assert.equal(
    getNextPollRefreshDelayMs(new Date(base).toISOString(), false, base),
    null,
  );
  assert.equal(
    getNextPollRefreshDelayMs(new Date(base - 1000).toISOString(), false, base),
    null,
  );
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + HOUR_MS).toISOString(),
      true,
      base,
    ),
    null,
  );
  assert.equal(getNextPollRefreshDelayMs('invalid', false, base), null);

  // Under 1 minute -> exact time to expiration
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + 15_000).toISOString(),
      false,
      base,
    ),
    15_000,
  );

  // Minute boundary: 2m 10s -> 10s until "剩余 2 分钟"
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + 2 * MINUTE_MS + 10_000).toISOString(),
      false,
      base,
    ),
    10_000,
  );
  // Exact 2m -> 60s until "剩余不到 1 分钟"
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + 2 * MINUTE_MS).toISOString(),
      false,
      base,
    ),
    MINUTE_MS,
  );

  // 59m 30s ("剩余 1 小时") -> 30s until "剩余 59 分钟"
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + 59 * MINUTE_MS + 30_000).toISOString(),
      false,
      base,
    ),
    30_000,
  );

  // Hour boundary: 2h 15m -> 15m until "剩余 2 小时"
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + 2 * HOUR_MS + 15 * MINUTE_MS).toISOString(),
      false,
      base,
    ),
    15 * MINUTE_MS,
  );

  // 23h 20m ("剩余 1 天") -> 20m until "剩余 23 小时"
  assert.equal(
    getNextPollRefreshDelayMs(
      new Date(base + 23 * HOUR_MS + 20 * MINUTE_MS).toISOString(),
      false,
      base,
    ),
    20 * MINUTE_MS,
  );

  // Multi-day poll (>30 days, which would overflow 32-bit int if un-capped) -> capped at 24h
  const delay40Days = getNextPollRefreshDelayMs(
    new Date(base + 40 * DAY_MS).toISOString(),
    false,
    base,
  );
  assert.equal(delay40Days, MAX_POLL_TIMER_DELAY_MS);
  assert.ok(delay40Days !== null && delay40Days <= MAX_POLL_TIMER_DELAY_MS);
});

test('schedulePollRefresh advances across hour/minute boundaries and stops after expiration with fake timers', (t) => {
  const startMs = Date.parse('2026-06-15T12:00:00.000Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: startMs });

  const visibility = new MockVisibilityTarget();
  const expiresAt = new Date(
    startMs + HOUR_MS + 5 * MINUTE_MS, // 1h 5m -> "剩余 2 小时"
  ).toISOString();

  let currentNowMs = Date.now();
  const observedTexts: string[] = [
    formatPollRemaining(expiresAt, false, currentNowMs),
  ];
  let cleanup = () => {};

  const reschedule = () => {
    cleanup();
    cleanup = schedulePollRefresh({
      expiresAt,
      expired: false,
      nowMs: currentNowMs,
      visibilityTarget: visibility,
      onTick: (nextNow) => {
        currentNowMs = nextNow;
        observedTexts.push(formatPollRemaining(expiresAt, false, currentNowMs));
        reschedule();
      },
    });
  };

  reschedule();
  assert.equal(observedTexts[0], '剩余 2 小时');
  assert.equal(visibility.listenerCount, 1);

  // 1) Advance 5 minutes -> crosses hour boundary into "剩余 1 小时"
  t.mock.timers.tick(5 * MINUTE_MS);
  assert.equal(observedTexts.at(-1), '剩余 1 小时');
  assert.equal(isPollExpired(expiresAt, false, currentNowMs), false);

  // 2) Advance 1 minute -> crosses 59m boundary into "剩余 59 分钟"
  t.mock.timers.tick(MINUTE_MS);
  assert.equal(observedTexts.at(-1), '剩余 59 分钟');

  // 3) Advance 58 minutes -> reaches 1m ("剩余不到 1 分钟")
  t.mock.timers.tick(58 * MINUTE_MS);
  assert.equal(observedTexts.at(-1), '剩余不到 1 分钟');
  assert.equal(isPollExpired(expiresAt, false, currentNowMs), false);

  // 4) Advance final 1 minute -> expires immediately and releases listener/timer
  t.mock.timers.tick(MINUTE_MS);
  assert.equal(observedTexts.at(-1), '已结束');
  assert.equal(isPollExpired(expiresAt, false, currentNowMs), true);
  assert.equal(visibility.listenerCount, 0);

  // 5) Further ticks produce no additional callbacks
  const countAtExpiry = observedTexts.length;
  t.mock.timers.tick(10 * MINUTE_MS);
  assert.equal(observedTexts.length, countAtExpiry);

  cleanup();
});

test('schedulePollRefresh refreshes immediately when visibility returns to visible after expiration', (t) => {
  const startMs = Date.parse('2026-06-15T12:00:00.000Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: startMs });

  const visibility = new MockVisibilityTarget();
  const expiresAt = new Date(startMs + 30 * MINUTE_MS).toISOString();
  let currentNowMs = startMs;
  let tickCount = 0;

  let cleanup = () => {};
  const reschedule = () => {
    cleanup();
    cleanup = schedulePollRefresh({
      expiresAt,
      expired: false,
      nowMs: currentNowMs,
      visibilityTarget: visibility,
      onTick: (nextNow) => {
        tickCount += 1;
        currentNowMs = nextNow;
        reschedule();
      },
    });
  };

  reschedule();
  assert.equal(visibility.listenerCount, 1);

  // Switching to hidden should not trigger refresh
  visibility.emit('hidden');
  assert.equal(tickCount, 0);

  // Simulate system clock jumping past expiration while tab was hidden (without timer firing)
  t.mock.timers.setTime(startMs + 35 * MINUTE_MS);
  visibility.emit('visible');

  assert.equal(tickCount, 1);
  assert.equal(isPollExpired(expiresAt, false, currentNowMs), true);
  assert.equal(formatPollRemaining(expiresAt, false, currentNowMs), '已结束');
  assert.equal(visibility.listenerCount, 0);

  cleanup();
});

test('schedulePollRefresh cleans up timer and visibility listener on unmount before expiry', (t) => {
  const startMs = Date.parse('2026-06-15T12:00:00.000Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: startMs });

  const visibility = new MockVisibilityTarget();
  const expiresAt = new Date(startMs + 10_000).toISOString();
  let tickCount = 0;

  const cleanup = schedulePollRefresh({
    expiresAt,
    expired: false,
    nowMs: startMs,
    visibilityTarget: visibility,
    onTick: () => {
      tickCount += 1;
    },
  });

  assert.equal(visibility.listenerCount, 1);
  cleanup();
  assert.equal(visibility.listenerCount, 0);

  t.mock.timers.tick(20_000);
  visibility.emit('visible');
  assert.equal(tickCount, 0);
});
