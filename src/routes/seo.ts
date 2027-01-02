import type { Context, MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import { extractPostHeadline } from '../../shared/post-headline';
import {
  isIndexableTopic,
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  resolveMinIndexableNonPillarTopicPosts,
  resolveMinIndexableTopicPosts,
  resolveTopicIndexabilityThresholds,
  type TopicIndexabilityThresholds,
} from '../../shared/topic-taxonomy';
import { projectSeoProtectedContent } from '../lib/content-protection';
import {
  classifySeoRoute,
  resolvePublicImageUrl,
  resolvePublicPostImages,
} from '../lib/edge-seo';
import { parsePostImages } from '../lib/posts-query';
import {
  buildNormalizedEdgeCacheKey,
  matchesIfNoneMatch,
  withPublicEdgeCache,
} from '../lib/public-edge-cache';
import {
  getIndexableTopicThresholdBindParams,
  INDEXABLE_TOPICS_FROM_WHERE,
} from '../lib/topic-indexability-sql';
import { MAX_HASHTAG_LENGTH } from '../lib/validation';
import type { AppEnv } from '../types';

export {
  MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  MIN_INDEXABLE_TOPIC_POSTS,
  matchesIfNoneMatch,
  resolveMinIndexableNonPillarTopicPosts,
  resolveMinIndexableTopicPosts,
  resolveTopicIndexabilityThresholds,
};

export const SITEMAP_PAGE_SIZE = 2000;
export const NOINDEX_HEADER_VALUE = 'noindex, nofollow';

export const SITEMAP_INDEX_CACHE_CONTROL = 'public, max-age=300, s-maxage=900';
export const SITEMAP_LATEST_CACHE_CONTROL = 'public, max-age=300, s-maxage=900';
export const SITEMAP_ARCHIVE_CACHE_CONTROL =
  'public, max-age=600, s-maxage=1800';
export const SITEMAP_NO_STORE_CACHE_CONTROL = 'no-store';

export const RSS_FEED_LIMIT = 100;
export const RSS_CONTENT_TYPE = 'application/rss+xml; charset=utf-8';
export const RSS_CACHE_CONTROL =
  'public, max-age=300, s-maxage=900, stale-while-revalidate=600';
export const RSS_EMPTY_TOPIC_CACHE_CONTROL = 'no-cache';
const DEFAULT_RSS_SITE_NAME = 'dev社区';
const RSS_DESCRIPTION_MAX_LENGTH = 600;
const RSS_DESCRIPTION_EXCERPT_LENGTH = 320;

interface SitemapLastmodRow {
  latest_lastmod: string | null;
}

interface SitemapEntityTimestampRow {
  latest_updated_at: string | null;
  latest_created_at: string | null;
}

interface SitemapPostRow {
  id: string;
  image_url: string | null;
  images_json?: string | null;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  updated_at: string | null;
  created_at: string | null;
}

interface SitemapUserRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
  latest_post_at?: string | null;
}

interface SitemapTopicRow {
  tag: string;
  posts_count?: number | string | null;
  updated_at: string | null;
}

interface SitemapStarterPackRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

interface SitemapCuratedListRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

interface RssSiteNameRow {
  site_name: string | null;
}

interface RssUserProfileRow {
  id: string;
  nickname: string | null;
  bio: string | null;
  noindex?: number | null;
  hide_from_logged_out?: number | null;
}

interface RssPostRow {
  id: string;
  content: string | null;
  image_url: string | null;
  images_json?: string | null;
  tags_json?: string | null;
  content_warning?: string | null;
  self_labels_json?: string | null;
  is_sensitive?: number | null;
  created_at: string | null;
  updated_at?: string | null;
  author_nickname: string | null;
}

export interface RssMediaAttachment {
  url: string;
  mimeType: string;
  alt?: string;
}

export interface RssFeedItem {
  title: string;
  link: string;
  guid: string;
  pubDate: string | null;
  author?: string | null;
  description: string;
  contentHtml?: string | null;
  categories?: string[];
  media?: RssMediaAttachment | null;
}

export interface RssChannelInput {
  title: string;
  link: string;
  selfUrl: string;
  description: string;
  language?: string;
  lastBuildDate?: string | null;
  items: RssFeedItem[];
}

export interface SitemapImageEntry {
  loc: string;
}

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string | null;
  images?: SitemapImageEntry[];
}

export interface SitemapIndexEntry {
  loc: string;
  lastmod?: string | null;
}

export function isNoIndexPath(pathname: string): boolean {
  const normalized =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;
  return (
    pathname.startsWith('/api/') ||
    normalized === '/embed' ||
    normalized.startsWith('/embed/') ||
    normalized === '/moderation-lists' ||
    normalized.startsWith('/moderation-lists/') ||
    classifySeoRoute(pathname).kind === 'private'
  );
}

export function withNoIndexHeader(res: Response): Response {
  if (res.status === 101) {
    return res;
  }
  const headers = new Headers(res.headers);
  headers.set('X-Robots-Tag', NOINDEX_HEADER_VALUE);
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

const PUBLIC_UPLOAD_ASSET_PREFIX = '/api/uploads/';

export function isPublicUploadAssetPath(pathname: string): boolean {
  if (!pathname.startsWith(PUBLIC_UPLOAD_ASSET_PREFIX)) {
    return false;
  }
  const assetId = pathname.slice(PUBLIC_UPLOAD_ASSET_PREFIX.length);
  return (
    assetId.length > 0 &&
    !assetId.includes('/') &&
    assetId !== '.' &&
    assetId !== '..'
  );
}

export const noIndexApiMiddleware: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  await next();
  const method = c.req.method.toUpperCase();
  const status = c.res.status;
  const isIndexableUploadStatus =
    (status >= 200 && status < 300) || status === 304;
  if (
    (method === 'GET' || method === 'HEAD') &&
    isPublicUploadAssetPath(c.req.path) &&
    isIndexableUploadStatus
  ) {
    return;
  }
  c.res = withNoIndexHeader(c.res);
};

function stripInvalidXmlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const isInvalid =
      (code >= 0x00 && code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f;
    if (!isInvalid) {
      out += value[i];
    }
  }
  return out;
}

export function escapeXml(value: string): string {
  return stripInvalidXmlChars(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function escapeCdata(value: string): string {
  return stripInvalidXmlChars(value).replaceAll(']]>', ']]]]><![CDATA[>');
}

export function buildRssItemContentHtml(
  content: string,
  images: ReadonlyArray<{ url: string; alt?: string }> = [],
  fallbackAlt?: string | null,
): string {
  const parts: string[] = [];
  const normalized = stripInvalidXmlChars(
    content.replace(/\r\n/g, '\n'),
  ).trim();
  if (normalized) {
    const paragraphs = normalized
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
    for (const paragraph of paragraphs) {
      const escapedLines = paragraph
        .split('\n')
        .map((line) => escapeXml(line))
        .join('<br />');
      parts.push(`<p>${escapedLines}</p>`);
    }
  }
  const defaultAlt = fallbackAlt?.trim() || '';
  for (const img of images) {
    const alt = img.alt?.trim() || defaultAlt;
    parts.push(
      `<p><img src="${escapeXml(img.url)}" alt="${escapeXml(alt)}" referrerpolicy="no-referrer" /></p>`,
    );
  }
  return parts.join('\n');
}

export function formatRfc2822Date(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
    trimmed,
  )
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toUTCString();
}

export function inferImageMimeType(url: string): string {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith('.png')) return 'image/png';
    if (pathname.endsWith('.webp')) return 'image/webp';
    if (pathname.endsWith('.gif')) return 'image/gif';
    if (pathname.endsWith('.svg')) return 'image/svg+xml';
    if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) {
      return 'image/jpeg';
    }
  } catch {
    // Fall through to default MIME type
  }
  return 'image/jpeg';
}

export function selectPostCoverImage(
  imagesJson: string | null | undefined,
  imageUrl: string | null | undefined,
  origin: string,
  fallbackAlt?: string | null,
): RssMediaAttachment | null {
  const normalizedFallbackAlt = fallbackAlt?.trim() || undefined;
  const images = parsePostImages(imagesJson, imageUrl);
  for (const img of images) {
    const resolved = resolvePublicImageUrl(img.url, origin);
    if (resolved) {
      const alt = img.alt?.trim() || normalizedFallbackAlt;
      return {
        url: resolved,
        mimeType: inferImageMimeType(resolved),
        ...(alt ? { alt } : {}),
      };
    }
  }
  const fallback = resolvePublicImageUrl(imageUrl, origin);
  if (fallback) {
    return {
      url: fallback,
      mimeType: inferImageMimeType(fallback),
      ...(normalizedFallbackAlt ? { alt: normalizedFallbackAlt } : {}),
    };
  }
  return null;
}

export function buildRssItemDescription(content: string): string {
  const normalized = stripInvalidXmlChars(
    content.replace(/\r\n/g, '\n'),
  ).trim();
  if (!normalized) {
    return '';
  }
  if (normalized.length <= RSS_DESCRIPTION_MAX_LENGTH) {
    return normalized;
  }

  const excerpt = `${normalized.slice(0, RSS_DESCRIPTION_EXCERPT_LENGTH).trimEnd()}...`;
  const refLines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /https?:\/\/\S+/i.test(line));
  const missingRefLines = refLines.filter((line) => !excerpt.includes(line));
  if (missingRefLines.length === 0) {
    return excerpt;
  }
  return `${excerpt}\n\n参考链接：\n${missingRefLines.slice(0, 3).join('\n')}`;
}

export function normalizeTopicTagParam(
  raw: string | undefined | null,
): string | null {
  if (!raw) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const normalized = decoded.trim().replace(/^#+/, '').trim();
  if (!normalized || normalized.length > MAX_HASHTAG_LENGTH) {
    return null;
  }
  return normalized;
}

const MAX_USER_ID_PARAM_LENGTH = 128;

export function normalizeUserIdParam(
  raw: string | undefined | null,
): string | null {
  if (!raw) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const normalized = decoded.trim();
  if (
    !normalized ||
    normalized.length > MAX_USER_ID_PARAM_LENGTH ||
    normalized.includes('/') ||
    normalized.includes('\\') ||
    normalized === '.' ||
    normalized === '..'
  ) {
    return null;
  }
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return null;
    }
  }
  return normalized;
}

export async function computeWeakXmlEtag(xml: string): Promise<string> {
  const bytes = new TextEncoder().encode(xml);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `W/"${hex.slice(0, 32)}"`;
}

function buildConditionalNotModifiedResponse(
  etag: string,
  cacheControl: string,
): Response {
  return new Response(null, {
    status: 304,
    headers: {
      ETag: etag,
      'Cache-Control': cacheControl,
    },
  });
}

function parseRssPostTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function buildRssFeedXml(channel: RssChannelInput): string {
  const language = channel.language?.trim() || 'zh-CN';
  const lastBuildDate =
    channel.lastBuildDate ??
    channel.items.find((item) => item.pubDate)?.pubDate ??
    null;

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${escapeXml(channel.title)}</title>`,
    `    <link>${escapeXml(channel.link)}</link>`,
    `    <description>${escapeXml(channel.description)}</description>`,
    `    <language>${escapeXml(language)}</language>`,
    `    <atom:link href="${escapeXml(channel.selfUrl)}" rel="self" type="application/rss+xml" />`,
  ];

  if (lastBuildDate) {
    lines.push(
      `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    );
  }
  lines.push('    <ttl>30</ttl>');

  for (const item of channel.items) {
    lines.push('    <item>');
    lines.push(`      <title>${escapeXml(item.title)}</title>`);
    lines.push(`      <link>${escapeXml(item.link)}</link>`);
    lines.push(`      <guid isPermaLink="true">${escapeXml(item.guid)}</guid>`);
    if (item.pubDate) {
      lines.push(`      <pubDate>${escapeXml(item.pubDate)}</pubDate>`);
    }
    if (item.author?.trim()) {
      lines.push(
        `      <dc:creator>${escapeXml(item.author.trim())}</dc:creator>`,
      );
    }
    if (item.categories && item.categories.length > 0) {
      for (const category of item.categories) {
        if (category.trim()) {
          lines.push(
            `      <category>${escapeXml(category.trim())}</category>`,
          );
        }
      }
    }
    lines.push(
      `      <description>${escapeXml(item.description)}</description>`,
    );
    const contentHtml = item.contentHtml?.trim();
    if (contentHtml) {
      lines.push(
        `      <content:encoded><![CDATA[${escapeCdata(contentHtml)}]]></content:encoded>`,
      );
    }
    if (item.media) {
      if (item.media.alt?.trim()) {
        lines.push(
          `      <media:content url="${escapeXml(item.media.url)}" medium="image" type="${escapeXml(item.media.mimeType)}">`,
        );
        lines.push(
          `        <media:description>${escapeXml(item.media.alt.trim())}</media:description>`,
        );
        lines.push('      </media:content>');
      } else {
        lines.push(
          `      <media:content url="${escapeXml(item.media.url)}" medium="image" type="${escapeXml(item.media.mimeType)}" />`,
        );
      }
    }
    lines.push('    </item>');
  }

  lines.push('  </channel>');
  lines.push('</rss>');
  return `${lines.join('\n')}\n`;
}

function mapPostRowsToRssItems(
  rows: RssPostRow[],
  origin: string,
): RssFeedItem[] {
  const items: RssFeedItem[] = [];
  for (const post of rows) {
    if (!post.id) {
      continue;
    }
    const content = post.content ?? '';
    const protection = projectSeoProtectedContent({
      content,
      contentWarning: post.content_warning,
      selfLabels: post.self_labels_json,
      isSensitive: post.is_sensitive,
    });
    const postUrl = `${origin}/posts/${encodeURIComponent(post.id)}`;
    if (protection.isProtected) {
      const notice = protection.noticeText;
      const title = extractPostHeadline(notice, 80);
      const contentHtml = buildRssItemContentHtml(notice, [], title);
      items.push({
        title,
        link: postUrl,
        guid: postUrl,
        pubDate: formatRfc2822Date(post.created_at),
        author: post.author_nickname?.trim() || null,
        description: buildRssItemDescription(notice),
        ...(contentHtml ? { contentHtml } : {}),
        categories: parseRssPostTags(post.tags_json),
        media: null,
      });
      continue;
    }
    const title = extractPostHeadline(content, 80);
    const postImages = resolvePublicPostImages(
      post.images_json,
      post.image_url,
      origin,
    );
    const contentHtml = buildRssItemContentHtml(content, postImages, title);
    items.push({
      title,
      link: postUrl,
      guid: postUrl,
      pubDate: formatRfc2822Date(post.created_at),
      author: post.author_nickname?.trim() || null,
      description: buildRssItemDescription(content),
      ...(contentHtml ? { contentHtml } : {}),
      categories: parseRssPostTags(post.tags_json),
      media: selectPostCoverImage(
        post.images_json,
        post.image_url,
        origin,
        title,
      ),
    });
  }
  return items;
}

function rssXmlResponse(
  c: Context<AppEnv>,
  xml: string,
  status: 200 | 503,
  cacheControl: string,
  extraHeaders?: Record<string, string>,
): Response {
  return c.body(xml, status, {
    'Content-Type': RSS_CONTENT_TYPE,
    'Cache-Control': cacheControl,
    ...extraHeaders,
  });
}

export function normalizeIsoDate(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

export function resolveSiteOrigin(c: Context<AppEnv>): string {
  const reqUrl = new URL(c.req.url);
  const rawProto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim();
  const normalizedProto =
    rawProto &&
    (rawProto.toLowerCase() === 'http' || rawProto.toLowerCase() === 'https')
      ? rawProto.toLowerCase()
      : reqUrl.protocol.replace(':', '');

  const rawHost = c.req.header('x-forwarded-host')?.split(',')[0]?.trim();
  if (rawHost && !/[\s/?#@\\]/.test(rawHost)) {
    try {
      return new URL(`${normalizedProto}://${rawHost}`).origin;
    } catch {
      // Fall through to request URL host
    }
  }

  return `${normalizedProto}://${reqUrl.host}`;
}

export function parseSitemapPageParam(
  raw: string | undefined | null,
  pageSize = SITEMAP_PAGE_SIZE,
): number | null {
  if (!raw || !/^[1-9]\d*$/.test(raw)) {
    return null;
  }
  const page = Number.parseInt(raw, 10);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger((page - 1) * pageSize)
  ) {
    return null;
  }
  return page;
}

function maxIsoDate(
  ...values: Array<string | null | undefined>
): string | null {
  let latest: string | null = null;
  for (const val of values) {
    if (val && (!latest || val > latest)) {
      latest = val;
    }
  }
  return latest;
}

function getShardCacheControl(page: number): string {
  return page > 1
    ? SITEMAP_ARCHIVE_CACHE_CONTROL
    : SITEMAP_LATEST_CACHE_CONTROL;
}

export function buildSitemapIndexXml(entries: SitemapIndexEntry[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries) {
    lines.push('  <sitemap>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    }
    lines.push('  </sitemap>');
  }

  lines.push('</sitemapindex>');
  return `${lines.join('\n')}\n`;
}

export function buildSitemapXml(entries: SitemapUrlEntry[]): string {
  const hasImages = entries.some(
    (entry) => Array.isArray(entry.images) && entry.images.length > 0,
  );
  const urlsetOpenTag = hasImages
    ? '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'
    : '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', urlsetOpenTag];

  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    }
    if (entry.images && entry.images.length > 0) {
      for (const image of entry.images) {
        lines.push('    <image:image>');
        lines.push(`      <image:loc>${escapeXml(image.loc)}</image:loc>`);
        lines.push('    </image:image>');
      }
    }
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

async function sitemapXmlResponse(
  c: Context<AppEnv>,
  xml: string,
  status: 200 | 503,
  cacheControl: string,
): Promise<Response> {
  if (status === 200) {
    const etag = await computeWeakXmlEtag(xml);
    if (matchesIfNoneMatch(c.req.header('if-none-match'), etag)) {
      return buildConditionalNotModifiedResponse(etag, cacheControl);
    }
    return c.body(xml, 200, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': cacheControl,
      ETag: etag,
    });
  }
  return c.body(xml, status, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': cacheControl,
  });
}

function sitemapNotFoundResponse(c: Context<AppEnv>): Response {
  return c.body('Not Found', 404, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': SITEMAP_NO_STORE_CACHE_CONTROL,
    'X-Robots-Tag': NOINDEX_HEADER_VALUE,
  });
}

export function buildSitemapCacheKey(c: Context<AppEnv>): Request {
  const origin = resolveSiteOrigin(c);
  const pathname = new URL(c.req.url).pathname;
  return buildNormalizedEdgeCacheKey({ origin, pathname });
}

async function withSitemapEdgeCache(
  c: Context<AppEnv>,
  handler: () => Promise<Response>,
): Promise<Response> {
  return await withPublicEdgeCache(
    c,
    {
      cacheKey: buildSitemapCacheKey(c),
      label: 'sitemap-cache-put',
      conditionalEtag: true,
    },
    handler,
  );
}

interface SitemapShardOptions<TRow> {
  page: number;
  sql: string;
  params?: ReadonlyArray<unknown>;
  label: string;
  mapRow: (row: TRow, origin: string) => SitemapUrlEntry | null;
}

async function handleSitemapShard<TRow>(
  c: Context<AppEnv>,
  options: SitemapShardOptions<TRow>,
): Promise<Response> {
  const origin = resolveSiteOrigin(c);
  const offset = (options.page - 1) * SITEMAP_PAGE_SIZE;

  try {
    const result = await c.env.DB.prepare(options.sql)
      .bind(...(options.params ?? []), SITEMAP_PAGE_SIZE, offset)
      .all<TRow>();

    const rows = result?.results ?? [];
    const entries: SitemapUrlEntry[] = [];
    for (const row of rows) {
      const entry = options.mapRow(row, origin);
      if (entry) {
        entries.push(entry);
      }
    }

    if (entries.length === 0) {
      return sitemapNotFoundResponse(c);
    }

    return await sitemapXmlResponse(
      c,
      buildSitemapXml(entries),
      200,
      getShardCacheControl(options.page),
    );
  } catch (err) {
    console.error(
      `Failed to generate ${options.label} sitemap page ${options.page}:`,
      err,
    );
    return await sitemapXmlResponse(
      c,
      buildSitemapXml([{ loc: `${origin}/` }]),
      503,
      SITEMAP_NO_STORE_CACHE_CONTROL,
    );
  }
}

const INDEXABLE_POSTS_FROM_WHERE = `FROM posts p
JOIN users u ON u.id = p.author_id
WHERE p.visibility = 'public' AND u.status = 'active' AND u.noindex = 0 AND u.hide_from_logged_out = 0`;

const INDEXABLE_USERS_BASE_FROM_WHERE = `FROM users u
WHERE u.status = 'active'
  AND u.posts_count > 0
  AND u.is_private = 0
  AND u.noindex = 0
  AND u.hide_from_logged_out = 0`;

const INDEXABLE_USERS_FROM_WHERE = `${INDEXABLE_USERS_BASE_FROM_WHERE}
  AND EXISTS (
    SELECT 1
    FROM posts p
    WHERE p.author_id = u.id AND p.visibility = 'public'
  )`;

const INDEXABLE_STARTER_PACKS_FROM_WHERE = `FROM starter_packs sp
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
  )`;

const INDEXABLE_CURATED_LISTS_FROM_WHERE = `FROM user_lists ul
CROSS JOIN users u ON u.id = ul.owner_id
WHERE ul.visibility = 'public'
  AND u.status = 'active'
  AND u.is_private = 0
  AND u.noindex = 0
  AND u.hide_from_logged_out = 0
  AND EXISTS (
    SELECT 1
    FROM user_list_members ulm
    CROSS JOIN users mu ON mu.id = ulm.member_user_id AND mu.status = 'active' AND mu.hide_from_logged_out = 0
    WHERE ulm.list_id = ul.id
  )`;

async function handleTopicsShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  const thresholds = resolveTopicIndexabilityThresholds({
    minIndexableTopicPosts: c.env.MIN_INDEXABLE_TOPIC_POSTS,
    minIndexableNonPillarTopicPosts: c.env.MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
  });

  return await handleSitemapShard<SitemapTopicRow>(c, {
    page,
    label: 'topics',
    sql: `SELECT ts.tag, ts.posts_count, ts.updated_at
          ${INDEXABLE_TOPICS_FROM_WHERE}
          ORDER BY ts.heat_score DESC, ts.posts_count DESC, ts.tag ASC
          LIMIT ? OFFSET ?`,
    params: getIndexableTopicThresholdBindParams(thresholds),
    mapRow(topic, origin) {
      const tag = topic.tag?.trim();
      if (!tag) {
        return null;
      }
      const postsCount = Number(topic.posts_count ?? 0);
      if (!isIndexableTopic(tag, postsCount, thresholds)) {
        return null;
      }
      return {
        loc: `${origin}/topics/${encodeURIComponent(tag)}`,
        lastmod: normalizeIsoDate(topic.updated_at),
      };
    },
  });
}

async function handleUsersShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  return await handleSitemapShard<SitemapUserRow>(c, {
    page,
    label: 'users',
    sql: `WITH paged_users AS (
            SELECT u.id,
                   u.updated_at,
                   u.created_at
            ${INDEXABLE_USERS_FROM_WHERE}
            ORDER BY u.created_at DESC, u.id DESC
            LIMIT ? OFFSET ?
          )
          SELECT pu.id,
                 pu.updated_at,
                 pu.created_at,
                 (
                   SELECT MAX(p.created_at)
                   FROM posts p
                   WHERE p.author_id = pu.id AND p.visibility = 'public'
                 ) AS latest_post_at
          FROM paged_users pu`,
    mapRow(user, origin) {
      if (!user.id) {
        return null;
      }
      return {
        loc: `${origin}/users/${encodeURIComponent(user.id)}`,
        lastmod: maxIsoDate(
          normalizeIsoDate(user.updated_at),
          normalizeIsoDate(user.created_at),
          normalizeIsoDate(user.latest_post_at),
        ),
      };
    },
  });
}

async function handlePostsShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  return await handleSitemapShard<SitemapPostRow>(c, {
    page,
    label: 'posts',
    sql: `SELECT p.id,
                 p.image_url,
                 p.images_json,
                 p.content_warning,
                 p.self_labels_json,
                 p.is_sensitive,
                 p.updated_at,
                 p.created_at
          ${INDEXABLE_POSTS_FROM_WHERE}
          ORDER BY p.created_at DESC, p.id DESC
          LIMIT ? OFFSET ?`,
    mapRow(post, origin) {
      if (!post.id) {
        return null;
      }
      const lastmod =
        normalizeIsoDate(post.updated_at) ?? normalizeIsoDate(post.created_at);
      const protection = projectSeoProtectedContent({
        contentWarning: post.content_warning,
        selfLabels: post.self_labels_json,
        isSensitive: post.is_sensitive,
      });
      const postImages = protection.isProtected
        ? []
        : resolvePublicPostImages(post.images_json, post.image_url, origin);
      const images: SitemapImageEntry[] | undefined =
        postImages.length > 0
          ? postImages.map((img) => ({
              loc: img.url,
            }))
          : undefined;

      return {
        loc: `${origin}/posts/${encodeURIComponent(post.id)}`,
        lastmod,
        images,
      };
    },
  });
}

async function handleStarterPacksShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  return await handleSitemapShard<SitemapStarterPackRow>(c, {
    page,
    label: 'starter-packs',
    sql: `SELECT sp.id, sp.updated_at, sp.created_at
          ${INDEXABLE_STARTER_PACKS_FROM_WHERE}
          ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
          LIMIT ? OFFSET ?`,
    mapRow(pack, origin) {
      if (!pack.id) {
        return null;
      }
      const lastmod =
        normalizeIsoDate(pack.updated_at) ?? normalizeIsoDate(pack.created_at);
      return {
        loc: `${origin}/starter-packs/${encodeURIComponent(pack.id)}`,
        lastmod,
      };
    },
  });
}

async function handleListsShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  return await handleSitemapShard<SitemapCuratedListRow>(c, {
    page,
    label: 'lists',
    sql: `SELECT ul.id, ul.updated_at, ul.created_at
          ${INDEXABLE_CURATED_LISTS_FROM_WHERE}
          ORDER BY ul.updated_at DESC, ul.created_at DESC, ul.id DESC
          LIMIT ? OFFSET ?`,
    mapRow(list, origin) {
      if (!list.id) {
        return null;
      }
      const lastmod =
        normalizeIsoDate(list.updated_at) ?? normalizeIsoDate(list.created_at);
      return {
        loc: `${origin}/lists/${encodeURIComponent(list.id)}`,
        lastmod,
      };
    },
  });
}

interface SitemapLastmodSummary {
  postsLastmod: string | null;
  usersLastmod: string | null;
  topicsLastmod: string | null;
  starterPacksLastmod: string | null;
  listsLastmod: string | null;
  latestTimestamp: string | null;
}

interface SitemapIndexAggregateSummary extends SitemapLastmodSummary {
  postsTotal: number;
  usersTotal: number;
  topicsTotal: number;
  starterPacksTotal: number;
  listsTotal: number;
}

interface SitemapStaticLastmodSummary extends SitemapLastmodSummary {
  hasIndexableStarterPacks: boolean;
}

export type SitemapShardEntityKind =
  'posts' | 'users' | 'topics' | 'starter-packs' | 'lists';

interface SitemapShardLastmodRow {
  shard_page: number | string | null;
  shard_count?: number | string | null;
  latest_lastmod?: string | null;
  latest_updated_at?: string | null;
  latest_created_at?: string | null;
  latest_post_at?: string | null;
}

export interface SitemapShardPageCounts {
  postsPages: number;
  usersPages: number;
  topicsPages: number;
  starterPacksPages: number;
  listsPages: number;
}

export interface SitemapShardLastmodMaps {
  posts: Map<number, string>;
  users: Map<number, string>;
  topics: Map<number, string>;
  starterPacks: Map<number, string>;
  lists: Map<number, string>;
}

export interface SitemapIndexShardSummary extends SitemapIndexAggregateSummary {
  shardLastmods: SitemapShardLastmodMaps;
}

export interface BuiltSitemapShardLastmodBatch {
  kinds: SitemapShardEntityKind[];
  statements: Array<ReturnType<AppEnv['Bindings']['DB']['prepare']>>;
}

function buildPostsShardAggregationStatement(
  db: AppEnv['Bindings']['DB'],
  pageSize: number,
) {
  return db
    .prepare(
      `WITH ranked_posts AS (
         SELECT p.updated_at,
                p.created_at,
                ROW_NUMBER() OVER (ORDER BY p.created_at DESC, p.id DESC) AS row_num
         ${INDEXABLE_POSTS_FROM_WHERE}
       )
       SELECT CAST((row_num - 1) / ? AS INTEGER) + 1 AS shard_page,
              COUNT(*) AS shard_count,
              MAX(updated_at) AS latest_updated_at,
              MAX(created_at) AS latest_created_at
       FROM ranked_posts
       GROUP BY shard_page
       ORDER BY shard_page ASC`,
    )
    .bind(pageSize);
}

function buildUsersShardAggregationStatement(
  db: AppEnv['Bindings']['DB'],
  pageSize: number,
) {
  return db
    .prepare(
      `WITH candidate_users AS MATERIALIZED (
         SELECT u.id,
                u.updated_at,
                u.created_at,
                (
                  SELECT MAX(p.created_at)
                  FROM posts p
                  WHERE p.author_id = u.id AND p.visibility = 'public'
                ) AS latest_post_at
         ${INDEXABLE_USERS_BASE_FROM_WHERE}
         ORDER BY u.created_at DESC, u.id DESC
       ),
       ranked_users AS (
         SELECT updated_at,
                created_at,
                latest_post_at,
                ROW_NUMBER() OVER (ORDER BY created_at DESC, id DESC) AS row_num
         FROM candidate_users
         WHERE latest_post_at IS NOT NULL
       )
       SELECT CAST((row_num - 1) / ? AS INTEGER) + 1 AS shard_page,
              COUNT(*) AS shard_count,
              MAX(updated_at) AS latest_updated_at,
              MAX(created_at) AS latest_created_at,
              MAX(latest_post_at) AS latest_post_at
       FROM ranked_users
       GROUP BY shard_page
       ORDER BY shard_page ASC`,
    )
    .bind(pageSize);
}

function buildTopicsShardAggregationStatement(
  db: AppEnv['Bindings']['DB'],
  thresholds: TopicIndexabilityThresholds,
  pageSize: number,
) {
  return db
    .prepare(
      `WITH ranked_topics AS (
         SELECT ts.updated_at,
                ROW_NUMBER() OVER (ORDER BY ts.heat_score DESC, ts.posts_count DESC, ts.tag ASC) AS row_num
         ${INDEXABLE_TOPICS_FROM_WHERE}
       )
       SELECT CAST((row_num - 1) / ? AS INTEGER) + 1 AS shard_page,
              COUNT(*) AS shard_count,
              MAX(updated_at) AS latest_lastmod
       FROM ranked_topics
       GROUP BY shard_page
       ORDER BY shard_page ASC`,
    )
    .bind(...getIndexableTopicThresholdBindParams(thresholds), pageSize);
}

function buildStarterPacksShardAggregationStatement(
  db: AppEnv['Bindings']['DB'],
  pageSize: number,
) {
  return db
    .prepare(
      `WITH ranked_starter_packs AS (
         SELECT sp.updated_at,
                sp.created_at,
                ROW_NUMBER() OVER (ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC) AS row_num
         ${INDEXABLE_STARTER_PACKS_FROM_WHERE}
       )
       SELECT CAST((row_num - 1) / ? AS INTEGER) + 1 AS shard_page,
              COUNT(*) AS shard_count,
              MAX(updated_at) AS latest_updated_at,
              MAX(created_at) AS latest_created_at
       FROM ranked_starter_packs
       GROUP BY shard_page
       ORDER BY shard_page ASC`,
    )
    .bind(pageSize);
}

function buildListsShardAggregationStatement(
  db: AppEnv['Bindings']['DB'],
  pageSize: number,
) {
  return db
    .prepare(
      `WITH ranked_lists AS (
         SELECT ul.updated_at,
                ul.created_at,
                ROW_NUMBER() OVER (ORDER BY ul.updated_at DESC, ul.created_at DESC, ul.id DESC) AS row_num
         ${INDEXABLE_CURATED_LISTS_FROM_WHERE}
       )
       SELECT CAST((row_num - 1) / ? AS INTEGER) + 1 AS shard_page,
              COUNT(*) AS shard_count,
              MAX(updated_at) AS latest_updated_at,
              MAX(created_at) AS latest_created_at
       FROM ranked_lists
       GROUP BY shard_page
       ORDER BY shard_page ASC`,
    )
    .bind(pageSize);
}

export function buildSitemapIndexShardStatements(
  db: AppEnv['Bindings']['DB'],
  thresholds: TopicIndexabilityThresholds = resolveTopicIndexabilityThresholds(),
  pageSize = SITEMAP_PAGE_SIZE,
) {
  return [
    buildPostsShardAggregationStatement(db, pageSize),
    buildUsersShardAggregationStatement(db, pageSize),
    buildTopicsShardAggregationStatement(db, thresholds, pageSize),
    buildStarterPacksShardAggregationStatement(db, pageSize),
    buildListsShardAggregationStatement(db, pageSize),
  ] as const;
}

export function buildSitemapShardLastmodStatements(
  db: AppEnv['Bindings']['DB'],
  pageCounts: SitemapShardPageCounts,
  thresholds: TopicIndexabilityThresholds = resolveTopicIndexabilityThresholds(),
  pageSize = SITEMAP_PAGE_SIZE,
): BuiltSitemapShardLastmodBatch {
  const kinds: SitemapShardEntityKind[] = [];
  const statements: Array<ReturnType<AppEnv['Bindings']['DB']['prepare']>> = [];

  if (pageCounts.postsPages > 1) {
    kinds.push('posts');
    statements.push(buildPostsShardAggregationStatement(db, pageSize));
  }

  if (pageCounts.usersPages > 1) {
    kinds.push('users');
    statements.push(buildUsersShardAggregationStatement(db, pageSize));
  }

  if (pageCounts.topicsPages > 1) {
    kinds.push('topics');
    statements.push(
      buildTopicsShardAggregationStatement(db, thresholds, pageSize),
    );
  }

  if (pageCounts.starterPacksPages > 1) {
    kinds.push('starter-packs');
    statements.push(buildStarterPacksShardAggregationStatement(db, pageSize));
  }

  if (pageCounts.listsPages > 1) {
    kinds.push('lists');
    statements.push(buildListsShardAggregationStatement(db, pageSize));
  }

  return { kinds, statements };
}

function buildSitemapStaticLastmodStatements(
  db: AppEnv['Bindings']['DB'],
  thresholds: TopicIndexabilityThresholds = resolveTopicIndexabilityThresholds(),
) {
  return [
    db.prepare(
      `SELECT p.updated_at AS latest_lastmod
       ${INDEXABLE_POSTS_FROM_WHERE}
       ORDER BY p.updated_at DESC
       LIMIT 1`,
    ),
    db.prepare(
      `SELECT p.created_at AS latest_lastmod
       ${INDEXABLE_POSTS_FROM_WHERE}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT 1`,
    ),
    db.prepare(
      `SELECT u.updated_at AS latest_lastmod
       ${INDEXABLE_USERS_FROM_WHERE}
       ORDER BY u.updated_at DESC
       LIMIT 1`,
    ),
    db.prepare(
      `SELECT u.created_at AS latest_lastmod
       ${INDEXABLE_USERS_FROM_WHERE}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT 1`,
    ),
    db
      .prepare(
        `SELECT ts.updated_at AS latest_lastmod
         ${INDEXABLE_TOPICS_FROM_WHERE}
         ORDER BY ts.updated_at DESC
         LIMIT 1`,
      )
      .bind(...getIndexableTopicThresholdBindParams(thresholds)),
    db.prepare(
      `SELECT sp.updated_at AS latest_updated_at,
              sp.created_at AS latest_created_at
       ${INDEXABLE_STARTER_PACKS_FROM_WHERE}
       ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC
       LIMIT 1`,
    ),
    db.prepare(
      `SELECT ul.updated_at AS latest_updated_at,
              ul.created_at AS latest_created_at
       ${INDEXABLE_CURATED_LISTS_FROM_WHERE}
       ORDER BY ul.updated_at DESC, ul.created_at DESC, ul.id DESC
       LIMIT 1`,
    ),
  ] as const;
}

function extractLastmodValue(
  result: { results?: unknown[] } | undefined,
): string | null {
  return normalizeIsoDate(
    (result?.results?.[0] as SitemapLastmodRow | undefined)?.latest_lastmod,
  );
}

function extractShardCount(value: number | string | null | undefined): number {
  return Math.max(0, Number(value ?? 0) || 0);
}

function extractEntityLastmod(
  row: SitemapEntityTimestampRow | undefined,
): string | null {
  return maxIsoDate(
    normalizeIsoDate(row?.latest_updated_at),
    normalizeIsoDate(row?.latest_created_at),
  );
}

function extractShardPageNumber(
  value: number | string | null | undefined,
): number | null {
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1) {
    return null;
  }
  return page;
}

function extractShardRowLastmod(
  kind: SitemapShardEntityKind,
  row: SitemapShardLastmodRow,
): string | null {
  if (kind === 'topics') {
    return normalizeIsoDate(row.latest_lastmod);
  }
  if (kind === 'users') {
    return maxIsoDate(
      extractEntityLastmod({
        latest_updated_at: row.latest_updated_at ?? null,
        latest_created_at: row.latest_created_at ?? null,
      }),
      normalizeIsoDate(row.latest_post_at),
    );
  }
  return extractEntityLastmod({
    latest_updated_at: row.latest_updated_at ?? null,
    latest_created_at: row.latest_created_at ?? null,
  });
}

function reduceEntityShardRows(
  kind: SitemapShardEntityKind,
  result: { results?: unknown[] } | undefined,
): {
  total: number;
  entityLastmod: string | null;
  shardLastmods: Map<number, string>;
} {
  const rows = (result?.results ?? []) as SitemapShardLastmodRow[];
  const shardLastmods = new Map<number, string>();
  let total = 0;
  let entityLastmod: string | null = null;

  for (const row of rows) {
    const shardPage = extractShardPageNumber(row?.shard_page);
    if (shardPage === null) {
      continue;
    }

    total += extractShardCount(row?.shard_count);
    const lastmod = extractShardRowLastmod(kind, row);
    if (!lastmod) {
      continue;
    }

    shardLastmods.set(shardPage, lastmod);
    entityLastmod = maxIsoDate(entityLastmod, lastmod);
  }

  return { total, entityLastmod, shardLastmods };
}

export function reduceSitemapShardLastmodResults(
  kinds: ReadonlyArray<SitemapShardEntityKind>,
  results: ReadonlyArray<{ results?: unknown[] } | undefined>,
): SitemapShardLastmodMaps {
  const maps: SitemapShardLastmodMaps = {
    posts: new Map(),
    users: new Map(),
    topics: new Map(),
    starterPacks: new Map(),
    lists: new Map(),
  };

  for (let i = 0; i < kinds.length; i += 1) {
    const kind = kinds[i];
    const { shardLastmods } = reduceEntityShardRows(kind, results[i]);

    if (kind === 'posts') {
      maps.posts = shardLastmods;
    } else if (kind === 'users') {
      maps.users = shardLastmods;
    } else if (kind === 'topics') {
      maps.topics = shardLastmods;
    } else if (kind === 'starter-packs') {
      maps.starterPacks = shardLastmods;
    } else if (kind === 'lists') {
      maps.lists = shardLastmods;
    }
  }

  return maps;
}

export function reduceSitemapIndexShardResults(
  results: ReadonlyArray<{ results?: unknown[] } | undefined>,
): SitemapIndexShardSummary {
  const [
    postsShardResult,
    usersShardResult,
    topicsShardResult,
    starterPacksShardResult,
    listsShardResult,
  ] = results;

  const posts = reduceEntityShardRows('posts', postsShardResult);
  const users = reduceEntityShardRows('users', usersShardResult);
  const topics = reduceEntityShardRows('topics', topicsShardResult);
  const starterPacks = reduceEntityShardRows(
    'starter-packs',
    starterPacksShardResult,
  );
  const lists = reduceEntityShardRows('lists', listsShardResult);

  const postsLastmod = posts.entityLastmod;
  const usersLastmod = maxIsoDate(users.entityLastmod, postsLastmod);
  const topicsLastmod = topics.entityLastmod;
  const starterPacksLastmod = starterPacks.entityLastmod;
  const listsLastmod = lists.entityLastmod;

  const latestTimestamp = maxIsoDate(
    postsLastmod,
    usersLastmod,
    topicsLastmod,
    starterPacksLastmod,
    listsLastmod,
  );

  return {
    postsLastmod,
    usersLastmod,
    topicsLastmod,
    starterPacksLastmod,
    listsLastmod,
    latestTimestamp,
    postsTotal: posts.total,
    usersTotal: users.total,
    topicsTotal: topics.total,
    starterPacksTotal: starterPacks.total,
    listsTotal: lists.total,
    shardLastmods: {
      posts: posts.shardLastmods,
      users: users.shardLastmods,
      topics: topics.shardLastmods,
      starterPacks: starterPacks.shardLastmods,
      lists: lists.shardLastmods,
    },
  };
}

function reduceSitemapStaticLastmodResults(
  results: ReadonlyArray<{ results?: unknown[] } | undefined>,
): SitemapStaticLastmodSummary {
  const [
    postsUpdatedResult,
    postsCreatedResult,
    usersUpdatedResult,
    usersCreatedResult,
    topicsUpdatedResult,
    starterPacksLatestResult,
    listsLatestResult,
  ] = results;

  const postsLastmod = maxIsoDate(
    extractLastmodValue(postsUpdatedResult),
    extractLastmodValue(postsCreatedResult),
  );
  const usersLastmod = maxIsoDate(
    extractLastmodValue(usersUpdatedResult),
    extractLastmodValue(usersCreatedResult),
    postsLastmod,
  );
  const topicsLastmod = extractLastmodValue(topicsUpdatedResult);

  const starterPackRow = starterPacksLatestResult?.results?.[0] as
    | SitemapEntityTimestampRow
    | undefined;
  const hasIndexableStarterPacks = Boolean(starterPackRow);
  const starterPacksLastmod = extractEntityLastmod(starterPackRow);

  const listsRow = listsLatestResult?.results?.[0] as
    | SitemapEntityTimestampRow
    | undefined;
  const listsLastmod = extractEntityLastmod(listsRow);

  const latestTimestamp = maxIsoDate(
    postsLastmod,
    usersLastmod,
    topicsLastmod,
    starterPacksLastmod,
    listsLastmod,
  );

  return {
    postsLastmod,
    usersLastmod,
    topicsLastmod,
    starterPacksLastmod,
    listsLastmod,
    latestTimestamp,
    hasIndexableStarterPacks,
  };
}

interface RssFeedOptions {
  origin: string;
  buildPostsStatement: (
    db: AppEnv['Bindings']['DB'],
  ) => ReturnType<AppEnv['Bindings']['DB']['prepare']>;
  buildChannelMeta: (siteName: string) => Omit<RssChannelInput, 'items'>;
  errorMessage: string;
  emptyCacheControl?: string;
  notFoundWhenEmpty?: boolean;
}

async function handleRssFeed(
  c: Context<AppEnv>,
  options: RssFeedOptions,
): Promise<Response> {
  try {
    const [siteResult, postsResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
      ),
      options.buildPostsStatement(c.env.DB),
    ]);

    const rows = (postsResult?.results ?? []) as RssPostRow[];
    if (rows.length === 0 && options.notFoundWhenEmpty) {
      return sitemapNotFoundResponse(c);
    }

    const siteName =
      (
        siteResult?.results?.[0] as RssSiteNameRow | undefined
      )?.site_name?.trim() || DEFAULT_RSS_SITE_NAME;
    const items = mapPostRowsToRssItems(rows, options.origin);

    const xml = buildRssFeedXml({
      ...options.buildChannelMeta(siteName),
      items,
    });

    const cacheControl =
      rows.length === 0 && options.emptyCacheControl
        ? options.emptyCacheControl
        : RSS_CACHE_CONTROL;
    const etag = await computeWeakXmlEtag(xml);

    if (matchesIfNoneMatch(c.req.header('if-none-match'), etag)) {
      return buildConditionalNotModifiedResponse(etag, cacheControl);
    }

    return rssXmlResponse(c, xml, 200, cacheControl, { ETag: etag });
  } catch (err) {
    console.error(options.errorMessage, err);
    const fallbackXml = buildRssFeedXml({
      ...options.buildChannelMeta(DEFAULT_RSS_SITE_NAME),
      items: [],
    });
    return rssXmlResponse(c, fallbackXml, 503, SITEMAP_NO_STORE_CACHE_CONTROL);
  }
}

export const seoRoutes = new Hono<AppEnv>();

seoRoutes.get('/robots.txt', (c) => {
  const origin = resolveSiteOrigin(c);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Allow: /api/uploads/',
    'Allow: /api/oembed',
    'Disallow: /api/',
    'Disallow: /bookmarks',
    'Disallow: /search',
    'Disallow: /notifications',
    'Disallow: /messages',
    'Disallow: /profile',
    'Disallow: /settings',
    'Disallow: /moderation-lists',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

  return c.body(body, 200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  });
});

seoRoutes.get('/sitemap.xml', async (c) => {
  return await withSitemapEdgeCache(c, async () => {
    const origin = resolveSiteOrigin(c);
    const topicThresholds = resolveTopicIndexabilityThresholds({
      minIndexableTopicPosts: c.env.MIN_INDEXABLE_TOPIC_POSTS,
      minIndexableNonPillarTopicPosts:
        c.env.MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
    });

    try {
      const shardResults = await c.env.DB.batch([
        ...buildSitemapIndexShardStatements(c.env.DB, topicThresholds),
      ]);

      const {
        postsTotal,
        usersTotal,
        topicsTotal,
        starterPacksTotal,
        listsTotal,
        postsLastmod,
        usersLastmod,
        topicsLastmod,
        starterPacksLastmod,
        listsLastmod,
        latestTimestamp,
        shardLastmods,
      } = reduceSitemapIndexShardResults(shardResults);

      const topicPages = Math.ceil(topicsTotal / SITEMAP_PAGE_SIZE);
      const starterPackPages = Math.ceil(starterPacksTotal / SITEMAP_PAGE_SIZE);
      const listPages = Math.ceil(listsTotal / SITEMAP_PAGE_SIZE);
      const userPages = Math.ceil(usersTotal / SITEMAP_PAGE_SIZE);
      const postPages = Math.ceil(postsTotal / SITEMAP_PAGE_SIZE);

      const indexEntries: SitemapIndexEntry[] = [
        {
          loc: `${origin}/sitemap-static.xml`,
          lastmod: latestTimestamp,
        },
      ];

      if (topicsTotal > 0) {
        if (topicPages === 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-topics.xml`,
            lastmod: topicsLastmod,
          });
        } else {
          for (let page = 1; page <= topicPages; page += 1) {
            indexEntries.push({
              loc: `${origin}/sitemap-topics-${page}.xml`,
              lastmod: shardLastmods.topics.get(page) ?? topicsLastmod,
            });
          }
        }
      }

      if (starterPacksTotal > 0) {
        for (let page = 1; page <= starterPackPages; page += 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-starter-packs-${page}.xml`,
            lastmod:
              shardLastmods.starterPacks.get(page) ?? starterPacksLastmod,
          });
        }
      }

      if (listsTotal > 0) {
        for (let page = 1; page <= listPages; page += 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-lists-${page}.xml`,
            lastmod: shardLastmods.lists.get(page) ?? listsLastmod,
          });
        }
      }

      if (usersTotal > 0) {
        for (let page = 1; page <= userPages; page += 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-users-${page}.xml`,
            lastmod:
              userPages > 1
                ? (shardLastmods.users.get(page) ?? usersLastmod)
                : usersLastmod,
          });
        }
      }

      if (postsTotal > 0) {
        for (let page = 1; page <= postPages; page += 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-posts-${page}.xml`,
            lastmod: shardLastmods.posts.get(page) ?? postsLastmod,
          });
        }
      }

      return await sitemapXmlResponse(
        c,
        buildSitemapIndexXml(indexEntries),
        200,
        SITEMAP_INDEX_CACHE_CONTROL,
      );
    } catch (err) {
      console.error('Failed to generate sitemap.xml:', err);
      return await sitemapXmlResponse(
        c,
        buildSitemapIndexXml([{ loc: `${origin}/sitemap-static.xml` }]),
        503,
        SITEMAP_NO_STORE_CACHE_CONTROL,
      );
    }
  });
});

seoRoutes.get('/sitemap-static.xml', async (c) => {
  return await withSitemapEdgeCache(c, async () => {
    const origin = resolveSiteOrigin(c);
    const topicThresholds = resolveTopicIndexabilityThresholds({
      minIndexableTopicPosts: c.env.MIN_INDEXABLE_TOPIC_POSTS,
      minIndexableNonPillarTopicPosts:
        c.env.MIN_INDEXABLE_NON_PILLAR_TOPIC_POSTS,
    });

    try {
      const lastmodResults = await c.env.DB.batch([
        ...buildSitemapStaticLastmodStatements(c.env.DB, topicThresholds),
      ]);
      const {
        latestTimestamp,
        topicsLastmod,
        starterPacksLastmod,
        hasIndexableStarterPacks,
      } = reduceSitemapStaticLastmodResults(lastmodResults);

      const entries: SitemapUrlEntry[] = [
        { loc: `${origin}/`, lastmod: latestTimestamp },
        {
          loc: `${origin}/topics`,
          lastmod: topicsLastmod ?? latestTimestamp,
        },
      ];
      if (hasIndexableStarterPacks) {
        entries.push({
          loc: `${origin}/starter-packs`,
          lastmod: starterPacksLastmod ?? latestTimestamp,
        });
      }

      return await sitemapXmlResponse(
        c,
        buildSitemapXml(entries),
        200,
        SITEMAP_LATEST_CACHE_CONTROL,
      );
    } catch (err) {
      console.error('Failed to generate sitemap-static.xml:', err);
      return await sitemapXmlResponse(
        c,
        buildSitemapXml([{ loc: `${origin}/` }, { loc: `${origin}/topics` }]),
        503,
        SITEMAP_NO_STORE_CACHE_CONTROL,
      );
    }
  });
});

seoRoutes.get('/sitemap-topics.xml', async (c) => {
  return await withSitemapEdgeCache(c, () => handleTopicsShard(c, 1));
});

seoRoutes.get('/:shard{sitemap-.+\\.xml}', async (c) => {
  const shard = c.req.param('shard');
  const match = shard.match(
    /^sitemap-(posts|users|topics|starter-packs|lists)-(.+)\.xml$/,
  );
  if (!match) {
    return sitemapNotFoundResponse(c);
  }

  const [, kind, rawPage] = match;
  const page = parseSitemapPageParam(rawPage);
  if (page === null) {
    return sitemapNotFoundResponse(c);
  }

  if (kind === 'posts') {
    return await withSitemapEdgeCache(c, () => handlePostsShard(c, page));
  }
  if (kind === 'users') {
    return await withSitemapEdgeCache(c, () => handleUsersShard(c, page));
  }
  if (kind === 'starter-packs') {
    return await withSitemapEdgeCache(c, () =>
      handleStarterPacksShard(c, page),
    );
  }
  if (kind === 'lists') {
    return await withSitemapEdgeCache(c, () => handleListsShard(c, page));
  }
  return await withSitemapEdgeCache(c, () => handleTopicsShard(c, page));
});

seoRoutes.get('/rss.xml', async (c) => {
  const origin = resolveSiteOrigin(c);
  const selfUrl = `${origin}/rss.xml`;
  const cacheKey = buildNormalizedEdgeCacheKey({
    origin,
    pathname: '/rss.xml',
  });

  return await withPublicEdgeCache(
    c,
    { cacheKey, label: 'rss-cache-put', conditionalEtag: true },
    () =>
      handleRssFeed(c, {
        origin,
        buildPostsStatement: (db) =>
          db
            .prepare(
              `SELECT p.id, p.content, p.image_url, p.images_json, p.tags_json,
                      p.content_warning, p.self_labels_json, p.is_sensitive,
                      p.created_at, p.updated_at,
                      u.nickname AS author_nickname
               ${INDEXABLE_POSTS_FROM_WHERE}
               ORDER BY p.created_at DESC, p.id DESC
               LIMIT ?`,
            )
            .bind(RSS_FEED_LIMIT),
        buildChannelMeta: (siteName) => ({
          title: `${siteName} - 最新动态`,
          link: `${origin}/`,
          selfUrl,
          description: `${siteName} 全站最新公开技术动态与热点图文订阅源。`,
        }),
        errorMessage: 'Failed to generate /rss.xml:',
      }),
  );
});

seoRoutes.get('/topics/:tag/rss.xml', async (c) => {
  const origin = resolveSiteOrigin(c);
  const pathname = new URL(c.req.url).pathname;
  const rawMatch = pathname.match(/^\/topics\/([^/]+)\/rss\.xml$/);
  const tag = normalizeTopicTagParam(rawMatch?.[1] ?? c.req.param('tag'));

  if (!tag) {
    return sitemapNotFoundResponse(c);
  }

  const encodedTag = encodeURIComponent(tag);
  const topicUrl = `${origin}/topics/${encodedTag}`;
  const selfUrl = `${origin}/topics/${encodedTag}/rss.xml`;
  const cacheKey = buildNormalizedEdgeCacheKey({
    origin,
    pathname: `/topics/${encodedTag}/rss.xml`,
  });

  return await withPublicEdgeCache(
    c,
    { cacheKey, label: 'topic-rss-cache-put', conditionalEtag: true },
    () =>
      handleRssFeed(c, {
        origin,
        notFoundWhenEmpty: true,
        buildPostsStatement: (db) =>
          db
            .prepare(
              `SELECT p.id, p.content, p.image_url, p.images_json, p.tags_json,
                      p.content_warning, p.self_labels_json, p.is_sensitive,
                      p.created_at, p.updated_at,
                      u.nickname AS author_nickname
               FROM post_tags pt
               JOIN posts p ON p.id = pt.post_id
               JOIN users u ON u.id = p.author_id
               WHERE pt.tag = ? AND p.visibility = 'public' AND u.status = 'active' AND u.noindex = 0 AND u.hide_from_logged_out = 0
               ORDER BY pt.post_created_at DESC, p.id DESC
               LIMIT ?`,
            )
            .bind(tag, RSS_FEED_LIMIT),
        buildChannelMeta: (siteName) => ({
          title: `#${tag} - ${siteName}`,
          link: topicUrl,
          selfUrl,
          description: `${siteName} #${tag} 话题最新公开动态与热点图文订阅源。`,
        }),
        errorMessage: `Failed to generate topic RSS feed for "${tag}":`,
      }),
  );
});

seoRoutes.get('/users/:id/rss.xml', async (c) => {
  const origin = resolveSiteOrigin(c);
  const pathname = new URL(c.req.url).pathname;
  const rawMatch = pathname.match(/^\/users\/([^/]+)\/rss\.xml$/);
  const userId = normalizeUserIdParam(rawMatch?.[1] ?? c.req.param('id'));

  if (!userId) {
    return sitemapNotFoundResponse(c);
  }

  const encodedId = encodeURIComponent(userId);
  const profileUrl = `${origin}/users/${encodedId}`;
  const selfUrl = `${origin}/users/${encodedId}/rss.xml`;
  const cacheKey = buildNormalizedEdgeCacheKey({
    origin,
    pathname: `/users/${encodedId}/rss.xml`,
  });

  return await withPublicEdgeCache(
    c,
    {
      cacheKey,
      label: 'user-rss-cache-put',
      conditionalEtag: true,
    },
    async () => {
      try {
        const [siteResult, userResult, postsResult] = await c.env.DB.batch([
          c.env.DB.prepare(
            'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
          ),
          c.env.DB.prepare(
            `SELECT u.id, u.nickname, u.noindex, u.hide_from_logged_out, COALESCE(up.bio, '') AS bio
             FROM users u
             LEFT JOIN user_profiles up ON up.user_id = u.id
             WHERE u.id = ? AND u.status = 'active' AND u.is_private = 0
             LIMIT 1`,
          ).bind(userId),
          c.env.DB.prepare(
            `SELECT p.id, p.content, p.image_url, p.images_json, p.tags_json,
                    p.content_warning, p.self_labels_json, p.is_sensitive,
                    p.created_at, p.updated_at,
                    u.nickname AS author_nickname
             FROM posts p
             JOIN users u ON u.id = p.author_id
             WHERE p.author_id = ?
               AND p.visibility = 'public'
               AND u.status = 'active'
               AND u.is_private = 0
               AND u.noindex = 0
               AND u.hide_from_logged_out = 0
             ORDER BY p.created_at DESC, p.id DESC
             LIMIT ?`,
          ).bind(userId, RSS_FEED_LIMIT),
        ]);

        const userRow = userResult?.results?.[0] as
          | RssUserProfileRow
          | undefined;
        if (!userRow) {
          return sitemapNotFoundResponse(c);
        }
        if (userRow.noindex === 1 || userRow.hide_from_logged_out === 1) {
          return c.body('Not Found', 404, {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': NOINDEX_HEADER_VALUE,
          });
        }

        const siteName =
          (
            siteResult?.results?.[0] as RssSiteNameRow | undefined
          )?.site_name?.trim() || DEFAULT_RSS_SITE_NAME;
        const nickname = userRow.nickname?.trim() || userRow.id;
        const bio = stripInvalidXmlChars(userRow.bio ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const description = bio
          ? bio.length > 300
            ? `${bio.slice(0, 297).trimEnd()}...`
            : bio
          : `${nickname}在${siteName}的公开动态订阅源。`;

        const rows = (postsResult?.results ?? []) as RssPostRow[];
        const items = mapPostRowsToRssItems(rows, origin);

        const xml = buildRssFeedXml({
          title: `${nickname}的动态 - ${siteName}`,
          link: profileUrl,
          selfUrl,
          description,
          items,
        });

        const cacheControl =
          rows.length === 0 ? RSS_EMPTY_TOPIC_CACHE_CONTROL : RSS_CACHE_CONTROL;
        const etag = await computeWeakXmlEtag(xml);

        if (matchesIfNoneMatch(c.req.header('if-none-match'), etag)) {
          return buildConditionalNotModifiedResponse(etag, cacheControl);
        }

        return rssXmlResponse(c, xml, 200, cacheControl, { ETag: etag });
      } catch (err) {
        console.error(`Failed to generate user RSS feed for "${userId}":`, err);
        const fallbackXml = buildRssFeedXml({
          title: `${DEFAULT_RSS_SITE_NAME} - 用户动态`,
          link: profileUrl,
          selfUrl,
          description: `${DEFAULT_RSS_SITE_NAME} 用户公开动态订阅源。`,
          items: [],
        });
        return rssXmlResponse(
          c,
          fallbackXml,
          503,
          SITEMAP_NO_STORE_CACHE_CONTROL,
        );
      }
    },
  );
});
