export const PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE = 'public-route-preload.json';
export const PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH = `/${PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE}`;
export const MAX_PUBLIC_ROUTE_MODULEPRELOADS = 10;
export const MIN_PUBLIC_ROUTE_PRELOAD_BYTES = 2048;

const PUBLIC_ROUTE_MODULEPRELOAD_HREF_PATTERN =
  /^\/assets\/[A-Za-z0-9._-]+\.js$/;
const COMMUNITY_ENTRY_HREF_PREFIX = '/assets/CommunityPage-';

export interface PublicRoutePreloadManifest {
  community: string[];
}

export interface PublicRouteModulePreloadCandidate {
  href: string;
  bytes: number;
}

export interface SelectPublicRouteModulePreloadOptions {
  minBytes?: number;
  maxCount?: number;
}

export function isValidPublicRouteModulePreloadHref(href: string): boolean {
  return (
    PUBLIC_ROUTE_MODULEPRELOAD_HREF_PATTERN.test(href) && !href.includes('..')
  );
}

export function sanitizePublicRouteModulePreloads(
  raw: unknown,
  maxCount: number = MAX_PUBLIC_ROUTE_MODULEPRELOADS,
): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const limit =
    Number.isSafeInteger(maxCount) && maxCount > 0
      ? Math.min(maxCount, MAX_PUBLIC_ROUTE_MODULEPRELOADS)
      : MAX_PUBLIC_ROUTE_MODULEPRELOADS;

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!isValidPublicRouteModulePreloadHref(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= limit) {
      break;
    }
  }
  return result;
}

export function selectPublicRouteModulePreloadHrefs(
  candidates: readonly PublicRouteModulePreloadCandidate[],
  options: SelectPublicRouteModulePreloadOptions = {},
): string[] {
  const minBytes =
    typeof options.minBytes === 'number' &&
    Number.isFinite(options.minBytes) &&
    options.minBytes >= 0
      ? options.minBytes
      : MIN_PUBLIC_ROUTE_PRELOAD_BYTES;
  const maxCount = options.maxCount ?? MAX_PUBLIC_ROUTE_MODULEPRELOADS;

  const deduped = new Map<string, PublicRouteModulePreloadCandidate>();
  for (const candidate of candidates) {
    if (!candidate || typeof candidate.href !== 'string') continue;
    const href = candidate.href.trim();
    if (!isValidPublicRouteModulePreloadHref(href)) continue;
    const bytes =
      typeof candidate.bytes === 'number' &&
      Number.isFinite(candidate.bytes) &&
      candidate.bytes >= 0
        ? candidate.bytes
        : 0;
    const existing = deduped.get(href);
    if (!existing || bytes > existing.bytes) {
      deduped.set(href, { href, bytes });
    }
  }

  const communityEntries: PublicRouteModulePreloadCandidate[] = [];
  const otherCandidates: PublicRouteModulePreloadCandidate[] = [];

  for (const candidate of deduped.values()) {
    if (candidate.href.startsWith(COMMUNITY_ENTRY_HREF_PREFIX)) {
      communityEntries.push(candidate);
    } else if (candidate.bytes >= minBytes) {
      otherCandidates.push(candidate);
    }
  }

  otherCandidates.sort((a, b) => b.bytes - a.bytes);

  return sanitizePublicRouteModulePreloads(
    [
      ...communityEntries.map((item) => item.href),
      ...otherCandidates.map((item) => item.href),
    ],
    maxCount,
  );
}

export function parsePublicRoutePreloadManifest(raw: unknown): string[] | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.community)) {
    return null;
  }
  return sanitizePublicRouteModulePreloads(record.community);
}

export function buildModulePreloadTagsHtml(
  hrefs: readonly string[] | undefined,
): string {
  const safeHrefs = sanitizePublicRouteModulePreloads(hrefs);
  if (safeHrefs.length === 0) {
    return '';
  }
  return `\n    ${safeHrefs
    .map((href) => `<link rel="modulepreload" crossorigin href="${href}" />`)
    .join('\n    ')}`;
}
