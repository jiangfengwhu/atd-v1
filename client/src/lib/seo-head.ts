/**
 * Unified client-side SEO <head> synchronization module.
 *
 * Keeps `meta[name="robots"]`, `meta[name="description"]`,
 * `meta[property="og:title"]`, `meta[property="og:description"]`,
 * `meta[property="og:url"]`, `link[rel="canonical"]`, `link[rel="prev"]`,
 * `link[rel="next"]`, topic RSS, user RSS, post oEmbed, and public profile
 * `link[rel="me"]` tags aligned with server-side SSR output
 * (`src/lib/edge-seo.ts`) across hydration and SPA navigations, and clears
 * stale SSR `<script type="application/ld+json">` nodes on cross-route SPA
 * transitions while preserving the site-wide `/rss.xml` and static `<link>` tags.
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
   * Open Graph URL (`meta[property="og:url"]`):
   * - `string`: upsert and deduplicate `meta[property="og:url"]`
   * - `null`: remove all `meta[property="og:url"]`
   * - `undefined`: defer (leave existing SSR og:url untouched while async data loads)
   */
  ogUrl?: string | null;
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

function syncNameMeta<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  name: 'robots' | 'description',
  content: string | null | undefined,
): void {
  if (content === undefined) return;
  const existing = queryMetas(doc, `meta[name="${name}"]`);
  if (content === null) {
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
  if (primary.name !== name) {
    primary.name = name;
  }
  const currentContent = primary.getAttribute('content') ?? primary.content;
  if (currentContent !== content && primary.content !== content) {
    primary.content = content;
  }
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
}

function syncPropertyMeta<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(
  doc: SeoHeadDocumentLike<TLink, TMeta>,
  property: 'og:title' | 'og:description' | 'og:url',
  content: string | null | undefined,
): void {
  if (content === undefined) return;
  const existing = queryMetas(doc, `meta[property="${property}"]`);
  if (content === null) {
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
  if (primary.getAttribute('property') !== property) {
    primary.setAttribute?.('property', property);
  }
  const currentContent = primary.getAttribute('content') ?? primary.content;
  if (currentContent !== content && primary.content !== content) {
    primary.content = content;
  }
  if (created && !created.parentNode) {
    doc.head.appendChild(created);
  }
  for (const extra of existing.slice(1)) {
    extra.remove();
  }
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
  } | null;
  fallbackPostContent?: string | null;
  viewingProfileMeta?: {
    nickname: string | null;
    bio?: string;
    postsCount?: number;
    followersCount?: number;
    isPrivate?: boolean;
    notFound: boolean;
  } | null;
  fallbackProfileNickname?: string | null;
  fallbackProfileBio?: string | null;
  starterPackMeta?: {
    title?: string;
    description?: string;
    creatorNickname?: string;
    membersCount?: number;
    notFound?: boolean;
  } | null;
  curatedListMeta?: {
    name?: string;
    description?: string;
    creatorNickname?: string;
    membersCount?: number;
    subscribersCount?: number;
    notFound?: boolean;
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
    if (detailPostMeta?.notFound) {
      return '您访问的动态不存在或已被删除。';
    }
    const raw = detailPostMeta?.description ?? fallbackPostContent ?? null;
    if (raw === null) return undefined;
    const preview = truncateSeoText(raw, 160);
    return preview || `${siteName} 社区动态详情。`;
  }

  if (activeNav === 'profile') {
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

function syncSeoHeadWithDocument<
  TLink extends SeoLinkElementLike,
  TMeta extends SeoMetaElementLike,
>(options: SeoHeadSyncOptions, doc: SeoHeadDocumentLike<TLink, TMeta>): void {
  syncNameMeta(doc, 'robots', options.robots);
  syncNameMeta(doc, 'description', options.description);
  syncPropertyMeta(doc, 'og:title', options.ogTitle);
  syncPropertyMeta(doc, 'og:description', options.ogDescription);
  syncPropertyMeta(doc, 'og:url', options.ogUrl);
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
    description: null,
    ogTitle: null,
    ogDescription: null,
    ogUrl: null,
    canonicalHref: null,
    prevHref: null,
    nextHref: null,
    topicRss: null,
    userRss: null,
    oembed: null,
    relMeUrls: null,
    clearJsonLd: true,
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
    description: null,
    ogTitle: null,
    ogDescription: null,
    ogUrl: null,
    canonicalHref: null,
    prevHref: null,
    nextHref: null,
    topicRss: null,
    userRss: null,
    oembed: null,
    relMeUrls: null,
    clearJsonLd: true,
  };
  if (doc) {
    syncSeoHead(options, doc);
    return;
  }
  syncSeoHead(options);
}
