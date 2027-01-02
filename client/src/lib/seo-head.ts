/**
 * Unified client-side SEO <head> synchronization module.
 *
 * Keeps `meta[name="robots"]`, `meta[name="description"]`,
 * `meta[name="twitter:*"]`, `meta[property="og:type"]`,
 * `meta[property="og:title"]`, `meta[property="og:description"]`,
 * `meta[property="og:url"]`, `meta[property="og:image*"]`,
 * `meta[property="article:published_time"]`,
 * `meta[property="article:modified_time"]`, `link[rel="canonical"]`,
 * `link[rel="prev"]`, `link[rel="next"]`, topic RSS, user RSS, post oEmbed,
 * and public profile `link[rel="me"]` tags aligned with server-side SSR output
 * (`src/lib/edge-seo.ts`) across hydration and SPA navigations, and clears
 * stale SSR `<script type="application/ld+json">` nodes on cross-route SPA
 * transitions while preserving the site-wide `og:site_name`, `og:locale`,
 * `/rss.xml`, and static `<link>` tags.
 */

import {
  getPostSelfLabelDefinition,
  normalizePostSelfLabels,
  type PostSelfLabel,
  parsePostSelfLabelsJson,
} from '../../../shared/display-preferences';
import { extractPostHeadline } from '../../../shared/post-headline';
import type { PostVisibility } from './apiTypes';
import { type ActiveNav, buildTopicRssHref, NOINDEX_ROBOTS } from './routes';

export const USER_SEO_PAGE_SIZE = 12;
export const CLIENT_SENSITIVE_CONTENT_NOTICE = '内容提示：敏感内容';

export interface ClientPostContentProtectionInput {
  contentWarning?: string | null;
  selfLabels?: readonly PostSelfLabel[] | string | null;
  isSensitive?: boolean | number | null;
}

export interface ClientPostContentProtection {
  hasContentWarning: boolean;
  contentWarning: string;
  selfLabels: PostSelfLabel[];
  hasSelfLabels: boolean;
  isSensitive: boolean;
  isProtected: boolean;
  noticeText: string;
}

export interface DetailPostMeta {
  postId: string;
  title: string | null;
  description?: string | null;
  notFound: boolean;
  restrictedForLoggedOut?: boolean;
  visibility?: PostVisibility;
  authorNoindex?: boolean;
  hasContentProtection?: boolean;
  contentWarning?: string | null;
  selfLabels?: readonly PostSelfLabel[] | string | null;
  isSensitive?: boolean | number | null;
}

export interface DetailPostMetaSource extends ClientPostContentProtectionInput {
  id?: string;
  content: string;
  visibility?: PostVisibility;
  author: {
    nickname: string;
    noindex?: boolean;
  };
}

export function resolveClientPostContentProtection(
  input?: ClientPostContentProtectionInput | null,
): ClientPostContentProtection {
  const contentWarning = (input?.contentWarning ?? '').trim();
  const hasContentWarning = contentWarning.length > 0;
  const selfLabels =
    typeof input?.selfLabels === 'string'
      ? parsePostSelfLabelsJson(input.selfLabels)
      : normalizePostSelfLabels(input?.selfLabels);
  const hasSelfLabels = selfLabels.length > 0;
  const isSensitive = Boolean(input?.isSensitive);
  const isProtected = hasContentWarning || hasSelfLabels || isSensitive;
  let noticeText = '';
  if (hasContentWarning) {
    noticeText = `内容警告：${contentWarning}`;
  } else if (hasSelfLabels) {
    const labelsText = selfLabels
      .map((label) => getPostSelfLabelDefinition(label).label)
      .join('、');
    noticeText = `内容提示：${labelsText}`;
  } else if (isSensitive) {
    noticeText = CLIENT_SENSITIVE_CONTENT_NOTICE;
  }

  return {
    hasContentWarning,
    contentWarning,
    selfLabels,
    hasSelfLabels,
    isSensitive,
    isProtected,
    noticeText,
  };
}

export function buildDetailPostMeta(
  post: DetailPostMetaSource | null | undefined,
  options: {
    postId: string;
    notFound?: boolean;
    restrictedForLoggedOut?: boolean;
  },
): DetailPostMeta {
  if (!post) {
    return {
      postId: options.postId,
      title: null,
      description: null,
      notFound: Boolean(options.notFound),
      restrictedForLoggedOut: Boolean(options.restrictedForLoggedOut),
      hasContentProtection: false,
    };
  }
  const protection = resolveClientPostContentProtection(post);
  const headlineSource = protection.isProtected
    ? protection.noticeText
    : post.content;
  const descriptionSource = protection.isProtected
    ? protection.noticeText
    : post.content;
  return {
    postId: options.postId,
    title: `${extractPostHeadline(headlineSource, 60)} - ${post.author.nickname}`,
    description: descriptionSource,
    notFound: Boolean(options.notFound),
    restrictedForLoggedOut: Boolean(options.restrictedForLoggedOut),
    visibility: post.visibility,
    authorNoindex: Boolean(post.author?.noindex),
    hasContentProtection: protection.isProtected,
  };
}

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
   * Meta description (`meta[name="description"]`):
   * - `string`: upsert and deduplicate `meta[name="description"]`
   * - `null`: remove all `meta[name="description"]`
   * - `undefined`: defer (leave existing SSR description untouched while async data loads)
   */
  description?: string | null;
  /**
   * Open Graph title (`meta[property="og:title"]`):
   * - `string`: upsert and deduplicate `meta[property="og:title"]`
   * - `null`: remove all `meta[property="og:title"]`
   * - `undefined`: defer (leave existing SSR og:title untouched while async data loads)
   */
  ogTitle?: string | null;
  /**
   * Open Graph description (`meta[property="og:description"]`):
   * - `string`: upsert and deduplicate `meta[property="og:description"]`
   * - `null`: remove all `meta[property="og:description"]`
   * - `undefined`: defer (leave existing SSR og:description untouched while async data loads)
   */
  ogDescription?: string | null;
  /**
   * Open Graph type (`meta[property="og:type"]`):
   * - `string`: upsert and deduplicate `meta[property="og:type"]`
   * - `null`: remove all `meta[property="og:type"]`
   * - `undefined`: defer (leave existing SSR og:type untouched while async data loads)
   */
  ogType?: string | null;
  /**
   * Open Graph URL (`meta[property="og:url"]`):
   * - `string`: upsert and deduplicate `meta[property="og:url"]`
   * - `null`: remove all `meta[property="og:url"]`
   * - `undefined`: defer (leave existing SSR og:url untouched while async data loads)
   */
  ogUrl?: string | null;
  /**
   * Open Graph image (`meta[property="og:image"]`):
   * - `string`: upsert and deduplicate `meta[property="og:image"]`
   * - `null`: remove all `meta[property="og:image"]`
   * - `undefined`: defer (preserve initial SSR og:image during hydration)
   */
  ogImage?: string | null;
  /**
   * Open Graph image width (`meta[property="og:image:width"]`):
   * - `string`: upsert and deduplicate `meta[property="og:image:width"]`
   * - `null`: remove all `meta[property="og:image:width"]`
   * - `undefined`: defer (preserve initial SSR og:image:width during hydration)
   */
  ogImageWidth?: string | null;
  /**
   * Open Graph image height (`meta[property="og:image:height"]`):
   * - `string`: upsert and deduplicate `meta[property="og:image:height"]`
   * - `null`: remove all `meta[property="og:image:height"]`
   * - `undefined`: defer (preserve initial SSR og:image:height during hydration)
   */
  ogImageHeight?: string | null;
  /**
   * Open Graph image alt (`meta[property="og:image:alt"]`):
   * - `string`: upsert and deduplicate `meta[property="og:image:alt"]`
   * - `null`: remove all `meta[property="og:image:alt"]`
   * - `undefined`: defer (preserve initial SSR og:image:alt during hydration)
   */
  ogImageAlt?: string | null;
  /**
   * Article published time (`meta[property="article:published_time"]`):
   * - `string`: upsert and deduplicate `meta[property="article:published_time"]`
   * - `null`: remove all `meta[property="article:published_time"]`
   * - `undefined`: defer (preserve initial SSR article:published_time during hydration)
   */
  articlePublishedTime?: string | null;
  /**
   * Article modified time (`meta[property="article:modified_time"]`):
   * - `string`: upsert and deduplicate `meta[property="article:modified_time"]`
   * - `null`: remove all `meta[property="article:modified_time"]`
   * - `undefined`: defer (preserve initial SSR article:modified_time during hydration)
   */
  articleModifiedTime?: string | null;
  /**
   * Twitter card type (`meta[name="twitter:card"]`):
   * - `string`: upsert and deduplicate `meta[name="twitter:card"]`
   * - `null`: remove all `meta[name="twitter:card"]`
   * - `undefined`: defer (preserve initial SSR twitter:card during hydration)
   */
  twitterCard?: string | null;
  /**
   * Twitter title (`meta[name="twitter:title"]`):
   * - `string`: upsert and deduplicate `meta[name="twitter:title"]`
   * - `null`: remove all `meta[name="twitter:title"]`
   * - `undefined`: defer (leave existing SSR twitter:title untouched while async data loads)
   */
  twitterTitle?: string | null;
  /**
   * Twitter description (`meta[name="twitter:description"]`):
   * - `string`: upsert and deduplicate `meta[name="twitter:description"]`
   * - `null`: remove all `meta[name="twitter:description"]`
   * - `undefined`: defer (leave existing SSR twitter:description untouched while async data loads)
   */
  twitterDescription?: string | null;
  /**
   * Twitter image (`meta[name="twitter:image"]`):
   * - `string`: upsert and deduplicate `meta[name="twitter:image"]`
   * - `null`: remove all `meta[name="twitter:image"]`
   * - `undefined`: defer (preserve initial SSR twitter:image during hydration)
   */
  twitterImage?: string | null;
  /**
   * Twitter image alt (`meta[name="twitter:image:alt"]`):
   * - `string`: upsert and deduplicate `meta[name="twitter:image:alt"]`
   * - `null`: remove all `meta[name="twitter:image:alt"]`
   * - `undefined`: defer (preserve initial SSR twitter:image:alt during hydration)
   */
  twitterImageAlt?: string | null;
  /**
   * Stale structured data cleanup (`script[type="application/ld+json"]`):
   * - `true`: remove all existing JSON-LD script elements (e.g. after cross-route SPA navigation)
   * - `false` / `undefined`: preserve initial SSR JSON-LD scripts
   */
  clearJsonLd?: boolean;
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
  setAttribute?(name: string, value: string): void;
  remove(): void;
}

export interface SeoRemovableElementLike {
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

function isSeoRemovableElementLike(
  node: unknown,
): node is SeoRemovableElementLike {
  return (
    typeof node === 'object' &&
    node !== null &&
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

function syncSingletonHeadElement<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
  TElement extends SeoLinkElementLike | SeoMetaElementLike,
  TCreated extends TElement & (TLink | TMeta),
  TValue,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  value: TValue | null | undefined,
  queryExisting: () => TElement[],
  createElement: () => TCreated,
  syncElement: (el: TElement, value: TValue) => void,
): void {
  if (value === undefined) return;
  const existing = queryExisting();
  if (value === null) {
    for (const stale of existing) {
      stale.remove();
    }
    return;
  }
  let primary: TElement;
  let created: TCreated | null = null;
  if (existing[0]) {
    primary = existing[0];
  } else {
    created = createElement();
    primary = created;
  }
  syncElement(primary, value);
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function setMetaContentIfChanged(
  el: SeoMetaElementLike,
  content: string,
): void {
  const currentContent = el.getAttribute('content') ?? el.content;
  if (currentContent !== content && el.content !== content) {
    el.content = content;
  }
}

function setLinkHrefIfChanged(el: SeoLinkElementLike, href: string): void {
  const currentHref = el.getAttribute('href') ?? el.href;
  if (currentHref !== href && el.href !== href) {
    el.href = href;
  }
}

type SeoMetaName =
  | 'robots'
  | 'description'
  | 'twitter:card'
  | 'twitter:title'
  | 'twitter:description'
  | 'twitter:image'
  | 'twitter:image:alt';

type SeoMetaProperty =
  | 'og:type'
  | 'og:title'
  | 'og:description'
  | 'og:url'
  | 'og:image'
  | 'og:image:width'
  | 'og:image:height'
  | 'og:image:alt'
  | 'article:published_time'
  | 'article:modified_time';

function syncNameMeta<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  name: SeoMetaName,
  content: string | null | undefined,
): void {
  syncSingletonHeadElement(
    doc,
    content,
    () => queryMetas(doc, `meta[name="${name}"]`),
    () => doc.createElement('meta'),
    (primary, nextContent) => {
      if (primary.name !== name) {
        primary.name = name;
      }
      setMetaContentIfChanged(primary, nextContent);
    },
  );
}

function syncPropertyMeta<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  property: SeoMetaProperty,
  content: string | null | undefined,
): void {
  syncSingletonHeadElement(
    doc,
    content,
    () => queryMetas(doc, `meta[property="${property}"]`),
    () => doc.createElement('meta'),
    (primary, nextContent) => {
      if (primary.getAttribute('property') !== property) {
        primary.setAttribute?.('property', property);
      }
      setMetaContentIfChanged(primary, nextContent);
    },
  );
}

function clearJsonLdScripts<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  clearJsonLd: boolean | undefined,
): void {
  if (!clearJsonLd) return;
  const scripts = Array.from(
    doc.querySelectorAll('script[type="application/ld+json"]'),
  ).filter(isSeoRemovableElementLike);
  for (const script of scripts) {
    script.remove();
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
  syncSingletonHeadElement(
    doc,
    href,
    () => queryLinks(doc, `link[rel="${rel}"]`),
    () => doc.createElement('link'),
    (primary, nextHref) => {
      if (primary.rel !== rel) {
        primary.rel = rel;
      }
      setLinkHrefIfChanged(primary, nextHref);
    },
  );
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
  syncSingletonHeadElement(
    doc,
    descriptor,
    () =>
      queryLinks(
        doc,
        'link[rel="alternate"][type="application/rss+xml"]',
      ).filter(matcher),
    () => doc.createElement('link'),
    (primary, nextDescriptor) => {
      if (primary.rel !== 'alternate') {
        primary.rel = 'alternate';
      }
      if (primary.type !== 'application/rss+xml') {
        primary.type = 'application/rss+xml';
      }
      if (primary.dataset.rssFeed !== feedKind) {
        primary.dataset.rssFeed = feedKind;
      }
      if (primary.title !== nextDescriptor.title) {
        primary.title = nextDescriptor.title;
      }
      setLinkHrefIfChanged(primary, nextDescriptor.href);
    },
  );
}

function syncOembedLink<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  descriptor: SeoFeedLinkDescriptor | null | undefined,
): void {
  syncSingletonHeadElement(
    doc,
    descriptor,
    () =>
      queryLinks(doc, 'link[rel="alternate"][type="application/json+oembed"]'),
    () => doc.createElement('link'),
    (primary, nextDescriptor) => {
      if (primary.rel !== 'alternate') {
        primary.rel = 'alternate';
      }
      if (primary.type !== 'application/json+oembed') {
        primary.type = 'application/json+oembed';
      }
      if (primary.title !== nextDescriptor.title) {
        primary.title = nextDescriptor.title;
      }
      setLinkHrefIfChanged(primary, nextDescriptor.href);
    },
  );
}

function isSafeHttpRelMeUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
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
    if (!trimmed || !isSafeHttpRelMeUrl(trimmed) || seen.has(trimmed)) continue;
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

export function truncateSeoText(text: string, maxLength = 160): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(1, maxLength - 3)).trimEnd()}...`;
}

export interface CommunitySeoDescriptionOptions {
  activeNav: ActiveNav;
  siteName: string;
  activeTag: string;
  detailPostMeta?: {
    description?: string | null;
    notFound: boolean;
    restrictedForLoggedOut?: boolean;
    hasContentProtection?: boolean;
    contentWarning?: string | null;
    selfLabels?: readonly PostSelfLabel[] | string | null;
    isSensitive?: boolean | number | null;
  } | null;
  fallbackPostContent?: string | null;
  fallbackPostProtection?: ClientPostContentProtectionInput | null;
  viewingProfileMeta?: {
    nickname: string | null;
    bio?: string;
    postsCount?: number;
    followersCount?: number;
    isPrivate?: boolean;
    notFound: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
  fallbackProfileNickname?: string | null;
  fallbackProfileBio?: string | null;
  starterPackMeta?: {
    title?: string;
    description?: string;
    creatorNickname?: string;
    membersCount?: number;
    notFound?: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
  curatedListMeta?: {
    name?: string;
    description?: string;
    creatorNickname?: string;
    membersCount?: number;
    subscribersCount?: number;
    notFound?: boolean;
    restrictedForLoggedOut?: boolean;
  } | null;
}

/**
 * Resolves the 3-state `meta[name="description"]` content for CommunityPage routes:
 * - `string`: set/update description for the active route
 * - `null`: remove stale public description on personal/private routes
 * - `undefined`: defer while async route metadata is still loading
 */
export function resolveCommunitySeoDescription(
  options: CommunitySeoDescriptionOptions,
): string | null | undefined {
  const {
    activeNav,
    siteName,
    activeTag,
    detailPostMeta,
    fallbackPostContent,
    viewingProfileMeta,
    fallbackProfileNickname,
    fallbackProfileBio,
    starterPackMeta,
    curatedListMeta,
  } = options;

  if (activeNav === 'post') {
    if (detailPostMeta?.restrictedForLoggedOut) {
      return `该动态作者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看完整内容。`;
    }
    if (detailPostMeta?.notFound) {
      return '您访问的动态不存在或已被删除。';
    }
    const detailProtection = detailPostMeta
      ? resolveClientPostContentProtection(detailPostMeta)
      : null;
    if (detailProtection?.isProtected) {
      return truncateSeoText(detailProtection.noticeText, 160);
    }
    if (
      detailPostMeta?.description !== undefined &&
      detailPostMeta.description !== null
    ) {
      const preview = truncateSeoText(detailPostMeta.description, 160);
      return preview || `${siteName} 社区动态详情。`;
    }
    const fallbackProtection = options.fallbackPostProtection
      ? resolveClientPostContentProtection(options.fallbackPostProtection)
      : null;
    if (fallbackProtection?.isProtected) {
      return truncateSeoText(fallbackProtection.noticeText, 160);
    }
    const raw = fallbackPostContent ?? null;
    if (raw === null) return undefined;
    const preview = truncateSeoText(raw, 160);
    return preview || `${siteName} 社区动态详情。`;
  }

  if (activeNav === 'profile') {
    if (viewingProfileMeta?.restrictedForLoggedOut) {
      return `该用户已设置对未登录访客隐藏主页与动态，请登录 ${siteName} 后查看。`;
    }
    if (viewingProfileMeta?.notFound) {
      return '您访问的用户不存在或已被删除。';
    }
    if (viewingProfileMeta?.nickname) {
      const bio = truncateSeoText(viewingProfileMeta.bio ?? '', 160);
      if (bio) return bio;
      if (viewingProfileMeta.isPrivate) {
        return `${viewingProfileMeta.nickname}在${siteName}的个人主页。`;
      }
      const statsParts: string[] = [];
      if (typeof viewingProfileMeta.postsCount === 'number') {
        statsParts.push(`共发布 ${viewingProfileMeta.postsCount} 条动态`);
      }
      if (typeof viewingProfileMeta.followersCount === 'number') {
        statsParts.push(`拥有 ${viewingProfileMeta.followersCount} 位关注者`);
      }
      return statsParts.length > 0
        ? `${viewingProfileMeta.nickname}在${siteName}的个人主页，${statsParts.join('，')}。`
        : `${viewingProfileMeta.nickname}在${siteName}的个人主页。`;
    }
    if (fallbackProfileNickname) {
      const bio = truncateSeoText(fallbackProfileBio ?? '', 160);
      return bio || `${fallbackProfileNickname}在${siteName}的个人主页。`;
    }
    return undefined;
  }

  if (activeNav === 'starter_pack') {
    if (starterPackMeta?.restrictedForLoggedOut) {
      return `该关注包创建者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看。`;
    }
    if (starterPackMeta?.notFound) {
      return '您访问的关注包不存在或已被删除。';
    }
    if (!starterPackMeta?.title) return undefined;
    const creator = starterPackMeta.creatorNickname?.trim() || '社区创作者';
    const membersCount = starterPackMeta.membersCount ?? 0;
    const rawDescription = starterPackMeta.description?.trim()
      ? `${starterPackMeta.description.trim()}（由 ${creator} 推荐，共 ${membersCount} 位创作者）`
      : `由 ${creator} 整理的推荐关注包，包含 ${membersCount} 位值得关注的创作者，支持一键全部关注。`;
    return truncateSeoText(rawDescription, 160);
  }

  if (activeNav === 'curated_list') {
    if (curatedListMeta?.restrictedForLoggedOut) {
      return `该列表创建者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看。`;
    }
    if (curatedListMeta?.notFound) {
      return '您访问的策展列表不存在或已被删除。';
    }
    if (!curatedListMeta?.name) return undefined;
    const creator = curatedListMeta.creatorNickname?.trim() || '社区创作者';
    const membersCount = curatedListMeta.membersCount ?? 0;
    const subscribersPart =
      typeof curatedListMeta.subscribersCount === 'number'
        ? ` · ${curatedListMeta.subscribersCount} 人订阅`
        : '';
    const rawDescription = curatedListMeta.description?.trim()
      ? `${curatedListMeta.description.trim()}（由 ${creator} 策展 · ${membersCount} 位成员${subscribersPart}）`
      : `由 ${creator} 策展的创作者列表，包含 ${membersCount} 位成员${subscribersPart}。`;
    return truncateSeoText(rawDescription, 160);
  }

  if (activeNav === 'topics') {
    return `浏览 ${siteName} 热门技术话题与分类目录，发现更多开发者讨论与精选动态。`;
  }

  if (activeNav === 'starter_packs') {
    return `发现 ${siteName} 社区推荐关注包，一键关注各领域优质开发者与创作者。`;
  }

  if (activeNav === 'moderation_list') {
    return `${siteName} 公开治理名单详情页。`;
  }

  if (activeNav === 'not_found') {
    return '您访问的页面不存在或已被删除。';
  }

  if (
    activeNav === 'search' ||
    activeNav === 'bookmarks' ||
    activeNav === 'notifications' ||
    activeNav === 'messages'
  ) {
    return null;
  }

  const trimmedTag = activeTag.trim();
  if (trimmedTag) {
    return `在 ${siteName} 浏览 #${trimmedTag} 话题下的最新开发者讨论与技术动态。`;
  }

  return `${siteName} - 面向开发者的技术交流、实践心得与动态分享社区。`;
}

export interface CommunitySeoRouteKeyOptions {
  activeNav: ActiveNav;
  detailPostId: string | null;
  viewingUserId: string | null;
  viewingStarterPackId: string | null;
  viewingCuratedListId: string | null;
  activeTag: string;
  activeListId: string;
  activeQuery: string;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  sort: string;
  page: number;
  topicsPage: number;
  starterPacksPage: number;
  profilePage: number;
  profileHasFilterQuery: boolean;
}

/**
 * Builds a stable logical route key for detecting cross-route SPA navigation
 * away from the initial SSR landing page (used to gate JSON-LD cleanup).
 */
export function buildCommunitySeoRouteKey(
  options: CommunitySeoRouteKeyOptions,
): string {
  switch (options.activeNav) {
    case 'post':
      return `post:${options.detailPostId ?? ''}`;
    case 'profile':
      return `profile:${options.viewingUserId ?? 'me'}:${options.profilePage}:${options.profileHasFilterQuery ? '1' : '0'}`;
    case 'starter_pack':
      return `starter_pack:${options.viewingStarterPackId ?? ''}`;
    case 'curated_list':
      return `curated_list:${options.viewingCuratedListId ?? ''}`;
    case 'topics':
      return `topics:${options.topicsPage}`;
    case 'starter_packs':
      return `starter_packs:${options.starterPacksPage}`;
    case 'feed': {
      const baseParts = [
        'feed',
        options.activeTag.trim(),
        options.activeListId.trim(),
        options.activeQuery.trim(),
        options.authorFilter.trim(),
        options.sinceFilter.trim(),
        options.untilFilter.trim(),
        options.langFilter.trim(),
        options.sort,
        String(options.page),
      ];
      const extraHas = (options.hasFilter ?? '').trim();
      const extraExclude = (options.excludeFilter ?? '').trim();
      const extraMentions = (options.mentionsFilter ?? '').trim();
      const extraDomain = (options.domainFilter ?? '').trim();
      if (extraHas || extraExclude || extraMentions || extraDomain) {
        baseParts.push(extraHas, extraExclude, extraMentions, extraDomain);
      }
      return baseParts.join(':');
    }
    default:
      return options.activeNav;
  }
}

/**
 * Resolves the Open Graph `og:type` for canonical CommunityPage routes,
 * matching server-side SSR output in `src/lib/edge-seo.ts`.
 */
export function resolveCommunityOgType(
  activeNav: ActiveNav,
): 'article' | 'profile' | 'website' {
  if (activeNav === 'post') return 'article';
  if (activeNav === 'profile') return 'profile';
  return 'website';
}

function syncSeoHeadWithDocument<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(options: SeoHeadSyncOptions, doc: SeoHeadDocumentLike<TLink, TMeta>): void {
  syncNameMeta(doc, 'robots', options.robots);
  syncNameMeta(doc, 'description', options.description);
  syncPropertyMeta(doc, 'og:type', options.ogType);
  syncPropertyMeta(doc, 'og:title', options.ogTitle);
  syncPropertyMeta(doc, 'og:description', options.ogDescription);
  syncPropertyMeta(doc, 'og:url', options.ogUrl);
  syncPropertyMeta(doc, 'og:image', options.ogImage);
  syncPropertyMeta(doc, 'og:image:width', options.ogImageWidth);
  syncPropertyMeta(doc, 'og:image:height', options.ogImageHeight);
  syncPropertyMeta(doc, 'og:image:alt', options.ogImageAlt);
  syncPropertyMeta(doc, 'article:published_time', options.articlePublishedTime);
  syncPropertyMeta(doc, 'article:modified_time', options.articleModifiedTime);
  syncNameMeta(doc, 'twitter:card', options.twitterCard);
  syncNameMeta(doc, 'twitter:title', options.twitterTitle);
  syncNameMeta(doc, 'twitter:description', options.twitterDescription);
  syncNameMeta(doc, 'twitter:image', options.twitterImage);
  syncNameMeta(doc, 'twitter:image:alt', options.twitterImageAlt);
  syncRelHrefLink(doc, 'canonical', options.canonicalHref);
  syncRelHrefLink(doc, 'prev', options.prevHref);
  syncRelHrefLink(doc, 'next', options.nextHref);
  syncRssLink(doc, 'topic', isTopicRssLink, options.topicRss);
  syncRssLink(doc, 'user', isUserRssLink, options.userRss);
  syncOembedLink(doc, options.oembed);
  syncRelMeLinks(doc, options.relMeUrls);
  clearJsonLdScripts(doc, options.clearJsonLd);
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

const COMMUNITY_SEO_RESET_OPTIONS: Readonly<SeoHeadSyncOptions> = {
  description: null,
  ogType: null,
  ogTitle: null,
  ogDescription: null,
  ogUrl: null,
  ogImage: null,
  ogImageWidth: null,
  ogImageHeight: null,
  ogImageAlt: null,
  articlePublishedTime: null,
  articleModifiedTime: null,
  twitterCard: null,
  twitterTitle: null,
  twitterDescription: null,
  twitterImage: null,
  twitterImageAlt: null,
  canonicalHref: null,
  prevHref: null,
  nextHref: null,
  topicRss: null,
  userRss: null,
  oembed: null,
  relMeUrls: null,
  clearJsonLd: true,
};

const PRIVATE_PAGE_SEO_RESET_OPTIONS: Readonly<SeoHeadSyncOptions> = {
  ...COMMUNITY_SEO_RESET_OPTIONS,
  robots: NOINDEX_ROBOTS,
};

function dispatchSeoHeadSync<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  options: Readonly<SeoHeadSyncOptions>,
  doc?: SeoHeadDocumentLike<TLink, TMeta>,
): void {
  if (doc) {
    syncSeoHead(options, doc);
    return;
  }
  syncSeoHead(options);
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
  dispatchSeoHeadSync(COMMUNITY_SEO_RESET_OPTIONS, doc);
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
  dispatchSeoHeadSync(PRIVATE_PAGE_SEO_RESET_OPTIONS, doc);
}
