import { Hono } from 'hono';
import {
  decodeHtmlEntities,
  isBlockedResolvedIp,
  isBlockedSsrfHost,
  isIpv4Literal,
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
const MAX_PREVIEW_REDIRECTS = 3;
const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';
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

class DnsResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DnsResolutionError';
  }
}

interface DohAnswerRecord {
  type?: number;
  data?: string;
}

interface DohResponsePayload {
  Status?: number;
  Answer?: DohAnswerRecord[];
}

function normalizeHostname(rawHostname: string): string {
  return rawHostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
}

function isStandardHttpPort(parsed: URL): boolean {
  if (!parsed.port) return true;
  if (parsed.protocol === 'http:') return parsed.port === '80';
  if (parsed.protocol === 'https:') return parsed.port === '443';
  return false;
}

/**
 * Validates that a preview target URL uses http/https, contains no embedded
 * credentials, targets a standard HTTP/HTTPS port (80/443), and has a public
 * non-blocked hostname (blocking trailing-dot local hosts, private/reserved
 * IPv4 ranges including CGNAT, and all IPv6 literals).
 */
export function isAllowedPreviewUrl(parsed: URL): boolean {
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (parsed.username || parsed.password) {
    return false;
  }
  if (!isStandardHttpPort(parsed)) {
    return false;
  }
  if (isBlockedSsrfHost(parsed.hostname, { blockAllIpv6: true })) {
    return false;
  }
  return true;
}

async function queryDohRecords(
  hostname: string,
  recordType: 'A' | 'AAAA',
  signal: AbortSignal,
): Promise<DohAnswerRecord[]> {
  const dohUrl = new URL(DOH_ENDPOINT);
  dohUrl.searchParams.set('name', hostname);
  dohUrl.searchParams.set('type', recordType);

  const res = await fetch(dohUrl.toString(), {
    method: 'GET',
    redirect: 'manual',
    signal,
    headers: {
      Accept: 'application/dns-json',
    },
  });

  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new DnsResolutionError(
      `DoH ${recordType} query failed: ${res.status}`,
    );
  }

  let payload: DohResponsePayload;
  try {
    payload = (await res.json()) as DohResponsePayload;
  } catch {
    throw new DnsResolutionError(`Invalid DoH ${recordType} JSON response`);
  }

  if (payload.Status !== 0) {
    throw new DnsResolutionError(
      `DoH ${recordType} returned DNS status ${String(payload.Status)}`,
    );
  }

  return Array.isArray(payload.Answer) ? payload.Answer : [];
}

/**
 * Resolves `A` and `AAAA` records via trusted DoH for non-IP hostnames and
 * rejects the target if any returned address is private, loopback, link-local,
 * ULA, or reserved. Fails closed when DNS resolution fails or returns no IPs.
 */
async function assertPublicDnsHost(
  rawHostname: string,
  signal: AbortSignal,
  verifiedHosts: Set<string>,
): Promise<void> {
  const hostname = normalizeHostname(rawHostname);
  if (!hostname || isBlockedSsrfHost(hostname, { blockAllIpv6: true })) {
    throw new BlockedPreviewHostError();
  }

  // IPv4 literals are already validated by isBlockedSsrfHost above
  if (isIpv4Literal(hostname)) {
    return;
  }

  if (verifiedHosts.has(hostname)) {
    return;
  }

  const [aRecords, aaaaRecords] = await Promise.all([
    queryDohRecords(hostname, 'A', signal),
    queryDohRecords(hostname, 'AAAA', signal),
  ]);

  const allRecords = [...aRecords, ...aaaaRecords];
  const resolvedIps: string[] = [];

  for (const record of allRecords) {
    if (typeof record.data !== 'string') continue;
    if (record.type === 5) {
      // CNAME target must also not point to a blocked local/internal hostname
      if (isBlockedSsrfHost(record.data, { blockAllIpv6: true })) {
        throw new BlockedPreviewHostError();
      }
      continue;
    }
    if (record.type === 1 || record.type === 28) {
      resolvedIps.push(record.data);
    }
  }

  if (resolvedIps.length === 0) {
    throw new DnsResolutionError('No A or AAAA records returned by DoH');
  }

  for (const ip of resolvedIps) {
    if (isBlockedResolvedIp(ip)) {
      throw new BlockedPreviewHostError();
    }
  }

  verifiedHosts.add(hostname);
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
  signal: AbortSignal,
  verifiedHosts: Set<string>,
): Promise<string> {
  if (!rawImage) return '';
  try {
    const resolved = new URL(rawImage, baseUrl);
    if (!isAllowedPreviewUrl(resolved)) {
      return '';
    }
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
  const signal = AbortSignal.timeout(PREVIEW_FETCH_TIMEOUT_MS);
  let activeReader: { cancel: () => Promise<void> } | null = null;
  let responseBody: Response['body'] = null;

  const onAbort = () => {
    if (activeReader) {
      void activeReader.cancel().catch(() => {});
    } else if (responseBody && !responseBody.locked) {
      void responseBody.cancel().catch(() => {});
    }
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    let currentParsed = initialParsed;
    let currentUrl = initialParsed.toString();
    const visitedUrls = new Set<string>([currentUrl]);
    const verifiedHosts = new Set<string>();

    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_PREVIEW_REDIRECTS; hop++) {
      if (!isAllowedPreviewUrl(currentParsed)) {
        throw new BlockedPreviewHostError();
      }

      await assertPublicDnsHost(currentParsed.hostname, signal, verifiedHosts);

      const hopRes = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          'User-Agent': 'DevCommunityLinkPreviewBot/1.0',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
        },
      });
      responseBody = hopRes.body;

      // Defense-in-depth: validate response URL if populated by runtime/mock
      if (hopRes.url) {
        const resUrlParsed = new URL(hopRes.url);
        if (!isAllowedPreviewUrl(resUrlParsed)) {
          await hopRes.body?.cancel().catch(() => {});
          throw new BlockedPreviewHostError();
        }
      }

      if (hopRes.status >= 300 && hopRes.status < 400) {
        await hopRes.body?.cancel().catch(() => {});
        responseBody = null;

        if (hop >= MAX_PREVIEW_REDIRECTS) {
          cachePreview(rawUrl, fallback);
          return fallback;
        }

        const location = hopRes.headers.get('location')?.trim();
        if (!location) {
          cachePreview(rawUrl, fallback);
          return fallback;
        }

        let nextParsed: URL;
        try {
          nextParsed = new URL(location, currentUrl);
        } catch {
          cachePreview(rawUrl, fallback);
          return fallback;
        }

        if (!isAllowedPreviewUrl(nextParsed)) {
          throw new BlockedPreviewHostError();
        }

        const nextUrl = nextParsed.toString();
        if (visitedUrls.has(nextUrl)) {
          cachePreview(rawUrl, fallback);
          return fallback;
        }

        visitedUrls.add(nextUrl);
        currentParsed = nextParsed;
        currentUrl = nextUrl;
        continue;
      }

      res = hopRes;
      break;
    }

    if (!res) {
      cachePreview(rawUrl, fallback);
      return fallback;
    }

    const finalUrlStr = res.url || currentUrl;
    const finalParsed = new URL(finalUrlStr);
    if (!isAllowedPreviewUrl(finalParsed)) {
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
        if (signal.aborted) {
          throw new Error('Link preview fetch aborted');
        }
        const decoder = new TextDecoder();
        let totalBytes = 0;
        while (totalBytes < 65_536) {
          const { done, value } = await reader.read();
          if (signal.aborted) {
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
      if (signal.aborted) {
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
    const imageUrl = await resolvePreviewImageUrl(
      rawImage,
      finalUrlStr,
      signal,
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
    signal.removeEventListener('abort', onAbort);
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
