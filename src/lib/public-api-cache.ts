import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { runInBackground } from './background';

export type PublicApiCacheStatus =
  'HIT-MEM' | 'STALE-MEM' | 'HIT-EDGE' | 'MISS';

export type CacheQueryParamValue = string | number | boolean | null | undefined;

export interface PublicApiCacheOptions {
  /** Logical namespace prefix used for invalidation, e.g. 'posts' or 'discover:topics'. */
  prefix: string;
  /** Canonical route path, e.g. '/api/posts'. */
  routePath: string;
  /** Whitelisted query parameters; keys are sorted alphabetically and empty values omitted. */
  queryParams?: Record<string, CacheQueryParamValue>;
  /** Fresh TTL in seconds. */
  ttlSeconds: number;
  /** Stale-while-revalidate window in seconds after fresh TTL expires. */
  swrSeconds: number;
  /** Cache-Control header value preserved on responses. */
  cacheControl: string;
  /** Optional Vary header value (e.g. 'Cookie'). */
  vary?: string;
  /** Optional maximum cached response body size in bytes (defaults to 256 KiB). */
  maxEntryBytes?: number;
}

interface EdgeCacheLike {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
  delete?(request: Request | string): Promise<boolean>;
}

interface CachedMemoryEntry {
  body: string;
  contentType: string;
  cacheControl: string;
  vary?: string;
  byteLength: number;
  freshUntil: number;
  staleUntil: number;
  edgeKey: Request;
}

type CoalescedLoadResult =
  | {
      kind: 'cached';
      entry: CachedMemoryEntry;
      cacheStatus: 'HIT-EDGE' | 'MISS';
    }
  | {
      kind: 'passthrough';
      status: number;
      headers: Array<[string, string]>;
      body: ArrayBuffer;
    };

interface InFlightRecord {
  promise: Promise<CoalescedLoadResult>;
  invalidated: boolean;
}

export const PUBLIC_API_CACHE_MAX_ENTRIES = 128;
export const PUBLIC_API_CACHE_DEFAULT_MAX_ENTRY_BYTES = 256 * 1024;

const textEncoder = new TextEncoder();
const memoryCache = new Map<string, CachedMemoryEntry>();
const inFlightLoads = new Map<string, InFlightRecord>();
const inFlightRevalidations = new Map<string, InFlightRecord>();

let nowProvider: () => number = () => Date.now();

export function setPublicApiCacheNowForTest(fn: (() => number) | null): void {
  nowProvider = fn ?? (() => Date.now());
}

export function getPublicApiCacheMemorySize(): number {
  return memoryCache.size;
}

function getDefaultEdgeCache(): EdgeCacheLike | null {
  const cacheStorage = (
    globalThis as unknown as {
      caches?: { default?: EdgeCacheLike };
    }
  ).caches;
  const defaultCache = cacheStorage?.default;
  if (
    !defaultCache ||
    typeof defaultCache.match !== 'function' ||
    typeof defaultCache.put !== 'function'
  ) {
    return null;
  }
  return defaultCache;
}

function normalizePrefix(prefix: string): string {
  return prefix.endsWith(':') ? prefix.slice(0, -1) : prefix;
}

export function buildPublicApiCacheKey(
  reqUrl: string,
  prefix: string,
  routePath: string,
  queryParams?: Record<string, CacheQueryParamValue>,
): { memoryKey: string; edgeKey: Request; normalizedPathAndQuery: string } {
  const params = new URLSearchParams();
  if (queryParams) {
    const sortedKeys = Object.keys(queryParams).sort();
    for (const key of sortedKeys) {
      const value = queryParams[key];
      if (value === undefined || value === null || value === '') {
        continue;
      }
      params.set(key, String(value));
    }
  }

  const queryString = params.toString();
  const normalizedPathAndQuery = queryString
    ? `${routePath}?${queryString}`
    : routePath;

  let origin = 'https://cache.local';
  try {
    origin = new URL(reqUrl).origin.replace(/\/+$/, '');
  } catch {
    // Fallback to synthetic origin if reqUrl is relative
  }

  const normalizedPrefix = normalizePrefix(prefix);
  const memoryKey = `${normalizedPrefix}:${normalizedPathAndQuery}`;
  const edgeKey = new Request(`${origin}${normalizedPathAndQuery}`, {
    method: 'GET',
  });

  return { memoryKey, edgeKey, normalizedPathAndQuery };
}

function buildClientResponse(
  entry: CachedMemoryEntry,
  cacheStatus: PublicApiCacheStatus,
): Response {
  const headers = new Headers();
  headers.set('Content-Type', entry.contentType);
  headers.set('Cache-Control', entry.cacheControl);
  if (entry.vary) {
    headers.set('Vary', entry.vary);
  }
  headers.set('X-Cache-Status', cacheStatus);
  return new Response(entry.body, {
    status: 200,
    headers,
  });
}

function buildEdgeStorageResponse(entry: CachedMemoryEntry): Response {
  const headers = new Headers();
  headers.set('Content-Type', entry.contentType);
  headers.set('Cache-Control', entry.cacheControl);
  if (entry.vary) {
    headers.set('Vary', entry.vary);
  }
  return new Response(entry.body, {
    status: 200,
    headers,
  });
}

function setMemoryEntry(
  key: string,
  entry: CachedMemoryEntry,
  nowMs: number,
): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= PUBLIC_API_CACHE_MAX_ENTRIES) {
    // First purge fully expired entries
    for (const [existingKey, existingEntry] of memoryCache.entries()) {
      if (nowMs >= existingEntry.staleUntil) {
        memoryCache.delete(existingKey);
      }
      if (memoryCache.size < PUBLIC_API_CACHE_MAX_ENTRIES) {
        break;
      }
    }
    // If still at capacity, evict least-recently-used entry
    while (memoryCache.size >= PUBLIC_API_CACHE_MAX_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(key, entry);
}

function touchMemoryEntry(key: string, entry: CachedMemoryEntry): void {
  memoryCache.delete(key);
  memoryCache.set(key, entry);
}

function createMemoryEntry(
  body: string,
  contentType: string,
  options: PublicApiCacheOptions,
  edgeKey: Request,
  nowMs: number,
  remainingFreshSeconds?: number,
): CachedMemoryEntry {
  const byteLength = textEncoder.encode(body).byteLength;
  const freshSeconds =
    remainingFreshSeconds !== undefined
      ? Math.max(0, remainingFreshSeconds)
      : Math.max(0, options.ttlSeconds);
  const freshUntil = nowMs + freshSeconds * 1000;
  const staleUntil = freshUntil + Math.max(0, options.swrSeconds) * 1000;
  return {
    body,
    contentType,
    cacheControl: options.cacheControl,
    vary: options.vary,
    byteLength,
    freshUntil,
    staleUntil,
    edgeKey,
  };
}

function scheduleEdgePut(
  c: Context<AppEnv>,
  edgeCache: EdgeCacheLike | null,
  entry: CachedMemoryEntry,
  prefix: string,
): void {
  if (!edgeCache) return;
  const edgeResponse = buildEdgeStorageResponse(entry);
  runInBackground(
    c,
    () => edgeCache.put(entry.edgeKey, edgeResponse),
    `public-api-cache-put:${prefix}`,
  );
}

function triggerBackgroundRevalidate(
  c: Context<AppEnv>,
  memoryKey: string,
  edgeKey: Request,
  options: PublicApiCacheOptions,
  loader: () => Promise<Response>,
): void {
  if (inFlightRevalidations.has(memoryKey) || inFlightLoads.has(memoryKey)) {
    return;
  }

  const maxEntryBytes =
    options.maxEntryBytes ?? PUBLIC_API_CACHE_DEFAULT_MAX_ENTRY_BYTES;
  const record: InFlightRecord = {
    invalidated: false,
    promise: Promise.resolve({
      kind: 'passthrough',
      status: 204,
      headers: [],
      body: new ArrayBuffer(0),
    }),
  };

  const task = async (): Promise<CoalescedLoadResult> => {
    try {
      const response = await loader();
      if (response.status !== 200) {
        return {
          kind: 'passthrough',
          status: response.status,
          headers: Array.from(response.headers.entries()),
          body: await response.arrayBuffer(),
        };
      }
      const body = await response.text();
      const contentType =
        response.headers.get('content-type') ||
        'application/json; charset=UTF-8';
      const nowMs = nowProvider();
      const entry = createMemoryEntry(
        body,
        contentType,
        options,
        edgeKey,
        nowMs,
      );

      if (!record.invalidated && entry.byteLength <= maxEntryBytes) {
        setMemoryEntry(memoryKey, entry, nowMs);
        const edgeCache = getDefaultEdgeCache();
        if (edgeCache) {
          try {
            await edgeCache.put(edgeKey, buildEdgeStorageResponse(entry));
          } catch (err) {
            console.error(
              `[public-api-cache] edge put failed during SWR (${options.prefix}):`,
              err,
            );
          }
        }
      }

      return { kind: 'cached', entry, cacheStatus: 'MISS' };
    } finally {
      if (inFlightRevalidations.get(memoryKey) === record) {
        inFlightRevalidations.delete(memoryKey);
      }
    }
  };

  record.promise = task();
  inFlightRevalidations.set(memoryKey, record);
  runInBackground(
    c,
    () => record.promise,
    `public-api-cache-swr:${options.prefix}`,
  );
}

/**
 * Invalidate Isolate-level memory cache entries matching `prefix` (or all entries
 * when `prefix` is omitted/empty), prevent in-flight loads from writing stale
 * results back, and best-effort delete matching entries from `caches.default`.
 */
export function invalidatePublicApiCache(prefix?: string): void {
  const edgeCache = getDefaultEdgeCache();
  const matchAll = !prefix;

  for (const [key, entry] of memoryCache.entries()) {
    if (matchAll || key.startsWith(prefix)) {
      memoryCache.delete(key);
      if (edgeCache && typeof edgeCache.delete === 'function') {
        void Promise.resolve(edgeCache.delete(entry.edgeKey)).catch(() => {
          // Best-effort edge invalidation
        });
      }
    }
  }

  for (const [key, record] of inFlightLoads.entries()) {
    if (matchAll || key.startsWith(prefix)) {
      record.invalidated = true;
    }
  }

  for (const [key, record] of inFlightRevalidations.entries()) {
    if (matchAll || key.startsWith(prefix)) {
      record.invalidated = true;
    }
  }
}

/**
 * Two-level public API response cache combining a bounded Isolate-level LRU
 * memory cache (with in-flight coalescing and stale-while-revalidate) and
 * Cloudflare Workers' `caches.default` edge cache.
 */
export async function withPublicApiCache(
  c: Context<AppEnv>,
  options: PublicApiCacheOptions,
  loader: () => Promise<Response>,
): Promise<Response> {
  if (c.req.method !== 'GET') {
    return await loader();
  }

  const { memoryKey, edgeKey } = buildPublicApiCacheKey(
    c.req.url,
    options.prefix,
    options.routePath,
    options.queryParams,
  );
  const maxEntryBytes =
    options.maxEntryBytes ?? PUBLIC_API_CACHE_DEFAULT_MAX_ENTRY_BYTES;
  const nowMs = nowProvider();

  // Level 1: Isolate-level LRU memory cache
  const memEntry = memoryCache.get(memoryKey);
  if (memEntry) {
    if (nowMs < memEntry.freshUntil) {
      touchMemoryEntry(memoryKey, memEntry);
      return buildClientResponse(memEntry, 'HIT-MEM');
    }
    if (nowMs < memEntry.staleUntil) {
      touchMemoryEntry(memoryKey, memEntry);
      triggerBackgroundRevalidate(c, memoryKey, edgeKey, options, loader);
      return buildClientResponse(memEntry, 'STALE-MEM');
    }
    memoryCache.delete(memoryKey);
  }

  // Coalesce concurrent cold requests for the same canonical key
  let inFlight = inFlightLoads.get(memoryKey);
  if (!inFlight) {
    const record: InFlightRecord = {
      invalidated: false,
      promise: Promise.resolve({
        kind: 'passthrough',
        status: 500,
        headers: [],
        body: new ArrayBuffer(0),
      }),
    };

    const loadTask = async (): Promise<CoalescedLoadResult> => {
      try {
        const edgeCache = getDefaultEdgeCache();

        // Level 2: Cloudflare edge cache (caches.default)
        if (edgeCache) {
          try {
            const edgeRes = await edgeCache.match(edgeKey);
            if (edgeRes && edgeRes.status === 200) {
              const body = await edgeRes.text();
              const contentType =
                edgeRes.headers.get('content-type') ||
                'application/json; charset=UTF-8';
              const ageHeader = Number(edgeRes.headers.get('age') ?? '0');
              const ageSeconds =
                Number.isFinite(ageHeader) && ageHeader > 0 ? ageHeader : 0;
              const remainingFreshSeconds = Math.max(
                1,
                options.ttlSeconds - ageSeconds,
              );
              const loadNowMs = nowProvider();
              const entry = createMemoryEntry(
                body,
                contentType,
                options,
                edgeKey,
                loadNowMs,
                remainingFreshSeconds,
              );
              if (!record.invalidated && entry.byteLength <= maxEntryBytes) {
                setMemoryEntry(memoryKey, entry, loadNowMs);
              }
              return { kind: 'cached', entry, cacheStatus: 'HIT-EDGE' };
            }
          } catch (err) {
            console.error(
              `[public-api-cache] edge match failed (${options.prefix}):`,
              err,
            );
          }
        }

        // Origin miss: invoke upstream loader
        const response = await loader();
        if (response.status !== 200) {
          return {
            kind: 'passthrough',
            status: response.status,
            headers: Array.from(response.headers.entries()),
            body: await response.arrayBuffer(),
          };
        }

        const body = await response.text();
        const contentType =
          response.headers.get('content-type') ||
          'application/json; charset=UTF-8';
        const loadNowMs = nowProvider();
        const entry = createMemoryEntry(
          body,
          contentType,
          options,
          edgeKey,
          loadNowMs,
        );

        if (!record.invalidated && entry.byteLength <= maxEntryBytes) {
          setMemoryEntry(memoryKey, entry, loadNowMs);
          scheduleEdgePut(c, edgeCache, entry, options.prefix);
        }

        return { kind: 'cached', entry, cacheStatus: 'MISS' };
      } finally {
        if (inFlightLoads.get(memoryKey) === record) {
          inFlightLoads.delete(memoryKey);
        }
      }
    };

    record.promise = loadTask();
    inFlight = record;
    inFlightLoads.set(memoryKey, record);
  }

  const result = await inFlight.promise;
  if (result.kind === 'passthrough') {
    return new Response(result.body.slice(0), {
      status: result.status,
      headers: result.headers,
    });
  }
  return buildClientResponse(result.entry, result.cacheStatus);
}
