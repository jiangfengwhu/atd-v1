import { Hono } from 'hono';
import {
  decodeHtmlEntities,
  isBlockedSsrfHost,
  iterateMetaTags,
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
const PREVIEW_RESOLVED_CACHE_CONTROL = 'public, max-age=600, s-maxage=600';
const PREVIEW_FALLBACK_CACHE_CONTROL = 'public, max-age=60, s-maxage=60';

const previewCache = new Map<
  string,
  { value: LinkPreviewResponse; expiresAt: number }
>();
const inFlightPreviews = new Map<string, Promise<LinkPreviewResponse>>();

class BlockedPreviewHostError extends Error {
  constructor() {
    super('Blocked preview hostname');
    this.name = 'BlockedPreviewHostError';
  }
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

function resolvePreviewImageUrl(rawImage: string, baseUrl: string): string {
  if (!rawImage) return '';
  try {
    const resolved = new URL(rawImage, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return '';
    }
    if (isBlockedSsrfHost(resolved.hostname, { blockAllIpv6: true })) {
      return '';
    }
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
  host: string,
  fallback: LinkPreviewResponse,
): Promise<LinkPreviewResponse> {
  const controller = new AbortController();
  let activeReader: { cancel: () => Promise<void> } | null = null;
  let responseBody: Response['body'] = null;

  const onAbort = () => {
    if (activeReader) {
      void activeReader.cancel().catch(() => {});
    } else if (responseBody && !responseBody.locked) {
      void responseBody.cancel().catch(() => {});
    }
  };
  controller.signal.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), PREVIEW_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(rawUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'DevCommunityLinkPreviewBot/1.0',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
    });
    responseBody = res.body;

    const finalUrlStr = res.url || rawUrl;
    const finalParsed = new URL(finalUrlStr);
    if (isBlockedSsrfHost(finalParsed.hostname, { blockAllIpv6: true })) {
      await res.body?.cancel().catch(() => {});
      throw new BlockedPreviewHostError();
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      !res.ok ||
      (!contentType.includes('text/html') && !contentType.includes('xhtml'))
    ) {
      await res.body?.cancel().catch(() => {});
      cachePreview(rawUrl, fallback);
      return fallback;
    }

    // Read at most 64KB of HTML to keep Worker fast and memory-safe
    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      activeReader = reader;
      try {
        if (controller.signal.aborted) {
          throw new Error('Link preview fetch aborted');
        }
        const decoder = new TextDecoder();
        let totalBytes = 0;
        while (totalBytes < 65_536) {
          const { done, value } = await reader.read();
          if (controller.signal.aborted) {
            throw new Error('Link preview fetch aborted');
          }
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            html += decoder.decode(value, { stream: true });
            if (html.includes('</head>')) break;
          }
        }
      } finally {
        activeReader = null;
        void reader.cancel().catch(() => {});
      }
    } else {
      html = (await res.text()).slice(0, 65_536);
      if (controller.signal.aborted) {
        throw new Error('Link preview fetch aborted');
      }
    }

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
    const imageUrl = resolvePreviewImageUrl(rawImage, finalUrlStr);
    const siteName =
      extractMetaContent(html, ['og:site_name']) ||
      finalParsed.hostname.replace(/^www\./i, '') ||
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
  } catch (err) {
    if (err instanceof BlockedPreviewHostError) {
      throw err;
    }
    if (responseBody && !responseBody.locked) {
      void responseBody.cancel().catch(() => {});
    }
    cachePreview(rawUrl, fallback);
    return fallback;
  } finally {
    clearTimeout(timer);
    controller.signal.removeEventListener('abort', onAbort);
  }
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

  const host = parsed.hostname.replace(/^www\./i, '');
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

  if (isBlockedSsrfHost(parsed.hostname, { blockAllIpv6: true })) {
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
    promise = fetchLinkPreview(rawUrl, host, fallback);
    inFlightPreviews.set(rawUrl, promise);
  }

  try {
    const payload = await promise;
    return c.json(payload, 200, {
      'Cache-Control': getPreviewCacheControl(payload),
    });
  } catch (err) {
    if (err instanceof BlockedPreviewHostError) {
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
