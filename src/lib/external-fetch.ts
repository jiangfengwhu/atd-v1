export interface IsBlockedSsrfHostOptions {
  /**
   * When true, unconditionally block all IPv6 literals (including public IPv6).
   * When false (default), only block non-public/reserved IPv6 literals.
   */
  blockAllIpv6?: boolean;
}

export interface DecodeHtmlEntitiesOptions {
  /**
   * When true, collapse consecutive whitespace characters into a single space.
   * Defaults to false.
   */
  collapseWhitespace?: boolean;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const HTML_ENTITY_PATTERN =
  /&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos|nbsp));/gi;

const META_TAG_PATTERN = /<meta\b[^>]*>/gi;

const META_ATTR_PATTERN =
  /\b([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';
const DEFAULT_MAX_EXTERNAL_REDIRECTS = 3;
const DEFAULT_EXTERNAL_HTML_ACCEPT =
  'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1';
const DEFAULT_ALLOWED_HTML_CONTENT_TYPES = [
  'text/html',
  'application/xhtml+xml',
  'xhtml',
];

export interface DohAnswerRecord {
  type?: number;
  data?: string;
}

interface DohResponsePayload {
  Status?: number;
  Answer?: DohAnswerRecord[];
}

export class BlockedExternalHostError extends Error {
  constructor(message = 'Blocked external hostname') {
    super(message);
    this.name = 'BlockedExternalHostError';
  }
}

export class DnsResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DnsResolutionError';
  }
}

export type FetchSafeExternalHtmlFailureReason =
  | 'blocked_or_unsupported_url'
  | 'dns_error'
  | 'timeout'
  | 'redirect_error'
  | 'http_error'
  | 'non_html'
  | 'network_error';

export interface FetchSafeExternalHtmlOptions {
  timeoutMs: number;
  maxRedirects?: number;
  maxBytes: number;
  userAgent: string;
  accept?: string;
  allowedContentTypes?: string[];
  stopWhen?: (html: string, finalUrl: string) => boolean;
  verifiedHosts?: Set<string>;
  pendingDnsChecks?: Map<string, Promise<void>>;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  httpsOnly?: boolean;
  allowEmptyContentType?: boolean;
}

export type FetchSafeExternalHtmlResult =
  | {
      ok: true;
      html: string;
      finalUrl: string;
      finalParsed: URL;
      verifiedHosts: Set<string>;
    }
  | {
      ok: false;
      reason: FetchSafeExternalHtmlFailureReason;
      httpStatus?: number;
    };

export type FetchSafeExternalBytesFailureReason =
  | 'blocked_or_unsupported_url'
  | 'dns_error'
  | 'timeout'
  | 'redirect_error'
  | 'http_error'
  | 'invalid_content_type'
  | 'network_error';

export interface FetchSafeExternalBytesOptions {
  timeoutMs: number;
  maxRedirects?: number;
  maxBytes: number;
  userAgent: string;
  accept?: string;
  rangeHeader?: string;
  fallbackOn416?: boolean;
  requiredContentTypePrefix?: string;
  verifiedHosts?: Set<string>;
  pendingDnsChecks?: Map<string, Promise<void>>;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  httpsOnly?: boolean;
}

export type FetchSafeExternalBytesResult =
  | {
      ok: true;
      bytes: Uint8Array;
      status: number;
      contentType: string;
      finalUrl: string;
      finalParsed: URL;
      verifiedHosts: Set<string>;
    }
  | {
      ok: false;
      reason: FetchSafeExternalBytesFailureReason;
      httpStatus?: number;
      contentType?: string;
    };

/** Normalizes a hostname by trimming, lowercasing, and stripping brackets/trailing dots. */
export function normalizeHostname(rawHostname: string): string {
  return rawHostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
}

/** Returns true if the URL uses an implicit or explicit standard HTTP/HTTPS port (80/443). */
export function isStandardHttpPort(parsed: URL): boolean {
  if (!parsed.port) return true;
  if (parsed.protocol === 'http:') return parsed.port === '80';
  if (parsed.protocol === 'https:') return parsed.port === '443';
  return false;
}

/**
 * Validates that a URL uses http/https, has no credentials, targets port 80/443,
 * and has a public non-blocked hostname (blocking private/reserved IPv4 & all IPv6).
 */
export function isAllowedPublicHttpUrl(
  parsed: URL,
  options?: { httpsOnly?: boolean },
): boolean {
  if (options?.httpsOnly) {
    if (parsed.protocol !== 'https:') return false;
  } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (!isStandardHttpPort(parsed)) return false;
  return !isBlockedSsrfHost(parsed.hostname, { blockAllIpv6: true });
}

function isPrivateOrReservedIpv4(
  octets: [number, number, number, number],
): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4, 240.0.0.0/4)
  return false;
}

function parseIpv4Literal(
  host: string,
): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isBlockedNonPublicIpv6(host: string): boolean {
  return (
    host === '::' ||
    host === '::1' ||
    host.startsWith('::') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    /^fe[89abcdef]/i.test(host) ||
    host.startsWith('ff') ||
    host.startsWith('64:ff9b:') ||
    host.startsWith('100::') ||
    host.startsWith('2001:db8:') ||
    /^0+:/.test(host)
  );
}

/**
 * Returns true if the given hostname (after trimming brackets/trailing dots)
 * is a dotted-quad IPv4 literal.
 */
export function isIpv4Literal(rawHostname: string): boolean {
  return parseIpv4Literal(normalizeHostname(rawHostname)) !== null;
}

/**
 * Validates an IP address returned by DNS resolution (`A` or `AAAA` record).
 * Blocks all private, loopback, link-local, ULA, CGNAT, TEST-NET, multicast,
 * and reserved IPv4/IPv6 addresses, while allowing public IPv4 and public IPv6
 * addresses. Malformed or non-IP values fail closed (`true`).
 */
export function isBlockedResolvedIp(rawIp: string): boolean {
  const ip = normalizeHostname(rawIp);
  if (!ip) return true;

  const ipv4 = parseIpv4Literal(ip);
  if (ipv4) {
    return isPrivateOrReservedIpv4(ipv4);
  }

  if (ip.includes(':')) {
    return isBlockedNonPublicIpv6(ip);
  }

  return true;
}

/**
 * Anti-SSRF hostname check: blocks loopback, private, link-local, metadata,
 * reserved IPv4 ranges (CGNAT, TEST-NET, benchmarking, multicast), local/internal
 * suffixes, trailing-dot local hosts, single-label hostnames, numeric IP forms,
 * and IPv6 literals (either all IPv6 when `blockAllIpv6: true`, or non-public
 * IPv6 literals by default).
 */
export function isBlockedSsrfHost(
  rawHostname: string,
  options?: IsBlockedSsrfHostOptions,
): boolean {
  const trimmed = rawHostname.trim().toLowerCase();
  const hasLeadingBracket = trimmed.startsWith('[');
  const host = trimmed.replace(/^\[|\]$/g, '').replace(/\.+$/, '');

  if (!host) return true;

  // Handle IPv6 literals (and malformed bracketed hostnames)
  if (host.includes(':') || hasLeadingBracket) {
    if (options?.blockAllIpv6 || !host.includes(':')) {
      return true;
    }
    return isBlockedNonPublicIpv6(host);
  }

  // Block explicit local/internal hostnames and single-label hosts without a public dot
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain') ||
    host.endsWith('.home.arpa') ||
    !host.includes('.')
  ) {
    return true;
  }

  // Block private/reserved IPv4 literals
  const ipv4 = parseIpv4Literal(host);
  if (ipv4) {
    return isPrivateOrReservedIpv4(ipv4);
  }

  // Reject purely numeric hosts (e.g., decimal/hex integer IP forms if not normalized)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  return false;
}

function decodeNumericCodePoint(code: number): string {
  if (
    !Number.isSafeInteger(code) ||
    code <= 0 ||
    code > 0x10ffff ||
    (code >= 0xd800 && code <= 0xdfff)
  ) {
    return '';
  }
  return String.fromCodePoint(code);
}

/**
 * Decode common named HTML/XML entities (case-insensitive) and numeric
 * decimal/hex character references in a single pass to prevent double unescaping.
 * Out-of-range or surrogate Unicode code points degrade safely to ''.
 */
export function decodeHtmlEntities(
  input: string,
  options?: DecodeHtmlEntitiesOptions,
): string {
  const decoded = input.replace(
    HTML_ENTITY_PATTERN,
    (_match, hex?: string, dec?: string, named?: string) => {
      if (hex !== undefined) {
        return decodeNumericCodePoint(Number.parseInt(hex, 16));
      }
      if (dec !== undefined) {
        return decodeNumericCodePoint(Number.parseInt(dec, 10));
      }
      if (named !== undefined) {
        return NAMED_HTML_ENTITIES[named.toLowerCase()] ?? '';
      }
      return '';
    },
  );

  if (options?.collapseWhitespace) {
    return decoded.replace(/\s+/g, ' ').trim();
  }
  return decoded.trim();
}

/**
 * Parse HTML attributes from a single `<meta ...>` tag into a lowercased
 * key-value map. Supports double-quoted, single-quoted, and unquoted values.
 */
export function parseMetaTagAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of tag.matchAll(META_ATTR_PATTERN)) {
    const name = match[1]?.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (name && !(name in attrs)) {
      attrs[name] = value;
    }
  }
  return attrs;
}

/**
 * Iterate over all `<meta ...>` tags in an HTML string, yielding each tag's
 * parsed attribute map.
 */
export function* iterateMetaTags(
  html: string,
): Generator<Record<string, string>> {
  for (const match of html.matchAll(META_TAG_PATTERN)) {
    yield parseMetaTagAttributes(match[0]);
  }
}

/**
 * Queries DNS-over-HTTPS (`A` or `AAAA` records) from Cloudflare DoH.
 * Wraps JSON parsing in try/catch and throws `DnsResolutionError` on non-OK
 * HTTP responses, malformed JSON, or non-zero DNS `Status`.
 */
export async function queryDohRecords(
  hostname: string,
  recordType: 'A' | 'AAAA',
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<DohAnswerRecord[]> {
  const dohUrl = new URL(DOH_ENDPOINT);
  dohUrl.searchParams.set('name', hostname);
  dohUrl.searchParams.set('type', recordType);

  const res = await fetchImpl(dohUrl.toString(), {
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

async function awaitWithSignal<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  if (signal.aborted) {
    throw signal.reason ?? new Error('External DNS check aborted');
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason ?? new Error('External DNS check aborted'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

/**
 * Resolves `A` and `AAAA` records via trusted DoH for non-IP hostnames and
 * rejects the target with `BlockedExternalHostError` if any CNAME target or
 * resolved IP address is private, loopback, link-local, ULA, or reserved.
 * Fails closed with `DnsResolutionError` when DNS resolution fails or returns
 * no A/AAAA records.
 */
export async function assertPublicDnsHost(
  rawHostname: string,
  signal: AbortSignal,
  verifiedHosts?: Set<string>,
  pendingDnsChecks?: Map<string, Promise<void>>,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const hostname = normalizeHostname(rawHostname);
  if (!hostname || isBlockedSsrfHost(hostname, { blockAllIpv6: true })) {
    throw new BlockedExternalHostError();
  }

  // IPv4 literals are already validated by isBlockedSsrfHost above
  if (isIpv4Literal(hostname)) {
    return;
  }

  if (verifiedHosts?.has(hostname)) {
    return;
  }

  const existingCheck = pendingDnsChecks?.get(hostname);
  if (existingCheck) {
    try {
      await awaitWithSignal(existingCheck, signal);
      return;
    } catch (err) {
      if (
        signal.aborted ||
        err instanceof BlockedExternalHostError ||
        err instanceof DnsResolutionError
      ) {
        throw err;
      }
      // If the in-flight check was aborted by another caller's signal while
      // this caller is still active, fall through and run a fresh check.
    }
  }

  const runCheck = async (): Promise<void> => {
    const [aRecords, aaaaRecords] = await Promise.all([
      queryDohRecords(hostname, 'A', signal, fetchImpl),
      queryDohRecords(hostname, 'AAAA', signal, fetchImpl),
    ]);

    const allRecords = [...aRecords, ...aaaaRecords];
    const resolvedIps: string[] = [];

    for (const record of allRecords) {
      if (typeof record.data !== 'string') continue;
      if (record.type === 5) {
        if (isBlockedSsrfHost(record.data, { blockAllIpv6: true })) {
          throw new BlockedExternalHostError();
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
        throw new BlockedExternalHostError();
      }
    }

    verifiedHosts?.add(hostname);
  };

  if (!pendingDnsChecks) {
    await runCheck();
    return;
  }

  const checkPromise = runCheck();
  pendingDnsChecks.set(hostname, checkPromise);
  try {
    await checkPromise;
  } finally {
    if (pendingDnsChecks.get(hostname) === checkPromise) {
      pendingDnsChecks.delete(hostname);
    }
  }
}

async function readHtmlWithLimit(
  res: Response,
  maxBytes: number,
  signal: AbortSignal,
  onReaderChange: (reader: { cancel: () => Promise<void> } | null) => void,
  finalUrl: string,
  stopWhen?: (html: string, finalUrl: string) => boolean,
): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (signal.aborted) {
      throw new Error('External HTML fetch aborted');
    }
    return text.slice(0, maxBytes);
  }

  onReaderChange(reader);
  try {
    if (signal.aborted) {
      throw new Error('External HTML fetch aborted');
    }
    const decoder = new TextDecoder();
    let html = '';
    let totalBytes = 0;

    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (signal.aborted) {
        throw new Error('External HTML fetch aborted');
      }
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - totalBytes;
      const chunk =
        value.byteLength > remaining ? value.subarray(0, remaining) : value;
      totalBytes += chunk.byteLength;
      html += decoder.decode(chunk, { stream: true });
      if (stopWhen?.(html, finalUrl)) break;
      if (totalBytes >= maxBytes) break;
    }

    html += decoder.decode();
    return html;
  } finally {
    onReaderChange(null);
    void reader.cancel().catch(() => {});
  }
}

function parseUrlOrNull(raw: string | URL, base?: string): URL | null {
  if (raw instanceof URL) return raw;
  try {
    return base ? new URL(raw, base) : new URL(raw);
  } catch {
    return null;
  }
}

/**
 * Fetches an external HTML document with SSRF/DoH protection, manual redirect
 * tracking (default max 3 hops), timeout stream cancellation, and exact byte-capped
 * UTF-8 streaming decode.
 */
export async function fetchSafeExternalHtml(
  initialUrl: string | URL,
  options: FetchSafeExternalHtmlOptions,
): Promise<FetchSafeExternalHtmlResult> {
  const httpsOnly = options.httpsOnly ?? false;
  const allowEmptyContentType = options.allowEmptyContentType ?? false;
  const fetchImpl = options.fetchImpl ?? fetch;
  const externalSignal = options.signal;

  const initialParsed = parseUrlOrNull(initialUrl);
  if (!initialParsed || !isAllowedPublicHttpUrl(initialParsed, { httpsOnly })) {
    return { ok: false, reason: 'blocked_or_unsupported_url' };
  }
  if (externalSignal?.aborted) {
    return { ok: false, reason: 'timeout' };
  }

  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_EXTERNAL_REDIRECTS;
  const accept = options.accept ?? DEFAULT_EXTERNAL_HTML_ACCEPT;
  const allowedContentTypes =
    options.allowedContentTypes ?? DEFAULT_ALLOWED_HTML_CONTENT_TYPES;

  const controller = new AbortController();
  const signal = controller.signal;
  const readerState: {
    activeReader: { cancel: () => Promise<void> } | null;
    responseBody: Response['body'];
  } = { activeReader: null, responseBody: null };

  const cancelActiveStream = () => {
    if (readerState.activeReader) {
      void readerState.activeReader.cancel().catch(() => {});
    } else if (readerState.responseBody && !readerState.responseBody.locked) {
      void readerState.responseBody.cancel().catch(() => {});
    }
  };
  const onExternalAbort = () => {
    controller.abort(
      externalSignal?.reason ?? new Error('External HTML fetch aborted'),
    );
  };
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  signal.addEventListener('abort', cancelActiveStream, { once: true });
  const timeoutId = setTimeout(() => {
    controller.abort(new Error('External HTML fetch timed out'));
  }, options.timeoutMs);

  try {
    let currentParsed = initialParsed;
    let currentUrl = initialParsed.toString();
    const visitedUrls = new Set<string>([currentUrl]);
    const verifiedHosts = options.verifiedHosts ?? new Set<string>();
    const pendingDnsChecks = options.pendingDnsChecks;

    let res: Response | null = null;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      if (!isAllowedPublicHttpUrl(currentParsed, { httpsOnly })) {
        return { ok: false, reason: 'blocked_or_unsupported_url' };
      }

      await assertPublicDnsHost(
        currentParsed.hostname,
        signal,
        verifiedHosts,
        pendingDnsChecks,
        fetchImpl,
      );

      const hopRes = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: { 'User-Agent': options.userAgent, Accept: accept },
      });
      readerState.responseBody = hopRes.body;

      // Defense-in-depth: validate response URL if populated by runtime/mock
      if (hopRes.url) {
        const resUrlParsed = parseUrlOrNull(hopRes.url);
        if (
          !resUrlParsed ||
          !isAllowedPublicHttpUrl(resUrlParsed, { httpsOnly })
        ) {
          await hopRes.body?.cancel().catch(() => {});
          return { ok: false, reason: 'blocked_or_unsupported_url' };
        }
      }

      if (hopRes.status >= 300 && hopRes.status < 400) {
        await hopRes.body?.cancel().catch(() => {});
        readerState.responseBody = null;

        if (hop >= maxRedirects) return { ok: false, reason: 'redirect_error' };
        const location = hopRes.headers.get('location')?.trim();
        if (!location) return { ok: false, reason: 'redirect_error' };

        const nextParsed = parseUrlOrNull(location, currentUrl);
        if (!nextParsed) return { ok: false, reason: 'redirect_error' };
        if (!isAllowedPublicHttpUrl(nextParsed, { httpsOnly })) {
          return { ok: false, reason: 'blocked_or_unsupported_url' };
        }

        const nextUrl = nextParsed.toString();
        if (visitedUrls.has(nextUrl)) {
          return { ok: false, reason: 'redirect_error' };
        }

        visitedUrls.add(nextUrl);
        currentParsed = nextParsed;
        currentUrl = nextUrl;
        continue;
      }

      res = hopRes;
      break;
    }

    if (!res) return { ok: false, reason: 'redirect_error' };

    const finalUrl = res.url || currentUrl;
    const finalParsed = parseUrlOrNull(finalUrl);
    if (!finalParsed || !isAllowedPublicHttpUrl(finalParsed, { httpsOnly })) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, reason: 'blocked_or_unsupported_url' };
    }

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, reason: 'http_error', httpStatus: res.status };
    }

    const contentType = (res.headers.get('content-type') || '')
      .trim()
      .toLowerCase();
    const contentTypeAllowed =
      (allowEmptyContentType && contentType === '') ||
      allowedContentTypes.some((ct) => contentType.includes(ct));
    if (!contentTypeAllowed) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, reason: 'non_html' };
    }

    const html = await readHtmlWithLimit(
      res,
      options.maxBytes,
      signal,
      (reader) => {
        readerState.activeReader = reader;
      },
      finalUrl,
      options.stopWhen,
    );

    return { ok: true, html, finalUrl, finalParsed, verifiedHosts };
  } catch (err) {
    if (signal.aborted) return { ok: false, reason: 'timeout' };
    if (err instanceof BlockedExternalHostError) {
      return { ok: false, reason: 'blocked_or_unsupported_url' };
    }
    if (err instanceof DnsResolutionError) {
      return { ok: false, reason: 'dns_error' };
    }
    return { ok: false, reason: 'network_error' };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
    signal.removeEventListener('abort', cancelActiveStream);
    cancelActiveStream();
  }
}

async function readBytesWithLimit(
  res: Response,
  maxBytes: number,
  signal: AbortSignal,
  onReaderChange: (reader: { cancel: () => Promise<void> } | null) => void,
): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) {
    const ab = await res.arrayBuffer();
    if (signal.aborted) {
      throw new Error('External binary fetch aborted');
    }
    const bytes = new Uint8Array(ab);
    return bytes.byteLength > maxBytes ? bytes.subarray(0, maxBytes) : bytes;
  }

  onReaderChange(reader);
  try {
    if (signal.aborted) {
      throw new Error('External binary fetch aborted');
    }
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (signal.aborted) {
        throw new Error('External binary fetch aborted');
      }
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - totalBytes;
      const slice =
        value.byteLength > remaining ? value.subarray(0, remaining) : value;
      chunks.push(slice);
      totalBytes += slice.byteLength;
      if (totalBytes >= maxBytes) break;
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  } finally {
    onReaderChange(null);
    void reader.cancel().catch(() => {});
  }
}

/**
 * Fetches bounded binary bytes from an external URL with SSRF/DoH protection,
 * manual redirect tracking, optional Range header (with 416 fallback to truncated GET),
 * Content-Type prefix validation, timeout, and exact byte-capped streaming read.
 */
export async function fetchSafeExternalBytes(
  initialUrl: string | URL,
  options: FetchSafeExternalBytesOptions,
): Promise<FetchSafeExternalBytesResult> {
  const httpsOnly = options.httpsOnly ?? true;
  const fetchImpl = options.fetchImpl ?? fetch;
  const externalSignal = options.signal;
  const fallbackOn416 = options.fallbackOn416 ?? true;

  const initialParsed = parseUrlOrNull(initialUrl);
  if (!initialParsed || !isAllowedPublicHttpUrl(initialParsed, { httpsOnly })) {
    return { ok: false, reason: 'blocked_or_unsupported_url' };
  }
  if (externalSignal?.aborted) {
    return { ok: false, reason: 'timeout' };
  }

  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_EXTERNAL_REDIRECTS;
  const accept = options.accept ?? 'image/avif,image/webp,image/*,*/*;q=0.8';

  const controller = new AbortController();
  const signal = controller.signal;
  const readerState: {
    activeReader: { cancel: () => Promise<void> } | null;
    responseBody: Response['body'];
  } = { activeReader: null, responseBody: null };

  const cancelActiveStream = () => {
    if (readerState.activeReader) {
      void readerState.activeReader.cancel().catch(() => {});
    } else if (readerState.responseBody && !readerState.responseBody.locked) {
      void readerState.responseBody.cancel().catch(() => {});
    }
  };
  const onExternalAbort = () => {
    controller.abort(
      externalSignal?.reason ?? new Error('External binary fetch aborted'),
    );
  };
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  signal.addEventListener('abort', cancelActiveStream, { once: true });
  const timeoutId = setTimeout(() => {
    controller.abort(new Error('External binary fetch timed out'));
  }, options.timeoutMs);

  const verifiedHosts = options.verifiedHosts ?? new Set<string>();
  const pendingDnsChecks = options.pendingDnsChecks;

  const executeRequest = async (
    rangeHeader?: string,
  ): Promise<
    | { ok: true; res: Response; finalUrl: string; finalParsed: URL }
    | {
        ok: false;
        reason: FetchSafeExternalBytesFailureReason;
        httpStatus?: number;
      }
  > => {
    let currentParsed = initialParsed;
    let currentUrl = initialParsed.toString();
    const visitedUrls = new Set<string>([currentUrl]);

    const headers: Record<string, string> = {
      'User-Agent': options.userAgent,
      Accept: accept,
    };
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }

    let res: Response | null = null;
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      if (!isAllowedPublicHttpUrl(currentParsed, { httpsOnly })) {
        return { ok: false, reason: 'blocked_or_unsupported_url' };
      }

      await assertPublicDnsHost(
        currentParsed.hostname,
        signal,
        verifiedHosts,
        pendingDnsChecks,
        fetchImpl,
      );

      const hopRes = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers,
      });
      readerState.responseBody = hopRes.body;

      if (hopRes.url) {
        const resUrlParsed = parseUrlOrNull(hopRes.url);
        if (
          !resUrlParsed ||
          !isAllowedPublicHttpUrl(resUrlParsed, { httpsOnly })
        ) {
          await hopRes.body?.cancel().catch(() => {});
          return { ok: false, reason: 'blocked_or_unsupported_url' };
        }
      }

      if (hopRes.status >= 300 && hopRes.status < 400) {
        await hopRes.body?.cancel().catch(() => {});
        readerState.responseBody = null;

        if (hop >= maxRedirects) return { ok: false, reason: 'redirect_error' };
        const location = hopRes.headers.get('location')?.trim();
        if (!location) return { ok: false, reason: 'redirect_error' };

        const nextParsed = parseUrlOrNull(location, currentUrl);
        if (!nextParsed) return { ok: false, reason: 'redirect_error' };
        if (!isAllowedPublicHttpUrl(nextParsed, { httpsOnly })) {
          return { ok: false, reason: 'blocked_or_unsupported_url' };
        }

        const nextUrl = nextParsed.toString();
        if (visitedUrls.has(nextUrl)) {
          return { ok: false, reason: 'redirect_error' };
        }

        visitedUrls.add(nextUrl);
        currentParsed = nextParsed;
        currentUrl = nextUrl;
        continue;
      }

      res = hopRes;
      break;
    }

    if (!res) return { ok: false, reason: 'redirect_error' };

    const finalUrl = res.url || currentUrl;
    const finalParsed = parseUrlOrNull(finalUrl);
    if (!finalParsed || !isAllowedPublicHttpUrl(finalParsed, { httpsOnly })) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, reason: 'blocked_or_unsupported_url' };
    }

    return { ok: true, res, finalUrl, finalParsed };
  };

  try {
    let attempt = await executeRequest(options.rangeHeader);
    if (!attempt.ok) {
      return attempt;
    }

    // If Range request is rejected with 416, degrade once to a capped GET without Range
    if (options.rangeHeader && fallbackOn416 && attempt.res.status === 416) {
      await attempt.res.body?.cancel().catch(() => {});
      readerState.responseBody = null;
      attempt = await executeRequest(undefined);
      if (!attempt.ok) {
        return attempt;
      }
    }

    const { res, finalUrl, finalParsed } = attempt;
    if (res.status !== 200 && res.status !== 206) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, reason: 'http_error', httpStatus: res.status };
    }

    const contentType = (res.headers.get('content-type') || '')
      .trim()
      .toLowerCase();
    if (
      options.requiredContentTypePrefix &&
      !contentType.startsWith(options.requiredContentTypePrefix.toLowerCase())
    ) {
      await res.body?.cancel().catch(() => {});
      return {
        ok: false,
        reason: 'invalid_content_type',
        httpStatus: res.status,
        contentType,
      };
    }

    const bytes = await readBytesWithLimit(
      res,
      options.maxBytes,
      signal,
      (reader) => {
        readerState.activeReader = reader;
      },
    );

    return {
      ok: true,
      bytes,
      status: res.status,
      contentType,
      finalUrl,
      finalParsed,
      verifiedHosts,
    };
  } catch (err) {
    if (signal.aborted) return { ok: false, reason: 'timeout' };
    if (err instanceof BlockedExternalHostError) {
      return { ok: false, reason: 'blocked_or_unsupported_url' };
    }
    if (err instanceof DnsResolutionError) {
      return { ok: false, reason: 'dns_error' };
    }
    return { ok: false, reason: 'network_error' };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
    signal.removeEventListener('abort', cancelActiveStream);
    cancelActiveStream();
  }
}
