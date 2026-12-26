export const PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE = 'public-route-preload.json';
export const PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH = `/${PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE}`;
export const MAX_PUBLIC_ROUTE_MODULEPRELOADS = 24;

const PUBLIC_ROUTE_MODULEPRELOAD_HREF_PATTERN =
  /^\/assets\/[A-Za-z0-9._-]+\.js$/;

export interface PublicRoutePreloadManifest {
  community: string[];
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
