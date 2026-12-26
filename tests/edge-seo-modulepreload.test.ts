import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Fetcher,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  applySeoRewriter,
  escapeHtml,
  handleEdgeSeoRequest,
  MAX_PUBLIC_ROUTE_MODULEPRELOADS,
  PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH,
  resetPublicRoutePreloadCache,
  type SeoDocument,
} from '../src/lib/edge-seo';
import type { AppEnv } from '../src/types';

type RewriterHandler = {
  element(el: {
    setAttribute(name: string, value: string): void;
    setInnerContent(content: string, options?: { html?: boolean }): void;
    append(content: string, options?: { html?: boolean }): void;
    remove(): void;
  }): void;
};

class MockHTMLRewriter {
  private handlers: Array<{ selector: string; handler: RewriterHandler }> = [];

  on(selector: string, handler: RewriterHandler) {
    this.handlers.push({ selector, handler });
    return this;
  }

  transform(response: Response): Response {
    const handlers = this.handlers;
    const transformedPromise = response.text().then((rawHtml) => {
      let html = rawHtml;
      for (const { selector, handler } of handlers) {
        if (selector === 'html') {
          handler.element({
            setAttribute(name: string, value: string) {
              html = html.replace('<html', `<html ${name}="${value}"`);
            },
            setInnerContent() {},
            append() {},
            remove() {},
          });
        } else if (selector === 'title') {
          handler.element({
            setAttribute() {},
            setInnerContent(content: string) {
              html = html.replace(
                /<title>[\s\S]*?<\/title>/,
                `<title>${escapeHtml(content)}</title>`,
              );
            },
            append() {},
            remove() {},
          });
        } else if (selector === 'head') {
          handler.element({
            setAttribute() {},
            setInnerContent() {},
            append(content: string) {
              html = html.replace('</head>', `${content}</head>`);
            },
            remove() {},
          });
        } else if (selector === '#root') {
          handler.element({
            setAttribute() {},
            setInnerContent(content: string) {
              html = html.replace(
                '<div id="root"></div>',
                `<div id="root">${content}</div>`,
              );
            },
            append() {},
            remove() {},
          });
        }
      }
      return html;
    });

    const stream = new ReadableStream({
      async start(controller) {
        const text = await transformedPromise;
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });

    return new Response(stream, {
      status: response.status,
      headers: response.headers,
    });
  }
}

const BASE_INDEX_HTML =
  '<!doctype html><html><head><title>dev社区</title><script type="module" crossorigin src="/assets/index-entry123.js"></script><link rel="modulepreload" crossorigin href="/assets/vendor-react-abc.js"></head><body><div id="root"></div></body></html>';

const BROWSER_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const CRAWLER_UA =
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

function extractModulePreloadHrefs(html: string): string[] {
  const hrefs: string[] = [];
  const re = /<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"[^>]*>/gi;
  for (const match of html.matchAll(re)) {
    hrefs.push(match[1]);
  }
  return hrefs;
}

function createMockDb(): D1Database {
  const makeResultsForSql = (sql: string): unknown[] => {
    if (sql.includes('FROM admin_config')) {
      return [{ site_name: 'dev社区' }];
    }
    if (sql.includes('COUNT(*)')) {
      return [{ cnt: 3 }];
    }
    if (sql.includes('FROM starter_packs') && sql.includes('WHERE')) {
      return [
        {
          id: 'pack-1',
          slug: 'pack-1',
          title: '前端入门包',
          description: '精选前端开发者',
          cover_image_url: '',
          creator_id: 'user-1',
          creator_nickname: '作者A',
          creator_avatar_url: '',
          members_count: 2,
          created_at: '2026-12-20T00:00:00.000Z',
          updated_at: '2026-12-20T00:00:00.000Z',
        },
      ];
    }
    if (sql.includes('FROM starter_packs')) {
      return [
        {
          id: 'pack-1',
          slug: 'pack-1',
          title: '前端入门包',
          description: '精选前端开发者',
          cover_image_url: '',
          creator_id: 'user-1',
          creator_nickname: '作者A',
          creator_avatar_url: '',
          members_count: 2,
          created_at: '2026-12-20T00:00:00.000Z',
          updated_at: '2026-12-20T00:00:00.000Z',
        },
      ];
    }
    if (sql.includes('FROM users') && sql.includes('WHERE')) {
      return [
        {
          id: 'user-1',
          nickname: '作者A',
          bio: '全栈开发者',
          avatar_url: '',
          banner_url: '',
          website: '',
          profile_links_json: '[]',
          is_private: 0,
          created_at: '2026-12-01T00:00:00.000Z',
        },
      ];
    }
    if (sql.includes('FROM topic_stats')) {
      return [
        {
          tag: 'TypeScript',
          posts_count: 5,
          heat_score: 42,
          updated_at: '2026-12-26T00:00:00.000Z',
        },
      ];
    }
    if (sql.includes('FROM posts p') && sql.includes('WHERE p.id = ?')) {
      return [
        {
          id: 'post-1',
          author_id: 'user-1',
          content: '公开帖子正文内容 #TypeScript',
          image_url: '',
          images_json: '[]',
          tags_json: '["TypeScript"]',
          likes_count: 5,
          comments_count: 2,
          created_at: '2026-12-25T00:00:00.000Z',
          updated_at: '2026-12-25T00:00:00.000Z',
          edited_at: null,
          visibility: 'public',
          is_sensitive: 0,
          content_warning: '',
          language: 'zh-CN',
          author_nickname: '作者A',
          author_avatar_url: '',
          author_is_private: 0,
        },
      ];
    }
    if (sql.includes('FROM posts')) {
      return [
        {
          id: 'post-1',
          author_id: 'user-1',
          content: '公开动态内容 #TypeScript',
          image_url: '',
          images_json: '[]',
          tags_json: '["TypeScript"]',
          likes_count: 5,
          comments_count: 2,
          created_at: '2026-12-25T00:00:00.000Z',
          author_nickname: '作者A',
        },
      ];
    }
    return [];
  };

  return {
    prepare(sql: string) {
      const stmt = {
        sql,
        params: [] as unknown[],
        bind(...values: unknown[]) {
          return { ...stmt, params: values };
        },
        async first<T = unknown>() {
          const rows = makeResultsForSql(sql);
          return (rows[0] ?? null) as T | null;
        },
        async all<T = unknown>() {
          return {
            results: makeResultsForSql(sql) as T[],
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
      };
      return stmt as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      return statements.map((statement) => {
        const typed = statement as unknown as { sql?: string };
        return {
          results: makeResultsForSql(typed.sql ?? '') as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;
}

describe('Edge SEO public route modulepreload injection', () => {
  afterEach(() => {
    resetPublicRoutePreloadCache();
  });

  it('injects deduplicated CommunityPage modulepreload links on all 7 public routes for browsers and caches the manifest in Worker memory', async () => {
    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
      caches?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    globalObj.HTMLRewriter = MockHTMLRewriter;
    globalObj.caches = undefined;

    let manifestFetchCount = 0;
    const mockAssets = {
      async fetch(input: Request | string) {
        const req = typeof input === 'string' ? new Request(input) : input;
        const url = new URL(req.url);
        if (url.pathname === PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH) {
          manifestFetchCount += 1;
          return new Response(
            JSON.stringify({
              community: [
                '/assets/CommunityPage-abc123.js',
                '/assets/routes-def456.js',
                '/assets/utils-ghi789.js',
                '/assets/routes-def456.js',
                'https://evil.example.com/assets/bad.js',
                '/assets/../secret.js',
              ],
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            },
          );
        }
        return new Response(BASE_INDEX_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      },
    } as unknown as Fetcher;

    const app = new Hono<AppEnv>();
    app.all('*', (c) => handleEdgeSeoRequest(c));
    const db = createMockDb();

    const publicRoutes = [
      '/',
      '/posts/post-1',
      '/topics',
      '/topics/TypeScript',
      '/users/user-1',
      '/starter-packs',
      '/starter-packs/pack-1',
    ];

    try {
      for (const routePath of publicRoutes) {
        const res = await app.fetch(
          new Request(`https://community.example.com${routePath}`, {
            headers: { 'User-Agent': BROWSER_UA },
          }),
          { DB: db, ASSETS: mockAssets } as never,
        );
        assert.equal(res.status, 200, `expected 200 for ${routePath}`);
        const html = await res.text();
        const hrefs = extractModulePreloadHrefs(html);

        assert.ok(
          hrefs.includes('/assets/CommunityPage-abc123.js'),
          `expected CommunityPage preload on ${routePath}`,
        );
        assert.ok(
          hrefs.includes('/assets/routes-def456.js'),
          `expected routes chunk preload on ${routePath}`,
        );
        assert.ok(
          hrefs.includes('/assets/utils-ghi789.js'),
          `expected utils chunk preload on ${routePath}`,
        );
        assert.equal(
          hrefs.some((href) => href.includes('evil.example.com')),
          false,
        );
        assert.equal(
          hrefs.some((href) => href.includes('..')),
          false,
        );
        assert.equal(
          new Set(hrefs).size,
          hrefs.length,
          `expected no duplicate modulepreload hrefs on ${routePath}`,
        );
      }

      assert.equal(
        manifestFetchCount,
        1,
        'expected manifest to be fetched once and cached in Worker memory',
      );
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
      if (originalCaches === undefined) {
        delete globalObj.caches;
      } else {
        globalObj.caches = originalCaches;
      }
    }
  });

  it('does not inject CommunityPage modulepreload tags on /admin, /settings, not_found, or crawler requests', async () => {
    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
      caches?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    globalObj.HTMLRewriter = MockHTMLRewriter;
    globalObj.caches = undefined;

    let manifestFetchCount = 0;
    const mockAssets = {
      async fetch(input: Request | string) {
        const req = typeof input === 'string' ? new Request(input) : input;
        const url = new URL(req.url);
        if (url.pathname === PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH) {
          manifestFetchCount += 1;
          return new Response(
            JSON.stringify({
              community: [
                '/assets/CommunityPage-abc123.js',
                '/assets/routes-def456.js',
              ],
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            },
          );
        }
        return new Response(BASE_INDEX_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      },
    } as unknown as Fetcher;

    const app = new Hono<AppEnv>();
    app.all('*', (c) => handleEdgeSeoRequest(c));
    const db = createMockDb();

    try {
      const isolatedCases: Array<{
        path: string;
        ua: string;
        expectedStatus: number;
      }> = [
        { path: '/admin', ua: BROWSER_UA, expectedStatus: 200 },
        { path: '/settings', ua: BROWSER_UA, expectedStatus: 200 },
        { path: '/settings/security', ua: BROWSER_UA, expectedStatus: 200 },
        { path: '/unknown-route-404', ua: BROWSER_UA, expectedStatus: 404 },
        { path: '/', ua: CRAWLER_UA, expectedStatus: 200 },
        { path: '/topics', ua: CRAWLER_UA, expectedStatus: 200 },
      ];

      for (const testCase of isolatedCases) {
        const res = await app.fetch(
          new Request(`https://community.example.com${testCase.path}`, {
            headers: { 'User-Agent': testCase.ua },
          }),
          { DB: db, ASSETS: mockAssets } as never,
        );
        assert.equal(res.status, testCase.expectedStatus);
        const html = await res.text();
        assert.equal(
          html.includes('CommunityPage-'),
          false,
          `must not inject CommunityPage preload for ${testCase.path} (${testCase.ua})`,
        );
      }

      assert.equal(
        manifestFetchCount,
        0,
        'isolated routes and crawlers must not fetch preload manifest',
      );
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
      if (originalCaches === undefined) {
        delete globalObj.caches;
      } else {
        globalObj.caches = originalCaches;
      }
    }
  });

  it('degrades silently to valid HTTP 200 SEO HTML when manifest asset is missing, non-200, or throws', async () => {
    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
      caches?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    globalObj.HTMLRewriter = MockHTMLRewriter;
    globalObj.caches = undefined;

    const app = new Hono<AppEnv>();
    app.all('*', (c) => handleEdgeSeoRequest(c));
    const db = createMockDb();

    const failureModes: Array<'404' | '500' | 'throw' | 'invalid-json'> = [
      '404',
      '500',
      'throw',
      'invalid-json',
    ];

    try {
      for (const mode of failureModes) {
        resetPublicRoutePreloadCache();
        const mockAssets = {
          async fetch(input: Request | string) {
            const req = typeof input === 'string' ? new Request(input) : input;
            const url = new URL(req.url);
            if (url.pathname === PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH) {
              if (mode === '404') {
                return new Response('Not Found', { status: 404 });
              }
              if (mode === '500') {
                return new Response('Internal Error', { status: 500 });
              }
              if (mode === 'throw') {
                throw new Error('ASSETS fetch boom');
              }
              return new Response('<html>not json</html>', {
                status: 200,
                headers: { 'Content-Type': 'text/html' },
              });
            }
            return new Response(BASE_INDEX_HTML, {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            });
          },
        } as unknown as Fetcher;

        const res = await app.fetch(
          new Request('https://community.example.com/', {
            headers: { 'User-Agent': BROWSER_UA },
          }),
          { DB: db, ASSETS: mockAssets } as never,
        );
        assert.equal(res.status, 200, `expected HTTP 200 on manifest ${mode}`);
        const html = await res.text();
        assert.ok(html.includes('<meta name="description"'));
        assert.equal(html.includes('CommunityPage-'), false);
      }
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
      if (originalCaches === undefined) {
        delete globalObj.caches;
      } else {
        globalObj.caches = originalCaches;
      }
    }
  });

  it('enforces same-origin /assets/*.js whitelist, deduplication, and upper bound in applySeoRewriter', async () => {
    const globalObj = globalThis as unknown as { HTMLRewriter?: unknown };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    globalObj.HTMLRewriter = MockHTMLRewriter;

    const doc: SeoDocument = {
      status: 200,
      title: 'dev社区',
      description: '公开社区首页',
      ogSiteName: 'dev社区',
      cacheControl: 'public, max-age=60',
      fallbackHtml: '',
    };

    const overflowList = Array.from(
      { length: MAX_PUBLIC_ROUTE_MODULEPRELOADS + 10 },
      (_, idx) => `/assets/chunk-${idx}.js`,
    );

    try {
      const res = applySeoRewriter(
        new Response(BASE_INDEX_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
        doc,
        'GET',
        {
          modulePreloadHrefs: [
            'https://cdn.evil.com/assets/a.js',
            '/assets/style.css',
            '/assets/chunk-0.js?v=1',
            '/assets/../escape.js',
            ...overflowList,
            '/assets/chunk-0.js',
          ],
        },
      );

      const html = await res.text();
      const injected = extractModulePreloadHrefs(html).filter(
        (href) => href !== '/assets/vendor-react-abc.js',
      );
      assert.equal(MAX_PUBLIC_ROUTE_MODULEPRELOADS, 24);
      assert.equal(injected.length, MAX_PUBLIC_ROUTE_MODULEPRELOADS);
      assert.equal(new Set(injected).size, MAX_PUBLIC_ROUTE_MODULEPRELOADS);
      assert.equal(injected[0], '/assets/chunk-0.js');
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
    }
  });

  it('keeps tightened preload cap at 24 and emits a single vendor-icons modulepreload link', async () => {
    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
      caches?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    globalObj.HTMLRewriter = MockHTMLRewriter;
    globalObj.caches = undefined;

    const manifestEntries = [
      '/assets/CommunityPage-abc123.js',
      '/assets/vendor-icons-icon123.js',
      ...Array.from(
        { length: MAX_PUBLIC_ROUTE_MODULEPRELOADS + 12 },
        (_, idx) => `/assets/shared-${idx}.js`,
      ),
    ];

    const mockAssets = {
      async fetch(input: Request | string) {
        const req = typeof input === 'string' ? new Request(input) : input;
        const url = new URL(req.url);
        if (url.pathname === PUBLIC_ROUTE_PRELOAD_MANIFEST_PATH) {
          return new Response(JSON.stringify({ community: manifestEntries }), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          });
        }
        return new Response(BASE_INDEX_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      },
    } as unknown as Fetcher;

    const app = new Hono<AppEnv>();
    app.all('*', (c) => handleEdgeSeoRequest(c));
    const db = createMockDb();

    try {
      const res = await app.fetch(
        new Request('https://community.example.com/', {
          headers: { 'User-Agent': BROWSER_UA },
        }),
        { DB: db, ASSETS: mockAssets } as never,
      );
      assert.equal(res.status, 200);
      const html = await res.text();
      const injected = extractModulePreloadHrefs(html).filter(
        (href) => href !== '/assets/vendor-react-abc.js',
      );
      assert.equal(MAX_PUBLIC_ROUTE_MODULEPRELOADS, 24);
      assert.equal(injected.length, 24);
      assert.deepEqual(
        injected.filter((href) => href.startsWith('/assets/vendor-icons-')),
        ['/assets/vendor-icons-icon123.js'],
      );
      assert.ok(
        html.includes(
          '<link rel="modulepreload" crossorigin href="/assets/vendor-icons-icon123.js" />',
        ),
      );
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
      if (originalCaches === undefined) {
        delete globalObj.caches;
      } else {
        globalObj.caches = originalCaches;
      }
    }
  });
});
