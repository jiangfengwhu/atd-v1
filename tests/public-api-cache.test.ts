import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Hono } from 'hono';
import {
  buildPublicApiCacheKey,
  getPublicApiCacheMemorySize,
  invalidatePublicApiCache,
  PUBLIC_API_CACHE_MAX_ENTRIES,
  setPublicApiCacheNowForTest,
  withPublicApiCache,
} from '../src/lib/public-api-cache';
import type { AppEnv } from '../src/types';

describe('public-api-cache unit tests', () => {
  const originalCaches = (globalThis as unknown as { caches?: unknown }).caches;

  afterEach(() => {
    setPublicApiCacheNowForTest(null);
    invalidatePublicApiCache();
    if (originalCaches === undefined) {
      delete (globalThis as unknown as { caches?: unknown }).caches;
    } else {
      (globalThis as unknown as { caches?: unknown }).caches = originalCaches;
    }
  });

  it('canonicalizes cache keys with sorted whitelisted params and excludes cookies', () => {
    const keyA = buildPublicApiCacheKey(
      'https://example.com/api/posts?utm=1&sort=latest&limit=20&offset=0',
      'posts',
      '/api/posts',
      { sort: 'latest', offset: 0, limit: 20, ignoredEmpty: '' },
    );
    const keyB = buildPublicApiCacheKey(
      'https://example.com/api/posts?offset=0&limit=20&sort=latest&ref=home',
      'posts:',
      '/api/posts',
      { limit: 20, sort: 'latest', offset: 0 },
    );

    assert.equal(
      keyA.memoryKey,
      'posts:/api/posts?limit=20&offset=0&sort=latest',
    );
    assert.equal(keyA.memoryKey, keyB.memoryKey);
    assert.equal(
      keyA.edgeKey.url,
      'https://example.com/api/posts?limit=20&offset=0&sort=latest',
    );
    assert.equal(keyA.edgeKey.headers.get('cookie'), null);
  });

  it('reads from caches.default (HIT-EDGE) and populates memory cache', async () => {
    const edgeStore = new Map<string, Response>();
    (globalThis as unknown as { caches?: unknown }).caches = {
      default: {
        async match(req: Request | string) {
          const url = typeof req === 'string' ? req : req.url;
          const hit = edgeStore.get(url);
          return hit ? hit.clone() : undefined;
        },
        async put(req: Request | string, res: Response) {
          const url = typeof req === 'string' ? req : req.url;
          edgeStore.set(url, res.clone());
        },
        async delete(req: Request | string) {
          const url = typeof req === 'string' ? req : req.url;
          return edgeStore.delete(url);
        },
      },
    };

    let loaderCalls = 0;
    const app = new Hono<AppEnv>();
    app.get('/api/test', (c) =>
      withPublicApiCache(
        c,
        {
          prefix: 'test',
          routePath: '/api/test',
          queryParams: { page: c.req.query('page') ?? '1' },
          ttlSeconds: 30,
          swrSeconds: 60,
          cacheControl: 'public, s-maxage=30, stale-while-revalidate=60',
          vary: 'Cookie',
        },
        async () => {
          loaderCalls += 1;
          return c.json({ ok: true, count: loaderCalls });
        },
      ),
    );

    // Pre-populate edge cache to simulate another isolate having populated it
    edgeStore.set(
      'https://example.com/api/test?page=1',
      new Response(JSON.stringify({ ok: true, fromEdge: true }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
          Vary: 'Cookie',
          Age: '5',
        },
      }),
    );

    const edgeRes = await app.request('https://example.com/api/test?page=1');
    assert.equal(edgeRes.status, 200);
    assert.equal(edgeRes.headers.get('x-cache-status'), 'HIT-EDGE');
    assert.equal(edgeRes.headers.get('vary'), 'Cookie');
    assert.equal(loaderCalls, 0);
    assert.deepEqual(await edgeRes.json(), { ok: true, fromEdge: true });

    // Second request hits L1 memory cache populated by HIT-EDGE
    const memRes = await app.request('https://example.com/api/test?page=1');
    assert.equal(memRes.headers.get('x-cache-status'), 'HIT-MEM');
    assert.equal(loaderCalls, 0);
  });

  it('does not cache non-200 responses or oversized responses, and enforces bounded LRU size', async () => {
    let errorCalls = 0;
    let oversizedCalls = 0;
    const app = new Hono<AppEnv>();

    app.get('/api/err', (c) =>
      withPublicApiCache(
        c,
        {
          prefix: 'err',
          routePath: '/api/err',
          ttlSeconds: 30,
          swrSeconds: 60,
          cacheControl: 'public, s-maxage=30',
        },
        async () => {
          errorCalls += 1;
          return c.json({ error: 'bad request' }, 400);
        },
      ),
    );

    app.get('/api/big', (c) =>
      withPublicApiCache(
        c,
        {
          prefix: 'big',
          routePath: '/api/big',
          ttlSeconds: 30,
          swrSeconds: 60,
          cacheControl: 'public, s-maxage=30',
          maxEntryBytes: 32,
        },
        async () => {
          oversizedCalls += 1;
          return c.json({ payload: 'x'.repeat(100) });
        },
      ),
    );

    app.get('/api/item', (c) =>
      withPublicApiCache(
        c,
        {
          prefix: 'item',
          routePath: '/api/item',
          queryParams: { id: c.req.query('id') },
          ttlSeconds: 30,
          swrSeconds: 60,
          cacheControl: 'public, s-maxage=30',
        },
        async () => c.json({ id: c.req.query('id') }),
      ),
    );

    // Non-200 never cached
    const e1 = await app.request('https://example.com/api/err');
    const e2 = await app.request('https://example.com/api/err');
    assert.equal(e1.status, 400);
    assert.equal(e2.status, 400);
    assert.equal(errorCalls, 2);

    // Oversized response never cached
    const b1 = await app.request('https://example.com/api/big');
    const b2 = await app.request('https://example.com/api/big');
    assert.equal(b1.status, 200);
    assert.equal(b2.status, 200);
    assert.equal(b1.headers.get('x-cache-status'), 'MISS');
    assert.equal(b2.headers.get('x-cache-status'), 'MISS');
    assert.equal(oversizedCalls, 2);

    // LRU cap bounded at PUBLIC_API_CACHE_MAX_ENTRIES (128)
    for (let i = 0; i < PUBLIC_API_CACHE_MAX_ENTRIES + 20; i += 1) {
      const res = await app.request(`https://example.com/api/item?id=${i}`);
      assert.equal(res.status, 200);
    }
    assert.equal(getPublicApiCacheMemorySize(), PUBLIC_API_CACHE_MAX_ENTRIES);
  });
});
