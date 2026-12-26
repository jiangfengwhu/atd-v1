/**
 * Unified client-side SEO <head> synchronization module.
 *
 * Keeps `meta[name="robots"]`, `link[rel="canonical"]`, `link[rel="prev"]`,
 * `link[rel="next"]`, topic RSS, user RSS, post oEmbed, and public profile
 * `link[rel="me"]` tags aligned with server-side SSR output
 * (`src/lib/edge-seo.ts`) across hydration and SPA navigations while
 * preserving the site-wide `/rss.xml` and unrelated static `<link>` tags.
 */

import { type ActiveNav, buildTopicRssHref, NOINDEX_ROBOTS } from './routes';

export const USER_SEO_PAGE_SIZE = 12;

export interface SeoFeedLinkDescriptor {
  href: string;
  title: string;
}

export interface SeoHeadSyncOptions {
  /**
   * Robots meta directive (`meta[name="robots"]`):
   * - `string`: upsert and deduplicate `meta[name="robots"]`
   * - `null`: remove all `meta[name="robots"]`
   * - `undefined`: defer (leave existing SSR robots untouched while async data loads)
   */
  robots?: string | null;
  /**
   * Canonical link href:
   * - `string`: upsert and deduplicate `link[rel="canonical"]`
   * - `null`: remove all `link[rel="canonical"]`
   * - `undefined`: defer (leave existing SSR canonical untouched while async data loads)
   */
  canonicalHref?: string | null;
  /**
   * Previous page link (`link[rel="prev"]`):
   * - `string`: upsert and deduplicate `link[rel="prev"]`
   * - `null`: remove all `link[rel="prev"]`
   * - `undefined`: defer (leave existing SSR prev link untouched while async data loads)
   */
  prevHref?: string | null;
  /**
   * Next page link (`link[rel="next"]`):
   * - `string`: upsert and deduplicate `link[rel="next"]`
   * - `null`: remove all `link[rel="next"]`
   * - `undefined`: defer (leave existing SSR next link untouched while async data loads)
   */
  nextHref?: string | null;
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

export interface SeoMetaElementLike {
  name: string;
  content: string;
  parentNode: unknown;
  getAttribute(name: string): string | null;
  remove(): void;
}

export interface SeoHeadDocumentLike<
  TLink extends SeoLinkElementLike = SeoLinkElementLike,
  TMeta extends SeoMetaElementLike = SeoMetaElementLike,
> {
  head: {
    appendChild(node: TLink | TMeta): unknown;
  };
  querySelectorAll(selector: string): Iterable<unknown>;
  createElement(tagName: 'link'): TLink;
  createElement(tagName: 'meta'): TMeta;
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

function isSeoLinkElementLike(node: unknown): node is SeoLinkElementLike {
  return (
    typeof node === 'object' &&
    node !== null &&
    'rel' in node &&
    typeof node.rel === 'string' &&
    'type' in node &&
    typeof node.type === 'string' &&
    'title' in node &&
    typeof node.title === 'string' &&
    'href' in node &&
    typeof node.href === 'string' &&
    'dataset' in node &&
    typeof node.dataset === 'object' &&
    node.dataset !== null &&
    'getAttribute' in node &&
    typeof node.getAttribute === 'function' &&
    'remove' in node &&
    typeof node.remove === 'function'
  );
}

function isSeoMetaElementLike(node: unknown): node is SeoMetaElementLike {
  return (
    typeof node === 'object' &&
    node !== null &&
    'name' in node &&
    typeof node.name === 'string' &&
    'content' in node &&
    typeof node.content === 'string' &&
    'getAttribute' in node &&
    typeof node.getAttribute === 'function' &&
    'remove' in node &&
    typeof node.remove === 'function'
  );
}

function queryLinks<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  selector: string,
): SeoLinkElementLike[] {
  return Array.from(doc.querySelectorAll(selector)).filter(
    isSeoLinkElementLike,
  );
}

function queryMetas<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  selector: string,
): SeoMetaElementLike[] {
  return Array.from(doc.querySelectorAll(selector)).filter(
    isSeoMetaElementLike,
  );
}

function syncRobotsMeta<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  robots: string | null | undefined,
): void {
  if (robots === undefined) return;
  const existing = queryMetas(doc, 'meta[name="robots"]');
  if (robots === null) {
    for (const meta of existing) {
      meta.remove();
    }
    return;
  }
  let primary: SeoMetaElementLike;
  let created: TMeta | null = null;
  if (existing[0]) {
    primary = existing[0];
  } else {
    created = doc.createElement('meta');
    primary = created;
  }
  if (primary.name !== 'robots') {
    primary.name = 'robots';
  }
  const currentContent = primary.getAttribute('content') ?? primary.content;
  if (currentContent !== robots && primary.content !== robots) {
    primary.content = robots;
  }
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncRelHrefLink<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  rel: 'canonical' | 'prev' | 'next',
  href: string | null | undefined,
): void {
  if (href === undefined) return;
  const existing = queryLinks(doc, `link[rel="${rel}"]`);
  if (href === null) {
    for (const link of existing) {
      link.remove();
    }
    return;
  }
  let primary: SeoLinkElementLike;
  let created: TLink | null = null;
  if (existing[0]) {
    primary = existing[0];
  } else {
    created = doc.createElement('link');
    primary = created;
  }
  if (primary.rel !== rel) {
    primary.rel = rel;
  }
  const currentHref = primary.getAttribute('href') ?? primary.href;
  if (currentHref !== href && primary.href !== href) {
    primary.href = href;
  }
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncRssLink<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  feedKind: 'topic' | 'user',
  matcher: (el: SeoLinkElementLike) => boolean,
  descriptor: SeoFeedLinkDescriptor | null | undefined,
): void {
  if (descriptor === undefined) return;
  const existing = queryLinks(
    doc,
    'link[rel="alternate"][type="application/rss+xml"]',
  ).filter(matcher);

  if (descriptor === null) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }

  let primary: SeoLinkElementLike;
  let created: TLink | null = null;
  if (existing[0]) {
    primary = existing[0];
  } else {
    created = doc.createElement('link');
    primary = created;
  }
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
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncOembedLink<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  descriptor: SeoFeedLinkDescriptor | null | undefined,
): void {
  if (descriptor === undefined) return;
  const existing = queryLinks(
    doc,
    'link[rel="alternate"][type="application/json+oembed"]',
  );

  if (descriptor === null) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }

  let primary: SeoLinkElementLike;
  let created: TLink | null = null;
  if (existing[0]) {
    primary = existing[0];
  } else {
    created = doc.createElement('link');
    primary = created;
  }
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
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncRelMeLinks<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  relMeUrls: readonly string[] | null | undefined,
): void {
  if (relMeUrls === undefined) return;
  const existing = queryLinks(doc, 'link[rel="me"]');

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
    if (!link.parentNode) {
      doc.head.appendChild(link);
    }
  }
}

export interface TopicRssDescriptorOptions {
  activeNav: ActiveNav;
  detailPostId: string | null;
  activeTag: string;
  origin: string;
  siteName: string;
  isFeedPaginationReady: boolean;
  total: number;
  hasNonIndexableFeedFilter: boolean;
}

/**
 * Resolves the 3-state topic RSS discovery link descriptor:
 * - `null`: not on a topic feed, or unfiltered topic loaded with 0 public posts (remove stale link)
 * - `undefined`: topic feed is still loading, or filtered search returned 0 results (preserve SSR/existing link)
 * - `{ href, title }`: topic feed loaded with at least 1 public post (inject/upsert link)
 */
export function resolveTopicRssDescriptor(
  options: TopicRssDescriptorOptions,
): SeoFeedLinkDescriptor | null | undefined {
  const trimmedTag = options.activeTag.trim();
  if (options.activeNav !== 'feed' || options.detailPostId || !trimmedTag) {
    return null;
  }
  if (!options.isFeedPaginationReady) {
    return undefined;
  }
  if (options.total > 0) {
    return {
      href: `${options.origin}${buildTopicRssHref(trimmedTag)}`,
      title: `#${trimmedTag} - ${options.siteName} RSS`,
    };
  }
  return options.hasNonIndexableFeedFilter ? undefined : null;
}

function syncSeoHeadWithDocument<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(options: SeoHeadSyncOptions, doc: SeoHeadDocumentLike<TLink, TMeta>): void {
  syncRobotsMeta(doc, options.robots);
  syncRelHrefLink(doc, 'canonical', options.canonicalHref);
  syncRelHrefLink(doc, 'prev', options.prevHref);
  syncRelHrefLink(doc, 'next', options.nextHref);
  syncRssLink(doc, 'topic', isTopicRssLink, options.topicRss);
  syncRssLink(doc, 'user', isUserRssLink, options.userRss);
  syncOembedLink(doc, options.oembed);
  syncRelMeLinks(doc, options.relMeUrls);
}

export function syncSeoHead(
  options: SeoHeadSyncOptions,
  doc?: SeoHeadDocumentLike<HTMLLinkElement, HTMLMetaElement>,
): void;
export function syncSeoHead<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(options: SeoHeadSyncOptions, doc: SeoHeadDocumentLike<TLink, TMeta>): void;
export function syncSeoHead<
  TLink extends SeoLinkElementLike = HTMLLinkElement,
  TMeta extends SeoMetaElementLike = HTMLMetaElement,
>(options: SeoHeadSyncOptions, doc?: SeoHeadDocumentLike<TLink, TMeta>): void {
  if (doc) {
    syncSeoHeadWithDocument(options, doc);
    return;
  }
  syncSeoHeadWithDocument<HTMLLinkElement, HTMLMetaElement>(options, document);
}

export function clearCommunitySeoHead(
  doc?: SeoHeadDocumentLike<HTMLLinkElement, HTMLMetaElement>,
): void;
export function clearCommunitySeoHead<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(doc: SeoHeadDocumentLike<TLink, TMeta>): void;
export function clearCommunitySeoHead<
  TLink extends SeoLinkElementLike = HTMLLinkElement,
  TMeta extends SeoMetaElementLike = HTMLMetaElement,
>(doc?: SeoHeadDocumentLike<TLink, TMeta>): void {
  const options: SeoHeadSyncOptions = {
    canonicalHref: null,
    prevHref: null,
    nextHref: null,
    topicRss: null,
    userRss: null,
    oembed: null,
    relMeUrls: null,
  };
  if (doc) {
    syncSeoHead(options, doc);
    return;
  }
  syncSeoHead(options);
}

export function syncPrivatePageSeoHead(
  doc?: SeoHeadDocumentLike<HTMLLinkElement, HTMLMetaElement>,
): void;
export function syncPrivatePageSeoHead<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(doc: SeoHeadDocumentLike<TLink, TMeta>): void;
export function syncPrivatePageSeoHead<
  TLink extends SeoLinkElementLike = HTMLLinkElement,
  TMeta extends SeoMetaElementLike = HTMLMetaElement,
>(doc?: SeoHeadDocumentLike<TLink, TMeta>): void {
  const options: SeoHeadSyncOptions = {
    robots: NOINDEX_ROBOTS,
    canonicalHref: null,
    prevHref: null,
    nextHref: null,
    topicRss: null,
    userRss: null,
    oembed: null,
    relMeUrls: null,
  };
  if (doc) {
    syncSeoHead(options, doc);
    return;
  }
  syncSeoHead(options);
}
