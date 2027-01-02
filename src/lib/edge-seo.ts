import type { D1Database, Fetcher } from '@cloudflare/workers-types';
import type { Context } from 'hono';
import { FEED_PAGE_SIZE } from '../../shared/feed';
import {
  hasNonIndexableFeedSearchParams,
  hasNonIndexableUserSearchParams,
  NON_INDEXABLE_FEED_FILTER_PARAMS,
  NON_INDEXABLE_USER_FILTER_PARAMS,
} from '../../shared/feed-seo-filters';
import {
  DEFAULT_SEO_HTML_LANG,
  DEFAULT_SEO_OG_LOCALE,
  getSeoLanguageMetadata,
} from '../../shared/languages';
import { buildPaginationWindow } from '../../shared/pagination';
import { extractPostHeadline } from '../../shared/post-headline';
import {
  buildModulePreloadTagsHtml,
  MAX_PUBLIC_ROUTE_MODULEPRELOADS,
  PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH,
  parsePublicRoutePreloadManifest,
  sanitizePublicRouteModulePreloads,
} from '../../shared/public-route-preload';
import {
  getLowerTopicIndexabilityThreshold,
  isIndexableTopic,
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  resolveCanonicalTopicTag,
  resolveMinIndexableNonPillarTopicPosts,
  resolveMinIndexableTopicPosts,
  resolveTopicIndexabilityThresholds,
  type TopicIndexabilityThresholds,
} from '../../shared/topic-taxonomy';
import {
  EXTERNAL_LINK_REL,
  extractUrlsFromContent,
  splitTextByUrls,
} from '../../shared/urls';
import type { AppEnv } from '../types';
import { runInBackground } from './background';
import { projectSeoProtectedContent } from './content-protection';
import { parsePostImages } from './posts-query';
import { getDefaultEdgeCache } from './public-edge-cache';
import {
  getIndexableTopicThresholdBindParams,
  INDEXABLE_TOPICS_FROM_WHERE,
} from './topic-indexability-sql';
import {
  buildRelatedTopicsStatement,
  DEFAULT_RELATED_TOPICS_LIMIT,
  filterIndexableRelatedTopics,
  mapRelatedTopicRows,
  type RelatedTopicItem,
  type RelatedTopicRow,
  resolveRelatedTopicsCandidateLimit,
} from './topics';
import { GUEST_VISIBLE_USER_CLAUSE } from './user-visibility';
import {
  isProfileLinkUrlItem,
  isValidImageUrl,
  makeContentPreview,
  parseProfileLinksJson,
} from './validation';

const DEFAULT_SITE_NAME = 'dev社区';
const PUBLIC_CACHE_CONTROL =
  'public, max-age=60, s-maxage=120, stale-while-revalidate=300';
const PRIVATE_CACHE_CONTROL = 'private, no-store';
const NOT_FOUND_CACHE_CONTROL = 'no-store';
const NOINDEX_ROBOTS = 'noindex, nofollow';
const NOINDEX_FOLLOW_ROBOTS = 'noindex, follow';
export const DEFAULT_INDEX_ROBOTS = 'index, follow, max-image-preview:large';
export const PROTECTED_MEDIA_INDEX_ROBOTS =
  'index, follow, max-image-preview:none';
export const HOME_SEO_PAGE_SIZE = FEED_PAGE_SIZE;
export const USER_SEO_PAGE_SIZE = 12;
export const TOPICS_INDEX_SEO_PAGE_SIZE = 24;
export const STARTER_PACKS_INDEX_SEO_PAGE_SIZE = 24;
export {
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  resolveMinIndexableNonPillarTopicPosts,
  resolveMinIndexableTopicPosts,
  resolveTopicIndexabilityThresholds,
};
export const DEFAULT_OG_IMAGE_PATH = '/og-default.png';
export const DEFAULT_OG_IMAGE_WIDTH = 1200;
export const DEFAULT_OG_IMAGE_HEIGHT = 630;
const CITATION_SECTION_MARKER_PATTERN = /参考出处[：:]/;

export type HomeSeoSort = 'latest' | 'hot';

export type SeoVisitorMode = 'browser' | 'crawler';

export type SeoCacheStatus = 'HIT' | 'MISS' | 'BYPASS';

export interface BuildSeoDocumentOptions {
  visitorMode?: SeoVisitorMode;
  minIndexableTopicPosts?: string | number | null;
  minIndexableNonPillarTopicPosts?: string | number | null;
}

export interface HomeSeoQuery {
  sort: HomeSeoSort;
  page: number;
}

export type SeoRouteMatch =
  | { kind: 'home' }
  | { kind: 'topics_index' }
  | { kind: 'starter_packs_index' }
  | { kind: 'post'; id: string }
  | { kind: 'user'; id: string }
  | { kind: 'starter_pack'; id: string }
  | { kind: 'curated_list'; id: string }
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
  oembedUrl?: string;
  relMeUrls?: string[];
  robots?: string;
  ogType?: 'website' | 'article' | 'profile';
  ogSiteName: string;
  ogLocale?: string;
  htmlLang?: string;
  contentLanguage?: string;
  ogImage?: string | null;
  ogImageAlt?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  articlePublishedTime?: string;
  articleModifiedTime?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  jsonLd?: Record<string, unknown>;
  extraJsonLd?: Array<Record<string, unknown>>;
  fallbackHtml: string;
  cacheControl: string;
  varyCookie?: boolean;
}

interface SiteNameRow {
  site_name: string | null;
}

interface SeoHomeImageRow {
  image_url?: string | null;
  images_json?: string | null;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
}

interface SeoHomePostRow extends SeoHomeImageRow {
  id: string;
  author_id: string;
  content: string;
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
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
}

interface SeoPostDetailRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json?: string | null;
  tags_json: string;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  language?: string | null;
  likes_count: number;
  comments_count: number;
  visible_comments_count?: number | null;
  created_at: string;
  updated_at: string | null;
  edited_at: string | null;
  visibility?: string | null;
  quoted_post_id: string | null;
  quoted_id: string | null;
  quoted_content: string | null;
  quoted_content_warning?: string | null;
  quoted_self_labels_json?: string | null;
  quoted_is_sensitive?: number | null;
  quoted_created_at: string | null;
  quoted_author_id: string | null;
  quoted_author_nickname: string | null;
  quoted_author_is_official?: number | null;
  quoted_author_is_bot?: number | null;
  author_nickname: string;
  author_avatar_url: string;
  author_is_official: number;
  author_official_badge: string;
  author_is_bot?: number | null;
  author_noindex?: number | null;
  author_hide_from_logged_out?: number | null;
}

const POST_SEO_COMMENT_LIMIT = 15;
const POST_SEO_REPLIES_PER_COMMENT_LIMIT = 3;
const POST_SEO_REPLIES_TOTAL_LIMIT =
  POST_SEO_COMMENT_LIMIT * POST_SEO_REPLIES_PER_COMMENT_LIMIT;

interface SeoPostCommentRow {
  id: string;
  content: string;
  images_json?: string | null;
  likes_count?: number | null;
  created_at: string;
  author_id: string;
  author_nickname: string;
  author_is_official?: number | null;
  author_is_bot?: number | null;
}

interface SeoPostCommentReplyRow {
  id: string;
  comment_id: string;
  content: string;
  images_json?: string | null;
  likes_count?: number | null;
  created_at: string;
  author_id: string;
  author_nickname: string;
  author_is_official?: number | null;
  author_is_bot?: number | null;
}

interface SeoPostTagStatRow {
  tag: string;
  posts_count: number;
  heat_score: number;
}

interface SeoRelatedPostRow {
  id: string;
  content: string;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  created_at: string;
  likes_count: number;
  comments_count: number;
  author_id: string;
  author_nickname: string;
  shared_tags_count?: number;
}

interface SeoTopicsIndexRow {
  tag: string;
  posts_count: number;
  heat_score: number;
  updated_at?: string | null;
}

interface SeoUserProfileRow {
  id: string;
  nickname: string;
  bio: string;
  avatar_url: string;
  banner_url?: string;
  links_json?: string;
  created_at: string;
  is_private?: number;
  noindex?: number | null;
  hide_from_logged_out?: number | null;
  is_official: number;
  official_badge: string;
  is_bot?: number | null;
}

interface SeoUserFeaturedTagRow {
  tag: string;
}

interface SeoUserPostRow {
  id: string;
  content: string;
  tags_json: string;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
}

interface SeoUserStarterPackRow {
  id: string;
  title: string;
  description: string;
  members_count: number;
}

interface SeoUserCuratedListRow {
  id: string;
  name: string;
  description: string;
  members_count: number;
}

interface SeoCuratedListPostRow {
  id: string;
  author_id: string;
  content: string;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
  author_nickname: string;
}

interface SeoStarterPackRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  creator_nickname: string;
  creator_avatar_url: string;
  creator_is_private?: number;
  creator_noindex?: number;
  creator_hide_from_logged_out?: number | null;
  creator_is_official?: number | null;
}

interface SeoStarterPacksIndexRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  creator_nickname: string;
  members_count: number;
}

interface SeoStarterPackMemberRow {
  id: string;
  nickname: string;
  bio: string;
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

export { extractPostHeadline };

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

export function isRasterOgImageUrl(
  url: string | null | undefined,
): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return !parsed.pathname.toLowerCase().endsWith('.svg');
  } catch {
    return false;
  }
}

export function extractCitationUrlsFromContent(content: string): string[] {
  if (!content) return [];
  const match = CITATION_SECTION_MARKER_PATTERN.exec(content);
  if (!match) return [];
  const sectionAfterMarker = content.slice(match.index + match[0].length);
  return extractUrlsFromContent(sectionAfterMarker);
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

export function serializeSeoImageObjects(
  images: readonly ResolvedPublicPostImage[],
  fallbackAlt?: string,
): Array<Record<string, unknown>> {
  const normalizedFallbackAlt = fallbackAlt?.trim() || '';
  return images.map((img) => {
    const imageObject: Record<string, unknown> = {
      '@type': 'ImageObject',
      url: img.url,
    };
    const caption = img.alt.trim() || normalizedFallbackAlt;
    if (caption) {
      imageObject.caption = caption;
      imageObject.description = caption;
    }
    return imageObject;
  });
}

export function renderSeoFigureImagesHtml(
  images: readonly ResolvedPublicPostImage[],
  fallbackAlt: string,
  options: { prioritizeFirst?: boolean } = {},
): string {
  const prioritizeFirst = options.prioritizeFirst === true;
  return images
    .map((img, index) => {
      const alt = img.alt.trim() || fallbackAlt;
      const loadingAttr =
        prioritizeFirst && index === 0
          ? ' fetchpriority="high"'
          : ' loading="lazy"';
      return `<figure><img src="${escapeHtml(img.url)}" alt="${escapeHtml(alt)}" referrerpolicy="no-referrer" decoding="async"${loadingAttr} /></figure>`;
    })
    .join('');
}

function normalizeSeoLikesCount(value: number | null | undefined): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.floor(numeric));
}

const SEO_BOT_ADDITIONAL_TYPE = 'https://schema.org/SoftwareApplication';

function buildSeoAuthorJsonLd(options: {
  name: string;
  url: string;
  isOfficial?: boolean;
  isBot?: boolean;
}): Record<string, unknown> {
  const author: Record<string, unknown> = {
    '@type': options.isOfficial ? 'Organization' : 'Person',
    name: options.name,
    url: options.url,
  };
  if (options.isBot) {
    author.additionalType = SEO_BOT_ADDITIONAL_TYPE;
  }
  return author;
}

function renderSeoAuthorBadgesHtml(options: {
  isOfficial?: boolean;
  officialBadge?: string | null;
  isBot?: boolean;
}): string {
  const parts: string[] = [];
  if (options.isOfficial) {
    parts.push(
      ` <span>[${escapeHtml(options.officialBadge || '官方')}]</span>`,
    );
  }
  if (options.isBot) {
    parts.push(' <span>[机器人]</span>');
  }
  return parts.join('');
}

interface NormalizedSeoReply {
  id: string;
  commentId: string;
  content: string;
  trimmedContent: string;
  images: ResolvedPublicPostImage[];
  likesCount: number;
  createdAt: string;
  authorId: string;
  authorNickname: string;
  authorIsOfficial: boolean;
  authorIsBot: boolean;
  fallbackImageAlt: string;
}

interface NormalizedSeoComment {
  id: string;
  content: string;
  trimmedContent: string;
  images: ResolvedPublicPostImage[];
  likesCount: number;
  createdAt: string;
  authorId: string;
  authorNickname: string;
  authorIsOfficial: boolean;
  authorIsBot: boolean;
  fallbackImageAlt: string;
  replies: NormalizedSeoReply[];
}

function buildSeoCommentJsonLdNode(
  item: {
    content: string;
    trimmedContent: string;
    images: ResolvedPublicPostImage[];
    likesCount: number;
    createdAt: string;
    authorId: string;
    authorNickname: string;
    authorIsOfficial: boolean;
    authorIsBot: boolean;
    fallbackImageAlt: string;
  },
  origin: string,
  url: string,
  nestedReplies?: Array<Record<string, unknown>>,
): Record<string, unknown> {
  const node: Record<string, unknown> = {
    '@type': 'Comment',
  };
  if (item.trimmedContent) {
    node.text = item.content;
  }
  node.datePublished = item.createdAt;
  node.url = url;
  node.author = buildSeoAuthorJsonLd({
    name: item.authorNickname,
    url: `${origin}/users/${encodeURIComponent(item.authorId)}`,
    isOfficial: item.authorIsOfficial,
    isBot: item.authorIsBot,
  });
  if (item.images.length > 0) {
    node.image = serializeSeoImageObjects(item.images, item.fallbackImageAlt);
  }
  node.interactionStatistic = [
    {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/LikeAction',
      userInteractionCount: item.likesCount,
    },
  ];
  if (nestedReplies && nestedReplies.length > 0) {
    node.comment = nestedReplies;
  }
  return node;
}

function renderSeoCommentBodyHtml(item: {
  content: string;
  trimmedContent: string;
  images: ResolvedPublicPostImage[];
  likesCount: number;
  createdAt: string;
  authorId: string;
  authorNickname: string;
  authorIsBot?: boolean;
  fallbackImageAlt: string;
}): string {
  const authorHref = `/users/${encodeURIComponent(item.authorId)}`;
  const badgeHtml = renderSeoAuthorBadgesHtml({ isBot: item.authorIsBot });
  const metaHtml = `<p><a href="${escapeHtml(authorHref)}">${escapeHtml(item.authorNickname)}</a>${badgeHtml} · <time datetime="${escapeHtml(item.createdAt)}">${escapeHtml(item.createdAt)}</time> · ${item.likesCount} 赞</p>`;
  const textHtml = item.trimmedContent
    ? `<p>${escapeHtml(item.content)}</p>`
    : '';
  const imagesHtml =
    item.images.length > 0
      ? renderSeoFigureImagesHtml(item.images, item.fallbackImageAlt)
      : '';
  return `${metaHtml}${textHtml}${imagesHtml}`;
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
  if (normalized === '/search') {
    return { kind: 'private', label: '站内搜索' };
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
  if (normalized === '/settings' || normalized.startsWith('/settings/')) {
    return { kind: 'private', label: '设置中心' };
  }
  if (normalized.startsWith('/moderation-lists/')) {
    const rest = normalized.slice('/moderation-lists/'.length);
    if (!rest || rest.includes('/')) {
      return { kind: 'not_found' };
    }
    return { kind: 'private', label: '治理名单' };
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

  if (normalized === '/starter-packs') {
    return { kind: 'starter_packs_index' };
  }

  if (normalized.startsWith('/starter-packs/')) {
    const rest = normalized.slice('/starter-packs/'.length);
    if (!rest || rest.includes('/')) {
      return { kind: 'not_found' };
    }
    const id = safeDecodeParam(rest);
    return { kind: 'starter_pack', id: id ?? '' };
  }

  if (normalized.startsWith('/lists/')) {
    const rest = normalized.slice('/lists/'.length);
    if (!rest || rest.includes('/')) {
      return { kind: 'not_found' };
    }
    const id = safeDecodeParam(rest);
    return { kind: 'curated_list', id: id ?? '' };
  }

  if (normalized === '/topics') {
    return { kind: 'topics_index' };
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

export function renderTagsHtml(
  tags: string[],
  indexableTags?: ReadonlySet<string>,
): string {
  const normalizedTags = tags.map((tag) => tag.trim()).filter(Boolean);
  if (normalizedTags.length === 0) return '';
  const items = normalizedTags
    .map((tag) => {
      if (indexableTags && !indexableTags.has(tag)) {
        return `<li><span>#${escapeHtml(tag)}</span></li>`;
      }
      const topicPath = `/topics/${encodeURIComponent(tag)}`;
      return `<li><a href="${escapeHtml(topicPath)}">#${escapeHtml(tag)}</a></li>`;
    })
    .join('');
  return `<ul aria-label="话题标签">${items}</ul>`;
}

const INDEXABLE_TAGS_BATCH_CHUNK_SIZE = 90;

async function fetchIndexableTagsForPosts(
  db: D1Database,
  posts: ReadonlyArray<{ tags_json?: string | null }>,
  thresholds: TopicIndexabilityThresholds,
): Promise<ReadonlySet<string>> {
  const uniqueTags: string[] = [];
  const seen = new Set<string>();
  for (const post of posts) {
    for (const rawTag of parseTagsJson(post.tags_json ?? '[]')) {
      const tag = rawTag.trim();
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        uniqueTags.push(tag);
      }
    }
  }
  if (uniqueTags.length === 0) {
    return new Set<string>();
  }

  const thresholdParams = getIndexableTopicThresholdBindParams(thresholds);
  const indexable = new Set<string>();
  for (
    let offset = 0;
    offset < uniqueTags.length;
    offset += INDEXABLE_TAGS_BATCH_CHUNK_SIZE
  ) {
    const chunk = uniqueTags.slice(
      offset,
      offset + INDEXABLE_TAGS_BATCH_CHUNK_SIZE,
    );
    const placeholders = chunk.map(() => '?').join(', ');
    const result = await db
      .prepare(
        `SELECT ts.tag, ts.posts_count
         ${INDEXABLE_TOPICS_FROM_WHERE}
           AND ts.tag IN (${placeholders})`,
      )
      .bind(...thresholdParams, ...chunk)
      .all<{ tag: string; posts_count?: number | string | null }>();
    for (const row of result?.results ?? []) {
      const tag = (row.tag ?? '').trim();
      if (!tag) continue;
      const postsCount = Number(
        row.posts_count ?? thresholds.nonPillarMinPosts,
      );
      if (isIndexableTopic(tag, postsCount, thresholds)) {
        indexable.add(tag);
      }
    }
  }
  return indexable;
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

export { NON_INDEXABLE_FEED_FILTER_PARAMS, NON_INDEXABLE_USER_FILTER_PARAMS };

export function hasNonIndexableFeedQuery(
  searchParams: URLSearchParams,
): boolean {
  return hasNonIndexableFeedSearchParams(searchParams);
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

export function resolveCanonicalTopicRedirectUrl(
  reqUrl: URL,
  rawTag: string,
): string | null {
  const trimmed = rawTag.trim();
  if (!trimmed) {
    return null;
  }
  const canonicalTag = resolveCanonicalTopicTag(trimmed);
  if (!canonicalTag || canonicalTag === trimmed) {
    return null;
  }
  return `${normalizeOrigin(reqUrl.origin)}/topics/${encodeURIComponent(canonicalTag)}${reqUrl.search}`;
}

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, '');
}

function buildFeedSeoPath(
  basePath: string,
  sort: HomeSeoSort,
  page: number,
): string {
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

function buildFeedSeoUrl(
  origin: string,
  basePath: string,
  sort: HomeSeoSort,
  page: number,
): string {
  return `${normalizeOrigin(origin)}${buildFeedSeoPath(basePath, sort, page)}`;
}

export function hasNonIndexableUserQuery(
  searchParams?: URLSearchParams,
): boolean {
  return hasNonIndexableUserSearchParams(searchParams);
}

export function parseUserSeoPage(searchParams?: URLSearchParams): number {
  const rawPage = searchParams?.get('page');
  if (rawPage && /^\d+$/.test(rawPage)) {
    const parsed = Number.parseInt(rawPage, 10);
    if (
      Number.isSafeInteger(parsed) &&
      parsed >= 1 &&
      Number.isSafeInteger((parsed - 1) * USER_SEO_PAGE_SIZE)
    ) {
      return parsed;
    }
  }
  return 1;
}

function buildUserSeoPath(userId: string, page: number): string {
  const basePath = `/users/${encodeURIComponent(userId)}`;
  return Number.isSafeInteger(page) && page > 1
    ? `${basePath}?page=${page}`
    : basePath;
}

export function buildUserSeoUrl(
  origin: string,
  userId: string,
  page = 1,
): string {
  return `${normalizeOrigin(origin)}${buildUserSeoPath(userId, page)}`;
}

export function buildTopicSeoUrl(
  origin: string,
  tag: string,
  sort: HomeSeoSort,
  page: number,
): string {
  return buildFeedSeoUrl(
    origin,
    `/topics/${encodeURIComponent(tag)}`,
    sort,
    page,
  );
}

const NON_INDEXABLE_TOPICS_INDEX_PARAMS = [
  'q',
  'sort',
  'tag',
  'author',
  'since',
  'until',
  'listId',
  'lang',
] as const;

export function parseTopicsIndexSeoPage(
  searchParams?: URLSearchParams,
): number {
  const rawPage = searchParams?.get('page');
  if (rawPage && /^\d+$/.test(rawPage)) {
    const parsed = Number.parseInt(rawPage, 10);
    if (
      Number.isSafeInteger(parsed) &&
      parsed >= 1 &&
      Number.isSafeInteger((parsed - 1) * TOPICS_INDEX_SEO_PAGE_SIZE)
    ) {
      return parsed;
    }
  }
  return 1;
}

export function hasNonIndexableTopicsIndexQuery(
  searchParams: URLSearchParams,
): boolean {
  for (const key of NON_INDEXABLE_TOPICS_INDEX_PARAMS) {
    if (searchParams.getAll(key).some((value) => value.trim().length > 0)) {
      return true;
    }
  }
  return false;
}

function buildTopicsIndexSeoPath(page: number): string {
  return Number.isSafeInteger(page) && page > 1
    ? `/topics?page=${page}`
    : '/topics';
}

export function buildTopicsIndexSeoUrl(origin: string, page = 1): string {
  return `${normalizeOrigin(origin)}${buildTopicsIndexSeoPath(page)}`;
}

export function buildSiteRssUrl(origin: string): string {
  return `${normalizeOrigin(origin)}/rss.xml`;
}

export function buildTopicRssUrl(origin: string, tag: string): string {
  return `${normalizeOrigin(origin)}/topics/${encodeURIComponent(tag)}/rss.xml`;
}

export function buildUserRssUrl(origin: string, userId: string): string {
  return `${normalizeOrigin(origin)}/users/${encodeURIComponent(userId)}/rss.xml`;
}

interface FeedListContext {
  basePath: string;
  sort: HomeSeoSort;
  page: number;
  totalPages: number;
  isOutOfRange: boolean;
  hasFilterQuery: boolean;
}

function buildFeedPaginationLinks(
  origin: string,
  ctx: FeedListContext,
): { canonicalUrl: string; prevUrl?: string; nextUrl?: string } {
  const { basePath, sort, page, totalPages, isOutOfRange, hasFilterQuery } =
    ctx;
  const isNonCanonicalView = hasFilterQuery || sort === 'hot' || isOutOfRange;
  const canonicalUrl = isNonCanonicalView
    ? buildFeedSeoUrl(origin, basePath, 'latest', 1)
    : buildFeedSeoUrl(origin, basePath, sort, page);
  const prevUrl =
    !isOutOfRange && !isNonCanonicalView && page > 1
      ? buildFeedSeoUrl(origin, basePath, sort, page - 1)
      : undefined;
  const nextUrl =
    !isOutOfRange && !isNonCanonicalView && page < totalPages
      ? buildFeedSeoUrl(origin, basePath, sort, page + 1)
      : undefined;
  return { canonicalUrl, prevUrl, nextUrl };
}

function renderFeedPostListHtml(
  posts: readonly SeoHomePostRow[],
  indexableTags?: ReadonlySet<string>,
): string {
  return posts
    .map((post) => {
      const postPath = `/posts/${encodeURIComponent(post.id)}`;
      const authorPath = `/users/${encodeURIComponent(post.author_id)}`;
      const protection = projectSeoProtectedContent({
        content: post.content,
        contentWarning: post.content_warning,
        selfLabels: post.self_labels_json,
        isSensitive: post.is_sensitive,
      });
      const headline = extractPostHeadline(
        protection.isProtected ? protection.noticeText : post.content,
        60,
      );
      const excerpt = makeContentPreview(
        protection.isProtected ? protection.noticeText : post.content,
        140,
      );
      const tags = parseTagsJson(post.tags_json);
      return [
        '<li class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">',
        `<h3 class="text-base font-semibold"><a href="${escapeHtml(postPath)}">${escapeHtml(headline)}</a></h3>`,
        `<p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(excerpt)}</p>`,
        renderTagsHtml(tags, indexableTags),
        `<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">作者：<a href="${escapeHtml(authorPath)}">${escapeHtml(post.author_nickname)}</a> · <time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time> · ${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
        '</li>',
      ].join('');
    })
    .join('');
}

function renderFeedSortNavHtml(
  basePath: string,
  sort: HomeSeoSort,
  ariaLabel: string,
): string {
  const hotPath = buildFeedSeoPath(basePath, 'hot', 1);
  return [
    `<nav aria-label="${escapeHtml(ariaLabel)}" class="mb-4 flex items-center gap-3 text-sm">`,
    `<a href="${escapeHtml(basePath)}"${sort === 'latest' ? ' aria-current="page"' : ''}>最新</a>`,
    `<a href="${escapeHtml(hotPath)}" rel="nofollow"${sort === 'hot' ? ' aria-current="page"' : ''}>最热</a>`,
    '</nav>',
  ].join('');
}

interface RenderWindowedPaginationNavOptions {
  page: number;
  totalPages: number;
  isOutOfRange: boolean;
  hasPaginationLinks: boolean;
  buildPagePath: (targetPage: number) => string;
  rootPath: string;
  rootLabel: string;
  navClassName?: string;
}

function renderWindowedPaginationNavHtml(
  options: RenderWindowedPaginationNavOptions,
): string {
  const {
    page,
    totalPages,
    isOutOfRange,
    hasPaginationLinks,
    buildPagePath,
    rootPath,
    rootLabel,
    navClassName,
  } = options;
  const classAttr = navClassName ? ` class="${escapeHtml(navClassName)}"` : '';

  if (isOutOfRange) {
    const lastValidPath = buildPagePath(totalPages);
    const links: string[] = [];
    if (lastValidPath !== rootPath) {
      links.push(
        `<a href="${escapeHtml(lastValidPath)}">返回第 ${totalPages} 页</a>`,
      );
    }
    links.push(
      `<a href="${escapeHtml(rootPath)}">${escapeHtml(rootLabel)}</a>`,
    );
    return `<nav aria-label="分页导航"${classAttr}>${links.join('')}</nav>`;
  }

  if (!hasPaginationLinks || totalPages <= 1) {
    return '';
  }

  const paginationWindow = buildPaginationWindow(page, totalPages);
  if (paginationWindow.items.length === 0) {
    return '';
  }

  const parts: string[] = [];
  if (paginationWindow.prevPage !== null) {
    parts.push(
      `<a href="${escapeHtml(buildPagePath(paginationWindow.prevPage))}" rel="prev">上一页</a>`,
    );
  }
  for (const item of paginationWindow.items) {
    if (item.type === 'ellipsis') {
      parts.push('<span aria-hidden="true">…</span>');
    } else if (item.isCurrent) {
      parts.push(`<span aria-current="page">${item.page}</span>`);
    } else {
      parts.push(
        `<a href="${escapeHtml(buildPagePath(item.page))}">${item.page}</a>`,
      );
    }
  }
  if (paginationWindow.nextPage !== null) {
    parts.push(
      `<a href="${escapeHtml(buildPagePath(paginationWindow.nextPage))}" rel="next">下一页</a>`,
    );
  }
  return `<nav aria-label="分页导航"${classAttr}>${parts.join('')}</nav>`;
}

function renderFeedPaginationNavHtml(
  ctx: FeedListContext,
  hasPaginationLinks: boolean,
  rootLabel: string,
): string {
  const { basePath, sort, page, totalPages, isOutOfRange } = ctx;
  return renderWindowedPaginationNavHtml({
    page,
    totalPages,
    isOutOfRange,
    hasPaginationLinks,
    buildPagePath: (targetPage) => buildFeedSeoPath(basePath, sort, targetPage),
    rootPath: basePath,
    rootLabel,
    navClassName: 'mt-6 flex flex-wrap items-center gap-3 text-sm',
  });
}

function renderFeedSectionHtml(
  posts: readonly SeoHomePostRow[],
  sort: HomeSeoSort,
  isOutOfRange: boolean,
  sectionAriaLabel: string,
  indexableTags?: ReadonlySet<string>,
): string {
  const postListHtml = renderFeedPostListHtml(posts, indexableTags);
  const sectionHeading = sort === 'hot' ? '最热动态' : '最新动态';
  const emptyText = isOutOfRange
    ? '当前页码超出范围，暂无动态'
    : '暂无公开动态';
  return [
    `<section aria-label="${escapeHtml(sectionAriaLabel)}">`,
    `<h2 class="mb-4 text-lg font-semibold">${escapeHtml(sectionHeading)}</h2>`,
    postListHtml
      ? `<ul class="space-y-4">${postListHtml}</ul>`
      : `<p>${emptyText}</p>`,
    '</section>',
  ].join('');
}

function findFirstPublicOgImage(
  rows: ReadonlyArray<{
    image_url?: string | null;
    images_json?: string | null;
    content_warning?: string | null;
    self_labels_json?: string | null;
    is_sensitive?: number | null;
  }>,
  origin: string,
): { url: string; alt: string } | null {
  for (const row of rows) {
    const protection = projectSeoProtectedContent({
      contentWarning: row.content_warning,
      selfLabels: row.self_labels_json,
      isSensitive: row.is_sensitive,
    });
    if (protection.isProtected) {
      continue;
    }
    const resolved = resolvePublicPostImages(
      row.images_json,
      row.image_url,
      origin,
    )[0];
    if (resolved) {
      return resolved;
    }
  }
  return null;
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

export function buildUserRssFeedLink(
  origin: string,
  siteName: string,
  userId: string,
  nickname: string,
): RssFeedLink {
  return {
    title: `${nickname}的动态 - ${siteName} RSS`,
    href: buildUserRssUrl(origin, userId),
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
  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: options?.minIndexableTopicPosts,
    minIndexableNonPillarTopicPosts: options?.minIndexableNonPillarTopicPosts,
  });
  const effectiveParams = searchParams ?? new URLSearchParams();
  const { sort, page } = parseHomeSeoQuery(effectiveParams);
  const hasFilterQuery = hasNonIndexableFeedQuery(effectiveParams);
  const offset = (page - 1) * HOME_SEO_PAGE_SIZE;

  const orderByClause =
    sort === 'hot'
      ? 'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC'
      : 'ORDER BY p.created_at DESC';

  let siteName: string;
  let totalPages: number;
  let isOutOfRange: boolean;
  let posts: SeoHomePostRow[] = [];
  let ogImageRows: ReadonlyArray<SeoHomeImageRow> = [];

  if (includeFallbackHtml) {
    const [siteResult, countResult, postsResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db.prepare(
        `SELECT COUNT(*) AS cnt
       FROM posts p
       JOIN users u ON u.id = p.author_id
       WHERE p.visibility = 'public'
         AND u.status = 'active'
         AND u.noindex = 0
         AND u.hide_from_logged_out = 0`,
      ),
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                p.content_warning, p.self_labels_json, p.is_sensitive,
                p.likes_count, p.comments_count, p.created_at,
                u.nickname AS author_nickname
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.visibility = 'public'
           AND u.status = 'active'
           AND u.noindex = 0
           AND u.hide_from_logged_out = 0
         ${orderByClause}
         LIMIT ? OFFSET ?`,
        )
        .bind(HOME_SEO_PAGE_SIZE, offset),
    ]);

    siteName = normalizeSiteName(
      siteResult?.results?.[0] as SiteNameRow | undefined,
    );
    const totalPosts = Number(
      (countResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
    );
    totalPages = Math.max(1, Math.ceil(totalPosts / HOME_SEO_PAGE_SIZE));
    isOutOfRange = page > 1 && page > totalPages;
    posts = isOutOfRange
      ? []
      : ((postsResult?.results ?? []) as SeoHomePostRow[]);
    ogImageRows = posts;
  } else {
    const [siteResult, postsResult] = await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT p.image_url, p.images_json, p.content_warning, p.self_labels_json, p.is_sensitive
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.visibility = 'public'
           AND u.status = 'active'
           AND u.noindex = 0
           AND u.hide_from_logged_out = 0
         ${orderByClause}
         LIMIT ? OFFSET ?`,
        )
        .bind(HOME_SEO_PAGE_SIZE + 1, offset),
    ]);

    siteName = normalizeSiteName(
      siteResult?.results?.[0] as SiteNameRow | undefined,
    );
    const rawRows = (postsResult?.results ?? []) as SeoHomeImageRow[];
    const hasNextPage = rawRows.length > HOME_SEO_PAGE_SIZE;
    isOutOfRange = page > 1 && rawRows.length === 0;
    totalPages = isOutOfRange ? 1 : hasNextPage ? page + 1 : page;
    ogImageRows = isOutOfRange ? [] : rawRows.slice(0, HOME_SEO_PAGE_SIZE);
  }

  const feedCtx: FeedListContext = {
    basePath: '/',
    sort,
    page,
    totalPages,
    isOutOfRange,
    hasFilterQuery,
  };
  const { canonicalUrl, prevUrl, nextUrl } = buildFeedPaginationLinks(
    origin,
    feedCtx,
  );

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

  const normalizedOrigin = normalizeOrigin(origin);
  let fallbackHtml = '';
  const defaultHomeOgImage = `${normalizedOrigin}${DEFAULT_OG_IMAGE_PATH}`;
  const firstHomeOgImage = findFirstPublicOgImage(ogImageRows, origin);
  const homeOgImage = firstHomeOgImage?.url ?? defaultHomeOgImage;
  const homeOgImageAlt =
    firstHomeOgImage?.alt.trim() || `${siteName} - 开发者技术社区`;

  if (includeFallbackHtml) {
    const indexableTags = await fetchIndexableTagsForPosts(
      db,
      posts,
      topicThresholds,
    );
    const sectionAriaLabel = sort === 'hot' ? '最热公开帖子' : '最新公开帖子';
    fallbackHtml = [
      '<main data-edge-seo="home" class="mx-auto max-w-3xl px-4 py-8">',
      `<header class="mb-6"><h1 class="text-2xl font-bold">${escapeHtml(siteName)}</h1><p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(description)}</p><p class="mt-1 text-xs text-slate-500 dark:text-slate-400"><a href="/topics">热门话题目录</a> · <a href="/starter-packs">推荐关注包</a> · <a href="/rss.xml" type="application/rss+xml">RSS 订阅</a></p></header>`,
      renderFeedSortNavHtml('/', sort, '动态流排序'),
      renderFeedSectionHtml(
        posts,
        sort,
        isOutOfRange,
        sectionAriaLabel,
        indexableTags,
      ),
      renderFeedPaginationNavHtml(
        feedCtx,
        Boolean(prevUrl || nextUrl),
        '返回首页',
      ),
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
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    robots:
      isOutOfRange || hasFilterQuery || sort === 'hot'
        ? NOINDEX_FOLLOW_ROBOTS
        : undefined,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage: homeOgImage,
    ogImageAlt: homeOgImageAlt,
    twitterCard: homeOgImage ? 'summary_large_image' : 'summary',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: `${normalizedOrigin}/`,
      description,
    },
    extraJsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: siteName,
        url: `${normalizedOrigin}/`,
        logo: {
          '@type': 'ImageObject',
          url: defaultHomeOgImage,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
        },
      },
    ],
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

function buildNotFoundSeoDocument(
  siteName: string,
  entityLabel: '页面' | '帖子' | '用户' | '话题' | '关注包' | '列表',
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

interface LoggedOutRestrictedSeoDocumentOptions {
  origin: string;
  siteName: string;
  includeFallbackHtml: boolean;
  dataEdgeSeo:
    | 'post-restricted'
    | 'user-restricted'
    | 'starter-pack-restricted'
    | 'curated-list-restricted';
  title: string;
  heading: string;
  description: string;
}

function buildLoggedOutRestrictedSeoDocument({
  origin,
  siteName,
  includeFallbackHtml,
  dataEdgeSeo,
  title,
  heading,
  description,
}: LoggedOutRestrictedSeoDocumentOptions): SeoDocument {
  const fallbackHtml = includeFallbackHtml
    ? [
        `<main data-edge-seo="${escapeHtml(dataEdgeSeo)}">`,
        `<h1>${escapeHtml(heading)}</h1>`,
        `<p>${escapeHtml(description)}</p>`,
        '<p><a href="/">返回社区首页</a></p>',
        '</main>',
      ].join('')
    : '';

  return {
    status: 200,
    title,
    description,
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    robots: NOINDEX_ROBOTS,
    ogSiteName: siteName,
    twitterCard: 'summary',
    fallbackHtml,
    cacheControl: PRIVATE_CACHE_CONTROL,
    varyCookie: true,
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
  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: options?.minIndexableTopicPosts,
    minIndexableNonPillarTopicPosts: options?.minIndexableNonPillarTopicPosts,
  });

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

  const batchStatements = [
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db
      .prepare(
        `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                p.content_warning, p.self_labels_json, p.is_sensitive,
                p.language, p.likes_count, p.comments_count,
                (SELECT COUNT(*)
                 FROM comments vc
                 JOIN users cu ON cu.id = vc.author_id
                 WHERE vc.post_id = p.id
                   AND vc.hidden_by_author = 0
                   AND ${GUEST_VISIBLE_USER_CLAUSE('cu')}) AS visible_comments_count,
                p.created_at,
                p.updated_at, p.edited_at, p.visibility, p.quoted_post_id,
                qp.id AS quoted_id,
                qp.content AS quoted_content,
                qp.content_warning AS quoted_content_warning,
                qp.self_labels_json AS quoted_self_labels_json,
                qp.is_sensitive AS quoted_is_sensitive,
                qp.created_at AS quoted_created_at,
                qp.author_id AS quoted_author_id,
                qu.nickname AS quoted_author_nickname,
                CASE WHEN qoa.user_id IS NOT NULL THEN 1 ELSE 0 END AS quoted_author_is_official,
                COALESCE(qu.is_bot, 0) AS quoted_author_is_bot,
                u.nickname AS author_nickname,
                COALESCE(up.avatar_url, '') AS author_avatar_url,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                COALESCE(oa.badge_label, '') AS author_official_badge,
                COALESCE(u.is_bot, 0) AS author_is_bot,
                COALESCE(u.noindex, 0) AS author_noindex,
                COALESCE(u.hide_from_logged_out, 0) AS author_hide_from_logged_out
         FROM posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         LEFT JOIN posts qp ON qp.id = p.quoted_post_id
           AND qp.visibility != 'followers'
           AND NOT EXISTS (
             SELECT 1
             FROM detached_quotes dq
             WHERE dq.quoted_post_id = qp.id
               AND dq.quoting_post_id = p.id
           )
         LEFT JOIN users qu ON qu.id = qp.author_id
           AND qu.status = 'active'
           AND COALESCE(qu.hide_from_logged_out, 0) = 0
         LEFT JOIN official_accounts qoa ON qoa.user_id = qu.id
         WHERE p.id = ?
           AND p.visibility != 'followers'
           AND u.status = 'active'
         LIMIT 1`,
      )
      .bind(postId),
    db
      .prepare(
        `SELECT c.id, c.content, c.images_json,
                COALESCE(c.likes_count, 0) AS likes_count,
                c.created_at,
                u.id AS author_id, u.nickname AS author_nickname,
                CASE WHEN coa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                COALESCE(u.is_bot, 0) AS author_is_bot
         FROM comments c
         JOIN users u ON u.id = c.author_id
         LEFT JOIN official_accounts coa ON coa.user_id = u.id
         WHERE c.post_id = ?
           AND c.hidden_by_author = 0
           AND ${GUEST_VISIBLE_USER_CLAUSE('u')}
         ORDER BY c.created_at ASC, c.id ASC
         LIMIT ${POST_SEO_COMMENT_LIMIT}`,
      )
      .bind(postId),
    db
      .prepare(
        `SELECT ts.tag, ts.posts_count, ts.heat_score
         FROM post_tags pt
         JOIN topic_stats ts ON ts.tag = pt.tag
         WHERE pt.post_id = ?
         ORDER BY ts.heat_score DESC, ts.posts_count DESC, ts.tag ASC`,
      )
      .bind(postId),
    db
      .prepare(
        `WITH visible_comments AS MATERIALIZED (
           SELECT pc.id
           FROM comments pc
           JOIN users cu ON cu.id = pc.author_id
           WHERE pc.post_id = ?
             AND pc.hidden_by_author = 0
             AND ${GUEST_VISIBLE_USER_CLAUSE('cu')}
           ORDER BY pc.created_at ASC, pc.id ASC
           LIMIT ${POST_SEO_COMMENT_LIMIT}
         ),
         ranked_replies AS (
           SELECT r.id, r.comment_id, r.content, r.images_json,
                  COALESCE(r.likes_count, 0) AS likes_count,
                  r.created_at,
                  u.id AS author_id, u.nickname AS author_nickname,
                  CASE WHEN roa.user_id IS NOT NULL THEN 1 ELSE 0 END AS author_is_official,
                  COALESCE(u.is_bot, 0) AS author_is_bot,
                  ROW_NUMBER() OVER (
                    PARTITION BY r.comment_id
                    ORDER BY r.created_at ASC, r.id ASC
                  ) AS rn
           FROM visible_comments vc
           CROSS JOIN comment_replies r
             ON r.comment_id = vc.id
            AND r.hidden_by_author = 0
           CROSS JOIN users u ON u.id = r.author_id
           LEFT JOIN official_accounts roa ON roa.user_id = u.id
           WHERE +r.post_id = ?
             AND ${GUEST_VISIBLE_USER_CLAUSE('u')}
         )
         SELECT id, comment_id, content, images_json, likes_count, created_at,
                author_id, author_nickname, author_is_official, author_is_bot
         FROM ranked_replies
         WHERE rn <= ${POST_SEO_REPLIES_PER_COMMENT_LIMIT}
         ORDER BY created_at ASC, id ASC
         LIMIT ${POST_SEO_REPLIES_TOTAL_LIMIT}`,
      )
      .bind(postId, postId),
  ];

  if (includeFallbackHtml) {
    batchStatements.push(
      db
        .prepare(
          `SELECT p.id, p.content, p.content_warning, p.self_labels_json, p.is_sensitive,
                  p.created_at, p.likes_count, p.comments_count,
                  u.id AS author_id, u.nickname AS author_nickname,
                  COUNT(*) AS shared_tags_count
           FROM post_tags pt1
           CROSS JOIN post_tags pt2 ON pt2.tag = pt1.tag AND pt2.post_id != pt1.post_id
           CROSS JOIN posts p ON p.id = pt2.post_id
           CROSS JOIN users u ON u.id = p.author_id
           WHERE pt1.post_id = ?
             AND p.visibility = 'public'
             AND u.status = 'active'
             AND u.noindex = 0
             AND u.hide_from_logged_out = 0
           GROUP BY p.id
           ORDER BY shared_tags_count DESC, p.likes_count DESC, p.created_at DESC
           LIMIT 5`,
        )
        .bind(postId),
    );
  }

  const [
    siteResult,
    postResult,
    commentsResult,
    topicStatsResult,
    commentRepliesResult,
    relatedPostsResult,
  ] = await db.batch(batchStatements);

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

  if (post.author_hide_from_logged_out === 1) {
    return buildLoggedOutRestrictedSeoDocument({
      origin,
      siteName,
      includeFallbackHtml,
      dataEdgeSeo: 'post-restricted',
      title: `登录查看动态 - ${siteName}`,
      heading: '请登录后查看该动态',
      description: `该动态作者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看完整内容。`,
    });
  }

  const comments = (commentsResult?.results ?? []) as SeoPostCommentRow[];
  const commentReplies = (commentRepliesResult?.results ??
    []) as SeoPostCommentReplyRow[];
  const visibleCommentIds = new Set(comments.map((comment) => comment.id));
  const repliesByCommentId = new Map<string, NormalizedSeoReply[]>();
  for (const reply of commentReplies) {
    if (!reply.comment_id || !visibleCommentIds.has(reply.comment_id)) continue;
    const existing = repliesByCommentId.get(reply.comment_id) ?? [];
    if (existing.length >= POST_SEO_REPLIES_PER_COMMENT_LIMIT) continue;
    const content = reply.content ?? '';
    const trimmedContent = content.trim();
    const images = resolvePublicPostImages(reply.images_json, null, origin);
    if (!trimmedContent && images.length === 0) continue;
    existing.push({
      id: reply.id,
      commentId: reply.comment_id,
      content,
      trimmedContent,
      images,
      likesCount: normalizeSeoLikesCount(reply.likes_count),
      createdAt: reply.created_at,
      authorId: reply.author_id,
      authorNickname: reply.author_nickname,
      authorIsOfficial: reply.author_is_official === 1,
      authorIsBot: reply.author_is_bot === 1,
      fallbackImageAlt: `${reply.author_nickname} 的回复配图`,
    });
    repliesByCommentId.set(reply.comment_id, existing);
  }
  const normalizedComments: NormalizedSeoComment[] = [];
  for (const comment of comments) {
    const content = comment.content ?? '';
    const trimmedContent = content.trim();
    const images = resolvePublicPostImages(comment.images_json, null, origin);
    const replies = repliesByCommentId.get(comment.id) ?? [];
    if (!trimmedContent && images.length === 0 && replies.length === 0) {
      continue;
    }
    normalizedComments.push({
      id: comment.id,
      content,
      trimmedContent,
      images,
      likesCount: normalizeSeoLikesCount(comment.likes_count),
      createdAt: comment.created_at,
      authorId: comment.author_id,
      authorNickname: comment.author_nickname,
      authorIsOfficial: comment.author_is_official === 1,
      authorIsBot: comment.author_is_bot === 1,
      fallbackImageAlt: `${comment.author_nickname} 的评论配图`,
      replies,
    });
  }
  const visibleCommentsCount =
    typeof post.visible_comments_count === 'number' &&
    Number.isFinite(post.visible_comments_count)
      ? Math.max(0, post.visible_comments_count)
      : post.comments_count;
  const tags = parseTagsJson(post.tags_json);
  const normalizedTags = tags.map((tag) => tag.trim()).filter(Boolean);
  const tagOrderMap = new Map<string, number>();
  normalizedTags.forEach((tag, index) => {
    if (!tagOrderMap.has(tag)) {
      tagOrderMap.set(tag, index);
    }
  });
  const topicStatsRows = (topicStatsResult?.results ??
    []) as SeoPostTagStatRow[];
  const indexableTagCandidates = topicStatsRows
    .map((row) => ({
      tag: (row.tag ?? '').trim(),
      postsCount: Number(row.posts_count ?? 0),
      heatScore: Number(row.heat_score ?? 0),
    }))
    .filter(
      (row) =>
        row.tag.length > 0 &&
        isIndexableTopic(row.tag, row.postsCount, topicThresholds) &&
        (tagOrderMap.size === 0 || tagOrderMap.has(row.tag)),
    )
    .sort((a, b) => {
      if (b.heatScore !== a.heatScore) return b.heatScore - a.heatScore;
      if (b.postsCount !== a.postsCount) return b.postsCount - a.postsCount;
      const orderA = tagOrderMap.get(a.tag) ?? Number.MAX_SAFE_INTEGER;
      const orderB = tagOrderMap.get(b.tag) ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return a.tag.localeCompare(b.tag);
    });
  const primaryTag = indexableTagCandidates[0]?.tag ?? null;
  const indexableTags = new Set(indexableTagCandidates.map((item) => item.tag));
  const relatedPosts = includeFallbackHtml
    ? ((relatedPostsResult?.results ?? []) as SeoRelatedPostRow[]).filter(
        (item) => item.id && item.id !== post.id,
      )
    : [];
  const postProtection = projectSeoProtectedContent({
    content: post.content,
    contentWarning: post.content_warning,
    selfLabels: post.self_labels_json,
    isSensitive: post.is_sensitive,
  });
  const headline = extractPostHeadline(
    postProtection.isProtected ? postProtection.noticeText : post.content,
    60,
  );
  const title = `${headline} - ${post.author_nickname} | ${siteName}`;
  const description = makeContentPreview(
    postProtection.isProtected ? postProtection.noticeText : post.content,
    160,
  );
  const canonicalUrl = `${origin}/posts/${encodeURIComponent(post.id)}`;
  const authorUrl = `${origin}/users/${encodeURIComponent(post.author_id)}`;
  const authorPath = `/users/${encodeURIComponent(post.author_id)}`;
  const postImages = resolvePublicPostImages(
    post.images_json,
    post.image_url,
    origin,
  );
  const primaryImage = postImages[0] ?? null;
  const postImageUrl = postProtection.isProtected
    ? null
    : (primaryImage?.url ?? null);
  const fallbackOgImage = origin ? `${origin}${DEFAULT_OG_IMAGE_PATH}` : null;
  const ogImage = postImageUrl ?? fallbackOgImage;
  const ogImageAlt =
    !postProtection.isProtected && primaryImage
      ? primaryImage.alt || headline
      : fallbackOgImage
        ? `${headline} - ${siteName}`
        : undefined;
  const editedAt = post.edited_at?.trim() || null;
  const updatedAt = post.updated_at?.trim() || null;
  const modifiedAt = editedAt || updatedAt || null;
  const postLanguageSeo = getSeoLanguageMetadata(post.language);
  const htmlLang = postLanguageSeo?.bcp47 ?? DEFAULT_SEO_HTML_LANG;
  const ogLocale = postLanguageSeo?.ogLocale ?? DEFAULT_SEO_OG_LOCALE;

  const hasQuotedPost = Boolean(
    post.quoted_id &&
      post.quoted_content !== null &&
      post.quoted_author_id &&
      post.quoted_author_nickname,
  );
  const hasQuotedReference = Boolean(post.quoted_post_id?.trim());
  const quotedProtection = hasQuotedPost
    ? projectSeoProtectedContent({
        content: post.quoted_content,
        contentWarning: post.quoted_content_warning,
        selfLabels: post.quoted_self_labels_json,
        isSensitive: post.quoted_is_sensitive,
      })
    : null;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
    headline,
    text: postProtection.isProtected ? description : post.content,
    url: canonicalUrl,
    datePublished: post.created_at,
    author: buildSeoAuthorJsonLd({
      name: post.author_nickname,
      url: authorUrl,
      isOfficial: post.author_is_official === 1,
      isBot: post.author_is_bot === 1,
    }),
    interactionStatistic: [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: post.likes_count,
      },
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/CommentAction',
        userInteractionCount: visibleCommentsCount,
      },
    ],
  };

  if (postProtection.isProtected) {
    jsonLd.isFamilyFriendly = false;
  }
  if (postLanguageSeo) {
    jsonLd.inLanguage = postLanguageSeo.bcp47;
  }
  if (modifiedAt) {
    jsonLd.dateModified = modifiedAt;
  }
  if (!postProtection.isProtected && postImages.length > 0) {
    jsonLd.image = serializeSeoImageObjects(postImages);
  }
  if (!postProtection.isProtected) {
    const citationUrls = extractCitationUrlsFromContent(post.content);
    if (citationUrls.length > 0) {
      jsonLd.citation = citationUrls;
    }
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
    const isQuotedProtected = Boolean(quotedProtection?.isProtected);
    const quotedNotice = quotedProtection?.noticeText ?? '';
    const sharedContent: Record<string, unknown> = {
      '@type': 'DiscussionForumPosting',
      url: quotedUrl,
      headline: extractPostHeadline(
        isQuotedProtected ? quotedNotice : post.quoted_content,
        60,
      ),
      text: isQuotedProtected
        ? makeContentPreview(quotedNotice, 160)
        : post.quoted_content,
      author: buildSeoAuthorJsonLd({
        name: post.quoted_author_nickname,
        url: quotedAuthorUrl,
        isOfficial: post.quoted_author_is_official === 1,
        isBot: post.quoted_author_is_bot === 1,
      }),
    };
    if (isQuotedProtected) {
      sharedContent.isFamilyFriendly = false;
    }
    if (post.quoted_created_at?.trim()) {
      sharedContent.datePublished = post.quoted_created_at;
    }
    jsonLd.sharedContent = sharedContent;
  }
  if (normalizedComments.length > 0) {
    jsonLd.comment = normalizedComments.map((comment) => {
      const commentUrl = `${canonicalUrl}?commentId=${encodeURIComponent(comment.id)}`;
      const nestedReplies = comment.replies.map((reply) =>
        buildSeoCommentJsonLdNode(
          reply,
          origin,
          `${commentUrl}#reply-${encodeURIComponent(reply.id)}`,
        ),
      );
      return buildSeoCommentJsonLdNode(
        comment,
        origin,
        commentUrl,
        nestedReplies,
      );
    });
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
      const quotedExcerpt = makeContentPreview(
        quotedProtection?.isProtected
          ? quotedProtection.noticeText
          : post.quoted_content,
        160,
      );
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

    const imageHtml = renderSeoFigureImagesHtml(postImages, headline, {
      prioritizeFirst: true,
    });

    const commentsHtml =
      normalizedComments.length > 0
        ? [
            '<section aria-label="评论列表">',
            `<h2>评论（${visibleCommentsCount}）</h2>`,
            '<ul>',
            ...normalizedComments.map((comment) => {
              const repliesHtml =
                comment.replies.length > 0
                  ? [
                      '<ul aria-label="评论回复">',
                      ...comment.replies.map(
                        (reply) =>
                          `<li><article id="reply-${escapeHtml(reply.id)}">${renderSeoCommentBodyHtml(reply)}</article></li>`,
                      ),
                      '</ul>',
                    ].join('')
                  : '';
              return `<li><article id="comment-${escapeHtml(comment.id)}">${renderSeoCommentBodyHtml(comment)}${repliesHtml}</article></li>`;
            }),
            '</ul>',
            '</section>',
          ].join('')
        : '';

    const badgeHtml = renderSeoAuthorBadgesHtml({
      isOfficial: post.author_is_official === 1,
      officialBadge: post.author_official_badge,
      isBot: post.author_is_bot === 1,
    });

    const relatedPostsHtml =
      relatedPosts.length > 0
        ? [
            '<section aria-label="相关推荐">',
            '<h2>相关推荐</h2>',
            '<ul>',
            ...relatedPosts.map((related) => {
              const relatedPath = `/posts/${encodeURIComponent(related.id)}`;
              const relatedProtection = projectSeoProtectedContent({
                content: related.content,
                contentWarning: related.content_warning,
                selfLabels: related.self_labels_json,
                isSensitive: related.is_sensitive,
              });
              const relatedHeadline = extractPostHeadline(
                relatedProtection.isProtected
                  ? relatedProtection.noticeText
                  : related.content,
                60,
              );
              return `<li><a href="${escapeHtml(relatedPath)}">${escapeHtml(relatedHeadline)}</a> · <span>${escapeHtml(related.author_nickname)}</span> · <time datetime="${escapeHtml(related.created_at)}">${escapeHtml(related.created_at)}</time></li>`;
            }),
            '</ul>',
            '</section>',
          ].join('')
        : '';

    const articleOpenTag = postLanguageSeo
      ? `<article lang="${escapeHtml(postLanguageSeo.bcp47)}">`
      : '<article>';

    const postBodyHtml = renderParagraphsHtml(post.content);
    const protectedMainBodyHtml = postProtection.isProtected
      ? `<details><summary>${escapeHtml(postProtection.noticeText)}</summary>${postBodyHtml}${quotedPostHtml}${imageHtml}</details>`
      : `${postBodyHtml}${quotedPostHtml}${imageHtml}`;

    fallbackHtml = [
      '<main data-edge-seo="post">',
      breadcrumbHtml,
      articleOpenTag,
      `<header><h1>${escapeHtml(headline)}</h1><p>作者：<a href="${escapeHtml(authorPath)}">${escapeHtml(post.author_nickname)}</a>${badgeHtml} · <time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time>${editedHtml}</p></header>`,
      protectedMainBodyHtml,
      renderTagsHtml(tags, indexableTags),
      `<p>${post.likes_count} 赞 · ${visibleCommentsCount} 评论</p>`,
      '</article>',
      commentsHtml,
      relatedPostsHtml,
      '<p><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  const isUnlisted = post.visibility === 'unlisted';
  const isNoindex = isUnlisted || post.author_noindex === 1;
  const oembedUrl =
    post.visibility === 'public' && origin
      ? `${origin}/api/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`
      : undefined;

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    oembedUrl,
    robots: isNoindex
      ? NOINDEX_ROBOTS
      : postProtection.isProtected
        ? PROTECTED_MEDIA_INDEX_ROBOTS
        : undefined,
    ogType: 'article',
    ogSiteName: siteName,
    ogLocale,
    htmlLang,
    contentLanguage: htmlLang,
    ogImage,
    ogImageAlt,
    articlePublishedTime: post.created_at,
    articleModifiedTime: modifiedAt ?? undefined,
    twitterCard: postProtection.isProtected
      ? 'summary'
      : ogImage
        ? 'summary_large_image'
        : 'summary',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: isNoindex ? PRIVATE_CACHE_CONTROL : PUBLIC_CACHE_CONTROL,
  };
}

export async function buildUserSeoDocument(
  db: D1Database,
  origin: string,
  userId: string,
  searchParamsOrOptions?: URLSearchParams | BuildSeoDocumentOptions,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const searchParams =
    searchParamsOrOptions instanceof URLSearchParams
      ? searchParamsOrOptions
      : undefined;
  const resolvedOptions =
    searchParamsOrOptions instanceof URLSearchParams
      ? options
      : (searchParamsOrOptions ?? options);
  const visitorMode = resolvedOptions?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';
  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: resolvedOptions?.minIndexableTopicPosts,
    minIndexableNonPillarTopicPosts:
      resolvedOptions?.minIndexableNonPillarTopicPosts,
  });
  const page = parseUserSeoPage(searchParams);
  const hasFilterQuery = hasNonIndexableUserQuery(searchParams);
  const offset = (page - 1) * USER_SEO_PAGE_SIZE;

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

  const statements = [
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db
      .prepare(
        `SELECT u.id, u.nickname, u.created_at, u.is_private,
                COALESCE(u.noindex, 0) AS noindex,
                COALESCE(u.hide_from_logged_out, 0) AS hide_from_logged_out,
                COALESCE(up.avatar_url, '') AS avatar_url,
                COALESCE(up.bio, '') AS bio,
                COALESCE(up.banner_url, '') AS banner_url,
                COALESCE(up.links_json, '[]') AS links_json,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_official,
                COALESCE(oa.badge_label, '') AS official_badge,
                COALESCE(u.is_bot, 0) AS is_bot
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE u.id = ? AND u.status = 'active'
         LIMIT 1`,
      )
      .bind(userId),
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM posts WHERE author_id = ? AND visibility = 'public'",
      )
      .bind(userId),
    db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM user_follows WHERE following_id = ?',
      )
      .bind(userId),
  ];

  if (includeFallbackHtml) {
    statements.push(
      db
        .prepare(
          'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
        )
        .bind(userId),
      db
        .prepare(
          `SELECT id, content, tags_json, content_warning, self_labels_json, is_sensitive,
                  likes_count, comments_count, created_at
           FROM posts
           WHERE author_id = ? AND visibility = 'public'
           ORDER BY created_at DESC
           LIMIT 12 OFFSET ?`,
        )
        .bind(userId, offset),
      db
        .prepare(
          `SELECT sp.id, sp.title, COALESCE(sp.description, '') AS description,
                  (SELECT COUNT(*)
                   FROM starter_pack_members spm
                   JOIN users mu ON mu.id = spm.member_user_id AND ${GUEST_VISIBLE_USER_CLAUSE('mu')}
                   WHERE spm.pack_id = sp.id) AS members_count
           FROM starter_packs sp
           WHERE sp.owner_id = ?
             AND EXISTS (
               SELECT 1
               FROM starter_pack_members spm
               JOIN users mu ON mu.id = spm.member_user_id AND ${GUEST_VISIBLE_USER_CLAUSE('mu')}
               WHERE spm.pack_id = sp.id
             )
           ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
           LIMIT 6`,
        )
        .bind(userId),
      db
        .prepare(
          `SELECT tag
           FROM user_featured_tags
           WHERE user_id = ?
           ORDER BY position ASC, created_at ASC, tag ASC`,
        )
        .bind(userId),
      db
        .prepare(
          `SELECT ul.id, ul.name, COALESCE(ul.description, '') AS description,
                  (SELECT COUNT(*)
                   FROM user_list_members ulm
                   JOIN users mu ON mu.id = ulm.member_user_id AND ${GUEST_VISIBLE_USER_CLAUSE('mu')}
                   WHERE ulm.list_id = ul.id) AS members_count
           FROM user_lists ul
           WHERE ul.owner_id = ?
             AND ul.visibility = 'public'
             AND EXISTS (
               SELECT 1
               FROM user_list_members ulm
               JOIN users mu ON mu.id = ulm.member_user_id AND ${GUEST_VISIBLE_USER_CLAUSE('mu')}
               WHERE ulm.list_id = ul.id
             )
           ORDER BY ul.updated_at DESC, ul.created_at DESC, ul.id DESC
           LIMIT 6`,
        )
        .bind(userId),
    );
  }

  const [
    siteResult,
    userResult,
    postsCountResult,
    followersCountResult,
    followingCountResult,
    recentPostsResult,
    userStarterPacksResult,
    userFeaturedTagsResult,
    userCuratedListsResult,
  ] = await db.batch(statements);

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

  if (profile.hide_from_logged_out === 1) {
    return buildLoggedOutRestrictedSeoDocument({
      origin,
      siteName,
      includeFallbackHtml,
      dataEdgeSeo: 'user-restricted',
      title: `登录查看用户主页 - ${siteName}`,
      heading: '请登录后查看该用户主页',
      description: `该用户已设置对未登录访客隐藏主页与动态，请登录 ${siteName} 后查看。`,
    });
  }

  if (profile.is_private === 1) {
    const privateTitle = `${profile.nickname}的主页 - ${siteName}`;
    const privateDescription = `${profile.nickname}在${siteName}的私密账号主页，仅已批准的关注者可查看动态和详细资料。`;
    const privateFallbackHtml = includeFallbackHtml
      ? [
          '<main data-edge-seo="user">',
          '<header>',
          `<h1>${escapeHtml(profile.nickname)}</h1>`,
          '<p>该账号为私密账号，仅已批准的关注者可查看动态和详细资料。</p>',
          '</header>',
          '<p><a href="/">返回社区首页</a></p>',
          '</main>',
        ].join('')
      : '';

    return {
      status: 200,
      title: privateTitle,
      description: privateDescription,
      rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
      robots: NOINDEX_ROBOTS,
      ogType: 'profile',
      ogSiteName: siteName,
      twitterCard: 'summary',
      fallbackHtml: privateFallbackHtml,
      cacheControl: PRIVATE_CACHE_CONTROL,
    };
  }

  const postsCount =
    (postsCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0;
  const followersCount =
    (followersCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0;
  const followingCount =
    (followingCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(postsCount / USER_SEO_PAGE_SIZE));
  const isOutOfRange = page > 1 && page > totalPages;
  const recentPosts =
    includeFallbackHtml && !isOutOfRange
      ? ((recentPostsResult?.results ?? []) as SeoUserPostRow[])
      : [];

  const title =
    page > 1
      ? `${profile.nickname}的主页 - 第 ${page} 页 - ${siteName}`
      : `${profile.nickname}的主页 - ${siteName}`;
  const bio = profile.bio.trim();
  const description = bio
    ? makeContentPreview(bio, 160)
    : profile.is_bot === 1
      ? `${profile.nickname}在${siteName}的自动化机器人账号主页，共发布 ${postsCount} 条动态，拥有 ${followersCount} 位关注者。`
      : `${profile.nickname}在${siteName}的个人主页，共发布 ${postsCount} 条动态，拥有 ${followersCount} 位关注者。`;
  const profileBasePath = buildUserSeoPath(profile.id, 1);
  const profileBaseUrl = buildUserSeoUrl(origin, profile.id, 1);
  const isNonCanonicalView = isOutOfRange || hasFilterQuery;
  const canonicalUrl = isNonCanonicalView
    ? profileBaseUrl
    : buildUserSeoUrl(origin, profile.id, page);
  const prevUrl =
    !isNonCanonicalView && page > 1
      ? buildUserSeoUrl(origin, profile.id, page - 1)
      : undefined;
  const nextUrl =
    !isNonCanonicalView && page < totalPages
      ? buildUserSeoUrl(origin, profile.id, page + 1)
      : undefined;
  const normalizedOrigin = normalizeOrigin(origin);
  const avatarUrl = resolvePublicImageUrl(profile.avatar_url, origin);
  const bannerUrl = resolvePublicImageUrl(profile.banner_url ?? '', origin);
  const rasterBannerUrl = isRasterOgImageUrl(bannerUrl) ? bannerUrl : null;
  const rasterAvatarUrl = isRasterOgImageUrl(avatarUrl) ? avatarUrl : null;
  const defaultOgImage = `${normalizedOrigin}${DEFAULT_OG_IMAGE_PATH}`;
  const profileLinks = parseProfileLinksJson(profile.links_json);
  const sameAsUrls = profileLinks
    .filter((link) => isProfileLinkUrlItem(link))
    .map((link) => link.url);
  const ogImage = rasterBannerUrl ?? rasterAvatarUrl ?? defaultOgImage;
  const ogImageAlt = rasterBannerUrl
    ? `${profile.nickname}的主页横幅 - ${siteName}`
    : rasterAvatarUrl
      ? `${profile.nickname}的头像 - ${siteName}`
      : `${profile.nickname}的主页 - ${siteName}`;
  const twitterCard: 'summary' | 'summary_large_image' =
    rasterBannerUrl || !rasterAvatarUrl ? 'summary_large_image' : 'summary';

  const mainEntity: Record<string, unknown> = {
    '@type': profile.is_official === 1 ? 'Organization' : 'Person',
    name: profile.nickname,
    url: profileBaseUrl,
    description,
    image: rasterAvatarUrl ?? defaultOgImage,
    interactionStatistic: [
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
    ],
  };
  if (profile.is_bot === 1) {
    mainEntity.additionalType = SEO_BOT_ADDITIONAL_TYPE;
  }
  if (sameAsUrls.length > 0) {
    mainEntity.sameAs = sameAsUrls;
  }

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
        item: profileBaseUrl,
      },
    ],
  };

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const indexableTags = await fetchIndexableTagsForPosts(
      db,
      recentPosts,
      topicThresholds,
    );
    const recentPostsHtml = recentPosts
      .map((post) => {
        const postPath = `/posts/${encodeURIComponent(post.id)}`;
        const protection = projectSeoProtectedContent({
          content: post.content,
          contentWarning: post.content_warning,
          selfLabels: post.self_labels_json,
          isSensitive: post.is_sensitive,
        });
        const headline = extractPostHeadline(
          protection.isProtected ? protection.noticeText : post.content,
          60,
        );
        const excerpt = makeContentPreview(
          protection.isProtected ? protection.noticeText : post.content,
          140,
        );
        const tags = parseTagsJson(post.tags_json);
        return [
          '<article>',
          `<h3><a href="${escapeHtml(postPath)}">${escapeHtml(headline)}</a></h3>`,
          `<p>${escapeHtml(excerpt)}</p>`,
          renderTagsHtml(tags, indexableTags),
          `<p><time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time> · ${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
          '</article>',
        ].join('');
      })
      .join('');

    const badgeHtml = renderSeoAuthorBadgesHtml({
      isOfficial: profile.is_official === 1,
      officialBadge: profile.official_badge,
      isBot: profile.is_bot === 1,
    });

    const linksHtml =
      profileLinks.length > 0
        ? `<ul aria-label="外部链接">${profileLinks
            .map((link) => {
              if (!isProfileLinkUrlItem(link)) {
                return `<li><span>${escapeHtml(link.label)}：${escapeHtml(link.url)}</span></li>`;
              }
              const relAttr = link.verifiedAt
                ? 'me noopener noreferrer'
                : 'me nofollow ugc noopener noreferrer';
              const verifiedBadge = link.verifiedAt
                ? ` <span data-verified-link="true" title="已验证外链（${escapeHtml(link.verifiedAt)}）">已验证</span>`
                : '';
              return `<li><a href="${escapeHtml(link.url)}" target="_blank" rel="${relAttr}">${escapeHtml(link.label)}</a>${verifiedBadge}</li>`;
            })
            .join('')}</ul>`
        : '';

    const paginationNavHtml = renderWindowedPaginationNavHtml({
      page,
      totalPages,
      isOutOfRange,
      hasPaginationLinks: Boolean(prevUrl || nextUrl),
      buildPagePath: (targetPage) => buildUserSeoPath(profile.id, targetPage),
      rootPath: profileBasePath,
      rootLabel: '返回用户主页',
    });

    const userStarterPacks = (
      (userStarterPacksResult?.results ?? []) as SeoUserStarterPackRow[]
    ).filter((pack) => Boolean(pack.id) && Number(pack.members_count ?? 0) > 0);

    const starterPacksHtml =
      userStarterPacks.length > 0
        ? [
            '<section aria-label="推荐关注包">',
            '<h2>推荐关注包</h2>',
            '<ul>',
            userStarterPacks
              .map((pack) => {
                const packPath = `/starter-packs/${encodeURIComponent(pack.id)}`;
                const count = Number(pack.members_count ?? 0);
                const descPart = pack.description?.trim()
                  ? ` — ${escapeHtml(makeContentPreview(pack.description.trim(), 80))}`
                  : '';
                return `<li><a href="${escapeHtml(packPath)}">${escapeHtml(pack.title)}</a>（${count} 位创作者）${descPart}</li>`;
              })
              .join(''),
            '</ul>',
            '</section>',
          ].join('')
        : '';

    const userCuratedLists =
      profile.noindex === 1
        ? []
        : (
            (userCuratedListsResult?.results ?? []) as SeoUserCuratedListRow[]
          ).filter(
            (list) => Boolean(list.id) && Number(list.members_count ?? 0) > 0,
          );

    const curatedListsHtml =
      userCuratedLists.length > 0
        ? [
            '<section aria-label="公开策展列表">',
            '<h2>公开策展列表</h2>',
            '<ul>',
            userCuratedLists
              .map((list) => {
                const listPath = `/lists/${encodeURIComponent(list.id)}`;
                const count = Number(list.members_count ?? 0);
                const descPart = list.description?.trim()
                  ? ` — ${escapeHtml(makeContentPreview(list.description.trim(), 80))}`
                  : '';
                return `<li><a href="${escapeHtml(listPath)}">${escapeHtml(list.name)}</a>（${count} 位成员）${descPart}</li>`;
              })
              .join(''),
            '</ul>',
            '</section>',
          ].join('')
        : '';

    const featuredTags = (
      (userFeaturedTagsResult?.results ?? []) as SeoUserFeaturedTagRow[]
    )
      .map((row) => (row.tag ?? '').trim())
      .filter(
        (tag, index, list) => tag.length > 0 && list.indexOf(tag) === index,
      );

    const featuredTagsHtml =
      featuredTags.length > 0
        ? [
            '<nav aria-label="精选话题" data-edge-seo="user-featured-tags">',
            '<h2>精选话题</h2>',
            '<ul>',
            featuredTags
              .map(
                (tag) =>
                  `<li><a href="/topics/${escapeHtml(encodeURIComponent(tag))}">#${escapeHtml(tag)}</a></li>`,
              )
              .join(''),
            '</ul>',
            '</nav>',
          ].join('')
        : '';

    const emptyText = isOutOfRange
      ? '当前页码超出范围，暂无动态'
      : '暂无公开动态';

    const userRssPath = `/users/${encodeURIComponent(profile.id)}/rss.xml`;
    const userRssFallbackHtml =
      profile.noindex === 1
        ? ''
        : ` · <a href="${escapeHtml(userRssPath)}" type="application/rss+xml">订阅 ${escapeHtml(profile.nickname)} 的 RSS</a>`;

    fallbackHtml = [
      '<main data-edge-seo="user">',
      '<header>',
      `<h1>${escapeHtml(profile.nickname)}${badgeHtml}</h1>`,
      `<p>${escapeHtml(description)}</p>`,
      linksHtml,
      `<p>动态 ${postsCount} · 关注 ${followingCount} · 粉丝 ${followersCount}${userRssFallbackHtml}</p>`,
      '</header>',
      featuredTagsHtml,
      starterPacksHtml,
      curatedListsHtml,
      '<section aria-label="近期动态">',
      '<h2>近期动态</h2>',
      recentPostsHtml || `<p>${emptyText}</p>`,
      '</section>',
      paginationNavHtml,
      '<p><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  const isNoindexUser = profile.noindex === 1;

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    prevUrl,
    nextUrl,
    rssFeeds: isNoindexUser
      ? [buildSiteRssFeedLink(origin, siteName)]
      : [
          buildSiteRssFeedLink(origin, siteName),
          buildUserRssFeedLink(origin, siteName, profile.id, profile.nickname),
        ],
    relMeUrls: sameAsUrls.length > 0 ? sameAsUrls : undefined,
    robots: isNoindexUser
      ? NOINDEX_ROBOTS
      : postsCount === 0 || isOutOfRange || hasFilterQuery
        ? NOINDEX_FOLLOW_ROBOTS
        : undefined,
    ogType: 'profile',
    ogSiteName: siteName,
    ogImage,
    ogImageAlt,
    twitterCard,
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: isNoindexUser ? PRIVATE_CACHE_CONTROL : PUBLIC_CACHE_CONTROL,
  };
}

export function parseStarterPacksIndexSeoPage(
  searchParams?: URLSearchParams,
): number {
  const rawPage = searchParams?.get('page');
  if (rawPage && /^\d+$/.test(rawPage)) {
    const parsed = Number.parseInt(rawPage, 10);
    if (
      Number.isSafeInteger(parsed) &&
      parsed >= 1 &&
      Number.isSafeInteger((parsed - 1) * STARTER_PACKS_INDEX_SEO_PAGE_SIZE)
    ) {
      return parsed;
    }
  }
  return 1;
}

export function hasNonIndexableStarterPacksIndexQuery(
  searchParams?: URLSearchParams,
): boolean {
  if (!searchParams) return false;
  return NON_INDEXABLE_TOPICS_INDEX_PARAMS.some((key) =>
    searchParams.getAll(key).some((value) => value.trim().length > 0),
  );
}

export function buildStarterPacksIndexSeoPath(page = 1): string {
  return Number.isSafeInteger(page) && page > 1
    ? `/starter-packs?page=${page}`
    : '/starter-packs';
}

export function buildStarterPacksIndexSeoUrl(origin: string, page = 1): string {
  return `${normalizeOrigin(origin)}${buildStarterPacksIndexSeoPath(page)}`;
}

interface DirectoryIndexSeoDocumentOptions<TItem> {
  origin: string;
  siteName: string;
  page: number;
  pageSize: number;
  offset: number;
  totalItems: number;
  rows: ReadonlyArray<TItem>;
  hasFilterQuery: boolean;
  includeFallbackHtml: boolean;
  noindexWhenEmpty: boolean;
  heading: string;
  description: string;
  breadcrumbLabel: string;
  dataEdgeSeo: string;
  headerMetaHtml: string;
  sectionAriaLabel: string;
  sectionHeading: string;
  outOfRangeEmptyText: string;
  emptyListText: string;
  rootPath: string;
  rootLabel: string;
  buildPagePath: (targetPage: number) => string;
  buildPageUrl: (origin: string, targetPage: number) => string;
  mapJsonLdItem: (
    item: TItem,
    normalizedOrigin: string,
  ) => { url: string; name: string };
  renderItemHtml: (item: TItem) => string;
}

function buildDirectoryIndexSeoDocument<TItem>(
  options: DirectoryIndexSeoDocumentOptions<TItem>,
): SeoDocument {
  const {
    origin,
    siteName,
    page,
    pageSize,
    offset,
    totalItems,
    rows,
    hasFilterQuery,
    includeFallbackHtml,
    noindexWhenEmpty,
    heading,
    description,
    breadcrumbLabel,
    dataEdgeSeo,
    headerMetaHtml,
    sectionAriaLabel,
    sectionHeading,
    outOfRangeEmptyText,
    emptyListText,
    rootPath,
    rootLabel,
    buildPagePath,
    buildPageUrl,
    mapJsonLdItem,
    renderItemHtml,
  } = options;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const isOutOfRange = page > 1 && page > totalPages;
  const items = isOutOfRange ? [] : rows;

  const normalizedOrigin = normalizeOrigin(origin);
  const baseUrl = buildPageUrl(normalizedOrigin, 1);
  const canonicalUrl =
    isOutOfRange || hasFilterQuery
      ? baseUrl
      : buildPageUrl(normalizedOrigin, page);
  const prevUrl =
    !isOutOfRange && !hasFilterQuery && page > 1
      ? buildPageUrl(normalizedOrigin, page - 1)
      : undefined;
  const nextUrl =
    !isOutOfRange && !hasFilterQuery && page < totalPages
      ? buildPageUrl(normalizedOrigin, page + 1)
      : undefined;

  const title =
    page > 1
      ? `${heading} - 第 ${page} 页 - ${siteName}`
      : `${heading} - ${siteName}`;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: page > 1 ? `${heading} - 第 ${page} 页` : heading,
    url: canonicalUrl,
    description,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: totalItems,
      itemListElement: items.map((item, index) => {
        const mapped = mapJsonLdItem(item, normalizedOrigin);
        return {
          '@type': 'ListItem',
          position: offset + index + 1,
          url: mapped.url,
          name: mapped.name,
        };
      }),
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
        name: breadcrumbLabel,
        item: baseUrl,
      },
    ],
  };

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const itemsHtml = items.map(renderItemHtml).join('');
    const paginationNavHtml = renderWindowedPaginationNavHtml({
      page,
      totalPages,
      isOutOfRange,
      hasPaginationLinks: Boolean(prevUrl || nextUrl),
      buildPagePath,
      rootPath,
      rootLabel,
      navClassName: 'mt-6 flex flex-wrap items-center gap-3 text-sm',
    });

    const emptyText = isOutOfRange ? outOfRangeEmptyText : emptyListText;

    fallbackHtml = [
      `<main data-edge-seo="${dataEdgeSeo}" class="mx-auto max-w-3xl px-4 py-8">`,
      `<nav aria-label="面包屑" class="mb-4 text-xs text-slate-500 dark:text-slate-400"><ol class="flex items-center gap-1.5"><li><a href="/">首页</a></li><li aria-current="page">${breadcrumbLabel}</li></ol></nav>`,
      `<header class="mb-6"><h1 class="text-2xl font-bold">${heading}</h1><p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(description)}</p><p class="mt-1 text-xs text-slate-500 dark:text-slate-400">${headerMetaHtml}</p></header>`,
      `<section aria-label="${sectionAriaLabel}">`,
      `<h2>${sectionHeading}</h2>`,
      itemsHtml
        ? `<ul class="space-y-3">${itemsHtml}</ul>`
        : `<p>${emptyText}</p>`,
      '</section>',
      paginationNavHtml,
      '<p class="mt-6"><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  const shouldNoIndex =
    (noindexWhenEmpty && totalItems === 0) || isOutOfRange || hasFilterQuery;

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    prevUrl,
    nextUrl,
    rssFeeds: [buildSiteRssFeedLink(origin, siteName)],
    robots: shouldNoIndex ? NOINDEX_FOLLOW_ROBOTS : undefined,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage: `${normalizedOrigin}${DEFAULT_OG_IMAGE_PATH}`,
    ogImageAlt: `${heading} - ${siteName}`,
    twitterCard: 'summary_large_image',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

export async function buildStarterPacksIndexSeoDocument(
  db: D1Database,
  origin: string,
  searchParams?: URLSearchParams,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';
  const page = parseStarterPacksIndexSeoPage(searchParams);
  const hasFilterQuery = hasNonIndexableStarterPacksIndexQuery(searchParams);
  const offset = (page - 1) * STARTER_PACKS_INDEX_SEO_PAGE_SIZE;

  const [siteResult, countResult, packsResult] = await db.batch([
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db.prepare(
      `SELECT COUNT(*) AS cnt
       FROM starter_packs sp
       CROSS JOIN users u ON u.id = sp.owner_id
       WHERE u.status = 'active'
         AND u.is_private = 0
         AND u.noindex = 0
         AND u.hide_from_logged_out = 0
         AND EXISTS (
           SELECT 1
           FROM starter_pack_members spm
           JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active' AND mu.hide_from_logged_out = 0
           WHERE spm.pack_id = sp.id
         )`,
    ),
    db
      .prepare(
        `SELECT sp.id, sp.owner_id, sp.title, COALESCE(sp.description, '') AS description,
                sp.created_at, sp.updated_at,
                u.nickname AS creator_nickname,
                (SELECT COUNT(*)
                 FROM starter_pack_members spm
                 JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active' AND mu.hide_from_logged_out = 0
                 WHERE spm.pack_id = sp.id) AS members_count
         FROM starter_packs sp
         CROSS JOIN users u ON u.id = sp.owner_id
         WHERE u.status = 'active'
           AND u.is_private = 0
           AND u.noindex = 0
           AND u.hide_from_logged_out = 0
           AND EXISTS (
             SELECT 1
             FROM starter_pack_members spm
             JOIN users mu ON mu.id = spm.member_user_id AND mu.status = 'active' AND mu.hide_from_logged_out = 0
             WHERE spm.pack_id = sp.id
           )
         ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(STARTER_PACKS_INDEX_SEO_PAGE_SIZE, offset),
  ]);

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const totalPacks = Number(
    (countResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
  );

  return buildDirectoryIndexSeoDocument<SeoStarterPacksIndexRow>({
    origin,
    siteName,
    page,
    pageSize: STARTER_PACKS_INDEX_SEO_PAGE_SIZE,
    offset,
    totalItems: totalPacks,
    rows: (packsResult?.results ?? []) as SeoStarterPacksIndexRow[],
    hasFilterQuery,
    includeFallbackHtml,
    noindexWhenEmpty: true,
    heading: '推荐关注包目录',
    description: `浏览 ${siteName} 的 ${totalPacks} 个社区推荐关注包，一键关注各领域优质创作者。`,
    breadcrumbLabel: '关注包目录',
    dataEdgeSeo: 'starter-packs-index',
    headerMetaHtml: `共 ${totalPacks} 个公开关注包`,
    sectionAriaLabel: '推荐关注包列表',
    sectionHeading: '推荐关注包',
    outOfRangeEmptyText: '当前页码超出范围，暂无关注包',
    emptyListText: '暂无公开推荐关注包',
    rootPath: '/starter-packs',
    rootLabel: '返回关注包目录首页',
    buildPagePath: (targetPage) => buildStarterPacksIndexSeoPath(targetPage),
    buildPageUrl: (targetOrigin, targetPage) =>
      buildStarterPacksIndexSeoUrl(targetOrigin, targetPage),
    mapJsonLdItem: (pack, normalizedOrigin) => ({
      url: buildStarterPackSeoUrl(normalizedOrigin, pack.id),
      name: pack.title,
    }),
    renderItemHtml: (pack) => {
      const packPath = `/starter-packs/${encodeURIComponent(pack.id)}`;
      const creatorPath = `/users/${encodeURIComponent(pack.owner_id)}`;
      const count = Number(pack.members_count ?? 0);
      const descHtml = pack.description?.trim()
        ? `<p>${escapeHtml(makeContentPreview(pack.description.trim(), 120))}</p>`
        : '';
      return [
        '<li>',
        `<h3><a href="${escapeHtml(packPath)}">${escapeHtml(pack.title)}</a></h3>`,
        `<p>创建者：<a href="${escapeHtml(creatorPath)}">${escapeHtml(pack.creator_nickname)}</a> · ${count} 位创作者</p>`,
        descHtml,
        '</li>',
      ].join('');
    },
  });
}

export function buildStarterPackSeoUrl(origin: string, packId: string): string {
  return `${normalizeOrigin(origin)}/starter-packs/${encodeURIComponent(packId)}`;
}

interface CollectionPageJsonLdOptions {
  origin: string;
  name: string;
  description: string;
  url: string;
  dateCreated: string;
  dateModified: string;
  authorName: string;
  authorUrl: string;
  authorIsOfficial?: boolean;
  membersCount: number;
  previewMembers: ReadonlyArray<SeoStarterPackMemberRow>;
}

function buildCollectionPageJsonLd({
  origin,
  name,
  description,
  url,
  dateCreated,
  dateModified,
  authorName,
  authorUrl,
  authorIsOfficial,
  membersCount,
  previewMembers,
}: CollectionPageJsonLdOptions): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url,
    dateCreated,
    dateModified,
    author: {
      '@type': authorIsOfficial ? 'Organization' : 'Person',
      name: authorName,
      url: authorUrl,
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: membersCount,
      itemListElement: previewMembers.map((member, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: buildUserSeoUrl(origin, member.id),
        name: member.nickname,
      })),
    },
  };
}

interface ThreeStepBreadcrumbJsonLdOptions {
  normalizedOrigin: string;
  secondName: string;
  secondItem: string;
  thirdName: string;
  thirdItem: string;
}

function buildThreeStepBreadcrumbJsonLd({
  normalizedOrigin,
  secondName,
  secondItem,
  thirdName,
  thirdItem,
}: ThreeStepBreadcrumbJsonLdOptions): Record<string, unknown> {
  return {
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
        name: secondName,
        item: secondItem,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: thirdName,
        item: thirdItem,
      },
    ],
  };
}

function renderPreviewMembersListHtml(
  previewMembers: ReadonlyArray<SeoStarterPackMemberRow>,
): string {
  return previewMembers
    .map((member) => {
      const trimmedBio = member.bio.trim();
      const bioPart = trimmedBio
        ? ` — ${escapeHtml(makeContentPreview(trimmedBio, 80))}`
        : '';
      return `<li><a href="/users/${encodeURIComponent(member.id)}">${escapeHtml(member.nickname)}</a>${bioPart}</li>`;
    })
    .join('');
}

export async function buildStarterPackSeoDocument(
  db: D1Database,
  origin: string,
  packId: string,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';

  if (!packId) {
    const siteRow = await db
      .prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1')
      .first<SiteNameRow>();
    return buildNotFoundSeoDocument(
      normalizeSiteName(siteRow ?? undefined),
      '关注包',
      origin,
      includeFallbackHtml,
    );
  }

  const [siteResult, packResult, membersCountResult, previewMembersResult] =
    await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT sp.id, sp.owner_id, sp.title, sp.description, sp.created_at, sp.updated_at,
                  u.nickname AS creator_nickname,
                  u.is_private AS creator_is_private,
                  u.noindex AS creator_noindex,
                  COALESCE(u.hide_from_logged_out, 0) AS creator_hide_from_logged_out,
                  COALESCE(up.avatar_url, '') AS creator_avatar_url,
                  CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS creator_is_official
           FROM starter_packs sp
           JOIN users u ON u.id = sp.owner_id AND u.status = 'active'
           LEFT JOIN user_profiles up ON up.user_id = u.id
           LEFT JOIN official_accounts oa ON oa.user_id = u.id
           WHERE sp.id = ?
           LIMIT 1`,
        )
        .bind(packId),
      db
        .prepare(
          `SELECT COUNT(*) AS cnt
           FROM starter_pack_members spm
           JOIN users u ON u.id = spm.member_user_id AND u.status = 'active' AND COALESCE(u.hide_from_logged_out, 0) = 0
           WHERE spm.pack_id = ?`,
        )
        .bind(packId),
      db
        .prepare(
          `SELECT u.id, u.nickname, COALESCE(up.bio, '') AS bio
           FROM starter_pack_members spm
           JOIN users u ON u.id = spm.member_user_id AND u.status = 'active' AND COALESCE(u.hide_from_logged_out, 0) = 0
           LEFT JOIN user_profiles up ON up.user_id = u.id
           WHERE spm.pack_id = ?
           ORDER BY spm.added_at ASC, u.id ASC
           LIMIT 12`,
        )
        .bind(packId),
    ]);

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const pack = packResult?.results?.[0] as SeoStarterPackRow | undefined;

  if (!pack) {
    return buildNotFoundSeoDocument(
      siteName,
      '关注包',
      origin,
      includeFallbackHtml,
    );
  }

  if (pack.creator_hide_from_logged_out === 1) {
    return buildLoggedOutRestrictedSeoDocument({
      origin,
      siteName,
      includeFallbackHtml,
      dataEdgeSeo: 'starter-pack-restricted',
      title: `登录查看关注包 - ${siteName}`,
      heading: '请登录后查看该关注包',
      description: `该关注包创建者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看。`,
    });
  }

  const membersCount = Number(
    (membersCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
  );
  const previewMembers = (previewMembersResult?.results ??
    []) as SeoStarterPackMemberRow[];
  const normalizedOrigin = normalizeOrigin(origin);
  const canonicalUrl = buildStarterPackSeoUrl(origin, pack.id);
  const creatorUrl = buildUserSeoUrl(origin, pack.owner_id);
  const directoryUrl = buildStarterPacksIndexSeoUrl(normalizedOrigin, 1);
  const title = `${pack.title} - ${pack.creator_nickname}的关注包 - ${siteName}`;
  const rawDescription = pack.description.trim()
    ? `${pack.description.trim()}（由 ${pack.creator_nickname} 推荐，共 ${membersCount} 位创作者）`
    : `由 ${pack.creator_nickname} 整理的推荐关注包，包含 ${membersCount} 位值得关注的创作者，支持一键全部关注。`;
  const description = makeContentPreview(rawDescription, 160);

  const creatorAvatarUrl = resolvePublicImageUrl(
    pack.creator_avatar_url,
    origin,
  );
  const defaultOgImage = `${normalizedOrigin}${DEFAULT_OG_IMAGE_PATH}`;
  const ogImage = isRasterOgImageUrl(creatorAvatarUrl)
    ? creatorAvatarUrl
    : defaultOgImage;
  const ogImageAlt = `${pack.title} - ${pack.creator_nickname}的关注包`;

  const isCreatorNoindex = pack.creator_noindex === 1;
  const isIndexable =
    !isCreatorNoindex && membersCount > 0 && pack.creator_is_private !== 1;

  const jsonLd = buildCollectionPageJsonLd({
    origin,
    name: pack.title,
    description,
    url: canonicalUrl,
    dateCreated: pack.created_at,
    dateModified: pack.updated_at,
    authorName: pack.creator_nickname,
    authorUrl: creatorUrl,
    authorIsOfficial: pack.creator_is_official === 1,
    membersCount,
    previewMembers,
  });

  const breadcrumbJsonLd = buildThreeStepBreadcrumbJsonLd({
    normalizedOrigin,
    secondName: '关注包目录',
    secondItem: directoryUrl,
    thirdName: pack.title,
    thirdItem: canonicalUrl,
  });

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const membersHtml = renderPreviewMembersListHtml(previewMembers);

    fallbackHtml = [
      '<main data-edge-seo="starter-pack">',
      '<nav aria-label="面包屑"><ol><li><a href="/">首页</a></li><li><a href="/starter-packs">关注包目录</a></li>',
      `<li aria-current="page">${escapeHtml(pack.title)}</li>`,
      '</ol></nav>',
      '<header>',
      `<h1>${escapeHtml(pack.title)}</h1>`,
      `<p>创建者：<a href="/users/${encodeURIComponent(pack.owner_id)}">${escapeHtml(pack.creator_nickname)}</a> · 共 ${membersCount} 位推荐创作者</p>`,
      `<p>${escapeHtml(description)}</p>`,
      '</header>',
      '<section aria-label="推荐成员">',
      '<h2>推荐成员</h2>',
      membersHtml ? `<ul>${membersHtml}</ul>` : '<p>暂无推荐成员</p>',
      '</section>',
      '<p><a href="/starter-packs">返回关注包目录</a> · <a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  return {
    status: 200,
    title,
    description,
    canonicalUrl,
    robots: isCreatorNoindex
      ? NOINDEX_ROBOTS
      : isIndexable
        ? DEFAULT_INDEX_ROBOTS
        : NOINDEX_FOLLOW_ROBOTS,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage,
    ogImageAlt,
    twitterCard: 'summary',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: isCreatorNoindex
      ? PRIVATE_CACHE_CONTROL
      : PUBLIC_CACHE_CONTROL,
  };
}

export async function buildCuratedListSeoDocument(
  db: D1Database,
  origin: string,
  listId: string,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';
  const trimmedId = listId.trim();

  if (!trimmedId) {
    const siteRow = await db
      .prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1')
      .first<SiteNameRow>();
    return buildNotFoundSeoDocument(
      normalizeSiteName(siteRow ?? undefined),
      '列表',
      origin,
      includeFallbackHtml,
    );
  }

  const statements = [
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db
      .prepare(
        `SELECT ul.id, ul.owner_id, ul.name, ul.description, ul.visibility, ul.created_at, ul.updated_at,
                u.nickname AS creator_nickname,
                u.is_private AS creator_is_private,
                u.noindex AS creator_noindex,
                COALESCE(u.hide_from_logged_out, 0) AS creator_hide_from_logged_out,
                COALESCE(up.avatar_url, '') AS creator_avatar_url,
                CASE WHEN oa.user_id IS NOT NULL THEN 1 ELSE 0 END AS creator_is_official
         FROM user_lists ul
         JOIN users u ON u.id = ul.owner_id AND u.status = 'active'
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN official_accounts oa ON oa.user_id = u.id
         WHERE ul.id = ? AND ul.visibility IN ('public', 'unlisted')
         LIMIT 1`,
      )
      .bind(trimmedId),
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM user_list_members ulm
         JOIN users u ON u.id = ulm.member_user_id AND u.status = 'active' AND COALESCE(u.hide_from_logged_out, 0) = 0
         WHERE ulm.list_id = ?`,
      )
      .bind(trimmedId),
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM user_list_subscriptions uls
         WHERE uls.list_id = ?`,
      )
      .bind(trimmedId),
    db
      .prepare(
        `SELECT u.id, u.nickname, COALESCE(up.bio, '') AS bio
         FROM user_list_members ulm
         JOIN users u ON u.id = ulm.member_user_id AND u.status = 'active' AND COALESCE(u.hide_from_logged_out, 0) = 0
         LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE ulm.list_id = ?
         ORDER BY ulm.added_at ASC, u.id ASC
         LIMIT 12`,
      )
      .bind(trimmedId),
  ];

  if (includeFallbackHtml) {
    statements.push(
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content,
                  p.content_warning, p.self_labels_json, p.is_sensitive,
                  p.likes_count, p.comments_count, p.created_at,
                  u.nickname AS author_nickname
           FROM user_list_members ulm
           CROSS JOIN users u ON u.id = ulm.member_user_id
             AND u.status = 'active'
             AND u.is_private = 0
             AND u.noindex = 0
             AND u.hide_from_logged_out = 0
           CROSS JOIN posts p ON p.author_id = u.id AND p.visibility = 'public'
           WHERE ulm.list_id = ?
           ORDER BY p.created_at DESC, p.id DESC
           LIMIT 10`,
        )
        .bind(trimmedId),
    );
  }

  const [
    siteResult,
    listResult,
    membersCountResult,
    subscribersCountResult,
    previewMembersResult,
    recentPostsResult,
  ] = await db.batch(statements);

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const listRow = listResult?.results?.[0] as
    | {
        id: string;
        owner_id: string;
        name: string;
        description: string;
        visibility: string;
        created_at: string;
        updated_at: string;
        creator_nickname: string;
        creator_is_private?: number;
        creator_noindex?: number;
        creator_hide_from_logged_out?: number;
        creator_avatar_url: string;
        creator_is_official?: number | null;
      }
    | undefined;

  if (!listRow) {
    return buildNotFoundSeoDocument(
      siteName,
      '列表',
      origin,
      includeFallbackHtml,
    );
  }

  if (listRow.creator_hide_from_logged_out === 1) {
    return buildLoggedOutRestrictedSeoDocument({
      origin,
      siteName,
      includeFallbackHtml,
      dataEdgeSeo: 'curated-list-restricted',
      title: `登录查看列表 - ${siteName}`,
      heading: '请登录后查看该列表',
      description: `该列表创建者已设置对未登录访客隐藏内容，请登录 ${siteName} 后查看。`,
    });
  }

  const membersCount = Number(
    (membersCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
  );
  const subscribersCount = Number(
    (subscribersCountResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
  );
  const previewMembers = (previewMembersResult?.results ??
    []) as SeoStarterPackMemberRow[];
  const recentPosts = includeFallbackHtml
    ? ((recentPostsResult?.results ?? []) as SeoCuratedListPostRow[])
    : [];
  const normalizedOrigin = normalizeOrigin(origin);
  const canonicalUrl = `${normalizedOrigin}/lists/${encodeURIComponent(listRow.id)}`;
  const creatorUrl = buildUserSeoUrl(origin, listRow.owner_id);
  const isUnlisted = listRow.visibility === 'unlisted';
  const isCreatorNoindex = listRow.creator_noindex === 1;
  const isIndexable =
    !isUnlisted &&
    !isCreatorNoindex &&
    membersCount > 0 &&
    listRow.creator_is_private !== 1;
  const title = `${listRow.name} - ${listRow.creator_nickname}的策展列表 - ${siteName}`;
  const rawDescription = listRow.description.trim()
    ? `${listRow.description.trim()}（由 ${listRow.creator_nickname} 策展 · ${membersCount} 位成员 · ${subscribersCount} 人订阅）`
    : `由 ${listRow.creator_nickname} 策展的创作者列表，包含 ${membersCount} 位成员，已有 ${subscribersCount} 人订阅。`;
  const description = makeContentPreview(rawDescription, 160);

  const creatorAvatarUrl = resolvePublicImageUrl(
    listRow.creator_avatar_url,
    origin,
  );
  const defaultOgImage = `${normalizedOrigin}${DEFAULT_OG_IMAGE_PATH}`;
  const ogImage = isRasterOgImageUrl(creatorAvatarUrl)
    ? creatorAvatarUrl
    : defaultOgImage;

  const jsonLd: Record<string, unknown> | undefined = isUnlisted
    ? undefined
    : buildCollectionPageJsonLd({
        origin,
        name: listRow.name,
        description,
        url: canonicalUrl,
        dateCreated: listRow.created_at,
        dateModified: listRow.updated_at,
        authorName: listRow.creator_nickname,
        authorUrl: creatorUrl,
        authorIsOfficial: listRow.creator_is_official === 1,
        membersCount,
        previewMembers,
      });

  const breadcrumbJsonLd: Record<string, unknown> | undefined = isUnlisted
    ? undefined
    : buildThreeStepBreadcrumbJsonLd({
        normalizedOrigin,
        secondName: listRow.creator_nickname,
        secondItem: creatorUrl,
        thirdName: listRow.name,
        thirdItem: canonicalUrl,
      });

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const membersHtml = renderPreviewMembersListHtml(previewMembers);

    const recentPostsHtml = recentPosts
      .map((post) => {
        const postPath = `/posts/${encodeURIComponent(post.id)}`;
        const authorPath = `/users/${encodeURIComponent(post.author_id)}`;
        const protection = projectSeoProtectedContent({
          content: post.content,
          contentWarning: post.content_warning,
          selfLabels: post.self_labels_json,
          isSensitive: post.is_sensitive,
        });
        const headline = extractPostHeadline(
          protection.isProtected ? protection.noticeText : post.content,
          60,
        );
        const excerpt = makeContentPreview(
          protection.isProtected ? protection.noticeText : post.content,
          140,
        );
        return [
          '<article>',
          `<h3><a href="${escapeHtml(postPath)}">${escapeHtml(headline)}</a></h3>`,
          `<p>${escapeHtml(excerpt)}</p>`,
          `<p><a href="${escapeHtml(authorPath)}">${escapeHtml(post.author_nickname)}</a> · <time datetime="${escapeHtml(post.created_at)}">${escapeHtml(post.created_at)}</time> · ${post.likes_count} 赞 · ${post.comments_count} 评论</p>`,
          '</article>',
        ].join('');
      })
      .join('');

    fallbackHtml = [
      '<main data-edge-seo="curated-list">',
      `<nav aria-label="面包屑"><ol><li><a href="/">首页</a></li><li><a href="/users/${encodeURIComponent(listRow.owner_id)}">${escapeHtml(listRow.creator_nickname)}</a></li>`,
      `<li aria-current="page">${escapeHtml(listRow.name)}</li>`,
      '</ol></nav>',
      '<header>',
      `<h1>${escapeHtml(listRow.name)}</h1>`,
      `<p>策展人：<a href="/users/${encodeURIComponent(listRow.owner_id)}">${escapeHtml(listRow.creator_nickname)}</a> · ${membersCount} 位成员 · ${subscribersCount} 人订阅</p>`,
      `<p>${escapeHtml(description)}</p>`,
      '</header>',
      '<section aria-label="列表成员">',
      '<h2>列表成员</h2>',
      membersHtml ? `<ul>${membersHtml}</ul>` : '<p>暂无成员</p>',
      '</section>',
      '<section aria-label="近期公开动态">',
      '<h2>近期公开动态</h2>',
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
    canonicalUrl: isUnlisted ? undefined : canonicalUrl,
    robots:
      isUnlisted || isCreatorNoindex
        ? NOINDEX_ROBOTS
        : isIndexable
          ? DEFAULT_INDEX_ROBOTS
          : NOINDEX_FOLLOW_ROBOTS,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage,
    ogImageAlt: `${listRow.name} - ${listRow.creator_nickname}的策展列表`,
    twitterCard: 'summary',
    jsonLd,
    extraJsonLd: breadcrumbJsonLd ? [breadcrumbJsonLd] : undefined,
    fallbackHtml,
    cacheControl:
      isUnlisted || isCreatorNoindex
        ? PRIVATE_CACHE_CONTROL
        : PUBLIC_CACHE_CONTROL,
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
  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: options?.minIndexableTopicPosts,
    minIndexableNonPillarTopicPosts: options?.minIndexableNonPillarTopicPosts,
  });
  const lowerTopicThreshold =
    getLowerTopicIndexabilityThreshold(topicThresholds);
  const relatedCandidateLimit = resolveRelatedTopicsCandidateLimit(
    DEFAULT_RELATED_TOPICS_LIMIT,
  );

  const orderByClause =
    sort === 'hot'
      ? 'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC, pt.post_id ASC'
      : 'ORDER BY pt.post_created_at DESC, pt.post_id ASC';

  const [siteResult, countResult, postsResult, relatedTopicsResult] =
    await db.batch([
      db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
      db
        .prepare(
          `SELECT COUNT(*) AS cnt
         FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         JOIN users u ON u.id = p.author_id
         WHERE pt.tag = ?
           AND p.visibility = 'public'
           AND u.status = 'active'
           AND u.noindex = 0
           AND u.hide_from_logged_out = 0`,
        )
        .bind(normalizedTag),
      db
        .prepare(
          `SELECT p.id, p.author_id, p.content, p.image_url, p.images_json, p.tags_json,
                p.content_warning, p.self_labels_json, p.is_sensitive,
                p.likes_count, p.comments_count, p.created_at,
                u.nickname AS author_nickname
         FROM post_tags pt
         CROSS JOIN posts p ON p.id = pt.post_id
         CROSS JOIN users u ON u.id = p.author_id
         WHERE pt.tag = ?
           AND p.visibility = 'public'
           AND u.status = 'active'
           AND u.noindex = 0
           AND u.hide_from_logged_out = 0
         ${orderByClause}
         LIMIT ? OFFSET ?`,
        )
        .bind(normalizedTag, FEED_PAGE_SIZE, offset),
      buildRelatedTopicsStatement(
        db,
        normalizedTag,
        lowerTopicThreshold,
        relatedCandidateLimit,
        undefined,
        relatedCandidateLimit,
      ),
    ]);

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
  const posts = !isOutOfRange
    ? ((postsResult?.results ?? []) as SeoTopicPostRow[])
    : [];

  let firstOgImage = findFirstPublicOgImage(posts, origin);

  if (!firstOgImage && !isOutOfRange && posts.length < totalPosts) {
    const fallbackImageResult = await db
      .prepare(
        `SELECT p.image_url, p.images_json, p.content_warning, p.self_labels_json, p.is_sensitive
         FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         JOIN users u ON u.id = p.author_id
         WHERE pt.tag = ?
           AND p.visibility = 'public'
           AND u.status = 'active'
           AND u.noindex = 0
           AND u.hide_from_logged_out = 0
           AND TRIM(COALESCE(p.content_warning, '')) = ''
           AND TRIM(COALESCE(p.self_labels_json, '')) IN ('', '[]')
           AND COALESCE(p.is_sensitive, 0) = 0
           AND (
             TRIM(COALESCE(p.image_url, '')) != ''
             OR TRIM(COALESCE(p.images_json, '')) NOT IN ('', '[]')
           )
         ORDER BY pt.post_created_at DESC, pt.post_id ASC
         LIMIT 5`,
      )
      .bind(normalizedTag)
      .all<SeoTopicImageRow>();
    firstOgImage = findFirstPublicOgImage(
      fallbackImageResult?.results ?? [],
      origin,
    );
  }

  const topicBasePath = `/topics/${encodeURIComponent(normalizedTag)}`;
  const feedCtx: FeedListContext = {
    basePath: topicBasePath,
    sort,
    page,
    totalPages,
    isOutOfRange,
    hasFilterQuery,
  };
  const { canonicalUrl, prevUrl, nextUrl } = buildFeedPaginationLinks(
    origin,
    feedCtx,
  );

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

  const firstPostProtection = posts[0]
    ? projectSeoProtectedContent({
        content: posts[0].content,
        contentWarning: posts[0].content_warning,
        selfLabels: posts[0].self_labels_json,
        isSensitive: posts[0].is_sensitive,
      })
    : null;
  const firstExcerpt = posts[0]
    ? makeContentPreview(
        firstPostProtection?.isProtected
          ? firstPostProtection.noticeText
          : posts[0].content,
        80,
      )
    : '';
  const description = firstExcerpt
    ? `浏览 ${siteName} #${normalizedTag} 话题下的 ${totalPosts} 条公开动态，${sort === 'hot' ? '热门内容' : '最新内容'}：${firstExcerpt}`
    : `浏览 ${siteName} #${normalizedTag} 话题下的 ${totalPosts} 条公开技术讨论与实践分享。`;

  const normalizedOrigin = normalizeOrigin(origin);
  const resolvedOgImage =
    firstOgImage?.url ?? `${normalizedOrigin}${DEFAULT_OG_IMAGE_PATH}`;
  const resolvedOgImageAlt =
    firstOgImage?.alt.trim() || `#${normalizedTag} - ${siteName}`;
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
      itemListElement: posts.map((post, index) => {
        const postProtection = projectSeoProtectedContent({
          content: post.content,
          contentWarning: post.content_warning,
          selfLabels: post.self_labels_json,
          isSensitive: post.is_sensitive,
        });
        return {
          '@type': 'ListItem',
          position: offset + index + 1,
          url: `${normalizedOrigin}/posts/${encodeURIComponent(post.id)}`,
          name: extractPostHeadline(
            postProtection.isProtected
              ? postProtection.noticeText
              : post.content,
            60,
          ),
        };
      }),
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
        name: '话题目录',
        item: `${normalizedOrigin}/topics`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: `#${normalizedTag}`,
        item: topicBaseUrl,
      },
    ],
  };

  const relatedTopics: RelatedTopicItem[] = filterIndexableRelatedTopics(
    mapRelatedTopicRows(
      (relatedTopicsResult?.results ?? []) as RelatedTopicRow[],
    ),
    topicThresholds,
    DEFAULT_RELATED_TOPICS_LIMIT,
  );

  let fallbackHtml = '';
  if (includeFallbackHtml) {
    const indexableTags = await fetchIndexableTagsForPosts(
      db,
      posts,
      topicThresholds,
    );
    const topicRssPath = `${topicBasePath}/rss.xml`;
    const topicBreadcrumbHtml = [
      '<nav aria-label="面包屑" class="mb-4 text-xs text-slate-500 dark:text-slate-400"><ol class="flex items-center gap-1.5">',
      '<li><a href="/">首页</a></li>',
      '<li><a href="/topics">话题目录</a></li>',
      `<li aria-current="page">#${escapeHtml(normalizedTag)}</li>`,
      '</ol></nav>',
    ].join('');
    const relatedTopicsHtml =
      relatedTopics.length > 0
        ? [
            '<nav aria-label="相关话题" data-edge-seo="related-topics" class="mb-6 rounded-xl border border-slate-200 p-4 dark:border-slate-800">',
            '<h2 class="mb-2 text-sm font-semibold">相关话题</h2>',
            '<ul class="flex flex-wrap gap-2 text-xs">',
            ...relatedTopics.map(
              (item) =>
                `<li><a href="/topics/${escapeHtml(encodeURIComponent(item.tag))}">#${escapeHtml(item.tag)} (${item.postsCount})</a></li>`,
            ),
            '</ul>',
            '</nav>',
          ].join('')
        : '';
    fallbackHtml = [
      '<main data-edge-seo="topic" class="mx-auto max-w-3xl px-4 py-8">',
      topicBreadcrumbHtml,
      `<header class="mb-6"><h1 class="text-2xl font-bold">#${escapeHtml(normalizedTag)}</h1><p class="mt-1 text-sm text-slate-600 dark:text-slate-300">${escapeHtml(description)}</p><p class="mt-1 text-xs text-slate-500 dark:text-slate-400">共 ${totalPosts} 条公开动态 · <a href="/topics">热门话题目录</a> · <a href="${escapeHtml(topicRssPath)}" type="application/rss+xml">订阅 #${escapeHtml(normalizedTag)} RSS</a></p></header>`,
      relatedTopicsHtml,
      renderFeedSortNavHtml(topicBasePath, sort, '话题排序'),
      renderFeedSectionHtml(
        posts,
        sort,
        isOutOfRange,
        '话题动态列表',
        indexableTags,
      ),
      renderFeedPaginationNavHtml(
        feedCtx,
        Boolean(prevUrl || nextUrl),
        '返回话题首页',
      ),
      '<p class="mt-6 flex items-center gap-4 text-sm"><a href="/topics">返回热门话题目录</a><a href="/">返回社区首页</a></p>',
      '</main>',
    ].join('');
  }

  const isThinTopic = !isIndexableTopic(
    normalizedTag,
    totalPosts,
    topicThresholds,
  );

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
    robots:
      isOutOfRange || hasFilterQuery || sort === 'hot' || isThinTopic
        ? NOINDEX_FOLLOW_ROBOTS
        : undefined,
    ogType: 'website',
    ogSiteName: siteName,
    ogImage: resolvedOgImage,
    ogImageAlt: resolvedOgImageAlt,
    twitterCard: resolvedOgImage ? 'summary_large_image' : 'summary',
    jsonLd,
    extraJsonLd: [breadcrumbJsonLd],
    fallbackHtml,
    cacheControl: PUBLIC_CACHE_CONTROL,
  };
}

export async function buildTopicsIndexSeoDocument(
  db: D1Database,
  origin: string,
  searchParams?: URLSearchParams,
  options?: BuildSeoDocumentOptions,
): Promise<SeoDocument> {
  const visitorMode = options?.visitorMode ?? 'crawler';
  const includeFallbackHtml = visitorMode === 'crawler';
  const topicThresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: options?.minIndexableTopicPosts,
    minIndexableNonPillarTopicPosts: options?.minIndexableNonPillarTopicPosts,
  });
  const thresholdParams = getIndexableTopicThresholdBindParams(topicThresholds);
  const effectiveParams = searchParams ?? new URLSearchParams();
  const page = parseTopicsIndexSeoPage(effectiveParams);
  const hasFilterQuery = hasNonIndexableTopicsIndexQuery(effectiveParams);
  const offset = (page - 1) * TOPICS_INDEX_SEO_PAGE_SIZE;

  const [siteResult, countResult, topicsResult] = await db.batch([
    db.prepare('SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1'),
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         ${INDEXABLE_TOPICS_FROM_WHERE}`,
      )
      .bind(...thresholdParams),
    db
      .prepare(
        `SELECT ts.tag, ts.posts_count, ts.heat_score, ts.updated_at
         ${INDEXABLE_TOPICS_FROM_WHERE}
         ORDER BY ts.heat_score DESC, ts.posts_count DESC, ts.tag ASC
         LIMIT ? OFFSET ?`,
      )
      .bind(...thresholdParams, TOPICS_INDEX_SEO_PAGE_SIZE, offset),
  ]);

  const siteName = normalizeSiteName(
    siteResult?.results?.[0] as SiteNameRow | undefined,
  );
  const totalTopics = Number(
    (countResult?.results?.[0] as CountRow | undefined)?.cnt ?? 0,
  );
  const pageRows = (topicsResult?.results ?? []) as SeoTopicsIndexRow[];

  return buildDirectoryIndexSeoDocument<SeoTopicsIndexRow>({
    origin,
    siteName,
    page,
    pageSize: TOPICS_INDEX_SEO_PAGE_SIZE,
    offset,
    totalItems: totalTopics,
    rows: pageRows,
    hasFilterQuery,
    includeFallbackHtml,
    noindexWhenEmpty: false,
    heading: '热门话题目录',
    description: `浏览 ${siteName} 的 ${totalTopics} 个热门技术话题目录，按话题热度与公开动态数排序。`,
    breadcrumbLabel: '话题目录',
    dataEdgeSeo: 'topics-index',
    headerMetaHtml: `共 ${totalTopics} 个可索引话题 · <a href="/rss.xml" type="application/rss+xml">全站 RSS 订阅</a>`,
    sectionAriaLabel: '热门话题列表',
    sectionHeading: '热门话题',
    outOfRangeEmptyText: '当前页码超出范围，暂无话题',
    emptyListText: '暂无可索引热门话题',
    rootPath: '/topics',
    rootLabel: '返回话题目录首页',
    buildPagePath: (targetPage) => buildTopicsIndexSeoPath(targetPage),
    buildPageUrl: (targetOrigin, targetPage) =>
      buildTopicsIndexSeoUrl(targetOrigin, targetPage),
    mapJsonLdItem: (topic, normalizedOrigin) => ({
      url: `${normalizedOrigin}/topics/${encodeURIComponent(topic.tag)}`,
      name: `#${topic.tag}`,
    }),
    renderItemHtml: (topic) => {
      const topicPath = `/topics/${encodeURIComponent(topic.tag)}`;
      const count = Number(topic.posts_count ?? 0);
      return `<li><a href="${escapeHtml(topicPath)}">#${escapeHtml(topic.tag)}</a> · <span>${count} 条公开动态</span></li>`;
    },
  });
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

function resolveEffectiveRobots(
  doc: Pick<SeoDocument, 'robots' | 'status'>,
): string | undefined {
  const explicit = doc.robots?.trim();
  if (explicit) {
    return explicit;
  }
  return doc.status === 200 ? DEFAULT_INDEX_ROBOTS : undefined;
}

function normalizePositiveInt(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    return undefined;
  }
  return value;
}

function isDefaultOgImageUrl(ogImage: string, canonicalUrl?: string): boolean {
  if (ogImage === DEFAULT_OG_IMAGE_PATH) {
    return true;
  }
  try {
    const imageUrl = new URL(ogImage);
    if (imageUrl.pathname !== DEFAULT_OG_IMAGE_PATH) {
      return false;
    }
    if (!canonicalUrl) {
      return true;
    }
    return imageUrl.origin === new URL(canonicalUrl).origin;
  } catch {
    return false;
  }
}

export function buildHeadTagsHtml(doc: SeoDocument): string {
  const tags: string[] = [];

  tags.push(
    `<meta name="description" content="${escapeHtml(doc.description)}" />`,
  );

  const robots = resolveEffectiveRobots(doc);
  if (robots) {
    tags.push(`<meta name="robots" content="${escapeHtml(robots)}" />`);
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

  if (doc.oembedUrl?.trim()) {
    tags.push(
      `<link rel="alternate" type="application/json+oembed" title="${escapeHtml(doc.title)}" href="${escapeHtml(doc.oembedUrl.trim())}" />`,
    );
  }

  if (doc.relMeUrls && doc.relMeUrls.length > 0) {
    const seenRelMe = new Set<string>();
    for (const rawUrl of doc.relMeUrls) {
      const trimmed = rawUrl.trim();
      if (!trimmed || seenRelMe.has(trimmed)) continue;
      seenRelMe.add(trimmed);
      tags.push(`<link rel="me" href="${escapeHtml(trimmed)}" />`);
    }
  }

  if (doc.ogType && doc.canonicalUrl) {
    const ogLocale = doc.ogLocale?.trim() || DEFAULT_SEO_OG_LOCALE;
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
      const isDefaultOg = isDefaultOgImageUrl(doc.ogImage, doc.canonicalUrl);
      const ogImageWidth =
        normalizePositiveInt(doc.ogImageWidth) ??
        (isDefaultOg ? DEFAULT_OG_IMAGE_WIDTH : undefined);
      const ogImageHeight =
        normalizePositiveInt(doc.ogImageHeight) ??
        (isDefaultOg ? DEFAULT_OG_IMAGE_HEIGHT : undefined);
      if (ogImageWidth) {
        tags.push(
          `<meta property="og:image:width" content="${ogImageWidth}" />`,
        );
      }
      if (ogImageHeight) {
        tags.push(
          `<meta property="og:image:height" content="${ogImageHeight}" />`,
        );
      }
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
  /googlebot|google-inspectiontool|googleother|google-extended|feedfetcher-google|google-read-aloud|storebot-google|apis-google|adsbot-google|mediapartners-google|chrome-lighthouse|headlesschrome|bingbot|bingpreview|msnbot|baiduspider|yandex(?:bot|mobilebot|images|media)?|duckduckbot|bytespider|sogou|360spider|yisouspider|slurp|applebot|petalbot|twitterbot|facebookexternalhit|facebot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|micromessenger|wechat|qq\/|dingtalk|feishu|lark|pinterestbot|redditbot|embedly|quora link preview|skypeuripreview|vkshare|oai-searchbot|gptbot|claudebot|perplexitybot/i;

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

export function sanitizeVaryHeaderForEdgeCache(headers: Headers): void {
  const existing = headers.get('Vary');
  if (!existing) {
    return;
  }
  const tokens = existing
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.includes('*')) {
    headers.delete('Vary');
    return;
  }
  const hasAcceptEncoding = tokens.some(
    (token) => token.toLowerCase() === 'accept-encoding',
  );
  if (hasAcceptEncoding) {
    headers.set('Vary', 'Accept-Encoding');
  } else {
    headers.delete('Vary');
  }
}

export function buildEdgeSeoCacheResponse(response: Response): Response {
  const cloned = response.clone();
  const headers = new Headers(cloned.headers);
  sanitizeVaryHeaderForEdgeCache(headers);
  return new Response(cloned.body, {
    status: cloned.status,
    statusText: cloned.statusText,
    headers,
  });
}

export interface ApplySeoRewriterOptions {
  injectFallbackHtml?: boolean;
  cacheStatus?: SeoCacheStatus;
  modulePreloadHrefs?: readonly string[];
}

export function isPublicCommunitySeoRoute(routeMatch: SeoRouteMatch): boolean {
  return (
    routeMatch.kind === 'home' ||
    routeMatch.kind === 'topics_index' ||
    routeMatch.kind === 'starter_packs_index' ||
    routeMatch.kind === 'post' ||
    routeMatch.kind === 'user' ||
    routeMatch.kind === 'starter_pack' ||
    routeMatch.kind === 'curated_list' ||
    routeMatch.kind === 'topic'
  );
}

let cachedPublicRouteModulePreloads: string[] | null = null;
let inFlightPublicRouteModulePreloads: Promise<string[]> | null = null;

export function resetPublicRoutePreloadCache(): void {
  cachedPublicRouteModulePreloads = null;
  inFlightPublicRouteModulePreloads = null;
}

export async function loadPublicRouteModulePreloads(
  assets: Fetcher,
  reqUrl: string,
): Promise<string[]> {
  if (cachedPublicRouteModulePreloads !== null) {
    return cachedPublicRouteModulePreloads;
  }
  if (inFlightPublicRouteModulePreloads) {
    return await inFlightPublicRouteModulePreloads;
  }

  const manifestUrl = new URL(PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH, reqUrl);
  const loadPromise = (async (): Promise<string[]> => {
    try {
      const res = await assets.fetch(
        new Request(manifestUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
        }),
      );
      if (!res.ok) {
        return [];
      }
      const parsed = parsePublicRoutePreloadManifest(await res.json());
      if (parsed === null) {
        return [];
      }
      cachedPublicRouteModulePreloads = parsed;
      return parsed;
    } catch {
      return [];
    }
  })().finally(() => {
    inFlightPublicRouteModulePreloads = null;
  });

  inFlightPublicRouteModulePreloads = loadPromise;
  return await loadPromise;
}

export {
  buildModulePreloadTagsHtml,
  MAX_PUBLIC_ROUTE_MODULEPRELOADS,
  PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH,
  parsePublicRoutePreloadManifest,
  sanitizePublicRouteModulePreloads,
};

export function applySeoRewriter(
  baseResponse: Response,
  doc: SeoDocument,
  method: string,
  options?: ApplySeoRewriterOptions,
): Response {
  const injectFallbackHtml = options?.injectFallbackHtml ?? false;
  const htmlLang = doc.htmlLang?.trim() || DEFAULT_SEO_HTML_LANG;
  const contentLanguage = doc.contentLanguage?.trim() || htmlLang;
  const headers = new Headers(baseResponse.headers);
  appendVaryHeader(headers, 'User-Agent');
  if (doc.varyCookie) {
    appendVaryHeader(headers, 'Cookie');
  }
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Content-Language', contentLanguage);
  headers.set('Cache-Control', doc.cacheControl);
  if (options?.cacheStatus) {
    headers.set('X-Edge-Seo-Cache', options.cacheStatus);
  }
  headers.delete('Content-Length');
  headers.delete('ETag');
  const robots = resolveEffectiveRobots(doc);
  if (robots) {
    headers.set('X-Robots-Tag', robots);
  }

  if (method === 'HEAD') {
    return new Response(null, {
      status: doc.status,
      headers,
    });
  }

  const modulePreloadTagsHtml = buildModulePreloadTagsHtml(
    options?.modulePreloadHrefs,
  );
  const headTagsHtml = `${modulePreloadTagsHtml}${buildHeadTagsHtml(doc)}`;
  const responseWithStatus = new Response(baseResponse.body, {
    status: doc.status,
    headers,
  });

  let rewriter = new HTMLRewriter()
    .on('html', {
      element(element) {
        element.setAttribute('lang', htmlLang);
      },
    })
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

  if (
    routeMatch.kind === 'topic' &&
    resolveCanonicalTopicRedirectUrl(reqUrl, routeMatch.tag)
  ) {
    return null;
  }

  const normalizedOrigin = normalizeOrigin(reqUrl.origin);
  const params = new URLSearchParams();
  let pathname: string;

  if (routeMatch.kind === 'home' || routeMatch.kind === 'topic') {
    pathname =
      routeMatch.kind === 'home'
        ? '/'
        : `/topics/${encodeURIComponent(routeMatch.tag)}`;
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
  } else if (routeMatch.kind === 'topics_index') {
    pathname = '/topics';
    const page = parseTopicsIndexSeoPage(reqUrl.searchParams);
    if (page > 1) {
      params.set('page', String(page));
    }
    if (hasNonIndexableTopicsIndexQuery(reqUrl.searchParams)) {
      params.set('__filtered', '1');
    }
  } else if (routeMatch.kind === 'starter_packs_index') {
    pathname = '/starter-packs';
    const page = parseStarterPacksIndexSeoPage(reqUrl.searchParams);
    if (page > 1) {
      params.set('page', String(page));
    }
    if (hasNonIndexableStarterPacksIndexQuery(reqUrl.searchParams)) {
      params.set('__filtered', '1');
    }
  } else if (routeMatch.kind === 'post') {
    pathname = `/posts/${encodeURIComponent(routeMatch.id)}`;
  } else if (routeMatch.kind === 'starter_pack') {
    pathname = `/starter-packs/${encodeURIComponent(routeMatch.id)}`;
  } else if (routeMatch.kind === 'curated_list') {
    pathname = `/lists/${encodeURIComponent(routeMatch.id)}`;
  } else {
    pathname = `/users/${encodeURIComponent(routeMatch.id)}`;
    const page = parseUserSeoPage(reqUrl.searchParams);
    if (page > 1) {
      params.set('page', String(page));
    }
    if (hasNonIndexableUserQuery(reqUrl.searchParams)) {
      params.set('__filtered', '1');
    }
  }

  params.set('__seo_visitor', visitorMode);
  const cacheUrl = `${normalizedOrigin}${pathname}?${params.toString()}`;
  return new Request(cacheUrl, { method: 'GET' });
}

function isCacheableSeoDocument(doc: SeoDocument): boolean {
  if (doc.status !== 200) {
    return false;
  }
  if (doc.varyCookie) {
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
  {
    kind:
      | 'home'
      | 'topics_index'
      | 'starter_packs_index'
      | 'post'
      | 'user'
      | 'starter_pack'
      | 'curated_list'
      | 'topic';
  }
>;

async function buildPublicSeoDocument(
  db: D1Database,
  origin: string,
  routeMatch: PublicSeoRouteMatch,
  searchParams: URLSearchParams,
  visitorMode: SeoVisitorMode,
  minIndexableTopicPosts?: string | number | null,
  minIndexableNonPillarTopicPosts?: string | number | null,
): Promise<SeoDocument> {
  const options: BuildSeoDocumentOptions = {
    visitorMode,
    minIndexableTopicPosts,
    minIndexableNonPillarTopicPosts,
  };
  if (routeMatch.kind === 'home') {
    return await buildHomeSeoDocument(db, origin, searchParams, options);
  }
  if (routeMatch.kind === 'topics_index') {
    return await buildTopicsIndexSeoDocument(db, origin, searchParams, options);
  }
  if (routeMatch.kind === 'starter_packs_index') {
    return await buildStarterPacksIndexSeoDocument(
      db,
      origin,
      searchParams,
      options,
    );
  }
  if (routeMatch.kind === 'post') {
    return await buildPostSeoDocument(db, origin, routeMatch.id, options);
  }
  if (routeMatch.kind === 'user') {
    return await buildUserSeoDocument(
      db,
      origin,
      routeMatch.id,
      searchParams,
      options,
    );
  }
  if (routeMatch.kind === 'starter_pack') {
    return await buildStarterPackSeoDocument(
      db,
      origin,
      routeMatch.id,
      options,
    );
  }
  if (routeMatch.kind === 'curated_list') {
    return await buildCuratedListSeoDocument(
      db,
      origin,
      routeMatch.id,
      options,
    );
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

  if (routeMatch.kind === 'topic') {
    const redirectUrl = resolveCanonicalTopicRedirectUrl(
      reqUrl,
      routeMatch.tag,
    );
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
      return baseResponse;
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
      return baseResponse;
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
        appendVaryHeader(hitHeaders, 'User-Agent');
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

  const shouldInjectPublicModulePreloads =
    isPublicCommunitySeoRoute(routeMatch) &&
    visitorMode === 'browser' &&
    method === 'GET';
  const baseResponsePromise = fetchBaseIndexHtml(assets, c.req.url);
  const docResultPromise = buildPublicSeoDocument(
    c.env.DB,
    reqUrl.origin,
    routeMatch,
    reqUrl.searchParams,
    visitorMode,
    c.env.MIN_INDEXABLE_TOPIC_POSTS,
    c.env.MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  ).then(
    (doc) => ({ ok: true as const, doc }),
    (err: unknown) => ({ ok: false as const, err }),
  );
  const modulePreloadHrefsPromise = shouldInjectPublicModulePreloads
    ? loadPublicRouteModulePreloads(assets, c.req.url)
    : Promise.resolve<string[]>([]);

  const [baseResponse, docResult, modulePreloadHrefs] = await Promise.all([
    baseResponsePromise,
    docResultPromise,
    modulePreloadHrefsPromise,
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
    appendVaryHeader(fallbackHeaders, 'User-Agent');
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
    modulePreloadHrefs,
  });

  if (shouldCache && edgeCache && cacheKey) {
    const responseToCache = buildEdgeSeoCacheResponse(response);
    await runInBackground(
      c,
      () =>
        edgeCache.put(cacheKey, responseToCache).catch((err) => {
          console.error('Edge SEO cache put failed:', err);
        }),
      'edge-seo-cache-put',
      { awaitFallback: true },
    );
  }

  return response;
}
