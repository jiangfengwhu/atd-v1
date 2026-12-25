import { Hono } from 'hono';
import {
  assertPublicDnsHost,
  BlockedExternalHostError,
  decodeHtmlEntities,
  fetchSafeExternalHtml,
  isAllowedPublicHttpUrl,
  iterateMetaTags,
  normalizeHostname,
} from '../lib/external-fetch';
import type { AppEnv } from '../types';

export interface LinkPreviewResponse {
  ok: true;
  resolved: boolean;
  url: string;
  host: string;
  title: string;
  description: string;
  imageUrl: string;
  siteName: string;
}

const PREVIEW_CACHE_MAX = 200;
const PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const PREVIEW_FALLBACK_CACHE_TTL_MS = 60 * 1000;
const PREVIEW_FETCH_TIMEOUT_MS = 1800;
const PREVIEW_MAX_BYTES = 65_536;
const MAX_PREVIEW_REDIRECTS = 3;
const PREVIEW_RESOLVED_CACHE_CONTROL = 'public, max-age=600, s-maxage=600';
const PREVIEW_FALLBACK_CACHE_CONTROL = 'public, max-age=60, s-maxage=60';

const previewCache = new Map<
  string,
  { value: LinkPreviewResponse; expiresAt: number }
>();
const inFlightPreviews = new Map<string, Promise<LinkPreviewResponse>>();

/**
 * Validates that a preview target URL uses http/https, contains no embedded
 * credentials, targets a standard HTTP/HTTPS port (80/443), and has a public
 * non-blocked hostname (blocking trailing-dot local hosts, private/reserved
 * IPv4 ranges including CGNAT, and all IPv6 literals).
 */
export function isAllowedPreviewUrl(parsed: URL): boolean {
  return isAllowedPublicHttpUrl(parsed);
}

function getPreviewCacheControl(payload: LinkPreviewResponse): string {
  return payload.resolved
    ? PREVIEW_RESOLVED_CACHE_CONTROL
    : PREVIEW_FALLBACK_CACHE_CONTROL;
}

function extractMetaContent(html: string, keys: string[]): string {
  for (const attrs of iterateMetaTags(html)) {
    const attrName = (attrs.property || attrs.name || '').trim().toLowerCase();
    if (!attrName || !keys.includes(attrName)) continue;

    const val = attrs.content ?? '';
    if (val.trim()) {
      return decodeHtmlEntities(val, { collapseWhitespace: true }).slice(
        0,
        300,
      );
    }
  }
  return '';
}

function extractTitleTag(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match?.[1]) return '';
  return decodeHtmlEntities(match[1], { collapseWhitespace: true }).slice(
    0,
    200,
  );
}

async function resolvePreviewImageUrl(
  rawImage: string,
  baseUrl: string,
  timeoutMs: number,
  verifiedHosts: Set<string>,
): Promise<string> {
  if (!rawImage) return '';
  try {
    const resolved = new URL(rawImage, baseUrl);
    if (!isAllowedPreviewUrl(resolved)) {
      return '';
    }
    const signal = AbortSignal.timeout(timeoutMs);
    await assertPublicDnsHost(resolved.hostname, signal, verifiedHosts);
    return resolved.toString();
  } catch {
    return '';
  }
}

function cachePreview(url: string, value: LinkPreviewResponse) {
  if (previewCache.size >= PREVIEW_CACHE_MAX) {
    const firstKey = previewCache.keys().next().value;
    if (firstKey) previewCache.delete(firstKey);
  }
  const ttlMs = value.resolved
    ? PREVIEW_CACHE_TTL_MS
    : PREVIEW_FALLBACK_CACHE_TTL_MS;
  previewCache.set(url, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

async function fetchLinkPreview(
  rawUrl: string,
  initialParsed: URL,
  host: string,
  fallback: LinkPreviewResponse,
): Promise<LinkPreviewResponse> {
  const startedAt = Date.now();
  const fetchResult = await fetchSafeExternalHtml(initialParsed, {
    timeoutMs: PREVIEW_FETCH_TIMEOUT_MS,
    maxRedirects: MAX_PREVIEW_REDIRECTS,
    maxBytes: PREVIEW_MAX_BYTES,
    userAgent: 'DevCommunityLinkPreviewBot/1.0',
    allowedContentTypes: ['text/html', 'xhtml'],
    stopWhen: (html) => html.includes('</head>'),
  });

  if (!fetchResult.ok) {
    if (fetchResult.reason === 'blocked_or_unsupported_url') {
      throw new BlockedExternalHostError();
    }
    cachePreview(rawUrl, fallback);
    return fallback;
  }

  const { html, finalUrl, finalParsed, verifiedHosts } = fetchResult;
  const title =
    extractMetaContent(html, ['og:title', 'twitter:title']) ||
    extractTitleTag(html) ||
    host;
  const description = extractMetaContent(html, [
    'og:description',
    'twitter:description',
    'description',
  ]);
  const rawImage = extractMetaContent(html, ['og:image', 'twitter:image']);
  const remainingTimeoutMs = Math.max(
    200,
    PREVIEW_FETCH_TIMEOUT_MS - (Date.now() - startedAt),
  );
  const imageUrl = await resolvePreviewImageUrl(
    rawImage,
    finalUrl,
    remainingTimeoutMs,
    verifiedHosts,
  );
  const siteName =
    extractMetaContent(html, ['og:site_name']) ||
    normalizeHostname(finalParsed.hostname).replace(/^www\./i, '') ||
    host;

  const payload: LinkPreviewResponse = {
    ok: true,
    resolved: Boolean(title || description || imageUrl),
    url: rawUrl,
    host,
    title,
    description,
    imageUrl,
    siteName,
  };
  cachePreview(rawUrl, payload);
  return payload;
}

export const linkPreviewRoutes = new Hono<AppEnv>();

linkPreviewRoutes.get('/', async (c) => {
  const rawUrl = (c.req.query('url') || '').trim();
  if (!rawUrl || rawUrl.length > 1024) {
    return c.json({ error: '无效的链接参数' }, 400);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return c.json({ error: '无效的 URL 格式' }, 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return c.json({ error: '仅支持 http/https 链接预览' }, 400);
  }

  const host = normalizeHostname(parsed.hostname).replace(/^www\./i, '');
  const fallback: LinkPreviewResponse = {
    ok: true,
    resolved: false,
    url: rawUrl,
    host,
    title: host,
    description: '',
    imageUrl: '',
    siteName: host,
  };

  if (!isAllowedPreviewUrl(parsed)) {
    return c.json(fallback);
  }

  const cached = previewCache.get(rawUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return c.json(cached.value, 200, {
      'Cache-Control': getPreviewCacheControl(cached.value),
    });
  }

  let promise = inFlightPreviews.get(rawUrl);
  const isOwner = !promise;
  if (!promise) {
    promise = fetchLinkPreview(rawUrl, parsed, host, fallback);
    inFlightPreviews.set(rawUrl, promise);
  }

  try {
    const payload = await promise;
    return c.json(payload, 200, {
      'Cache-Control': getPreviewCacheControl(payload),
    });
  } catch (err) {
    if (err instanceof BlockedExternalHostError) {
      return c.json(fallback);
    }
    return c.json(fallback, 200, {
      'Cache-Control': PREVIEW_FALLBACK_CACHE_CONTROL,
    });
  } finally {
    if (isOwner && inFlightPreviews.get(rawUrl) === promise) {
      inFlightPreviews.delete(rawUrl);
    }
  }
});
