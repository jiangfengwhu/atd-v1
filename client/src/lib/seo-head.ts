/**
 * Unified client-side SEO <head> link synchronization module.
 *
 * Keeps `link[rel="canonical"]`, topic RSS, user RSS, post oEmbed, and
 * public profile `link[rel="me"]` tags aligned with server-side SSR output
 * (`src/lib/edge-seo.ts`) across hydration and SPA navigations while
 * preserving the site-wide `/rss.xml` and unrelated static `<link>` tags.
 */

export const USER_SEO_PAGE_SIZE = 12;

export interface SeoFeedLinkDescriptor {
  href: string;
  title: string;
}

export interface SeoHeadSyncOptions {
  /**
   * Canonical link href:
   * - `string`: upsert and deduplicate `link[rel="canonical"]`
   * - `null`: remove all `link[rel="canonical"]`
   * - `undefined`: defer (leave existing SSR canonical untouched while async data loads)
   */
  canonicalHref?: string | null;
  /**
   * Topic RSS feed (`/topics/:tag/rss.xml`):
   * - `{ href, title }`: upsert and deduplicate
   * - `null`: remove all topic RSS links
   * - `undefined`: leave untouched
   */
  topicRss?: SeoFeedLinkDescriptor | null;
  /**
   * User RSS feed (`/users/:id/rss.xml`):
   * - `{ href, title }`: upsert and deduplicate
   * - `null`: remove all user RSS links
   * - `undefined`: leave untouched (e.g. while profile metadata is still loading)
   */
  userRss?: SeoFeedLinkDescriptor | null;
  /**
   * Post oEmbed discovery link (`type="application/json+oembed"`):
   * - `{ href, title }`: upsert and deduplicate
   * - `null`: remove all oEmbed links
   * - `undefined`: leave untouched (e.g. while post metadata is still loading)
   */
  oembed?: SeoFeedLinkDescriptor | null;
  /**
   * Public profile `link[rel="me"]` URLs:
   * - `readonly string[]`: reconcile unique non-empty URLs
   * - `null`: remove all `link[rel="me"]`
   * - `undefined`: leave untouched (e.g. while profile metadata is still loading)
   */
  relMeUrls?: readonly string[] | null;
}

export interface SeoLinkElementLike {
  rel: string;
  type: string;
  title: string;
  href: string;
  dataset: Record<string, string | undefined>;
  parentNode: unknown;
  getAttribute(name: string): string | null;
  remove(): void;
}

export interface SeoHeadDocumentLike {
  head: {
    appendChild(node: SeoLinkElementLike): unknown;
  };
  querySelectorAll(selector: string): Iterable<SeoLinkElementLike>;
  createElement(tagName: 'link'): SeoLinkElementLike;
}

const TOPIC_RSS_PATH_RE = /\/topics\/[^/]+\/rss\.xml$/i;
const USER_RSS_PATH_RE = /\/users\/[^/]+\/rss\.xml$/i;

export function buildPostOembedHref(
  origin: string,
  canonicalUrl: string,
): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return `${normalizedOrigin}/api/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
}

function extractLinkPathname(el: SeoLinkElementLike): string {
  const raw = (el.getAttribute('href') ?? el.href ?? '').trim();
  if (!raw) return '';
  try {
    return new URL(raw, 'https://example.invalid').pathname;
  } catch {
    return raw.split(/[?#]/)[0] ?? '';
  }
}

function isTopicRssLink(el: SeoLinkElementLike): boolean {
  if (el.dataset.rssFeed === 'topic') return true;
  if (el.dataset.rssFeed === 'site' || el.dataset.rssFeed === 'user') {
    return false;
  }
  return TOPIC_RSS_PATH_RE.test(extractLinkPathname(el));
}

function isUserRssLink(el: SeoLinkElementLike): boolean {
  if (el.dataset.rssFeed === 'user') return true;
  if (el.dataset.rssFeed === 'site' || el.dataset.rssFeed === 'topic') {
    return false;
  }
  return USER_RSS_PATH_RE.test(extractLinkPathname(el));
}

function syncCanonicalLink(
  doc: SeoHeadDocumentLike,
  canonicalHref: string | null | undefined,
): void {
  if (canonicalHref === undefined) return;
  const existing = Array.from(doc.querySelectorAll('link[rel="canonical"]'));
  if (canonicalHref === null) {
    for (const link of existing) {
      link.remove();
    }
    return;
  }
  const primary = existing[0] ?? doc.createElement('link');
  if (primary.rel !== 'canonical') {
    primary.rel = 'canonical';
  }
  const currentHref = primary.getAttribute('href') ?? primary.href;
  if (currentHref !== canonicalHref && primary.href !== canonicalHref) {
    primary.href = canonicalHref;
  }
  if (!primary.parentNode) {
    doc.head.appendChild(primary);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncRssLink(
  doc: SeoHeadDocumentLike,
  feedKind: 'topic' | 'user',
  matcher: (el: SeoLinkElementLike) => boolean,
  descriptor: SeoFeedLinkDescriptor | null | undefined,
): void {
  if (descriptor === undefined) return;
  const existing = Array.from(
    doc.querySelectorAll('link[rel="alternate"][type="application/rss+xml"]'),
  ).filter(matcher);

  if (descriptor === null) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }

  const primary = existing[0] ?? doc.createElement('link');
  if (primary.rel !== 'alternate') {
    primary.rel = 'alternate';
  }
  if (primary.type !== 'application/rss+xml') {
    primary.type = 'application/rss+xml';
  }
  if (primary.dataset.rssFeed !== feedKind) {
    primary.dataset.rssFeed = feedKind;
  }
  if (primary.title !== descriptor.title) {
    primary.title = descriptor.title;
  }
  const currentHref = primary.getAttribute('href') ?? primary.href;
  if (currentHref !== descriptor.href && primary.href !== descriptor.href) {
    primary.href = descriptor.href;
  }
  if (!primary.parentNode) {
    doc.head.appendChild(primary);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncOembedLink(
  doc: SeoHeadDocumentLike,
  descriptor: SeoFeedLinkDescriptor | null | undefined,
): void {
  if (descriptor === undefined) return;
  const existing = Array.from(
    doc.querySelectorAll(
      'link[rel="alternate"][type="application/json+oembed"]',
    ),
  );

  if (descriptor === null) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }

  const primary = existing[0] ?? doc.createElement('link');
  if (primary.rel !== 'alternate') {
    primary.rel = 'alternate';
  }
  if (primary.type !== 'application/json+oembed') {
    primary.type = 'application/json+oembed';
  }
  if (primary.title !== descriptor.title) {
    primary.title = descriptor.title;
  }
  const currentHref = primary.getAttribute('href') ?? primary.href;
  if (currentHref !== descriptor.href && primary.href !== descriptor.href) {
    primary.href = descriptor.href;
  }
  if (!primary.parentNode) {
    doc.head.appendChild(primary);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncRelMeLinks(
  doc: SeoHeadDocumentLike,
  relMeUrls: readonly string[] | null | undefined,
): void {
  if (relMeUrls === undefined) return;
  const existing = Array.from(doc.querySelectorAll('link[rel="me"]'));

  if (relMeUrls === null || relMeUrls.length === 0) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }

  const desiredUrls: string[] = [];
  const seen = new Set<string>();
  for (const raw of relMeUrls) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    desiredUrls.push(trimmed);
  }

  if (desiredUrls.length === 0) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }

  const keptByHref = new Map<string, SeoLinkElementLike>();
  for (const el of existing) {
    const rawHref = (el.getAttribute('href') ?? el.href ?? '').trim();
    if (rawHref && seen.has(rawHref) && !keptByHref.has(rawHref)) {
      keptByHref.set(rawHref, el);
    } else {
      el.remove();
    }
  }

  for (const url of desiredUrls) {
    if (keptByHref.has(url)) continue;
    const link = doc.createElement('link');
    link.rel = 'me';
    link.href = url;
    doc.head.appendChild(link);
  }
}

export function syncSeoHead(
  options: SeoHeadSyncOptions,
  doc: SeoHeadDocumentLike = document as unknown as SeoHeadDocumentLike,
): void {
  syncCanonicalLink(doc, options.canonicalHref);
  syncRssLink(doc, 'topic', isTopicRssLink, options.topicRss);
  syncRssLink(doc, 'user', isUserRssLink, options.userRss);
  syncOembedLink(doc, options.oembed);
  syncRelMeLinks(doc, options.relMeUrls);
}
