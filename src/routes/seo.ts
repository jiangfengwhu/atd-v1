import type { Context, MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import { runInBackground } from '../lib/background';
import {
  extractPostHeadline,
  MIN_INDEXABLE_TOPIC_POSTS,
  resolveMinIndexableTopicPosts,
  resolvePublicImageUrl,
  resolvePublicPostImages,
} from '../lib/edge-seo';
import { parsePostImages } from '../lib/posts-query';
import { MAX_HASHTAG_LENGTH } from '../lib/validation';
import type { AppEnv } from '../types';

export { MIN_INDEXABLE_TOPIC_POSTS, resolveMinIndexableTopicPosts };

export const SITEMAP_PAGE_SIZE = 2000;
export const NOINDEX_HEADER_VALUE = 'noindex, nofollow';

export const SITEMAP_INDEX_CACHE_CONTROL = 'public, max-age=300, s-maxage=900';
export const SITEMAP_LATEST_CACHE_CONTROL = 'public, max-age=300, s-maxage=900';
export const SITEMAP_ARCHIVE_CACHE_CONTROL =
  'public, max-age=600, s-maxage=1800';
export const SITEMAP_NO_STORE_CACHE_CONTROL = 'no-store';

export const RSS_FEED_LIMIT = 50;
export const RSS_CONTENT_TYPE = 'application/rss+xml; charset=utf-8';
export const RSS_CACHE_CONTROL =
  'public, max-age=300, s-maxage=900, stale-while-revalidate=600';
const DEFAULT_RSS_SITE_NAME = 'dev社区';
const RSS_DESCRIPTION_MAX_LENGTH = 600;
const RSS_DESCRIPTION_EXCERPT_LENGTH = 320;

interface SitemapCountRow {
  total: number | string | null;
}

interface SitemapLastmodRow {
  latest_lastmod: string | null;
}

export interface EdgeCacheLike {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

interface SitemapPostRow {
  id: string;
  content: string | null;
  image_url: string | null;
  images_json?: string | null;
  updated_at: string | null;
  created_at: string | null;
}

interface SitemapUserRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

interface SitemapTopicRow {
  tag: string;
  updated_at: string | null;
}

interface RssSiteNameRow {
  site_name: string | null;
}

interface RssPostRow {
  id: string;
  content: string | null;
  image_url: string | null;
  images_json?: string | null;
  tags_json?: string | null;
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
  title?: string | null;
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
  return (
    pathname.startsWith('/api/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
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

export const noIndexApiMiddleware: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  await next();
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
): RssMediaAttachment | null {
  const images = parsePostImages(imagesJson, imageUrl);
  for (const img of images) {
    const resolved = resolvePublicImageUrl(img.url, origin);
    if (resolved) {
      const alt = img.alt?.trim();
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
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">',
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
    if (item.media) {
      lines.push(
        `      <enclosure url="${escapeXml(item.media.url)}" length="0" type="${escapeXml(item.media.mimeType)}" />`,
      );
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
    const postUrl = `${origin}/posts/${encodeURIComponent(post.id)}`;
    items.push({
      title: extractPostHeadline(content, 80),
      link: postUrl,
      guid: postUrl,
      pubDate: formatRfc2822Date(post.created_at),
      author: post.author_nickname?.trim() || null,
      description: buildRssItemDescription(content),
      categories: parseRssPostTags(post.tags_json),
      media: selectPostCoverImage(post.images_json, post.image_url, origin),
    });
  }
  return items;
}

function rssXmlResponse(
  c: Context<AppEnv>,
  xml: string,
  status: 200 | 503,
  cacheControl: string,
): Response {
  return c.body(xml, status, {
    'Content-Type': RSS_CONTENT_TYPE,
    'Cache-Control': cacheControl,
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
        if (image.title) {
          lines.push(
            `      <image:title>${escapeXml(image.title)}</image:title>`,
          );
        }
        lines.push('    </image:image>');
      }
    }
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

function sitemapXmlResponse(
  c: Context<AppEnv>,
  xml: string,
  status: 200 | 503,
  cacheControl: string,
): Response {
  return c.body(xml, status, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': cacheControl,
  });
}

function sitemapNotFoundResponse(c: Context<AppEnv>): Response {
  return c.body('Not Found', 404, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': SITEMAP_NO_STORE_CACHE_CONTROL,
  });
}

function getDefaultEdgeCache(): EdgeCacheLike | null {
  const cacheStorage = (
    globalThis as unknown as { caches?: { default?: EdgeCacheLike } }
  ).caches;
  const defaultCache = cacheStorage?.default;
  if (
    defaultCache &&
    typeof defaultCache.match === 'function' &&
    typeof defaultCache.put === 'function'
  ) {
    return defaultCache;
  }
  return null;
}

export function buildSitemapCacheKey(c: Context<AppEnv>): Request {
  const origin = resolveSiteOrigin(c);
  const pathname = new URL(c.req.url).pathname;
  return new Request(`${origin}${pathname}`, { method: 'GET' });
}

async function withSitemapEdgeCache(
  c: Context<AppEnv>,
  handler: () => Promise<Response>,
): Promise<Response> {
  if (c.req.method !== 'GET') {
    return await handler();
  }

  const cache = getDefaultEdgeCache();
  if (!cache) {
    return await handler();
  }

  const cacheKey = buildSitemapCacheKey(c);
  try {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }
  } catch (err) {
    console.error('Sitemap edge cache match failed:', err);
  }

  const response = await handler();
  if (response.status === 200) {
    const responseToCache = response.clone();
    runInBackground(
      c,
      () => cache.put(cacheKey, responseToCache),
      'sitemap-cache-put',
    );
  }
  return response;
}

async function handleTopicsShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  const origin = resolveSiteOrigin(c);
  const offset = (page - 1) * SITEMAP_PAGE_SIZE;
  const minTopicPosts = resolveMinIndexableTopicPosts(
    c.env.MIN_INDEXABLE_TOPIC_POSTS,
  );

  try {
    const result = await c.env.DB.prepare(
      `SELECT tag, updated_at
       FROM topic_stats
       WHERE posts_count > 0 AND posts_count >= ? AND TRIM(tag) != ''
       ORDER BY heat_score DESC, posts_count DESC, tag ASC
       LIMIT ? OFFSET ?`,
    )
      .bind(minTopicPosts, SITEMAP_PAGE_SIZE, offset)
      .all<SitemapTopicRow>();

    const rows = result?.results ?? [];
    const entries: SitemapUrlEntry[] = [];
    for (const topic of rows) {
      const tag = topic.tag?.trim();
      if (!tag) {
        continue;
      }
      entries.push({
        loc: `${origin}/topics/${encodeURIComponent(tag)}`,
        lastmod: normalizeIsoDate(topic.updated_at),
      });
    }

    if (entries.length === 0) {
      return sitemapNotFoundResponse(c);
    }

    return sitemapXmlResponse(
      c,
      buildSitemapXml(entries),
      200,
      getShardCacheControl(page),
    );
  } catch (err) {
    console.error(`Failed to generate topics sitemap page ${page}:`, err);
    return sitemapXmlResponse(
      c,
      buildSitemapXml([{ loc: `${origin}/` }]),
      503,
      SITEMAP_NO_STORE_CACHE_CONTROL,
    );
  }
}

async function handleUsersShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  const origin = resolveSiteOrigin(c);
  const offset = (page - 1) * SITEMAP_PAGE_SIZE;

  try {
    const result = await c.env.DB.prepare(
      `SELECT id, updated_at, created_at
       FROM users
       WHERE posts_count > 0
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
      .bind(SITEMAP_PAGE_SIZE, offset)
      .all<SitemapUserRow>();

    const rows = result?.results ?? [];
    const entries: SitemapUrlEntry[] = [];
    for (const user of rows) {
      if (!user.id) {
        continue;
      }
      entries.push({
        loc: `${origin}/users/${encodeURIComponent(user.id)}`,
        lastmod:
          normalizeIsoDate(user.updated_at) ??
          normalizeIsoDate(user.created_at),
      });
    }

    if (entries.length === 0) {
      return sitemapNotFoundResponse(c);
    }

    return sitemapXmlResponse(
      c,
      buildSitemapXml(entries),
      200,
      getShardCacheControl(page),
    );
  } catch (err) {
    console.error(`Failed to generate users sitemap page ${page}:`, err);
    return sitemapXmlResponse(
      c,
      buildSitemapXml([{ loc: `${origin}/` }]),
      503,
      SITEMAP_NO_STORE_CACHE_CONTROL,
    );
  }
}

async function handlePostsShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  const origin = resolveSiteOrigin(c);
  const offset = (page - 1) * SITEMAP_PAGE_SIZE;

  try {
    const result = await c.env.DB.prepare(
      `SELECT id,
              CASE
                WHEN (image_url IS NOT NULL AND TRIM(image_url) != '')
                  OR (images_json IS NOT NULL AND TRIM(images_json) NOT IN ('', '[]'))
                THEN SUBSTR(content, 1, 200)
                ELSE NULL
              END AS content,
              image_url,
              images_json,
              updated_at,
              created_at
       FROM posts
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
      .bind(SITEMAP_PAGE_SIZE, offset)
      .all<SitemapPostRow>();

    const rows = result?.results ?? [];
    const entries: SitemapUrlEntry[] = [];
    for (const post of rows) {
      if (!post.id) {
        continue;
      }
      const lastmod =
        normalizeIsoDate(post.updated_at) ?? normalizeIsoDate(post.created_at);
      const postImages = resolvePublicPostImages(
        post.images_json,
        post.image_url,
        origin,
      );
      const fallbackTitle =
        postImages.length > 0 ? extractPostHeadline(post.content ?? '') : '';
      const images: SitemapImageEntry[] | undefined =
        postImages.length > 0
          ? postImages.map((img) => ({
              loc: img.url,
              title: img.alt || fallbackTitle,
            }))
          : undefined;

      entries.push({
        loc: `${origin}/posts/${encodeURIComponent(post.id)}`,
        lastmod,
        images,
      });
    }

    if (entries.length === 0) {
      return sitemapNotFoundResponse(c);
    }

    return sitemapXmlResponse(
      c,
      buildSitemapXml(entries),
      200,
      getShardCacheControl(page),
    );
  } catch (err) {
    console.error(`Failed to generate posts sitemap page ${page}:`, err);
    return sitemapXmlResponse(
      c,
      buildSitemapXml([{ loc: `${origin}/` }]),
      503,
      SITEMAP_NO_STORE_CACHE_CONTROL,
    );
  }
}

export const seoRoutes = new Hono<AppEnv>();

seoRoutes.get('/robots.txt', (c) => {
  const origin = resolveSiteOrigin(c);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /bookmarks',
    'Disallow: /notifications',
    'Disallow: /messages',
    'Disallow: /profile',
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
    const minTopicPosts = resolveMinIndexableTopicPosts(
      c.env.MIN_INDEXABLE_TOPIC_POSTS,
    );

    try {
      const [
        postsCountResult,
        postsMaxUpdatedResult,
        postsMaxCreatedResult,
        usersCountResult,
        usersMaxUpdatedResult,
        usersMaxCreatedResult,
        topicsCountResult,
        topicsMaxUpdatedResult,
      ] = await c.env.DB.batch([
        c.env.DB.prepare('SELECT COUNT(*) AS total FROM posts'),
        c.env.DB.prepare('SELECT MAX(updated_at) AS latest_lastmod FROM posts'),
        c.env.DB.prepare('SELECT MAX(created_at) AS latest_lastmod FROM posts'),
        c.env.DB.prepare(
          'SELECT COUNT(*) AS total FROM users WHERE posts_count > 0',
        ),
        c.env.DB.prepare(
          'SELECT MAX(updated_at) AS latest_lastmod FROM users WHERE posts_count > 0',
        ),
        c.env.DB.prepare(
          'SELECT MAX(created_at) AS latest_lastmod FROM users WHERE posts_count > 0',
        ),
        c.env.DB.prepare(
          `SELECT COUNT(*) AS total
           FROM topic_stats
           WHERE posts_count > 0 AND posts_count >= ? AND TRIM(tag) != ''`,
        ).bind(minTopicPosts),
        c.env.DB.prepare(
          `SELECT MAX(updated_at) AS latest_lastmod
           FROM topic_stats
           WHERE posts_count > 0 AND posts_count >= ? AND TRIM(tag) != ''`,
        ).bind(minTopicPosts),
      ]);

      const postsTotal = Math.max(
        0,
        Number(
          (postsCountResult?.results?.[0] as SitemapCountRow | undefined)
            ?.total ?? 0,
        ),
      );
      const usersTotal = Math.max(
        0,
        Number(
          (usersCountResult?.results?.[0] as SitemapCountRow | undefined)
            ?.total ?? 0,
        ),
      );
      const topicsTotal = Math.max(
        0,
        Number(
          (topicsCountResult?.results?.[0] as SitemapCountRow | undefined)
            ?.total ?? 0,
        ),
      );

      const postsLastmod = maxIsoDate(
        normalizeIsoDate(
          (postsMaxUpdatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
        normalizeIsoDate(
          (postsMaxCreatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
      );
      const usersLastmod = maxIsoDate(
        normalizeIsoDate(
          (usersMaxUpdatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
        normalizeIsoDate(
          (usersMaxCreatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
      );
      const topicsLastmod = normalizeIsoDate(
        (topicsMaxUpdatedResult?.results?.[0] as SitemapLastmodRow | undefined)
          ?.latest_lastmod,
      );
      const latestTimestamp = maxIsoDate(
        postsLastmod,
        usersLastmod,
        topicsLastmod,
      );

      const indexEntries: SitemapIndexEntry[] = [
        {
          loc: `${origin}/sitemap-static.xml`,
          lastmod: latestTimestamp,
        },
      ];

      if (topicsTotal > 0) {
        const topicPages = Math.ceil(topicsTotal / SITEMAP_PAGE_SIZE);
        if (topicPages === 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-topics.xml`,
            lastmod: topicsLastmod,
          });
        } else {
          for (let page = 1; page <= topicPages; page += 1) {
            indexEntries.push({
              loc: `${origin}/sitemap-topics-${page}.xml`,
              lastmod: topicsLastmod,
            });
          }
        }
      }

      if (usersTotal > 0) {
        const userPages = Math.ceil(usersTotal / SITEMAP_PAGE_SIZE);
        for (let page = 1; page <= userPages; page += 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-users-${page}.xml`,
            lastmod: usersLastmod,
          });
        }
      }

      if (postsTotal > 0) {
        const postPages = Math.ceil(postsTotal / SITEMAP_PAGE_SIZE);
        for (let page = 1; page <= postPages; page += 1) {
          indexEntries.push({
            loc: `${origin}/sitemap-posts-${page}.xml`,
            lastmod: postsLastmod,
          });
        }
      }

      return sitemapXmlResponse(
        c,
        buildSitemapIndexXml(indexEntries),
        200,
        SITEMAP_INDEX_CACHE_CONTROL,
      );
    } catch (err) {
      console.error('Failed to generate sitemap.xml:', err);
      return sitemapXmlResponse(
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
    const minTopicPosts = resolveMinIndexableTopicPosts(
      c.env.MIN_INDEXABLE_TOPIC_POSTS,
    );

    try {
      const [
        postsMaxUpdatedResult,
        postsMaxCreatedResult,
        usersMaxUpdatedResult,
        usersMaxCreatedResult,
        topicsMaxUpdatedResult,
      ] = await c.env.DB.batch([
        c.env.DB.prepare('SELECT MAX(updated_at) AS latest_lastmod FROM posts'),
        c.env.DB.prepare('SELECT MAX(created_at) AS latest_lastmod FROM posts'),
        c.env.DB.prepare(
          'SELECT MAX(updated_at) AS latest_lastmod FROM users WHERE posts_count > 0',
        ),
        c.env.DB.prepare(
          'SELECT MAX(created_at) AS latest_lastmod FROM users WHERE posts_count > 0',
        ),
        c.env.DB.prepare(
          `SELECT MAX(updated_at) AS latest_lastmod
           FROM topic_stats
           WHERE posts_count > 0 AND posts_count >= ? AND TRIM(tag) != ''`,
        ).bind(minTopicPosts),
      ]);

      const postsLastmod = maxIsoDate(
        normalizeIsoDate(
          (postsMaxUpdatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
        normalizeIsoDate(
          (postsMaxCreatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
      );
      const usersLastmod = maxIsoDate(
        normalizeIsoDate(
          (usersMaxUpdatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
        normalizeIsoDate(
          (usersMaxCreatedResult?.results?.[0] as SitemapLastmodRow | undefined)
            ?.latest_lastmod,
        ),
      );
      const topicsLastmod = normalizeIsoDate(
        (topicsMaxUpdatedResult?.results?.[0] as SitemapLastmodRow | undefined)
          ?.latest_lastmod,
      );
      const latestTimestamp = maxIsoDate(
        postsLastmod,
        usersLastmod,
        topicsLastmod,
      );

      return sitemapXmlResponse(
        c,
        buildSitemapXml([{ loc: `${origin}/`, lastmod: latestTimestamp }]),
        200,
        SITEMAP_LATEST_CACHE_CONTROL,
      );
    } catch (err) {
      console.error('Failed to generate sitemap-static.xml:', err);
      return sitemapXmlResponse(
        c,
        buildSitemapXml([{ loc: `${origin}/` }]),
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
  const match = shard.match(/^sitemap-(posts|users|topics)-(.+)\.xml$/);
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
  return await withSitemapEdgeCache(c, () => handleTopicsShard(c, page));
});

seoRoutes.get('/rss.xml', async (c) => {
  const origin = resolveSiteOrigin(c);
  const selfUrl = `${origin}/rss.xml`;

  try {
    const [siteResult, postsResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
      ),
      c.env.DB.prepare(
        `SELECT p.id, p.content, p.image_url, p.images_json, p.tags_json,
                p.created_at, p.updated_at,
                u.nickname AS author_nickname
         FROM posts p
         JOIN users u ON u.id = p.author_id
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT ?`,
      ).bind(RSS_FEED_LIMIT),
    ]);

    const siteName =
      (
        siteResult?.results?.[0] as RssSiteNameRow | undefined
      )?.site_name?.trim() || DEFAULT_RSS_SITE_NAME;
    const rows = (postsResult?.results ?? []) as RssPostRow[];
    const items = mapPostRowsToRssItems(rows, origin);

    const xml = buildRssFeedXml({
      title: `${siteName} - 最新动态`,
      link: `${origin}/`,
      selfUrl,
      description: `${siteName} 全站最新公开技术动态与热点图文订阅源。`,
      items,
    });

    return rssXmlResponse(c, xml, 200, RSS_CACHE_CONTROL);
  } catch (err) {
    console.error('Failed to generate /rss.xml:', err);
    const fallbackXml = buildRssFeedXml({
      title: `${DEFAULT_RSS_SITE_NAME} - 最新动态`,
      link: `${origin}/`,
      selfUrl,
      description: `${DEFAULT_RSS_SITE_NAME} 全站最新公开技术动态与热点图文订阅源。`,
      items: [],
    });
    return rssXmlResponse(c, fallbackXml, 503, SITEMAP_NO_STORE_CACHE_CONTROL);
  }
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

  try {
    const [siteResult, postsResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        'SELECT site_name FROM admin_config WHERE id = 1 LIMIT 1',
      ),
      c.env.DB.prepare(
        `SELECT p.id, p.content, p.image_url, p.images_json, p.tags_json,
                p.created_at, p.updated_at,
                u.nickname AS author_nickname
         FROM post_tags pt
         JOIN posts p ON p.id = pt.post_id
         JOIN users u ON u.id = p.author_id
         WHERE pt.tag = ?
         ORDER BY pt.post_created_at DESC, p.id DESC
         LIMIT ?`,
      ).bind(tag, RSS_FEED_LIMIT),
    ]);

    const rows = (postsResult?.results ?? []) as RssPostRow[];
    if (rows.length === 0) {
      return sitemapNotFoundResponse(c);
    }

    const siteName =
      (
        siteResult?.results?.[0] as RssSiteNameRow | undefined
      )?.site_name?.trim() || DEFAULT_RSS_SITE_NAME;
    const items = mapPostRowsToRssItems(rows, origin);

    const xml = buildRssFeedXml({
      title: `#${tag} - ${siteName}`,
      link: topicUrl,
      selfUrl,
      description: `${siteName} #${tag} 话题最新公开动态与热点图文订阅源。`,
      items,
    });

    return rssXmlResponse(c, xml, 200, RSS_CACHE_CONTROL);
  } catch (err) {
    console.error(`Failed to generate topic RSS feed for "${tag}":`, err);
    const fallbackXml = buildRssFeedXml({
      title: `#${tag} - ${DEFAULT_RSS_SITE_NAME}`,
      link: topicUrl,
      selfUrl,
      description: `${DEFAULT_RSS_SITE_NAME} #${tag} 话题最新公开动态与热点图文订阅源。`,
      items: [],
    });
    return rssXmlResponse(c, fallbackXml, 503, SITEMAP_NO_STORE_CACHE_CONTROL);
  }
});
