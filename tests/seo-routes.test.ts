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
  buildSitemapIndexXml,
  buildSitemapXml,
  escapeXml,
  handleAdminAsset,
  noIndexApiMiddleware,
  normalizeIsoDate,
  parseSitemapPageParam,
  SITEMAP_ARCHIVE_CACHE_CONTROL,
  SITEMAP_INDEX_CACHE_CONTROL,
  SITEMAP_LATEST_CACHE_CONTROL,
  SITEMAP_PAGE_SIZE,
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

interface MockPostRow {
  id: string;
  content?: string | null;
  image_url?: string | null;
  images_json?: string | null;
  updated_at: string | null;
  created_at: string | null;
}

interface MockUserRow {
  id: string;
  updated_at: string | null;
  created_at: string | null;
}

interface MockTopicRow {
  tag: string;
  updated_at: string | null;
}

function computeLatest(
  values: Array<string | null | undefined>,
): string | null {
  let latest: string | null = null;
  for (const raw of values) {
    const trimmed = raw?.trim();
    if (trimmed && (!latest || trimmed > latest)) {
      latest = trimmed;
    }
  }
  return latest;
}

function createMockD1(options: {
  posts?: MockPostRow[];
  users?: MockUserRow[];
  topics?: MockTopicRow[];
  postsTotal?: number;
  usersTotal?: number;
  topicsTotal?: number;
  postsLatest?: string | null;
  usersLatest?: string | null;
  topicsLatest?: string | null;
  shouldFail?: boolean;
}): {
  db: D1Database;
  batchCalls: () => number;
  recordedQueries: Array<{ sql: string; params: unknown[] }>;
} {
  let batchCount = 0;
  const recordedQueries: Array<{ sql: string; params: unknown[] }> = [];

  const posts = options.posts ?? [];
  const users = options.users ?? [];
  const validTopics = (options.topics ?? []).filter((t) => t.tag.trim() !== '');

  const resolveQuery = (sql: string, params: unknown[]): unknown[] => {
    if (
      sql.includes('COUNT(*) AS total') ||
      sql.includes('AS latest_lastmod')
    ) {
      if (sql.includes('FROM posts')) {
        const latest =
          options.postsLatest !== undefined
            ? options.postsLatest
            : computeLatest(posts.map((p) => p.updated_at || p.created_at));
        return [
          {
            total: options.postsTotal ?? posts.length,
            latest_lastmod: latest,
          },
        ];
      }
      if (sql.includes('FROM users')) {
        const latest =
          options.usersLatest !== undefined
            ? options.usersLatest
            : computeLatest(users.map((u) => u.updated_at || u.created_at));
        return [
          {
            total: options.usersTotal ?? users.length,
            latest_lastmod: latest,
          },
        ];
      }
      if (sql.includes('FROM topic_stats')) {
        const latest =
          options.topicsLatest !== undefined
            ? options.topicsLatest
            : computeLatest(validTopics.map((t) => t.updated_at));
        return [
          {
            total: options.topicsTotal ?? validTopics.length,
            latest_lastmod: latest,
          },
        ];
      }
    }

    const limit = typeof params[0] === 'number' ? params[0] : SITEMAP_PAGE_SIZE;
    const offset = typeof params[1] === 'number' ? params[1] : 0;

    if (sql.includes('FROM posts')) {
      return posts.slice(offset, offset + limit);
    }
    if (sql.includes('FROM users')) {
      return users.slice(offset, offset + limit);
    }
    if (sql.includes('FROM topic_stats')) {
      return validTopics.slice(offset, offset + limit);
    }
    return [];
  };

  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first() {
          if (options.shouldFail) {
            throw new Error('Simulated D1 failure');
          }
          recordedQueries.push({ sql: query, params });
          return resolveQuery(query, params)[0] ?? null;
        },
        async all<T = unknown>(): Promise<D1Result<T>> {
          if (options.shouldFail) {
            throw new Error('Simulated D1 failure');
          }
          recordedQueries.push({ sql: query, params });
          return {
            results: resolveQuery(query, params) as T[],
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      batchCount += 1;
      if (options.shouldFail) {
        throw new Error('Simulated D1 failure');
      }
      return statements.map((s) => {
        const typed = s as unknown as { query?: string; params?: unknown[] };
        const sql = typed.query ?? '';
        const params = typed.params ?? [];
        recordedQueries.push({ sql, params });
        return {
          results: resolveQuery(sql, params) as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    batchCalls: () => batchCount,
    recordedQueries,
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
  const seededNoImagePostId = `${prefix}_post_2`;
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
           VALUES (?, ?, '高清图文热点帖标题。这是更多正文描述', '/api/uploads/seo_img_1', '[]', 0, 0, ?, ?)`,
        )
        .bind(seededPostId, seededUserId, createdAt, updatedAt),
      rawDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, '无图纯文本测试帖', 'javascript:alert(1)', '[]', 0, 0, ?, ?)`,
        )
        .bind(seededNoImagePostId, seededUserId, createdAt, updatedAt),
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

  it('GET /sitemap.xml returns valid <sitemapindex> and shard routes serve D1 posts with images, users, and topics', async () => {
    const indexRes = await app.fetch(
      new Request('https://community.example.com/sitemap.xml'),
      { DB: rawDb } as never,
    );

    assert.equal(indexRes.status, 200);
    assert.equal(
      indexRes.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    assert.equal(
      indexRes.headers.get('cache-control'),
      SITEMAP_INDEX_CACHE_CONTROL,
    );

    const indexXml = await indexRes.text();
    assert.ok(indexXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(
      indexXml.includes(
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ),
    );
    assert.ok(indexXml.trimEnd().endsWith('</sitemapindex>'));
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-static.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-topics.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-users-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://community.example.com/sitemap-posts-1.xml</loc>',
      ),
    );

    // Static shard
    const staticRes = await app.fetch(
      new Request('https://community.example.com/sitemap-static.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(staticRes.status, 200);
    assert.equal(
      staticRes.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const staticXml = await staticRes.text();
    assert.ok(staticXml.includes('<loc>https://community.example.com/</loc>'));
    assert.ok(!staticXml.includes('xmlns:image'));

    // Posts shard with Google Image Sitemap extension
    const postsRes = await app.fetch(
      new Request('https://community.example.com/sitemap-posts-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(postsRes.status, 200);
    assert.equal(
      postsRes.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    assert.equal(
      postsRes.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const postsXml = await postsRes.text();
    assert.ok(
      postsXml.includes(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ),
    );
    assert.ok(
      postsXml.includes(
        `<loc>https://community.example.com/posts/${seededPostId}</loc>`,
      ),
    );
    assert.ok(
      postsXml.includes(
        '<image:loc>https://community.example.com/api/uploads/seo_img_1</image:loc>',
      ),
    );
    assert.ok(
      postsXml.includes('<image:title>高清图文热点帖标题</image:title>'),
    );
    // Post with invalid image_url still outputs <url> without <image:image>
    assert.ok(
      postsXml.includes(
        `<loc>https://community.example.com/posts/${seededNoImagePostId}</loc>`,
      ),
    );
    assert.ok(!postsXml.includes('javascript:alert(1)'));

    // Users shard
    const usersRes = await app.fetch(
      new Request('https://community.example.com/sitemap-users-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(usersRes.status, 200);
    const usersXml = await usersRes.text();
    assert.ok(
      usersXml.includes(
        `<loc>https://community.example.com/users/${seededUserId}</loc>`,
      ),
    );

    // Topics shard
    const topicsRes = await app.fetch(
      new Request('https://community.example.com/sitemap-topics.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(topicsRes.status, 200);
    const topicsXml = await topicsRes.text();
    assert.ok(
      topicsXml.includes(
        `<loc>https://community.example.com/topics/${encodeURIComponent(seededTopicTag)}</loc>`,
      ),
    );
    assert.ok(
      !topicsXml.includes(`/topics/${encodeURIComponent(seededZeroTopicTag)}`),
    );
  });

  it('shards >5000 posts across multiple sitemap-posts-:page.xml pages with tiered caching and 404 boundaries', async () => {
    const totalSimulatedPosts = 5200;
    const expectedPostPages = Math.ceil(
      totalSimulatedPosts / SITEMAP_PAGE_SIZE,
    );
    assert.equal(expectedPostPages, 3);

    const mockPosts: MockPostRow[] = Array.from(
      { length: totalSimulatedPosts },
      (_, idx) => ({
        id: `post-${idx + 1}`,
        content: `热点图文第 ${idx + 1} 篇。详细技术解读`,
        image_url:
          idx % 2 === 0 ? `https://cdn.example.com/img-${idx + 1}.jpg` : '',
        updated_at: '2026-05-01T12:00:00.000Z',
        created_at: '2026-05-01T11:00:00.000Z',
      }),
    );

    const { db, batchCalls } = createMockD1({
      posts: mockPosts,
      usersTotal: 2500,
      usersLatest: '2026-05-02T00:00:00.000Z',
      topicsTotal: 2100,
      topicsLatest: '2026-05-03T00:00:00.000Z',
    });

    const indexRes = await app.fetch(
      new Request('https://scale.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    assert.equal(batchCalls(), 1);
    const indexXml = await indexRes.text();

    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-static.xml</loc>',
      ),
    );
    // >2000 topics -> paginated /sitemap-topics-1.xml and /sitemap-topics-2.xml
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-topics-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-topics-2.xml</loc>',
      ),
    );
    // >2000 users -> /sitemap-users-1.xml and /sitemap-users-2.xml
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-users-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-users-2.xml</loc>',
      ),
    );
    // 5200 posts -> /sitemap-posts-1.xml, /sitemap-posts-2.xml, /sitemap-posts-3.xml
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-posts-1.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-posts-2.xml</loc>',
      ),
    );
    assert.ok(
      indexXml.includes(
        '<loc>https://scale.example.com/sitemap-posts-3.xml</loc>',
      ),
    );
    assert.ok(!indexXml.includes('/sitemap-posts-4.xml'));

    // Page 1 has latest cache control and first 2000 posts
    const p1Res = await app.fetch(
      new Request('https://scale.example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(p1Res.status, 200);
    assert.equal(
      p1Res.headers.get('cache-control'),
      SITEMAP_LATEST_CACHE_CONTROL,
    );
    const p1Xml = await p1Res.text();
    assert.ok(
      p1Xml.includes('<loc>https://scale.example.com/posts/post-1</loc>'),
    );
    assert.ok(
      p1Xml.includes('<loc>https://scale.example.com/posts/post-2000</loc>'),
    );
    assert.ok(
      !p1Xml.includes('<loc>https://scale.example.com/posts/post-2001</loc>'),
    );

    // Page 3 has archive cache control and covers posts 4001..5200 (no 5000-post truncation!)
    const p3Res = await app.fetch(
      new Request('https://scale.example.com/sitemap-posts-3.xml'),
      { DB: db } as never,
    );
    assert.equal(p3Res.status, 200);
    assert.equal(
      p3Res.headers.get('cache-control'),
      SITEMAP_ARCHIVE_CACHE_CONTROL,
    );
    const p3Xml = await p3Res.text();
    assert.ok(
      p3Xml.includes('<loc>https://scale.example.com/posts/post-4001</loc>'),
    );
    assert.ok(
      p3Xml.includes('<loc>https://scale.example.com/posts/post-5200</loc>'),
    );

    // Out-of-range page 4 returns 404 + no-store
    const p4Res = await app.fetch(
      new Request('https://scale.example.com/sitemap-posts-4.xml'),
      { DB: db } as never,
    );
    assert.equal(p4Res.status, 404);
    assert.equal(p4Res.headers.get('cache-control'), 'no-store');
  });

  it('rejects invalid page parameters and unknown sitemap shards with HTTP 404 and Cache-Control: no-store', async () => {
    assert.equal(parseSitemapPageParam('1'), 1);
    assert.equal(parseSitemapPageParam('42'), 42);
    assert.equal(parseSitemapPageParam('0'), null);
    assert.equal(parseSitemapPageParam('-1'), null);
    assert.equal(parseSitemapPageParam('01'), null);
    assert.equal(parseSitemapPageParam('1.5'), null);
    assert.equal(parseSitemapPageParam('abc'), null);
    assert.equal(parseSitemapPageParam(''), null);

    const { db } = createMockD1({ posts: [], users: [], topics: [] });
    const invalidPaths = [
      '/sitemap-posts-0.xml',
      '/sitemap-posts--1.xml',
      '/sitemap-posts-01.xml',
      '/sitemap-posts-abc.xml',
      '/sitemap-posts-1.5.xml',
      '/sitemap-posts-.xml',
      '/sitemap-users-0.xml',
      '/sitemap-users-xyz.xml',
      '/sitemap-topics-0.xml',
      '/sitemap-topics-bad.xml',
      '/sitemap-unknown.xml',
    ];

    for (const badPath of invalidPaths) {
      const res = await app.fetch(
        new Request(`https://example.com${badPath}`),
        { DB: db } as never,
      );
      assert.equal(res.status, 404, `Expected 404 for ${badPath}`);
      assert.equal(
        res.headers.get('cache-control'),
        'no-store',
        `Expected no-store for ${badPath}`,
      );
    }
  });

  it('escapes XML special characters across index, URLs, and Image Sitemap tags', async () => {
    assert.equal(escapeXml(`a&b<c>d"e'f`), 'a&amp;b&lt;c&gt;d&quot;e&apos;f');
    assert.equal(
      normalizeIsoDate('2026-03-01 08:15:00Z'),
      '2026-03-01T08:15:00.000Z',
    );
    assert.equal(normalizeIsoDate('not-a-date'), null);

    const { db } = createMockD1({
      posts: [
        {
          id: 'post&1<script>"\' ',
          content: '深入分析 <Rust> & "Wasm" 性能实战。更多内容',
          image_url: 'https://cdn.example.com/cover.png?w=1200&q=80',
          updated_at: '2026-04-10T05:00:00Z',
          created_at: '2026-04-09T05:00:00Z',
        },
        {
          id: 'post-no-img',
          content: '没有图片的帖子',
          image_url: 'data:image/png;base64,abc',
          updated_at: null,
          created_at: '2026-04-08T01:02:03Z',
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

    const postsRes = await app.fetch(
      new Request('https://example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(postsRes.status, 200);
    const postsXml = await postsRes.text();
    const encodedPostId = escapeXml(encodeURIComponent(`post&1<script>"' `));
    assert.ok(encodedPostId.includes('&apos;'));
    assert.ok(
      postsXml.includes(
        `<loc>https://example.com/posts/${encodedPostId}</loc>`,
      ),
    );
    assert.ok(
      postsXml.includes(
        '<image:loc>https://cdn.example.com/cover.png?w=1200&amp;q=80</image:loc>',
      ),
    );
    assert.ok(
      postsXml.includes(
        '<image:title>深入分析 &lt;Rust&gt; &amp; &quot;Wasm&quot; 性能实战</image:title>',
      ),
    );
    assert.ok(!postsXml.includes('<script>'));
    assert.ok(!postsXml.includes('data:image/png'));
    assert.equal((postsXml.match(/<image:image>/g) ?? []).length, 1);

    const usersRes = await app.fetch(
      new Request('https://example.com/sitemap-users-1.xml'),
      { DB: db } as never,
    );
    assert.equal(usersRes.status, 200);
    const usersXml = await usersRes.text();
    assert.ok(
      usersXml.includes(
        `<loc>https://example.com/users/${escapeXml(encodeURIComponent('user/a&b'))}</loc>`,
      ),
    );
    assert.ok(!usersXml.includes('xmlns:image'));

    const topicsRes = await app.fetch(
      new Request('https://example.com/sitemap-topics.xml'),
      { DB: db } as never,
    );
    assert.equal(topicsRes.status, 200);
    const topicsXml = await topicsRes.text();
    const encodedTopicTag = escapeXml(encodeURIComponent(`架构 & 'Rust'`));
    assert.ok(
      topicsXml.includes(
        `<loc>https://example.com/topics/${encodedTopicTag}</loc>`,
      ),
    );
    assert.ok(!topicsXml.includes('2026-04-12T00:00:00.000Z'));

    // Static shard reflects latest valid timestamp (2026-04-11) and ignores blank topic
    const staticRes = await app.fetch(
      new Request('https://example.com/sitemap-static.xml'),
      { DB: db } as never,
    );
    assert.equal(staticRes.status, 200);
    const staticXml = await staticRes.text();
    assert.ok(
      staticXml.includes(
        `<url>\n    <loc>https://example.com/</loc>\n    <lastmod>2026-04-11T09:00:00.000Z</lastmod>\n  </url>`,
      ),
    );

    // Direct XML helper checks
    const rawXml = buildSitemapXml([
      {
        loc: 'https://example.com/?a=1&b=2',
        lastmod: '2026-01-01T00:00:00.000Z',
      },
    ]);
    assert.ok(rawXml.includes('<loc>https://example.com/?a=1&amp;b=2</loc>'));
    assert.ok(!rawXml.includes('xmlns:image'));

    const rawIndexXml = buildSitemapIndexXml([
      {
        loc: 'https://example.com/sitemap-static.xml?a=1&b=2',
        lastmod: '2026-01-01T00:00:00.000Z',
      },
    ]);
    assert.ok(
      rawIndexXml.includes(
        '<loc>https://example.com/sitemap-static.xml?a=1&amp;b=2</loc>',
      ),
    );
  });

  it('falls back to static-only sitemap index when database has no posts, users, or topics', async () => {
    const { db } = createMockD1({ posts: [], users: [], topics: [] });

    const indexRes = await app.fetch(
      new Request('https://empty.example.com/sitemap.xml'),
      { DB: db } as never,
    );
    assert.equal(indexRes.status, 200);
    assert.equal(
      indexRes.headers.get('content-type'),
      'application/xml; charset=utf-8',
    );
    const indexXml = await indexRes.text();
    assert.ok(
      indexXml.includes(
        '<loc>https://empty.example.com/sitemap-static.xml</loc>',
      ),
    );
    assert.equal((indexXml.match(/<sitemap>/g) ?? []).length, 1);
    assert.ok(indexXml.trimEnd().endsWith('</sitemapindex>'));

    // Empty shard returns 404 + no-store
    const emptyPostsRes = await app.fetch(
      new Request('https://empty.example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(emptyPostsRes.status, 404);
    assert.equal(emptyPostsRes.headers.get('cache-control'), 'no-store');
  });

  it('degrades gracefully with HTTP 503 and valid fallback XML when D1 fails', async () => {
    const { db } = createMockD1({ shouldFail: true });
    const originalConsoleError = console.error;
    let errorLogs = 0;
    console.error = () => {
      errorLogs += 1;
    };

    try {
      const indexRes = await app.fetch(
        new Request('https://degraded.example.com/sitemap.xml'),
        { DB: db } as never,
      );
      assert.equal(indexRes.status, 503);
      assert.equal(
        indexRes.headers.get('content-type'),
        'application/xml; charset=utf-8',
      );
      assert.equal(indexRes.headers.get('cache-control'), 'no-store');
      const indexXml = await indexRes.text();
      assert.ok(indexXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
      assert.ok(
        indexXml.includes(
          '<loc>https://degraded.example.com/sitemap-static.xml</loc>',
        ),
      );
      assert.ok(indexXml.trimEnd().endsWith('</sitemapindex>'));

      const postsRes = await app.fetch(
        new Request('https://degraded.example.com/sitemap-posts-1.xml'),
        { DB: db } as never,
      );
      assert.equal(postsRes.status, 503);
      assert.equal(postsRes.headers.get('cache-control'), 'no-store');
      const postsXml = await postsRes.text();
      assert.ok(postsXml.includes('<loc>https://degraded.example.com/</loc>'));
      assert.ok(postsXml.trimEnd().endsWith('</urlset>'));

      const staticRes = await app.fetch(
        new Request('https://degraded.example.com/sitemap-static.xml'),
        { DB: db } as never,
      );
      assert.equal(staticRes.status, 503);
      assert.equal(staticRes.headers.get('cache-control'), 'no-store');

      assert.equal(errorLogs, 3);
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

  it('outputs up to 4 deduplicated images with XML-escaped custom alt, legacy fallback, and malformed images_json tolerance in /sitemap-posts-1.xml', async () => {
    const { db, recordedQueries } = createMockD1({
      posts: [
        {
          id: 'post-multi',
          content: '多图动态主标题。这里是详细正文',
          image_url: '/api/uploads/multi-01',
          images_json: JSON.stringify([
            { url: '/api/uploads/multi-01', alt: '架构图 <A> & "B"' },
            { url: 'https://cdn.example.com/m2.png?w=800&q=90', alt: '' },
            { url: '/api/uploads/multi-03', alt: "第三张 '实拍'" },
            { url: 'https://cdn.example.com/m4.webp', alt: '第四张图' },
            { url: 'https://cdn.example.com/m5.webp', alt: '超出上限不应输出' },
          ]),
          updated_at: '2026-05-10T10:00:00Z',
          created_at: '2026-05-10T09:00:00Z',
        },
        {
          id: 'post-dedup-and-invalid',
          content: '去重与非法过滤测试。正文',
          image_url: '/api/uploads/dup-0001',
          images_json: JSON.stringify([
            { url: '/api/uploads/dup-0001', alt: '首图描述' },
            {
              url: 'https://multi.example.com/api/uploads/dup-0001',
              alt: '重复图描述',
            },
            { url: 'javascript:alert(1)', alt: '恶意图' },
            { url: 'https://cdn.example.com/ok-2.png', alt: '有效第二图' },
          ]),
          updated_at: '2026-05-09T10:00:00Z',
          created_at: '2026-05-09T09:00:00Z',
        },
        {
          id: 'post-legacy',
          content: '历史单图帖子标题。正文',
          image_url: '/api/uploads/legacy-only',
          images_json: null,
          updated_at: '2026-05-08T10:00:00Z',
          created_at: '2026-05-08T09:00:00Z',
        },
        {
          id: 'post-broken-json',
          content: '损坏 JSON 回退测试。正文',
          image_url: '/api/uploads/broken-fallback',
          images_json: '{bad-json',
          updated_at: '2026-05-07T10:00:00Z',
          created_at: '2026-05-07T09:00:00Z',
        },
      ],
    });

    const res = await app.fetch(
      new Request('https://multi.example.com/sitemap-posts-1.xml'),
      { DB: db } as never,
    );
    assert.equal(res.status, 200);
    assert.ok(
      recordedQueries.some(
        (q) => q.sql.includes('FROM posts') && q.sql.includes('images_json'),
      ),
    );

    const xml = await res.text();
    assert.ok(
      xml.includes(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ),
    );

    // post-multi: 4 images (5th truncated), custom alt XML-escaped, empty alt falls back to headline
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/multi-01</image:loc>\n      <image:title>架构图 &lt;A&gt; &amp; &quot;B&quot;</image:title>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://cdn.example.com/m2.png?w=800&amp;q=90</image:loc>\n      <image:title>多图动态主标题</image:title>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/multi-03</image:loc>\n      <image:title>第三张 &apos;实拍&apos;</image:title>\n    </image:image>',
      ),
    );
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://cdn.example.com/m4.webp</image:loc>\n      <image:title>第四张图</image:title>\n    </image:image>',
      ),
    );
    assert.ok(!xml.includes('m5.webp'));
    assert.ok(!xml.includes('超出上限不应输出'));

    // post-dedup-and-invalid: duplicate normalized URL appears once, javascript: filtered out
    assert.equal(
      (
        xml.match(
          /<image:loc>https:\/\/multi\.example\.com\/api\/uploads\/dup-0001<\/image:loc>/g,
        ) ?? []
      ).length,
      1,
    );
    assert.ok(!xml.includes('javascript:alert(1)'));
    assert.ok(
      xml.includes(
        '<image:loc>https://cdn.example.com/ok-2.png</image:loc>\n      <image:title>有效第二图</image:title>',
      ),
    );

    // post-legacy: falls back to image_url and post headline
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/legacy-only</image:loc>\n      <image:title>历史单图帖子标题</image:title>\n    </image:image>',
      ),
    );

    // post-broken-json: tolerates malformed images_json and falls back to image_url
    assert.ok(
      xml.includes(
        '    <image:image>\n      <image:loc>https://multi.example.com/api/uploads/broken-fallback</image:loc>\n      <image:title>损坏 JSON 回退测试</image:title>\n    </image:image>',
      ),
    );

    // Total <image:image> count = 4 (post-multi) + 2 (post-dedup) + 1 (post-legacy) + 1 (post-broken) = 8
    assert.equal((xml.match(/<image:image>/g) ?? []).length, 8);
  });

  it('serves multi-image posts stored in local D1 images_json via /sitemap-posts-1.xml', async () => {
    const multiPostId = `${prefix}_multi_post`;
    const createdAt = '2026-03-04T10:00:00.000Z';
    const imagesJson = JSON.stringify([
      { url: '/api/uploads/d1_multi_1', alt: 'D1 多图首图' },
      { url: '/api/uploads/d1_multi_2', alt: 'D1 多图次图' },
    ]);

    await rawDb
      .prepare(
        `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, 'D1 多图 Sitemap 集成验证。正文', '/api/uploads/d1_multi_1', ?, '[]', 0, 0, ?, ?)`,
      )
      .bind(multiPostId, seededUserId, imagesJson, createdAt, createdAt)
      .run();

    const res = await app.fetch(
      new Request('https://community.example.com/sitemap-posts-1.xml'),
      { DB: rawDb } as never,
    );
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.ok(
      xml.includes(
        `<loc>https://community.example.com/posts/${multiPostId}</loc>`,
      ),
    );
    assert.ok(
      xml.includes(
        '<image:loc>https://community.example.com/api/uploads/d1_multi_1</image:loc>\n      <image:title>D1 多图首图</image:title>',
      ),
    );
    assert.ok(
      xml.includes(
        '<image:loc>https://community.example.com/api/uploads/d1_multi_2</image:loc>\n      <image:title>D1 多图次图</image:title>',
      ),
    );
  });
});
