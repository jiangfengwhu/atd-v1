import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { UnauthorizedEvent } from '../client/src/lib/api';
import {
  ApiError,
  requestJson,
  resetUnauthorizedThrottle,
  subscribeUnauthorized,
} from '../client/src/lib/apiClient';
import { isChunkLoadError } from '../client/src/lib/chunkError';

describe('API resilience: error classification, timeout, and global 401 dispatch', () => {
  const originalFetch = globalThis.fetch;
  const originalNavigator = globalThis.navigator;
  let navigatorOnline = true;

  beforeEach(() => {
    navigatorOnline = true;
    resetUnauthorizedThrottle();
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        get onLine() {
          return navigatorOnline;
        },
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'fetch', {
      value: originalFetch,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    resetUnauthorizedThrottle();
  });

  it('classifies offline state before issuing fetch', async () => {
    navigatorOnline = false;
    let fetchCalled = false;
    Object.defineProperty(globalThis, 'fetch', {
      value: async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      },
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => requestJson('/api/posts'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'offline');
        assert.equal(err.status, 0);
        return true;
      },
    );
    assert.equal(fetchCalled, false);
  });

  it('classifies request timeout and aborts in-flight fetch', async () => {
    let signalAborted = false;
    Object.defineProperty(globalThis, 'fetch', {
      value: (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            signalAborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => requestJson('/api/posts', { timeoutMs: 25 }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'timeout');
        assert.equal(err.status, 0);
        return true;
      },
    );
    assert.equal(signalAborted, true);
  });

  it('respects external AbortSignal and classifies as aborted', async () => {
    const externalController = new AbortController();
    Object.defineProperty(globalThis, 'fetch', {
      value: (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
      configurable: true,
      writable: true,
    });

    const promise = requestJson('/api/posts', {
      signal: externalController.signal,
      timeoutMs: 5_000,
    });
    externalController.abort();

    await assert.rejects(
      () => promise,
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'aborted');
        assert.equal(err.status, 0);
        return true;
      },
    );
  });

  it('classifies online network failures and server errors distinctly', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: async () => {
        throw new TypeError('Failed to fetch');
      },
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => requestJson('/api/posts'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'network');
        return true;
      },
    );

    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response(JSON.stringify({ error: '服务器开小差了' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      configurable: true,
      writable: true,
    });

    await assert.rejects(
      () => requestJson('/api/posts'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.kind, 'server');
        assert.equal(err.status, 500);
        assert.equal(err.message, '服务器开小差了');
        return true;
      },
    );
  });

  it('routes 401 events by scope, deduplicates concurrent 401s, and skips auth probe/login endpoints', async () => {
    const communityEvents: UnauthorizedEvent[] = [];
    const adminEvents: UnauthorizedEvent[] = [];
    const unsubCommunity = subscribeUnauthorized('community', (ev) =>
      communityEvents.push(ev),
    );
    const unsubAdmin = subscribeUnauthorized('admin', (ev) =>
      adminEvents.push(ev),
    );

    Object.defineProperty(globalThis, 'fetch', {
      value: async () =>
        new Response(JSON.stringify({ error: '请先登录' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      configurable: true,
      writable: true,
    });

    try {
      // Probe and login paths must NOT trigger global 401 dispatch
      await assert.rejects(() => requestJson('/api/auth/me'));
      await assert.rejects(() =>
        requestJson('/api/auth/verify-code', { method: 'POST' }),
      );
      await assert.rejects(() => requestJson('/api/admin/me'));
      await assert.rejects(() =>
        requestJson('/api/admin/login', { method: 'POST' }),
      );
      assert.equal(communityEvents.length, 0);
      assert.equal(adminEvents.length, 0);

      // Concurrent community 401s deduplicate to a single event
      const results = await Promise.allSettled([
        requestJson('/api/posts', { method: 'POST' }),
        requestJson('/api/posts/1/like', { method: 'POST' }),
        requestJson('/api/messages/with/u2', { method: 'POST' }),
      ]);
      for (const r of results) {
        assert.equal(r.status, 'rejected');
        if (r.status === 'rejected') {
          assert.ok(r.reason instanceof ApiError);
          assert.equal(r.reason.kind, 'unauthorized');
          assert.equal(r.reason.status, 401);
        }
      }
      assert.equal(communityEvents.length, 1);
      assert.equal(adminEvents.length, 0);

      // Admin scope is tracked independently and also deduplicates
      await Promise.allSettled([
        requestJson('/api/admin/settings'),
        requestJson('/api/admin/posts'),
        requestJson('/api/admin/reports'),
      ]);
      assert.equal(adminEvents.length, 1);
      assert.equal(adminEvents[0].scope, 'admin');

      // Resetting throttle allows future 401 dispatch after re-login
      resetUnauthorizedThrottle('community');
      await assert.rejects(() =>
        requestJson('/api/reports', { method: 'POST' }),
      );
      assert.equal(communityEvents.length, 2);
    } finally {
      unsubCommunity();
      unsubAdmin();
    }
  });

  it('detects dynamic import and chunk load errors accurately', () => {
    assert.equal(
      isChunkLoadError(
        new Error(
          'Failed to fetch dynamically imported module: https://example.com/assets/AuthDialog-123.js',
        ),
      ),
      true,
    );
    const chunkErr = new Error('Loading chunk 42 failed.');
    chunkErr.name = 'ChunkLoadError';
    assert.equal(isChunkLoadError(chunkErr), true);
    assert.equal(isChunkLoadError(new TypeError('Cannot read props')), false);
    assert.equal(isChunkLoadError(null), false);
  });
});
