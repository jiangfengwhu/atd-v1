import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Fetcher,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { getPlatformProxy } from 'wrangler';
import {
  buildSitemapXml,
  escapeXml,
  handleAdminAsset,
  noIndexApiMiddleware,
  normalizeIsoDate,
  seoRoutes,
} from '../src/routes/seo';
import type { AppEnv } from '../src/types';

const app = new Hono<AppEnv>();
app.use('/api/*', noIndexApiMiddleware);
app.route('/', seoRoutes);
app.get('/api/health', (c) => c.json({ ok: true }));
app.all('/api/*', (c) => c.json({ error: 'API route not found' }, 404));
app.all('/admin', handleAdminAsset);
app.all('/admin/*', handleAdminAsset);
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    type AssetFetchInput = Parameters<typeof c.env.ASSETS.fetch>[0];
    const assetRes = await c.env.ASSETS.fetch(
      c.req.raw as unknown as AssetFetchInput,
    );
    return assetRes as unknown as Response;
  }
  return c.text('Not Found', 404);
});

function createMockD1(options: {
  posts?: Array<{
    id: string;
    updated_at: string | null;
    created_at: string | null;
  }>;
  users?: Array<{
    id: string;
    updated_at: string | null;
    created_at: string | null;
  }>;
  topics?: Array<{
    tag: string;
    updated_at: string | null;
  }>;
  shouldFail?: boolean;
}): { db: D1Database; batchCalls: () => number } {
  let batchCount = 0;

  const db = {
    prepare(query: string) {
      const stmt = {
        query,
        params: [] as unknown[],
        bind(...values: unknown[]) {
          return { ...stmt, params: values };
        },
        async first() {
          return { ok: 1 };
        },
      };
      return stmt as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      batchCount += 1;
      if (options.shouldFail) {
        throw new Error('Simulated D1 failure');
      }
      return statements.map((s) => {
        const sql = (s as unknown as { query?: string }).query ?? '';
        let results: unknown[] = [];
        if (sql.includes('FROM posts')) {
          results = options.posts ?? [];
        } else if (sql.includes('FROM users')) {
          results = options.users ?? [];
        } else if (sql.includes('FROM topic_stats')) {
          results = options.topics ?? [];
        }
        return {
          results: results as unknown as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    batchCalls: () => batchCount,
  };
}

function createMockAssets(
  html = '<!doctype html><html><body>SPA</body></html>',
): {
  assets: Fetcher;
  fetchedUrls: string[];
} {
  const fetchedUrls: string[] = [];
  const assets = {
    async fetch(input: Request | string) {
      const req = typeof input === 'string' ? new Request(input) : input;
      fetchedUrls.push(req.url);
      // Use Response.redirect or immutable-like response by freezing headers check
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Asset-Source': 'static',
        },
      });
    },
  } as unknown as Fetcher;

  return { assets, fetchedUrls };
}

describe('SEO routes (robots.txt, sitemap.xml) and X-Robots-Tag controls', () => {
  let disposeProxy: () => Promise<void>;
  let rawDb: D1Database;

  const prefix = `seo_${Date.now()}`;
  const seededUserId = `${prefix}_user_1`;
  const seededPostId = `${prefix}_post_1`;
  const seededTopicTag = `专题SEO_${prefix}`;
  const seededZeroTopicTag = `零帖专题_${prefix}`;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    rawDb = proxy.env.DB;
    disposeProxy = proxy.dispose;

    const createdAt = '2026-03-01T10:00:00.000Z';
    const updatedAt = '2026-03-02T12:30:00.000Z';
    const topicUpdatedAt = '2026-03-03T15:45:00.000Z';

    await rawDb.batch([
      rawDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, created_at, updated_at)
           VALUES (?, ?, 'SeoTester', 'seoSeed', ?, ?)`,
        )
        .bind(
          seededUserId,
          `${seededUserId}@example.com`,
          createdAt,
          updatedAt,
        ),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, 'SEO sitemap integration test post', '', '[]', 0, 0, ?, ?)`,
        )
        .bind(seededPostId, seededUserId, createdAt, updatedAt),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 3, 120, ?)`,
        )
        .bind(seededTopicTag, topicUpdatedAt),
      rawDb
        .prepare(
          `INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at)
           VALUES (?, 0, 0, ?)`,
        )
        .bind(seededZeroTopicTag, topicUpdatedAt),
    ]);
  });

  after(async () => {
    await disposeProxy();
  });

  it('GET /robots.txt returns expected rules, headers, and dynamic Sitemap URL', async () => {
    const res = await app.fetch(
      new Request('https://community.example.com/robots.txt'),
      { DB: rawDb } as never,
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(res.headers.get('cache-control'), 'public, max-age=3600');

    const body = await res.text();
    assert.match(body, /^User-agent: \*/m);
    assert.match(body, /^Allow: \/$/m);
    assert.match(body, /^Disallow: \/admin$/m);
    assert.match(body, /^Disallow: \/api\/$/m);
    assert.match(body, /^Disallow: \/bookmarks$/m);
    assert.match(body, /^Disallow: \/notifications$/m);
    assert.match(body, /^Disallow: \/messages$/m);
    assert.match(body, /^Disallow: \/profile$/m);
    assert.match(
      body,
      /^Sitemap: https:\/\/community\.example\.com\/sitemap\.xml$/m,
    );

    // Reverse proxy headers should override origin safely
    const proxiedRes = await app.fetch(
      new Request('http://127.0.0.1:8787/robots.txt', {
        headers: {
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'prod.example.org',
        },
      }),
      { DB: rawDb } as never,
    );
    assert.equal(proxiedRes.status, 200);
    const proxiedBody = await proxiedRes.text();
    assert.match(
      proxiedBody,
      /^Sitemap: https:\/\/prod\.example\.org\/sitemap\.xml$/m,
    );

    // Malformed forwarded host should fall back to request host
    const unsafeRes = await app.fetch(
      new Request('https://safe.example.com/robots.txt', {
        headers: {
          'x-forwarded-proto': 'javascript',
          'x-forwarded-host': 'evil.com/injected',
        },
      }),
      { DB: rawDb } as never,
    );
    const unsafeBody = await unsafeRes.text();
    assert.match(
      unsafeBody,
      /^Sitemap: https:\/\/safe\.example\.com\/sitemap\.xml$/m,
    );
  });

  it('GET /sitemap.xml queries D1 via batch and outputs valid XML with public URLs', async () => {
    const res = await app.fetch(
      new Request('https://community.example.com/sitemap.xml'),
      { DB: rawDb } as never,
    );

    assert.equal(res.status, 200);
    assert.equal(
      res.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    assert.equal(
      res.headers.get('cache-control'),
      'public, max-age=300, s-maxage=900',
    );

    const xml = await res.text();
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(
      xml.includes(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ),
    );
    assert.ok(xml.trimEnd().endsWith('</urlset>'));
    assert.ok(xml.includes('<loc>https://community.example.com/</loc>'));
    assert.ok(
      xml.includes(
        `<loc>https://community.example.com/posts/${seededPostId}</loc>`,
      ),
    );
    assert.ok(
      xml.includes(
        `<loc>https://community.example.com/users/${seededUserId}</loc>`,
      ),
    );
    assert.ok(
      xml.includes(
        `<loc>https://community.example.com/topics/${encodeURIComponent(seededTopicTag)}</loc>`,
      ),
    );
    assert.ok(
      !xml.includes(`/topics/${encodeURIComponent(seededZeroTopicTag)}`),
    );
    assert.ok(xml.includes('<lastmod>2026-03-02T12:30:00.000Z</lastmod>'));
    assert.ok(xml.includes('<lastmod>2026-03-03T15:45:00.000Z</lastmod>'));
  });

  it('escapes XML special characters and URL-encodes dynamic IDs', async () => {
    assert.equal(escapeXml(`a&b<c>d"e'f`), 'a&amp;b&lt;c&gt;d&quot;e&apos;f');
    assert.equal(
      normalizeIsoDate('2026-03-01 08:15:00Z'),
      '2026-03-01T08:15:00.000Z',
    );
    assert.equal(normalizeIsoDate('not-a-date'), null);

    const { db, batchCalls } = createMockD1({
      posts: [
        {
          id: 'post&1<script>"\' ',
          updated_at: '2026-04-10T05:00:00Z',
          created_at: '2026-04-09T05:00:00Z',
        },
      ],
      users: [
        {
          id: 'user/a&b',
          updated_at: null,
          created_at: '2026-04-08T01:02:03Z',
        },
      ],
      topics: [
        {
          tag: `架构 & 'Rust'`,
          updated_at: '2026-04-11T09:00:00Z',
        },
        {
          tag: '   ',
          updated_at: '2026-04-12T00:00:00Z',
        },
      ],
    });

    const res = await app.fetch(
      new Request('https://example.com/sitemap.xml'),
      { DB: db } as never,
    );

    assert.equal(res.status, 200);
    assert.equal(batchCalls(), 1);
    const xml = await res.text();
    const encodedPostId = escapeXml(encodeURIComponent(`post&1<script>"' `));
    const encodedTopicTag = escapeXml(encodeURIComponent(`架构 & 'Rust'`));
    assert.ok(encodedPostId.includes('&apos;'));
    assert.ok(
      xml.includes(`<loc>https://example.com/posts/${encodedPostId}</loc>`),
    );
    assert.ok(
      xml.includes(
        `<loc>https://example.com/users/${escapeXml(encodeURIComponent('user/a&b'))}</loc>`,
      ),
    );
    assert.ok(
      xml.includes(`<loc>https://example.com/topics/${encodedTopicTag}</loc>`),
    );
    // Homepage lastmod should reflect the newest valid topic timestamp (2026-04-11) and ignore blank tag (2026-04-12)
    assert.ok(
      xml.includes(
        `<url>\n    <loc>https://example.com/</loc>\n    <lastmod>2026-04-11T09:00:00.000Z</lastmod>\n  </url>`,
      ),
    );
    assert.ok(!xml.includes('2026-04-12T00:00:00.000Z'));
    assert.ok(xml.includes('<lastmod>2026-04-10T05:00:00.000Z</lastmod>'));
    assert.ok(xml.includes('<lastmod>2026-04-08T01:02:03.000Z</lastmod>'));
    assert.ok(!xml.includes('<script>'));

    // Also verify buildSitemapXml escapes raw & in query strings if ever passed
    const rawXml = buildSitemapXml([
      {
        loc: 'https://example.com/?a=1&b=2',
        lastmod: '2026-01-01T00:00:00.000Z',
      },
    ]);
    assert.ok(rawXml.includes('<loc>https://example.com/?a=1&amp;b=2</loc>'));
  });

  it('falls back to homepage-only XML when database has no posts or users', async () => {
    const { db } = createMockD1({ posts: [], users: [] });

    const res = await app.fetch(
      new Request('https://empty.example.com/sitemap.xml'),
      { DB: db } as never,
    );

    assert.equal(res.status, 200);
    assert.equal(
      res.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    const xml = await res.text();
    assert.ok(xml.includes('<loc>https://empty.example.com/</loc>'));
    assert.equal((xml.match(/<url>/g) ?? []).length, 1);
    assert.ok(xml.trimEnd().endsWith('</urlset>'));
  });

  it('degrades gracefully with HTTP 503 and valid homepage XML when D1 fails', async () => {
    const { db } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    let loggedError = false;
    console.error = () => {
      loggedError = true;
    };

    try {
      const res = await app.fetch(
        new Request('https://degraded.example.com/sitemap.xml'),
        { DB: db } as never,
      );

      assert.equal(res.status, 503);
      assert.equal(
        res.headers.get('content-type'),
        'application/xml; charset=utf-8',
      );
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal(loggedError, true);

      const xml = await res.text();
      assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(xml.includes('<loc>https://degraded.example.com/</loc>'));
      assert.ok(xml.trimEnd().endsWith('</urlset>'));
      assert.equal((xml.match(/<url>/g) ?? []).length, 1);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('adds X-Robots-Tag: noindex, nofollow on /admin, /admin/*, and /api/* without affecting public routes', async () => {
    const { assets, fetchedUrls } = createMockAssets(
      '<!doctype html><html><title>系统管理后台</title></html>',
    );

    const adminRes = await app.fetch(
      new Request('https://community.example.com/admin'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(adminRes.headers.get('x-asset-source'), 'static');
    assert.ok((await adminRes.text()).includes('系统管理后台'));

    const adminSubRes = await app.fetch(
      new Request('https://community.example.com/admin/settings'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(adminSubRes.status, 200);
    assert.equal(adminSubRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(fetchedUrls.length, 2);

    const apiHealthRes = await app.fetch(
      new Request('https://community.example.com/api/health'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(apiHealthRes.status, 200);
    assert.equal(apiHealthRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    const apiNotFoundRes = await app.fetch(
      new Request('https://community.example.com/api/does-not-exist'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(apiNotFoundRes.status, 404);
    assert.equal(
      apiNotFoundRes.headers.get('x-robots-tag'),
      'noindex, nofollow',
    );

    const publicRes = await app.fetch(
      new Request('https://community.example.com/'),
      { DB: rawDb, ASSETS: assets } as never,
    );
    assert.equal(publicRes.status, 200);
    assert.equal(publicRes.headers.get('x-robots-tag'), null);
  });
});
