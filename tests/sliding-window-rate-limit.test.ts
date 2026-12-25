import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeWindowStartIso,
  evaluateSlidingWindowRateLimit,
} from '../src/lib/sliding-window-rate-limit';

describe('sliding-window rate limit primitive', () => {
  it('computes window start ISO string from nowMs and windowSeconds', () => {
    const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
    assert.equal(computeWindowStartIso(nowMs, 60), '2026-12-25T09:59:00.000Z');
    assert.equal(
      computeWindowStartIso(nowMs, 3600),
      '2026-12-25T09:00:00.000Z',
    );
  });

  it('allows requests when recent timestamps are below maxPerWindow', () => {
    const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
    assert.deepEqual(evaluateSlidingWindowRateLimit([], 60, 5, nowMs), {
      allowed: true,
      retryAfterSeconds: 0,
      nextAvailableAt: null,
    });

    assert.deepEqual(
      evaluateSlidingWindowRateLimit(
        ['2026-12-25T09:59:10.000Z', '2026-12-25T09:59:20.000Z'],
        60,
        3,
        nowMs,
      ),
      {
        allowed: true,
        retryAfterSeconds: 0,
        nextAvailableAt: null,
      },
    );
  });

  it('blocks when window limit is reached and rounds retryAfterSeconds up from oldest timestamp', () => {
    const nowMs = Date.parse('2026-12-25T10:00:00.500Z');
    const result = evaluateSlidingWindowRateLimit(
      [
        '2026-12-25T09:59:10.000Z',
        '2026-12-25T09:59:30.000Z',
        '2026-12-25T09:59:50.000Z',
      ],
      60,
      3,
      nowMs,
    );
    // oldest + 60s = 10:00:10.000Z; delta = 9.5s -> ceil = 10
    assert.deepEqual(result, {
      allowed: false,
      retryAfterSeconds: 10,
      nextAvailableAt: '2026-12-25T10:00:10.000Z',
    });
  });

  it('clamps retryAfterSeconds to at least 1 when oldest timestamp is at the exact window boundary', () => {
    const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
    const result = evaluateSlidingWindowRateLimit(
      ['2026-12-25T09:59:00.000Z'],
      60,
      1,
      nowMs,
    );
    assert.deepEqual(result, {
      allowed: false,
      retryAfterSeconds: 1,
      nextAvailableAt: '2026-12-25T10:00:00.000Z',
    });
  });

  it('falls back to nowMs + windowSeconds when oldest timestamp is unparseable', () => {
    const nowMs = Date.parse('2026-12-25T10:00:00.000Z');
    const result = evaluateSlidingWindowRateLimit(
      ['not-a-timestamp'],
      45,
      1,
      nowMs,
    );
    assert.deepEqual(result, {
      allowed: false,
      retryAfterSeconds: 45,
      nextAvailableAt: '2026-12-25T10:00:45.000Z',
    });
  });
});
