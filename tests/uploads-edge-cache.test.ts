import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  isValidImageUrl,
  isValidUploadPath,
  MAX_IMAGE_BYTES,
  sanitizeDmImages,
  sanitizePostImages,
  UPLOAD_PATH_REGEX,
} from '../src/lib/validation';
import { noIndexApiMiddleware } from '../src/routes/seo';
import {
  buildUploadCacheKey,
  buildUploadHeadCacheKey,
  getCanonicalUploadExtension,
  normalizeUploadAssetId,
  toResponseBody,
  uploadRoutes,
} from '../src/routes/uploads';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.use('/api/*', noIndexApiMiddleware);
app.route('/api/uploads', uploadRoutes);

interface MediaAssetRow {
  mime_type: string;
  data: unknown;
  size_bytes?: number;
}

function createMockD1(rows: Record<string, MediaAssetRow | undefined>): {
  db: D1Database;
  getQueryCount: () => number;
  getMediaRows: () => Record<string, MediaAssetRow | undefined>;
} {
  let queryCount = 0;

  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first<T = unknown>(): Promise<T | null> {
          if (query.includes('FROM sessions')) {
            return {
              id: 'user-test-1',
              email: 'uploader@example.com',
              nickname: '测试上传者',
              avatar_seed: 'seed-1',
              created_at: '2026-01-01T00:00:00.000Z',
            } as T;
          }
          queryCount += 1;
          const id = String(params[0] ?? '');
          const row = rows[id];
          if (!row) return null;
          if (query.includes('size_bytes') && row.size_bytes === undefined) {
            const bytes = row.data instanceof Uint8Array ? row.data : null;
            return {
              ...row,
              size_bytes: bytes ? bytes.byteLength : undefined,
            } as T;
          }
          return row as T;
        },
        async run() {
          if (query.includes('INSERT INTO media_assets')) {
            const [id, , , mimeType, sizeBytes, data] = params;
            rows[String(id)] = {
              mime_type: String(mimeType),
              size_bytes: Number(sizeBytes),
              data,
            };
          }
          return { success: true };
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
  } as unknown as D1Database;

  return {
    db,
    getQueryCount: () => queryCount,
    getMediaRows: () => rows,
  };
}

function createExecCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    ctx: {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
      passThroughOnException() {},
    },
  };
}

function toCacheKey(request: RequestInfo | URL): string {
  return typeof request === 'string'
    ? request
    : request instanceof URL
      ? request.toString()
      : request.url;
}

function withMockCaches(
  cache: Cache | undefined,
  fn: () => Promise<void>,
): Promise<void> {
  const globalRef = globalThis as unknown as {
    caches?: { default?: Cache };
  };
  const originalCaches = globalRef.caches;
  if (cache === undefined) {
    delete globalRef.caches;
  } else {
    globalRef.caches = { default: cache };
  }

  return fn().finally(() => {
    if (originalCaches === undefined) {
      delete globalRef.caches;
    } else {
      globalRef.caches = originalCaches;
    }
  });
}

describe('GET /api/uploads/:id edge cache and zero-copy buffer behavior', () => {
  it('populates caches.default via waitUntil on miss and serves cached bytes with 0 D1 queries on hit', async () => {
    const store = new Map<string, Response>();
    let matchCount = 0;
    let putCount = 0;
    const putKeys: string[] = [];

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        matchCount += 1;
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        putCount += 1;
        const key = toCacheKey(request);
        putKeys.push(key);
        store.set(key, response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xde, 0xad, 0xbe, 0xef,
    ]);
    const { db, getQueryCount } = createMockD1({
      'asset-123': { mime_type: 'image/png', data: pngBytes },
    });

    await withMockCaches(mockCache, async () => {
      // 1. Cold request (cache miss) with query params
      const exec1 = createExecCtx();
      const missRes = await app.fetch(
        new Request(
          'https://cdn.example.com/api/uploads/asset-123?utm_source=feed&v=1',
        ),
        { DB: db } as never,
        exec1.ctx as never,
      );

      assert.equal(missRes.status, 200);
      assert.equal(missRes.headers.get('x-robots-tag'), null);
      assert.equal(getQueryCount(), 1, 'Cache miss should query D1 once');
      assert.equal(missRes.headers.get('content-type'), 'image/png');
      assert.equal(missRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(
        missRes.headers.get('cache-control'),
        'public, max-age=31536000, immutable',
      );
      assert.equal(
        missRes.headers.get('content-security-policy'),
        "default-src 'none'; sandbox",
      );
      assert.deepEqual(new Uint8Array(await missRes.arrayBuffer()), pngBytes);

      // waitUntil should schedule background cache write with normalized key
      assert.equal(exec1.pending.length, 1);
      await Promise.all(exec1.pending);
      assert.equal(putCount, 1);
      assert.equal(putKeys[0], 'https://cdn.example.com/api/uploads/asset-123');

      // 2. Hot request (cache hit) with different query params -> 0 D1 queries
      const exec2 = createExecCtx();
      const hitRes = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/asset-123?t=9999'),
        { DB: db } as never,
        exec2.ctx as never,
      );

      assert.equal(hitRes.status, 200);
      assert.equal(hitRes.headers.get('x-robots-tag'), null);
      assert.equal(getQueryCount(), 1, 'Cache hit must not query D1');
      assert.equal(
        exec2.pending.length,
        0,
        'Cache hit must not re-schedule cache.put',
      );
      assert.equal(hitRes.headers.get('content-type'), 'image/png');
      assert.equal(hitRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(
        hitRes.headers.get('cache-control'),
        'public, max-age=31536000, immutable',
      );
      assert.equal(
        hitRes.headers.get('content-security-policy'),
        "default-src 'none'; sandbox",
      );
      assert.deepEqual(new Uint8Array(await hitRes.arrayBuffer()), pngBytes);
      assert.equal(matchCount, 2);
      assert.equal(putCount, 1);
    });
  });

  it('never caches 404 or 500 error responses', async () => {
    const store = new Map<string, Response>();
    let putCount = 0;

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        putCount += 1;
        store.set(toCacheKey(request), response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const { db, getQueryCount } = createMockD1({
      'corrupt-asset': { mime_type: 'image/png', data: null },
    });

    await withMockCaches(mockCache, async () => {
      const exec404 = createExecCtx();
      const notFoundRes = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/missing-id'),
        { DB: db } as never,
        exec404.ctx as never,
      );
      assert.equal(notFoundRes.status, 404);
      assert.equal(
        notFoundRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
      );
      await Promise.all(exec404.pending);
      assert.equal(putCount, 0, '404 response must never be cached');
      assert.equal(exec404.pending.length, 0);

      const exec500 = createExecCtx();
      const corruptRes = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/corrupt-asset'),
        { DB: db } as never,
        exec500.ctx as never,
      );
      assert.equal(corruptRes.status, 500);
      assert.equal(corruptRes.headers.get('x-robots-tag'), 'noindex, nofollow');
      await Promise.all(exec500.pending);
      assert.equal(putCount, 0, '500 response must never be cached');
      assert.equal(exec500.pending.length, 0);
      assert.equal(getQueryCount(), 2);
    });
  });

  it('degrades gracefully when caches.default is missing or throws', async () => {
    const payload = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02]);
    const { db, getQueryCount } = createMockD1({
      'fallback-img': { mime_type: 'image/jpeg', data: payload },
    });

    // 1. Missing globalThis.caches
    await withMockCaches(undefined, async () => {
      const res = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/fallback-img'),
        { DB: db } as never,
      );
      assert.equal(res.status, 200);
      assert.equal(getQueryCount(), 1);
      assert.deepEqual(new Uint8Array(await res.arrayBuffer()), payload);
    });

    // 2. cache.match throws and cache.put rejects
    const failingCache: Cache = {
      async match(): Promise<Response | undefined> {
        throw new Error('Simulated cache.match outage');
      },
      async put(): Promise<void> {
        throw new Error('Simulated cache.put outage');
      },
      async delete(): Promise<boolean> {
        return false;
      },
    };

    const originalConsoleError = console.error;
    const loggedErrors: unknown[][] = [];
    console.error = (...args: unknown[]) => {
      loggedErrors.push(args);
    };

    try {
      await withMockCaches(failingCache, async () => {
        const exec = createExecCtx();
        const res = await app.fetch(
          new Request('https://cdn.example.com/api/uploads/fallback-img'),
          { DB: db } as never,
          exec.ctx as never,
        );
        assert.equal(res.status, 200);
        assert.equal(getQueryCount(), 2);
        assert.deepEqual(new Uint8Array(await res.arrayBuffer()), payload);

        // Background cache.put rejection must be caught by runInBackground
        assert.equal(exec.pending.length, 1);
        await assert.doesNotReject(() => Promise.all(exec.pending));
        assert.ok(
          loggedErrors.length >= 2,
          'Both cache.match and cache.put errors should be logged',
        );
      });
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('avoids ArrayBuffer.prototype.slice for full-buffer 2 MB Uint8Array and slices sub-views accurately', async () => {
    const fullPayload = new Uint8Array(MAX_IMAGE_BYTES);
    for (let i = 0; i < 64; i += 1) {
      fullPayload[i] = i;
    }
    fullPayload[MAX_IMAGE_BYTES - 1] = 0x7f;

    // Backing buffer with sentinel bytes before and after the sub-view
    const backing = new ArrayBuffer(20);
    const backingView = new Uint8Array(backing);
    backingView.fill(0xee);
    const expectedSubSlice = new Uint8Array([0x10, 0x20, 0x30, 0x40, 0x50]);
    backingView.set(expectedSubSlice, 6);
    const subView = new Uint8Array(backing, 6, expectedSubSlice.byteLength);

    const { db } = createMockD1({
      'full-2mb': { mime_type: 'image/webp', data: fullPayload },
      'sub-view': { mime_type: 'image/png', data: subView },
    });

    await withMockCaches(undefined, async () => {
      const originalSlice = ArrayBuffer.prototype.slice;
      let appSliceCalls = 0;
      let appSlicedBytes = 0;

      ArrayBuffer.prototype.slice = function (
        this: ArrayBuffer,
        begin?: number,
        end?: number,
      ): ArrayBuffer {
        const result = originalSlice.call(this, begin, end);
        const callerFrame = new Error().stack?.split('\n')[2] ?? '';
        if (!callerFrame.includes('node:internal/')) {
          appSliceCalls += 1;
          appSlicedBytes += result.byteLength;
        }
        return result;
      };

      let fullBody: ArrayBuffer | Uint8Array;
      let fullRes: Response;
      let subBody: ArrayBuffer | Uint8Array;
      let subRes: Response;
      let fullRouteSliceCalls = 0;
      let fullRouteSlicedBytes = 0;
      let subRouteSliceCalls = 0;
      let subRouteSlicedBytes = 0;

      try {
        // Direct helper check on 2 MB full-buffer Uint8Array
        fullBody = toResponseBody(fullPayload);
        assert.equal(fullBody, fullPayload);
        assert.equal(
          appSliceCalls,
          0,
          'toResponseBody must not call ArrayBuffer.prototype.slice for full-buffer Uint8Array',
        );
        assert.equal(appSlicedBytes, 0);

        // Route-level check on 2 MB full-buffer Uint8Array
        fullRes = await app.fetch(
          new Request('https://cdn.example.com/api/uploads/full-2mb'),
          { DB: db } as never,
        );
        fullRouteSliceCalls = appSliceCalls;
        fullRouteSlicedBytes = appSlicedBytes;

        // Direct helper check on sub-view Uint8Array
        appSliceCalls = 0;
        appSlicedBytes = 0;
        subBody = toResponseBody(subView);
        assert.equal(appSliceCalls, 1);
        assert.equal(appSlicedBytes, expectedSubSlice.byteLength);
        assert.ok(subBody instanceof ArrayBuffer);
        assert.deepEqual(new Uint8Array(subBody), expectedSubSlice);

        // Route-level check on sub-view Uint8Array
        appSliceCalls = 0;
        appSlicedBytes = 0;
        subRes = await app.fetch(
          new Request('https://cdn.example.com/api/uploads/sub-view'),
          { DB: db } as never,
        );
        subRouteSliceCalls = appSliceCalls;
        subRouteSlicedBytes = appSlicedBytes;
      } finally {
        ArrayBuffer.prototype.slice = originalSlice;
      }

      assert.equal(fullRes.status, 200);
      assert.equal(
        fullRouteSliceCalls,
        0,
        'Full-buffer 2 MB GET /api/uploads/:id must not trigger app-level ArrayBuffer.prototype.slice',
      );
      assert.equal(
        fullRouteSlicedBytes,
        0,
        'Full-buffer 2 MB GET /api/uploads/:id must allocate 0 extra app-level slice bytes',
      );

      const receivedFull = new Uint8Array(await fullRes.arrayBuffer());
      assert.equal(receivedFull.byteLength, MAX_IMAGE_BYTES);
      assert.equal(receivedFull[0], 0);
      assert.equal(receivedFull[63], 63);
      assert.equal(receivedFull[MAX_IMAGE_BYTES - 1], 0x7f);

      // Sub-view must slice only [byteOffset, byteOffset + byteLength) without leaking surrounding bytes
      assert.equal(subRes.status, 200);
      assert.equal(subRouteSliceCalls, 1);
      assert.equal(subRouteSlicedBytes, expectedSubSlice.byteLength);
      const receivedSub = new Uint8Array(await subRes.arrayBuffer());
      assert.equal(receivedSub.byteLength, expectedSubSlice.byteLength);
      assert.deepEqual(receivedSub, expectedSubSlice);
    });
  });

  it('normalizes cache keys by stripping query params and encoding asset id', () => {
    const key = buildUploadCacheKey(
      'https://example.com/api/uploads/abc%20123?width=200&token=xyz',
      'abc 123',
    );
    assert.equal(key.method, 'GET');
    assert.equal(key.url, 'https://example.com/api/uploads/abc%20123');
  });

  it('omits X-Robots-Tag on HEAD 200 responses and keeps it on POST /api/uploads', async () => {
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
    ]);
    const { db } = createMockD1({
      'head-asset': { mime_type: 'image/png', data: pngBytes },
    });

    await withMockCaches(undefined, async () => {
      const headRes = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/head-asset', {
          method: 'HEAD',
        }),
        { DB: db } as never,
      );
      assert.equal(headRes.status, 200);
      assert.equal(headRes.headers.get('x-robots-tag'), null);
      assert.equal(headRes.headers.get('content-type'), 'image/png');
      assert.equal(headRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(
        headRes.headers.get('cache-control'),
        'public, max-age=31536000, immutable',
      );
      assert.equal(
        headRes.headers.get('content-security-policy'),
        "default-src 'none'; sandbox",
      );

      const postRes = await app.fetch(
        new Request('https://cdn.example.com/api/uploads', {
          method: 'POST',
        }),
        { DB: db } as never,
      );
      assert.equal(postRes.status, 401);
      assert.equal(postRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    });
  });

  it('returns canonical extensions from POST /api/uploads and serves both extensioned and legacy paths', async () => {
    const { db, getMediaRows } = createMockD1({});
    const samples: Array<{
      mime: string;
      ext: string;
      bytes: Uint8Array;
    }> = [
      {
        mime: 'image/png',
        ext: 'png',
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      },
      {
        mime: 'image/jpeg',
        ext: 'jpg',
        bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
      },
      {
        mime: 'image/webp',
        ext: 'webp',
        bytes: new Uint8Array([
          0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42,
          0x50,
        ]),
      },
      {
        mime: 'image/gif',
        ext: 'gif',
        bytes: new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
      },
    ];

    await withMockCaches(undefined, async () => {
      for (const sample of samples) {
        assert.equal(getCanonicalUploadExtension(sample.mime), sample.ext);
        const dataBase64 = Buffer.from(sample.bytes).toString('base64');
        const uploadRes = await app.fetch(
          new Request('https://cdn.example.com/api/uploads', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: 'session_token=valid-test-token',
            },
            body: JSON.stringify({
              filename: `sample.${sample.ext}`,
              mimeType: sample.mime,
              dataBase64,
            }),
          }),
          { DB: db } as never,
        );
        assert.equal(uploadRes.status, 201);
        const body = (await uploadRes.json()) as {
          ok: boolean;
          id: string;
          url: string;
          mimeType: string;
          sizeBytes: number;
        };
        assert.equal(body.ok, true);
        assert.match(body.id, /^[a-f0-9]{32}$/);
        assert.equal(body.url, `/api/uploads/${body.id}.${sample.ext}`);
        assert.equal(body.mimeType, sample.mime);
        assert.equal(body.sizeBytes, sample.bytes.byteLength);
        assert.ok(
          getMediaRows()[body.id],
          'media_assets.id must remain extensionless',
        );

        // Verify GET and HEAD work for both extensioned and legacy extensionless URLs
        for (const path of [body.url, `/api/uploads/${body.id}`]) {
          const getRes = await app.fetch(
            new Request(`https://cdn.example.com${path}`),
            { DB: db } as never,
          );
          assert.equal(getRes.status, 200);
          assert.equal(getRes.headers.get('content-type'), sample.mime);
          assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff');
          assert.equal(
            getRes.headers.get('cache-control'),
            'public, max-age=31536000, immutable',
          );
          assert.equal(
            getRes.headers.get('content-security-policy'),
            "default-src 'none'; sandbox",
          );
          assert.equal(getRes.headers.get('x-robots-tag'), null);
          assert.deepEqual(
            new Uint8Array(await getRes.arrayBuffer()),
            sample.bytes,
          );

          const headRes = await app.fetch(
            new Request(`https://cdn.example.com${path}`, { method: 'HEAD' }),
            { DB: db } as never,
          );
          assert.equal(headRes.status, 200);
          assert.equal(headRes.headers.get('content-type'), sample.mime);
          assert.equal(
            headRes.headers.get('content-length'),
            String(sample.bytes.byteLength),
          );
          assert.equal(
            headRes.headers.get('x-content-type-options'),
            'nosniff',
          );
          assert.equal(
            headRes.headers.get('cache-control'),
            'public, max-age=31536000, immutable',
          );
          assert.equal(
            headRes.headers.get('content-security-policy'),
            "default-src 'none'; sandbox",
          );
          assert.equal(headRes.headers.get('x-robots-tag'), null);
        }
      }
    });
  });

  it('caches HEAD /api/uploads/:id in caches.default without poisoning GET cache and reuses GET cache hits', async () => {
    const store = new Map<string, Response>();
    let putCount = 0;

    const mockCache: Cache = {
      async match(request: RequestInfo | URL): Promise<Response | undefined> {
        const found = store.get(toCacheKey(request));
        return found ? found.clone() : undefined;
      },
      async put(request: RequestInfo | URL, response: Response): Promise<void> {
        if (request instanceof Request && request.method !== 'GET') {
          throw new TypeError('Cannot cache response to non-GET request');
        }
        putCount += 1;
        store.set(toCacheKey(request), response.clone());
      },
      async delete(request: RequestInfo | URL): Promise<boolean> {
        return store.delete(toCacheKey(request));
      },
    };

    const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const { db, getQueryCount } = createMockD1({
      'legacy-gif-1': { mime_type: 'image/gif', data: gifBytes },
      'cached-get-png': { mime_type: 'image/png', data: pngBytes },
    });

    await withMockCaches(mockCache, async () => {
      // 1. Cold HEAD misses cache -> queries D1 once and populates head cache key
      const exec1 = createExecCtx();
      const head1 = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/legacy-gif-1', {
          method: 'HEAD',
        }),
        { DB: db } as never,
        exec1.ctx as never,
      );
      assert.equal(head1.status, 200);
      assert.equal(head1.headers.get('content-type'), 'image/gif');
      assert.equal(head1.headers.get('content-length'), '6');
      assert.equal(head1.headers.get('x-robots-tag'), null);
      assert.equal(getQueryCount(), 1);
      assert.equal(exec1.pending.length, 1);
      await Promise.all(exec1.pending);
      assert.equal(putCount, 1);

      // 2. Second HEAD (even with extension or query params) hits caches.default -> 0 additional D1 queries
      const exec2 = createExecCtx();
      const head2 = await app.fetch(
        new Request(
          'https://cdn.example.com/api/uploads/legacy-gif-1.gif?_retry=1',
          {
            method: 'HEAD',
          },
        ),
        { DB: db } as never,
        exec2.ctx as never,
      );
      assert.equal(head2.status, 200);
      assert.equal(head2.headers.get('content-type'), 'image/gif');
      assert.equal(head2.headers.get('content-length'), '6');
      assert.equal(head2.headers.get('x-robots-tag'), null);
      assert.equal(getQueryCount(), 1, 'Repeated HEAD must not query D1');
      assert.equal(exec2.pending.length, 0);

      // 3. Subsequent GET after HEAD must still return full binary body (no cache poisoning)
      const exec3 = createExecCtx();
      const getAfterHead = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/legacy-gif-1'),
        { DB: db } as never,
        exec3.ctx as never,
      );
      assert.equal(getAfterHead.status, 200);
      assert.deepEqual(
        new Uint8Array(await getAfterHead.arrayBuffer()),
        gifBytes,
      );
      assert.equal(getQueryCount(), 2);
      await Promise.all(exec3.pending);

      // 4. HEAD after GET reuses the GET cache entry with 0 additional D1 queries
      const exec4 = createExecCtx();
      const getWarm = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/cached-get-png.png'),
        { DB: db } as never,
        exec4.ctx as never,
      );
      assert.equal(getWarm.status, 200);
      await Promise.all(exec4.pending);
      assert.equal(getQueryCount(), 3);

      const exec5 = createExecCtx();
      const headFromGetCache = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/cached-get-png', {
          method: 'HEAD',
        }),
        { DB: db } as never,
        exec5.ctx as never,
      );
      assert.equal(headFromGetCache.status, 200);
      assert.equal(headFromGetCache.headers.get('content-type'), 'image/png');
      assert.equal(headFromGetCache.headers.get('content-length'), '8');
      assert.equal(headFromGetCache.headers.get('x-robots-tag'), null);
      assert.equal(
        getQueryCount(),
        3,
        'HEAD must reuse warm GET cache without querying D1',
      );
      assert.equal(exec5.pending.length, 0);

      // 5. HEAD 404 is never cached
      const exec404 = createExecCtx();
      const head404 = await app.fetch(
        new Request('https://cdn.example.com/api/uploads/nonexistent-id', {
          method: 'HEAD',
        }),
        { DB: db } as never,
        exec404.ctx as never,
      );
      assert.equal(head404.status, 404);
      assert.equal(head404.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(exec404.pending.length, 0);
    });
  });

  it('normalizes extensioned and legacy IDs identically for cache keys and validates upload paths', () => {
    assert.equal(normalizeUploadAssetId('abc12345.png'), 'abc12345');
    assert.equal(normalizeUploadAssetId('abc12345.JPG'), 'abc12345');
    assert.equal(normalizeUploadAssetId('abc12345.jpeg'), 'abc12345');
    assert.equal(normalizeUploadAssetId('abc12345.webp'), 'abc12345');
    assert.equal(normalizeUploadAssetId('abc12345.gif'), 'abc12345');
    assert.equal(normalizeUploadAssetId('abc12345'), 'abc12345');
    assert.equal(normalizeUploadAssetId('abc12345.svg'), 'abc12345.svg');

    const extKey = buildUploadCacheKey(
      'https://example.com/api/uploads/asset_001.png?v=1',
      'asset_001.png',
    );
    const legacyKey = buildUploadCacheKey(
      'https://example.com/api/uploads/asset_001',
      'asset_001',
    );
    assert.equal(extKey.url, legacyKey.url);
    assert.equal(extKey.url, 'https://example.com/api/uploads/asset_001');

    const headKey = buildUploadHeadCacheKey(
      'https://example.com/api/uploads/asset_001.webp',
      'asset_001.webp',
    );
    assert.equal(headKey.method, 'GET');
    assert.equal(
      headKey.url,
      'https://example.com/api/uploads/asset_001?__head=1',
    );

    const validPaths = [
      '/api/uploads/abc12345',
      '/api/uploads/abc12345.png',
      '/api/uploads/abc12345.jpg',
      '/api/uploads/abc12345.jpeg',
      '/api/uploads/abc12345.webp',
      '/api/uploads/abc12345.gif',
    ];
    for (const path of validPaths) {
      assert.equal(UPLOAD_PATH_REGEX.test(path), true, `should accept ${path}`);
      assert.equal(isValidUploadPath(path), true, `should accept ${path}`);
      assert.equal(isValidImageUrl(path), true, `should accept ${path}`);
      const postRes = sanitizePostImages([{ url: path, alt: '图' }]);
      assert.equal(
        postRes.ok,
        true,
        `sanitizePostImages should accept ${path}`,
      );
      const dmRes = sanitizeDmImages([path]);
      assert.equal(dmRes.ok, true, `sanitizeDmImages should accept ${path}`);
    }

    const invalidPaths = [
      '/api/uploads/abc12345.svg',
      '/api/uploads/abc12345.html',
      '/api/uploads/abc12345.exe',
      '/api/uploads/abc12345.png.gif',
      '/api/uploads/../secret.png',
      '/api/uploads/foo/bar.png',
      '/api/uploads/short',
    ];
    for (const path of invalidPaths) {
      assert.equal(
        UPLOAD_PATH_REGEX.test(path),
        false,
        `should reject ${path}`,
      );
      assert.equal(isValidUploadPath(path), false, `should reject ${path}`);
      const postRes = sanitizePostImages([{ url: path, alt: '' }]);
      assert.equal(
        postRes.ok,
        false,
        `sanitizePostImages should reject ${path}`,
      );
      const dmRes = sanitizeDmImages([path]);
      assert.equal(dmRes.ok, false, `sanitizeDmImages should reject ${path}`);
    }
  });
});
