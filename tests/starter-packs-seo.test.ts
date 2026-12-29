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
  buildCuratedListSeoDocument,
  buildEdgeSeoCacheKey,
  buildHeadTagsHtml,
  buildHomeSeoDocument,
  buildStarterPackSeoDocument,
  buildStarterPacksIndexSeoDocument,
  buildUserSeoDocument,
  classifySeoRoute,
  handleEdgeSeoRequest,
} from '../src/lib/edge-seo';
import { seoRoutes } from '../src/routes/seo';
import type { AppEnv } from '../src/types';

function createMockStarterPackDb(options: {
  siteName?: string;
  pack?: {
    id: string;
    owner_id: string;
    title: string;
    description: string;
    created_at: string;
    updated_at: string;
    creator_nickname: string;
    creator_avatar_url: string;
    creator_is_private?: number;
    creator_is_official?: number;
  } | null;
  membersCount?: number;
  previewMembers?: Array<{ id: string; nickname: string; bio: string }>;
  indexTotal?: number;
  indexPacks?: Array<{
    id: string;
    owner_id: string;
    title: string;
    description: string;
    created_at: string;
    updated_at: string;
    creator_nickname: string;
    creator_avatar_url: string;
    members_count: number;
  }>;
  user?: {
    id: string;
    nickname: string;
    bio: string;
    avatar_url: string;
    website: string;
    posts_count: number;
    followers_count: number;
    following_count: number;
    created_at: string;
    updated_at: string;
    is_private: number;
    status: string;
  } | null;
  userStarterPacks?: Array<{
    id: string;
    title: string;
    description: string;
    members_count: number;
    updated_at: string;
  }>;
}): D1Database {
  function runQuery(sql: string): unknown[] {
    if (sql.includes('FROM admin_config')) {
      return [{ site_name: options.siteName ?? 'dev社区' }];
    }
    if (
      sql.includes('COUNT(*) AS cnt') &&
      sql.includes('FROM starter_packs sp')
    ) {
      return [{ cnt: options.indexTotal ?? options.indexPacks?.length ?? 0 }];
    }
    if (
      sql.includes('FROM starter_packs sp') &&
      sql.includes('sp.owner_id = ?') &&
      sql.includes('members_count')
    ) {
      return options.userStarterPacks ?? [];
    }
    if (
      sql.includes('FROM starter_packs sp') &&
      sql.includes('members_count')
    ) {
      return options.indexPacks ?? [];
    }
    if (sql.includes('FROM starter_packs sp')) {
      if (!options.pack) return [];
      return [
        {
          creator_is_private: 0,
          ...options.pack,
        },
      ];
    }
    if (sql.includes('COUNT(*) AS cnt')) {
      return [{ cnt: options.membersCount ?? 0 }];
    }
    if (sql.includes('FROM starter_pack_members spm')) {
      return options.previewMembers ?? [];
    }
    if (sql.includes('FROM users u') && sql.includes('WHERE u.id = ?')) {
      return options.user ? [options.user] : [];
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

describe('Starter Packs Edge SEO (/starter-packs & /starter-packs/:id)', () => {
  it('classifies /starter-packs and /starter-packs/:id routes and builds cache keys', () => {
    assert.deepEqual(classifySeoRoute('/starter-packs'), {
      kind: 'starter_packs_index',
    });
    assert.deepEqual(classifySeoRoute('/starter-packs/'), {
      kind: 'starter_packs_index',
    });
    assert.deepEqual(classifySeoRoute('/starter-packs/pack-123'), {
      kind: 'starter_pack',
      id: 'pack-123',
    });
    assert.deepEqual(classifySeoRoute('/starter-packs/pack-123/'), {
      kind: 'starter_pack',
      id: 'pack-123',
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

    const indexKeyP1 = buildEdgeSeoCacheKey(
      new URL('https://example.com/starter-packs?page=1&utm_source=x'),
      { kind: 'starter_packs_index' },
      'browser',
    );
    assert.ok(indexKeyP1);
    assert.equal(
      indexKeyP1.url,
      'https://example.com/starter-packs?__seo_visitor=browser',
    );

    const indexKeyP2 = buildEdgeSeoCacheKey(
      new URL('https://example.com/starter-packs?page=2'),
      { kind: 'starter_packs_index' },
      'crawler',
    );
    assert.ok(indexKeyP2);
    assert.equal(
      indexKeyP2.url,
      'https://example.com/starter-packs?page=2&__seo_visitor=crawler',
    );

    const indexKeyFiltered = buildEdgeSeoCacheKey(
      new URL('https://example.com/starter-packs?q=rust'),
      { kind: 'starter_packs_index' },
      'crawler',
    );
    assert.ok(indexKeyFiltered);
    assert.equal(
      indexKeyFiltered.url,
      'https://example.com/starter-packs?__filtered=1&__seo_visitor=crawler',
    );
  });

  it('builds 200 SEO document with ItemList, BreadcrumbList, OG tags, and crawler HTML', async () => {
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
        creator_is_private: 0,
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
    assert.equal(doc.robots, 'index, follow, max-image-preview:large');
    assert.equal(doc.title, '独立开发者精选 - 策展人Alice的关注包 - dev社区');
    assert.ok(doc.description.includes('收录社区活跃的独立产品与开源作者'));
    assert.ok(doc.description.includes('共 3 位创作者'));
    assert.equal(
      doc.canonicalUrl,
      'https://community.example.com/starter-packs/pack-indie-dev',
    );
    assert.equal(doc.ogImage, 'https://cdn.example.com/alice.png');
    assert.equal(doc.jsonLd?.['@type'], 'CollectionPage');
    const mainEntity = doc.jsonLd?.mainEntity as {
      '@type': string;
      numberOfItems: number;
      itemListElement: Array<{
        '@type': string;
        position: number;
        name: string;
        url: string;
      }>;
    };
    assert.equal(mainEntity['@type'], 'ItemList');
    assert.equal(mainEntity.numberOfItems, 3);
    assert.equal(mainEntity.itemListElement.length, 2);
    assert.equal(mainEntity.itemListElement[0].position, 1);
    assert.equal(mainEntity.itemListElement[0].name, '作者一');
    assert.equal(
      mainEntity.itemListElement[0].url,
      'https://community.example.com/users/u1',
    );
    assert.ok(
      doc.extraJsonLd?.some((item) => item['@type'] === 'BreadcrumbList'),
      'expected BreadcrumbList in extraJsonLd',
    );
    assert.ok(doc.fallbackHtml.includes('data-edge-seo="starter-pack"'));
    assert.ok(doc.fallbackHtml.includes('aria-label="面包屑"'));
    assert.ok(doc.fallbackHtml.includes('href="/starter-packs"'));
    assert.ok(doc.fallbackHtml.includes('作者一'));

    const headHtml = buildHeadTagsHtml(doc);
    assert.ok(headHtml.includes('property="og:title"'));
    assert.ok(headHtml.includes('property="og:description"'));
    assert.ok(headHtml.includes('BreadcrumbList'));
    assert.ok(
      headHtml.includes('独立开发者精选 - 策展人Alice的关注包 - dev社区'),
    );
  });

  it('sets noindex, follow on 0-member pack and private-creator pack', async () => {
    const emptyPackDb = createMockStarterPackDb({
      pack: {
        id: 'pack-empty',
        owner_id: 'u1',
        title: '空关注包',
        description: '',
        created_at: '2026-12-24T00:00:00.000Z',
        updated_at: '2026-12-24T00:00:00.000Z',
        creator_nickname: 'Alice',
        creator_avatar_url: '',
        creator_is_private: 0,
      },
      membersCount: 0,
      previewMembers: [],
    });
    const emptyDoc = await buildStarterPackSeoDocument(
      emptyPackDb,
      'https://community.example.com',
      'pack-empty',
      { visitorMode: 'crawler' },
    );
    assert.equal(emptyDoc.status, 200);
    assert.equal(emptyDoc.robots, 'noindex, follow');

    const privateCreatorDb = createMockStarterPackDb({
      pack: {
        id: 'pack-private-owner',
        owner_id: 'u-priv',
        title: '私密作者关注包',
        description: '简介',
        created_at: '2026-12-24T00:00:00.000Z',
        updated_at: '2026-12-24T00:00:00.000Z',
        creator_nickname: 'PrivateUser',
        creator_avatar_url: '',
        creator_is_private: 1,
      },
      membersCount: 4,
      previewMembers: [{ id: 'u2', nickname: '成员A', bio: '' }],
    });
    const privateDoc = await buildStarterPackSeoDocument(
      privateCreatorDb,
      'https://community.example.com',
      'pack-private-owner',
      { visitorMode: 'crawler' },
    );
    assert.equal(privateDoc.status, 200);
    assert.equal(privateDoc.robots, 'noindex, follow');
  });

  it('builds /starter-packs directory SEO document with pagination, JSON-LD, and noindex governance', async () => {
    const db = createMockStarterPackDb({
      siteName: 'dev社区',
      indexTotal: 30,
      indexPacks: [
        {
          id: 'pack-1',
          owner_id: 'u1',
          title: 'AI 工程精选',
          description: '一线 AI 工程师列表',
          created_at: '2026-12-24T00:00:00.000Z',
          updated_at: '2026-12-24T01:00:00.000Z',
          creator_nickname: '策展人A',
          creator_avatar_url: '',
          members_count: 8,
        },
      ],
    });

    const p1 = await buildStarterPacksIndexSeoDocument(
      db,
      'https://community.example.com',
      new URLSearchParams('page=1'),
      { visitorMode: 'crawler' },
    );
    assert.equal(p1.status, 200);
    assert.equal(p1.robots, undefined);
    assert.equal(p1.title, '推荐关注包目录 - dev社区');
    assert.equal(
      p1.canonicalUrl,
      'https://community.example.com/starter-packs',
    );
    assert.equal(p1.prevUrl, undefined);
    assert.equal(
      p1.nextUrl,
      'https://community.example.com/starter-packs?page=2',
    );
    assert.equal(p1.jsonLd?.['@type'], 'CollectionPage');
    assert.ok(p1.extraJsonLd?.some((d) => d['@type'] === 'BreadcrumbList'));
    assert.ok(p1.fallbackHtml.includes('href="/starter-packs/pack-1"'));

    const p2 = await buildStarterPacksIndexSeoDocument(
      db,
      'https://community.example.com',
      new URLSearchParams('page=2'),
      { visitorMode: 'crawler' },
    );
    assert.equal(p2.title, '推荐关注包目录 - 第 2 页 - dev社区');
    assert.equal(
      p2.canonicalUrl,
      'https://community.example.com/starter-packs?page=2',
    );
    assert.equal(p2.prevUrl, 'https://community.example.com/starter-packs');
    assert.equal(p2.nextUrl, undefined);

    const outOfRange = await buildStarterPacksIndexSeoDocument(
      db,
      'https://community.example.com',
      new URLSearchParams('page=9'),
      { visitorMode: 'crawler' },
    );
    assert.equal(outOfRange.robots, 'noindex, follow');
    assert.equal(
      outOfRange.canonicalUrl,
      'https://community.example.com/starter-packs',
    );

    const filtered = await buildStarterPacksIndexSeoDocument(
      db,
      'https://community.example.com',
      new URLSearchParams('q=rust'),
      { visitorMode: 'crawler' },
    );
    assert.equal(filtered.robots, 'noindex, follow');

    const emptyDb = createMockStarterPackDb({ indexTotal: 0, indexPacks: [] });
    const emptyDoc = await buildStarterPacksIndexSeoDocument(
      emptyDb,
      'https://community.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(emptyDoc.robots, 'noindex, follow');
  });

  it('cross-links public creator starter packs in buildUserSeoDocument crawler HTML and omits for private creators', async () => {
    const publicDb = createMockStarterPackDb({
      user: {
        id: 'u-pub',
        nickname: '公开策展人',
        bio: '热爱开源',
        avatar_url: '',
        website: '',
        posts_count: 3,
        followers_count: 10,
        following_count: 5,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-24T00:00:00.000Z',
        is_private: 0,
        status: 'active',
      },
      userStarterPacks: [
        {
          id: 'pack-pub-1',
          title: '前端工程化清单',
          description: '精选前端作者',
          members_count: 6,
          updated_at: '2026-12-24T01:00:00.000Z',
        },
      ],
    });

    const pubUserDoc = await buildUserSeoDocument(
      publicDb,
      'https://community.example.com',
      'u-pub',
      { visitorMode: 'crawler' },
    );
    assert.equal(pubUserDoc.status, 200);
    assert.ok(pubUserDoc.fallbackHtml.includes('aria-label="推荐关注包"'));
    assert.ok(
      pubUserDoc.fallbackHtml.includes('href="/starter-packs/pack-pub-1"'),
    );
    assert.ok(pubUserDoc.fallbackHtml.includes('前端工程化清单'));

    const privateDb = createMockStarterPackDb({
      user: {
        id: 'u-priv',
        nickname: '私密策展人',
        bio: '',
        avatar_url: '',
        website: '',
        posts_count: 3,
        followers_count: 10,
        following_count: 5,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-24T00:00:00.000Z',
        is_private: 1,
        status: 'active',
      },
      userStarterPacks: [
        {
          id: 'pack-priv-1',
          title: '私密作者关注包',
          description: '',
          members_count: 2,
          updated_at: '2026-12-24T01:00:00.000Z',
        },
      ],
    });

    const privUserDoc = await buildUserSeoDocument(
      privateDb,
      'https://community.example.com',
      'u-priv',
      { visitorMode: 'crawler' },
    );
    assert.ok(!privUserDoc.fallbackHtml.includes('aria-label="推荐关注包"'));
    assert.ok(!privUserDoc.fallbackHtml.includes('/starter-packs/pack-priv-1'));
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

  it('includes /starter-packs link in home page crawler fallback HTML header', async () => {
    const db = createMockStarterPackDb({ siteName: 'dev社区' });
    const homeDoc = await buildHomeSeoDocument(
      db,
      'https://community.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );

    assert.equal(homeDoc.status, 200);
    assert.ok(homeDoc.fallbackHtml.includes('href="/topics"'));
    assert.ok(homeDoc.fallbackHtml.includes('href="/starter-packs"'));
    assert.ok(homeDoc.fallbackHtml.includes('href="/rss.xml"'));
  });
});

describe('Starter Packs Edge SEO & Sitemap EXPLAIN QUERY PLAN regressions (local D1)', () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy>> | null = null;
  let db: D1Database;
  const runPrefix = `sp_seo_eqp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  function createBatchCapturingDb(rawDb: D1Database): {
    db: D1Database;
    queries: Array<{ sql: string; params: unknown[]; rowsRead: number }>;
  } {
    const queries: Array<{ sql: string; params: unknown[]; rowsRead: number }> =
      [];

    function wrapStmt(
      stmt: D1PreparedStatement,
      sql: string,
      params: unknown[] = [],
    ): D1PreparedStatement {
      return new Proxy(stmt, {
        get(target, prop, receiver) {
          if (prop === '__rawStmt') return target;
          if (prop === '__sql') return sql;
          if (prop === '__params') return params;
          if (prop === 'bind') {
            return (...values: unknown[]) =>
              wrapStmt(target.bind(...values), sql, values);
          }
          if (prop === 'all') {
            return async <T = unknown>() => {
              const res = await target.all<T>();
              queries.push({
                sql,
                params,
                rowsRead: Number(res.meta?.rows_read ?? 0),
              });
              return res;
            };
          }
          if (prop === 'first') {
            return async <T = unknown>(colName?: string) => {
              const res =
                colName !== undefined
                  ? await target.first<T>(colName)
                  : await target.first<T>();
              queries.push({ sql, params, rowsRead: 0 });
              return res;
            };
          }
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    }

    const wrapped = new Proxy(rawDb, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (sql: string) => wrapStmt(target.prepare(sql), sql, []);
        }
        if (prop === 'batch') {
          return async <T = unknown>(
            statements: D1PreparedStatement[],
          ): Promise<D1Result<T>[]> => {
            const meta = statements.map((s) => {
              const ws = s as unknown as {
                __rawStmt?: D1PreparedStatement;
                __sql?: string;
                __params?: unknown[];
              };
              return {
                raw: ws.__rawStmt ?? s,
                sql: ws.__sql ?? '',
                params: ws.__params ?? [],
              };
            });
            const results = await target.batch<T>(meta.map((m) => m.raw));
            for (let i = 0; i < meta.length; i += 1) {
              queries.push({
                sql: meta[i].sql,
                params: meta[i].params,
                rowsRead: Number(results[i]?.meta?.rows_read ?? 0),
              });
            }
            return results;
          };
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    return { db: wrapped, queries };
  }

  async function explainQueryPlan(
    sql: string,
    params: unknown[],
  ): Promise<string> {
    const res = await db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind(...params)
      .all<{ detail: string }>();
    return (res.results ?? []).map((r) => String(r.detail)).join(' | ');
  }

  before(async () => {
    proxy = await getPlatformProxy({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
      persist: { path: path.resolve(process.cwd(), '.wrangler/state/v3') },
    });
    db = (proxy.env as { DB: D1Database }).DB;

    const now = new Date(Date.now() + 9_000_000).toISOString();
    const ownerId = `${runPrefix}_owner`;
    const memberId = `${runPrefix}_member`;
    const packId = `${runPrefix}_pack`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, 'active', 0, ?, ?)`,
        )
        .bind(
          ownerId,
          `${ownerId}@example.com`,
          'SEO测试作者',
          'seo测试作者',
          `seed-${ownerId}`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO users (id, email, nickname, nickname_lower, avatar_seed, is_private, status, followers_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, 'active', 0, ?, ?)`,
        )
        .bind(
          memberId,
          `${memberId}@example.com`,
          'SEO测试成员',
          'seo测试成员',
          `seed-${memberId}`,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT INTO starter_packs (id, owner_id, title, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(packId, ownerId, 'SEO索引测试关注包', 'desc', now, now),
      db
        .prepare(
          `INSERT INTO starter_pack_members (pack_id, member_user_id, added_at)
           VALUES (?, ?, ?)`,
        )
        .bind(packId, memberId, now),
    ]);
  });

  after(async () => {
    try {
      if (db) {
        await db.batch([
          db
            .prepare('DELETE FROM starter_pack_members WHERE pack_id LIKE ?')
            .bind(`${runPrefix}_%`),
          db
            .prepare('DELETE FROM starter_packs WHERE id LIKE ?')
            .bind(`${runPrefix}_%`),
          db
            .prepare('DELETE FROM users WHERE id LIKE ?')
            .bind(`${runPrefix}_%`),
        ]);
      }
    } finally {
      if (proxy) {
        await proxy.dispose();
        proxy = null;
      }
    }
  });

  it('Edge SEO directory (/starter-packs) uses idx_starter_packs_updated_created_id with CROSS JOIN users and zero temp B-tree', async () => {
    const capture = createBatchCapturingDb(db);
    const doc = await buildStarterPacksIndexSeoDocument(
      capture.db,
      'https://community.example.com',
      new URLSearchParams('page=1'),
      { visitorMode: 'crawler' },
    );

    assert.equal(doc.status, 200);
    assert.ok(doc.fallbackHtml.includes(`${runPrefix}_pack`));

    const countQuery = capture.queries.find(
      (q) =>
        q.sql.includes('COUNT(*) AS cnt') &&
        q.sql.includes('FROM starter_packs sp'),
    );
    const listQuery = capture.queries.find(
      (q) =>
        q.sql.includes('FROM starter_packs sp') &&
        q.sql.includes(
          'ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC',
        ),
    );
    assert.ok(countQuery, 'Expected Edge SEO count query to be captured');
    assert.ok(listQuery, 'Expected Edge SEO list query to be captured');
    assert.ok(
      countQuery.sql.includes('CROSS JOIN users u ON u.id = sp.owner_id'),
    );
    assert.ok(
      listQuery.sql.includes('CROSS JOIN users u ON u.id = sp.owner_id'),
    );

    const listPlan = await explainQueryPlan(listQuery.sql, listQuery.params);
    assert.ok(
      listPlan.includes(
        'SCAN sp USING INDEX idx_starter_packs_updated_created_id',
      ),
      `Expected Edge SEO list EQP to scan idx_starter_packs_updated_created_id, got: ${listPlan}`,
    );
    assert.ok(
      listPlan.includes('SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)'),
      `Expected Edge SEO list EQP to search u by PK, got: ${listPlan}`,
    );
    assert.ok(
      !listPlan.includes('idx_users_status'),
      `Expected Edge SEO list EQP not to use idx_users_status, got: ${listPlan}`,
    );
    assert.ok(
      !listPlan.includes('USE TEMP B-TREE FOR ORDER BY'),
      `Expected Edge SEO list EQP not to use temp B-tree for ORDER BY, got: ${listPlan}`,
    );

    const countPlan = await explainQueryPlan(countQuery.sql, countQuery.params);
    assert.ok(
      countPlan.includes(
        'SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)',
      ),
      `Expected Edge SEO count EQP to search u by PK, got: ${countPlan}`,
    );
    assert.ok(
      !countPlan.includes('idx_users_status'),
      `Expected Edge SEO count EQP not to use idx_users_status, got: ${countPlan}`,
    );
  });

  it('Sitemap starter-packs shard (/sitemap-starter-packs-1.xml) uses idx_starter_packs_updated_created_id with CROSS JOIN users and zero temp B-tree', async () => {
    const app = new Hono<AppEnv>();
    app.route('/', seoRoutes);

    const capture = createBatchCapturingDb(db);
    const res = await app.fetch(
      new Request('https://community.example.com/sitemap-starter-packs-1.xml'),
      { DB: capture.db } as AppEnv['Bindings'],
    );
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.ok(
      xml.includes(`/starter-packs/${runPrefix}_pack`),
      'Expected sitemap shard XML to include seeded starter pack',
    );

    const shardQuery = capture.queries.find(
      (q) =>
        q.sql.includes('FROM starter_packs sp') &&
        q.sql.includes(
          'ORDER BY sp.updated_at DESC, sp.created_at DESC, sp.id DESC',
        ),
    );
    assert.ok(shardQuery, 'Expected sitemap shard query to be captured');
    assert.ok(
      shardQuery.sql.includes('CROSS JOIN users u ON u.id = sp.owner_id'),
    );

    const shardPlan = await explainQueryPlan(shardQuery.sql, shardQuery.params);
    assert.ok(
      shardPlan.includes(
        'SCAN sp USING INDEX idx_starter_packs_updated_created_id',
      ),
      `Expected sitemap shard EQP to scan idx_starter_packs_updated_created_id, got: ${shardPlan}`,
    );
    assert.ok(
      shardPlan.includes(
        'SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)',
      ),
      `Expected sitemap shard EQP to search u by PK, got: ${shardPlan}`,
    );
    assert.ok(
      !shardPlan.includes('idx_users_status'),
      `Expected sitemap shard EQP not to use idx_users_status, got: ${shardPlan}`,
    );
    assert.ok(
      !shardPlan.includes('USE TEMP B-TREE FOR ORDER BY'),
      `Expected sitemap shard EQP not to use temp B-tree for ORDER BY, got: ${shardPlan}`,
    );

    // Out-of-range sitemap shard should still return 404
    const res404 = await app.fetch(
      new Request(
        'https://community.example.com/sitemap-starter-packs-9999.xml',
      ),
      { DB: db } as AppEnv['Bindings'],
    );
    assert.equal(res404.status, 404);
  });
});

describe('CollectionPage JSON-LD official Organization author type (starter packs & curated lists)', () => {
  it('outputs author.@type = Organization for official starter pack creators and falls back to Person otherwise', async () => {
    const capturedSqls: string[] = [];
    const baseDb = createMockStarterPackDb({
      siteName: 'dev社区',
      pack: {
        id: 'pack-official',
        owner_id: 'org-1',
        title: '官方精选开发者',
        description: '官方团队整理的推荐关注包',
        created_at: '2026-12-24T00:00:00.000Z',
        updated_at: '2026-12-24T01:00:00.000Z',
        creator_nickname: 'dev社区官方',
        creator_avatar_url: 'https://cdn.example.com/official.png',
        creator_is_private: 0,
        creator_is_official: 1,
      },
      membersCount: 1,
      previewMembers: [{ id: 'u1', nickname: '作者一', bio: '开源贡献者' }],
    });
    const spyingDb = {
      prepare: (sql: string) => {
        capturedSqls.push(sql);
        return baseDb.prepare(sql);
      },
      batch: (stmts: D1PreparedStatement[]) => baseDb.batch(stmts),
    } as unknown as D1Database;

    const officialDoc = await buildStarterPackSeoDocument(
      spyingDb,
      'https://community.example.com',
      'pack-official',
      { visitorMode: 'crawler' },
    );

    const packSql = capturedSqls.find((sql) =>
      sql.includes('FROM starter_packs sp'),
    );
    assert.ok(packSql);
    assert.equal(
      packSql.includes('LEFT JOIN official_accounts oa ON oa.user_id = u.id'),
      true,
    );
    assert.equal(packSql.includes('creator_is_official'), true);
    assert.deepEqual(officialDoc.jsonLd?.author, {
      '@type': 'Organization',
      name: 'dev社区官方',
      url: 'https://community.example.com/users/org-1',
    });

    // When mock DB omits creator_is_official, safely fall back to Person
    const legacyDb = createMockStarterPackDb({
      siteName: 'dev社区',
      pack: {
        id: 'pack-person',
        owner_id: 'user-1',
        title: '个人关注包',
        description: '个人整理的关注包',
        created_at: '2026-12-24T00:00:00.000Z',
        updated_at: '2026-12-24T01:00:00.000Z',
        creator_nickname: '普通用户',
        creator_avatar_url: '',
      },
      membersCount: 1,
      previewMembers: [{ id: 'u1', nickname: '作者一', bio: '' }],
    });
    const personDoc = await buildStarterPackSeoDocument(
      legacyDb,
      'https://community.example.com',
      'pack-person',
      { visitorMode: 'crawler' },
    );
    assert.deepEqual(personDoc.jsonLd?.author, {
      '@type': 'Person',
      name: '普通用户',
      url: 'https://community.example.com/users/user-1',
    });
  });

  it('outputs author.@type = Organization for official curated list creators and falls back to Person when omitted', async () => {
    function createCuratedListMockDb(creatorIsOfficial?: number): {
      db: D1Database;
      queries: string[];
    } {
      const queries: string[] = [];
      const runQuery = (sql: string): unknown[] => {
        if (sql.includes('FROM admin_config')) {
          return [{ site_name: 'dev社区' }];
        }
        if (sql.includes('FROM user_lists ul')) {
          return [
            {
              id: 'list-1',
              owner_id: 'org-curator',
              name: '官方前端周刊列表',
              description: '官方精选前端工程师列表',
              visibility: 'public',
              created_at: '2026-12-24T00:00:00.000Z',
              updated_at: '2026-12-25T00:00:00.000Z',
              creator_nickname: 'dev社区编辑部',
              creator_is_private: 0,
              creator_noindex: 0,
              creator_hide_from_logged_out: 0,
              creator_avatar_url: 'https://cdn.example.com/org.png',
              ...(creatorIsOfficial !== undefined
                ? { creator_is_official: creatorIsOfficial }
                : {}),
            },
          ];
        }
        if (sql.includes('COUNT(*) AS cnt')) {
          return [{ cnt: 2 }];
        }
        if (
          sql.includes('FROM user_list_members ulm') &&
          sql.includes('ORDER BY ulm.added_at')
        ) {
          return [{ id: 'm1', nickname: '成员一', bio: '前端工程师' }];
        }
        return [];
      };
      const makeStmt = (sql: string): D1PreparedStatement => {
        const stmt = {
          __sql: sql,
          bind: () => stmt,
          first: async <T = unknown>() =>
            (runQuery(sql)[0] ?? null) as T | null,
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
      };
      const db = {
        prepare: (sql: string) => {
          queries.push(sql);
          return makeStmt(sql);
        },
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
      return { db, queries };
    }

    const officialMock = createCuratedListMockDb(1);
    const officialDoc = await buildCuratedListSeoDocument(
      officialMock.db,
      'https://community.example.com',
      'list-1',
      { visitorMode: 'crawler' },
    );

    const listSql = officialMock.queries.find((sql) =>
      sql.includes('FROM user_lists ul'),
    );
    assert.ok(listSql);
    assert.equal(
      listSql.includes('LEFT JOIN official_accounts oa ON oa.user_id = u.id'),
      true,
    );
    assert.equal(listSql.includes('creator_is_official'), true);
    assert.deepEqual(officialDoc.jsonLd?.author, {
      '@type': 'Organization',
      name: 'dev社区编辑部',
      url: 'https://community.example.com/users/org-curator',
    });

    const fallbackMock = createCuratedListMockDb(undefined);
    const fallbackDoc = await buildCuratedListSeoDocument(
      fallbackMock.db,
      'https://community.example.com',
      'list-1',
      { visitorMode: 'crawler' },
    );
    assert.deepEqual(fallbackDoc.jsonLd?.author, {
      '@type': 'Person',
      name: 'dev社区编辑部',
      url: 'https://community.example.com/users/org-curator',
    });
  });
});
