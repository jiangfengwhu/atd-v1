import type { ProfileLink } from '../../shared/profile-links';
import {
  decodeHtmlEntities,
  isBlockedResolvedIp,
  isBlockedSsrfHost,
  isIpv4Literal,
  parseMetaTagAttributes,
} from './external-fetch';

export const PROFILE_LINK_VERIFY_TIMEOUT_MS = 3_000;
export const PROFILE_LINK_VERIFY_MAX_BYTES = 256 * 1024;
export const MAX_PROFILE_LINK_VERIFY_REDIRECTS = 3;

const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';
const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
const REL_ME_TAG_PATTERN = /<(?:a|link)\b[^>]*>/gi;

interface DohAnswerRecord {
  type?: number;
  data?: string;
}

interface DohResponsePayload {
  Status?: number;
  Answer?: DohAnswerRecord[];
}

export interface VerifyProfileLinkOptions {
  profileUrl: string;
  timeoutMs?: number;
  now?: Date;
}

export interface VerifyProfileLinksOptions {
  profileUrl: string;
  existingLinks?: ProfileLink[];
  forceReverify?: boolean;
  timeoutMs?: number;
  now?: Date;
}

export interface VerifySingleLinkResult {
  verified: boolean;
  verifiedAt?: string;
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
 * Validates that a verification target URL uses http/https, contains no embedded
 * credentials, targets a standard HTTP/HTTPS port (80/443), and has a public
 * non-blocked hostname.
 */
export function isAllowedProfileVerifyUrl(parsed: URL): boolean {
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

function stripTrailingSlashes(pathname: string): string {
  const stripped = pathname.replace(/\/+$/, '');
  return stripped || '/';
}

/**
 * Normalizes a profile URL for rel="me" backlink comparison:
 * - requires http/https
 * - lowercases host (URL automatically strips default :80/:443 ports)
 * - ignores trailing slashes in pathname and ignores fragment (#hash)
 */
export function normalizeProfileComparisonUrl(
  rawUrl: string,
  baseUrl?: string,
): string | null {
  try {
    const parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const normalizedPath = stripTrailingSlashes(parsed.pathname);
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${normalizedPath}${parsed.search}`;
  } catch {
    return null;
  }
}

function hasRelMeToken(rawRel: string | undefined): boolean {
  if (!rawRel) return false;
  const decoded = decodeHtmlEntities(rawRel);
  if (!decoded) return false;
  return decoded
    .split(/\s+/)
    .some((token) => token.trim().toLowerCase() === 'me');
}

/**
 * Checks whether an HTML document contains an `<a ...>` or `<link ...>` tag
 * whose `rel` attribute includes the standalone `me` token (case-insensitive)
 * and whose resolved `href` matches `expectedProfileUrl`.
 */
export function htmlContainsRelMeBacklink(
  html: string,
  baseUrl: string,
  expectedProfileUrl: string,
): boolean {
  const normalizedExpected = normalizeProfileComparisonUrl(expectedProfileUrl);
  if (!normalizedExpected) return false;

  const withoutComments = html.replace(HTML_COMMENT_PATTERN, '');
  for (const match of withoutComments.matchAll(REL_ME_TAG_PATTERN)) {
    const attrs = parseMetaTagAttributes(match[0]);
    if (!hasRelMeToken(attrs.rel)) continue;
    const rawHref = attrs.href;
    if (!rawHref) continue;
    const decodedHref = decodeHtmlEntities(rawHref);
    if (!decodedHref) continue;
    const normalizedHref = normalizeProfileComparisonUrl(decodedHref, baseUrl);
    if (normalizedHref && normalizedHref === normalizedExpected) {
      return true;
    }
  }
  return false;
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
    throw new Error(`DoH ${recordType} query failed: ${res.status}`);
  }

  const payload = (await res.json()) as DohResponsePayload;
  if (payload.Status !== 0) {
    throw new Error(
      `DoH ${recordType} returned DNS status ${String(payload.Status)}`,
    );
  }

  return Array.isArray(payload.Answer) ? payload.Answer : [];
}

async function assertPublicDnsHost(
  rawHostname: string,
  signal: AbortSignal,
  verifiedHosts: Set<string>,
): Promise<void> {
  const hostname = normalizeHostname(rawHostname);
  if (!hostname || isBlockedSsrfHost(hostname, { blockAllIpv6: true })) {
    throw new Error('Blocked verification hostname');
  }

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
      if (isBlockedSsrfHost(record.data, { blockAllIpv6: true })) {
        throw new Error('Blocked CNAME target');
      }
      continue;
    }
    if (record.type === 1 || record.type === 28) {
      resolvedIps.push(record.data);
    }
  }

  if (resolvedIps.length === 0) {
    throw new Error('No A or AAAA records returned by DoH');
  }

  for (const ip of resolvedIps) {
    if (isBlockedResolvedIp(ip)) {
      throw new Error('Blocked resolved IP');
    }
  }

  verifiedHosts.add(hostname);
}

async function readHtmlWithLimit(
  res: Response,
  maxBytes: number,
  signal: AbortSignal,
  onReaderChange: (reader: { cancel: () => Promise<void> } | null) => void,
): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (signal.aborted) {
      throw new Error('Profile link verification aborted');
    }
    return text.slice(0, maxBytes);
  }

  onReaderChange(reader);
  try {
    if (signal.aborted) {
      throw new Error('Profile link verification aborted');
    }
    const decoder = new TextDecoder();
    let html = '';
    let totalBytes = 0;

    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (signal.aborted) {
        throw new Error('Profile link verification aborted');
      }
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - totalBytes;
      const chunk =
        value.byteLength > remaining ? value.subarray(0, remaining) : value;
      totalBytes += chunk.byteLength;
      html += decoder.decode(chunk, { stream: true });
      if (totalBytes >= maxBytes) break;
    }

    html += decoder.decode();
    return html;
  } finally {
    onReaderChange(null);
    void reader.cancel().catch(() => {});
  }
}

/**
 * Verifies a single external profile link by fetching its HTML with SSRF
 * protection (host/IP checks, DoH public DNS checks, manual redirect checks up
 * to 3 hops, 3s timeout, and 256 KiB cap) and checking for a `rel="me"` link
 * pointing back to `options.profileUrl`.
 *
 * Never throws: any network, timeout, SSRF, or parsing failure degrades
 * gracefully to `{ verified: false }`.
 */
export async function verifyProfileLinkRelMe(
  targetUrl: string,
  options: VerifyProfileLinkOptions,
): Promise<VerifySingleLinkResult> {
  const normalizedExpected = normalizeProfileComparisonUrl(options.profileUrl);
  if (!normalizedExpected) {
    return { verified: false };
  }

  let initialParsed: URL;
  try {
    initialParsed = new URL(targetUrl);
  } catch {
    return { verified: false };
  }

  if (!isAllowedProfileVerifyUrl(initialParsed)) {
    return { verified: false };
  }

  const timeoutMs = options.timeoutMs ?? PROFILE_LINK_VERIFY_TIMEOUT_MS;
  const controller = new AbortController();
  const signal = controller.signal;
  const readerState: {
    activeReader: { cancel: () => Promise<void> } | null;
    responseBody: Response['body'];
  } = {
    activeReader: null,
    responseBody: null,
  };

  const onAbort = () => {
    if (readerState.activeReader) {
      void readerState.activeReader.cancel().catch(() => {});
    } else if (readerState.responseBody && !readerState.responseBody.locked) {
      void readerState.responseBody.cancel().catch(() => {});
    }
  };
  signal.addEventListener('abort', onAbort, { once: true });
  const timeoutId = setTimeout(() => {
    controller.abort(new Error('Profile link verification timed out'));
  }, timeoutMs);

  try {
    let currentParsed = initialParsed;
    let currentUrl = initialParsed.toString();
    const visitedUrls = new Set<string>([currentUrl]);
    const verifiedHosts = new Set<string>();

    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_PROFILE_LINK_VERIFY_REDIRECTS; hop++) {
      if (!isAllowedProfileVerifyUrl(currentParsed)) {
        return { verified: false };
      }

      await assertPublicDnsHost(currentParsed.hostname, signal, verifiedHosts);

      const hopRes = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          'User-Agent': 'DevCommunityRelMeVerifier/1.0',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
        },
      });
      readerState.responseBody = hopRes.body;

      if (hopRes.url) {
        const resUrlParsed = new URL(hopRes.url);
        if (!isAllowedProfileVerifyUrl(resUrlParsed)) {
          await hopRes.body?.cancel().catch(() => {});
          return { verified: false };
        }
      }

      if (hopRes.status >= 300 && hopRes.status < 400) {
        await hopRes.body?.cancel().catch(() => {});
        readerState.responseBody = null;

        if (hop >= MAX_PROFILE_LINK_VERIFY_REDIRECTS) {
          return { verified: false };
        }

        const location = hopRes.headers.get('location')?.trim();
        if (!location) {
          return { verified: false };
        }

        let nextParsed: URL;
        try {
          nextParsed = new URL(location, currentUrl);
        } catch {
          return { verified: false };
        }

        if (!isAllowedProfileVerifyUrl(nextParsed)) {
          return { verified: false };
        }

        const nextUrl = nextParsed.toString();
        if (visitedUrls.has(nextUrl)) {
          return { verified: false };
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
      return { verified: false };
    }

    const finalUrlStr = res.url || currentUrl;
    const finalParsed = new URL(finalUrlStr);
    if (!isAllowedProfileVerifyUrl(finalParsed)) {
      await res.body?.cancel().catch(() => {});
      return { verified: false };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      !res.ok ||
      (!contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml') &&
        !contentType.includes('xhtml'))
    ) {
      await res.body?.cancel().catch(() => {});
      return { verified: false };
    }

    const html = await readHtmlWithLimit(
      res,
      PROFILE_LINK_VERIFY_MAX_BYTES,
      signal,
      (reader) => {
        readerState.activeReader = reader;
      },
    );

    if (htmlContainsRelMeBacklink(html, finalUrlStr, normalizedExpected)) {
      return {
        verified: true,
        verifiedAt: (options.now ?? new Date()).toISOString(),
      };
    }

    return { verified: false };
  } catch {
    return { verified: false };
  } finally {
    clearTimeout(timeoutId);
    signal.removeEventListener('abort', onAbort);
    if (readerState.activeReader) {
      void readerState.activeReader.cancel().catch(() => {});
    } else if (readerState.responseBody && !readerState.responseBody.locked) {
      void readerState.responseBody.cancel().catch(() => {});
    }
  }
}

/**
 * Concurrently verifies a user's profile links.
 *
 * When `forceReverify` is false (default, used on `PATCH /profile`), links whose
 * URL already existed in `existingLinks` keep their prior verification state
 * (preserving `verifiedAt` if previously verified, including when only `label`
 * changed), while newly added or URL-changed links are actively verified.
 *
 * When `forceReverify` is true (used on `POST /profile/links/verify`), every
 * link is actively verified.
 */
export async function verifyProfileLinksRelMe(
  links: ProfileLink[],
  options: VerifyProfileLinksOptions,
): Promise<ProfileLink[]> {
  if (links.length === 0) return [];

  const existingByUrl = new Map<string, ProfileLink>();
  if (!options.forceReverify && options.existingLinks) {
    for (const existing of options.existingLinks) {
      existingByUrl.set(existing.url.toLowerCase(), existing);
    }
  }

  return Promise.all(
    links.map(async (link) => {
      if (!options.forceReverify) {
        const existing = existingByUrl.get(link.url.toLowerCase());
        if (existing) {
          return existing.verifiedAt
            ? {
                label: link.label,
                url: link.url,
                verifiedAt: existing.verifiedAt,
              }
            : { label: link.label, url: link.url };
        }
      }

      const result = await verifyProfileLinkRelMe(link.url, {
        profileUrl: options.profileUrl,
        timeoutMs: options.timeoutMs,
        now: options.now,
      });

      return result.verified && result.verifiedAt
        ? { label: link.label, url: link.url, verifiedAt: result.verifiedAt }
        : { label: link.label, url: link.url };
    }),
  );
}
