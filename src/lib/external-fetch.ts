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
  const host = rawHostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
  return parseIpv4Literal(host) !== null;
}

/**
 * Validates an IP address returned by DNS resolution (`A` or `AAAA` record).
 * Blocks all private, loopback, link-local, ULA, CGNAT, TEST-NET, multicast,
 * and reserved IPv4/IPv6 addresses, while allowing public IPv4 and public IPv6
 * addresses. Malformed or non-IP values fail closed (`true`).
 */
export function isBlockedResolvedIp(rawIp: string): boolean {
  const ip = rawIp
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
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
