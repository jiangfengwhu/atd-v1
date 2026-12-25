import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Fetcher,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import {
  buildEdgeSeoCacheKey,
  buildHeadTagsHtml,
  buildStarterPackSeoDocument,
  classifySeoRoute,
  handleEdgeSeoRequest,
} from '../src/lib/edge-seo';
import type { AppEnv } from '../src/types';

function createMockStarterPackDb(options: {
  siteName?: string;
  pack: {
    id: string;
    owner_id: string;
    title: string;
    description: string;
    created_at: string;
    updated_at: string;
    creator_nickname: string;
    creator_avatar_url: string;
  } | null;
  membersCount?: number;
  previewMembers?: Array<{ id: string; nickname: string; bio: string }>;
}): D1Database {
  function runQuery(sql: string): unknown[] {
    if (sql.includes('FROM admin_config')) {
      return [{ site_name: options.siteName ?? 'dev社区' }];
    }
    if (sql.includes('FROM starter_packs sp')) {
      return options.pack ? [options.pack] : [];
    }
    if (sql.includes('COUNT(*) AS cnt')) {
      return [{ cnt: options.membersCount ?? 0 }];
    }
    if (sql.includes('FROM starter_pack_members spm')) {
      return options.previewMembers ?? [];
    }
    return [];
  }

  function makeStmt(sql: string): D1PreparedStatement {
    const stmt = {
      __sql: sql,
      bind: () => stmt,
      first: async <T = unknown>() => (runQuery(sql)[0] ?? null) as T | null,
      all: async <T = unknown>() =>
        ({
          results: runQuery(sql) as T[],
          success: true,
          meta: {},
        }) as unknown as D1Result<T>,
      run: async () => ({ success: true, meta: {} }) as unknown as D1Result,
      raw: async () => [],
    };
    return stmt as unknown as D1PreparedStatement;
  }

  return {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: D1PreparedStatement[]) =>
      stmts.map((s) => {
        const sql = (s as unknown as { __sql: string }).__sql;
        return {
          results: runQuery(sql),
          success: true,
          meta: {},
        } as unknown as D1Result;
      }),
  } as unknown as D1Database;
}

describe('Starter Packs Edge SEO (/starter-packs/:id)', () => {
  it('classifies /starter-packs/:id routes and builds cache keys', () => {
    assert.deepEqual(classifySeoRoute('/starter-packs/pack-123'), {
      kind: 'starter_pack',
      id: 'pack-123',
    });
    assert.deepEqual(classifySeoRoute('/starter-packs/pack-123/'), {
      kind: 'starter_pack',
      id: 'pack-123',
    });
    assert.deepEqual(classifySeoRoute('/starter-packs/'), {
      kind: 'not_found',
    });
    assert.deepEqual(classifySeoRoute('/starter-packs/a/b'), {
      kind: 'not_found',
    });

    const key = buildEdgeSeoCacheKey(
      new URL('https://example.com/starter-packs/pack-123?utm_source=x'),
      { kind: 'starter_pack', id: 'pack-123' },
      'crawler',
    );
    assert.ok(key);
    assert.equal(
      key.url,
      'https://example.com/starter-packs/pack-123?__seo_visitor=crawler',
    );
  });

  it('builds 200 SEO document with dynamic title, description, OG tags, JSON-LD, and crawler HTML', async () => {
    const db = createMockStarterPackDb({
      siteName: 'dev社区',
      pack: {
        id: 'pack-indie-dev',
        owner_id: 'user-curator',
        title: '独立开发者精选',
        description: '收录社区活跃的独立产品与开源作者',
        created_at: '2026-12-24T00:00:00.000Z',
        updated_at: '2026-12-24T01:00:00.000Z',
        creator_nickname: '策展人Alice',
        creator_avatar_url: 'https://cdn.example.com/alice.png',
      },
      membersCount: 3,
      previewMembers: [
        { id: 'u1', nickname: '作者一', bio: '专注前端工程化' },
        { id: 'u2', nickname: '作者二', bio: '热爱 Rust 与编译器' },
      ],
    });

    const doc = await buildStarterPackSeoDocument(
      db,
      'https://community.example.com',
      'pack-indie-dev',
      { visitorMode: 'crawler' },
    );

    assert.equal(doc.status, 200);
    assert.equal(doc.title, '独立开发者精选 - 策展人Alice的关注包 - dev社区');
    assert.ok(doc.description.includes('收录社区活跃的独立产品与开源作者'));
    assert.ok(doc.description.includes('共 3 位创作者'));
    assert.equal(
      doc.canonicalUrl,
      'https://community.example.com/starter-packs/pack-indie-dev',
    );
    assert.equal(doc.ogImage, 'https://cdn.example.com/alice.png');
    assert.equal(doc.jsonLd?.['@type'], 'CollectionPage');
    assert.ok(doc.fallbackHtml.includes('data-edge-seo="starter-pack"'));
    assert.ok(doc.fallbackHtml.includes('作者一'));

    const headHtml = buildHeadTagsHtml(doc);
    assert.ok(headHtml.includes('property="og:title"'));
    assert.ok(headHtml.includes('property="og:description"'));
    assert.ok(
      headHtml.includes('独立开发者精选 - 策展人Alice的关注包 - dev社区'),
    );
  });

  it('returns 404 with no-store when starter pack does not exist', async () => {
    const db = createMockStarterPackDb({
      siteName: 'dev社区',
      pack: null,
    });

    const doc = await buildStarterPackSeoDocument(
      db,
      'https://community.example.com',
      'missing-pack',
      { visitorMode: 'crawler' },
    );

    assert.equal(doc.status, 404);
    assert.equal(doc.cacheControl, 'no-store');
    assert.ok(doc.title.includes('关注包不存在'));
  });

  it('rewrites HTML via handleEdgeSeoRequest with 200 for existing pack and 404 for missing pack', async () => {
    const baseHtml =
      '<!doctype html><html><head><title>Default</title></head><body><div id="root"></div></body></html>';
    const assets: Fetcher = {
      fetch: async () =>
        new Response(baseHtml, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    } as unknown as Fetcher;

    const globalObj = globalThis as unknown as { HTMLRewriter?: unknown };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    class MockHTMLRewriter {
      private headAppends: string[] = [];
      on(selector: string, handler: { element?: (el: unknown) => void }) {
        if (selector === 'head' && handler.element) {
          handler.element({
            append: (html: string) => {
              this.headAppends.push(html);
            },
          });
        }
        return this;
      }
      transform(response: Response): Response {
        const injected = baseHtml.replace(
          '</head>',
          `${this.headAppends.join('')}</head>`,
        );
        return new Response(injected, {
          status: response.status,
          headers: response.headers,
        });
      }
    }
    globalObj.HTMLRewriter = MockHTMLRewriter;

    try {
      const app = new Hono<AppEnv>();
      app.all('*', (c) => handleEdgeSeoRequest(c));

      const existingDb = createMockStarterPackDb({
        pack: {
          id: 'pack-og-test',
          owner_id: 'u-owner',
          title: 'AI 工程关注包',
          description: '每日分享 LLM 与 Agent 实战经验',
          created_at: '2026-12-24T00:00:00.000Z',
          updated_at: '2026-12-24T01:00:00.000Z',
          creator_nickname: 'Bob',
          creator_avatar_url: '',
        },
        membersCount: 5,
      });

      const res200 = await app.fetch(
        new Request(
          'https://community.example.com/starter-packs/pack-og-test',
          {
            headers: { 'User-Agent': 'Twitterbot/1.0' },
          },
        ),
        { DB: existingDb, ASSETS: assets } as AppEnv['Bindings'],
      );
      assert.equal(res200.status, 200);
      const html200 = await res200.text();
      assert.ok(html200.includes('AI 工程关注包 - Bob的关注包 - dev社区'));
      assert.ok(html200.includes('property="og:title"'));
      assert.ok(html200.includes('property="og:description"'));

      const missingDb = createMockStarterPackDb({ pack: null });
      const res404 = await app.fetch(
        new Request(
          'https://community.example.com/starter-packs/not-found-id',
          {
            headers: { 'User-Agent': 'Twitterbot/1.0' },
          },
        ),
        { DB: missingDb, ASSETS: assets } as AppEnv['Bindings'],
      );
      assert.equal(res404.status, 404);
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
    }
  });
});
