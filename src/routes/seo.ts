import type { Context, MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import type { AppEnv } from '../types';

export const MAX_SITEMAP_POSTS = 5000;
export const MAX_SITEMAP_USERS = 5000;
export const MAX_SITEMAP_TOPICS = 5000;
export const NOINDEX_HEADER_VALUE = 'noindex, nofollow';

interface SitemapRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

interface SitemapTopicRow {
  tag: string;
  updated_at: string | null;
}

interface SitemapUrlEntry {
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

export function buildSitemapXml(entries: SitemapUrlEntry[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod) {
      lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    }
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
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
        `SELECT id, updated_at, created_at
         FROM posts
         ORDER BY created_at DESC
         LIMIT ?`,
      ).bind(MAX_SITEMAP_POSTS),
      c.env.DB.prepare(
        `SELECT id, updated_at, created_at
         FROM users
         ORDER BY created_at DESC
         LIMIT ?`,
      ).bind(MAX_SITEMAP_USERS),
      c.env.DB.prepare(
        `SELECT tag, updated_at
         FROM topic_stats
         WHERE posts_count > 0
         ORDER BY heat_score DESC, posts_count DESC, tag ASC
         LIMIT ?`,
      ).bind(MAX_SITEMAP_TOPICS),
    ]);

    const posts = (postsResult?.results ?? []) as SitemapRow[];
    const users = (usersResult?.results ?? []) as SitemapRow[];
    const topics = (topicsResult?.results ?? []) as SitemapTopicRow[];

    let latestTimestamp: string | null = null;
    const postEntries: SitemapUrlEntry[] = [];
    for (const post of posts) {
      if (!post.id) {
        continue;
      }
      const lastmod =
        normalizeIsoDate(post.updated_at) ?? normalizeIsoDate(post.created_at);
      if (lastmod && (!latestTimestamp || lastmod > latestTimestamp)) {
        latestTimestamp = lastmod;
      }
      postEntries.push({
        loc: `${origin}/posts/${encodeURIComponent(post.id)}`,
        lastmod,
      });
    }

    const userEntries: SitemapUrlEntry[] = [];
    for (const user of users) {
      if (!user.id) {
        continue;
      }
      const lastmod =
        normalizeIsoDate(user.updated_at) ?? normalizeIsoDate(user.created_at);
      if (lastmod && (!latestTimestamp || lastmod > latestTimestamp)) {
        latestTimestamp = lastmod;
      }
      userEntries.push({
        loc: `${origin}/users/${encodeURIComponent(user.id)}`,
        lastmod,
      });
    }

    const topicEntries: SitemapUrlEntry[] = [];
    for (const topic of topics) {
      const tag = topic.tag?.trim();
      if (!tag) {
        continue;
      }
      const lastmod = normalizeIsoDate(topic.updated_at);
      if (lastmod && (!latestTimestamp || lastmod > latestTimestamp)) {
        latestTimestamp = lastmod;
      }
      topicEntries.push({
        loc: `${origin}/topics/${encodeURIComponent(tag)}`,
        lastmod,
      });
    }

    const xml = buildSitemapXml([
      { loc: `${origin}/`, lastmod: latestTimestamp },
      ...postEntries,
      ...userEntries,
      ...topicEntries,
    ]);

    return c.body(xml, 200, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
    });
  } catch (err) {
    console.error('Failed to generate sitemap.xml:', err);
    const fallbackXml = buildSitemapXml([{ loc: `${origin}/` }]);
    return c.body(fallbackXml, 503, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'no-store',
    });
  }
});
