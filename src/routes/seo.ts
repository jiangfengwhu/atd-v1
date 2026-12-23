import type { Context, MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import { extractPostHeadline, resolvePublicPostImages } from '../lib/edge-seo';
import type { AppEnv } from '../types';

export const SITEMAP_PAGE_SIZE = 2000;
export const NOINDEX_HEADER_VALUE = 'noindex, nofollow';

export const SITEMAP_INDEX_CACHE_CONTROL = 'public, max-age=300, s-maxage=900';
export const SITEMAP_LATEST_CACHE_CONTROL = 'public, max-age=300, s-maxage=900';
export const SITEMAP_ARCHIVE_CACHE_CONTROL =
  'public, max-age=600, s-maxage=1800';
export const SITEMAP_NO_STORE_CACHE_CONTROL = 'no-store';

interface SitemapAggregateRow {
  total: number | string | null;
  latest_lastmod: string | null;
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

export async function handleAdminAsset(c: Context<AppEnv>): Promise<Response> {
  if (c.env.ASSETS) {
    type AssetFetchInput = Parameters<typeof c.env.ASSETS.fetch>[0];
    const assetRes = await c.env.ASSETS.fetch(
      c.req.raw as unknown as AssetFetchInput,
    );
    return withNoIndexHeader(assetRes as unknown as Response);
  }
  return withNoIndexHeader(c.text('Not Found', 404));
}

export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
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

async function handleTopicsShard(
  c: Context<AppEnv>,
  page: number,
): Promise<Response> {
  const origin = resolveSiteOrigin(c);
  const offset = (page - 1) * SITEMAP_PAGE_SIZE;

  try {
    const result = await c.env.DB.prepare(
      `SELECT tag, updated_at
       FROM topic_stats
       WHERE posts_count > 0 AND TRIM(tag) != ''
       ORDER BY heat_score DESC, posts_count DESC, tag ASC
       LIMIT ? OFFSET ?`,
    )
      .bind(SITEMAP_PAGE_SIZE, offset)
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
      `SELECT id, content, image_url, images_json, updated_at, created_at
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
  const origin = resolveSiteOrigin(c);

  try {
    const [postsResult, usersResult, topicsResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total,
                MAX(COALESCE(NULLIF(TRIM(updated_at), ''), created_at)) AS latest_lastmod
         FROM posts`,
      ),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total,
                MAX(COALESCE(NULLIF(TRIM(updated_at), ''), created_at)) AS latest_lastmod
         FROM users`,
      ),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS total,
                MAX(NULLIF(TRIM(updated_at), '')) AS latest_lastmod
         FROM topic_stats
         WHERE posts_count > 0 AND TRIM(tag) != ''`,
      ),
    ]);

    const postsAgg = postsResult?.results?.[0] as
      | SitemapAggregateRow
      | undefined;
    const usersAgg = usersResult?.results?.[0] as
      | SitemapAggregateRow
      | undefined;
    const topicsAgg = topicsResult?.results?.[0] as
      | SitemapAggregateRow
      | undefined;

    const postsTotal = Math.max(0, Number(postsAgg?.total ?? 0));
    const usersTotal = Math.max(0, Number(usersAgg?.total ?? 0));
    const topicsTotal = Math.max(0, Number(topicsAgg?.total ?? 0));

    const postsLastmod = normalizeIsoDate(postsAgg?.latest_lastmod);
    const usersLastmod = normalizeIsoDate(usersAgg?.latest_lastmod);
    const topicsLastmod = normalizeIsoDate(topicsAgg?.latest_lastmod);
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

seoRoutes.get('/sitemap-static.xml', async (c) => {
  const origin = resolveSiteOrigin(c);

  try {
    const [postsResult, usersResult, topicsResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        `SELECT MAX(COALESCE(NULLIF(TRIM(updated_at), ''), created_at)) AS latest_lastmod
         FROM posts`,
      ),
      c.env.DB.prepare(
        `SELECT MAX(COALESCE(NULLIF(TRIM(updated_at), ''), created_at)) AS latest_lastmod
         FROM users`,
      ),
      c.env.DB.prepare(
        `SELECT MAX(NULLIF(TRIM(updated_at), '')) AS latest_lastmod
         FROM topic_stats
         WHERE posts_count > 0 AND TRIM(tag) != ''`,
      ),
    ]);

    const postsLastmod = normalizeIsoDate(
      (postsResult?.results?.[0] as SitemapAggregateRow | undefined)
        ?.latest_lastmod,
    );
    const usersLastmod = normalizeIsoDate(
      (usersResult?.results?.[0] as SitemapAggregateRow | undefined)
        ?.latest_lastmod,
    );
    const topicsLastmod = normalizeIsoDate(
      (topicsResult?.results?.[0] as SitemapAggregateRow | undefined)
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

seoRoutes.get('/sitemap-topics.xml', async (c) => {
  return await handleTopicsShard(c, 1);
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
    return await handlePostsShard(c, page);
  }
  if (kind === 'users') {
    return await handleUsersShard(c, page);
  }
  return await handleTopicsShard(c, page);
});
