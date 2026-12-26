import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { runInBackground } from './background';

export type EdgeCacheQueryParamValue =
  string | number | boolean | null | undefined;

export interface NormalizedEdgeCacheKeyOptions {
  origin: string;
  pathname: string;
  queryParams?: Record<string, EdgeCacheQueryParamValue>;
}

export interface PublicEdgeCacheOptions {
  /** Canonical GET Request used as the caches.default key. */
  cacheKey: Request;
  /** Label used for background cache write logging. */
  label?: string;
  /**
   * When true, an edge cache hit checks the request's `If-None-Match` header
   * against the cached response's `ETag` and immediately returns `304 Not Modified`.
   */
  conditionalEtag?: boolean;
}

const NON_CACHEABLE_DIRECTIVE_PATTERN = /\b(?:no-store|no-cache|private)\b/i;

export function getDefaultEdgeCache(): Cache | null {
  if (typeof caches === 'undefined') {
    return null;
  }
  const defaultCache = (caches as CacheStorage & { default?: Cache })?.default;
  if (
    defaultCache &&
    typeof defaultCache.match === 'function' &&
    typeof defaultCache.put === 'function'
  ) {
    return defaultCache;
  }
  return null;
}

function stripWeakEtagPrefix(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith('W/') || trimmed.startsWith('w/')
    ? trimmed.slice(2).trim()
    : trimmed;
}

export function matchesIfNoneMatch(
  ifNoneMatch: string | undefined | null,
  etag: string,
): boolean {
  if (!ifNoneMatch) {
    return false;
  }
  const target = stripWeakEtagPrefix(etag);
  if (!target) {
    return false;
  }
  for (const part of ifNoneMatch.split(',')) {
    const candidate = part.trim();
    if (!candidate) {
      continue;
    }
    if (candidate === '*') {
      return true;
    }
    if (stripWeakEtagPrefix(candidate) === target) {
      return true;
    }
  }
  return false;
}

/**
 * Build a canonical GET Request key for Cloudflare Workers `caches.default`.
 * Only whitelisted `queryParams` (sorted alphabetically, non-empty) are kept so
 * arbitrary tracking/cache-busting parameters cannot pollute the edge cache.
 */
export function buildNormalizedEdgeCacheKey(
  options: NormalizedEdgeCacheKeyOptions,
): Request {
  const normalizedOrigin = options.origin.replace(/\/+$/, '');
  const normalizedPathname = options.pathname.startsWith('/')
    ? options.pathname
    : `/${options.pathname}`;

  const params = new URLSearchParams();
  if (options.queryParams) {
    const sortedKeys = Object.keys(options.queryParams).sort();
    for (const key of sortedKeys) {
      const value = options.queryParams[key];
      if (value === undefined || value === null || value === '') {
        continue;
      }
      params.set(key, String(value));
    }
  }

  const queryString = params.toString();
  const fullUrl = queryString
    ? `${normalizedOrigin}${normalizedPathname}?${queryString}`
    : `${normalizedOrigin}${normalizedPathname}`;

  return new Request(fullUrl, { method: 'GET' });
}

export function isPublicCacheableResponse(response: Response): boolean {
  if (response.status !== 200) {
    return false;
  }
  const cacheControl = response.headers.get('cache-control');
  if (cacheControl && NON_CACHEABLE_DIRECTIVE_PATTERN.test(cacheControl)) {
    return false;
  }
  return true;
}

/**
 * Reusable public read-only Cloudflare Workers edge cache wrapper (`caches.default`).
 * - Only intercepts `GET` requests.
 * - Only caches `200` responses whose `Cache-Control` allows public caching.
 * - Writes to `caches.default` asynchronously via `runInBackground` (`executionCtx.waitUntil`).
 * - Preserves `Cache-Control`, `ETag`, `X-Robots-Tag`, and other response headers.
 * - Supports a `304 Not Modified` fast path on cache hits when `conditionalEtag` is enabled.
 */
export async function withPublicEdgeCache(
  c: Context<AppEnv>,
  options: PublicEdgeCacheOptions,
  handler: () => Promise<Response>,
): Promise<Response> {
  if (c.req.method !== 'GET') {
    return await handler();
  }

  const cache = getDefaultEdgeCache();
  if (!cache) {
    return await handler();
  }

  const label = options.label ?? 'public-edge-cache-put';

  try {
    const cached = await cache.match(options.cacheKey);
    if (cached && cached.status === 200) {
      if (options.conditionalEtag) {
        const cachedEtag = cached.headers.get('etag');
        if (
          cachedEtag &&
          matchesIfNoneMatch(c.req.header('if-none-match'), cachedEtag)
        ) {
          void cached.body?.cancel().catch(() => {});
          const headers = new Headers();
          headers.set('ETag', cachedEtag);
          const cacheControl = cached.headers.get('cache-control');
          if (cacheControl) {
            headers.set('Cache-Control', cacheControl);
          }
          const robotsTag = cached.headers.get('x-robots-tag');
          if (robotsTag) {
            headers.set('X-Robots-Tag', robotsTag);
          }
          return new Response(null, {
            status: 304,
            headers,
          });
        }
      }
      return cached;
    }
  } catch (err) {
    console.error(`[public-edge-cache:${label}] match failed:`, err);
  }

  const response = await handler();
  if (isPublicCacheableResponse(response)) {
    const responseToCache = response.clone();
    runInBackground(
      c,
      () => cache.put(options.cacheKey, responseToCache),
      label,
    );
  }
  return response;
}
