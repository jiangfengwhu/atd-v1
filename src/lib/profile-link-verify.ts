import {
  isProfileLinkUrlItem,
  type ProfileLink,
  type ProfileLinkVerificationResult,
  type ProfileLinkVerificationSummary,
  type ProfileLinkVerifyFailureCode,
} from '../../shared/profile-links';
import {
  decodeHtmlEntities,
  fetchSafeExternalHtml,
  parseMetaTagAttributes,
} from './external-fetch';

export const PROFILE_LINK_VERIFY_TIMEOUT_MS = 3_000;
export const PROFILE_LINK_VERIFY_MAX_BYTES = 256 * 1024;
export const MAX_PROFILE_LINK_VERIFY_REDIRECTS = 3;

const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
const REL_ME_TAG_PATTERN = /<(?:a|link)\b[^>]*>/gi;

export interface VerifyProfileLinkOptions {
  profileUrl: string;
  timeoutMs?: number;
  now?: Date;
  verifiedHosts?: Set<string>;
  pendingDnsChecks?: Map<string, Promise<void>>;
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
  failureCode?: ProfileLinkVerifyFailureCode;
  httpStatus?: number;
}

export interface VerifyProfileLinksBatchResult {
  links: ProfileLink[];
  verificationResults: ProfileLinkVerificationResult[];
  summary: ProfileLinkVerificationSummary;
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

/**
 * Strips complete HTML comments and excludes any trailing unclosed `<!--`
 * prefix during streaming so a commented-out `rel="me"` tag split across
 * chunks cannot trigger a false-positive early stop.
 */
function stripCommentsForStreamingPrefix(html: string): string {
  const withoutCompleteComments = html.replace(HTML_COMMENT_PATTERN, '');
  const unclosedCommentIdx = withoutCompleteComments.indexOf('<!--');
  if (unclosedCommentIdx !== -1) {
    return withoutCompleteComments.slice(0, unclosedCommentIdx);
  }
  return withoutCompleteComments;
}

/**
 * Verifies a single external profile link by fetching its HTML with SSRF
 * protection (host/IP checks, DoH public DNS checks, manual redirect checks up
 * to 3 hops, 3s timeout, and 256 KiB cap) and checking for a `rel="me"` link
 * pointing back to `options.profileUrl`.
 *
 * Never throws: any network, timeout, SSRF, or parsing failure degrades
 * gracefully to `{ verified: false, failureCode, httpStatus? }` without
 * leaking internal IP addresses or DoH error stacks.
 */
export async function verifyProfileLinkRelMe(
  targetUrl: string,
  options: VerifyProfileLinkOptions,
): Promise<VerifySingleLinkResult> {
  const normalizedExpected = normalizeProfileComparisonUrl(options.profileUrl);
  if (!normalizedExpected) {
    return { verified: false, failureCode: 'blocked_or_unsupported_url' };
  }

  let matchedDuringStream = false;
  const fetchResult = await fetchSafeExternalHtml(targetUrl, {
    timeoutMs: options.timeoutMs ?? PROFILE_LINK_VERIFY_TIMEOUT_MS,
    maxRedirects: MAX_PROFILE_LINK_VERIFY_REDIRECTS,
    maxBytes: PROFILE_LINK_VERIFY_MAX_BYTES,
    userAgent: 'DevCommunityRelMeVerifier/1.0',
    verifiedHosts: options.verifiedHosts,
    pendingDnsChecks: options.pendingDnsChecks,
    stopWhen: (html, finalUrl) => {
      const safePrefix = stripCommentsForStreamingPrefix(html);
      if (htmlContainsRelMeBacklink(safePrefix, finalUrl, normalizedExpected)) {
        matchedDuringStream = true;
        return true;
      }
      return false;
    },
  });

  if (!fetchResult.ok) {
    const failureCode: ProfileLinkVerifyFailureCode =
      fetchResult.reason === 'network_error' ? 'dns_error' : fetchResult.reason;
    return {
      verified: false,
      failureCode,
      ...(typeof fetchResult.httpStatus === 'number'
        ? { httpStatus: fetchResult.httpStatus }
        : {}),
    };
  }

  if (
    matchedDuringStream ||
    htmlContainsRelMeBacklink(
      fetchResult.html,
      fetchResult.finalUrl,
      normalizedExpected,
    )
  ) {
    return {
      verified: true,
      verifiedAt: (options.now ?? new Date()).toISOString(),
    };
  }

  return { verified: false, failureCode: 'missing_rel_me' };
}

/**
 * Concurrently verifies a user's profile links and returns both the clean
 * persisted `ProfileLink[]` list and per-link structured verification results.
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
): Promise<VerifyProfileLinksBatchResult> {
  if (links.length === 0) {
    return {
      links: [],
      verificationResults: [],
      summary: { total: 0, verified: 0, unverified: 0 },
    };
  }

  const existingByUrl = new Map<string, ProfileLink>();
  if (!options.forceReverify && options.existingLinks) {
    for (const existing of options.existingLinks) {
      if (!isProfileLinkUrlItem(existing)) continue;
      existingByUrl.set(existing.url.toLowerCase(), existing);
    }
  }

  const verifiedHosts = new Set<string>();
  const pendingDnsChecks = new Map<string, Promise<void>>();

  const outcomes = await Promise.all(
    links.map(
      async (
        link,
      ): Promise<{
        link: ProfileLink;
        diagnostic: ProfileLinkVerificationResult | null;
      }> => {
        if (!isProfileLinkUrlItem(link)) {
          return {
            link: { label: link.label, url: link.url, type: 'text' },
            diagnostic: null,
          };
        }

        if (!options.forceReverify) {
          const existing = existingByUrl.get(link.url.toLowerCase());
          if (existing) {
            const persisted: ProfileLink = existing.verifiedAt
              ? {
                  label: link.label,
                  url: link.url,
                  verifiedAt: existing.verifiedAt,
                }
              : { label: link.label, url: link.url };
            const diagnostic: ProfileLinkVerificationResult =
              existing.verifiedAt
                ? {
                    url: link.url,
                    verified: true,
                    verifiedAt: existing.verifiedAt,
                    checked: false,
                  }
                : {
                    url: link.url,
                    verified: false,
                    checked: false,
                  };
            return { link: persisted, diagnostic };
          }
        }

        const result = await verifyProfileLinkRelMe(link.url, {
          profileUrl: options.profileUrl,
          timeoutMs: options.timeoutMs,
          now: options.now,
          verifiedHosts,
          pendingDnsChecks,
        });

        if (result.verified && result.verifiedAt) {
          return {
            link: {
              label: link.label,
              url: link.url,
              verifiedAt: result.verifiedAt,
            },
            diagnostic: {
              url: link.url,
              verified: true,
              verifiedAt: result.verifiedAt,
              checked: true,
            },
          };
        }

        return {
          link: { label: link.label, url: link.url },
          diagnostic: {
            url: link.url,
            verified: false,
            checked: true,
            ...(result.failureCode ? { failureCode: result.failureCode } : {}),
            ...(typeof result.httpStatus === 'number'
              ? { httpStatus: result.httpStatus }
              : {}),
          },
        };
      },
    ),
  );

  const persistedLinks = outcomes.map((item) => item.link);
  const verificationResults = outcomes
    .map((item) => item.diagnostic)
    .filter((item): item is ProfileLinkVerificationResult => item !== null);
  const verifiedCount = verificationResults.filter(
    (item) => item.verified,
  ).length;

  return {
    links: persistedLinks,
    verificationResults,
    summary: {
      total: verificationResults.length,
      verified: verifiedCount,
      unverified: verificationResults.length - verifiedCount,
    },
  };
}
