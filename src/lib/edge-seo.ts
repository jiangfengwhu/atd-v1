import type { D1Database } from '@cloudflare/workers-types';
import type { Context } from 'hono';
import { FEED_PAGE_SIZE } from '../../shared/feed';
import { EXTERNAL_LINK_REL, splitTextByUrls } from '../../shared/urls';
import type { AppEnv } from '../types';
import { parsePostImages } from './posts-query';
import { isValidImageUrl, makeContentPreview } from './validation';

const DEFAULT_SITE_NAME = 'dev社区';
const PUBLIC_CACHE_CONTROL =
  'public, max-age=60, s-maxage=120, stale-while-revalidate=300';
const PRIVATE_CACHE_CONTROL = 'private, no-store';
const NOT_FOUND_CACHE_CONTROL = 'no-store';
const NOINDEX_ROBOTS = 'noindex, nofollow';
const NOINDEX_FOLLOW_ROBOTS = 'noindex, follow';
export const HOME_SEO_PAGE_SIZE = FEED_PAGE_SIZE;

export type HomeSeoSort = 'latest' | 'hot';

export type SeoVisitorMode = 'browser' | 'crawler';

export type SeoCacheStatus = 'HIT' | 'MISS' | 'BYPASS';

export interface BuildSeoDocumentOptions {
  visitorMode?: SeoVisitorMode;
}

export interface HomeSeoQuery {
  sort: HomeSeoSort;
  page: number;
}

export type SeoRouteMatch =
  | { kind: 'home' }
  | { kind: 'post'; id: string }
  | { kind: 'user'; id: string }
  | { kind: 'topic'; tag: string }
  | { kind: 'private'; label: string }
  | { kind: 'not_found' }
  | { kind: 'passthrough' };

export interface RssFeedLink {
  title: string;
  href: string;
}

export interface SeoDocument {
  status: number;
  title: string;
  description: string;
  canonicalUrl?: string;
  prevUrl?: string;
  nextUrl?: string;
  rssFeeds?: RssFeedLink[];
  robots?: string;
  ogType?: 'website' | 'article' | 'profile';
  ogSiteName: string;
  ogLocale?: string;
  ogImage?: string | null;
  ogImageAlt?: string;
  articlePublishedTime?: string;
  articleModifiedTime?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  jsonLd?: Record<string, unknown>;
  extraJsonLd?: Array<Record<string, unknown>>;
  fallbackHtml: string;
  cacheControl: string;
}

interface SiteNameRow {
  site_name: string | null;
}

interface SeoHomePostRow {
  id: string;
  author_id: string;
  content: string;
  image_url?: string | null;
  images_json?: string | null;
  tags_json: string;
  likes_count: number;
  comments_count: number;
  created_at: string;
  author_nickname: string;
}

interface SeoTopicPostRow extends SeoHomePostRow {
  image_url: string;
}

interface SeoTopicImageRow {
  image_url: string | null;
  images_json?: string | null;
}

interface SeoPostDetailRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json?: string | null;
  tags_json: string;
  likes_count: number;
  comments_count: number;
  created_at: string;
  updated_at: string | null;
  edited_at: string | null;
  quoted_post_id: string | null;
  quoted_id: string | null;
  quoted_content: string | null;
  quoted_created_at: string | null;
  quoted_author_id: string | null;
  quoted_author_nickname: string | null;
  author_nickname: string;
  author_avatar_url: string;
  author_is_official: number;
  author_official_badge: string;
}

interface SeoPostCommentRow {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  author_nickname: string;
}

interface SeoUserProfileRow {
  id: string;
  nickname: string;
  bio: string;
  avatar_url: string;
  created_at: string;
  is_official: number;
  official_badge: string;
}

interface SeoUserPostRow {
  id: string;
  content: string;
  tags_json: string;
  likes_count: number;
  comments_count: number;
  created_at: string;
}

interface CountRow {
  cnt: number;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function extractPostHeadline(content: string, maxLength = 50): string {
  const cleaned = content.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '社区动态';
  const firstLine =
    cleaned
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) ?? cleaned;
  const firstSentence =
    firstLine.split(/(?<=[。！？.!?])\s+/u)[0]?.trim() || firstLine;
  const sentenceByCjkPunct =
    firstSentence.split(/[。！？]/u)[0]?.trim() || firstSentence;
  const candidate =
    sentenceByCjkPunct.length >= 6 ? sentenceByCjkPunct : firstSentence;
  const normalized = candidate.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength)}...`;
}

export interface ResolvedPublicPostImage {
  url: string;
  alt: string;
}

export function resolvePublicImageUrl(
  rawUrl: string | null | undefined,
  origin: string,
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || !isValidImageUrl(trimmed)) return null;
  try {
    const resolved = new URL(trimmed, origin);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

export function resolvePublicPostImages(
  imagesJson: string | null | undefined,
  fallbackImageUrl: string | null | undefined,
  origin: string,
): ResolvedPublicPostImage[] {
  const parsed = parsePostImages(imagesJson, fallbackImageUrl);
  const resolved: ResolvedPublicPostImage[] = [];
  const seen = new Set<string>();

  for (const item of parsed) {
    const url = resolvePublicImageUrl(item.url, origin);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    resolved.push({ url, alt: item.alt });
  }

  if (resolved.length > 0) {
    return resolved;
  }

  const fallbackUrl = resolvePublicImageUrl(fallbackImageUrl, origin);
  if (fallbackUrl) {
    return [{ url: fallbackUrl, alt: '' }];
  }

  return [];
}

function parseTagsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function safeDecodeParam(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

const STATIC_ASSET_EXACT_PATHS = new Set(['/googled7a1630d9561df79.html']);

const STATIC_ASSET_EXT_PATTERN =
  /\.(?:js|mjs|cjs|css|map|ico|png|jpe?g|gif|webp|svg|avif|woff2?|ttf|eot|otf|json|xml|txt|webmanifest|pdf|mp4|webm|wasm)$/i;

export function isStaticAssetPath(pathname: string): boolean {
  if (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/avatars/') ||
    STATIC_ASSET_EXACT_PATHS.has(pathname)
  ) {
    return true;
  }
  return STATIC_ASSET_EXT_PATTERN.test(pathname);
}

export function classifySeoRoute(pathname: string): SeoRouteMatch {
  if (isStaticAssetPath(pathname)) {
    return { kind: 'passthrough' };
  }

  const normalized =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;

  if (normalized === '/') {
    return { kind: 'home' };
  }

  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    return { kind: 'private', label: '管理后台' };
  }
  if (normalized === '/bookmarks') {
    return { kind: 'private', label: '我的收藏' };
  }
  if (normalized === '/notifications') {
    return { kind: 'private', label: '消息通知' };
  }
  if (normalized === '/messages') {
    return { kind: 'private', label: '站内私信' };
  }
  if (normalized === '/profile') {
    return { kind: 'private', label: '个人主页' };
  }

  if (normalized.startsWith('/posts/')) {
    const rest = normalized.slice('/posts/'.length);
    if (!rest || rest.includes('/')) {
      return { kind: 'not_found' };
    }
    const id = safeDecodeParam(rest);
    return { kind: 'post', id: id ?? '' };
  }

  if (normalized.startsWith('/users/')) {
    const rest = normalized.slice('/users/'.length);
    if (!rest || rest.includes('/')) {
      return { kind: 'not_found' };
    }
    const id = safeDecodeParam(rest);
    return { kind: 'user', id: id ?? '' };
  }

  if (normalized.startsWith('/topics/')) {
    const rest = normalized.slice('/topics/'.length);
    if (!rest || rest.includes('/')) {
      return { kind: 'not_found' };
    }
    const tag = safeDecodeParam(rest);
    return { kind: 'topic', tag: tag ?? '' };
  }

  return { kind: 'not_found' };
}

function normalizeSiteName(row: SiteNameRow | undefined): string {
  const value = row?.site_name?.trim();
  return value || DEFAULT_SITE_NAME;
}

export function renderTagsHtml(tags: string[]): string {
  const normalizedTags = tags.map((tag) => tag.trim()).filter(Boolean);
  if (normalizedTags.length === 0) return '';
  const items = normalizedTags
    .map((tag) => {
      const topicPath = `/topics/${encodeURIComponent(tag)}`;
      return `<li><a href="${escapeHtml(topicPath)}">#${escapeHtml(tag)}</a></li>`;
    })
    .join('');
  return `<ul aria-label="话题标签">${items}</ul>`;
}

export function renderParagraphsHtml(content: string): string {
  const paragraphs = content
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return '';
  return paragraphs
    .map((p) => {
      const rendered = splitTextByUrls(p)
        .map((part) => {
          if (part.type === 'url') {
            const safeHref = escapeHtml(part.value);
            return `<a href="${safeHref}" target="_blank" rel="${EXTERNAL_LINK_REL}">${safeHref}</a>`;
          }
          return escapeHtml(part.value).replace(/\n/g, '<br />');
        })
        .join('');
      return `<p>${rendered}</p>`;
    })
    .join('');
}

export function parseHomeSeoQuery(searchParams: URLSearchParams): HomeSeoQuery {
  const sort: HomeSeoSort =
    searchParams.get('sort') === 'hot' ? 'hot' : 'latest';
  const rawPage = searchParams.get('page');
  let page = 1;
  if (rawPage && /^\d+$/.test(rawPage)) {
    const parsed = Number.parseInt(rawPage, 10);
    if (
      Number.isSafeInteger(parsed) &&
      parsed >= 1 &&
      Number.isSafeInteger((parsed - 1) * HOME_SEO_PAGE_SIZE)
    ) {
      page = parsed;
    }
  }
  return { sort, page };
}

const NON_INDEXABLE_FEED_FILTER_PARAMS = [
  'q',
  'author',
  'since',
  'until',
  'listId',
] as const;

export function hasNonIndexableFeedQuery(
  searchParams: URLSearchParams,
): boolean {
  for (const key of NON_INDEXABLE_FEED_FILTER_PARAMS) {
    if (searchParams.getAll(key).some((value) => value.trim().length > 0)) {
      return true;
    }
  }
  return searchParams
    .getAll('sort')
    .some((value) => value.trim() === 'following');
}

export function resolveLegacyHomeTagRedirectUrl(reqUrl: URL): string | null {
  const legacyTag = reqUrl.searchParams.get('tag')?.trim() ?? '';
  if (!legacyTag) {
    return null;
  }
  if (hasNonIndexableFeedQuery(reqUrl.searchParams)) {
    return null;
  }
  const { sort, page } = parseHomeSeoQuery(reqUrl.searchParams);
  return buildTopicSeoUrl(reqUrl.origin, legacyTag, sort, page);
}

function buildHomeSeoPath(sort: HomeSeoSort, page: number): string {
  const params = new URLSearchParams();
  if (sort === 'hot') {
    params.set('sort', 'hot');
  }
  if (Number.isSafeInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export function buildHomeSeoUrl(
  origin: string,
  sort: HomeSeoSort,
  page: number,
): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return `${normalizedOrigin}${buildHomeSeoPath(sort, page)}`;
}

function buildTopicSeoPath(
  tag: string,
  sort: HomeSeoSort,
  page: number,
): string {
  const basePath = `/topics/${encodeURIComponent(tag)}`;
  const params = new URLSearchParams();
  if (sort === 'hot') {
    params.set('sort', 'hot');
  }
  if (Number.isSafeInteger(page) && page > 1) {
    params.set('page', String(page));
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function buildTopicSeoUrl(
  origin: string,
  tag: string,
  sort: HomeSeoSort,
  page: number,
): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return `${normalizedOrigin}${buildTopicSeoPath(tag, sort, page)}`;
}

export function buildSiteRssUrl(origin: string): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return `${normalizedOrigin}/rss.xml`;
}

export function buildTopicRssUrl(origin: string, tag: string): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return `${normalizedOrigin}/topics/${encodeURIComponent(tag)}/rss.xml`;
}

function buildSiteRssFeedLink(origin: string, siteName: string): RssFeedLink {
  return {
    title: `${siteName} - 最新动态 RSS`,
    href: buildSiteRssUrl(origin),
  };
}

function buildTopicRssFeedLink(
  origin: string,
  siteName: string,
  tag: string,
): RssFeedLink {
  return {
    title: `#${tag} - ${siteName} RSS`,
    href: buildTopicRssUrl(origin, tag),
  };
}

export async function buildHomeSeoDocument(
  db: D1Database,
  origin: string,
  searchParams?: URLSearchParams,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';
  const effectiveParams = searchParams ?? new URLSearchParams();
  const { sort, page } = parseHomeSeoQuery(effectiveParams);
  const hasFilterQuery = hasNonIndexableFeedQuery(effectiveParams);
  const offset = (page - 1) * HOME_SEO_PAGE_SIZE;

  let siteName = DEFAULT_SITE_NAME;
  let totalPosts = 0;
  let totalPages = 1;
  let isOutOfRange = false;
  let posts: SeoHomePostRow[] = [];

  if (includeFallbackHtml) {
    const orderByClause =
      sort === 'hot'
        ? 'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC'
        : 'ORDER BY p.created_at DESC';

    const [siteResult, countResult, postsResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db.prepare('SELECT COUNT(*) AS cnt FROM posts'),
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                  p.likes_count, p.comments_count, p.created_at,
                  u.nickname AS author_nickname
           FROM posts p
           JOIN users u ON u.id = p.author_id
           ${orderByClause}
           LIMIT ? OFFSET ?`,
        )
        .bind(HOME_SEO_PAGE_SIZE, offset),
    ]);

    siteName = normalizeSiteName(
      siteResult?.results?.[0] as SiteNameRow | undefined,
    );
    totalPosts = Number(
      (countResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
    );
    totalPages = Math.max(1, Math.ceil(totalPosts / HOME_SEO_PAGE_SIZE));
    isOutOfRange = page > 1 && page > totalPages;
    posts = isOutOfRange
      ? []
      : ((postsResult?.results ?? []) as SeoHomePostRow[]);
  } else if (page > 1) {
    const [siteResult, countResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db.prepare('SELECT COUNT(*) AS cnt FROM posts'),
    ]);

    siteName = normalizeSiteName(
      siteResult?.results?.[0] as SiteNameRow | undefined,
    );
    totalPosts = Number(
      (countResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
    );
    totalPages = Math.max(1, Math.ceil(totalPosts / HOME_SEO_PAGE_SIZE));
    isOutOfRange = page > totalPages;
  } else {
    const [siteResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    ]);
    siteName = normalizeSiteName(
      siteResult?.results?.[0] as SiteNameRow | undefined,
    );
  }

  const canonicalUrl = hasFilterQuery
    ? buildHomeSeoUrl(origin, 'latest', 1)
    : buildHomeSeoUrl(origin, sort, page);
  const prevUrl =
    !isOutOfRange && !hasFilterQuery && page > 1
      ? buildHomeSeoUrl(origin, sort, page - 1)
      : undefined;
  const nextUrl =
    !isOutOfRange && !hasFilterQuery && page < totalPages
      ? buildHomeSeoUrl(origin, sort, page + 1)
      : undefined;

  let title: string;
  if (sort === 'hot') {
    title =
      page > 1
        ? `最热动态 - 第 ${page} 页 - ${siteName}`
        : `最热动态 - ${siteName}`;
  } else if (page > 1) {
    title = `第 ${page} 页 - ${siteName}`;
  } else {
    title = siteName;
  }

  const description = `${siteName} - 面向开发者的技术交流、实践心得与动态分享社区。`;

  let fallbackHtml = '';
  let homeOgImage: string | null = null;

  if (includeFallbackHtml) {
    const postListHtml = posts
      .map((post) => {
        const postPath = `/posts/${encodeURIComponent(post.id)}`;
        const authorPath = `/users/${encodeURIComponent(post.author_id)}`;
        const headline = extractPostHeadline(post.content, 60);
        const excerpt = makeContentPreview(post.content, 140);
        const tags = parseTagsJson(post.tags_json);
        return [
          '<li class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">',
          `<h3 class="text-base font-semibold"><a href="${escapeHtml(postPath)}">${escapeHtml(headline)}</a></h3>`,
          `<p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(excerpt)}</p>`,
          renderTagsHtml(tags),
          `<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">作者：<a href="${escapeHtml(authorPath)}">${escapeHtml(post.author_nickname)}</a> · <time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time> · ${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
          '</li>',
        ].join('');
      })
      .join('');

    const sortNavHtml = [
      '<nav aria-label="动态流排序" class="mb-4 flex items-center gap-3 text-sm">',
      `<a href="/"${sort === 'latest' ? ' aria-current="page"' : ''}>最新</a>`,
      `<a href="/?sort=hot"${sort === 'hot' ? ' aria-current="page"' : ''}>最热</a>`,
      '</nav>',
    ].join('');

    let paginationNavHtml = '';
    if (isOutOfRange) {
      const lastValidPath = buildHomeSeoPath(sort, totalPages);
      const links: string[] = [];
      if (lastValidPath !== '/') {
        links.push(
          `<a href="${escapeHtml(lastValidPath)}">返回第 ${totalPages} 页</a>`,
        );
      }
      links.push('<a href="/">返回首页</a>');
      paginationNavHtml = `<nav aria-label="分页导航" class="mt-6 flex items-center gap-4 text-sm">${links.join('')}</nav>`;
    } else if (prevUrl || nextUrl) {
      const parts: string[] = [];
      if (page > 1) {
        const prevPath = buildHomeSeoPath(sort, page - 1);
        parts.push(`<a href="${escapeHtml(prevPath)}" rel="prev">上一页</a>`);
      }
      parts.push(`<span>第 ${page} / ${totalPages} 页</span>`);
      if (page < totalPages) {
        const nextPath = buildHomeSeoPath(sort, page + 1);
        parts.push(`<a href="${escapeHtml(nextPath)}" rel="next">下一页</a>`);
      }
      paginationNavHtml = `<nav aria-label="分页导航" class="mt-6 flex items-center gap-4 text-sm">${parts.join('')}</nav>`;
    }

    const sectionAriaLabel = sort === 'hot' ? '最热公开帖子' : '最新公开帖子';
    const sectionHeading = sort === 'hot' ? '最热动态' : '最新动态';
    const emptyText = isOutOfRange
      ? '当前页码超出范围，暂无动态'
      : '暂无公开动态';

    fallbackHtml = [
      '<main data-edge-seo="home" class="mx-auto max-w-3xl px-4 py-8">',
      `<header class="mb-6"><h1 class="text-2xl font-bold">${escapeHtml(siteName)}</h1><p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(description)}</p><p class="mt-1 text-xs text-slate-500 dark:text-slate-400"><a href="/rss.xml" type="application/rss+xml">RSS 订阅</a></p></header>`,
      sortNavHtml,
      `<section aria-label="${escapeHtml(sectionAriaLabel)}">`,
      `<h2 class="mb-4 text-lg font-semibold">${escapeHtml(sectionHeading)}</h2>`,
      postListHtml
        ? `<ul class="space-y-4">${postListHtml}</ul>`
        : `<p>${emptyText}</p>`,
      '</section>',
      paginationNavHtml,
      '</main>',
    ].join('');

    for (const post of posts) {
      const resolved = resolvePublicPostImages(
        post.images_json,
        post.image_url,
        origin,
      )[0]?.url;
      if (resolved) {
        homeOgImage = resolved;
        break;
      }
    }
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    prevUrl,
    nextUrl,
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    robots: isOutOfRange || hasFilterQuery ? NOINDEX_FOLLOW_ROBOTS : undefined,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage: homeOgImage,
    twitterCard: homeOgImage ? 'summary_large_image' : 'summary',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: `${normalizedOrigin}/`,
      description,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${normalizedOrigin}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

function buildNotFoundSeoDocument(
  siteName: string,
  entityLabel: '页面' | '帖子' | '用户' | '话题',
  origin?: string,
  includeFallbackHtml = true,
): SeoDocument {
  const title = `${entityLabel}不存在 - ${siteName}`;
  const description = `您访问的${entityLabel}不存在或已被删除。`;
  const fallbackHtml = includeFallbackHtml
    ? [
        '<main data-edge-seo="not-found">',
        `<h1>${escapeHtml(entityLabel)}不存在</h1>`,
        `<p>${escapeHtml(description)}</p>`,
        '<p><a href="/">返回社区首页</a></p>',
        '</main>',
      ].join('')
    : '';

  return {
    status: 404,
    title,
    description,
    rssFeeds: origin ? [buildSiteRssFeedLink(origin, siteName)] : undefined,
    robots: NOINDEX_ROBOTS,
    ogSiteName: siteName,
    fallbackHtml,
    cacheControl: NOT_FOUND_CACHE_CONTROL,
  };
}

export async function buildPostSeoDocument(
  db: D1Database,
  origin: string,
  postId: string,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';

  if (!postId) {
    const siteRow = await db
      .prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1')
      .first<SiteNameRow>();
    return buildNotFoundSeoDocument(
      normalizeSiteName(siteRow ?? undefined),
      '帖子',
      origin,
      includeFallbackHtml,
    );
  }

  let siteResult: { results?: unknown[] } | undefined;
  let postResult: { results?: unknown[] } | undefined;
  let commentsResult: { results?: unknown[] } | undefined;

  if (includeFallbackHtml) {
    [siteResult, postResult, commentsResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                  p.likes_count, p.comments_count, p.created_at,
                  p.updated_at, p.edited_at, p.quoted_post_id,
                  qp.id AS quoted_id,
                  qp.content AS quoted_content,
                  qp.created_at AS quoted_created_at,
                  qp.author_id AS quoted_author_id,
                  qu.nickname AS quoted_author_nickname,
                  u.nickname AS author_nickname,
                  COALESCE(up.avatar_url, '') AS author_avatar_url,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                  COALESCE(oa.badge_label, '') AS author_official_badge
           FROM posts p
           JOIN users u ON u.id = p.author_id
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           LEFT JOIN posts qp ON qp.id = p.quoted_post_id
           LEFT JOIN users qu ON qu.id = qp.author_id
           WHERE p.id = ?
           LIMIT 1`,
        )
        .bind(postId),
      db
        .prepare(
          `SELECT c.id, c.content, c.created_at,
                  u.id AS author_id, u.nickname AS author_nickname
           FROM comments c
           JOIN users u ON u.id = c.author_id
           WHERE c.post_id = ?
           ORDER BY c.created_at ASC
           LIMIT 15`,
        )
        .bind(postId),
    ]);
  } else {
    [siteResult, postResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                  p.likes_count, p.comments_count, p.created_at,
                  p.updated_at, p.edited_at,
                  u.nickname AS author_nickname
           FROM posts p
           JOIN users u ON u.id = p.author_id
           WHERE p.id = ?
           LIMIT 1`,
        )
        .bind(postId),
    ]);
  }

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const post = postResult?.results?.[0] as SeoPostDetailRow | undefined;

  if (!post) {
    return buildNotFoundSeoDocument(
      siteName,
      '帖子',
      origin,
      includeFallbackHtml,
    );
  }

  const comments = includeFallbackHtml
    ? ((commentsResult?.results ?? []) as SeoPostCommentRow[])
    : [];
  const tags = parseTagsJson(post.tags_json);
  const primaryTag = tags.map((tag) => tag.trim()).find(Boolean) ?? null;
  const headline = extractPostHeadline(post.content, 50);
  const title = `${headline} - ${post.author_nickname} | ${siteName}`;
  const description = makeContentPreview(post.content, 160);
  const canonicalUrl = `${origin}/posts/${encodeURIComponent(post.id)}`;
  const authorUrl = `${origin}/users/${encodeURIComponent(post.author_id)}`;
  const authorPath = `/users/${encodeURIComponent(post.author_id)}`;
  const postImages = resolvePublicPostImages(
    post.images_json,
    post.image_url,
    origin,
  );
  const primaryImage = postImages[0] ?? null;
  const postImageUrl = primaryImage?.url ?? null;
  const postImageAlt = primaryImage ? primaryImage.alt || headline : undefined;
  const editedAt = post.edited_at?.trim() || null;
  const updatedAt = post.updated_at?.trim() || null;
  const modifiedAt = editedAt || updatedAt || null;

  const hasQuotedPost = Boolean(
    includeFallbackHtml &&
      post.quoted_id &&
      post.quoted_content !== null &&
      post.quoted_author_id &&
      post.quoted_author_nickname,
  );
  const hasQuotedReference = Boolean(
    includeFallbackHtml && post.quoted_post_id?.trim(),
  );

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
    headline,
    text: post.content,
    url: canonicalUrl,
    datePublished: post.created_at,
    author: {
      '@type': 'Person',
      name: post.author_nickname,
      url: authorUrl,
    },
    interactionStatistic: [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: post.likes_count,
      },
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/CommentAction',
        userInteractionCount: post.comments_count,
      },
    ],
  };

  if (modifiedAt) {
    jsonLd.dateModified = modifiedAt;
  }
  if (postImages.length > 0) {
    jsonLd.image = postImages.map((img) => img.url);
  }
  if (tags.length > 0) {
    jsonLd.keywords = tags.join(', ');
  }
  if (
    hasQuotedPost &&
    post.quoted_id &&
    post.quoted_content !== null &&
    post.quoted_author_id &&
    post.quoted_author_nickname
  ) {
    const quotedUrl = `${origin}/posts/${encodeURIComponent(post.quoted_id)}`;
    const quotedAuthorUrl = `${origin}/users/${encodeURIComponent(post.quoted_author_id)}`;
    const sharedContent: Record<string, unknown> = {
      '@type': 'DiscussionForumPosting',
      url: quotedUrl,
      headline: extractPostHeadline(post.quoted_content, 50),
      text: post.quoted_content,
      author: {
        '@type': 'Person',
        name: post.quoted_author_nickname,
        url: quotedAuthorUrl,
      },
    };
    if (post.quoted_created_at?.trim()) {
      sharedContent.datePublished = post.quoted_created_at;
    }
    jsonLd.sharedContent = sharedContent;
  }
  if (comments.length > 0) {
    jsonLd.comment = comments.map((comment) => ({
      '@type': 'Comment',
      text: comment.content,
      dateCreated: comment.created_at,
      author: {
        '@type': 'Person',
        name: comment.author_nickname,
        url: `${origin}/users/${encodeURIComponent(comment.author_id)}`,
      },
    }));
  }

  const breadcrumbItems: Array<Record<string, unknown>> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: '首页',
      item: `${origin}/`,
    },
  ];
  if (primaryTag) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: `#${primaryTag}`,
      item: `${origin}/topics/${encodeURIComponent(primaryTag)}`,
    });
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: headline,
      item: canonicalUrl,
    });
  } else {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: headline,
      item: canonicalUrl,
    });
  }

  const breadcrumbJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems,
  };

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const breadcrumbHtml = [
      '<nav aria-label="面包屑"><ol>',
      '<li><a href="/">首页</a></li>',
      primaryTag
        ? `<li><a href="${escapeHtml(`/topics/${encodeURIComponent(primaryTag)}`)}">#${escapeHtml(primaryTag)}</a></li>`
        : '',
      `<li aria-current="page">${escapeHtml(headline)}</li>`,
      '</ol></nav>',
    ].join('');

    const editedHtml = editedAt
      ? ` · 已编辑于 <time datetime="${escapeHtml(editedAt)}">${escapeHtml(editedAt)}</time>`
      : '';

    let quotedPostHtml = '';
    if (
      hasQuotedPost &&
      post.quoted_id &&
      post.quoted_content !== null &&
      post.quoted_author_id &&
      post.quoted_author_nickname
    ) {
      const quotedPath = `/posts/${encodeURIComponent(post.quoted_id)}`;
      const quotedAuthorPath = `/users/${encodeURIComponent(post.quoted_author_id)}`;
      const quotedExcerpt = makeContentPreview(post.quoted_content, 160);
      quotedPostHtml = [
        `<blockquote cite="${escapeHtml(quotedPath)}">`,
        `<p>引用 <a href="${escapeHtml(quotedAuthorPath)}">${escapeHtml(post.quoted_author_nickname)}</a> 的原帖：</p>`,
        `<p>${escapeHtml(quotedExcerpt)}</p>`,
        `<p><a href="${escapeHtml(quotedPath)}">查看原帖</a></p>`,
        '</blockquote>',
      ].join('');
    } else if (hasQuotedReference) {
      quotedPostHtml =
        '<blockquote><p>引用的原帖已删除或不可见</p></blockquote>';
    }

    const imageHtml = postImages
      .map(
        (img) =>
          `<figure><img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt || headline)}" /></figure>`,
      )
      .join('');

    const commentsHtml =
      comments.length > 0
        ? [
            '<section aria-label="评论列表">',
            `<h2>评论（${post.comments_count}）</h2>`,
            '<ul>',
            ...comments.map(
              (comment) =>
                `<li><article><p><a href="${escapeHtml(`/users/${encodeURIComponent(comment.author_id)}`)}">${escapeHtml(comment.author_nickname)}</a> · <time datetime="${escapeHtml(comment.created_at)}">${escapeHtml(comment.created_at)}</time></p><p>${escapeHtml(comment.content)}</p></article></li>`,
            ),
            '</ul>',
            '</section>',
          ].join('')
        : '';

    const badgeHtml =
      post.author_is_official === 1
        ? ` <span>[${escapeHtml(post.author_official_badge || '官方')}]</span>`
        : '';

    fallbackHtml = [
      '<main data-edge-seo="post">',
      breadcrumbHtml,
      '<article>',
      `<header><h1>${escapeHtml(headline)}</h1><p>作者：<a href="${escapeHtml(authorPath)}">${escapeHtml(post.author_nickname)}</a>${badgeHtml} · <time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time>${editedHtml}</p></header>`,
      renderParagraphsHtml(post.content),
      quotedPostHtml,
      imageHtml,
      renderTagsHtml(tags),
      `<p>${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
      '</article>',
      commentsHtml,
      '<p><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    ogType: 'article',
    ogSiteName: siteName,
    ogLocale: 'zh_CN',
    ogImage: postImageUrl,
    ogImageAlt: postImageAlt,
    articlePublishedTime: post.created_at,
    articleModifiedTime: modifiedAt ?? undefined,
    twitterCard: postImageUrl ? 'summary_large_image' : 'summary',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

export async function buildUserSeoDocument(
  db: D1Database,
  origin: string,
  userId: string,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';

  if (!userId) {
    const siteRow = await db
      .prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1')
      .first<SiteNameRow>();
    return buildNotFoundSeoDocument(
      normalizeSiteName(siteRow ?? undefined),
      '用户',
      origin,
      includeFallbackHtml,
    );
  }

  let siteResult: { results?: unknown[] } | undefined;
  let userResult: { results?: unknown[] } | undefined;
  let postsCountResult: { results?: unknown[] } | undefined;
  let followersCountResult: { results?: unknown[] } | undefined;
  let followingCountResult: { results?: unknown[] } | undefined;
  let recentPostsResult: { results?: unknown[] } | undefined;

  if (includeFallbackHtml) {
    [
      siteResult,
      userResult,
      postsCountResult,
      followersCountResult,
      followingCountResult,
      recentPostsResult,
    ] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT u.id, u.nickname, u.created_at,
                  COALESCE(up.avatar_url, '') AS avatar_url,
                  COALESCE(up.bio, '') AS bio,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                  COALESCE(oa.badge_label, '') AS official_badge
           FROM users u
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE u.id = ?
           LIMIT 1`,
        )
        .bind(userId),
      db
        .prepare('SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ?')
        .bind(userId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
        )
        .bind(userId),
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
        )
        .bind(userId),
      db
        .prepare(
          `SELECT id, content, tags_json, likes_count, comments_count, created_at
           FROM posts
           WHERE author_id = ?
           ORDER BY created_at DESC
           LIMIT 12`,
        )
        .bind(userId),
    ]);
  } else {
    [siteResult, userResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT u.id, u.nickname, u.created_at,
                  COALESCE(up.avatar_url, '') AS avatar_url,
                  COALESCE(up.bio, '') AS bio
           FROM users u
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE u.id = ?
           LIMIT 1`,
        )
        .bind(userId),
    ]);
  }

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const profile = userResult?.results?.[0] as SeoUserProfileRow | undefined;

  if (!profile) {
    return buildNotFoundSeoDocument(
      siteName,
      '用户',
      origin,
      includeFallbackHtml,
    );
  }

  const postsCount =
    (postsCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0;
  const followersCount =
    (followersCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0;
  const followingCount =
    (followingCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0;
  const recentPosts = includeFallbackHtml
    ? ((recentPostsResult?.results ?? []) as SeoUserPostRow[])
    : [];

  const title = `${profile.nickname}的主页 - ${siteName}`;
  const bio = profile.bio.trim();
  const description = bio
    ? makeContentPreview(bio, 160)
    : includeFallbackHtml
      ? `${profile.nickname}在${siteName}的个人主页，共发布 ${postsCount} 条动态，拥有 ${followersCount} 位关注者。`
      : `${profile.nickname}在${siteName}的个人主页。`;
  const canonicalUrl = `${origin}/users/${encodeURIComponent(profile.id)}`;
  const avatarUrl = resolvePublicImageUrl(profile.avatar_url, origin);

  const mainEntity: Record<string, unknown> = {
    '@type': 'Person',
    name: profile.nickname,
    url: canonicalUrl,
    description,
  };
  if (includeFallbackHtml) {
    mainEntity.interactionStatistic = [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/FollowAction',
        userInteractionCount: followersCount,
      },
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/WriteAction',
        userInteractionCount: postsCount,
      },
    ];
  }
  if (avatarUrl) {
    mainEntity.image = avatarUrl;
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: title,
    url: canonicalUrl,
    description,
    dateCreated: profile.created_at,
    mainEntity,
  };

  const breadcrumbJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: '首页',
        item: `${normalizedOrigin}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: profile.nickname,
        item: canonicalUrl,
      },
    ],
  };

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const recentPostsHtml = recentPosts
      .map((post) => {
        const postPath = `/posts/${encodeURIComponent(post.id)}`;
        const headline = extractPostHeadline(post.content, 60);
        const excerpt = makeContentPreview(post.content, 140);
        const tags = parseTagsJson(post.tags_json);
        return [
          '<article>',
          `<h3><a href="${escapeHtml(postPath)}">${escapeHtml(headline)}</a></h3>`,
          `<p>${escapeHtml(excerpt)}</p>`,
          renderTagsHtml(tags),
          `<p><time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time> · ${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
          '</article>',
        ].join('');
      })
      .join('');

    const badgeHtml =
      profile.is_official === 1
        ? ` <span>[${escapeHtml(profile.official_badge || '官方')}]</span>`
        : '';

    fallbackHtml = [
      '<main data-edge-seo="user">',
      '<header>',
      `<h1>${escapeHtml(profile.nickname)}${badgeHtml}</h1>`,
      `<p>${escapeHtml(description)}</p>`,
      `<p>动态 ${postsCount} · 关注 ${followingCount} · 粉丝 ${followersCount}</p>`,
      '</header>',
      '<section aria-label="近期动态">',
      '<h2>近期动态</h2>',
      recentPostsHtml || '<p>暂无公开动态</p>',
      '</section>',
      '<p><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    ogType: 'profile',
    ogSiteName: siteName,
    ogImage: avatarUrl,
    twitterCard: 'summary',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

export async function buildTopicSeoDocument(
  db: D1Database,
  origin: string,
  tag: string,
  searchParams?: URLSearchParams,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';
  const normalizedTag = tag.trim();
  if (!normalizedTag) {
    const siteRow = await db
      .prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1')
      .first<SiteNameRow>();
    return buildNotFoundSeoDocument(
      normalizeSiteName(siteRow ?? undefined),
      '话题',
      origin,
      includeFallbackHtml,
    );
  }

  const effectiveParams = searchParams ?? new URLSearchParams();
  const { sort, page } = parseHomeSeoQuery(effectiveParams);
  const hasFilterQuery = hasNonIndexableFeedQuery(effectiveParams);
  const offset = (page - 1) * FEED_PAGE_SIZE;

  let siteResult: { results?: unknown[] } | undefined;
  let countResult: { results?: unknown[] } | undefined;
  let postsResult: { results?: unknown[] } | undefined;

  if (includeFallbackHtml) {
    const orderByClause =
      sort === 'hot'
        ? 'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC, pt.post_id ASC'
        : 'ORDER BY pt.post_created_at DESC, pt.post_id ASC';

    [siteResult, countResult, postsResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare('SELECT COUNT(*) AS cnt FROM post_tags WHERE tag = ?')
        .bind(normalizedTag),
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                  p.likes_count, p.comments_count, p.created_at,
                  u.nickname AS author_nickname
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           JOIN users u ON u.id = p.author_id
           WHERE pt.tag = ?
           ${orderByClause}
           LIMIT ? OFFSET ?`,
        )
        .bind(normalizedTag, FEED_PAGE_SIZE, offset),
    ]);
  } else {
    [siteResult, countResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare('SELECT COUNT(*) AS cnt FROM post_tags WHERE tag = ?')
        .bind(normalizedTag),
    ]);
  }

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const totalPosts = Number(
    (countResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
  );

  if (totalPosts === 0) {
    return buildNotFoundSeoDocument(
      siteName,
      '话题',
      origin,
      includeFallbackHtml,
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalPosts / FEED_PAGE_SIZE));
  const isOutOfRange = page > 1 && page > totalPages;
  const posts =
    includeFallbackHtml && !isOutOfRange
      ? ((postsResult?.results ?? []) as SeoTopicPostRow[])
      : [];

  let ogImage: string | null = null;
  if (includeFallbackHtml) {
    for (const post of posts) {
      const resolved = resolvePublicPostImages(
        post.images_json,
        post.image_url,
        origin,
      )[0]?.url;
      if (resolved) {
        ogImage = resolved;
        break;
      }
    }

    if (!ogImage && !isOutOfRange && posts.length < totalPosts) {
      const fallbackImageResult = await db
        .prepare(
          `SELECT p.image_url, p.images_json
           FROM post_tags pt
           JOIN posts p ON p.id = pt.post_id
           WHERE pt.tag = ?
             AND (
               TRIM(COALESCE(p.image_url, '')) != ''
               OR TRIM(COALESCE(p.images_json, '')) NOT IN ('', '[]')
             )
           ORDER BY pt.post_created_at DESC, pt.post_id ASC
           LIMIT 5`,
        )
        .bind(normalizedTag)
        .all<SeoTopicImageRow>();
      for (const row of fallbackImageResult?.results ?? []) {
        const resolved = resolvePublicPostImages(
          row.images_json,
          row.image_url,
          origin,
        )[0]?.url;
        if (resolved) {
          ogImage = resolved;
          break;
        }
      }
    }
  }

  const canonicalUrl = hasFilterQuery
    ? buildTopicSeoUrl(origin, normalizedTag, 'latest', 1)
    : buildTopicSeoUrl(origin, normalizedTag, sort, page);
  const prevUrl =
    !isOutOfRange && !hasFilterQuery && page > 1
      ? buildTopicSeoUrl(origin, normalizedTag, sort, page - 1)
      : undefined;
  const nextUrl =
    !isOutOfRange && !hasFilterQuery && page < totalPages
      ? buildTopicSeoUrl(origin, normalizedTag, sort, page + 1)
      : undefined;

  let title: string;
  if (sort === 'hot') {
    title =
      page > 1
        ? `#${normalizedTag} - 最热动态 - 第 ${page} 页 - ${siteName}`
        : `#${normalizedTag} - 最热动态 - ${siteName}`;
  } else if (page > 1) {
    title = `#${normalizedTag} - 第 ${page} 页 - ${siteName}`;
  } else {
    title = `#${normalizedTag} - ${siteName}`;
  }

  const firstExcerpt = posts[0] ? makeContentPreview(posts[0].content, 80) : '';
  const description = firstExcerpt
    ? `浏览 ${siteName} #${normalizedTag} 话题下的 ${totalPosts} 条公开动态，${sort === 'hot' ? '热门内容' : '最新内容'}：${firstExcerpt}`
    : `浏览 ${siteName} #${normalizedTag} 话题下的 ${totalPosts} 条公开技术讨论与实践分享。`;

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const topicBaseUrl = buildTopicSeoUrl(
    normalizedOrigin,
    normalizedTag,
    'latest',
    1,
  );

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `#${normalizedTag}`,
    url: canonicalUrl,
    description,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: totalPosts,
      itemListElement: posts.map((post, index) => ({
        '@type': 'ListItem',
        position: offset + index + 1,
        url: `${normalizedOrigin}/posts/${encodeURIComponent(post.id)}`,
        name: extractPostHeadline(post.content, 60),
      })),
    },
  };

  const breadcrumbJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: '首页',
        item: `${normalizedOrigin}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: `#${normalizedTag}`,
        item: topicBaseUrl,
      },
    ],
  };

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const postListHtml = posts
      .map((post) => {
        const postPath = `/posts/${encodeURIComponent(post.id)}`;
        const authorPath = `/users/${encodeURIComponent(post.author_id)}`;
        const headline = extractPostHeadline(post.content, 60);
        const excerpt = makeContentPreview(post.content, 140);
        const tags = parseTagsJson(post.tags_json);
        return [
          '<li class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">',
          `<h3 class="text-base font-semibold"><a href="${escapeHtml(postPath)}">${escapeHtml(headline)}</a></h3>`,
          `<p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(excerpt)}</p>`,
          renderTagsHtml(tags),
          `<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">作者：<a href="${escapeHtml(authorPath)}">${escapeHtml(post.author_nickname)}</a> · <time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time> · ${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
          '</li>',
        ].join('');
      })
      .join('');

    const topicHomePath = buildTopicSeoPath(normalizedTag, 'latest', 1);
    const topicHotPath = buildTopicSeoPath(normalizedTag, 'hot', 1);
    const sortNavHtml = [
      '<nav aria-label="话题排序" class="mb-4 flex items-center gap-3 text-sm">',
      `<a href="${escapeHtml(topicHomePath)}"${sort === 'latest' ? ' aria-current="page"' : ''}>最新</a>`,
      `<a href="${escapeHtml(topicHotPath)}"${sort === 'hot' ? ' aria-current="page"' : ''}>最热</a>`,
      '</nav>',
    ].join('');

    let paginationNavHtml = '';
    if (isOutOfRange) {
      const lastValidPath = buildTopicSeoPath(normalizedTag, sort, totalPages);
      const links: string[] = [];
      if (lastValidPath !== topicHomePath) {
        links.push(
          `<a href="${escapeHtml(lastValidPath)}">返回第 ${totalPages} 页</a>`,
        );
      }
      links.push(`<a href="${escapeHtml(topicHomePath)}">返回话题首页</a>`);
      paginationNavHtml = `<nav aria-label="分页导航" class="mt-6 flex items-center gap-4 text-sm">${links.join('')}</nav>`;
    } else if (prevUrl || nextUrl) {
      const parts: string[] = [];
      if (page > 1) {
        const prevPath = buildTopicSeoPath(normalizedTag, sort, page - 1);
        parts.push(`<a href="${escapeHtml(prevPath)}" rel="prev">上一页</a>`);
      }
      parts.push(`<span>第 ${page} / ${totalPages} 页</span>`);
      if (page < totalPages) {
        const nextPath = buildTopicSeoPath(normalizedTag, sort, page + 1);
        parts.push(`<a href="${escapeHtml(nextPath)}" rel="next">下一页</a>`);
      }
      paginationNavHtml = `<nav aria-label="分页导航" class="mt-6 flex items-center gap-4 text-sm">${parts.join('')}</nav>`;
    }

    const sectionHeading = sort === 'hot' ? '最热动态' : '最新动态';
    const emptyText = isOutOfRange
      ? '当前页码超出范围，暂无动态'
      : '暂无公开动态';

    const topicRssPath = `/topics/${encodeURIComponent(normalizedTag)}/rss.xml`;
    fallbackHtml = [
      '<main data-edge-seo="topic" class="mx-auto max-w-3xl px-4 py-8">',
      `<header class="mb-6"><h1 class="text-2xl font-bold">#${escapeHtml(normalizedTag)}</h1><p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(description)}</p><p class="mt-1 text-xs text-slate-500 dark:text-slate-400">共 ${totalPosts} 条公开动态 · <a href="${escapeHtml(topicRssPath)}" type="application/rss+xml">订阅 #${escapeHtml(normalizedTag)} RSS</a></p></header>`,
      sortNavHtml,
      '<section aria-label="话题动态列表">',
      `<h2 class="mb-4 text-lg font-semibold">${escapeHtml(sectionHeading)}</h2>`,
      postListHtml
        ? `<ul class="space-y-4">${postListHtml}</ul>`
        : `<p>${emptyText}</p>`,
      '</section>',
      paginationNavHtml,
      '<p class="mt-6"><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    prevUrl,
    nextUrl,
    rssFeeds: [
      buildSiteRssFeedLink(origin, siteName),
      buildTopicRssFeedLink(origin, siteName, normalizedTag),
    ],
    robots: isOutOfRange || hasFilterQuery ? NOINDEX_FOLLOW_ROBOTS : undefined,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage,
    twitterCard: ogImage ? 'summary_large_image' : 'summary',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

function buildPrivateSeoDocument(
  label: string,
  origin?: string,
  includeFallbackHtml = true,
): SeoDocument {
  const title = `${label} - ${DEFAULT_SITE_NAME}`;
  return {
    status: 200,
    title,
    description: `${DEFAULT_SITE_NAME}${label}`,
    rssFeeds: origin
      ? [buildSiteRssFeedLink(origin, DEFAULT_SITE_NAME)]
      : undefined,
    robots: NOINDEX_ROBOTS,
    ogSiteName: DEFAULT_SITE_NAME,
    fallbackHtml: includeFallbackHtml
      ? `<main data-edge-seo="private"><h1>${escapeHtml(label)}</h1></main>`
      : '',
    cacheControl: PRIVATE_CACHE_CONTROL,
  };
}

export function buildHeadTagsHtml(doc: SeoDocument): string {
  const tags: string[] = [];

  tags.push(
    `<meta name="description" content="${escapeHtml(doc.description)}" />`,
  );

  if (doc.robots) {
    tags.push(`<meta name="robots" content="${escapeHtml(doc.robots)}" />`);
  }

  if (doc.canonicalUrl) {
    tags.push(
      `<link rel="canonical" href="${escapeHtml(doc.canonicalUrl)}" />`,
    );
  }

  if (doc.prevUrl) {
    tags.push(`<link rel="prev" href="${escapeHtml(doc.prevUrl)}" />`);
  }

  if (doc.nextUrl) {
    tags.push(`<link rel="next" href="${escapeHtml(doc.nextUrl)}" />`);
  }

  if (doc.rssFeeds && doc.rssFeeds.length > 0) {
    for (const feed of doc.rssFeeds) {
      if (!feed.href.trim()) continue;
      tags.push(
        `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(feed.title)}" href="${escapeHtml(feed.href)}" />`,
      );
    }
  }

  if (doc.ogType && doc.canonicalUrl) {
    const ogLocale = doc.ogLocale?.trim() || 'zh_CN';
    tags.push(
      `<meta property="og:site_name" content="${escapeHtml(doc.ogSiteName)}" />`,
    );
    tags.push(
      `<meta property="og:locale" content="${escapeHtml(ogLocale)}" />`,
    );
    tags.push(
      `<meta property="og:type" content="${escapeHtml(doc.ogType)}" />`,
    );
    tags.push(
      `<meta property="og:title" content="${escapeHtml(doc.title)}" />`,
    );
    tags.push(
      `<meta property="og:description" content="${escapeHtml(doc.description)}" />`,
    );
    tags.push(
      `<meta property="og:url" content="${escapeHtml(doc.canonicalUrl)}" />`,
    );
    if (doc.ogImage) {
      tags.push(
        `<meta property="og:image" content="${escapeHtml(doc.ogImage)}" />`,
      );
      if (doc.ogImageAlt?.trim()) {
        tags.push(
          `<meta property="og:image:alt" content="${escapeHtml(doc.ogImageAlt)}" />`,
        );
      }
    }

    if (doc.ogType === 'article') {
      if (doc.articlePublishedTime?.trim()) {
        tags.push(
          `<meta property="article:published_time" content="${escapeHtml(doc.articlePublishedTime)}" />`,
        );
      }
      if (doc.articleModifiedTime?.trim()) {
        tags.push(
          `<meta property="article:modified_time" content="${escapeHtml(doc.articleModifiedTime)}" />`,
        );
      }
    }

    const twitterCard = doc.twitterCard ?? 'summary';
    tags.push(
      `<meta name="twitter:card" content="${escapeHtml(twitterCard)}" />`,
    );
    tags.push(
      `<meta name="twitter:title" content="${escapeHtml(doc.title)}" />`,
    );
    tags.push(
      `<meta name="twitter:description" content="${escapeHtml(doc.description)}" />`,
    );
    if (doc.ogImage) {
      tags.push(
        `<meta name="twitter:image" content="${escapeHtml(doc.ogImage)}" />`,
      );
      if (doc.ogImageAlt?.trim()) {
        tags.push(
          `<meta name="twitter:image:alt" content="${escapeHtml(doc.ogImageAlt)}" />`,
        );
      }
    }
  }

  if (doc.jsonLd) {
    tags.push(
      `<script type="application/ld+json">${serializeJsonLd(doc.jsonLd)}</script>`,
    );
  }

  if (doc.extraJsonLd && doc.extraJsonLd.length > 0) {
    for (const extra of doc.extraJsonLd) {
      tags.push(
        `<script type="application/ld+json">${serializeJsonLd(extra)}</script>`,
      );
    }
  }

  return `\n    ${tags.join('\n    ')}\n  `;
}

const CRAWLER_USER_AGENT_PATTERN =
  /googlebot|google-inspectiontool|adsbot-google|mediapartners-google|bingbot|bingpreview|msnbot|baiduspider|yandex(?:bot|mobilebot|images|media)?|duckduckbot|bytespider|sogou|360spider|yisouspider|slurp|applebot|petalbot|twitterbot|facebookexternalhit|facebot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|pinterestbot|redditbot|embedly|quora link preview|skypeuripreview|vkshare|oai-searchbot|gptbot|claudebot|perplexitybot/i;

export function isCrawlerUserAgent(
  userAgent: string | null | undefined,
): boolean {
  if (!userAgent) return false;
  return CRAWLER_USER_AGENT_PATTERN.test(userAgent);
}

export function appendVaryHeader(headers: Headers, value: string): void {
  const existing = headers.get('Vary');
  if (!existing?.trim()) {
    headers.set('Vary', value);
    return;
  }
  const tokens = existing
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.includes('*')) {
    return;
  }
  const lowerValue = value.toLowerCase();
  if (tokens.some((token) => token.toLowerCase() === lowerValue)) {
    return;
  }
  headers.set('Vary', [...tokens, value].join(', '));
}

export interface ApplySeoRewriterOptions {
  injectFallbackHtml?: boolean;
  cacheStatus?: SeoCacheStatus;
}

export function applySeoRewriter(
  baseResponse: Response,
  doc: SeoDocument,
  method: string,
  options?: ApplySeoRewriterOptions,
): Response {
  const injectFallbackHtml = options?.injectFallbackHtml ?? false;
  const headers = new Headers(baseResponse.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', doc.cacheControl);
  if (options?.cacheStatus) {
    headers.set('X-Edge-Seo-Cache', options.cacheStatus);
  }
  headers.delete('Content-Length');
  headers.delete('ETag');
  if (doc.robots) {
    headers.set('X-Robots-Tag', doc.robots);
  }

  if (method === 'HEAD') {
    return new Response(null, {
      status: doc.status,
      headers,
    });
  }

  const headTagsHtml = buildHeadTagsHtml(doc);
  const responseWithStatus = new Response(baseResponse.body, {
    status: doc.status,
    headers,
  });

  let rewriter = new HTMLRewriter()
    .on('title', {
      element(element) {
        element.setInnerContent(doc.title);
      },
    })
    .on('head', {
      element(element) {
        element.append(headTagsHtml, { html: true });
      },
    });

  if (doc.rssFeeds && doc.rssFeeds.length > 0) {
    rewriter = rewriter.on(
      'link[rel="alternate"][type="application/rss+xml"]',
      {
        element(element) {
          element.remove();
        },
      },
    );
  }

  if (injectFallbackHtml && doc.fallbackHtml) {
    rewriter = rewriter.on('#root', {
      element(element) {
        element.setInnerContent(doc.fallbackHtml, { html: true });
      },
    });
  }

  return rewriter.transform(responseWithStatus);
}

interface EdgeCache {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
}

function getDefaultEdgeCache(): EdgeCache | null {
  const cacheStorage = (
    globalThis as unknown as {
      caches?: { default?: EdgeCache };
    }
  ).caches;
  const defaultCache = cacheStorage?.default;
  if (
    !defaultCache ||
    typeof defaultCache.match !== 'function' ||
    typeof defaultCache.put !== 'function'
  ) {
    return null;
  }
  return defaultCache;
}

export function buildEdgeSeoCacheKey(
  reqUrl: URL,
  routeMatch: SeoRouteMatch,
  visitorMode: SeoVisitorMode,
): Request | null {
  if (
    routeMatch.kind === 'private' ||
    routeMatch.kind === 'passthrough' ||
    routeMatch.kind === 'not_found'
  ) {
    return null;
  }

  if (routeMatch.kind === 'home' && resolveLegacyHomeTagRedirectUrl(reqUrl)) {
    return null;
  }

  const normalizedOrigin = reqUrl.origin.replace(/\/+$/, '');
  const params = new URLSearchParams();
  let pathname: string;

  if (routeMatch.kind === 'home') {
    pathname = '/';
    const { sort, page } = parseHomeSeoQuery(reqUrl.searchParams);
    if (sort === 'hot') {
      params.set('sort', 'hot');
    }
    if (page > 1) {
      params.set('page', String(page));
    }
    if (hasNonIndexableFeedQuery(reqUrl.searchParams)) {
      params.set('__filtered', '1');
    }
  } else if (routeMatch.kind === 'topic') {
    pathname = `/topics/${encodeURIComponent(routeMatch.tag)}`;
    const { sort, page } = parseHomeSeoQuery(reqUrl.searchParams);
    if (sort === 'hot') {
      params.set('sort', 'hot');
    }
    if (page > 1) {
      params.set('page', String(page));
    }
    if (hasNonIndexableFeedQuery(reqUrl.searchParams)) {
      params.set('__filtered', '1');
    }
  } else if (routeMatch.kind === 'post') {
    pathname = `/posts/${encodeURIComponent(routeMatch.id)}`;
  } else {
    pathname = `/users/${encodeURIComponent(routeMatch.id)}`;
  }

  params.set('__seo_visitor', visitorMode);
  const cacheUrl = `${normalizedOrigin}${pathname}?${params.toString()}`;
  return new Request(cacheUrl, { method: 'GET' });
}

function isCacheableSeoDocument(doc: SeoDocument): boolean {
  if (doc.status !== 200) {
    return false;
  }
  const cc = doc.cacheControl.toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) {
    return false;
  }
  return true;
}

type PublicSeoRouteMatch = Extract<
  SeoRouteMatch,
  { kind: 'home' | 'post' | 'user' | 'topic' }
>;

async function buildPublicSeoDocument(
  db: D1Database,
  origin: string,
  routeMatch: PublicSeoRouteMatch,
  searchParams: URLSearchParams,
  visitorMode: SeoVisitorMode,
): Promise<SeoDocument> {
  const options: BuildSeoDocumentOptions = { visitorMode };
  if (routeMatch.kind === 'home') {
    return await buildHomeSeoDocument(db, origin, searchParams, options);
  }
  if (routeMatch.kind === 'post') {
    return await buildPostSeoDocument(db, origin, routeMatch.id, options);
  }
  if (routeMatch.kind === 'user') {
    return await buildUserSeoDocument(db, origin, routeMatch.id, options);
  }
  return await buildTopicSeoDocument(
    db,
    origin,
    routeMatch.tag,
    searchParams,
    options,
  );
}

async function fetchBaseIndexHtml(
  assets: NonNullable<AppEnv['Bindings']['ASSETS']>,
  reqUrl: string,
): Promise<Response> {
  const shellUrl = new URL('/', reqUrl);
  const res = await assets.fetch(
    new Request(shellUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'text/html',
      },
    }),
  );
  if (res.ok) {
    return res;
  }
  const indexUrl = new URL('/index.html', reqUrl);
  return await assets.fetch(
    new Request(indexUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'text/html',
      },
    }),
  );
}

export async function handleEdgeSeoRequest(
  c: Context<AppEnv>,
): Promise<Response> {
  const assets = c.env.ASSETS;
  if (!assets) {
    return c.text('Not Found', 404);
  }

  const method = c.req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return await assets.fetch(c.req.raw);
  }

  const reqUrl = new URL(c.req.url);
  const routeMatch = classifySeoRoute(reqUrl.pathname);

  if (routeMatch.kind === 'passthrough') {
    return await assets.fetch(c.req.raw);
  }

  if (routeMatch.kind === 'home') {
    const redirectUrl = resolveLegacyHomeTagRedirectUrl(reqUrl);
    if (redirectUrl) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: redirectUrl,
          'Cache-Control': NOT_FOUND_CACHE_CONTROL,
          'X-Edge-Seo-Cache': 'BYPASS',
        },
      });
    }
  }

  const injectFallbackHtml = isCrawlerUserAgent(c.req.header('user-agent'));
  const visitorMode: SeoVisitorMode = injectFallbackHtml
    ? 'crawler'
    : 'browser';

  if (routeMatch.kind === 'not_found') {
    const baseResponse = await fetchBaseIndexHtml(assets, c.req.url);
    const contentType = baseResponse.headers.get('content-type') || '';
    if (!baseResponse.ok || !contentType.toLowerCase().includes('text/html')) {
      return baseResponse as unknown as Response;
    }
    let siteName = DEFAULT_SITE_NAME;
    try {
      const siteRow = await c.env.DB.prepare(
        'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
      ).first<SiteNameRow>();
      siteName = normalizeSiteName(siteRow ?? undefined);
    } catch {
      siteName = DEFAULT_SITE_NAME;
    }
    const notFoundDoc = buildNotFoundSeoDocument(
      siteName,
      '页面',
      reqUrl.origin,
      injectFallbackHtml,
    );
    return applySeoRewriter(baseResponse, notFoundDoc, method, {
      injectFallbackHtml,
      cacheStatus: 'BYPASS',
    });
  }

  if (routeMatch.kind === 'private') {
    const baseResponse = await fetchBaseIndexHtml(assets, c.req.url);
    const contentType = baseResponse.headers.get('content-type') || '';
    if (!baseResponse.ok || !contentType.toLowerCase().includes('text/html')) {
      return baseResponse as unknown as Response;
    }
    const privateDoc = buildPrivateSeoDocument(
      routeMatch.label,
      reqUrl.origin,
      injectFallbackHtml,
    );
    return applySeoRewriter(baseResponse, privateDoc, method, {
      injectFallbackHtml,
      cacheStatus: 'BYPASS',
    });
  }

  const edgeCache = getDefaultEdgeCache();
  const cacheKey = edgeCache
    ? buildEdgeSeoCacheKey(reqUrl, routeMatch, visitorMode)
    : null;

  if (edgeCache && cacheKey) {
    try {
      const cachedResponse = await edgeCache.match(cacheKey);
      if (cachedResponse) {
        const hitHeaders = new Headers(cachedResponse.headers);
        hitHeaders.set('X-Edge-Seo-Cache', 'HIT');
        if (method === 'HEAD') {
          return new Response(null, {
            status: cachedResponse.status,
            headers: hitHeaders,
          });
        }
        return new Response(cachedResponse.body, {
          status: cachedResponse.status,
          headers: hitHeaders,
        });
      }
    } catch (err) {
      console.error('Edge SEO cache match failed:', err);
    }
  }

  const baseResponsePromise = fetchBaseIndexHtml(assets, c.req.url);
  const docResultPromise = buildPublicSeoDocument(
    c.env.DB,
    reqUrl.origin,
    routeMatch,
    reqUrl.searchParams,
    visitorMode,
  ).then(
    (doc) => ({ ok: true as const, doc }),
    (err: unknown) => ({ ok: false as const, err }),
  );

  const [baseResponse, docResult] = await Promise.all([
    baseResponsePromise,
    docResultPromise,
  ]);

  const contentType = baseResponse.headers.get('content-type') || '';
  if (!baseResponse.ok || !contentType.toLowerCase().includes('text/html')) {
    return baseResponse;
  }

  if (!docResult.ok) {
    console.error(
      'Edge SEO D1 query failed, falling back to raw index.html:',
      docResult.err,
    );
    const fallbackHeaders = new Headers(baseResponse.headers);
    fallbackHeaders.set('Cache-Control', 'no-store');
    fallbackHeaders.set('X-Edge-Seo-Cache', 'BYPASS');
    if (method === 'HEAD') {
      return new Response(null, {
        status: baseResponse.status,
        headers: fallbackHeaders,
      });
    }
    return new Response(baseResponse.body, {
      status: baseResponse.status,
      headers: fallbackHeaders,
    });
  }

  const doc = docResult.doc;
  const shouldCache =
    Boolean(edgeCache && cacheKey) &&
    method === 'GET' &&
    isCacheableSeoDocument(doc);

  const response = applySeoRewriter(baseResponse, doc, method, {
    injectFallbackHtml,
    cacheStatus: shouldCache ? 'MISS' : 'BYPASS',
  });

  if (shouldCache && edgeCache && cacheKey) {
    const responseToCache = response.clone();
    const putPromise = edgeCache.put(cacheKey, responseToCache).catch((err) => {
      console.error('Edge SEO cache put failed:', err);
    });

    let execCtx: { waitUntil(promise: Promise<unknown>): void } | undefined;
    try {
      execCtx = c.executionCtx;
    } catch {
      execCtx = undefined;
    }

    if (execCtx) {
      execCtx.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return response;
}
