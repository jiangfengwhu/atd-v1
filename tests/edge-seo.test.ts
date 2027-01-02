import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  Fetcher,
} from '@cloudflare/workers-types';
import { Hono } from 'hono';
import { FEED_PAGE_SIZE } from '../shared/feed';
import { extractPostHeadline as sharedExtractPostHeadline } from '../shared/post-headline';
import {
  appendVaryHeader,
  applySeoRewriter,
  buildCuratedListSeoDocument,
  buildEdgeSeoCacheKey,
  buildEdgeSeoCacheResponse,
  buildHeadTagsHtml,
  buildHomeSeoDocument,
  buildPostSeoDocument,
  buildTopicSeoDocument,
  buildTopicSeoUrl,
  buildTopicsIndexSeoDocument,
  buildTopicsIndexSeoUrl,
  buildUserRssFeedLink,
  buildUserRssUrl,
  buildUserSeoDocument,
  buildUserSeoUrl,
  classifySeoRoute,
  DEFAULT_INDEX_ROBOTS,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  escapeHtml,
  extractCitationUrlsFromContent,
  extractPostHeadline,
  HOME_SEO_PAGE_SIZE,
  handleEdgeSeoRequest,
  hasNonIndexableFeedQuery,
  hasNonIndexableTopicsIndexQuery,
  hasNonIndexableUserQuery,
  isCrawlerUserAgent,
  isRasterOgImageUrl,
  isStaticAssetPath,
  MIN_INDEXABLE_TOPIC_POSTS,
  PROTECTED_MEDIA_INDEX_ROBOTS,
  parseHomeSeoQuery,
  parseTopicsIndexSeoPage,
  parseUserSeoPage,
  renderParagraphsHtml,
  renderTagsHtml,
  resolveCanonicalTopicRedirectUrl,
  resolveLegacyHomeTagRedirectUrl,
  resolveMinIndexableTopicPosts,
  resolvePublicImageUrl,
  resolvePublicPostImages,
  type SeoDocument,
  sanitizeVaryHeaderForEdgeCache,
  serializeJsonLd,
  TOPICS_INDEX_SEO_PAGE_SIZE,
  USER_SEO_PAGE_SIZE,
} from '../src/lib/edge-seo';
import type { AppEnv } from '../src/types';

interface RecordedStatement {
  sql: string;
  params: unknown[];
}

function createMockHomeDb(options: {
  siteName?: string;
  totalPosts: number;
  posts: Array<{
    id: string;
    author_id: string;
    content: string;
    image_url?: string | null;
    images_json?: string | null;
    tags_json: string;
    likes_count: number;
    comments_count: number;
    created_at: string;
    author_nickname: string;
  }>;
  indexableTags?: string[];
}) {
  const statements: RecordedStatement[] = [];
  let batchCalls = 0;

  const db = {
    prepare(sql: string) {
      const record: RecordedStatement = { sql, params: [] };
      const stmt = {
        bind(...params: unknown[]) {
          record.params = params;
          return stmt;
        },
        async all() {
          statements.push(record);
          if (sql.includes('FROM topic_stats')) {
            const requested = new Set(
              record.params.slice(2).map((value) => String(value)),
            );
            const allowed = options.indexableTags ?? [];
            return {
              results: allowed
                .filter((tag) => requested.has(tag))
                .map((tag) => ({ tag })),
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          return {
            results: [],
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
        _record: record,
      };
      return stmt;
    },
    async batch(batchStmts: Array<{ _record: RecordedStatement }>) {
      batchCalls += 1;
      for (const s of batchStmts) {
        statements.push(s._record);
      }
      return batchStmts.map((s) => {
        const { sql, params } = s._record;
        if (sql.includes('FROM admin_config')) {
          return {
            results: options.siteName ? [{ site_name: options.siteName }] : [],
          };
        }
        if (sql.includes('COUNT(*)')) {
          return {
            results: [{ cnt: options.totalPosts }],
          };
        }
        if (sql.includes('FROM posts p')) {
          const limit = Number(params[0] ?? HOME_SEO_PAGE_SIZE);
          const offset = Number(params[1] ?? 0);
          const isProjectedImageQuery =
            !sql.includes('p.content') && !sql.includes('p.tags_json');
          const projectRows = (
            rows: ReadonlyArray<{
              image_url?: string | null;
              images_json?: string | null;
            }>,
          ) =>
            isProjectedImageQuery
              ? rows.map((row) => ({
                  image_url: row.image_url ?? null,
                  images_json: row.images_json ?? null,
                }))
              : rows;

          if (options.posts.length > HOME_SEO_PAGE_SIZE) {
            return {
              results: projectRows(options.posts.slice(offset, offset + limit)),
            };
          }

          if (offset >= options.totalPosts || options.posts.length === 0) {
            return { results: [] };
          }

          if (!isProjectedImageQuery) {
            return { results: options.posts };
          }

          const expectedCount = Math.min(
            limit,
            Math.max(0, options.totalPosts - offset),
          );
          const rows: Array<{
            image_url?: string | null;
            images_json?: string | null;
          }> = options.posts.slice(0, expectedCount);
          while (rows.length < expectedCount) {
            rows.push({ image_url: null, images_json: null });
          }
          return { results: projectRows(rows) };
        }
        return { results: [] };
      });
    },
  } as unknown as D1Database;

  return { db, statements, getBatchCalls: () => batchCalls };
}

function createTopicMockD1(options: {
  siteName?: string;
  totalPosts?: number;
  topicStats?: Array<{
    tag: string;
    posts_count: number;
    heat_score: number;
    updated_at: string;
  }>;
  posts?: Array<{
    id: string;
    author_id: string;
    content: string;
    image_url?: string;
    images_json?: string | null;
    tags_json: string;
    likes_count: number;
    comments_count: number;
    created_at: string;
    author_nickname: string;
  }>;
  fallbackImages?: Array<{
    image_url?: string | null;
    images_json?: string | null;
  }>;
  relatedTopics?: Array<{
    tag: string;
    co_occurrence_count: number;
    posts_count: number;
    heat_score: number;
  }>;
}): {
  db: D1Database;
  batchCalls: () => number;
  fallbackImageCalls: () => number;
  queries: string[];
  statements: RecordedStatement[];
} {
  let batchCount = 0;
  let fallbackImageCount = 0;
  const queries: string[] = [];
  const statements: RecordedStatement[] = [];
  const resolvedTotalPosts =
    options.totalPosts ??
    options.topicStats?.[0]?.posts_count ??
    options.posts?.length ??
    0;

  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first() {
          queries.push(query);
          statements.push({ sql: query, params });
          if (query.includes('FROM admin_config')) {
            return { site_name: options.siteName ?? 'dev社区' };
          }
          return null;
        },
        async all() {
          queries.push(query);
          statements.push({ sql: query, params });
          if (
            query.includes('p.image_url') &&
            query.includes('FROM post_tags')
          ) {
            fallbackImageCount += 1;
            return {
              results: options.fallbackImages ?? [],
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          if (query.includes('FROM topic_stats')) {
            const minPosts = Math.min(
              Number(params[0] ?? MIN_INDEXABLE_TOPIC_POSTS),
              Number(params[1] ?? MIN_INDEXABLE_TOPIC_POSTS),
            );
            const requested = new Set(
              params.slice(2).map((value) => String(value)),
            );
            return {
              results: (options.topicStats ?? [])
                .filter(
                  (row) =>
                    row.posts_count >= minPosts && requested.has(row.tag),
                )
                .map((row) => ({
                  tag: row.tag,
                  posts_count: row.posts_count,
                })),
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          return {
            results: [],
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      batchStatements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      batchCount += 1;
      return batchStatements.map((s) => {
        const recorded = s as unknown as { query?: string; params?: unknown[] };
        const sql = recorded.query ?? '';
        const params = recorded.params ?? [];
        queries.push(sql);
        statements.push({ sql, params });
        let results: unknown[] = [];
        if (sql.includes('FROM admin_config')) {
          results = [{ site_name: options.siteName ?? 'dev社区' }];
        } else if (sql.includes('co_occurrence_count')) {
          results = options.relatedTopics ?? [];
        } else if (sql.includes('FROM topic_stats')) {
          results = options.topicStats ?? [];
        } else if (sql.includes('COUNT(*)') && sql.includes('FROM post_tags')) {
          results = [{ cnt: resolvedTotalPosts }];
        } else if (sql.includes('FROM post_tags')) {
          results = (options.posts ?? []).map((p) => ({
            image_url: '',
            ...p,
          }));
        }
        return {
          results: results as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    batchCalls: () => batchCount,
    fallbackImageCalls: () => fallbackImageCount,
    queries,
    statements,
  };
}

describe('edge-seo helpers', () => {
  it('escapes HTML special characters safely', () => {
    const raw = `<script>alert("xss" & '1')</script>`;
    const escaped = escapeHtml(raw);
    assert.equal(
      escaped,
      '&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;1&#39;)&lt;/script&gt;',
    );
  });

  it('escapes script breakout sequences in JSON-LD serialization', () => {
    const serialized = serializeJsonLd({
      '@type': 'DiscussionForumPosting',
      headline: '</script><script>alert(1)</script>',
      text: 'line\u2028break\u2029and & > <',
    });
    assert.equal(serialized.includes('</script>'), false);
    assert.equal(serialized.includes('<'), false);
    assert.equal(serialized.includes('>'), false);
    assert.equal(serialized.includes('&'), false);
    const parsed = JSON.parse(serialized) as { headline: string; text: string };
    assert.equal(parsed.headline, '</script><script>alert(1)</script>');
    assert.equal(parsed.text, 'line\u2028break\u2029and & > <');
  });

  it('extracts concise post headlines from Chinese and English content', () => {
    assert.equal(extractPostHeadline, sharedExtractPostHeadline);
    // Short hook before CJK punctuation (< 32 chars) preserves subsequent entity context
    assert.equal(
      extractPostHeadline('边缘 SEO 实战总结。后面还有很多详细内容'),
      '边缘 SEO 实战总结。后面还有很多详细内容',
    );
    // Once prefix reaches 32 chars, natural sentence break drops trailing sentences
    assert.equal(
      extractPostHeadline(
        'Workers HTMLRewriter 边缘 SEO 实践分享。后面还有很多详细内容与部署参数',
      ),
      'Workers HTMLRewriter 边缘 SEO 实践分享',
    );
    // Hotspot post retains core entities across short hook and breaks cleanly on clause boundary
    assert.equal(
      extractPostHeadline(
        '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型，仅 15.5 万参数',
      ),
      '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型...',
    );
    assert.equal(
      extractPostHeadline('First line title\nSecond line details'),
      'First line title',
    );
    assert.equal(extractPostHeadline('   '), '社区动态');
    const longText = '这是一段非常长的技术分享标题'.repeat(6);
    const headline = extractPostHeadline(longText, 30);
    assert.equal(headline.endsWith('...'), true);
    assert.equal(headline.length, 33);
  });

  it('resolves valid public image URLs and rejects unsafe schemes', () => {
    assert.equal(
      resolvePublicImageUrl('/api/uploads/abc12345', 'https://dev.example.com'),
      'https://dev.example.com/api/uploads/abc12345',
    );
    assert.equal(
      resolvePublicImageUrl(
        '/avatars/official-trends.svg',
        'https://dev.example.com',
      ),
      'https://dev.example.com/avatars/official-trends.svg',
    );
    assert.equal(
      resolvePublicImageUrl(
        '/avatars/../secret.svg',
        'https://dev.example.com',
      ),
      null,
    );
    assert.equal(
      resolvePublicImageUrl(
        'https://cdn.example.com/pic.png',
        'https://dev.example.com',
      ),
      'https://cdn.example.com/pic.png',
    );
    assert.equal(
      resolvePublicImageUrl('javascript:alert(1)', 'https://dev.example.com'),
      null,
    );
    assert.equal(
      resolvePublicImageUrl(
        'data:image/png;base64,abc',
        'https://dev.example.com',
      ),
      null,
    );
  });

  it('classifies public, private, and static asset routes accurately', () => {
    assert.deepEqual(classifySeoRoute('/'), { kind: 'home' });
    assert.deepEqual(classifySeoRoute('/posts/post-123'), {
      kind: 'post',
      id: 'post-123',
    });
    assert.deepEqual(classifySeoRoute('/posts/post-123/'), {
      kind: 'post',
      id: 'post-123',
    });
    assert.deepEqual(classifySeoRoute('/users/user%2042'), {
      kind: 'user',
      id: 'user 42',
    });
    assert.deepEqual(classifySeoRoute('/topics/Cloudflare'), {
      kind: 'topic',
      tag: 'Cloudflare',
    });
    assert.deepEqual(
      classifySeoRoute(`/topics/${encodeURIComponent('架构设计')}/`),
      {
        kind: 'topic',
        tag: '架构设计',
      },
    );
    assert.deepEqual(classifySeoRoute('/topics/C%2B%2B%20%26%20Rust'), {
      kind: 'topic',
      tag: 'C++ & Rust',
    });
    assert.deepEqual(classifySeoRoute('/topics/%E0%A4%A'), {
      kind: 'topic',
      tag: '',
    });
    assert.deepEqual(classifySeoRoute('/topics/%20%20'), {
      kind: 'topic',
      tag: '',
    });
    assert.deepEqual(classifySeoRoute('/posts/%E0%A4%A'), {
      kind: 'post',
      id: '',
    });
    assert.equal(classifySeoRoute('/admin').kind, 'private');
    assert.equal(classifySeoRoute('/admin/').kind, 'private');
    assert.equal(classifySeoRoute('/bookmarks').kind, 'private');
    assert.equal(classifySeoRoute('/notifications').kind, 'private');
    assert.equal(classifySeoRoute('/messages').kind, 'private');
    assert.equal(classifySeoRoute('/profile').kind, 'private');
    assert.deepEqual(classifySeoRoute('/assets/index-abc.js'), {
      kind: 'passthrough',
    });
    assert.deepEqual(classifySeoRoute('/favicon.ico'), {
      kind: 'passthrough',
    });
  });

  it('builds escaped head tags with canonical, OG, Twitter, and JSON-LD', () => {
    const html = buildHeadTagsHtml({
      status: 200,
      title: '测试"标题" <script>',
      description: '摘要 & 描述',
      canonicalUrl: 'https://dev.example.com/posts/p1',
      ogType: 'article',
      ogSiteName: 'dev社区',
      ogImage: 'https://dev.example.com/api/uploads/img12345',
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'DiscussionForumPosting',
        headline: '</script>',
      },
      fallbackHtml: '<main></main>',
      cacheControl: 'public, max-age=60',
    });

    assert.equal(
      html.includes('content="测试&quot;标题&quot; &lt;script&gt;"'),
      true,
    );
    assert.equal(html.includes('content="摘要 &amp; 描述"'), true);
    assert.equal(
      html.includes(
        '<link rel="canonical" href="https://dev.example.com/posts/p1" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<meta property="og:image" content="https://dev.example.com/api/uploads/img12345" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
      true,
    );
    assert.equal(html.includes('</script><'), false);
  });

  it('escapes prev and next link tags in buildHeadTagsHtml', () => {
    const html = buildHeadTagsHtml({
      status: 200,
      title: '最热动态 - 第 2 页 - dev社区',
      description: '摘要',
      canonicalUrl: 'https://dev.example.com/?sort=hot&page=2',
      prevUrl: 'https://dev.example.com/?sort=hot',
      nextUrl: 'https://dev.example.com/?sort=hot&page=3',
      ogType: 'website',
      ogSiteName: 'dev社区',
      fallbackHtml: '<main></main>',
      cacheControl: 'public, max-age=60',
    });

    assert.equal(
      html.includes(
        '<link rel="canonical" href="https://dev.example.com/?sort=hot&amp;page=2" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<link rel="prev" href="https://dev.example.com/?sort=hot" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<link rel="next" href="https://dev.example.com/?sort=hot&amp;page=3" />',
      ),
      true,
    );
  });

  it('parses home SEO sort and page query parameters safely', () => {
    assert.deepEqual(parseHomeSeoQuery(new URLSearchParams('')), {
      sort: 'latest',
      page: 1,
    });
    assert.deepEqual(parseHomeSeoQuery(new URLSearchParams('sort=hot')), {
      sort: 'hot',
      page: 1,
    });
    assert.deepEqual(
      parseHomeSeoQuery(new URLSearchParams('sort=latest&page=2')),
      { sort: 'latest', page: 2 },
    );
    assert.deepEqual(
      parseHomeSeoQuery(new URLSearchParams('sort=hot&page=3')),
      { sort: 'hot', page: 3 },
    );
    assert.deepEqual(
      parseHomeSeoQuery(new URLSearchParams('sort=following&page=2')),
      { sort: 'latest', page: 2 },
    );
    assert.deepEqual(
      parseHomeSeoQuery(new URLSearchParams('sort=invalid&page=0')),
      { sort: 'latest', page: 1 },
    );
    assert.deepEqual(parseHomeSeoQuery(new URLSearchParams('page=-2')), {
      sort: 'latest',
      page: 1,
    });
    assert.deepEqual(parseHomeSeoQuery(new URLSearchParams('page=1.5')), {
      sort: 'latest',
      page: 1,
    });
    assert.deepEqual(parseHomeSeoQuery(new URLSearchParams('page=abc')), {
      sort: 'latest',
      page: 1,
    });
    assert.deepEqual(
      parseHomeSeoQuery(new URLSearchParams('page=99999999999999999999')),
      { sort: 'latest', page: 1 },
    );
    assert.deepEqual(parseHomeSeoQuery(new URLSearchParams('page=999')), {
      sort: 'latest',
      page: 999,
    });
  });

  it('builds home SEO document for /?sort=hot with hot ordering, base canonical, noindex follow, and nofollow sort link', async () => {
    const samplePost = {
      id: 'p-hot-1',
      author_id: 'u-1',
      content: '最热帖子内容测试',
      tags_json: '["SEO"]',
      likes_count: 99,
      comments_count: 15,
      created_at: '2026-01-01T00:00:00.000Z',
      author_nickname: '热帖作者',
    };
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 5,
      posts: [samplePost],
    });

    const doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=hot'),
    );

    assert.equal(mock.getBatchCalls(), 1);
    assert.equal(mock.statements.length, 4);
    assert.equal(
      mock.statements[2].sql.includes(
        'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC',
      ),
      true,
    );
    assert.deepEqual(mock.statements[2].params, [HOME_SEO_PAGE_SIZE, 0]);
    assert.equal(doc.title, '最热动态 - dev社区');
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.robots, 'noindex, follow');
    assert.equal(doc.fallbackHtml.includes('<a href="/">最新</a>'), true);
    assert.equal(
      doc.fallbackHtml.includes(
        '<a href="/?sort=hot" rel="nofollow" aria-current="page">最热</a>',
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes('<nav aria-label="分页导航"'),
      false,
    );
    assert.equal(doc.fallbackHtml.includes('rel="next"'), false);
  });

  it('builds home SEO document for /?page=2 with offset, prev, and next links', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE * 2 + 6,
      posts: [
        {
          id: 'p-page2',
          author_id: 'u-2',
          content: '第二页最新动态',
          tags_json: '[]',
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-01-01T00:00:00.000Z',
          author_nickname: '分页作者',
        },
      ],
    });

    const doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('page=2'),
    );

    assert.equal(mock.getBatchCalls(), 1);
    assert.equal(
      mock.statements[2].sql.includes('ORDER BY p.created_at DESC'),
      true,
    );
    assert.deepEqual(mock.statements[2].params, [
      HOME_SEO_PAGE_SIZE,
      HOME_SEO_PAGE_SIZE,
    ]);
    assert.equal(doc.title, '第 2 页 - dev社区');
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/?page=2');
    assert.equal(doc.prevUrl, 'https://dev.example.com/');
    assert.equal(doc.nextUrl, 'https://dev.example.com/?page=3');
    assert.equal(doc.robots, undefined);
    assert.equal(
      doc.fallbackHtml.includes('<a href="/" rel="prev">上一页</a>'),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes('<a href="/?page=3" rel="next">下一页</a>'),
      true,
    );
  });

  it('converges /?sort=hot&page=2 to root canonical with noindex, follow and omits prev/next', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 8,
      posts: [
        {
          id: 'p-hot-p2',
          author_id: 'u-3',
          content: '最热第二页动态',
          tags_json: '[]',
          likes_count: 5,
          comments_count: 1,
          created_at: '2026-01-01T00:00:00.000Z',
          author_nickname: '热帖作者2',
        },
      ],
    });

    const doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=hot&page=2'),
    );

    assert.equal(doc.title, '最热动态 - 第 2 页 - dev社区');
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.robots, 'noindex, follow');
    assert.equal(doc.fallbackHtml.includes('rel="prev"'), false);
    assert.equal(doc.fallbackHtml.includes('rel="next"'), false);
  });

  it('falls back to latest page 1 for invalid sort and page query params, while setting noindex for sort=following', async () => {
    const invalidMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 5,
      posts: [],
    });
    const invalidDoc = await buildHomeSeoDocument(
      invalidMock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=invalid&page=0'),
    );
    assert.deepEqual(invalidMock.statements[2].params, [HOME_SEO_PAGE_SIZE, 0]);
    assert.equal(invalidDoc.title, 'dev社区');
    assert.equal(invalidDoc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(invalidDoc.prevUrl, undefined);
    assert.equal(invalidDoc.nextUrl, undefined);
    assert.equal(invalidDoc.robots, undefined);

    const followingMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE * 2 + 5,
      posts: [],
    });
    const followingDoc = await buildHomeSeoDocument(
      followingMock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=following&page=abc'),
    );
    assert.deepEqual(followingMock.statements[2].params, [
      HOME_SEO_PAGE_SIZE,
      0,
    ]);
    assert.equal(followingDoc.title, 'dev社区');
    assert.equal(followingDoc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(followingDoc.prevUrl, undefined);
    assert.equal(followingDoc.nextUrl, undefined);
    assert.equal(followingDoc.robots, 'noindex, follow');
  });

  it('returns empty list with noindex, follow and recovery links for out-of-range page', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 8,
      posts: [],
    });

    const doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('page=999'),
    );

    assert.equal(mock.getBatchCalls(), 1);
    assert.deepEqual(mock.statements[2].params, [
      HOME_SEO_PAGE_SIZE,
      998 * HOME_SEO_PAGE_SIZE,
    ]);
    assert.equal(doc.status, 200);
    assert.equal(doc.title, '第 999 页 - dev社区');
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.robots, 'noindex, follow');
    const headTags = buildHeadTagsHtml(doc);
    assert.equal(
      headTags.includes(
        '<link rel="canonical" href="https://dev.example.com/" />',
      ),
      true,
    );
    assert.equal(
      headTags.includes(
        '<meta property="og:url" content="https://dev.example.com/" />',
      ),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('<ul'), false);
    assert.equal(doc.fallbackHtml.includes('当前页码超出范围'), true);
    assert.equal(doc.fallbackHtml.includes('<nav aria-label="分页导航"'), true);
    assert.equal(
      doc.fallbackHtml.includes('<a href="/?page=2">返回第 2 页</a>'),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('<a href="/">返回首页</a>'), true);
  });

  it('extracts first valid home og:image, switches twitter:card, and emits WebSite + Organization JSON-LD without SearchAction', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 3,
      posts: [
        {
          id: 'p-no-img',
          author_id: 'u-1',
          content: '纯文本帖子',
          image_url: '',
          tags_json: '[]',
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-05-01T03:00:00.000Z',
          author_nickname: '作者A',
        },
        {
          id: 'p-bad-img',
          author_id: 'u-2',
          content: '非法图片帖子',
          image_url: 'javascript:alert(1)',
          tags_json: '[]',
          likes_count: 2,
          comments_count: 0,
          created_at: '2026-05-01T02:00:00.000Z',
          author_nickname: '作者B',
        },
        {
          id: 'p-good-img',
          author_id: 'u-3',
          content: '带封面图的高清热点帖',
          image_url: '/api/uploads/home-cover-1',
          tags_json: '["AI"]',
          likes_count: 10,
          comments_count: 2,
          created_at: '2026-05-01T01:00:00.000Z',
          author_nickname: '作者C',
        },
      ],
    });

    const doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com/',
      new URLSearchParams(),
    );

    assert.equal(mock.statements[2].sql.includes('p.image_url'), true);
    assert.equal(
      doc.ogImage,
      'https://dev.example.com/api/uploads/home-cover-1',
    );
    assert.equal(doc.twitterCard, 'summary_large_image');
    assert.equal(doc.jsonLd?.['@type'], 'WebSite');
    assert.equal(doc.jsonLd?.name, 'dev社区');
    assert.equal(doc.jsonLd?.url, 'https://dev.example.com/');
    assert.equal(doc.jsonLd?.potentialAction, undefined);
    assert.equal(doc.extraJsonLd?.[0]?.['@type'], 'Organization');
    assert.equal(doc.extraJsonLd?.[0]?.name, 'dev社区');

    const headHtml = buildHeadTagsHtml(doc);
    assert.equal(
      headHtml.includes(
        '<meta property="og:image" content="https://dev.example.com/api/uploads/home-cover-1" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:image" content="https://dev.example.com/api/uploads/home-cover-1" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
      true,
    );
  });

  it('falls back to twitter:card=summary without og:image when home posts have no valid images, and sets noindex, follow for non-empty ?q=', async () => {
    const mockNoImg = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-text-only',
          author_id: 'u-1',
          content: '无图动态',
          image_url: '',
          tags_json: '[]',
          likes_count: 0,
          comments_count: 0,
          created_at: '2026-05-01T01:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
    });

    const normalDoc = await buildHomeSeoDocument(
      mockNoImg.db,
      'https://dev.example.com',
      new URLSearchParams('q=%20%20'),
    );
    assert.equal(
      normalDoc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(normalDoc.twitterCard, 'summary_large_image');
    assert.equal(normalDoc.robots, undefined);
    const normalHead = buildHeadTagsHtml(normalDoc);
    assert.equal(
      normalHead.includes(
        `<meta property="og:image" content="https://dev.example.com${DEFAULT_OG_IMAGE_PATH}" />`,
      ),
      true,
    );
    assert.equal(
      normalHead.includes(
        `<meta name="twitter:image" content="https://dev.example.com${DEFAULT_OG_IMAGE_PATH}" />`,
      ),
      true,
    );
    assert.equal(
      normalHead.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
      true,
    );

    const searchDoc = await buildHomeSeoDocument(
      mockNoImg.db,
      'https://dev.example.com',
      new URLSearchParams('q=Cloudflare'),
    );
    assert.equal(searchDoc.robots, 'noindex, follow');
    assert.equal(
      buildHeadTagsHtml(searchDoc).includes(
        '<meta name="robots" content="noindex, follow" />',
      ),
      true,
    );
  });

  it('renders topic tags as escaped semantic internal links to /topics/:tag', () => {
    assert.equal(renderTagsHtml([]), '');
    assert.equal(renderTagsHtml(['   ', '']), '');

    const html = renderTagsHtml(['架构设计', `C++ & 'XSS' <tag>`]);
    assert.equal(
      html,
      `<ul aria-label="话题标签"><li><a href="/topics/${encodeURIComponent('架构设计')}">#架构设计</a></li><li><a href="/topics/${escapeHtml(encodeURIComponent(`C++ & 'XSS' <tag>`))}">#C++ &amp; &#39;XSS&#39; &lt;tag&gt;</a></li></ul>`,
    );
  });

  it('builds 200 topic SEO document with CollectionPage JSON-LD and semantic post list via single db.batch', async () => {
    const tag = '架构设计 & Rust';
    const { db, batchCalls, queries } = createTopicMockD1({
      siteName: '极客社区',
      topicStats: [
        {
          tag,
          posts_count: 18,
          heat_score: 260,
          updated_at: '2026-04-12T08:00:00.000Z',
        },
        {
          tag: 'Cloudflare',
          posts_count: 5,
          heat_score: 80,
          updated_at: '2026-04-12T08:00:00.000Z',
        },
      ],
      posts: [
        {
          id: 'post-1',
          author_id: 'user-1',
          content: '深入理解边缘渲染与索引优化。包含 <script>alert(1)</script>',
          tags_json: JSON.stringify([tag, 'Cloudflare']),
          likes_count: 9,
          comments_count: 3,
          created_at: '2026-04-12T07:30:00.000Z',
          author_nickname: '架构师A',
        },
      ],
    });

    const doc = await buildTopicSeoDocument(
      db,
      'https://community.example.com',
      tag,
    );

    assert.equal(batchCalls(), 1);
    assert.ok(queries.some((q) => q.includes('FROM post_tags pt')));
    assert.equal(doc.status, 200);
    assert.equal(doc.title, `#${tag} - 极客社区`);
    assert.equal(
      doc.canonicalUrl,
      `https://community.example.com/topics/${encodeURIComponent(tag)}`,
    );
    assert.equal(doc.ogType, 'website');
    assert.equal(doc.ogSiteName, '极客社区');
    assert.equal(
      doc.ogImage,
      `https://community.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(doc.twitterCard, 'summary_large_image');
    assert.ok(doc.cacheControl.includes('stale-while-revalidate'));
    assert.ok(doc.description.includes(`#${tag}`));
    assert.ok(doc.description.includes('18'));

    assert.equal(doc.jsonLd?.['@type'], 'CollectionPage');
    assert.equal(doc.jsonLd?.name, `#${tag}`);
    assert.equal(doc.jsonLd?.url, doc.canonicalUrl);
    const mainEntity = doc.jsonLd?.mainEntity as {
      '@type': string;
      numberOfItems: number;
      itemListElement: Array<{
        '@type': string;
        position: number;
        url: string;
        name: string;
      }>;
    };
    assert.equal(mainEntity['@type'], 'ItemList');
    assert.equal(mainEntity.numberOfItems, 18);
    assert.equal(mainEntity.itemListElement.length, 1);
    assert.equal(
      mainEntity.itemListElement[0].url,
      'https://community.example.com/posts/post-1',
    );

    assert.ok(doc.fallbackHtml.includes('data-edge-seo="topic"'));
    assert.ok(
      doc.fallbackHtml.includes('<h1>') || doc.fallbackHtml.includes('<h1 '),
    );
    assert.ok(doc.fallbackHtml.includes('#架构设计 &amp; Rust'));
    assert.ok(doc.fallbackHtml.includes('href="/posts/post-1"'));
    assert.ok(doc.fallbackHtml.includes('href="/users/user-1"'));
    assert.ok(doc.fallbackHtml.includes('href="/topics/Cloudflare"'));
    assert.ok(!doc.fallbackHtml.includes('<script>alert(1)</script>'));
  });

  it('returns 404 with noindex and no-store for empty, missing, or zero-post topics', async () => {
    const emptyMock = createTopicMockD1({ siteName: 'dev社区' });
    const emptyDoc = await buildTopicSeoDocument(
      emptyMock.db,
      'https://community.example.com',
      '',
    );
    assert.equal(emptyDoc.status, 404);
    assert.equal(emptyDoc.robots, 'noindex, nofollow');
    assert.equal(emptyDoc.cacheControl, 'no-store');
    assert.equal(emptyDoc.title, '话题不存在 - dev社区');
    assert.ok(emptyDoc.fallbackHtml.includes('data-edge-seo="not-found"'));

    const missingMock = createTopicMockD1({
      siteName: 'dev社区',
      topicStats: [],
      posts: [],
    });
    const missingDoc = await buildTopicSeoDocument(
      missingMock.db,
      'https://community.example.com',
      'nonexistent',
    );
    assert.equal(missingDoc.status, 404);
    assert.equal(missingDoc.robots, 'noindex, nofollow');
    assert.equal(missingDoc.cacheControl, 'no-store');
    assert.equal(missingMock.batchCalls(), 1);

    const zeroPostMock = createTopicMockD1({
      siteName: 'dev社区',
      topicStats: [
        {
          tag: 'empty-topic',
          posts_count: 0,
          heat_score: 0,
          updated_at: '2026-04-12T08:00:00.000Z',
        },
      ],
      posts: [],
    });
    const zeroPostDoc = await buildTopicSeoDocument(
      zeroPostMock.db,
      'https://community.example.com',
      'empty-topic',
    );
    assert.equal(zeroPostDoc.status, 404);
    assert.equal(zeroPostDoc.robots, 'noindex, nofollow');
    assert.equal(zeroPostDoc.cacheControl, 'no-store');
  });

  it('aligns HOME_SEO_PAGE_SIZE with shared FEED_PAGE_SIZE constant', () => {
    assert.equal(FEED_PAGE_SIZE, 24);
    assert.equal(HOME_SEO_PAGE_SIZE, FEED_PAGE_SIZE);
  });

  it('builds canonical topic SEO URLs omitting default sort=latest and page=1', () => {
    const tag = '架构设计 & Rust';
    const encoded = encodeURIComponent(tag);
    assert.equal(
      buildTopicSeoUrl('https://dev.example.com', tag, 'latest', 1),
      `https://dev.example.com/topics/${encoded}`,
    );
    assert.equal(
      buildTopicSeoUrl('https://dev.example.com/', tag, 'latest', 1),
      `https://dev.example.com/topics/${encoded}`,
    );
    assert.equal(
      buildTopicSeoUrl('https://dev.example.com', tag, 'hot', 1),
      `https://dev.example.com/topics/${encoded}?sort=hot`,
    );
    assert.equal(
      buildTopicSeoUrl('https://dev.example.com', tag, 'latest', 2),
      `https://dev.example.com/topics/${encoded}?page=2`,
    );
    assert.equal(
      buildTopicSeoUrl('https://dev.example.com', tag, 'hot', 2),
      `https://dev.example.com/topics/${encoded}?sort=hot&page=2`,
    );
  });

  it('builds topic SEO document for sort=hot&page=2 with hot ordering, offset, base canonical, noindex follow, and nofollow sort link', async () => {
    const tag = 'Cloudflare';
    const mock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: FEED_PAGE_SIZE * 2 + 5,
      posts: [
        {
          id: 'p-topic-hot-25',
          author_id: 'u-10',
          content: '热门专题第二页帖子',
          image_url: '/api/uploads/topic-cover-1',
          tags_json: JSON.stringify([tag]),
          likes_count: 42,
          comments_count: 8,
          created_at: '2026-04-12T07:30:00.000Z',
          author_nickname: '热帖作者',
        },
      ],
    });

    const doc = await buildTopicSeoDocument(
      mock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('sort=hot&page=2'),
    );

    assert.equal(mock.batchCalls(), 1);
    assert.equal(mock.fallbackImageCalls(), 0);
    const listStmt = mock.statements[2];
    assert.ok(
      listStmt.sql.includes(
        'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC, pt.post_id ASC',
      ),
    );
    assert.ok(listStmt.sql.includes('LIMIT ? OFFSET ?'));
    assert.deepEqual(listStmt.params, [tag, FEED_PAGE_SIZE, FEED_PAGE_SIZE]);

    assert.equal(doc.status, 200);
    assert.equal(doc.title, `#${tag} - 最热动态 - 第 2 页 - dev社区`);
    assert.equal(doc.canonicalUrl, `https://dev.example.com/topics/${tag}`);
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.robots, 'noindex, follow');
    assert.equal(
      doc.ogImage,
      'https://dev.example.com/api/uploads/topic-cover-1',
    );
    assert.equal(doc.twitterCard, 'summary_large_image');

    const mainEntity = doc.jsonLd?.mainEntity as {
      numberOfItems: number;
      itemListElement: Array<{ position: number }>;
    };
    assert.equal(mainEntity.numberOfItems, FEED_PAGE_SIZE * 2 + 5);
    assert.equal(mainEntity.itemListElement[0].position, FEED_PAGE_SIZE + 1);

    assert.ok(doc.fallbackHtml.includes('<nav aria-label="话题排序"'));
    assert.ok(
      doc.fallbackHtml.includes(
        `<a href="/topics/${tag}?sort=hot" rel="nofollow" aria-current="page">最热</a>`,
      ),
    );
    assert.equal(doc.fallbackHtml.includes('rel="prev"'), false);
    assert.equal(doc.fallbackHtml.includes('rel="next"'), false);
  });

  it('builds topic SEO document for sort=latest&page=2 with latest ordering and offset', async () => {
    const tag = 'TypeScript';
    const mock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: FEED_PAGE_SIZE + 4,
      posts: [
        {
          id: 'p-ts-25',
          author_id: 'u-11',
          content: '第二页最新 TypeScript 帖子',
          image_url: '',
          tags_json: JSON.stringify([tag]),
          likes_count: 3,
          comments_count: 1,
          created_at: '2026-04-12T06:00:00.000Z',
          author_nickname: 'TS作者',
        },
      ],
      fallbackImages: [
        { image_url: 'javascript:alert(1)' },
        { image_url: 'https://cdn.example.com/ts-cover.png' },
      ],
    });

    const doc = await buildTopicSeoDocument(
      mock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('page=2'),
    );

    assert.equal(mock.batchCalls(), 1);
    assert.equal(mock.fallbackImageCalls(), 1);
    const listStmt = mock.statements[2];
    assert.ok(
      listStmt.sql.includes('ORDER BY pt.post_created_at DESC, pt.post_id ASC'),
    );
    assert.deepEqual(listStmt.params, [tag, FEED_PAGE_SIZE, FEED_PAGE_SIZE]);

    assert.equal(doc.status, 200);
    assert.equal(doc.title, `#${tag} - 第 2 页 - dev社区`);
    assert.equal(
      doc.canonicalUrl,
      `https://dev.example.com/topics/${tag}?page=2`,
    );
    assert.equal(doc.prevUrl, `https://dev.example.com/topics/${tag}`);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.ogImage, 'https://cdn.example.com/ts-cover.png');
    assert.equal(doc.twitterCard, 'summary_large_image');
  });

  it('returns 200 with noindex, follow and recovery links for out-of-range topic page', async () => {
    const tag = 'Cloudflare';
    const mock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: FEED_PAGE_SIZE + 3,
      posts: [],
    });

    const doc = await buildTopicSeoDocument(
      mock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('page=99'),
    );

    assert.equal(mock.batchCalls(), 1);
    assert.equal(mock.fallbackImageCalls(), 0);
    assert.equal(doc.status, 200);
    assert.equal(doc.robots, 'noindex, follow');
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.title, `#${tag} - 第 99 页 - dev社区`);
    assert.equal(doc.canonicalUrl, `https://dev.example.com/topics/${tag}`);
    const topicHeadTags = buildHeadTagsHtml(doc);
    assert.ok(
      topicHeadTags.includes(
        `<link rel="canonical" href="https://dev.example.com/topics/${tag}" />`,
      ),
    );
    assert.ok(
      topicHeadTags.includes(
        `<meta property="og:url" content="https://dev.example.com/topics/${tag}" />`,
      ),
    );
    assert.equal(doc.fallbackHtml.includes('<ul class="space-y-4">'), false);
    assert.ok(doc.fallbackHtml.includes('当前页码超出范围'));
    assert.ok(
      doc.fallbackHtml.includes(
        `<a href="/topics/${tag}?page=2">返回第 2 页</a>`,
      ),
    );
    assert.ok(
      doc.fallbackHtml.includes(`<a href="/topics/${tag}">返回话题首页</a>`),
    );
  });

  it('returns 404 with noindex, nofollow for nonexistent topic even with high page param', async () => {
    const mock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: 0,
      posts: [],
    });

    const doc = await buildTopicSeoDocument(
      mock.db,
      'https://dev.example.com',
      'missing-tag',
      new URLSearchParams('page=99'),
    );

    assert.equal(doc.status, 404);
    assert.equal(doc.robots, 'noindex, nofollow');
    assert.equal(doc.cacheControl, 'no-store');
  });

  it('omits og:image and keeps summary twitterCard when topic has no valid images', async () => {
    const tag = '纯文字话题';
    const mock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: 2,
      posts: [
        {
          id: 'p-text-1',
          author_id: 'u-1',
          content: '第一条无图帖子',
          image_url: 'javascript:alert(1)',
          tags_json: JSON.stringify([tag]),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-04-12T07:00:00.000Z',
          author_nickname: '作者1',
        },
        {
          id: 'p-text-2',
          author_id: 'u-2',
          content: '第二条无图帖子',
          image_url: 'data:image/png;base64,abc',
          tags_json: JSON.stringify([tag]),
          likes_count: 0,
          comments_count: 0,
          created_at: '2026-04-12T06:00:00.000Z',
          author_nickname: '作者2',
        },
      ],
    });

    const doc = await buildTopicSeoDocument(
      mock.db,
      'https://dev.example.com',
      tag,
    );

    assert.equal(mock.fallbackImageCalls(), 0);
    assert.equal(
      doc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(doc.twitterCard, 'summary_large_image');
    const headHtml = buildHeadTagsHtml(doc);
    assert.ok(
      headHtml.includes(
        `<meta property="og:image" content="https://dev.example.com${DEFAULT_OG_IMAGE_PATH}" />`,
      ),
    );
    assert.ok(
      headHtml.includes(
        `<meta name="twitter:image" content="https://dev.example.com${DEFAULT_OG_IMAGE_PATH}" />`,
      ),
    );
    assert.ok(
      headHtml.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
    );
  });

  it('falls back to latest page 1 for invalid topic sort and page query params, while setting noindex for sort=following', async () => {
    const tag = 'Rust';
    const makeMock = () =>
      createTopicMockD1({
        siteName: 'dev社区',
        totalPosts: 5,
        posts: [
          {
            id: 'p-rust-1',
            author_id: 'u-1',
            content: 'Rust 实践分享',
            image_url: '',
            tags_json: JSON.stringify([tag]),
            likes_count: 2,
            comments_count: 0,
            created_at: '2026-04-12T07:00:00.000Z',
            author_nickname: 'Rust作者',
          },
        ],
      });

    const invalidMock = makeMock();
    const invalidDoc = await buildTopicSeoDocument(
      invalidMock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('sort=invalid&page=0'),
    );
    assert.deepEqual(invalidMock.statements[2].params, [
      tag,
      FEED_PAGE_SIZE,
      0,
    ]);
    assert.equal(invalidDoc.title, `#${tag} - dev社区`);
    assert.equal(
      invalidDoc.canonicalUrl,
      `https://dev.example.com/topics/${tag}`,
    );
    assert.equal(invalidDoc.prevUrl, undefined);
    assert.equal(invalidDoc.nextUrl, undefined);
    assert.equal(invalidDoc.robots, undefined);

    const followingMock = makeMock();
    const followingDoc = await buildTopicSeoDocument(
      followingMock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('sort=following&page=abc'),
    );
    assert.deepEqual(followingMock.statements[2].params, [
      tag,
      FEED_PAGE_SIZE,
      0,
    ]);
    assert.equal(followingDoc.title, `#${tag} - dev社区`);
    assert.equal(
      followingDoc.canonicalUrl,
      `https://dev.example.com/topics/${tag}`,
    );
    assert.equal(followingDoc.prevUrl, undefined);
    assert.equal(followingDoc.nextUrl, undefined);
    assert.equal(followingDoc.robots, 'noindex, follow');
  });

  it('detects non-indexable structured feed filter queries and ignores whitespace-only or clean sort/page params', () => {
    for (const query of [
      'q=Cloudflare',
      'author=alice',
      'since=2026-05-01',
      'until=2026-05-31',
      'since=not-a-date',
      'until=2026-02-30',
      'listId=list-1',
      'lang=zh',
      'has=media',
      'exclude=spam',
      'mentions=alice',
      'domain=github.com',
      'domain=github.com&page=2',
      'sort=following',
      'sort=hot&author=alice&page=2',
      'author=&author=alice',
      'has=&has=image',
    ]) {
      assert.equal(
        hasNonIndexableFeedQuery(new URLSearchParams(query)),
        true,
        `Expected non-indexable query: ${query}`,
      );
    }

    for (const query of [
      '',
      'sort=latest',
      'sort=hot',
      'sort=hot&page=2',
      'page=2',
      'q=%20%20',
      'author=%20%20',
      'since=',
      'until=%20',
      'has=%20%20',
      'exclude=',
      'mentions=%20',
      'domain=%20%20',
      'sort=invalid&page=0',
    ]) {
      assert.equal(
        hasNonIndexableFeedQuery(new URLSearchParams(query)),
        false,
        `Expected indexable query: ${query}`,
      );
    }
  });

  it('sets noindex, follow, clean base canonical, and omits prev/next for home structured filter and following queries', async () => {
    const makeHomeMock = () =>
      createMockHomeDb({
        siteName: 'dev社区',
        totalPosts: HOME_SEO_PAGE_SIZE * 2 + 5,
        posts: [
          {
            id: 'p-home-filter-1',
            author_id: 'u-1',
            content: '首页筛选测试帖子',
            image_url: '',
            tags_json: '[]',
            likes_count: 3,
            comments_count: 1,
            created_at: '2026-05-01T01:00:00.000Z',
            author_nickname: '作者A',
          },
        ],
      });

    for (const query of [
      'q=Cloudflare',
      'author=alice',
      'since=2026-05-01',
      'until=2026-05-31',
      'listId=list-1',
      'lang=en',
      'has=media',
      'exclude=test',
      'mentions=alice',
      'domain=github.com&page=2',
      'sort=following',
      'sort=following&page=2',
      'sort=hot&author=alice&page=2',
      'since=invalid-date&page=2',
      'until=2026-02-30',
    ]) {
      const mock = makeHomeMock();
      const doc = await buildHomeSeoDocument(
        mock.db,
        'https://dev.example.com',
        new URLSearchParams(query),
      );
      assert.equal(doc.status, 200, `status for ?${query}`);
      assert.equal(doc.robots, 'noindex, follow', `robots for ?${query}`);
      assert.equal(
        doc.canonicalUrl,
        'https://dev.example.com/',
        `canonicalUrl for ?${query}`,
      );
      assert.equal(doc.prevUrl, undefined, `prevUrl for ?${query}`);
      assert.equal(doc.nextUrl, undefined, `nextUrl for ?${query}`);

      const headHtml = buildHeadTagsHtml(doc);
      assert.equal(
        headHtml.includes('<meta name="robots" content="noindex, follow" />'),
        true,
        `meta robots for ?${query}`,
      );
      assert.equal(
        headHtml.includes(
          '<link rel="canonical" href="https://dev.example.com/" />',
        ),
        true,
        `canonical link for ?${query}`,
      );
      assert.equal(headHtml.includes('<link rel="prev"'), false);
      assert.equal(headHtml.includes('<link rel="next"'), false);
    }

    // Whitespace-only filter params with default latest page=2 remain indexable
    const cleanMock = makeHomeMock();
    const cleanDoc = await buildHomeSeoDocument(
      cleanMock.db,
      'https://dev.example.com',
      new URLSearchParams('page=2&author=%20%20&since=&until=%20'),
    );
    assert.equal(cleanDoc.robots, undefined);
    assert.equal(cleanDoc.canonicalUrl, 'https://dev.example.com/?page=2');
    assert.equal(cleanDoc.prevUrl, 'https://dev.example.com/');
    assert.equal(cleanDoc.nextUrl, 'https://dev.example.com/?page=3');

    // sort=hot converges to root canonical with noindex, follow even with whitespace-only filters
    const hotMock = makeHomeMock();
    const hotDoc = await buildHomeSeoDocument(
      hotMock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=hot&page=2&author=%20%20&since=&until=%20'),
    );
    assert.equal(hotDoc.robots, 'noindex, follow');
    assert.equal(hotDoc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(hotDoc.prevUrl, undefined);
    assert.equal(hotDoc.nextUrl, undefined);
  });

  it('sets noindex, follow, clean base canonical, and omits prev/next for topic structured filter and following queries', async () => {
    const tag = 'Cloudflare';
    const makeTopicMock = () =>
      createTopicMockD1({
        siteName: 'dev社区',
        totalPosts: FEED_PAGE_SIZE * 2 + 5,
        posts: [
          {
            id: 'p-topic-filter-1',
            author_id: 'u-1',
            content: '话题筛选测试帖子',
            image_url: '',
            tags_json: JSON.stringify([tag]),
            likes_count: 5,
            comments_count: 2,
            created_at: '2026-05-01T01:00:00.000Z',
            author_nickname: '作者A',
          },
        ],
      });

    for (const query of [
      'q=Workers',
      'author=alice',
      'since=2026-05-01',
      'until=2026-05-31',
      'sort=following',
      'sort=following&page=2',
      'sort=hot&author=alice&page=2',
      'since=not-a-date&page=2',
      'until=2026-02-30',
    ]) {
      const mock = makeTopicMock();
      const doc = await buildTopicSeoDocument(
        mock.db,
        'https://dev.example.com',
        tag,
        new URLSearchParams(query),
      );
      assert.equal(doc.status, 200, `status for ?${query}`);
      assert.equal(doc.robots, 'noindex, follow', `robots for ?${query}`);
      assert.equal(
        doc.canonicalUrl,
        `https://dev.example.com/topics/${tag}`,
        `canonicalUrl for ?${query}`,
      );
      assert.equal(doc.prevUrl, undefined, `prevUrl for ?${query}`);
      assert.equal(doc.nextUrl, undefined, `nextUrl for ?${query}`);

      const headHtml = buildHeadTagsHtml(doc);
      assert.equal(
        headHtml.includes('<meta name="robots" content="noindex, follow" />'),
        true,
        `meta robots for ?${query}`,
      );
      assert.equal(
        headHtml.includes(
          `<link rel="canonical" href="https://dev.example.com/topics/${tag}" />`,
        ),
        true,
        `canonical link for ?${query}`,
      );
      assert.equal(headHtml.includes('<link rel="prev"'), false);
      assert.equal(headHtml.includes('<link rel="next"'), false);
    }

    // Whitespace-only filter params with default latest page=2 remain indexable
    const cleanMock = makeTopicMock();
    const cleanDoc = await buildTopicSeoDocument(
      cleanMock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('page=2&author=%20%20&since=&until=%20'),
    );
    assert.equal(cleanDoc.robots, undefined);
    assert.equal(
      cleanDoc.canonicalUrl,
      `https://dev.example.com/topics/${tag}?page=2`,
    );
    assert.equal(cleanDoc.prevUrl, `https://dev.example.com/topics/${tag}`);
    assert.equal(
      cleanDoc.nextUrl,
      `https://dev.example.com/topics/${tag}?page=3`,
    );

    // sort=hot on topic converges to clean topic canonical with noindex, follow
    const hotMock = makeTopicMock();
    const hotDoc = await buildTopicSeoDocument(
      hotMock.db,
      'https://dev.example.com',
      tag,
      new URLSearchParams('sort=hot&page=2&author=%20%20&since=&until=%20'),
    );
    assert.equal(hotDoc.robots, 'noindex, follow');
    assert.equal(hotDoc.canonicalUrl, `https://dev.example.com/topics/${tag}`);
    assert.equal(hotDoc.prevUrl, undefined);
    assert.equal(hotDoc.nextUrl, undefined);
  });

  it('identifies search engine and social sharing crawlers case-insensitively without false positives on browsers', () => {
    const crawlerUAs = [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'googlebot/2.1',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GoogleOther) Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (compatible; Google-Extended/1.0)',
      'FeedFetcher-Google; (+http://www.google.com/feedfetcher.html)',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Google-Read-Aloud',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Storebot-Google/1.0',
      'APIs-Google (+https://developers.google.com/webmasters/APIs-Google.html)',
      'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
      'BAIDUSPIDER',
      'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
      'DuckDuckBot/1.0; (+http://duckduckgo.com/duckduckbot.html)',
      'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
      'Sogou web spider/4.0(+http://www.sogou.com/docs/help/webmasters.htm#07)',
      'Twitterbot/1.0',
      'twitterbot/1.0',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
      'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
      'TelegramBot (like TwitterBot)',
      'WhatsApp/2.23.20.0',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003237) NetType/WIFI Language/zh_CN',
      'WeChat/8.0.50.32 CFNetwork/1498.700.2 Darwin/23.6.0',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 V1_AND_SQ_9.0.15_5600_YYB_D QQ/9.0.15.15820',
      'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36 AliApp(DingTalk/7.5.10)',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Feishu/7.20.0 Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (compatible; Lark/7.20.0; +https://www.larksuite.com)',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
    ];

    for (const ua of crawlerUAs) {
      assert.equal(
        isCrawlerUserAgent(ua),
        true,
        `Expected crawler UA to match: ${ua}`,
      );
    }

    const browserUAs: Array<string | null | undefined> = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      '',
      null,
      undefined,
    ];

    for (const ua of browserUAs) {
      assert.equal(
        isCrawlerUserAgent(ua),
        false,
        `Expected non-crawler UA not to match: ${String(ua)}`,
      );
    }
  });

  it('merges Vary: User-Agent cleanly without duplicates and respects wildcard', () => {
    const emptyHeaders = new Headers();
    appendVaryHeader(emptyHeaders, 'User-Agent');
    assert.equal(emptyHeaders.get('Vary'), 'User-Agent');

    const existingHeaders = new Headers({ Vary: 'Accept-Encoding' });
    appendVaryHeader(existingHeaders, 'User-Agent');
    assert.equal(existingHeaders.get('Vary'), 'Accept-Encoding, User-Agent');

    const duplicateHeaders = new Headers({
      Vary: 'Accept-Encoding, user-agent',
    });
    appendVaryHeader(duplicateHeaders, 'User-Agent');
    assert.equal(duplicateHeaders.get('Vary'), 'Accept-Encoding, user-agent');

    const wildcardHeaders = new Headers({ Vary: '*' });
    appendVaryHeader(wildcardHeaders, 'User-Agent');
    assert.equal(wildcardHeaders.get('Vary'), '*');
  });

  it('sanitizes Vary header for Cloudflare edge cache by keeping only Accept-Encoding and stripping User-Agent/Cookie/*', async () => {
    const uaOnly = new Headers({ Vary: 'User-Agent' });
    sanitizeVaryHeaderForEdgeCache(uaOnly);
    assert.equal(uaOnly.get('Vary'), null);

    const aeAndUa = new Headers({ Vary: 'Accept-Encoding, User-Agent' });
    sanitizeVaryHeaderForEdgeCache(aeAndUa);
    assert.equal(aeAndUa.get('Vary'), 'Accept-Encoding');

    const mixedCase = new Headers({
      Vary: 'accept-encoding, Cookie, User-Agent',
    });
    sanitizeVaryHeaderForEdgeCache(mixedCase);
    assert.equal(mixedCase.get('Vary'), 'Accept-Encoding');

    const wildcardOnly = new Headers({ Vary: '*' });
    sanitizeVaryHeaderForEdgeCache(wildcardOnly);
    assert.equal(wildcardOnly.get('Vary'), null);

    const aeWithWildcard = new Headers({ Vary: 'Accept-Encoding, *' });
    sanitizeVaryHeaderForEdgeCache(aeWithWildcard);
    assert.equal(aeWithWildcard.get('Vary'), null);

    const noVary = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
    sanitizeVaryHeaderForEdgeCache(noVary);
    assert.equal(noVary.get('Vary'), null);

    const clientResponse = new Response('<html>ok</html>', {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        Vary: 'Accept-Encoding, User-Agent',
      },
    });
    const edgeResponse = buildEdgeSeoCacheResponse(clientResponse);
    assert.equal(edgeResponse.headers.get('Vary'), 'Accept-Encoding');
    assert.equal(
      clientResponse.headers.get('Vary'),
      'Accept-Encoding, User-Agent',
    );
    assert.equal(await edgeResponse.text(), '<html>ok</html>');
    assert.equal(await clientResponse.text(), '<html>ok</html>');
  });

  it('applySeoRewriter injects #root fallbackHtml only for crawlers while preserving head SEO, status, and appending Vary: User-Agent', async () => {
    type Handler = {
      element(el: {
        setInnerContent(content: string, opts?: { html?: boolean }): void;
        append(content: string, opts?: { html?: boolean }): void;
      }): void;
    };

    class MockHTMLRewriter {
      private handlers: Array<{ selector: string; handler: Handler }> = [];

      on(selector: string, handler: Handler) {
        this.handlers.push({ selector, handler });
        return this;
      }

      transform(response: Response): Response {
        const handlers = this.handlers;
        const transformedStream = response.text().then((rawHtml) => {
          let html = rawHtml;
          for (const { selector, handler } of handlers) {
            if (selector === 'title') {
              handler.element({
                setInnerContent(content: string) {
                  html = html.replace(
                    /<title>[\s\S]*?<\/title>/,
                    `<title>${escapeHtml(content)}</title>`,
                  );
                },
                append() {},
              });
            } else if (selector === 'head') {
              handler.element({
                setInnerContent() {},
                append(content: string) {
                  html = html.replace('</head>', `${content}</head>`);
                },
              });
            } else if (selector === '#root') {
              handler.element({
                setInnerContent(content: string) {
                  html = html.replace(
                    '<div id="root"></div>',
                    `<div id="root">${content}</div>`,
                  );
                },
                append() {},
              });
            }
          }
          return html;
        });

        const stream = new ReadableStream({
          async start(controller) {
            const text = await transformedStream;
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

    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    globalObj.HTMLRewriter = MockHTMLRewriter;

    try {
      const baseHtml =
        '<!doctype html><html><head><title>dev社区</title></head><body><div id="root"></div></body></html>';

      const doc: SeoDocument = {
        status: 200,
        title: '测试帖子 - 作者 | dev社区',
        description: '测试描述',
        canonicalUrl: 'https://dev.example.com/posts/p1',
        ogType: 'article',
        ogSiteName: 'dev社区',
        twitterCard: 'summary',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'DiscussionForumPosting',
          headline: '测试帖子',
        },
        fallbackHtml: '<main data-edge-seo="post"><h1>测试帖子</h1></main>',
        cacheControl: 'public, max-age=60',
      };

      // 1. Normal browser request: full <head> SEO & JSON-LD, empty #root, merges Vary: Accept-Encoding, User-Agent
      const browserBase = new Response(baseHtml, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          Vary: 'Accept-Encoding',
        },
      });
      const browserRes = applySeoRewriter(browserBase, doc, 'GET', {
        injectFallbackHtml: false,
      });
      assert.equal(browserRes.status, 200);
      assert.equal(
        browserRes.headers.get('Vary'),
        'Accept-Encoding, User-Agent',
      );
      const browserHtml = await browserRes.text();
      assert.equal(
        browserHtml.includes('<title>测试帖子 - 作者 | dev社区</title>'),
        true,
      );
      assert.equal(
        browserHtml.includes(
          '<link rel="canonical" href="https://dev.example.com/posts/p1" />',
        ),
        true,
      );
      assert.equal(browserHtml.includes('application/ld+json'), true);
      assert.equal(browserHtml.includes('<div id="root"></div>'), true);
      assert.equal(browserHtml.includes('data-edge-seo="post"'), false);

      // 1b. Duplicate Vary: User-Agent is not repeated, and wildcard Vary: * is respected
      const dupVaryBase = new Response(baseHtml, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          Vary: 'Accept-Encoding, user-agent',
        },
      });
      const dupVaryRes = applySeoRewriter(dupVaryBase, doc, 'GET', {
        injectFallbackHtml: false,
      });
      assert.equal(
        dupVaryRes.headers.get('Vary'),
        'Accept-Encoding, user-agent',
      );

      const wildcardVaryBase = new Response(baseHtml, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          Vary: '*',
        },
      });
      const wildcardVaryRes = applySeoRewriter(wildcardVaryBase, doc, 'GET', {
        injectFallbackHtml: false,
      });
      assert.equal(wildcardVaryRes.headers.get('Vary'), '*');

      // 2. Crawler request: full <head> SEO & JSON-LD AND #root fallbackHtml injected, with Vary: User-Agent
      const crawlerBase = new Response(baseHtml, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
      const crawlerRes = applySeoRewriter(crawlerBase, doc, 'GET', {
        injectFallbackHtml: true,
      });
      assert.equal(crawlerRes.status, 200);
      assert.equal(crawlerRes.headers.get('Vary'), 'User-Agent');
      const crawlerHtml = await crawlerRes.text();
      assert.equal(
        crawlerHtml.includes('<title>测试帖子 - 作者 | dev社区</title>'),
        true,
      );
      assert.equal(crawlerHtml.includes('application/ld+json'), true);
      assert.equal(
        crawlerHtml.includes(
          '<div id="root"><main data-edge-seo="post"><h1>测试帖子</h1></main></div>',
        ),
        true,
      );

      // 3. 404 status and HEAD request keep X-Robots-Tag and append Vary: User-Agent
      const notFoundDoc: SeoDocument = {
        status: 404,
        title: '帖子不存在 - dev社区',
        description: '您访问的帖子不存在或已被删除。',
        robots: 'noindex, nofollow',
        ogSiteName: 'dev社区',
        fallbackHtml:
          '<main data-edge-seo="not-found"><h1>帖子不存在</h1></main>',
        cacheControl: 'no-store',
      };
      const notFoundBase = new Response(baseHtml, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
      const notFoundBrowserRes = applySeoRewriter(
        notFoundBase,
        notFoundDoc,
        'GET',
        { injectFallbackHtml: false },
      );
      assert.equal(notFoundBrowserRes.status, 404);
      assert.equal(
        notFoundBrowserRes.headers.get('X-Robots-Tag'),
        'noindex, nofollow',
      );
      assert.equal(notFoundBrowserRes.headers.get('Vary'), 'User-Agent');
      const notFoundBrowserHtml = await notFoundBrowserRes.text();
      assert.equal(notFoundBrowserHtml.includes('<div id="root"></div>'), true);
      assert.equal(
        notFoundBrowserHtml.includes('data-edge-seo="not-found"'),
        false,
      );

      const headBase = new Response(baseHtml, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
      const headRes = applySeoRewriter(headBase, notFoundDoc, 'HEAD', {
        injectFallbackHtml: false,
      });
      assert.equal(headRes.status, 404);
      assert.equal(headRes.headers.get('Vary'), 'User-Agent');
      assert.equal(headRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
      assert.equal(await headRes.text(), '');
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
    }
  });
});

interface MockPostDetailRow {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  images_json?: string | null;
  tags_json: string;
  likes_count: number;
  comments_count: number;
  visible_comments_count?: number | null;
  created_at: string;
  updated_at: string | null;
  edited_at: string | null;
  language?: string | null;
  quoted_post_id: string | null;
  quoted_id: string | null;
  quoted_content: string | null;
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
}

function createPostMockD1(options: {
  siteName?: string;
  post?: MockPostDetailRow | null;
  comments?: Array<{
    id: string;
    content: string;
    images_json?: string | null;
    likes_count?: number | null;
    created_at: string;
    author_id: string;
    author_nickname: string;
    author_is_official?: number | null;
    author_is_bot?: number | null;
    hidden_by_author?: number;
    author_hide_from_logged_out?: number;
    author_status?: string;
  }>;
  commentReplies?: Array<{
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
    hidden_by_author?: number;
    author_hide_from_logged_out?: number;
    author_status?: string;
  }>;
  topicStats?: Array<{
    tag: string;
    posts_count: number;
    heat_score: number;
  }>;
  relatedPosts?: Array<{
    id: string;
    content: string;
    created_at: string;
    likes_count: number;
    comments_count: number;
    author_id: string;
    author_nickname: string;
    shared_tags_count?: number;
  }>;
}): { db: D1Database; batchCalls: () => number; queries: string[] } {
  let batchCount = 0;
  const queries: string[] = [];

  const getVisibleComments = (sql: string) => {
    const allComments = options.comments ?? [];
    const filtered = allComments.filter((comment) => {
      if (
        (sql.includes('c.hidden_by_author = 0') ||
          sql.includes('pc.hidden_by_author = 0')) &&
        (comment.hidden_by_author ?? 0) !== 0
      ) {
        return false;
      }
      if (
        (sql.includes("u.status = 'active'") ||
          sql.includes("cu.status = 'active'")) &&
        (comment.author_status ?? 'active') !== 'active'
      ) {
        return false;
      }
      if (
        (sql.includes('COALESCE(u.hide_from_logged_out, 0) = 0') ||
          sql.includes('COALESCE(cu.hide_from_logged_out, 0) = 0')) &&
        (comment.author_hide_from_logged_out ?? 0) !== 0
      ) {
        return false;
      }
      return true;
    });
    return filtered
      .slice()
      .sort((a, b) => {
        if (a.created_at !== b.created_at) {
          return a.created_at.localeCompare(b.created_at);
        }
        return a.id.localeCompare(b.id);
      })
      .slice(0, 15);
  };

  const db = {
    prepare(query: string) {
      const stmt = {
        query,
        params: [] as unknown[],
        bind(...values: unknown[]) {
          return { ...stmt, params: values };
        },
        async first() {
          queries.push(query);
          if (query.includes('FROM admin_config')) {
            return { site_name: options.siteName ?? 'dev社区' };
          }
          return null;
        },
      };
      return stmt as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      statements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      batchCount += 1;
      return statements.map((s) => {
        const sql = (s as unknown as { query?: string }).query ?? '';
        queries.push(sql);
        let results: unknown[] = [];
        if (sql.includes('FROM admin_config')) {
          results = [{ site_name: options.siteName ?? 'dev社区' }];
        } else if (sql.includes('FROM posts p')) {
          results = options.post ? [options.post] : [];
        } else if (sql.includes('CROSS JOIN comment_replies r')) {
          const visibleCommentIds = new Set(
            getVisibleComments(sql).map((comment) => comment.id),
          );
          const allReplies = options.commentReplies ?? [];
          const filtered = allReplies
            .filter((reply) => {
              if (!visibleCommentIds.has(reply.comment_id)) return false;
              if (
                sql.includes('r.hidden_by_author = 0') &&
                (reply.hidden_by_author ?? 0) !== 0
              ) {
                return false;
              }
              if (
                sql.includes("u.status = 'active'") &&
                (reply.author_status ?? 'active') !== 'active'
              ) {
                return false;
              }
              if (
                sql.includes('COALESCE(u.hide_from_logged_out, 0) = 0') &&
                (reply.author_hide_from_logged_out ?? 0) !== 0
              ) {
                return false;
              }
              return true;
            })
            .sort((a, b) => {
              if (a.created_at !== b.created_at) {
                return a.created_at.localeCompare(b.created_at);
              }
              return a.id.localeCompare(b.id);
            });
          const perCommentCounts = new Map<string, number>();
          const bounded: typeof filtered = [];
          for (const reply of filtered) {
            const count = perCommentCounts.get(reply.comment_id) ?? 0;
            if (count >= 3) continue;
            perCommentCounts.set(reply.comment_id, count + 1);
            bounded.push(reply);
            if (bounded.length >= 45) break;
          }
          results = bounded;
        } else if (sql.includes('FROM comments c')) {
          results = getVisibleComments(sql);
        } else if (sql.includes('JOIN topic_stats ts')) {
          results = options.topicStats ?? [];
        } else if (sql.includes('FROM post_tags pt1')) {
          results = options.relatedPosts ?? [];
        }
        return {
          results: results as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    batchCalls: () => batchCount,
    queries,
  };
}

function makeBasePostRow(
  overrides: Partial<MockPostDetailRow> = {},
): MockPostDetailRow {
  return {
    id: 'post-100',
    author_id: 'user-1',
    content: '边缘 SEO 结构化数据实践总结。详细记录了 Workers 优化方案。',
    image_url: '',
    images_json: null,
    tags_json: '[]',
    likes_count: 12,
    comments_count: 3,
    created_at: '2026-04-10T08:00:00.000Z',
    updated_at: '2026-04-10T08:00:00.000Z',
    edited_at: null,
    quoted_post_id: null,
    quoted_id: null,
    quoted_content: null,
    quoted_created_at: null,
    quoted_author_id: null,
    quoted_author_nickname: null,
    author_nickname: '架构师A',
    author_avatar_url: '',
    author_is_official: 0,
    author_official_badge: '',
    ...overrides,
  };
}

function extractAllJsonLdBlocks(html: string): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  const regex = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  for (const match of html.matchAll(regex)) {
    blocks.push(JSON.parse(match[1]) as Record<string, unknown>);
  }
  return blocks;
}

describe('buildHeadTagsHtml extended metadata and extraJsonLd', () => {
  it('outputs default og:locale, image alt tags, article timestamps, and ordered extraJsonLd blocks', () => {
    const html = buildHeadTagsHtml({
      status: 200,
      title: '测试文章 - dev社区',
      description: '测试摘要',
      canonicalUrl: 'https://dev.example.com/posts/p1',
      ogType: 'article',
      ogSiteName: 'dev社区',
      ogImage: 'https://dev.example.com/api/uploads/cover.png',
      ogImageAlt: '封面 "引号" & <tag>',
      articlePublishedTime: '2026-04-10T08:00:00.000Z',
      articleModifiedTime: '2026-04-11T09:30:00.000Z',
      twitterCard: 'summary_large_image',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'DiscussionForumPosting',
        headline: '测试文章',
      },
      extraJsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: '</script><script>alert(1)</script>',
              item: 'https://dev.example.com/',
            },
          ],
        },
      ],
      fallbackHtml: '<main></main>',
      cacheControl: 'public, max-age=60',
    });

    assert.equal(
      html.includes('<meta property="og:locale" content="zh_CN" />'),
      true,
    );
    assert.equal(
      html.includes(
        '<meta property="og:image:alt" content="封面 &quot;引号&quot; &amp; &lt;tag&gt;" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<meta name="twitter:image:alt" content="封面 &quot;引号&quot; &amp; &lt;tag&gt;" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<meta property="article:published_time" content="2026-04-10T08:00:00.000Z" />',
      ),
      true,
    );
    assert.equal(
      html.includes(
        '<meta property="article:modified_time" content="2026-04-11T09:30:00.000Z" />',
      ),
      true,
    );
    assert.equal(html.includes('</script><script>alert(1)'), false);

    const blocks = extractAllJsonLdBlocks(html);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0]['@type'], 'DiscussionForumPosting');
    assert.equal(blocks[1]['@type'], 'BreadcrumbList');
  });

  it('omits image alt without ogImage and omits article timestamps for non-article pages', () => {
    const html = buildHeadTagsHtml({
      status: 200,
      title: '首页 - dev社区',
      description: '社区首页',
      canonicalUrl: 'https://dev.example.com/',
      ogType: 'website',
      ogSiteName: 'dev社区',
      ogLocale: 'en_US',
      ogImage: null,
      ogImageAlt: '不应输出',
      articlePublishedTime: '2026-04-10T08:00:00.000Z',
      articleModifiedTime: '2026-04-11T09:30:00.000Z',
      fallbackHtml: '<main></main>',
      cacheControl: 'public, max-age=60',
    });

    assert.equal(
      html.includes('<meta property="og:locale" content="en_US" />'),
      true,
    );
    assert.equal(html.includes('og:image:alt'), false);
    assert.equal(html.includes('twitter:image:alt'), false);
    assert.equal(html.includes('article:published_time'), false);
    assert.equal(html.includes('article:modified_time'), false);
  });
});

describe('buildPostSeoDocument', () => {
  it('prefers edited_at over updated_at, renders edited time in fallbackHtml, and uses single db.batch', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        created_at: '2026-04-10T08:00:00.000Z',
        updated_at: '2026-04-10T10:00:00.000Z',
        edited_at: '2026-04-12T15:30:00.000Z',
      }),
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-100',
    );

    assert.equal(mock.batchCalls(), 1);
    const postQuery = mock.queries.find((q) => q.includes('FROM posts p'));
    assert.ok(postQuery);
    assert.equal(postQuery.includes('p.updated_at'), true);
    assert.equal(postQuery.includes('p.edited_at'), true);
    assert.equal(postQuery.includes('p.quoted_post_id'), true);
    assert.equal(
      postQuery.includes('LEFT JOIN posts qp ON qp.id = p.quoted_post_id'),
      true,
    );
    assert.equal(
      postQuery.includes('LEFT JOIN users qu ON qu.id = qp.author_id'),
      true,
    );

    assert.equal(doc.status, 200);
    assert.equal(doc.ogLocale, 'zh_CN');
    assert.equal(doc.articlePublishedTime, '2026-04-10T08:00:00.000Z');
    assert.equal(doc.articleModifiedTime, '2026-04-12T15:30:00.000Z');
    assert.deepEqual(doc.jsonLd?.mainEntityOfPage, {
      '@type': 'WebPage',
      '@id': 'https://dev.example.com/posts/post-100',
    });
    assert.equal(doc.jsonLd?.dateModified, '2026-04-12T15:30:00.000Z');
    assert.equal(
      doc.fallbackHtml.includes(
        '已编辑于 <time datetime="2026-04-12T15:30:00.000Z">2026-04-12T15:30:00.000Z</time>',
      ),
      true,
    );
  });

  it('falls back to updated_at when edited_at is null, and omits dateModified when both are missing', async () => {
    const withUpdatedMock = createPostMockD1({
      post: makeBasePostRow({
        updated_at: '2026-04-11T12:00:00.000Z',
        edited_at: null,
      }),
    });
    const withUpdatedDoc = await buildPostSeoDocument(
      withUpdatedMock.db,
      'https://dev.example.com',
      'post-100',
    );
    assert.equal(
      withUpdatedDoc.jsonLd?.dateModified,
      '2026-04-11T12:00:00.000Z',
    );
    assert.equal(
      withUpdatedDoc.articleModifiedTime,
      '2026-04-11T12:00:00.000Z',
    );
    assert.equal(withUpdatedDoc.fallbackHtml.includes('已编辑于'), false);

    const missingBothMock = createPostMockD1({
      post: makeBasePostRow({
        updated_at: null,
        edited_at: null,
      }),
    });
    const missingBothDoc = await buildPostSeoDocument(
      missingBothMock.db,
      'https://dev.example.com',
      'post-100',
    );
    assert.equal('dateModified' in (missingBothDoc.jsonLd ?? {}), false);
    assert.equal(missingBothDoc.articleModifiedTime, undefined);
    const headHtml = buildHeadTagsHtml(missingBothDoc);
    assert.equal(headHtml.includes('article:modified_time'), false);
    assert.equal(
      headHtml.includes(
        '<meta property="article:published_time" content="2026-04-10T08:00:00.000Z" />',
      ),
      true,
    );
  });

  it('includes sharedContent JSON-LD and blockquote fallback when quoted post exists', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        quoted_post_id: 'orig-42',
        quoted_id: 'orig-42',
        quoted_content:
          '原帖分享 Cloudflare D1 批处理优化心得。包含 <script>alert("q")</script> 特殊字符',
        quoted_created_at: '2026-04-08T06:00:00.000Z',
        quoted_author_id: 'user-orig',
        quoted_author_nickname: '原作者<B>&Co',
      }),
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-100',
    );

    const shared = doc.jsonLd?.sharedContent as Record<string, unknown>;
    assert.ok(shared);
    assert.equal(shared['@type'], 'DiscussionForumPosting');
    assert.equal(shared.url, 'https://dev.example.com/posts/orig-42');
    assert.equal(
      shared.headline,
      '原帖分享 Cloudflare D1 批处理优化心得。包含 <script>alert("q")</script>...',
    );
    assert.equal(shared.datePublished, '2026-04-08T06:00:00.000Z');
    assert.deepEqual(shared.author, {
      '@type': 'Person',
      name: '原作者<B>&Co',
      url: 'https://dev.example.com/users/user-orig',
    });

    assert.equal(
      doc.fallbackHtml.includes('<blockquote cite="/posts/orig-42">'),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        '<a href="/users/user-orig">原作者&lt;B&gt;&amp;Co</a>',
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes('<a href="/posts/orig-42">查看原帖</a>'),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes('<script>alert("q")</script>'),
      false,
    );
  });

  it('skips sharedContent and avoids dead link when quoted post is deleted', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        quoted_post_id: 'deleted-post-99',
        quoted_id: null,
        quoted_content: null,
        quoted_created_at: null,
        quoted_author_id: null,
        quoted_author_nickname: null,
      }),
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-100',
    );

    assert.equal('sharedContent' in (doc.jsonLd ?? {}), false);
    assert.equal(
      doc.fallbackHtml.includes(
        '<blockquote><p>引用的原帖已删除或不可见</p></blockquote>',
      ),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('deleted-post-99'), false);
  });

  it('emits image alt meta tags and BreadcrumbList with/without topic tags while preserving primary JSON-LD order', async () => {
    const taggedMock = createPostMockD1({
      post: makeBasePostRow({
        content: '带图与标签的 "SEO" <test> 帖子。正文内容',
        image_url: '/api/uploads/img12345',
        tags_json: JSON.stringify(['架构 & SEO', 'Cloudflare']),
      }),
      topicStats: [
        { tag: '架构 & SEO', posts_count: 8, heat_score: 120 },
        { tag: 'Cloudflare', posts_count: 5, heat_score: 80 },
      ],
    });

    const taggedDoc = await buildPostSeoDocument(
      taggedMock.db,
      'https://dev.example.com',
      'post-100',
    );

    assert.equal(taggedDoc.ogLocale, 'zh_CN');
    assert.equal(
      taggedDoc.ogImage,
      'https://dev.example.com/api/uploads/img12345',
    );
    assert.equal(
      taggedDoc.ogImageAlt,
      '带图与标签的 "SEO" <test> 帖子。正文内容',
    );
    assert.equal(taggedDoc.twitterCard, 'summary_large_image');

    assert.equal(taggedDoc.extraJsonLd?.length, 1);
    const taggedBreadcrumb = taggedDoc.extraJsonLd?.[0] as {
      '@type': string;
      itemListElement: Array<{ position: number; name: string; item: string }>;
    };
    assert.equal(taggedBreadcrumb['@type'], 'BreadcrumbList');
    assert.deepEqual(taggedBreadcrumb.itemListElement, [
      {
        '@type': 'ListItem',
        position: 1,
        name: '首页',
        item: 'https://dev.example.com/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: '#架构 & SEO',
        item: `https://dev.example.com/topics/${encodeURIComponent('架构 & SEO')}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: '带图与标签的 "SEO" <test> 帖子。正文内容',
        item: 'https://dev.example.com/posts/post-100',
      },
    ]);

    assert.equal(
      taggedDoc.fallbackHtml.includes('<nav aria-label="面包屑"><ol>'),
      true,
    );
    assert.equal(
      taggedDoc.fallbackHtml.includes(
        `<a href="/topics/${encodeURIComponent('架构 & SEO')}">#架构 &amp; SEO</a>`,
      ),
      true,
    );

    const headHtml = buildHeadTagsHtml(taggedDoc);
    assert.equal(
      headHtml.includes('<meta property="og:locale" content="zh_CN" />'),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta property="og:image:alt" content="带图与标签的 &quot;SEO&quot; &lt;test&gt; 帖子。正文内容" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:image:alt" content="带图与标签的 &quot;SEO&quot; &lt;test&gt; 帖子。正文内容" />',
      ),
      true,
    );

    const blocks = extractAllJsonLdBlocks(headHtml);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0]['@type'], 'DiscussionForumPosting');
    assert.equal(blocks[1]['@type'], 'BreadcrumbList');

    const untaggedMock = createPostMockD1({
      post: makeBasePostRow({
        content: '无标签帖子标题。正文内容',
        image_url: '',
        tags_json: '[]',
      }),
    });
    const untaggedDoc = await buildPostSeoDocument(
      untaggedMock.db,
      'https://dev.example.com',
      'post-100',
    );
    assert.equal(
      untaggedDoc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(untaggedDoc.ogImageAlt, '无标签帖子标题。正文内容 - dev社区');
    assert.equal(untaggedDoc.twitterCard, 'summary_large_image');
    const untaggedBreadcrumb = untaggedDoc.extraJsonLd?.[0] as {
      '@type': string;
      itemListElement: Array<{ position: number; name: string; item: string }>;
    };
    assert.deepEqual(untaggedBreadcrumb.itemListElement, [
      {
        '@type': 'ListItem',
        position: 1,
        name: '首页',
        item: 'https://dev.example.com/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: '无标签帖子标题。正文内容',
        item: 'https://dev.example.com/posts/post-100',
      },
    ]);
    assert.equal(
      untaggedDoc.fallbackHtml.includes(
        '<nav aria-label="面包屑"><ol><li><a href="/">首页</a></li><li aria-current="page">无标签帖子标题。正文内容</li></ol></nav>',
      ),
      true,
    );
  });

  it('falls back og:image and twitter:image to /og-default.png for coverless posts without adding SSR <img> or JSON-LD image', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        id: 'post-coverless-trend',
        content: '无图热点帖标题\n\n正文内容说明。',
        image_url: '',
        images_json: '[]',
      }),
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-coverless-trend',
    );

    assert.equal(
      doc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(doc.ogImageAlt, '无图热点帖标题 - dev社区');
    assert.equal(doc.twitterCard, 'summary_large_image');
    assert.equal('image' in (doc.jsonLd ?? {}), false);
    assert.equal(doc.fallbackHtml.includes('<img'), false);

    const headHtml = buildHeadTagsHtml(doc);
    assert.equal(
      headHtml.includes(
        `<meta property="og:image" content="https://dev.example.com${DEFAULT_OG_IMAGE_PATH}" />`,
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        `<meta name="twitter:image" content="https://dev.example.com${DEFAULT_OG_IMAGE_PATH}" />`,
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta property="og:image:alt" content="无图热点帖标题 - dev社区" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
      true,
    );
  });

  it('resolves multi-image lists with deduplication, scheme filtering, 4-image cap, and safe fallbacks', () => {
    const resolved = resolvePublicPostImages(
      JSON.stringify([
        { url: '/api/uploads/img-0001', alt: '第一张图' },
        { url: 'https://dev.example.com/api/uploads/img-0001', alt: '重复图' },
        { url: 'javascript:alert(1)', alt: '恶意协议' },
        { url: 'https://cdn.example.com/img-2.png', alt: '  第二张图  ' },
        { url: '/api/uploads/img-0003', alt: '' },
        { url: 'https://cdn.example.com/img-4.webp', alt: '第四张图' },
      ]),
      '/api/uploads/legacy-cover',
      'https://dev.example.com',
    );
    // parsePostImages caps raw entries at 4: img-0001, duplicate img-0001, javascript:alert(1), img-2
    assert.deepEqual(resolved, [
      { url: 'https://dev.example.com/api/uploads/img-0001', alt: '第一张图' },
      { url: 'https://cdn.example.com/img-2.png', alt: '第二张图' },
    ]);

    // Exactly 4 valid images + 5th truncated
    const fourImages = resolvePublicPostImages(
      JSON.stringify([
        { url: '/api/uploads/post-img-1', alt: '图1' },
        { url: '/api/uploads/post-img-2', alt: '图2' },
        { url: '/api/uploads/post-img-3', alt: '图3' },
        { url: '/api/uploads/post-img-4', alt: '图4' },
        { url: '/api/uploads/post-img-5', alt: '图5' },
      ]),
      '',
      'https://dev.example.com',
    );
    assert.equal(fourImages.length, 4);
    assert.equal(
      fourImages[3].url,
      'https://dev.example.com/api/uploads/post-img-4',
    );

    // Malformed JSON safely falls back to image_url
    assert.deepEqual(
      resolvePublicPostImages(
        '{malformed-json',
        '/api/uploads/legacy-1',
        'https://dev.example.com',
      ),
      [{ url: 'https://dev.example.com/api/uploads/legacy-1', alt: '' }],
    );

    // Invalid-only images_json safely falls back to valid image_url
    assert.deepEqual(
      resolvePublicPostImages(
        JSON.stringify([{ url: 'javascript:alert(1)', alt: 'bad' }]),
        '/api/uploads/legacy-2',
        'https://dev.example.com',
      ),
      [{ url: 'https://dev.example.com/api/uploads/legacy-2', alt: '' }],
    );
  });

  it('outputs all post images in JSON-LD, custom alt in OG/Twitter meta, and all figure images in fallbackHtml', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        content: '多图与自定义 Alt 帖子标题。这是正文详情',
        image_url: '/api/uploads/img-alpha',
        images_json: JSON.stringify([
          { url: '/api/uploads/img-alpha', alt: '封面 "架构图" & <v2>' },
          { url: 'https://cdn.example.com/img-b.png', alt: '第二张实拍图' },
          { url: '/api/uploads/img-gamma', alt: '   ' },
          { url: 'https://cdn.example.com/img-d.webp', alt: '第四张总结图' },
        ]),
      }),
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-100',
    );

    const postQuery = mock.queries.find((q) => q.includes('FROM posts p'));
    assert.ok(postQuery?.includes('p.images_json'));

    assert.deepEqual(doc.jsonLd?.image, [
      {
        '@type': 'ImageObject',
        url: 'https://dev.example.com/api/uploads/img-alpha',
        caption: '封面 "架构图" & <v2>',
        description: '封面 "架构图" & <v2>',
      },
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/img-b.png',
        caption: '第二张实拍图',
        description: '第二张实拍图',
      },
      {
        '@type': 'ImageObject',
        url: 'https://dev.example.com/api/uploads/img-gamma',
      },
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/img-d.webp',
        caption: '第四张总结图',
        description: '第四张总结图',
      },
    ]);
    assert.equal(doc.ogImage, 'https://dev.example.com/api/uploads/img-alpha');
    assert.equal(doc.ogImageAlt, '封面 "架构图" & <v2>');
    assert.equal(doc.twitterCard, 'summary_large_image');

    const headHtml = buildHeadTagsHtml(doc);
    assert.equal(
      headHtml.includes(
        '<meta property="og:image:alt" content="封面 &quot;架构图&quot; &amp; &lt;v2&gt;" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:image:alt" content="封面 &quot;架构图&quot; &amp; &lt;v2&gt;" />',
      ),
      true,
    );

    // All 4 images rendered in fallbackHtml with per-image alt (3rd falls back to headline)
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://dev.example.com/api/uploads/img-alpha" alt="封面 &quot;架构图&quot; &amp; &lt;v2&gt;" referrerpolicy="no-referrer" decoding="async" fetchpriority="high" /></figure>',
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://cdn.example.com/img-b.png" alt="第二张实拍图" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://dev.example.com/api/uploads/img-gamma" alt="多图与自定义 Alt 帖子标题。这是正文详情" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://cdn.example.com/img-d.webp" alt="第四张总结图" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
      true,
    );
  });

  it('preserves legacy image_url fallback and tolerates malformed images_json in post SEO', async () => {
    const legacyMock = createPostMockD1({
      post: makeBasePostRow({
        content: '历史单图帖子标题。正文',
        image_url: '/api/uploads/legacy-single',
        images_json: null,
      }),
    });
    const legacyDoc = await buildPostSeoDocument(
      legacyMock.db,
      'https://dev.example.com',
      'post-100',
    );
    assert.deepEqual(legacyDoc.jsonLd?.image, [
      {
        '@type': 'ImageObject',
        url: 'https://dev.example.com/api/uploads/legacy-single',
      },
    ]);
    assert.equal(
      legacyDoc.ogImage,
      'https://dev.example.com/api/uploads/legacy-single',
    );
    assert.equal(legacyDoc.ogImageAlt, '历史单图帖子标题。正文');
    assert.equal(
      legacyDoc.fallbackHtml.includes(
        '<figure><img src="https://dev.example.com/api/uploads/legacy-single" alt="历史单图帖子标题。正文" referrerpolicy="no-referrer" decoding="async" fetchpriority="high" /></figure>',
      ),
      true,
    );
    assert.equal(legacyDoc.fallbackHtml.includes('loading="lazy"'), false);

    const brokenMock = createPostMockD1({
      post: makeBasePostRow({
        content: '损坏 JSON 容错测试。正文',
        image_url: 'https://cdn.example.com/fallback.png',
        images_json: '{not-valid-json',
      }),
    });
    const brokenDoc = await buildPostSeoDocument(
      brokenMock.db,
      'https://dev.example.com',
      'post-100',
    );
    assert.deepEqual(brokenDoc.jsonLd?.image, [
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/fallback.png',
      },
    ]);
    assert.equal(brokenDoc.ogImage, 'https://cdn.example.com/fallback.png');
    assert.equal(brokenDoc.ogImageAlt, '损坏 JSON 容错测试。正文');
    assert.equal(
      brokenDoc.fallbackHtml.includes(
        '<figure><img src="https://cdn.example.com/fallback.png" alt="损坏 JSON 容错测试。正文" referrerpolicy="no-referrer" decoding="async" fetchpriority="high" /></figure>',
      ),
      true,
    );
  });

  it('preserves core entities across title, og:title, twitter:title, h1, breadcrumb, and JSON-LD headline for short-hook hotspot posts', async () => {
    const hotspotContent =
      '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型，仅 15.5 万参数\n\n第二段补充实现细节。';
    const expectedHeadline =
      '把 AI 聊天塞进 98KB！开发者在 Casio fx-9750GIII 图形计算器离线跑起 USTM-1 模型...';
    const mock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-casio-ustm1',
        author_nickname: '热点观察',
        content: hotspotContent,
        tags_json: JSON.stringify(['AI']),
      }),
      topicStats: [{ tag: 'AI', posts_count: 10, heat_score: 200 }],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-casio-ustm1',
    );
    assert.equal(doc.title, `${expectedHeadline} - 热点观察 | dev社区`);
    assert.equal(doc.jsonLd?.headline, expectedHeadline);

    const headHtml = buildHeadTagsHtml(doc);
    assert.equal(
      headHtml.includes(
        `<meta property="og:title" content="${expectedHeadline} - 热点观察 | dev社区" />`,
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        `<meta name="twitter:title" content="${expectedHeadline} - 热点观察 | dev社区" />`,
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(`<h1>${expectedHeadline}</h1>`),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        `<li aria-current="page">${expectedHeadline}</li>`,
      ),
      true,
    );
  });

  it('extracts cover og:image from images_json on home and topic SEO pages when image_url is empty', async () => {
    const homeMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-multi-home',
          author_id: 'u-1',
          content: '首页仅含 images_json 的多图帖子',
          image_url: '',
          images_json: JSON.stringify([
            { url: '/api/uploads/home-multi-1', alt: '首页首图' },
            { url: '/api/uploads/home-multi-2', alt: '首页次图' },
          ]),
          tags_json: '[]',
          likes_count: 5,
          comments_count: 1,
          created_at: '2026-05-01T01:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
    });
    const homeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
    );
    assert.equal(homeMock.statements[2].sql.includes('p.images_json'), true);
    assert.equal(
      homeDoc.ogImage,
      'https://dev.example.com/api/uploads/home-multi-1',
    );
    assert.equal(homeDoc.twitterCard, 'summary_large_image');

    const topicMock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: FEED_PAGE_SIZE + 2,
      posts: [
        {
          id: 'p-topic-text',
          author_id: 'u-1',
          content: '当前页无图帖子',
          image_url: '',
          images_json: '[]',
          tags_json: '["SEO"]',
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-05-01T01:00:00.000Z',
          author_nickname: '作者B',
        },
      ],
      fallbackImages: [
        {
          image_url: '',
          images_json: JSON.stringify([
            { url: '/api/uploads/topic-multi-cover', alt: '话题封面' },
          ]),
        },
      ],
    });
    const topicDoc = await buildTopicSeoDocument(
      topicMock.db,
      'https://dev.example.com',
      'SEO',
      new URLSearchParams('page=2'),
    );
    assert.equal(topicMock.statements[2].sql.includes('p.images_json'), true);
    assert.equal(topicMock.fallbackImageCalls(), 1);
    assert.equal(
      topicDoc.ogImage,
      'https://dev.example.com/api/uploads/topic-multi-cover',
    );
    assert.equal(topicDoc.twitterCard, 'summary_large_image');
  });
});

describe('RSS autodiscovery link tags in edge SEO documents', () => {
  it('injects site-wide RSS autodiscovery link on home and post detail pages', async () => {
    const homeMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-1',
          author_id: 'u-1',
          content: '首页动态测试',
          image_url: '',
          tags_json: '["AI"]',
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-23T00:00:00Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const homeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://community.example.com',
    );
    const homeHead = buildHeadTagsHtml(homeDoc);
    assert.ok(
      homeHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="极客社区 - 最新动态 RSS" href="https://community.example.com/rss.xml" />',
      ),
    );
    assert.ok(homeDoc.fallbackHtml.includes('href="/rss.xml"'));

    const postMock = createPostMockD1({
      siteName: '极客社区',
      post: makeBasePostRow({ id: 'p-1' }),
    });
    const postDoc = await buildPostSeoDocument(
      postMock.db,
      'https://community.example.com',
      'p-1',
    );
    const postHead = buildHeadTagsHtml(postDoc);
    assert.ok(
      postHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="极客社区 - 最新动态 RSS" href="https://community.example.com/rss.xml" />',
      ),
    );
  });

  it('injects both site-wide and topic-specific RSS links on valid topic pages, and omits topic RSS on 404 topics', async () => {
    const validTopicMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 2,
      posts: [
        {
          id: 'p-1',
          author_id: 'u-1',
          content: '人工智能最新进展',
          image_url: '',
          tags_json: '["人工智能"]',
          likes_count: 3,
          comments_count: 1,
          created_at: '2026-12-23T01:00:00Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const validTopicDoc = await buildTopicSeoDocument(
      validTopicMock.db,
      'https://community.example.com',
      '人工智能',
    );
    assert.equal(validTopicDoc.status, 200);
    const validHead = buildHeadTagsHtml(validTopicDoc);
    assert.ok(
      validHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="极客社区 - 最新动态 RSS" href="https://community.example.com/rss.xml" />',
      ),
    );
    assert.ok(
      validHead.includes(
        `<link rel="alternate" type="application/rss+xml" title="#人工智能 - 极客社区 RSS" href="https://community.example.com/topics/${encodeURIComponent('人工智能')}/rss.xml" />`,
      ),
    );
    assert.ok(
      validTopicDoc.fallbackHtml.includes(
        `href="/topics/${encodeURIComponent('人工智能')}/rss.xml"`,
      ),
    );

    const missingTopicMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 0,
      posts: [],
    });
    const missingTopicDoc = await buildTopicSeoDocument(
      missingTopicMock.db,
      'https://community.example.com',
      '不存在的话题',
    );
    assert.equal(missingTopicDoc.status, 404);
    const missingHead = buildHeadTagsHtml(missingTopicDoc);
    assert.ok(
      missingHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="极客社区 - 最新动态 RSS" href="https://community.example.com/rss.xml" />',
      ),
    );
    assert.ok(!missingHead.includes('/topics/'));
  });

  it('injects both site-wide and user personal RSS links on public user profiles, and only site-wide RSS on private profiles', async () => {
    assert.equal(
      buildUserRssUrl('https://community.example.com/', 'u-alice'),
      'https://community.example.com/users/u-alice/rss.xml',
    );
    assert.deepEqual(
      buildUserRssFeedLink(
        'https://community.example.com',
        '极客社区',
        'u-alice',
        'Alice',
      ),
      {
        title: 'Alice的动态 - 极客社区 RSS',
        href: 'https://community.example.com/users/u-alice/rss.xml',
      },
    );

    const publicUserMock = createUserMockD1({
      siteName: '极客社区',
      user: {
        id: 'u-alice',
        nickname: 'Alice',
        bio: 'Web 开发者',
        avatar_url: '',
        created_at: '2026-12-01T00:00:00Z',
        is_private: 0,
      },
      postsCount: 2,
      followersCount: 10,
      followingCount: 5,
      recentPosts: [],
    });
    const publicUserDoc = await buildUserSeoDocument(
      publicUserMock.db,
      'https://community.example.com',
      'u-alice',
    );
    assert.equal(publicUserDoc.status, 200);
    const publicHead = buildHeadTagsHtml(publicUserDoc);
    assert.ok(
      publicHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="极客社区 - 最新动态 RSS" href="https://community.example.com/rss.xml" />',
      ),
    );
    assert.ok(
      publicHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="Alice的动态 - 极客社区 RSS" href="https://community.example.com/users/u-alice/rss.xml" />',
      ),
    );
    assert.ok(
      publicUserDoc.fallbackHtml.includes(
        'href="/users/u-alice/rss.xml" type="application/rss+xml"',
      ),
    );

    const privateUserMock = createUserMockD1({
      siteName: '极客社区',
      user: {
        id: 'u-secret',
        nickname: 'SecretUser',
        bio: '私密简介',
        avatar_url: '',
        created_at: '2026-12-01T00:00:00Z',
        is_private: 1,
      },
    });
    const privateUserDoc = await buildUserSeoDocument(
      privateUserMock.db,
      'https://community.example.com',
      'u-secret',
    );
    assert.equal(privateUserDoc.status, 200);
    const privateHead = buildHeadTagsHtml(privateUserDoc);
    assert.ok(
      privateHead.includes(
        '<link rel="alternate" type="application/rss+xml" title="极客社区 - 最新动态 RSS" href="https://community.example.com/rss.xml" />',
      ),
    );
    assert.ok(!privateHead.includes('/users/u-secret/rss.xml'));
    assert.ok(!privateUserDoc.fallbackHtml.includes('/users/u-secret/rss.xml'));
  });

  it('deduplicates static RSS link in base HTML when applySeoRewriter runs', async () => {
    const removedSelectors: string[] = [];
    const appendedChunks: string[] = [];
    const OriginalHTMLRewriter = (
      globalThis as unknown as { HTMLRewriter?: unknown }
    ).HTMLRewriter;

    class MockHTMLRewriter {
      private handlers = new Map<string, { element: (el: unknown) => void }>();

      on(selector: string, handler: { element: (el: unknown) => void }) {
        this.handlers.set(selector, handler);
        return this;
      }

      transform(res: Response) {
        const removeHandler = this.handlers.get(
          'link[rel="alternate"][type="application/rss+xml"]',
        );
        if (removeHandler) {
          removeHandler.element({
            remove() {
              removedSelectors.push(
                'link[rel="alternate"][type="application/rss+xml"]',
              );
            },
          });
        }
        const headHandler = this.handlers.get('head');
        if (headHandler) {
          headHandler.element({
            append(content: string) {
              appendedChunks.push(content);
            },
          });
        }
        return res;
      }
    }

    (globalThis as unknown as { HTMLRewriter: unknown }).HTMLRewriter =
      MockHTMLRewriter;
    try {
      const baseRes = new Response(
        '<!doctype html><html><head><title>dev社区</title><link rel="alternate" type="application/rss+xml" href="/rss.xml" /></head><body><div id="root"></div></body></html>',
        {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        },
      );

      const doc: SeoDocument = {
        status: 200,
        title: 'dev社区',
        description: 'desc',
        canonicalUrl: 'https://community.example.com/',
        rssFeeds: [
          {
            title: 'dev社区 - 最新动态 RSS',
            href: 'https://community.example.com/rss.xml',
          },
        ],
        ogSiteName: 'dev社区',
        fallbackHtml: '<main></main>',
        cacheControl: 'public, max-age=60',
      };

      applySeoRewriter(baseRes, doc, 'GET');
      assert.deepEqual(removedSelectors, [
        'link[rel="alternate"][type="application/rss+xml"]',
      ]);
      assert.equal(appendedChunks.length, 1);
      assert.ok(
        appendedChunks[0].includes(
          'href="https://community.example.com/rss.xml"',
        ),
      );
    } finally {
      (globalThis as unknown as { HTMLRewriter: unknown }).HTMLRewriter =
        OriginalHTMLRewriter;
    }
  });
});

function createUserMockD1(options: {
  siteName?: string;
  user?: {
    id: string;
    nickname: string;
    bio: string;
    avatar_url: string;
    banner_url?: string;
    links_json?: string;
    created_at: string;
    is_private?: number;
    is_official?: number;
    official_badge?: string;
    is_bot?: number | null;
  } | null;
  postsCount?: number;
  followersCount?: number;
  followingCount?: number;
  recentPosts?: Array<{
    id: string;
    content: string;
    tags_json: string;
    likes_count: number;
    comments_count: number;
    created_at: string;
  }>;
  featuredTags?: Array<{
    tag: string;
  }>;
  indexableTags?: string[];
}): {
  db: D1Database;
  batchCalls: () => number;
  queries: string[];
  statements: RecordedStatement[];
} {
  let batchCount = 0;
  const queries: string[] = [];
  const statements: RecordedStatement[] = [];

  const db = {
    prepare(query: string) {
      const makeStmt = (params: unknown[]) => ({
        query,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first() {
          queries.push(query);
          statements.push({ sql: query, params });
          if (query.includes('FROM admin_config')) {
            return { site_name: options.siteName ?? 'dev社区' };
          }
          return null;
        },
        async all() {
          queries.push(query);
          statements.push({ sql: query, params });
          if (query.includes('FROM topic_stats')) {
            const requested = new Set(
              params.slice(2).map((value) => String(value)),
            );
            const allowed = options.indexableTags ?? [];
            return {
              results: allowed
                .filter((tag) => requested.has(tag))
                .map((tag) => ({ tag })),
              success: true,
              meta: {} as D1Result['meta'],
            };
          }
          return {
            results: [],
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
      });
      return makeStmt([]) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(
      batchStatements: D1PreparedStatement[],
    ): Promise<D1Result<T>[]> {
      batchCount += 1;
      return batchStatements.map((s) => {
        const typed = s as unknown as { query?: string; params?: unknown[] };
        const sql = typed.query ?? '';
        const params = typed.params ?? [];
        queries.push(sql);
        statements.push({ sql, params });
        let results: unknown[] = [];
        if (sql.includes('FROM admin_config')) {
          results = [{ site_name: options.siteName ?? 'dev社区' }];
        } else if (sql.includes('FROM users u')) {
          results = options.user ? [options.user] : [];
        } else if (
          sql.includes('COUNT(*)') &&
          sql.includes('FROM posts WHERE author_id')
        ) {
          results = [{ cnt: options.postsCount ?? 0 }];
        } else if (
          sql.includes('COUNT(*)') &&
          sql.includes('following_id = ?')
        ) {
          results = [{ cnt: options.followersCount ?? 0 }];
        } else if (
          sql.includes('COUNT(*)') &&
          sql.includes('follower_id = ?')
        ) {
          results = [{ cnt: options.followingCount ?? 0 }];
        } else if (sql.includes('FROM posts') && sql.includes('LIMIT 12')) {
          results = options.recentPosts ?? [];
        } else if (sql.includes('FROM user_featured_tags')) {
          results = options.featuredTags ?? [];
        }
        return {
          results: results as T[],
          success: true,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    batchCalls: () => batchCount,
    queries,
    statements,
  };
}

describe('visitor-mode metadata parity for browser vs crawler', () => {
  it('produces identical home page head metadata and JSON-LD in browser and crawler modes while omitting fallbackHtml for browsers', async () => {
    const homeSnapshot = {
      siteName: '极客社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 10,
      posts: [
        {
          id: 'p-cover',
          author_id: 'u-1',
          content: '首页精选动态。包含封面图与完整摘要。',
          image_url: '/api/uploads/home-cover-1',
          images_json: null,
          tags_json: JSON.stringify(['Cloudflare']),
          likes_count: 18,
          comments_count: 4,
          created_at: '2026-04-10T08:00:00.000Z',
          author_nickname: '架构师A',
        },
      ],
    };

    const browserMock = createMockHomeDb(homeSnapshot);
    const crawlerMock = createMockHomeDb(homeSnapshot);

    const browserDoc = await buildHomeSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'browser' },
    );
    const crawlerDoc = await buildHomeSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );

    assert.equal(browserMock.getBatchCalls(), 1);
    assert.equal(browserDoc.status, crawlerDoc.status);
    assert.equal(browserDoc.title, crawlerDoc.title);
    assert.equal(browserDoc.description, crawlerDoc.description);
    assert.equal(browserDoc.canonicalUrl, crawlerDoc.canonicalUrl);
    assert.equal(browserDoc.prevUrl, crawlerDoc.prevUrl);
    assert.equal(browserDoc.nextUrl, 'https://dev.example.com/?page=2');
    assert.equal(browserDoc.nextUrl, crawlerDoc.nextUrl);
    assert.equal(
      browserDoc.ogImage,
      'https://dev.example.com/api/uploads/home-cover-1',
    );
    assert.equal(browserDoc.ogImage, crawlerDoc.ogImage);
    assert.equal(browserDoc.twitterCard, 'summary_large_image');
    assert.equal(browserDoc.twitterCard, crawlerDoc.twitterCard);
    assert.deepEqual(browserDoc.jsonLd, crawlerDoc.jsonLd);
    assert.equal(browserDoc.fallbackHtml, '');
    assert.ok(crawlerDoc.fallbackHtml.includes('data-edge-seo="home"'));

    const page999Mock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 5,
      posts: [],
    });
    const page999Doc = await buildHomeSeoDocument(
      page999Mock.db,
      'https://dev.example.com',
      new URLSearchParams('page=999'),
      { visitorMode: 'browser' },
    );
    assert.equal(page999Doc.robots, 'noindex, follow');
    assert.equal(page999Doc.nextUrl, undefined);
    assert.equal(
      page999Doc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(page999Doc.twitterCard, 'summary_large_image');
    assert.equal(page999Doc.fallbackHtml, '');
  });

  it('home browser mode eliminates COUNT(*), projects only image columns with LIMIT+1, and matches crawler metadata across pagination and sentinel boundaries', async () => {
    const makeHomePost = (
      index: number,
      overrides?: Partial<{
        image_url: string | null;
        images_json: string | null;
      }>,
    ) => ({
      id: `p-home-${index}`,
      author_id: 'u-1',
      content: `第 ${index} 条首页测试动态正文，包含大量不需要在浏览器模式拉取的文本内容。`,
      image_url: overrides?.image_url ?? null,
      images_json: overrides?.images_json ?? null,
      tags_json: JSON.stringify(['Cloudflare', 'D1']),
      likes_count: 100 - index,
      comments_count: 10,
      created_at: `2026-04-${String(Math.max(1, 28 - Math.floor(index / 2))).padStart(2, '0')}T08:00:00.000Z`,
      author_nickname: '架构师A',
    });

    const assertHomeMetadataParity = (
      browserDoc: SeoDocument,
      crawlerDoc: SeoDocument,
    ) => {
      assert.equal(browserDoc.status, crawlerDoc.status);
      assert.equal(browserDoc.title, crawlerDoc.title);
      assert.equal(browserDoc.description, crawlerDoc.description);
      assert.equal(browserDoc.canonicalUrl, crawlerDoc.canonicalUrl);
      assert.equal(browserDoc.prevUrl, crawlerDoc.prevUrl);
      assert.equal(browserDoc.nextUrl, crawlerDoc.nextUrl);
      assert.equal(browserDoc.robots, crawlerDoc.robots);
      assert.equal(browserDoc.ogImage, crawlerDoc.ogImage);
      assert.equal(browserDoc.ogImageAlt, crawlerDoc.ogImageAlt);
      assert.equal(browserDoc.twitterCard, crawlerDoc.twitterCard);
      assert.deepEqual(browserDoc.jsonLd, crawlerDoc.jsonLd);
      assert.deepEqual(browserDoc.extraJsonLd, crawlerDoc.extraJsonLd);
      assert.equal(browserDoc.fallbackHtml, '');
      assert.ok(crawlerDoc.fallbackHtml.includes('data-edge-seo="home"'));
    };

    const assertBrowserQueryShape = (
      mock: ReturnType<typeof createMockHomeDb>,
      expectedOffset: number,
    ) => {
      assert.equal(mock.getBatchCalls(), 1);
      assert.equal(mock.statements.length, 2);
      assert.equal(
        mock.statements.some((s) => s.sql.includes('COUNT(*)')),
        false,
        'browser mode must not run COUNT(*)',
      );
      const postsStmt = mock.statements.find((s) =>
        s.sql.includes('FROM posts p'),
      );
      assert.ok(postsStmt, 'expected lightweight posts projection statement');
      assert.ok(postsStmt.sql.includes('p.image_url'));
      assert.ok(postsStmt.sql.includes('p.images_json'));
      assert.equal(
        postsStmt.sql.includes('p.content'),
        false,
        'browser mode must not select p.content',
      );
      assert.equal(
        postsStmt.sql.includes('p.tags_json'),
        false,
        'browser mode must not select p.tags_json',
      );
      assert.deepEqual(postsStmt.params, [
        HOME_SEO_PAGE_SIZE + 1,
        expectedOffset,
      ]);
    };

    // 1. Multi-page feed (45 posts): page 1, middle page 2, last page 3, out-of-range page 999
    const totalMultiPage = HOME_SEO_PAGE_SIZE * 2 + 5;
    const multiPagePosts = Array.from({ length: totalMultiPage }, (_, idx) => {
      if (idx === 0) {
        return makeHomePost(idx + 1, {
          images_json: JSON.stringify([
            { url: '/api/uploads/p1-hero', alt: '第1页封面说明' },
          ]),
        });
      }
      if (idx === HOME_SEO_PAGE_SIZE) {
        return makeHomePost(idx + 1, {
          image_url: '/api/uploads/p2-hero',
        });
      }
      if (idx === HOME_SEO_PAGE_SIZE * 2 + 1) {
        return makeHomePost(idx + 1, {
          images_json: JSON.stringify([
            { url: '/api/uploads/p3-hero', alt: '末页封面说明' },
          ]),
        });
      }
      return makeHomePost(idx + 1);
    });

    for (const [pageNum, expectedPrev, expectedNext, expectedRobots] of [
      [1, undefined, 'https://dev.example.com/?page=2', undefined],
      [
        2,
        'https://dev.example.com/',
        'https://dev.example.com/?page=3',
        undefined,
      ],
      [3, 'https://dev.example.com/?page=2', undefined, undefined],
      [999, undefined, undefined, 'noindex, follow'],
    ] as const) {
      const params =
        pageNum === 1
          ? new URLSearchParams()
          : new URLSearchParams(`page=${pageNum}`);
      const browserMock = createMockHomeDb({
        siteName: '极客社区',
        totalPosts: totalMultiPage,
        posts: multiPagePosts,
      });
      const crawlerMock = createMockHomeDb({
        siteName: '极客社区',
        totalPosts: totalMultiPage,
        posts: multiPagePosts,
      });

      const browserDoc = await buildHomeSeoDocument(
        browserMock.db,
        'https://dev.example.com',
        params,
        { visitorMode: 'browser' },
      );
      const crawlerDoc = await buildHomeSeoDocument(
        crawlerMock.db,
        'https://dev.example.com',
        params,
        { visitorMode: 'crawler' },
      );

      assertBrowserQueryShape(browserMock, (pageNum - 1) * HOME_SEO_PAGE_SIZE);
      assert.equal(
        crawlerMock.statements.some((s) => s.sql.includes('COUNT(*)')),
        true,
        'crawler mode should keep COUNT(*) for full pagination navigation',
      );
      assertHomeMetadataParity(browserDoc, crawlerDoc);
      assert.equal(browserDoc.prevUrl, expectedPrev);
      assert.equal(browserDoc.nextUrl, expectedNext);
      assert.equal(browserDoc.robots, expectedRobots);
    }

    // 2. Exact page size (20 posts): must NOT emit nextUrl
    const exactPagePosts = Array.from({ length: HOME_SEO_PAGE_SIZE }, (_, i) =>
      makeHomePost(i + 1),
    );
    const exactBrowserMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: HOME_SEO_PAGE_SIZE,
      posts: exactPagePosts,
    });
    const exactCrawlerMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: HOME_SEO_PAGE_SIZE,
      posts: exactPagePosts,
    });
    const exactBrowserDoc = await buildHomeSeoDocument(
      exactBrowserMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'browser' },
    );
    const exactCrawlerDoc = await buildHomeSeoDocument(
      exactCrawlerMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assertBrowserQueryShape(exactBrowserMock, 0);
    assertHomeMetadataParity(exactBrowserDoc, exactCrawlerDoc);
    assert.equal(exactBrowserDoc.nextUrl, undefined);

    // 3. 21st sentinel row has an image while rows 1..20 have none: must slice before findFirstPublicOgImage
    const sentinelPosts = Array.from(
      { length: HOME_SEO_PAGE_SIZE + 1 },
      (_, i) =>
        i === HOME_SEO_PAGE_SIZE
          ? makeHomePost(i + 1, {
              image_url: '/api/uploads/sentinel-21st-only',
            })
          : makeHomePost(i + 1),
    );
    const sentinelBrowserMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 1,
      posts: sentinelPosts,
    });
    const sentinelCrawlerMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: HOME_SEO_PAGE_SIZE + 1,
      posts: sentinelPosts,
    });
    const sentinelBrowserDoc = await buildHomeSeoDocument(
      sentinelBrowserMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'browser' },
    );
    const sentinelCrawlerDoc = await buildHomeSeoDocument(
      sentinelCrawlerMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assertBrowserQueryShape(sentinelBrowserMock, 0);
    assertHomeMetadataParity(sentinelBrowserDoc, sentinelCrawlerDoc);
    assert.equal(sentinelBrowserDoc.nextUrl, 'https://dev.example.com/?page=2');
    assert.equal(
      sentinelBrowserDoc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
      '21st sentinel row image must not leak into page 1 ogImage',
    );

    // 4. Empty feed: page 1 is indexable with default OG image; page 2 is out-of-range noindex
    for (const [pageQuery, expectedRobots] of [
      ['', undefined],
      ['page=2', 'noindex, follow'],
    ] as const) {
      const emptyBrowserMock = createMockHomeDb({
        siteName: '极客社区',
        totalPosts: 0,
        posts: [],
      });
      const emptyCrawlerMock = createMockHomeDb({
        siteName: '极客社区',
        totalPosts: 0,
        posts: [],
      });
      const emptyBrowserDoc = await buildHomeSeoDocument(
        emptyBrowserMock.db,
        'https://dev.example.com',
        new URLSearchParams(pageQuery),
        { visitorMode: 'browser' },
      );
      const emptyCrawlerDoc = await buildHomeSeoDocument(
        emptyCrawlerMock.db,
        'https://dev.example.com',
        new URLSearchParams(pageQuery),
        { visitorMode: 'crawler' },
      );
      assertBrowserQueryShape(
        emptyBrowserMock,
        pageQuery ? HOME_SEO_PAGE_SIZE : 0,
      );
      assertHomeMetadataParity(emptyBrowserDoc, emptyCrawlerDoc);
      assert.equal(emptyBrowserDoc.robots, expectedRobots);
      assert.equal(emptyBrowserDoc.canonicalUrl, 'https://dev.example.com/');
      assert.equal(emptyBrowserDoc.prevUrl, undefined);
      assert.equal(emptyBrowserDoc.nextUrl, undefined);
      assert.equal(
        emptyBrowserDoc.ogImage,
        `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
      );
    }
  });

  it('produces identical post detail head metadata and JSON-LD (including sharedContent and comments) in browser and crawler modes while omitting fallbackHtml for browsers', async () => {
    const postSnapshot = {
      siteName: '极客社区',
      post: makeBasePostRow({
        id: 'post-parity-1',
        content: '双模式一致帖子标题。正文详情内容',
        image_url: '/api/uploads/cover-1',
        tags_json: JSON.stringify(['Cloudflare']),
        quoted_post_id: 'post-quoted-1',
        quoted_id: 'post-quoted-1',
        quoted_content: '被引用的原帖标题。原帖详细内容',
        quoted_created_at: '2026-04-09T08:00:00.000Z',
        quoted_author_id: 'u-quoted',
        quoted_author_nickname: '原作者',
      }),
      comments: [
        {
          id: 'c-1',
          content: '结构化数据中应保留的评论内容',
          created_at: '2026-04-10T09:00:00.000Z',
          author_id: 'u-2',
          author_nickname: '评论者',
        },
      ],
    };

    const browserMock = createPostMockD1(postSnapshot);
    const crawlerMock = createPostMockD1(postSnapshot);

    const browserDoc = await buildPostSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'post-parity-1',
      { visitorMode: 'browser' },
    );
    const crawlerDoc = await buildPostSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'post-parity-1',
      { visitorMode: 'crawler' },
    );

    assert.equal(browserMock.batchCalls(), 1);
    assert.equal(browserDoc.status, crawlerDoc.status);
    assert.equal(browserDoc.title, crawlerDoc.title);
    assert.equal(browserDoc.description, crawlerDoc.description);
    assert.equal(browserDoc.canonicalUrl, crawlerDoc.canonicalUrl);
    assert.equal(browserDoc.ogImage, crawlerDoc.ogImage);
    assert.equal(browserDoc.ogImageAlt, crawlerDoc.ogImageAlt);
    assert.equal(browserDoc.twitterCard, crawlerDoc.twitterCard);
    assert.deepEqual(browserDoc.jsonLd, crawlerDoc.jsonLd);
    assert.deepEqual(browserDoc.extraJsonLd, crawlerDoc.extraJsonLd);
    assert.ok(browserDoc.jsonLd?.sharedContent);
    const browserComments = browserDoc.jsonLd?.comment;
    assert.ok(Array.isArray(browserComments));
    assert.equal(browserComments.length, 1);
    assert.equal(browserDoc.fallbackHtml, '');
    assert.ok(crawlerDoc.fallbackHtml.includes('data-edge-seo="post"'));

    const missingMock = createPostMockD1({ siteName: '极客社区', post: null });
    const missingDoc = await buildPostSeoDocument(
      missingMock.db,
      'https://dev.example.com',
      'missing-post',
      { visitorMode: 'browser' },
    );
    assert.equal(missingDoc.status, 404);
    assert.equal(missingDoc.fallbackHtml, '');
  });

  it('produces identical user profile head metadata and JSON-LD in browser and crawler modes while skipping recent-posts query and fallbackHtml for browsers', async () => {
    const userSnapshot = {
      siteName: '极客社区',
      user: {
        id: 'user-42',
        nickname: '测试工程师',
        bio: '',
        avatar_url: '/api/uploads/avatar-42',
        created_at: '2026-03-01T00:00:00.000Z',
        is_official: 1,
        official_badge: '官方',
      },
      postsCount: 25,
      followersCount: 100,
      followingCount: 12,
      recentPosts: [
        {
          id: 'p-1',
          content: '近期动态标题。内容',
          tags_json: '["SEO"]',
          likes_count: 5,
          comments_count: 2,
          created_at: '2026-04-01T00:00:00.000Z',
        },
      ],
    };

    const browserMock = createUserMockD1(userSnapshot);
    const crawlerMock = createUserMockD1(userSnapshot);

    const browserDoc = await buildUserSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'user-42',
      { visitorMode: 'browser' },
    );
    const crawlerDoc = await buildUserSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'user-42',
      { visitorMode: 'crawler' },
    );

    assert.equal(browserMock.batchCalls(), 1);
    assert.equal(browserMock.queries.length, 4);
    assert.equal(
      browserMock.queries.some((q) => q.includes('LIMIT 12')),
      false,
    );
    assert.equal(
      browserMock.queries.some((q) =>
        q.includes('LEFT JOIN official_accounts oa ON oa.user_id = u.id'),
      ),
      true,
    );
    assert.equal(crawlerMock.queries.length, 9);
    assert.equal(browserDoc.status, crawlerDoc.status);
    assert.equal(browserDoc.title, crawlerDoc.title);
    assert.equal(
      browserDoc.description,
      '测试工程师在极客社区的个人主页，共发布 25 条动态，拥有 100 位关注者。',
    );
    assert.equal(browserDoc.description, crawlerDoc.description);
    assert.equal(browserDoc.canonicalUrl, crawlerDoc.canonicalUrl);
    assert.equal(browserDoc.ogImage, crawlerDoc.ogImage);
    assert.equal(browserDoc.twitterCard, crawlerDoc.twitterCard);
    assert.deepEqual(browserDoc.jsonLd, crawlerDoc.jsonLd);
    assert.equal(browserDoc.fallbackHtml, '');
    assert.ok(crawlerDoc.fallbackHtml.includes('data-edge-seo="user"'));
    assert.ok(crawlerDoc.fallbackHtml.includes('动态 25 · 关注 12 · 粉丝 100'));
    assert.equal(crawlerDoc.twitterCard, 'summary');
  });

  it('uses banner_url with summary_large_image and outputs escaped external links in JSON-LD and crawler HTML', async () => {
    const linksJson = JSON.stringify([
      { label: 'GitHub <主页>', url: 'https://github.com/creator' },
      { label: '个人博客', url: 'https://blog.example.com/posts?a=1&b=2' },
      { label: 'Evil', url: 'javascript:alert(1)' },
    ]);

    const crawlerMock = createUserMockD1({
      siteName: '极客社区',
      user: {
        id: 'creator-1',
        nickname: '独立开发者',
        bio: '全栈工程师与开源作者',
        avatar_url: '/api/uploads/avatar-creator',
        banner_url: '/api/uploads/banner-creator',
        links_json: linksJson,
        created_at: '2026-03-01T00:00:00.000Z',
      },
      postsCount: 8,
      followersCount: 42,
      followingCount: 10,
      recentPosts: [],
    });

    const crawlerDoc = await buildUserSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'creator-1',
      { visitorMode: 'crawler' },
    );

    assert.equal(crawlerDoc.status, 200);
    assert.equal(
      crawlerDoc.ogImage,
      'https://dev.example.com/api/uploads/banner-creator',
    );
    assert.equal(crawlerDoc.twitterCard, 'summary_large_image');

    const mainEntity = crawlerDoc.jsonLd?.mainEntity as Record<string, unknown>;
    assert.equal(
      mainEntity.image,
      'https://dev.example.com/api/uploads/avatar-creator',
    );
    assert.deepEqual(mainEntity.sameAs, [
      'https://github.com/creator',
      'https://blog.example.com/posts?a=1&b=2',
    ]);

    assert.ok(crawlerDoc.fallbackHtml.includes('<ul aria-label="外部链接">'));
    assert.ok(
      crawlerDoc.fallbackHtml.includes(
        'href="https://github.com/creator" target="_blank" rel="me nofollow ugc noopener noreferrer">GitHub &lt;主页&gt;</a>',
      ),
    );
    assert.ok(
      crawlerDoc.fallbackHtml.includes(
        'href="https://blog.example.com/posts?a=1&amp;b=2" target="_blank" rel="me nofollow ugc noopener noreferrer">个人博客</a>',
      ),
    );
    assert.equal(crawlerDoc.fallbackHtml.includes('javascript:'), false);
    assert.equal(
      crawlerDoc.fallbackHtml.includes('data-verified-link="true"'),
      false,
    );

    // Verified profile link renders verified indicator alongside rel="me noopener noreferrer"
    const verifiedMock = createUserMockD1({
      siteName: '极客社区',
      user: {
        id: 'creator-1',
        nickname: '独立开发者',
        bio: '全栈工程师与开源作者',
        avatar_url: '/api/uploads/avatar-creator',
        banner_url: '/api/uploads/banner-creator',
        links_json: JSON.stringify([
          {
            label: 'GitHub',
            url: 'https://github.com/creator',
            verifiedAt: '2026-06-10T08:30:00.000Z',
          },
        ]),
        created_at: '2026-03-01T00:00:00.000Z',
      },
      postsCount: 8,
      followersCount: 42,
      followingCount: 10,
      recentPosts: [],
    });
    const verifiedDoc = await buildUserSeoDocument(
      verifiedMock.db,
      'https://dev.example.com',
      'creator-1',
      { visitorMode: 'crawler' },
    );
    assert.ok(
      verifiedDoc.fallbackHtml.includes(
        'href="https://github.com/creator" target="_blank" rel="me noopener noreferrer">GitHub</a> <span data-verified-link="true" title="已验证外链（2026-06-10T08:30:00.000Z）">已验证</span>',
      ),
    );

    // Browser mode should also emit banner ogImage and summary_large_image
    const browserMock = createUserMockD1({
      siteName: '极客社区',
      user: {
        id: 'creator-1',
        nickname: '独立开发者',
        bio: '全栈工程师与开源作者',
        avatar_url: '/api/uploads/avatar-creator',
        banner_url: '/api/uploads/banner-creator',
        links_json: linksJson,
        created_at: '2026-03-01T00:00:00.000Z',
      },
    });
    const browserDoc = await buildUserSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'creator-1',
      { visitorMode: 'browser' },
    );
    assert.equal(
      browserDoc.ogImage,
      'https://dev.example.com/api/uploads/banner-creator',
    );
    assert.equal(browserDoc.twitterCard, 'summary_large_image');
    const browserEntity = browserDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.deepEqual(browserEntity.sameAs, [
      'https://github.com/creator',
      'https://blog.example.com/posts?a=1&b=2',
    ]);
  });

  it('produces identical topic head metadata, og:image fallback, and CollectionPage JSON-LD in browser and crawler modes while omitting fallbackHtml for browsers', async () => {
    const topicSnapshot = {
      siteName: '极客社区',
      totalPosts: FEED_PAGE_SIZE + 5,
      posts: [
        {
          id: 'tp-1',
          author_id: 'u-1',
          content: '网络安全实战复盘。记录一次完整的边缘防护演练。',
          image_url: '',
          images_json: null,
          tags_json: JSON.stringify(['网络安全']),
          likes_count: 15,
          comments_count: 3,
          created_at: '2026-04-10T08:00:00.000Z',
          author_nickname: '安全研究员',
        },
      ],
      fallbackImages: [{ image_url: 'https://cdn.example.com/cover.png' }],
    };

    const browserMock = createTopicMockD1(topicSnapshot);
    const crawlerMock = createTopicMockD1(topicSnapshot);

    const browserDoc = await buildTopicSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      '网络安全',
      new URLSearchParams('sort=hot&page=2'),
      { visitorMode: 'browser' },
    );
    const crawlerDoc = await buildTopicSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      '网络安全',
      new URLSearchParams('sort=hot&page=2'),
      { visitorMode: 'crawler' },
    );

    assert.equal(browserMock.batchCalls(), 1);
    assert.equal(browserMock.fallbackImageCalls(), 1);
    assert.equal(browserDoc.status, crawlerDoc.status);
    assert.equal(browserDoc.title, crawlerDoc.title);
    assert.equal(browserDoc.description, crawlerDoc.description);
    assert.equal(browserDoc.canonicalUrl, crawlerDoc.canonicalUrl);
    assert.equal(browserDoc.prevUrl, crawlerDoc.prevUrl);
    assert.equal(browserDoc.nextUrl, crawlerDoc.nextUrl);
    assert.equal(browserDoc.ogImage, 'https://cdn.example.com/cover.png');
    assert.equal(browserDoc.ogImage, crawlerDoc.ogImage);
    assert.equal(browserDoc.twitterCard, 'summary_large_image');
    assert.equal(browserDoc.twitterCard, crawlerDoc.twitterCard);
    assert.deepEqual(browserDoc.jsonLd, crawlerDoc.jsonLd);
    const mainEntity = browserDoc.jsonLd?.mainEntity as
      | { itemListElement?: unknown[] }
      | undefined;
    assert.equal(mainEntity?.itemListElement?.length, 1);
    assert.equal(browserDoc.fallbackHtml, '');
    assert.ok(crawlerDoc.fallbackHtml.includes('data-edge-seo="topic"'));

    const missingMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 0,
    });
    const missingDoc = await buildTopicSeoDocument(
      missingMock.db,
      'https://dev.example.com',
      '不存在的话题',
      new URLSearchParams(),
      { visitorMode: 'browser' },
    );
    assert.equal(missingDoc.status, 404);
    assert.equal(missingDoc.fallbackHtml, '');
  });
});

describe('buildEdgeSeoCacheKey and handleEdgeSeoRequest edge caching', () => {
  it('normalizes query parameters and separates browser/crawler cache buckets while rejecting private routes', () => {
    const homeWithUtm = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/?utm_source=twitter&fbclid=123'),
      { kind: 'home' },
      'browser',
    );
    const homeClean = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/'),
      { kind: 'home' },
      'browser',
    );
    assert.ok(homeWithUtm && homeClean);
    assert.equal(homeWithUtm.url, homeClean.url);
    assert.equal(
      homeClean.url,
      'https://dev.example.com/?__seo_visitor=browser',
    );

    const homeCrawler = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/'),
      { kind: 'home' },
      'crawler',
    );
    assert.equal(
      homeCrawler?.url,
      'https://dev.example.com/?__seo_visitor=crawler',
    );

    const homeHotPage2 = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/?sort=hot&page=2&ref=share'),
      { kind: 'home' },
      'browser',
    );
    assert.equal(
      homeHotPage2?.url,
      'https://dev.example.com/?sort=hot&page=2&__seo_visitor=browser',
    );

    const homeFilteredA = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/?q=Cloudflare&utm_campaign=spring'),
      { kind: 'home' },
      'browser',
    );
    const homeFilteredB = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/?author=alice'),
      { kind: 'home' },
      'browser',
    );
    assert.equal(homeFilteredA?.url, homeFilteredB?.url);
    assert.notEqual(homeFilteredA?.url, homeClean.url);

    const postWithParams = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/posts/p-1/?utm_medium=social'),
      { kind: 'post', id: 'p-1' },
      'browser',
    );
    assert.equal(
      postWithParams?.url,
      'https://dev.example.com/posts/p-1?__seo_visitor=browser',
    );

    const topicWithParams = buildEdgeSeoCacheKey(
      new URL(
        `https://dev.example.com/topics/${encodeURIComponent('网络安全')}?sort=hot&page=2&utm_source=x`,
      ),
      { kind: 'topic', tag: '网络安全' },
      'crawler',
    );
    assert.equal(
      topicWithParams?.url,
      `https://dev.example.com/topics/${encodeURIComponent('网络安全')}?sort=hot&page=2&__seo_visitor=crawler`,
    );

    assert.equal(
      buildEdgeSeoCacheKey(
        new URL('https://dev.example.com/admin'),
        { kind: 'private', label: '管理后台' },
        'browser',
      ),
      null,
    );
    assert.equal(
      buildEdgeSeoCacheKey(
        new URL('https://dev.example.com/assets/app.js'),
        { kind: 'passthrough' },
        'browser',
      ),
      null,
    );
  });

  it('parallelizes template fetch with D1 query, caches browser and crawler buckets separately, and never caches private/404/HEAD/D1-error responses', async () => {
    type Handler = {
      element(el: {
        setInnerContent(content: string, opts?: { html?: boolean }): void;
        append(content: string, opts?: { html?: boolean }): void;
        remove(): void;
      }): void;
    };

    class MockHTMLRewriter {
      private handlers: Array<{ selector: string; handler: Handler }> = [];

      on(selector: string, handler: Handler) {
        this.handlers.push({ selector, handler });
        return this;
      }

      transform(response: Response): Response {
        const handlers = this.handlers;
        const transformedStream = response.text().then((rawHtml) => {
          let html = rawHtml;
          for (const { selector, handler } of handlers) {
            if (selector === 'title') {
              handler.element({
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
                setInnerContent() {},
                append(content: string) {
                  html = html.replace('</head>', `${content}</head>`);
                },
                remove() {},
              });
            } else if (selector === '#root') {
              handler.element({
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
            const text = await transformedStream;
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

    const cacheStore = new Map<
      string,
      { status: number; headers: [string, string][]; body: string }
    >();
    const cachePutKeys: string[] = [];
    const rejectedCachePuts: Array<{ key: string; vary: string | null }> = [];
    const mockDefaultCache = {
      async match(req: Request | string): Promise<Response | undefined> {
        const key = typeof req === 'string' ? req : req.url;
        const entry = cacheStore.get(key);
        if (!entry) return undefined;
        return new Response(entry.body, {
          status: entry.status,
          headers: entry.headers,
        });
      },
      async put(req: Request | string, res: Response): Promise<void> {
        const key = typeof req === 'string' ? req : req.url;
        const vary = res.headers.get('vary');
        if (vary?.trim()) {
          const tokens = vary
            .split(',')
            .map((token) => token.trim().toLowerCase())
            .filter(Boolean);
          const allowed =
            tokens.length > 0 &&
            tokens.every((token) => token === 'accept-encoding');
          if (!allowed) {
            rejectedCachePuts.push({ key, vary });
            return;
          }
        }
        cachePutKeys.push(key);
        const body = await res.text();
        cacheStore.set(key, {
          status: res.status,
          headers: Array.from(res.headers.entries()),
          body,
        });
      },
    };

    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
      caches?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    globalObj.HTMLRewriter = MockHTMLRewriter;
    globalObj.caches = { default: mockDefaultCache };

    const baseHtml =
      '<!doctype html><html><head><title>dev社区</title></head><body><div id="root"></div></body></html>';

    const events: string[] = [];
    let assetsFetchCount = 0;
    let dbBatchCount = 0;
    let failDb = false;
    let baseAssetVary: string | null = null;

    const mockAssets = {
      async fetch(input: Request | string) {
        assetsFetchCount += 1;
        events.push('assets:start');
        await new Promise((resolve) => setTimeout(resolve, 15));
        events.push('assets:end');
        const req = typeof input === 'string' ? new Request(input) : input;
        if (req.method === 'POST') {
          return new Response('POST passthrough', { status: 200 });
        }
        const assetHeaders: Record<string, string> = {
          'Content-Type': 'text/html; charset=utf-8',
        };
        if (baseAssetVary) {
          assetHeaders.Vary = baseAssetVary;
        }
        return new Response(baseHtml, {
          status: 200,
          headers: assetHeaders,
        });
      },
    } as unknown as Fetcher;

    const mockDb = {
      prepare(sql: string) {
        const stmt = {
          sql,
          params: [] as unknown[],
          bind(...values: unknown[]) {
            return { ...stmt, params: values };
          },
          async first() {
            if (failDb) throw new Error('D1 unavailable');
            return { site_name: 'dev社区' };
          },
        };
        return stmt as unknown as D1PreparedStatement;
      },
      async batch<T = unknown>(
        statements: D1PreparedStatement[],
      ): Promise<D1Result<T>[]> {
        dbBatchCount += 1;
        events.push('db:start');
        await new Promise((resolve) => setTimeout(resolve, 15));
        events.push('db:end');
        if (failDb) {
          throw new Error('D1 unavailable');
        }
        return statements.map((s) => {
          const typed = s as unknown as { sql?: string; params?: unknown[] };
          const sql = typed.sql ?? '';
          const params = typed.params ?? [];
          let results: unknown[] = [];
          if (sql.includes('FROM admin_config')) {
            results = [{ site_name: 'dev社区' }];
          } else if (
            sql.includes('FROM posts p') &&
            sql.includes('WHERE p.id = ?')
          ) {
            results =
              params[0] === 'missing-404'
                ? []
                : [makeBasePostRow({ id: String(params[0]) })];
          } else if (sql.includes('COUNT(*)') && sql.includes('FROM posts')) {
            results = [{ cnt: 1 }];
          } else if (sql.includes('FROM posts p')) {
            results = [
              {
                id: 'p-1',
                author_id: 'u-1',
                content: '首页公开动态',
                image_url: '',
                tags_json: '[]',
                likes_count: 1,
                comments_count: 0,
                created_at: '2026-04-10T08:00:00.000Z',
                author_nickname: '作者A',
              },
            ];
          }
          return {
            results: results as T[],
            success: true,
            meta: {} as D1Result['meta'],
          };
        });
      },
    } as unknown as D1Database;

    const testApp = new Hono<AppEnv>();
    testApp.all('*', (c) => handleEdgeSeoRequest(c));

    const waitUntilPromises: Promise<unknown>[] = [];
    const execCtx = {
      waitUntil(promise: Promise<unknown>) {
        waitUntilPromises.push(promise);
      },
      passThroughOnException() {},
    };

    const browserUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
    const crawlerUa =
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

    try {
      // 1. Browser miss on `/` runs ASSETS.fetch and D1 in parallel, sets MISS, appends Vary: User-Agent, and writes cache via waitUntil
      const res1 = await testApp.fetch(
        new Request('https://dev.example.com/?utm_source=x', {
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(res1.status, 200);
      assert.equal(res1.headers.get('X-Edge-Seo-Cache'), 'MISS');
      assert.equal(res1.headers.get('Vary'), 'User-Agent');
      const html1 = await res1.text();
      assert.ok(html1.includes('<div id="root"></div>'));
      assert.equal(html1.includes('data-edge-seo="home"'), false);

      // Verify parallel execution: both started before either finished
      assert.equal(
        events.indexOf('assets:start') < events.indexOf('db:end'),
        true,
      );
      assert.equal(
        events.indexOf('db:start') < events.indexOf('assets:end'),
        true,
      );

      await Promise.all(waitUntilPromises.splice(0));
      assert.equal(rejectedCachePuts.length, 0);
      assert.equal(cachePutKeys.length, 1);
      assert.equal(
        cachePutKeys[0],
        'https://dev.example.com/?__seo_visitor=browser',
      );
      const cachedHomeEntry = cacheStore.get(
        'https://dev.example.com/?__seo_visitor=browser',
      );
      assert.ok(cachedHomeEntry);
      assert.equal(
        cachedHomeEntry.headers.some(([k]) => k.toLowerCase() === 'vary'),
        false,
        'Stored edge cache response should not contain Vary: User-Agent',
      );

      // 2. Second browser request (clean URL without utm) hits browser cache with 0 additional D1/ASSETS calls and preserves Vary: User-Agent
      const prevAssets = assetsFetchCount;
      const prevDb = dbBatchCount;
      const res2 = await testApp.fetch(
        new Request('https://dev.example.com/', {
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(res2.status, 200);
      assert.equal(res2.headers.get('X-Edge-Seo-Cache'), 'HIT');
      assert.equal(res2.headers.get('Vary'), 'User-Agent');
      assert.equal(assetsFetchCount, prevAssets);
      assert.equal(dbBatchCount, prevDb);

      // 2b. Even if a legacy cached entry lacked Vary, HIT branch appends Vary: User-Agent
      const cachedBrowserEntry = cacheStore.get(
        'https://dev.example.com/?__seo_visitor=browser',
      );
      assert.ok(cachedBrowserEntry);
      cachedBrowserEntry.headers = cachedBrowserEntry.headers.filter(
        ([k]) => k.toLowerCase() !== 'vary',
      );
      const res2LegacyHit = await testApp.fetch(
        new Request('https://dev.example.com/', {
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(res2LegacyHit.status, 200);
      assert.equal(res2LegacyHit.headers.get('X-Edge-Seo-Cache'), 'HIT');
      assert.equal(res2LegacyHit.headers.get('Vary'), 'User-Agent');

      // 3. HEAD request on cached `/` returns HIT with empty body and Vary: User-Agent
      const headHitRes = await testApp.fetch(
        new Request('https://dev.example.com/', {
          method: 'HEAD',
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(headHitRes.status, 200);
      assert.equal(headHitRes.headers.get('X-Edge-Seo-Cache'), 'HIT');
      assert.equal(headHitRes.headers.get('Vary'), 'User-Agent');
      assert.equal(await headHitRes.text(), '');

      // 4. Crawler request misses browser bucket, populates crawler bucket with fallbackHtml, then hits on repeat
      const crawlerRes1 = await testApp.fetch(
        new Request('https://dev.example.com/', {
          headers: { 'User-Agent': crawlerUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(crawlerRes1.status, 200);
      assert.equal(crawlerRes1.headers.get('X-Edge-Seo-Cache'), 'MISS');
      assert.equal(crawlerRes1.headers.get('Vary'), 'User-Agent');
      const crawlerHtml1 = await crawlerRes1.text();
      assert.ok(crawlerHtml1.includes('data-edge-seo="home"'));
      await Promise.all(waitUntilPromises.splice(0));

      const dbBeforeCrawlerHit = dbBatchCount;
      const crawlerRes2 = await testApp.fetch(
        new Request('https://dev.example.com/', {
          headers: { 'User-Agent': crawlerUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(crawlerRes2.status, 200);
      assert.equal(crawlerRes2.headers.get('X-Edge-Seo-Cache'), 'HIT');
      assert.equal(crawlerRes2.headers.get('Vary'), 'User-Agent');
      assert.equal(dbBatchCount, dbBeforeCrawlerHit);
      const crawlerHtml2 = await crawlerRes2.text();
      assert.ok(crawlerHtml2.includes('data-edge-seo="home"'));

      // 4b. When upstream ASSETS includes Vary: Accept-Encoding, edge cache preserves Accept-Encoding only while client MISS/HIT/HEAD include Vary: Accept-Encoding, User-Agent
      baseAssetVary = 'Accept-Encoding';
      try {
        const aeMissRes = await testApp.fetch(
          new Request('https://dev.example.com/posts/post-vary-ae', {
            headers: { 'User-Agent': browserUa },
          }),
          { DB: mockDb, ASSETS: mockAssets } as never,
          execCtx as never,
        );
        assert.equal(aeMissRes.status, 200);
        assert.equal(aeMissRes.headers.get('X-Edge-Seo-Cache'), 'MISS');
        assert.equal(
          aeMissRes.headers.get('Vary'),
          'Accept-Encoding, User-Agent',
        );
        await aeMissRes.text();
        await Promise.all(waitUntilPromises.splice(0));

        assert.equal(rejectedCachePuts.length, 0);
        const aeCachedEntry = cacheStore.get(
          'https://dev.example.com/posts/post-vary-ae?__seo_visitor=browser',
        );
        assert.ok(aeCachedEntry);
        const aeCachedVary = aeCachedEntry.headers.find(
          ([k]) => k.toLowerCase() === 'vary',
        )?.[1];
        assert.equal(aeCachedVary, 'Accept-Encoding');

        const aeHitRes = await testApp.fetch(
          new Request('https://dev.example.com/posts/post-vary-ae', {
            headers: { 'User-Agent': browserUa },
          }),
          { DB: mockDb, ASSETS: mockAssets } as never,
          execCtx as never,
        );
        assert.equal(aeHitRes.status, 200);
        assert.equal(aeHitRes.headers.get('X-Edge-Seo-Cache'), 'HIT');
        assert.equal(
          aeHitRes.headers.get('Vary'),
          'Accept-Encoding, User-Agent',
        );

        const aeHeadRes = await testApp.fetch(
          new Request('https://dev.example.com/posts/post-vary-ae', {
            method: 'HEAD',
            headers: { 'User-Agent': browserUa },
          }),
          { DB: mockDb, ASSETS: mockAssets } as never,
          execCtx as never,
        );
        assert.equal(aeHeadRes.status, 200);
        assert.equal(aeHeadRes.headers.get('X-Edge-Seo-Cache'), 'HIT');
        assert.equal(
          aeHeadRes.headers.get('Vary'),
          'Accept-Encoding, User-Agent',
        );
      } finally {
        baseAssetVary = null;
      }

      // 5. HEAD miss on uncached post does NOT write to cache and includes Vary: User-Agent
      const putsBeforeHeadMiss = cachePutKeys.length;
      const headMissRes = await testApp.fetch(
        new Request('https://dev.example.com/posts/post-head-only', {
          method: 'HEAD',
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(headMissRes.status, 200);
      assert.equal(headMissRes.headers.get('X-Edge-Seo-Cache'), 'BYPASS');
      assert.equal(headMissRes.headers.get('Vary'), 'User-Agent');
      assert.equal(await headMissRes.text(), '');
      await Promise.all(waitUntilPromises.splice(0));
      assert.equal(cachePutKeys.length, putsBeforeHeadMiss);

      // 6. 404 page is NEVER cached and includes Vary: User-Agent
      const putsBefore404 = cachePutKeys.length;
      const notFoundRes = await testApp.fetch(
        new Request('https://dev.example.com/posts/missing-404', {
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(notFoundRes.status, 404);
      assert.equal(notFoundRes.headers.get('Cache-Control'), 'no-store');
      assert.equal(notFoundRes.headers.get('X-Edge-Seo-Cache'), 'BYPASS');
      assert.equal(notFoundRes.headers.get('Vary'), 'User-Agent');
      await Promise.all(waitUntilPromises.splice(0));
      assert.equal(cachePutKeys.length, putsBefore404);

      // 7. Private routes are NEVER cached and include Vary: User-Agent
      const putsBeforePrivate = cachePutKeys.length;
      for (const privPath of [
        '/admin',
        '/bookmarks',
        '/notifications',
        '/messages',
        '/profile',
      ]) {
        const privRes = await testApp.fetch(
          new Request(`https://dev.example.com${privPath}`, {
            headers: { 'User-Agent': browserUa },
          }),
          { DB: mockDb, ASSETS: mockAssets } as never,
          execCtx as never,
        );
        assert.equal(privRes.status, 200);
        assert.equal(privRes.headers.get('Cache-Control'), 'private, no-store');
        assert.equal(privRes.headers.get('X-Edge-Seo-Cache'), 'BYPASS');
        assert.equal(privRes.headers.get('Vary'), 'User-Agent');
      }
      await Promise.all(waitUntilPromises.splice(0));
      assert.equal(cachePutKeys.length, putsBeforePrivate);

      // 8. D1 error falls back to raw index.html with no-store, Vary: User-Agent, and NEVER caches
      failDb = true;
      const putsBeforeD1Error = cachePutKeys.length;
      const errRes = await testApp.fetch(
        new Request('https://dev.example.com/posts/post-d1-fail', {
          headers: { 'User-Agent': browserUa },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(errRes.status, 200);
      assert.equal(errRes.headers.get('Cache-Control'), 'no-store');
      assert.equal(errRes.headers.get('X-Edge-Seo-Cache'), 'BYPASS');
      assert.equal(errRes.headers.get('Vary'), 'User-Agent');
      await Promise.all(waitUntilPromises.splice(0));
      assert.equal(cachePutKeys.length, putsBeforeD1Error);

      // 9. Non-GET/HEAD request bypasses edge SEO and cache completely
      const postRes = await testApp.fetch(
        new Request('https://dev.example.com/', { method: 'POST' }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(postRes.status, 200);
      assert.equal(await postRes.text(), 'POST passthrough');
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

describe('SEO soft-404, canonical, JSON-LD, and external link hardening', () => {
  it('classifies bare collection paths, extra detail segments, and unknown paths as not_found while exempting static assets', () => {
    for (const badPath of [
      '/posts',
      '/posts/',
      '/users',
      '/users/',
      '/posts/p1/extra',
      '/posts/p1/extra/',
      '/users/u1/extra',
      '/topics/rust/extra',
      '/does-not-exist',
      '/foo/bar',
    ]) {
      assert.deepEqual(
        classifySeoRoute(badPath),
        { kind: 'not_found' },
        `expected not_found for ${badPath}`,
      );
      assert.equal(
        buildEdgeSeoCacheKey(
          new URL(`https://dev.example.com${badPath}`),
          { kind: 'not_found' },
          'crawler',
        ),
        null,
      );
    }

    for (const staticPath of [
      '/assets/index-abc.js',
      '/assets/style.css',
      '/avatars/official-trends.svg',
      '/googled7a1630d9561df79.html',
      '/favicon.ico',
    ]) {
      assert.equal(isStaticAssetPath(staticPath), true);
      assert.deepEqual(
        classifySeoRoute(staticPath),
        { kind: 'passthrough' },
        `expected passthrough for ${staticPath}`,
      );
    }
  });

  it('handles listId as non-indexable filter and resolves legacy ?tag= redirects safely', () => {
    assert.equal(
      hasNonIndexableFeedQuery(
        new URLSearchParams('listId=l1&sort=hot&page=2'),
      ),
      true,
    );
    assert.equal(
      hasNonIndexableFeedQuery(new URLSearchParams('listId=   ')),
      false,
    );

    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=rust'),
      ),
      'https://dev.example.com/topics/rust',
    );
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=rust&sort=hot&page=2'),
      ),
      'https://dev.example.com/topics/rust?sort=hot&page=2',
    );
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=C%2B%2B%20%26%20Rust'),
      ),
      'https://dev.example.com/topics/C%2B%2B%20%26%20Rust',
    );
    // Conflicting filters prevent 301 redirect and fall into noindex convergence
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=rust&q=cf'),
      ),
      null,
    );
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=rust&listId=l1'),
      ),
      null,
    );
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=rust&sort=following'),
      ),
      null,
    );
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=%20%20'),
      ),
      null,
    );

    // Cache key never caches 301 redirect and isolates listId filtered views
    assert.equal(
      buildEdgeSeoCacheKey(
        new URL('https://dev.example.com/?tag=rust'),
        { kind: 'home' },
        'crawler',
      ),
      null,
    );
    const listCacheKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/?listId=l1&sort=hot&page=2'),
      { kind: 'home' },
      'crawler',
    );
    assert.equal(
      listCacheKey?.url,
      'https://dev.example.com/?sort=hot&page=2&__filtered=1&__seo_visitor=crawler',
    );

    for (const [param, value] of [
      ['has', 'media'],
      ['exclude', 'spam'],
      ['mentions', 'alice'],
      ['domain', 'github.com'],
    ] as const) {
      const homeKey = buildEdgeSeoCacheKey(
        new URL(`https://dev.example.com/?${param}=${value}&page=2`),
        { kind: 'home' },
        'crawler',
      );
      assert.equal(
        homeKey?.url,
        'https://dev.example.com/?page=2&__filtered=1&__seo_visitor=crawler',
        `Expected filtered home cache key for ${param}`,
      );
      const topicKey = buildEdgeSeoCacheKey(
        new URL(`https://dev.example.com/topics/AI?${param}=${value}&page=2`),
        { kind: 'topic', tag: 'AI' },
        'crawler',
      );
      assert.equal(
        topicKey?.url,
        'https://dev.example.com/topics/AI?page=2&__filtered=1&__seo_visitor=crawler',
        `Expected filtered topic cache key for ${param}`,
      );
    }
  });

  it('keeps home WebSite JSON-LD url anchored at root origin on paginated and hot views and converges listId canonical', async () => {
    const mock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: 60,
      posts: [],
    });

    const page2Doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com/',
      new URLSearchParams('page=2'),
    );
    assert.equal(page2Doc.canonicalUrl, 'https://dev.example.com/?page=2');
    assert.equal(page2Doc.jsonLd?.['@type'], 'WebSite');
    assert.equal(page2Doc.jsonLd?.url, 'https://dev.example.com/');

    const hotDoc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=hot'),
    );
    assert.equal(hotDoc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(hotDoc.robots, 'noindex, follow');
    assert.equal(hotDoc.jsonLd?.url, 'https://dev.example.com/');

    const listDoc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('listId=l1&sort=hot&page=2'),
    );
    assert.equal(listDoc.robots, 'noindex, follow');
    assert.equal(listDoc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(listDoc.prevUrl, undefined);
    assert.equal(listDoc.nextUrl, undefined);
    assert.equal(listDoc.jsonLd?.url, 'https://dev.example.com/');
  });

  it('emits BreadcrumbList extraJsonLd on user profile and topic pages', async () => {
    const userDb = {
      prepare(sql: string) {
        const stmt = {
          sql,
          bind() {
            return stmt;
          },
        };
        return stmt;
      },
      async batch(stmts: Array<{ sql: string }>) {
        return stmts.map((s) => {
          if (s.sql.includes('FROM admin_config')) {
            return { results: [{ site_name: '极客社区' }] };
          }
          if (s.sql.includes('FROM users u')) {
            return {
              results: [
                {
                  id: 'u-1',
                  nickname: 'Alice',
                  bio: '全栈开发者',
                  avatar_url: '',
                  created_at: '2026-01-01T00:00:00.000Z',
                  is_official: 0,
                  official_badge: '',
                },
              ],
            };
          }
          if (s.sql.includes('COUNT(*)')) {
            return { results: [{ cnt: 5 }] };
          }
          return { results: [] };
        });
      },
    } as unknown as D1Database;

    const userDoc = await buildUserSeoDocument(
      userDb,
      'https://dev.example.com',
      'u-1',
    );
    assert.equal(userDoc.status, 200);
    assert.equal(userDoc.extraJsonLd?.length, 1);
    assert.deepEqual(userDoc.extraJsonLd?.[0], {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '首页',
          item: 'https://dev.example.com/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Alice',
          item: 'https://dev.example.com/users/u-1',
        },
      ],
    });

    const topicMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 3,
      posts: [
        {
          id: 'p-1',
          author_id: 'u-1',
          content: 'Rust 异步编程实践',
          tags_json: JSON.stringify(['Rust']),
          likes_count: 5,
          comments_count: 1,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const topicDoc = await buildTopicSeoDocument(
      topicMock.db,
      'https://dev.example.com',
      'Rust',
      new URLSearchParams('page=1'),
    );
    assert.equal(topicDoc.status, 200);
    assert.equal(topicDoc.extraJsonLd?.length, 1);
    assert.deepEqual(topicDoc.extraJsonLd?.[0], {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '首页',
          item: 'https://dev.example.com/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: '话题目录',
          item: 'https://dev.example.com/topics',
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: '#Rust',
          item: 'https://dev.example.com/topics/Rust',
        },
      ],
    });
  });

  it('linkifies safe http/https URLs in renderParagraphsHtml with ugc nofollow rel and escapes XSS/unsafe schemes', () => {
    const html = renderParagraphsHtml(
      [
        '参考文档 https://example.com/docs?a=1&b=2，以及 http://rust-lang.org/learn。',
        '不要链接 javascript:alert(1) 或 data:text/html,<script>alert(1)</script>',
        '属性注入测试 https://example.com/ok" onclick="alert(1) <script>xss()</script>',
      ].join('\n\n'),
    );

    assert.equal(
      html.includes(
        '<a href="https://example.com/docs?a=1&amp;b=2" target="_blank" rel="ugc nofollow noopener noreferrer">https://example.com/docs?a=1&amp;b=2</a>，以及 <a href="http://rust-lang.org/learn" target="_blank" rel="ugc nofollow noopener noreferrer">http://rust-lang.org/learn</a>。',
      ),
      true,
    );
    assert.equal(html.includes('href="javascript:'), false);
    assert.equal(html.includes('href="data:'), false);
    assert.equal(html.includes('<script>'), false);
    assert.equal(html.includes('&lt;script&gt;xss()&lt;/script&gt;'), true);
    assert.equal(
      html.includes(
        '<a href="https://example.com/ok" target="_blank" rel="ugc nofollow noopener noreferrer">https://example.com/ok</a>&quot; onclick=&quot;alert(1)',
      ),
      true,
    );
  });

  it('returns real HTTP 404 for invalid paths, 301 for legacy ?tag=, and passes through static files in handleEdgeSeoRequest', async () => {
    const globalObj = globalThis as Record<string, unknown>;
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    const cacheMap = new Map<string, Response>();
    const cachePutKeys: string[] = [];

    class SimpleHtmlRewriter {
      private handlers: Array<{
        selector: string;
        handler: { element(el: unknown): void };
      }> = [];

      on(selector: string, handler: { element(el: unknown): void }) {
        this.handlers.push({ selector, handler });
        return this;
      }

      transform(response: Response): Response {
        const handlers = this.handlers;
        const nextBody = response.text().then((rawHtml) => {
          let html = rawHtml;
          for (const { selector, handler } of handlers) {
            if (selector === 'title') {
              handler.element({
                setInnerContent(text: string) {
                  html = html.replace(
                    /<title>[\s\S]*?<\/title>/,
                    `<title>${text}</title>`,
                  );
                },
              });
            } else if (selector === 'head') {
              handler.element({
                append(content: string) {
                  html = html.replace('</head>', `${content}</head>`);
                },
              });
            } else if (selector === '#root') {
              handler.element({
                setInnerContent(content: string) {
                  html = html.replace(
                    '<div id="root"></div>',
                    `<div id="root">${content}</div>`,
                  );
                },
              });
            }
          }
          return html;
        });

        const stream = new ReadableStream({
          async start(controller) {
            const text = await nextBody;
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

    globalObj.HTMLRewriter = SimpleHtmlRewriter;
    globalObj.caches = {
      default: {
        async match(req: Request | string) {
          const key = typeof req === 'string' ? req : req.url;
          const hit = cacheMap.get(key);
          return hit ? hit.clone() : undefined;
        },
        async put(req: Request | string, res: Response) {
          const key = typeof req === 'string' ? req : req.url;
          cachePutKeys.push(key);
          cacheMap.set(key, res.clone());
        },
      },
    };

    try {
      const mockDb = {
        prepare(sql: string) {
          const stmt = {
            sql,
            bind() {
              return stmt;
            },
            async first() {
              if (sql.includes('FROM admin_config')) {
                return { site_name: '极客社区' };
              }
              return null;
            },
          };
          return stmt;
        },
        async batch(stmts: Array<{ sql: string }>) {
          return stmts.map((s) => {
            if (s.sql.includes('FROM admin_config')) {
              return { results: [{ site_name: '极客社区' }] };
            }
            if (s.sql.includes('COUNT(*)')) {
              return { results: [{ cnt: 1 }] };
            }
            return { results: [] };
          });
        },
      } as unknown as D1Database;

      const mockAssets = {
        async fetch(input: Request | string) {
          const req = typeof input === 'string' ? new Request(input) : input;
          const url = new URL(req.url);
          if (url.pathname === '/googled7a1630d9561df79.html') {
            return new Response(
              'google-site-verification: googled7a1630d9561df79.html',
              {
                status: 200,
                headers: { 'Content-Type': 'text/html; charset=utf-8' },
              },
            );
          }
          if (url.pathname === '/assets/app.js') {
            return new Response('console.log("ok")', {
              status: 200,
              headers: { 'Content-Type': 'application/javascript' },
            });
          }
          return new Response(
            '<!doctype html><html><head><title>Base</title></head><body><div id="root"></div></body></html>',
            {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            },
          );
        },
      } as unknown as Fetcher;

      const testApp = new Hono<AppEnv>();
      testApp.all('*', (c) => handleEdgeSeoRequest(c));
      const execCtx = {
        waitUntil(p: Promise<unknown>) {
          void p;
        },
      };

      // 1. Invalid, bare, and extra-segment paths return HTTP 404 with noindex, nofollow and no-store
      for (const badPath of [
        '/posts',
        '/users',
        '/posts/p1/extra',
        '/users/u1/extra',
        '/topics/rust/extra',
        '/does-not-exist',
      ]) {
        const res = await testApp.fetch(
          new Request(`https://dev.example.com${badPath}`, {
            headers: { 'User-Agent': 'Googlebot/2.1' },
          }),
          { DB: mockDb, ASSETS: mockAssets } as never,
          execCtx as never,
        );
        assert.equal(res.status, 404, `expected 404 for ${badPath}`);
        assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
        assert.equal(res.headers.get('Cache-Control'), 'no-store');
        assert.equal(res.headers.get('X-Edge-Seo-Cache'), 'BYPASS');
        const body = await res.text();
        assert.ok(body.includes('noindex, nofollow'));
        assert.ok(body.includes('data-edge-seo="not-found"'));
      }

      // 2. Legacy ?tag= returns 301 redirect and is never cached
      const redirectRes = await testApp.fetch(
        new Request('https://dev.example.com/?tag=rust&sort=hot&page=2', {
          headers: { 'User-Agent': 'Googlebot/2.1' },
        }),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(redirectRes.status, 301);
      assert.equal(
        redirectRes.headers.get('Location'),
        'https://dev.example.com/topics/rust?sort=hot&page=2',
      );
      assert.equal(redirectRes.headers.get('X-Edge-Seo-Cache'), 'BYPASS');

      // 3. Static files pass through untouched
      const verifyRes = await testApp.fetch(
        new Request('https://dev.example.com/googled7a1630d9561df79.html'),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(verifyRes.status, 200);
      assert.ok((await verifyRes.text()).includes('google-site-verification'));

      const assetRes = await testApp.fetch(
        new Request('https://dev.example.com/assets/app.js'),
        { DB: mockDb, ASSETS: mockAssets } as never,
        execCtx as never,
      );
      assert.equal(assetRes.status, 200);
      assert.equal(await assetRes.text(), 'console.log("ok")');

      // None of the 404, 301, or passthrough requests should have populated edge cache
      assert.equal(cachePutKeys.length, 0);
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

describe('topic indexability threshold and single-post noindex', () => {
  it('resolves MIN_INDEXABLE_TOPIC_POSTS with safe positive integer fallback', () => {
    assert.equal(MIN_INDEXABLE_TOPIC_POSTS, 2);
    assert.equal(resolveMinIndexableTopicPosts(undefined), 2);
    assert.equal(resolveMinIndexableTopicPosts(null), 2);
    assert.equal(resolveMinIndexableTopicPosts(1), 1);
    assert.equal(resolveMinIndexableTopicPosts(5), 5);
    assert.equal(resolveMinIndexableTopicPosts('3'), 3);
    assert.equal(resolveMinIndexableTopicPosts(' 4 '), 4);
    assert.equal(resolveMinIndexableTopicPosts(0), 2);
    assert.equal(resolveMinIndexableTopicPosts(-3), 2);
    assert.equal(resolveMinIndexableTopicPosts(1.5), 2);
    assert.equal(resolveMinIndexableTopicPosts(Number.NaN), 2);
    assert.equal(resolveMinIndexableTopicPosts(Number.POSITIVE_INFINITY), 2);
    assert.equal(resolveMinIndexableTopicPosts('0'), 2);
    assert.equal(resolveMinIndexableTopicPosts('-2'), 2);
    assert.equal(resolveMinIndexableTopicPosts('1.5'), 2);
    assert.equal(resolveMinIndexableTopicPosts('2px'), 2);
    assert.equal(resolveMinIndexableTopicPosts(''), 2);
    assert.equal(resolveMinIndexableTopicPosts('   '), 2);
  });

  it('outputs HTTP 200 with noindex, follow for single-post topics and keeps 2+ post topics indexable', async () => {
    const tag = '单帖边界测试';
    const makeSinglePostDb = (totalPosts: number) =>
      createTopicMockD1({
        siteName: '极客社区',
        topicStats: [
          {
            tag,
            posts_count: totalPosts,
            heat_score: totalPosts * 10,
            updated_at: '2026-07-01T10:00:00.000Z',
          },
        ],
        posts:
          totalPosts > 0
            ? [
                {
                  id: 'post-single-1',
                  author_id: 'author-1',
                  content: '单帖话题下的唯一正文内容，应保留站内链接。',
                  tags_json: JSON.stringify([tag]),
                  likes_count: 3,
                  comments_count: 1,
                  created_at: '2026-07-01T09:00:00.000Z',
                  author_nickname: '测试作者',
                },
              ]
            : [],
      });

    // 0 posts -> 404 + noindex, nofollow
    const zeroDoc = await buildTopicSeoDocument(
      makeSinglePostDb(0).db,
      'https://dev.example.com',
      tag,
    );
    assert.equal(zeroDoc.status, 404);
    assert.equal(zeroDoc.robots, 'noindex, nofollow');

    // 1 post -> 200 + noindex, follow, preserves content & internal post link
    const singleDoc = await buildTopicSeoDocument(
      makeSinglePostDb(1).db,
      'https://dev.example.com',
      tag,
    );
    assert.equal(singleDoc.status, 200);
    assert.equal(singleDoc.robots, 'noindex, follow');
    assert.equal(
      singleDoc.canonicalUrl,
      `https://dev.example.com/topics/${encodeURIComponent(tag)}`,
    );
    assert.ok(singleDoc.fallbackHtml.includes('href="/posts/post-single-1"'));
    assert.ok(
      buildHeadTagsHtml(singleDoc).includes(
        '<meta name="robots" content="noindex, follow" />',
      ),
    );

    // Non-pillar 2-4 posts -> 200 + noindex, follow; 5+ posts -> 200 + indexable
    const twoNonPillarDoc = await buildTopicSeoDocument(
      makeSinglePostDb(2).db,
      'https://dev.example.com',
      tag,
    );
    assert.equal(twoNonPillarDoc.status, 200);
    assert.equal(twoNonPillarDoc.robots, 'noindex, follow');

    const fourNonPillarDoc = await buildTopicSeoDocument(
      makeSinglePostDb(4).db,
      'https://dev.example.com',
      tag,
    );
    assert.equal(fourNonPillarDoc.status, 200);
    assert.equal(fourNonPillarDoc.robots, 'noindex, follow');

    const fiveNonPillarDoc = await buildTopicSeoDocument(
      makeSinglePostDb(5).db,
      'https://dev.example.com',
      tag,
    );
    assert.equal(fiveNonPillarDoc.status, 200);
    assert.equal(fiveNonPillarDoc.robots, undefined);

    // Canonical pillar topic with 2 posts -> 200 + indexable
    const pillarTag = '网络安全';
    const pillarMock = createTopicMockD1({
      siteName: '极客社区',
      topicStats: [
        {
          tag: pillarTag,
          posts_count: 2,
          heat_score: 20,
          updated_at: '2026-07-01T10:00:00.000Z',
        },
      ],
      posts: [
        {
          id: 'post-pillar-1',
          author_id: 'author-1',
          content: '核心话题双帖可索引验证。',
          tags_json: JSON.stringify([pillarTag]),
          likes_count: 3,
          comments_count: 1,
          created_at: '2026-07-01T09:00:00.000Z',
          author_nickname: '测试作者',
        },
      ],
    });
    const twoDoc = await buildTopicSeoDocument(
      pillarMock.db,
      'https://dev.example.com',
      pillarTag,
    );
    assert.equal(twoDoc.status, 200);
    assert.equal(twoDoc.robots, undefined);
    assert.ok(
      buildHeadTagsHtml(twoDoc).includes(
        `<meta name="robots" content="${DEFAULT_INDEX_ROBOTS}" />`,
      ),
    );

    // Multi-post (5 posts) -> 200 + indexable
    const multiDoc = await buildTopicSeoDocument(
      makeSinglePostDb(5).db,
      'https://dev.example.com',
      tag,
    );
    assert.equal(multiDoc.status, 200);
    assert.equal(multiDoc.robots, undefined);

    // Custom non-pillar threshold = 3 makes 2-post non-pillar topic noindex, follow and 3-post non-pillar topic indexable
    const customThinDoc = await buildTopicSeoDocument(
      makeSinglePostDb(2).db,
      'https://dev.example.com',
      tag,
      undefined,
      { minIndexableNonPillarTopicPosts: 3 },
    );
    assert.equal(customThinDoc.status, 200);
    assert.equal(customThinDoc.robots, 'noindex, follow');

    const customIndexableDoc = await buildTopicSeoDocument(
      makeSinglePostDb(3).db,
      'https://dev.example.com',
      tag,
      undefined,
      { minIndexableNonPillarTopicPosts: '3' },
    );
    assert.equal(customIndexableDoc.status, 200);
    assert.equal(customIndexableDoc.robots, undefined);

    // Custom non-pillar threshold = 1 makes 1-post non-pillar topic indexable
    const thresholdOneDoc = await buildTopicSeoDocument(
      makeSinglePostDb(1).db,
      'https://dev.example.com',
      tag,
      undefined,
      { minIndexableNonPillarTopicPosts: 1 },
    );
    assert.equal(thresholdOneDoc.status, 200);
    assert.equal(thresholdOneDoc.robots, undefined);

    // Invalid thresholds fall back to defaults (pillar=2, non-pillar=5)
    const invalidThresholdDoc = await buildTopicSeoDocument(
      makeSinglePostDb(1).db,
      'https://dev.example.com',
      tag,
      undefined,
      { minIndexableTopicPosts: '0', minIndexableNonPillarTopicPosts: '0' },
    );
    assert.equal(invalidThresholdDoc.status, 200);
    assert.equal(invalidThresholdDoc.robots, 'noindex, follow');
  });

  it('passes c.env.MIN_INDEXABLE_TOPIC_POSTS through handleEdgeSeoRequest for topic pages', async () => {
    const globalObj = globalThis as unknown as {
      HTMLRewriter?: unknown;
      caches?: unknown;
    };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const originalCaches = globalObj.caches;
    let lastHeadHtml = '';

    class CaptureHeadHtmlRewriter {
      private handlers: Array<{
        selector: string;
        handler: { element?: (el: unknown) => void };
      }> = [];

      on(selector: string, handler: { element?: (el: unknown) => void }) {
        this.handlers.push({ selector, handler });
        return this;
      }

      transform(response: Response): Response {
        for (const { selector, handler } of this.handlers) {
          if (selector === 'head' && handler.element) {
            handler.element({
              append(chunk: string) {
                lastHeadHtml = chunk;
              },
            });
          }
        }
        return new Response(lastHeadHtml, {
          status: response.status,
          headers: response.headers,
        });
      }
    }

    globalObj.HTMLRewriter = CaptureHeadHtmlRewriter;
    globalObj.caches = undefined;

    try {
      const mockAssets = {
        async fetch() {
          return new Response(
            '<!doctype html><html><head><title>App</title></head><body><div id="root"></div></body></html>',
            {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            },
          );
        },
      } as unknown as Fetcher;

      const makeApp = () => {
        const testApp = new Hono<AppEnv>();
        testApp.all('*', (c) => handleEdgeSeoRequest(c));
        return testApp;
      };

      const topicMock = createTopicMockD1({
        siteName: '极客社区',
        topicStats: [
          {
            tag: 'OpenAI',
            posts_count: 2,
            heat_score: 20,
            updated_at: '2026-07-01T10:00:00.000Z',
          },
        ],
        posts: [
          {
            id: 'p-env-1',
            author_id: 'u-env-1',
            content: '环境变量阈值透传测试',
            tags_json: JSON.stringify(['OpenAI']),
            likes_count: 1,
            comments_count: 0,
            created_at: '2026-07-01T10:00:00.000Z',
            author_nickname: 'EnvAuthor',
          },
        ],
      });

      const testApp = makeApp();
      const resWithHigherThreshold = await testApp.fetch(
        new Request('https://dev.example.com/topics/OpenAI', {
          headers: { 'User-Agent': 'Googlebot/2.1' },
        }),
        {
          DB: topicMock.db,
          ASSETS: mockAssets,
          MIN_INDEXABLE_TOPIC_POSTS: '3',
        } as never,
      );
      assert.equal(resWithHigherThreshold.status, 200);
      assert.ok(
        lastHeadHtml.includes(
          '<meta name="robots" content="noindex, follow" />',
        ),
      );

      lastHeadHtml = '';
      const resWithDefaultThreshold = await testApp.fetch(
        new Request('https://dev.example.com/topics/OpenAI', {
          headers: { 'User-Agent': 'Googlebot/2.1' },
        }),
        {
          DB: topicMock.db,
          ASSETS: mockAssets,
        } as never,
      );
      assert.equal(resWithDefaultThreshold.status, 200);
      assert.ok(
        lastHeadHtml.includes(
          `<meta name="robots" content="${DEFAULT_INDEX_ROBOTS}" />`,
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

describe('Indexable public page max-image-preview:large and crawler fallback image attributes', () => {
  it('outputs index, follow, max-image-preview:large on indexable public pages while preserving noindex on non-indexable pages', async () => {
    const homeMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-home-1',
          author_id: 'u-1',
          content: '首页测试动态',
          tags_json: '[]',
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-23T00:00:00.000Z',
          author_nickname: '测试作者',
        },
      ],
    });
    const homeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
    );
    assert.equal(homeDoc.robots, undefined);
    assert.ok(
      buildHeadTagsHtml(homeDoc).includes(
        `<meta name="robots" content="${DEFAULT_INDEX_ROBOTS}" />`,
      ),
    );

    const postDoc: SeoDocument = {
      status: 200,
      title: '帖子详情 - dev社区',
      description: '帖子正文摘要',
      canonicalUrl: 'https://dev.example.com/posts/p1',
      ogType: 'article',
      ogSiteName: 'dev社区',
      fallbackHtml: '<main>post</main>',
      cacheControl: 'public, max-age=60',
    };
    const userDoc: SeoDocument = {
      status: 200,
      title: '作者主页 - dev社区',
      description: '作者简介',
      canonicalUrl: 'https://dev.example.com/users/u1',
      ogType: 'profile',
      ogSiteName: 'dev社区',
      fallbackHtml: '<main>user</main>',
      cacheControl: 'public, max-age=60',
    };
    const topicDoc: SeoDocument = {
      status: 200,
      title: '#AI - dev社区',
      description: '话题讨论',
      canonicalUrl: 'https://dev.example.com/topics/AI',
      ogType: 'website',
      ogSiteName: 'dev社区',
      fallbackHtml: '<main>topic</main>',
      cacheControl: 'public, max-age=60',
    };

    for (const doc of [homeDoc, postDoc, userDoc, topicDoc]) {
      const headHtml = buildHeadTagsHtml(doc);
      assert.ok(
        headHtml.includes(
          `<meta name="robots" content="${DEFAULT_INDEX_ROBOTS}" />`,
        ),
      );
      const headRes = applySeoRewriter(
        new Response('<html><head><title>t</title></head><body></body></html>'),
        doc,
        'HEAD',
      );
      assert.equal(headRes.headers.get('X-Robots-Tag'), DEFAULT_INDEX_ROBOTS);
    }

    // Non-indexable pages must preserve noindex and must NOT emit max-image-preview:large
    const searchDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams('q=TypeScript'),
    );
    assert.equal(searchDoc.robots, 'noindex, follow');
    assert.ok(
      buildHeadTagsHtml(searchDoc).includes(
        '<meta name="robots" content="noindex, follow" />',
      ),
    );
    assert.equal(
      buildHeadTagsHtml(searchDoc).includes('max-image-preview:large'),
      false,
    );

    const outOfRangeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams('page=99'),
    );
    assert.equal(outOfRangeDoc.robots, 'noindex, follow');
    assert.equal(
      applySeoRewriter(new Response(''), outOfRangeDoc, 'HEAD').headers.get(
        'X-Robots-Tag',
      ),
      'noindex, follow',
    );

    const privateDoc: SeoDocument = {
      status: 200,
      title: '私信 - dev社区',
      description: '私信页面',
      robots: 'noindex, nofollow',
      ogSiteName: 'dev社区',
      fallbackHtml: '<main>private</main>',
      cacheControl: 'private, no-store',
    };
    assert.equal(
      applySeoRewriter(new Response(''), privateDoc, 'HEAD').headers.get(
        'X-Robots-Tag',
      ),
      'noindex, nofollow',
    );
    assert.equal(
      buildHeadTagsHtml(privateDoc).includes('max-image-preview:large'),
      false,
    );

    const notFoundDoc: SeoDocument = {
      status: 404,
      title: '不存在 - dev社区',
      description: '页面不存在',
      robots: 'noindex, nofollow',
      ogSiteName: 'dev社区',
      fallbackHtml: '<main>404</main>',
      cacheControl: 'no-store',
    };
    assert.equal(
      applySeoRewriter(new Response(''), notFoundDoc, 'HEAD').headers.get(
        'X-Robots-Tag',
      ),
      'noindex, nofollow',
    );

    // Non-200 status without explicit robots must NOT be marked indexable
    const serverErrDoc: SeoDocument = {
      status: 500,
      title: '错误',
      description: '服务器错误',
      ogSiteName: 'dev社区',
      fallbackHtml: '',
      cacheControl: 'no-store',
    };
    assert.equal(
      buildHeadTagsHtml(serverErrDoc).includes('name="robots"'),
      false,
    );
    assert.equal(
      applySeoRewriter(new Response(''), serverErrDoc, 'HEAD').headers.get(
        'X-Robots-Tag',
      ),
      null,
    );
  });

  it('adds referrerpolicy="no-referrer" and decoding="async" to all crawler fallback images, fetchpriority="high" only to the first, and loading="lazy" to subsequent images', async () => {
    const mockDb = {
      prepare(sql: string) {
        const stmt = {
          sql,
          bind() {
            return stmt;
          },
          async first() {
            if (sql.includes('FROM admin_config')) {
              return { site_name: 'dev社区' };
            }
            if (sql.includes('FROM posts p')) {
              return {
                id: 'post-multi-img',
                author_id: 'u-1',
                content: '多图帖子标题\n\n正文内容',
                image_url: 'https://cdn.example.com/first.jpg',
                images_json: JSON.stringify([
                  {
                    url: 'https://cdn.example.com/first.jpg',
                    alt: '第一张配图',
                  },
                  {
                    url: 'https://cdn.example.com/second.jpg',
                    alt: '第二张配图',
                  },
                ]),
                tags_json: '["AI"]',
                likes_count: 3,
                comments_count: 0,
                created_at: '2026-12-23T00:00:00.000Z',
                updated_at: '2026-12-23T00:00:00.000Z',
                author_nickname: '测试作者',
                author_is_official: 0,
                author_official_badge: '',
                quoted_post_id: null,
                quoted_id: null,
                quoted_content: null,
                quoted_author_id: null,
                quoted_author_nickname: null,
              };
            }
            return null;
          },
          async all() {
            return { results: [], success: true, meta: {} };
          },
        };
        return stmt as unknown as D1PreparedStatement;
      },
      async batch(stmts: D1PreparedStatement[]) {
        const results = [];
        for (const s of stmts) {
          const typed = s as unknown as {
            sql: string;
            first: () => Promise<unknown>;
          };
          if (typed.sql.includes('FROM comments c')) {
            results.push({ results: [], success: true, meta: {} });
          } else {
            const row = await typed.first();
            results.push({
              results: row ? [row] : [],
              success: true,
              meta: {},
            });
          }
        }
        return results as D1Result[];
      },
    } as unknown as D1Database;

    const doc = await buildPostSeoDocument(
      mockDb,
      'https://dev.example.com',
      'post-multi-img',
      { visitorMode: 'crawler' },
    );

    assert.equal(doc.status, 200);
    assert.ok(
      doc.fallbackHtml.includes(
        '<figure><img src="https://cdn.example.com/first.jpg" alt="第一张配图" referrerpolicy="no-referrer" decoding="async" fetchpriority="high" /></figure>',
      ),
    );
    assert.ok(
      doc.fallbackHtml.includes(
        '<figure><img src="https://cdn.example.com/second.jpg" alt="第二张配图" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
    );
    assert.equal((doc.fallbackHtml.match(/decoding="async"/g) ?? []).length, 2);
    assert.equal(
      (doc.fallbackHtml.match(/fetchpriority="high"/g) ?? []).length,
      1,
    );
    assert.equal((doc.fallbackHtml.match(/loading="lazy"/g) ?? []).length, 1);
  });

  it('paginates /users/:id edge SSR archive with OFFSET, prev/next links, out-of-range noindex, and cache key page isolation', async () => {
    assert.equal(USER_SEO_PAGE_SIZE, 12);
    assert.equal(parseUserSeoPage(new URLSearchParams('')), 1);
    assert.equal(parseUserSeoPage(new URLSearchParams('page=1')), 1);
    assert.equal(parseUserSeoPage(new URLSearchParams('page=2')), 2);
    assert.equal(parseUserSeoPage(new URLSearchParams('page=0')), 1);
    assert.equal(parseUserSeoPage(new URLSearchParams('page=-3')), 1);
    assert.equal(parseUserSeoPage(new URLSearchParams('page=1.5')), 1);
    assert.equal(parseUserSeoPage(new URLSearchParams('page=abc')), 1);
    assert.equal(
      parseUserSeoPage(new URLSearchParams('page=99999999999999999999')),
      1,
    );
    assert.equal(
      buildUserSeoUrl('https://dev.example.com/', 'official_trends', 1),
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(
      buildUserSeoUrl('https://dev.example.com/', 'official_trends', 2),
      'https://dev.example.com/users/official_trends?page=2',
    );

    const baseUser = {
      id: 'official_trends',
      nickname: '热点观察',
      bio: '每日精选技术趋势',
      avatar_url: '/avatars/official-trends.svg',
      created_at: '2025-01-02T00:00:00.000Z',
      is_official: 1,
      official_badge: '官方',
    };

    // Page 2 of 3 (postsCount = 30 -> totalPages = 3)
    const page2Mock = createUserMockD1({
      siteName: '极客社区',
      user: baseUser,
      postsCount: 30,
      followersCount: 120,
      followingCount: 5,
      recentPosts: [
        {
          id: 'post-page-2',
          content: '第二页历史归档动态标题。更多详情',
          tags_json: '["AI"]',
          likes_count: 10,
          comments_count: 2,
          created_at: '2026-12-20T08:00:00.000Z',
        },
      ],
    });
    const page2Doc = await buildUserSeoDocument(
      page2Mock.db,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('page=2'),
      { visitorMode: 'crawler' },
    );
    const postsStmt = page2Mock.statements.find((s) =>
      s.sql.includes('LIMIT 12 OFFSET ?'),
    );
    assert.ok(postsStmt);
    assert.deepEqual(postsStmt.params, ['official_trends', 12]);
    assert.equal(page2Doc.status, 200);
    assert.equal(page2Doc.title, '热点观察的主页 - 第 2 页 - 极客社区');
    assert.equal(
      page2Doc.canonicalUrl,
      'https://dev.example.com/users/official_trends?page=2',
    );
    assert.equal(
      page2Doc.prevUrl,
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(
      page2Doc.nextUrl,
      'https://dev.example.com/users/official_trends?page=3',
    );
    assert.equal(page2Doc.robots, undefined);
    assert.ok(page2Doc.fallbackHtml.includes('<nav aria-label="分页导航">'));
    assert.ok(
      page2Doc.fallbackHtml.includes(
        '<a href="/users/official_trends" rel="prev">上一页</a>',
      ),
    );
    assert.ok(
      page2Doc.fallbackHtml.includes(
        '<a href="/users/official_trends">1</a><span aria-current="page">2</span><a href="/users/official_trends?page=3">3</a>',
      ),
    );
    assert.ok(
      page2Doc.fallbackHtml.includes(
        '<a href="/users/official_trends?page=3" rel="next">下一页</a>',
      ),
    );

    // Out-of-range page 9 returns noindex, follow and converges canonical to /users/:id
    const outOfRangeMock = createUserMockD1({
      siteName: '极客社区',
      user: baseUser,
      postsCount: 30,
      followersCount: 120,
      followingCount: 5,
      recentPosts: [],
    });
    const outOfRangeDoc = await buildUserSeoDocument(
      outOfRangeMock.db,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('page=9'),
      { visitorMode: 'crawler' },
    );
    assert.equal(outOfRangeDoc.status, 200);
    assert.equal(outOfRangeDoc.robots, 'noindex, follow');
    assert.equal(
      outOfRangeDoc.canonicalUrl,
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(outOfRangeDoc.prevUrl, undefined);
    assert.equal(outOfRangeDoc.nextUrl, undefined);
    assert.ok(outOfRangeDoc.fallbackHtml.includes('当前页码超出范围'));
    assert.ok(
      outOfRangeDoc.fallbackHtml.includes(
        '<a href="/users/official_trends?page=3">返回第 3 页</a>',
      ),
    );
    assert.ok(
      outOfRangeDoc.fallbackHtml.includes(
        '<a href="/users/official_trends">返回用户主页</a>',
      ),
    );

    // Edge cache key isolates /users/:id?page=N from page 1
    const userPage1Key = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?utm_source=x'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const userPage1ExplicitKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?page=1'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const userPage2Key = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?page=2&ref=share'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    assert.equal(
      userPage1Key?.url,
      'https://dev.example.com/users/official_trends?__seo_visitor=crawler',
    );
    assert.equal(userPage1ExplicitKey?.url, userPage1Key?.url);
    assert.equal(
      userPage2Key?.url,
      'https://dev.example.com/users/official_trends?page=2&__seo_visitor=crawler',
    );
    assert.notEqual(userPage2Key?.url, userPage1Key?.url);
  });
});

describe('Edge SSR internal linking fixes and /topics directory hub', () => {
  it('selects an indexable secondary tag for post breadcrumbs when the first tag has posts_count < 2', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-indexable-tag',
        content: '边缘缓存优化实战指南。详细介绍 D1 与 Cache API。',
        tags_json: JSON.stringify(['单帖孤岛标签', 'Cloudflare', 'AI工程']),
      }),
      topicStats: [
        { tag: '单帖孤岛标签', posts_count: 1, heat_score: 10 },
        { tag: 'Cloudflare', posts_count: 5, heat_score: 90 },
        { tag: 'AI工程', posts_count: 12, heat_score: 210 },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-indexable-tag',
    );

    assert.equal(doc.status, 200);
    assert.equal(mock.batchCalls(), 1);
    const breadcrumb = doc.extraJsonLd?.[0] as {
      '@type': string;
      itemListElement: Array<{ position: number; name: string; item: string }>;
    };
    assert.equal(breadcrumb['@type'], 'BreadcrumbList');
    assert.deepEqual(breadcrumb.itemListElement, [
      {
        '@type': 'ListItem',
        position: 1,
        name: '首页',
        item: 'https://dev.example.com/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: '#AI工程',
        item: `https://dev.example.com/topics/${encodeURIComponent('AI工程')}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: '边缘缓存优化实战指南。详细介绍 D1 与 Cache API。',
        item: 'https://dev.example.com/posts/post-indexable-tag',
      },
    ]);
    assert.ok(
      doc.fallbackHtml.includes(
        `<nav aria-label="面包屑"><ol><li><a href="/">首页</a></li><li><a href="/topics/${encodeURIComponent('AI工程')}">#AI工程</a></li><li aria-current="page">边缘缓存优化实战指南。详细介绍 D1 与 Cache API。</li></ol></nav>`,
      ),
    );
    assert.ok(
      !doc.fallbackHtml.includes(
        `<nav aria-label="面包屑"><ol><li><a href="/">首页</a></li><li><a href="/topics/${encodeURIComponent('单帖孤岛标签')}">`,
      ),
    );
  });

  it('degrades post breadcrumbs to 2 levels when all post tags are below minIndexableTopicPosts', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-thin-tags',
        content: '全新冷门话题探索笔记。正文内容。',
        tags_json: JSON.stringify(['孤岛话题A', '孤岛话题B']),
      }),
      topicStats: [
        { tag: '孤岛话题A', posts_count: 1, heat_score: 20 },
        { tag: '孤岛话题B', posts_count: 1, heat_score: 15 },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-thin-tags',
    );

    assert.equal(doc.status, 200);
    const breadcrumb = doc.extraJsonLd?.[0] as {
      '@type': string;
      itemListElement: Array<{ position: number; name: string; item: string }>;
    };
    assert.deepEqual(breadcrumb.itemListElement, [
      {
        '@type': 'ListItem',
        position: 1,
        name: '首页',
        item: 'https://dev.example.com/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: '全新冷门话题探索笔记。正文内容。',
        item: 'https://dev.example.com/posts/post-thin-tags',
      },
    ]);
    const navMatch = doc.fallbackHtml.match(
      /<nav aria-label="面包屑">[\s\S]*?<\/nav>/,
    );
    assert.ok(navMatch);
    assert.equal(navMatch[0].includes('/topics/'), false);
    // Article tag list remains intact
    assert.ok(doc.fallbackHtml.includes('<ul aria-label="话题标签">'));
  });

  it('renders 3-5 public related posts in crawler SSR and skips related query in browser mode', async () => {
    const relatedFixtures = [
      {
        id: 'post-rel-1',
        content: '相关帖子一：Cloudflare Workers 边缘缓存技巧',
        created_at: '2026-05-01T10:00:00.000Z',
        likes_count: 15,
        comments_count: 3,
        author_id: 'u-2',
        author_nickname: 'Bob',
        shared_tags_count: 2,
      },
      {
        id: 'post-rel-2',
        content: '相关帖子二：D1 复合索引优化总结',
        created_at: '2026-05-02T10:00:00.000Z',
        likes_count: 12,
        comments_count: 2,
        author_id: 'u-3',
        author_nickname: 'Carol',
        shared_tags_count: 2,
      },
      {
        id: 'post-rel-3',
        content: '相关帖子三：Hono 路由与中间件实践',
        created_at: '2026-05-03T10:00:00.000Z',
        likes_count: 9,
        comments_count: 1,
        author_id: 'u-4',
        author_nickname: 'Dave',
        shared_tags_count: 1,
      },
      {
        id: 'post-self',
        content: '当前帖子自身（应被过滤）',
        created_at: '2026-05-04T10:00:00.000Z',
        likes_count: 99,
        comments_count: 10,
        author_id: 'u-1',
        author_nickname: 'Alice',
        shared_tags_count: 3,
      },
    ];

    const crawlerMock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-self',
        content: '当前主贴内容：Cloudflare 与 D1 实践',
        tags_json: JSON.stringify(['Cloudflare', 'D1']),
      }),
      topicStats: [{ tag: 'Cloudflare', posts_count: 6, heat_score: 120 }],
      relatedPosts: relatedFixtures,
    });

    const crawlerDoc = await buildPostSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'post-self',
      { visitorMode: 'crawler' },
    );

    assert.equal(crawlerMock.batchCalls(), 1);
    const relatedSql = crawlerMock.queries.find((q) =>
      q.includes('FROM post_tags pt1'),
    );
    assert.ok(relatedSql, 'expected related posts query for crawler mode');
    assert.ok(
      relatedSql.includes("p.visibility = 'public'"),
      'related posts query must strictly enforce public visibility',
    );
    assert.ok(
      relatedSql.includes('pt2.post_id != pt1.post_id'),
      'related posts query must exclude current post',
    );
    assert.ok(
      crawlerDoc.fallbackHtml.includes('<section aria-label="相关推荐">'),
    );
    assert.ok(crawlerDoc.fallbackHtml.includes('href="/posts/post-rel-1"'));
    assert.ok(crawlerDoc.fallbackHtml.includes('href="/posts/post-rel-2"'));
    assert.ok(crawlerDoc.fallbackHtml.includes('href="/posts/post-rel-3"'));
    assert.equal(
      crawlerDoc.fallbackHtml.includes('href="/posts/post-self"'),
      false,
    );

    // Browser mode skips related posts query completely
    const browserMock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-self',
        content: '当前主贴内容：Cloudflare 与 D1 实践',
        tags_json: JSON.stringify(['Cloudflare', 'D1']),
      }),
      topicStats: [{ tag: 'Cloudflare', posts_count: 6, heat_score: 120 }],
      relatedPosts: relatedFixtures,
    });
    const browserDoc = await buildPostSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'post-self',
      { visitorMode: 'browser' },
    );
    assert.equal(browserMock.batchCalls(), 1);
    assert.equal(browserDoc.fallbackHtml, '');
    assert.equal(
      browserMock.queries.some((q) => q.includes('FROM post_tags pt1')),
      false,
    );
  });

  it('classifies /topics and /topics/ as topics_index and renders paginated /topics SSR with cache key isolation', async () => {
    assert.deepEqual(classifySeoRoute('/topics'), { kind: 'topics_index' });
    assert.deepEqual(classifySeoRoute('/topics/'), { kind: 'topics_index' });
    assert.equal(parseTopicsIndexSeoPage(new URLSearchParams('page=3')), 3);
    assert.equal(parseTopicsIndexSeoPage(new URLSearchParams('page=0')), 1);
    assert.equal(
      hasNonIndexableTopicsIndexQuery(new URLSearchParams('q=rust')),
      true,
    );
    assert.equal(
      hasNonIndexableTopicsIndexQuery(new URLSearchParams('page=2')),
      false,
    );
    assert.equal(
      buildTopicsIndexSeoUrl('https://dev.example.com', 1),
      'https://dev.example.com/topics',
    );
    assert.equal(
      buildTopicsIndexSeoUrl('https://dev.example.com', 2),
      'https://dev.example.com/topics?page=2',
    );

    const createTopicsIndexMockDb = (totalTopics: number) => {
      const queries: Array<{ sql: string; params: unknown[] }> = [];
      let batchCalls = 0;
      const db = {
        prepare(sql: string) {
          const stmt = {
            sql,
            params: [] as unknown[],
            bind(...values: unknown[]) {
              return { ...stmt, params: values };
            },
          };
          return stmt as unknown as D1PreparedStatement;
        },
        async batch<T = unknown>(
          statements: D1PreparedStatement[],
        ): Promise<D1Result<T>[]> {
          batchCalls += 1;
          return statements.map((s) => {
            const raw = s as unknown as { sql: string; params: unknown[] };
            queries.push({ sql: raw.sql, params: raw.params });
            if (raw.sql.includes('FROM admin_config')) {
              return {
                results: [{ site_name: '极客社区' }] as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            if (raw.sql.includes('COUNT(*) AS cnt')) {
              return {
                results: [{ cnt: totalTopics }] as T[],
                success: true,
                meta: {} as D1Result['meta'],
              };
            }
            const generatedRows = [
              { tag: 'AI工程', posts_count: 18, heat_score: 420 },
              { tag: 'Cloudflare', posts_count: 12, heat_score: 260 },
              ...Array.from(
                { length: Math.max(0, totalTopics - 2) },
                (_, i) => ({
                  tag: `TopicItem${i + 3}`,
                  posts_count: 6,
                  heat_score: 100 - i,
                }),
              ),
            ].slice(0, totalTopics);
            return {
              results: generatedRows as T[],
              success: true,
              meta: {} as D1Result['meta'],
            };
          });
        },
      } as unknown as D1Database;
      return { db, queries, batchCalls: () => batchCalls };
    };

    const page1Mock = createTopicsIndexMockDb(TOPICS_INDEX_SEO_PAGE_SIZE + 5);
    const page1Doc = await buildTopicsIndexSeoDocument(
      page1Mock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );

    assert.equal(page1Doc.status, 200);
    assert.equal(page1Mock.batchCalls(), 1);
    assert.equal(page1Doc.robots, undefined);
    assert.equal(page1Doc.canonicalUrl, 'https://dev.example.com/topics');
    assert.equal(page1Doc.prevUrl, undefined);
    assert.equal(page1Doc.nextUrl, 'https://dev.example.com/topics?page=2');
    assert.equal(page1Doc.jsonLd?.['@type'], 'CollectionPage');
    const mainEntity = page1Doc.jsonLd?.mainEntity as {
      '@type': string;
      numberOfItems: number;
      itemListElement: Array<{ position: number; url: string; name: string }>;
    };
    assert.equal(mainEntity['@type'], 'ItemList');
    assert.equal(mainEntity.numberOfItems, TOPICS_INDEX_SEO_PAGE_SIZE + 5);
    assert.equal(
      mainEntity.itemListElement[0].url,
      `https://dev.example.com/topics/${encodeURIComponent('AI工程')}`,
    );
    assert.equal(page1Doc.extraJsonLd?.[0]?.['@type'], 'BreadcrumbList');
    assert.ok(page1Doc.fallbackHtml.includes('data-edge-seo="topics-index"'));
    assert.ok(
      page1Doc.fallbackHtml.includes(
        `href="/topics/${encodeURIComponent('AI工程')}"`,
      ),
    );
    assert.ok(page1Doc.fallbackHtml.includes('rel="next"'));

    // Out-of-range page returns 200 with noindex, follow and canonical to /topics
    const outOfRangeMock = createTopicsIndexMockDb(
      TOPICS_INDEX_SEO_PAGE_SIZE + 5,
    );
    const outOfRangeDoc = await buildTopicsIndexSeoDocument(
      outOfRangeMock.db,
      'https://dev.example.com',
      new URLSearchParams('page=9'),
      { visitorMode: 'crawler' },
    );
    assert.equal(outOfRangeDoc.status, 200);
    assert.equal(outOfRangeDoc.robots, 'noindex, follow');
    assert.equal(outOfRangeDoc.canonicalUrl, 'https://dev.example.com/topics');
    assert.equal(outOfRangeDoc.prevUrl, undefined);
    assert.equal(outOfRangeDoc.nextUrl, undefined);

    // Filter query parameter returns noindex, follow
    const filteredMock = createTopicsIndexMockDb(10);
    const filteredDoc = await buildTopicsIndexSeoDocument(
      filteredMock.db,
      'https://dev.example.com',
      new URLSearchParams('q=ai'),
      { visitorMode: 'crawler' },
    );
    assert.equal(filteredDoc.status, 200);
    assert.equal(filteredDoc.robots, 'noindex, follow');
    assert.equal(filteredDoc.canonicalUrl, 'https://dev.example.com/topics');

    // Cache key includes page, __filtered, and __seo_visitor
    const k1 = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/topics'),
      { kind: 'topics_index' },
      'crawler',
    );
    const k2 = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/topics?page=2'),
      { kind: 'topics_index' },
      'crawler',
    );
    const k3 = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/topics?q=rust'),
      { kind: 'topics_index' },
      'browser',
    );
    assert.equal(
      k1?.url,
      'https://dev.example.com/topics?__seo_visitor=crawler',
    );
    assert.equal(
      k2?.url,
      'https://dev.example.com/topics?page=2&__seo_visitor=crawler',
    );
    assert.equal(
      k3?.url,
      'https://dev.example.com/topics?__filtered=1&__seo_visitor=browser',
    );
  });

  it('links to /topics from home SSR and topic SSR with 3-level topic breadcrumb', async () => {
    const homeMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-home-1',
          author_id: 'u-1',
          content: '首页测试动态内容',
          tags_json: JSON.stringify(['AI工程']),
          likes_count: 3,
          comments_count: 1,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const homeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.ok(homeDoc.fallbackHtml.includes('href="/topics"'));

    const topicMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 3,
      posts: [
        {
          id: 'p-topic-1',
          author_id: 'u-1',
          content: 'Cloudflare 边缘渲染实践',
          tags_json: JSON.stringify(['Cloudflare']),
          likes_count: 5,
          comments_count: 2,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const topicDoc = await buildTopicSeoDocument(
      topicMock.db,
      'https://dev.example.com',
      'Cloudflare',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.ok(topicDoc.fallbackHtml.includes('href="/topics"'));
    assert.ok(topicDoc.fallbackHtml.includes('<nav aria-label="面包屑"'));
    const topicBreadcrumb = topicDoc.extraJsonLd?.[0] as {
      '@type': string;
      itemListElement: Array<{ position: number; name: string; item: string }>;
    };
    assert.equal(topicBreadcrumb.itemListElement.length, 3);
    assert.equal(topicBreadcrumb.itemListElement[1].name, '话题目录');
    assert.equal(
      topicBreadcrumb.itemListElement[1].item,
      'https://dev.example.com/topics',
    );
  });

  it('enforces public visibility, active author status, detached quote isolation, and unlisted noindex/private cache across Edge SEO builders', async () => {
    const { getPlatformProxy } = await import('wrangler');
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: 'wrangler.toml',
      persist: { path: '.wrangler/state/v3' },
    });

    const db = proxy.env.DB;
    const prefix = `edge_vis_${Date.now()}`;
    const activeUserId = `${prefix}_active`;
    const deactivatedUserId = `${prefix}_deactivated`;
    const quotedActivePostId = `${prefix}_quoted_active`;
    const quotedDeactPostId = `${prefix}_quoted_deact`;
    const quotingDetachedPostId = `${prefix}_quoting_detached`;
    const quotingDeactAuthorPostId = `${prefix}_quoting_deact_author`;
    const unlistedPostId = `${prefix}_unlisted`;
    const followersPostId = `${prefix}_followers`;
    const deactAuthorPostId = `${prefix}_deact_author_post`;
    const publicTopicPostId = `${prefix}_public_topic_post`;
    const mixedTag = `混合可见话题_${prefix}`;
    const hiddenOnlyTag = `全非公开话题_${prefix}`;
    const deactOnlyTag = `停用作者独占话题_${prefix}`;
    const ts = '2097-07-01T10:00:00.000Z';

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, posts_count, created_at, updated_at)
             VALUES (?, ?, 'EdgeActiveUser', 'seedA', 'active', 0, 5, ?, ?)`,
          )
          .bind(activeUserId, `${activeUserId}@example.com`, ts, ts),
        db
          .prepare(
            `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, posts_count, created_at, updated_at)
             VALUES (?, ?, 'EdgeDeactUser', 'seedD', 'deactivated', 0, 2, ?, ?)`,
          )
          .bind(deactivatedUserId, `${deactivatedUserId}@example.com`, ts, ts),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '被解除引用的原帖绝密正文', '', '[]', 'public', 0, 0, ?, ?)`,
          )
          .bind(quotedActivePostId, activeUserId, ts, ts),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '已停用作者的原帖正文', '', '[]', 'public', 0, 0, ?, ?)`,
          )
          .bind(quotedDeactPostId, deactivatedUserId, ts, ts),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '这条帖子引用了被撤回的原帖', '', ?, 'public', ?, 0, 0, ?, ?)`,
          )
          .bind(
            quotingDetachedPostId,
            activeUserId,
            JSON.stringify([mixedTag]),
            quotedActivePostId,
            ts,
            ts,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, quoted_post_id, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '这条帖子引用了停用作者的原帖', '', '[]', 'public', ?, 0, 0, ?, ?)`,
          )
          .bind(
            quotingDeactAuthorPostId,
            activeUserId,
            quotedDeactPostId,
            ts,
            ts,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '仅直链可见的动态内容', '/api/uploads/unlisted_secret.jpg', ?, 'unlisted', 0, 0, ?, ?)`,
          )
          .bind(
            unlistedPostId,
            activeUserId,
            JSON.stringify([mixedTag, hiddenOnlyTag]),
            ts,
            ts,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '仅关注者可见的动态内容', '/api/uploads/followers_secret.jpg', ?, 'followers', 0, 0, ?, ?)`,
          )
          .bind(
            followersPostId,
            activeUserId,
            JSON.stringify([mixedTag, hiddenOnlyTag]),
            ts,
            ts,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '停用作者发布的动态内容', '/api/uploads/deact_secret.jpg', ?, 'public', 0, 0, ?, ?)`,
          )
          .bind(
            deactAuthorPostId,
            deactivatedUserId,
            JSON.stringify([mixedTag, deactOnlyTag]),
            ts,
            ts,
          ),
        db
          .prepare(
            `INSERT INTO posts (id, author_id, content, image_url, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
             VALUES (?, ?, '公开且活跃的合法动态', '', ?, 'public', 0, 0, ?, ?)`,
          )
          .bind(
            publicTopicPostId,
            activeUserId,
            JSON.stringify([mixedTag]),
            ts,
            ts,
          ),
        db
          .prepare(
            `INSERT OR IGNORE INTO detached_quotes (quoted_post_id, quoting_post_id, detached_by, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(quotedActivePostId, quotingDetachedPostId, activeUserId, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(quotingDetachedPostId, mixedTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(unlistedPostId, mixedTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(followersPostId, mixedTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(deactAuthorPostId, mixedTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(publicTopicPostId, mixedTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(unlistedPostId, hiddenOnlyTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(followersPostId, hiddenOnlyTag, ts),
        db
          .prepare(
            'INSERT OR IGNORE INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)',
          )
          .bind(deactAuthorPostId, deactOnlyTag, ts),
        db
          .prepare(
            'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 5, 999999, ?)',
          )
          .bind(hiddenOnlyTag, ts),
        db
          .prepare(
            'INSERT INTO topic_stats (tag, posts_count, heat_score, updated_at) VALUES (?, 5, 999998, ?)',
          )
          .bind(deactOnlyTag, ts),
      ]);

      // 1. Topic page: only public posts from active users; fallback og:image ignores hidden/deactivated posts; hidden-only topics return 404
      const mixedTopicDoc = await buildTopicSeoDocument(
        db,
        'https://dev.example.com',
        mixedTag,
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );
      assert.equal(mixedTopicDoc.status, 200);
      const mixedMainEntity = mixedTopicDoc.jsonLd?.mainEntity as
        | { numberOfItems: number }
        | undefined;
      assert.equal(mixedMainEntity?.numberOfItems, 2);
      assert.ok(mixedTopicDoc.fallbackHtml.includes('公开且活跃的合法动态'));
      assert.ok(!mixedTopicDoc.fallbackHtml.includes('仅直链可见的动态内容'));
      assert.ok(!mixedTopicDoc.fallbackHtml.includes('仅关注者可见的动态内容'));
      assert.ok(!mixedTopicDoc.fallbackHtml.includes('停用作者发布的动态内容'));
      assert.equal(
        mixedTopicDoc.ogImage,
        `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
      );
      assert.equal(mixedTopicDoc.twitterCard, 'summary_large_image');

      const hiddenTopicDoc = await buildTopicSeoDocument(
        db,
        'https://dev.example.com',
        hiddenOnlyTag,
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );
      assert.equal(hiddenTopicDoc.status, 404);

      const deactTopicDoc = await buildTopicSeoDocument(
        db,
        'https://dev.example.com',
        deactOnlyTag,
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );
      assert.equal(deactTopicDoc.status, 404);

      // 2. Topics index excludes topics without public active posts
      const topicsIndexDoc = await buildTopicsIndexSeoDocument(
        db,
        'https://dev.example.com',
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );
      assert.equal(topicsIndexDoc.status, 200);
      assert.ok(!topicsIndexDoc.fallbackHtml.includes(hiddenOnlyTag));
      assert.ok(!topicsIndexDoc.fallbackHtml.includes(deactOnlyTag));

      // 3. Post detail: detached quote & deactivated quoted author hidden from HTML & JSON-LD; related posts exclude deactivated authors
      const detachedDoc = await buildPostSeoDocument(
        db,
        'https://dev.example.com',
        quotingDetachedPostId,
        { visitorMode: 'crawler' },
      );
      assert.equal(detachedDoc.status, 200);
      assert.equal(detachedDoc.jsonLd?.sharedContent, undefined);
      assert.ok(
        detachedDoc.fallbackHtml.includes(
          '<blockquote><p>引用的原帖已删除或不可见</p></blockquote>',
        ),
      );
      assert.ok(!detachedDoc.fallbackHtml.includes('被解除引用的原帖绝密正文'));
      assert.ok(!detachedDoc.fallbackHtml.includes('停用作者发布的动态内容'));

      const deactQuotedDoc = await buildPostSeoDocument(
        db,
        'https://dev.example.com',
        quotingDeactAuthorPostId,
        { visitorMode: 'crawler' },
      );
      assert.equal(deactQuotedDoc.status, 200);
      assert.equal(deactQuotedDoc.jsonLd?.sharedContent, undefined);
      assert.ok(
        deactQuotedDoc.fallbackHtml.includes(
          '<blockquote><p>引用的原帖已删除或不可见</p></blockquote>',
        ),
      );
      assert.ok(!deactQuotedDoc.fallbackHtml.includes('已停用作者的原帖正文'));

      // 4. Post by deactivated author returns 404
      const deactPostDoc = await buildPostSeoDocument(
        db,
        'https://dev.example.com',
        deactAuthorPostId,
        { visitorMode: 'crawler' },
      );
      assert.equal(deactPostDoc.status, 404);

      // 5. Unlisted post returns 200 with noindex, nofollow and private, no-store (never publicly cached)
      const unlistedDoc = await buildPostSeoDocument(
        db,
        'https://dev.example.com',
        unlistedPostId,
        { visitorMode: 'crawler' },
      );
      assert.equal(unlistedDoc.status, 200);
      assert.equal(unlistedDoc.robots, 'noindex, nofollow');
      assert.ok(!unlistedDoc.cacheControl.includes('public'));
      assert.equal(unlistedDoc.cacheControl, 'private, no-store');
      const unlistedHead = buildHeadTagsHtml(unlistedDoc);
      assert.ok(
        unlistedHead.includes(
          '<meta name="robots" content="noindex, nofollow" />',
        ),
      );

      // 6. User profile: deactivated user returns 404; active user only exposes public posts
      const deactUserCrawlerDoc = await buildUserSeoDocument(
        db,
        'https://dev.example.com',
        deactivatedUserId,
        { visitorMode: 'crawler' },
      );
      assert.equal(deactUserCrawlerDoc.status, 404);

      const deactUserBrowserDoc = await buildUserSeoDocument(
        db,
        'https://dev.example.com',
        deactivatedUserId,
        { visitorMode: 'browser' },
      );
      assert.equal(deactUserBrowserDoc.status, 404);

      const activeUserDoc = await buildUserSeoDocument(
        db,
        'https://dev.example.com',
        activeUserId,
        { visitorMode: 'crawler' },
      );
      assert.equal(activeUserDoc.status, 200);
      assert.ok(!activeUserDoc.fallbackHtml.includes('仅直链可见的动态内容'));
      assert.ok(!activeUserDoc.fallbackHtml.includes('仅关注者可见的动态内容'));
      assert.ok(activeUserDoc.fallbackHtml.includes('公开且活跃的合法动态'));
      const activeMainEntity = activeUserDoc.jsonLd?.mainEntity as
        | {
            interactionStatistic?: Array<{
              interactionType: string;
              userInteractionCount: number;
            }>;
          }
        | undefined;
      const writeStat = activeMainEntity?.interactionStatistic?.find(
        (s) => s.interactionType === 'https://schema.org/WriteAction',
      );
      // activeUserId has 4 public posts (quotedActivePostId, quotingDetachedPostId, quotingDeactAuthorPostId, publicTopicPostId)
      // and 2 non-public posts (unlistedPostId, followersPostId) which must be excluded
      assert.equal(writeStat?.userInteractionCount, 4);

      // 7. Home page excludes deactivated author's posts
      const homeDoc = await buildHomeSeoDocument(
        db,
        'https://dev.example.com',
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );
      assert.equal(homeDoc.status, 200);
      assert.ok(!homeDoc.fallbackHtml.includes('停用作者发布的动态内容'));
    } finally {
      await db.batch([
        db
          .prepare('DELETE FROM detached_quotes WHERE quoted_post_id = ?')
          .bind(quotedActivePostId),
        db
          .prepare('DELETE FROM post_tags WHERE tag IN (?, ?, ?)')
          .bind(mixedTag, hiddenOnlyTag, deactOnlyTag),
        db
          .prepare('DELETE FROM topic_stats WHERE tag IN (?, ?, ?)')
          .bind(mixedTag, hiddenOnlyTag, deactOnlyTag),
        db
          .prepare('DELETE FROM posts WHERE author_id IN (?, ?)')
          .bind(activeUserId, deactivatedUserId),
        db
          .prepare('DELETE FROM users WHERE id IN (?, ?)')
          .bind(activeUserId, deactivatedUserId),
      ]);
      await proxy.dispose();
    }
  });
});

describe('Edge SEO user profile privacy and zero-post noindex guards', () => {
  it('returns 200, noindex/nofollow, private no-store, and strips sensitive SSR data for private users in both crawler and browser modes', async () => {
    const privateUserSnapshot = {
      siteName: '极客社区',
      user: {
        id: 'priv-1',
        nickname: '私密作者',
        bio: '绝密个人简介不应暴露',
        avatar_url: '/api/uploads/priv-avatar',
        banner_url: '/api/uploads/priv-banner',
        links_json: JSON.stringify([
          { label: '私密外链', url: 'https://secret.example.com/profile' },
        ]),
        created_at: '2026-04-01T00:00:00.000Z',
        is_private: 1,
        is_official: 0,
        official_badge: '',
      },
      postsCount: 25,
      followersCount: 88,
      followingCount: 15,
      recentPosts: [
        {
          id: 'priv-post-1',
          content: '私密用户的帖子正文绝不能出现在SSR回退中',
          tags_json: '["Secret"]',
          likes_count: 9,
          comments_count: 3,
          created_at: '2026-04-02T00:00:00.000Z',
        },
      ],
    };

    const crawlerMock = createUserMockD1(privateUserSnapshot);
    const browserMock = createUserMockD1(privateUserSnapshot);

    const crawlerDoc = await buildUserSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'priv-1',
      new URLSearchParams('page=2'),
      { visitorMode: 'crawler' },
    );
    const browserDoc = await buildUserSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'priv-1',
      new URLSearchParams('page=2'),
      { visitorMode: 'browser' },
    );

    assert.ok(
      crawlerMock.queries.some((q) => q.includes('u.is_private')),
      'crawler SQL query must select u.is_private',
    );
    assert.ok(
      browserMock.queries.some((q) => q.includes('u.is_private')),
      'browser SQL query must select u.is_private',
    );

    for (const doc of [crawlerDoc, browserDoc]) {
      assert.equal(doc.status, 200);
      assert.equal(doc.robots, 'noindex, nofollow');
      assert.equal(doc.cacheControl, 'private, no-store');
      assert.equal(doc.jsonLd, undefined);
      assert.equal(doc.extraJsonLd, undefined);
      assert.equal(doc.ogImage, undefined);
      assert.equal(doc.prevUrl, undefined);
      assert.equal(doc.nextUrl, undefined);
      assert.equal(doc.canonicalUrl, undefined);
      assert.equal(doc.description.includes('绝密个人简介'), false);
      assert.equal(doc.description.includes('25'), false);
      assert.equal(doc.description.includes('88'), false);
    }

    assert.equal(browserDoc.fallbackHtml, '');
    assert.ok(crawlerDoc.fallbackHtml.includes('data-edge-seo="user"'));
    assert.ok(crawlerDoc.fallbackHtml.includes('私密账号'));
    assert.equal(crawlerDoc.fallbackHtml.includes('私密用户的帖子正文'), false);
    assert.equal(crawlerDoc.fallbackHtml.includes('绝密个人简介'), false);
    assert.equal(
      crawlerDoc.fallbackHtml.includes('https://secret.example.com/profile'),
      false,
    );
    assert.equal(crawlerDoc.fallbackHtml.includes('ProfilePage'), false);

    // Verify handleEdgeSeoRequest bypasses edge cache and outputs private headers
    const globalObj = globalThis as unknown as { HTMLRewriter?: unknown };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    const headAppends: string[] = [];
    const rootContents: string[] = [];

    class MockHTMLRewriter {
      private handlers = new Map<string, { element: (el: unknown) => void }>();

      on(selector: string, handler: { element: (el: unknown) => void }) {
        this.handlers.set(selector, handler);
        return this;
      }

      transform(res: Response) {
        const headHandler = this.handlers.get('head');
        if (headHandler) {
          headHandler.element({
            append(content: string) {
              headAppends.push(content);
            },
          });
        }
        const rootHandler = this.handlers.get('#root');
        if (rootHandler) {
          rootHandler.element({
            setInnerContent(content: string) {
              rootContents.push(content);
            },
          });
        }
        return res;
      }
    }

    globalObj.HTMLRewriter = MockHTMLRewriter;
    try {
      const app = new Hono<AppEnv>();
      app.all('*', handleEdgeSeoRequest);
      const assets: Fetcher = {
        fetch: async () =>
          new Response(
            '<!doctype html><html><head><title>App</title></head><body><div id="root"></div></body></html>',
            { headers: { 'content-type': 'text/html; charset=utf-8' } },
          ),
      } as unknown as Fetcher;

      const edgeRes = await app.fetch(
        new Request('https://dev.example.com/users/priv-1?page=2', {
          headers: { 'user-agent': 'Googlebot/2.1' },
        }),
        {
          DB: createUserMockD1(privateUserSnapshot).db,
          ASSETS: assets,
        } as never,
      );
      assert.equal(edgeRes.status, 200);
      assert.equal(edgeRes.headers.get('cache-control'), 'private, no-store');
      assert.equal(edgeRes.headers.get('x-edge-seo-cache'), 'BYPASS');
      const injectedHead = headAppends.join('');
      const injectedRoot = rootContents.join('');
      assert.ok(
        injectedHead.includes(
          '<meta name="robots" content="noindex, nofollow" />',
        ),
      );
      assert.equal(injectedHead.includes('application/ld+json'), false);
      assert.equal(injectedRoot.includes('私密用户的帖子正文'), false);
      assert.ok(injectedRoot.includes('私密账号'));
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
    }
  });

  it('returns noindex, follow for zero-post public users and keeps active public paginated users indexable', async () => {
    const emptyPublicSnapshot = {
      siteName: '极客社区',
      user: {
        id: 'empty-pub-1',
        nickname: '新注册用户',
        bio: '刚刚加入社区',
        avatar_url: '/api/uploads/empty-avatar',
        created_at: '2026-04-05T00:00:00.000Z',
        is_private: 0,
        is_official: 0,
        official_badge: '',
      },
      postsCount: 0,
      followersCount: 3,
      followingCount: 5,
      recentPosts: [],
    };

    const emptyCrawlerDoc = await buildUserSeoDocument(
      createUserMockD1(emptyPublicSnapshot).db,
      'https://dev.example.com',
      'empty-pub-1',
      { visitorMode: 'crawler' },
    );
    const emptyBrowserDoc = await buildUserSeoDocument(
      createUserMockD1(emptyPublicSnapshot).db,
      'https://dev.example.com',
      'empty-pub-1',
      { visitorMode: 'browser' },
    );

    for (const doc of [emptyCrawlerDoc, emptyBrowserDoc]) {
      assert.equal(doc.status, 200);
      assert.equal(doc.robots, 'noindex, follow');
      assert.equal(
        doc.cacheControl,
        'public, max-age=60, s-maxage=120, stale-while-revalidate=300',
      );
      assert.equal(
        doc.canonicalUrl,
        'https://dev.example.com/users/empty-pub-1',
      );
    }

    const activePaginatedDoc = await buildUserSeoDocument(
      createUserMockD1({
        siteName: '极客社区',
        user: {
          id: 'active-pub-1',
          nickname: '活跃作者',
          bio: '持续分享技术动态',
          avatar_url: '/api/uploads/active-avatar',
          created_at: '2026-03-01T00:00:00.000Z',
          is_private: 0,
          is_official: 0,
          official_badge: '',
        },
        postsCount: 25,
        followersCount: 50,
        followingCount: 10,
        recentPosts: [
          {
            id: 'p-page-2',
            content: '第2页公开动态内容',
            tags_json: '["TypeScript"]',
            likes_count: 4,
            comments_count: 1,
            created_at: '2026-04-01T00:00:00.000Z',
          },
        ],
      }).db,
      'https://dev.example.com',
      'active-pub-1',
      new URLSearchParams('page=2'),
      { visitorMode: 'crawler' },
    );

    assert.equal(activePaginatedDoc.status, 200);
    assert.equal(activePaginatedDoc.robots, undefined);
    assert.equal(
      activePaginatedDoc.canonicalUrl,
      'https://dev.example.com/users/active-pub-1?page=2',
    );
    assert.equal(
      activePaginatedDoc.prevUrl,
      'https://dev.example.com/users/active-pub-1',
    );
    assert.equal(
      activePaginatedDoc.nextUrl,
      'https://dev.example.com/users/active-pub-1?page=3',
    );
    const activeHead = buildHeadTagsHtml(activePaginatedDoc);
    assert.ok(
      activeHead.includes(
        `<meta name="robots" content="${DEFAULT_INDEX_ROBOTS}" />`,
      ),
    );
  });
});

describe('multilingual SEO filter guards and dynamic post language metadata', () => {
  it('treats non-empty lang as non-indexable on home, topic, and topics index while ignoring whitespace-only lang', () => {
    assert.equal(
      hasNonIndexableFeedQuery(new URLSearchParams('lang=en')),
      true,
    );
    assert.equal(
      hasNonIndexableFeedQuery(new URLSearchParams('lang=%20%20%20')),
      false,
    );
    assert.equal(
      hasNonIndexableTopicsIndexQuery(new URLSearchParams('lang=en')),
      true,
    );
    assert.equal(
      hasNonIndexableTopicsIndexQuery(new URLSearchParams('lang=%20%20')),
      false,
    );

    // Legacy /?tag=AI&lang=en must not 301-redirect and drop lang=en
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=AI&lang=en'),
      ),
      null,
    );
    assert.equal(
      resolveLegacyHomeTagRedirectUrl(
        new URL('https://dev.example.com/?tag=AI&lang=%20%20'),
      ),
      'https://dev.example.com/topics/AI',
    );

    // Edge cache keys isolate ?lang= requests with __filtered=1
    const homeFilteredKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/?lang=en&page=2'),
      { kind: 'home' },
      'crawler',
    );
    assert.equal(
      homeFilteredKey?.url,
      'https://dev.example.com/?page=2&__filtered=1&__seo_visitor=crawler',
    );

    const topicFilteredKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/topics/AI?lang=ja'),
      { kind: 'topic', tag: 'AI' },
      'browser',
    );
    assert.equal(
      topicFilteredKey?.url,
      'https://dev.example.com/topics/AI?__filtered=1&__seo_visitor=browser',
    );

    const topicsIndexFilteredKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/topics?lang=en'),
      { kind: 'topics_index' },
      'crawler',
    );
    assert.equal(
      topicsIndexFilteredKey?.url,
      'https://dev.example.com/topics?__filtered=1&__seo_visitor=crawler',
    );
  });

  it('converges canonical URLs, omits rel=prev/next, and sets noindex, follow when ?lang= is present', async () => {
    const homeMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE * 3,
      posts: [],
    });
    const homeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams('lang=en&page=2'),
    );
    assert.equal(homeDoc.robots, 'noindex, follow');
    assert.equal(homeDoc.canonicalUrl, 'https://dev.example.com/');
    assert.equal(homeDoc.prevUrl, undefined);
    assert.equal(homeDoc.nextUrl, undefined);

    const topicMock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE * 3,
      topicStats: [
        {
          tag: 'AI',
          posts_count: HOME_SEO_PAGE_SIZE * 3,
          heat_score: 100,
          updated_at: '2026-12-24T00:00:00.000Z',
        },
      ],
      posts: [],
    });
    const topicDoc = await buildTopicSeoDocument(
      topicMock.db,
      'https://dev.example.com',
      'AI',
      new URLSearchParams('lang=ja&page=2'),
    );
    assert.equal(topicDoc.robots, 'noindex, follow');
    assert.equal(topicDoc.canonicalUrl, 'https://dev.example.com/topics/AI');
    assert.equal(topicDoc.prevUrl, undefined);
    assert.equal(topicDoc.nextUrl, undefined);
  });

  it('emits dynamic html[lang], Content-Language (GET/HEAD), og:locale, inLanguage, and <article lang> for posts with valid language and falls back safely otherwise', async () => {
    type Handler = {
      element(el: {
        setAttribute(name: string, value: string): void;
        setInnerContent(content: string, opts?: { html?: boolean }): void;
        append(content: string, opts?: { html?: boolean }): void;
        remove(): void;
      }): void;
    };

    class LangAwareMockHTMLRewriter {
      private handlers: Array<{ selector: string; handler: Handler }> = [];

      on(selector: string, handler: Handler) {
        this.handlers.push({ selector, handler });
        return this;
      }

      transform(response: Response): Response {
        const handlers = this.handlers;
        const transformedStream = response.text().then((rawHtml) => {
          let html = rawHtml;
          for (const { selector, handler } of handlers) {
            if (selector === 'html') {
              handler.element({
                setAttribute(name: string, value: string) {
                  if (name === 'lang') {
                    html = html.replace(
                      /<html[^>]*>/,
                      `<html lang="${escapeHtml(value)}">`,
                    );
                  }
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
            const text = await transformedStream;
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

    const globalObj = globalThis as unknown as { HTMLRewriter?: unknown };
    const originalHtmlRewriter = globalObj.HTMLRewriter;
    globalObj.HTMLRewriter = LangAwareMockHTMLRewriter;

    try {
      const baseHtml =
        '<!doctype html><html lang="zh-CN"><head><title>dev社区</title></head><body><div id="root"></div></body></html>';

      // 1. English post
      const enMock = createPostMockD1({
        siteName: 'dev社区',
        post: makeBasePostRow({
          id: 'post-en-1',
          content: 'Building fast edge SEO pipelines with Cloudflare Workers.',
          language: 'en',
        }),
      });
      const enDoc = await buildPostSeoDocument(
        enMock.db,
        'https://dev.example.com',
        'post-en-1',
        { visitorMode: 'crawler' },
      );
      const enPostQuery = enMock.queries.find((q) =>
        q.includes('FROM posts p'),
      );
      assert.ok(enPostQuery?.includes('p.language'));
      assert.equal(enDoc.htmlLang, 'en');
      assert.equal(enDoc.contentLanguage, 'en');
      assert.equal(enDoc.ogLocale, 'en_US');
      assert.equal(enDoc.jsonLd?.inLanguage, 'en');
      assert.equal(enDoc.fallbackHtml.includes('<article lang="en">'), true);

      const enGetRes = applySeoRewriter(new Response(baseHtml), enDoc, 'GET', {
        injectFallbackHtml: true,
      });
      assert.equal(enGetRes.headers.get('Content-Language'), 'en');
      const enHtml = await enGetRes.text();
      assert.equal(enHtml.includes('<html lang="en">'), true);
      assert.equal(
        enHtml.includes('<meta property="og:locale" content="en_US" />'),
        true,
      );
      assert.equal(enHtml.includes('"inLanguage":"en"'), true);
      assert.equal(enHtml.includes('<article lang="en">'), true);

      const enHeadRes = applySeoRewriter(new Response(baseHtml), enDoc, 'HEAD');
      assert.equal(enHeadRes.headers.get('Content-Language'), 'en');
      assert.equal(await enHeadRes.text(), '');

      // 2. Japanese post
      const jaMock = createPostMockD1({
        siteName: 'dev社区',
        post: makeBasePostRow({
          id: 'post-ja-1',
          content: 'Cloudflare Workersで多言語SEOを最適化する実践メモ。',
          language: 'ja',
        }),
      });
      const jaDoc = await buildPostSeoDocument(
        jaMock.db,
        'https://dev.example.com',
        'post-ja-1',
        { visitorMode: 'crawler' },
      );
      assert.equal(jaDoc.htmlLang, 'ja');
      assert.equal(jaDoc.contentLanguage, 'ja');
      assert.equal(jaDoc.ogLocale, 'ja_JP');
      assert.equal(jaDoc.jsonLd?.inLanguage, 'ja');
      assert.equal(jaDoc.fallbackHtml.includes('<article lang="ja">'), true);

      const jaGetRes = applySeoRewriter(new Response(baseHtml), jaDoc, 'GET', {
        injectFallbackHtml: true,
      });
      assert.equal(jaGetRes.headers.get('Content-Language'), 'ja');
      const jaHtml = await jaGetRes.text();
      assert.equal(jaHtml.includes('<html lang="ja">'), true);
      assert.equal(
        jaHtml.includes('<meta property="og:locale" content="ja_JP" />'),
        true,
      );
      assert.equal(jaHtml.includes('"inLanguage":"ja"'), true);
      assert.equal(jaHtml.includes('<article lang="ja">'), true);

      const jaHeadRes = applySeoRewriter(new Response(baseHtml), jaDoc, 'HEAD');
      assert.equal(jaHeadRes.headers.get('Content-Language'), 'ja');

      // 3. NULL or unrecognized language falls back cleanly to zh-CN / zh_CN without inLanguage or <article lang>
      for (const rawLanguage of [null, '   ', 'xx-INVALID'] as const) {
        const fallbackMock = createPostMockD1({
          siteName: 'dev社区',
          post: makeBasePostRow({
            id: 'post-null-1',
            language: rawLanguage,
          }),
        });
        const fallbackDoc = await buildPostSeoDocument(
          fallbackMock.db,
          'https://dev.example.com',
          'post-null-1',
          { visitorMode: 'crawler' },
        );
        assert.equal(fallbackDoc.htmlLang, 'zh-CN');
        assert.equal(fallbackDoc.contentLanguage, 'zh-CN');
        assert.equal(fallbackDoc.ogLocale, 'zh_CN');
        assert.equal('inLanguage' in (fallbackDoc.jsonLd ?? {}), false);
        assert.equal(fallbackDoc.fallbackHtml.includes('<article>'), true);
        assert.equal(
          fallbackDoc.fallbackHtml.includes('<article lang='),
          false,
        );

        const fallbackRes = applySeoRewriter(
          new Response(baseHtml),
          fallbackDoc,
          'GET',
          { injectFallbackHtml: true },
        );
        assert.equal(fallbackRes.headers.get('Content-Language'), 'zh-CN');
        const fallbackHtml = await fallbackRes.text();
        assert.equal(fallbackHtml.includes('<html lang="zh-CN">'), true);
        assert.equal(
          fallbackHtml.includes(
            '<meta property="og:locale" content="zh_CN" />',
          ),
          true,
        );
        assert.equal(fallbackHtml.includes('"inLanguage"'), false);
      }
    } finally {
      if (originalHtmlRewriter === undefined) {
        delete globalObj.HTMLRewriter;
      } else {
        globalObj.HTMLRewriter = originalHtmlRewriter;
      }
    }
  });
});

describe('buildTopicSeoDocument co-occurring related topics SSR', () => {
  it('queries co-occurring indexable related topics in the same db.batch and renders semantic nav links', async () => {
    const mock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 14,
      posts: [
        {
          id: 'post-agent-1',
          author_id: 'official_trends',
          content: 'AIAgent 安全架构演进与工程落地。',
          tags_json: JSON.stringify(['AIAgent', 'AI安全', '网络安全']),
          likes_count: 10,
          comments_count: 2,
          created_at: '2026-12-24T08:00:00.000Z',
          author_nickname: '每日热点',
        },
      ],
      relatedTopics: [
        {
          tag: 'AI安全',
          co_occurrence_count: 5,
          posts_count: 18,
          heat_score: 280,
        },
        {
          tag: '网络安全',
          co_occurrence_count: 3,
          posts_count: 57,
          heat_score: 900,
        },
        {
          tag: '孤立单帖标签',
          co_occurrence_count: 1,
          posts_count: 1,
          heat_score: 10,
        },
      ],
    });

    const doc = await buildTopicSeoDocument(
      mock.db,
      'https://community.example.com',
      'AIAgent',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );

    // Must remain a single db.batch call with no extra serial D1 round-trip
    assert.equal(mock.batchCalls(), 1);

    const relatedStmt = mock.statements.find((s) =>
      s.sql.includes('co_occurrence_count'),
    );
    assert.ok(
      relatedStmt,
      'Expected co-occurring related topics query inside db.batch',
    );
    assert.ok(relatedStmt.sql.includes("p.visibility = 'public'"));
    assert.ok(relatedStmt.sql.includes("u.status = 'active'"));
    assert.ok(relatedStmt.sql.includes('ts.posts_count >= ?'));
    assert.ok(relatedStmt.sql.includes('recent_topic_posts'));
    assert.deepEqual(relatedStmt.params, [
      'AIAgent',
      500,
      'AIAgent',
      'AIAgent',
      MIN_INDEXABLE_TOPIC_POSTS,
      32,
    ]);

    assert.equal(doc.status, 200);
    assert.ok(doc.fallbackHtml.includes('data-edge-seo="related-topics"'));
    assert.ok(doc.fallbackHtml.includes('aria-label="相关话题"'));
    assert.ok(
      doc.fallbackHtml.includes(
        `href="/topics/${encodeURIComponent('AI安全')}"`,
      ),
    );
    assert.ok(
      doc.fallbackHtml.includes(
        `href="/topics/${encodeURIComponent('网络安全')}"`,
      ),
    );
    // Single-post orphan tag (< MIN_INDEXABLE_TOPIC_POSTS) is excluded
    assert.equal(doc.fallbackHtml.includes('孤立单帖标签'), false);
  });

  it('omits related topics nav when empty or in browser visitorMode', async () => {
    const emptyMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 4,
      posts: [
        {
          id: 'post-empty-rel',
          author_id: 'user-1',
          content: '没有共现标签的话题测试。',
          tags_json: JSON.stringify(['独立话题']),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-24T08:00:00.000Z',
          author_nickname: '开发者',
        },
      ],
      relatedTopics: [],
    });

    const crawlerDoc = await buildTopicSeoDocument(
      emptyMock.db,
      'https://community.example.com',
      '独立话题',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(crawlerDoc.status, 200);
    assert.equal(
      crawlerDoc.fallbackHtml.includes('data-edge-seo="related-topics"'),
      false,
    );

    const browserMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 4,
      posts: [
        {
          id: 'post-browser-rel',
          author_id: 'user-1',
          content: '浏览器模式测试。',
          tags_json: JSON.stringify(['AIAgent', 'AI安全']),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-24T08:00:00.000Z',
          author_nickname: '开发者',
        },
      ],
      relatedTopics: [
        {
          tag: 'AI安全',
          co_occurrence_count: 2,
          posts_count: 10,
          heat_score: 120,
        },
      ],
    });
    const browserDoc = await buildTopicSeoDocument(
      browserMock.db,
      'https://community.example.com',
      'AIAgent',
      new URLSearchParams(),
      { visitorMode: 'browser' },
    );
    assert.equal(browserDoc.status, 200);
    assert.equal(browserDoc.fallbackHtml, '');
  });
});

describe('SEO JSON-LD structured fields and raster OG share image fallbacks', () => {
  it('emits Comment datePublished (not dateCreated) and ?commentId= deep-link url in post JSON-LD', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-comment-seo',
        content: '测试评论结构化数据。正文内容',
      }),
      comments: [
        {
          id: 'cmt-1',
          content: '第一条评论',
          created_at: '2026-12-24T10:00:00.000Z',
          author_id: 'u-alice',
          author_nickname: 'Alice',
        },
        {
          id: 'cmt/special id',
          content: '带特殊字符 ID 的评论',
          created_at: '2026-12-24T10:05:00.000Z',
          author_id: 'u-bob',
          author_nickname: 'Bob',
        },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-comment-seo',
    );
    const comments = doc.jsonLd?.comment as Array<Record<string, unknown>>;
    assert.equal(Array.isArray(comments), true);
    assert.equal(comments.length, 2);

    assert.deepEqual(comments[0], {
      '@type': 'Comment',
      text: '第一条评论',
      datePublished: '2026-12-24T10:00:00.000Z',
      url: 'https://dev.example.com/posts/post-comment-seo?commentId=cmt-1',
      author: {
        '@type': 'Person',
        name: 'Alice',
        url: 'https://dev.example.com/users/u-alice',
      },
      interactionStatistic: [
        {
          '@type': 'InteractionCounter',
          interactionType: 'https://schema.org/LikeAction',
          userInteractionCount: 0,
        },
      ],
    });
    assert.equal('dateCreated' in comments[0], false);
    assert.equal(
      comments[1].url,
      'https://dev.example.com/posts/post-comment-seo?commentId=cmt%2Fspecial%20id',
    );
    assert.equal(comments[1].datePublished, '2026-12-24T10:05:00.000Z');
    assert.equal('dateCreated' in comments[1], false);
  });

  it('sets author.@type to Organization for official posts and Person for regular posts', async () => {
    const officialMock = createPostMockD1({
      post: makeBasePostRow({
        id: 'trend-official-1',
        author_id: 'official_trends',
        author_nickname: '热点观察',
        author_is_official: 1,
        author_official_badge: '官方',
      }),
    });
    const officialDoc = await buildPostSeoDocument(
      officialMock.db,
      'https://dev.example.com',
      'trend-official-1',
    );
    assert.deepEqual(officialDoc.jsonLd?.author, {
      '@type': 'Organization',
      name: '热点观察',
      url: 'https://dev.example.com/users/official_trends',
    });

    const regularMock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-regular-1',
        author_id: 'u-dev',
        author_nickname: '普通开发者',
        author_is_official: 0,
      }),
    });
    const regularDoc = await buildPostSeoDocument(
      regularMock.db,
      'https://dev.example.com',
      'post-regular-1',
    );
    assert.deepEqual(regularDoc.jsonLd?.author, {
      '@type': 'Person',
      name: '普通开发者',
      url: 'https://dev.example.com/users/u-dev',
    });
  });

  it('emits ImageObject array with caption/description only when alt is non-empty', async () => {
    const mock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-img-obj',
        images_json: JSON.stringify([
          { url: 'https://cdn.example.com/a.png', alt: '  模型架构示意图  ' },
          { url: 'https://cdn.example.com/b.png', alt: '' },
          { url: 'https://cdn.example.com/c.png', alt: '   \t\n  ' },
        ]),
      }),
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-img-obj',
    );
    const images = doc.jsonLd?.image as Array<Record<string, unknown>>;
    assert.deepEqual(images, [
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/a.png',
        caption: '模型架构示意图',
        description: '模型架构示意图',
      },
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/b.png',
      },
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/c.png',
      },
    ]);
    assert.equal('caption' in images[1], false);
    assert.equal('description' in images[1], false);
    assert.equal('caption' in images[2], false);
    assert.equal('description' in images[2], false);
  });

  it('extracts deduplicated citation URLs only after 参考出处：/参考出处: and omits citation when absent or invalid', async () => {
    assert.deepEqual(
      extractCitationUrlsFromContent(
        '正文前置链接 https://ignored.example.com/before\n\n参考出处：\n- TechCrunch: https://techcrunch.com/2026/12/24/story/\n- GitHub: https://github.com/org/repo.\n- Duplicate: https://techcrunch.com/2026/12/24/story/\n- Invalid: javascript:alert(1) ftp://files.example.com/a',
      ),
      [
        'https://techcrunch.com/2026/12/24/story/',
        'https://github.com/org/repo',
      ],
    );

    assert.deepEqual(
      extractCitationUrlsFromContent(
        '半角冒号测试\n参考出处: https://example.org/ref-1 与 http://example.org/ref-2',
      ),
      ['https://example.org/ref-1', 'http://example.org/ref-2'],
    );

    assert.deepEqual(
      extractCitationUrlsFromContent(
        '没有参考出处标记 https://example.org/only-in-body',
      ),
      [],
    );

    const citedMock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-cited',
        content:
          '主正文含非出处链接 https://body.example.com/intro\n\n参考出处：\n- 报道：https://news.example.com/a\n- 文档：https://docs.example.com/b\n- 重复：https://news.example.com/a',
      }),
    });
    const citedDoc = await buildPostSeoDocument(
      citedMock.db,
      'https://dev.example.com',
      'post-cited',
    );
    assert.deepEqual(citedDoc.jsonLd?.citation, [
      'https://news.example.com/a',
      'https://docs.example.com/b',
    ]);

    const uncitedMock = createPostMockD1({
      post: makeBasePostRow({
        id: 'post-uncited',
        content:
          '普通正文 https://body.example.com/link\n\n参考出处：\n暂无外部链接（仅本地测试 javascript:void(0)）',
      }),
    });
    const uncitedDoc = await buildPostSeoDocument(
      uncitedMock.db,
      'https://dev.example.com',
      'post-uncited',
    );
    assert.equal('citation' in (uncitedDoc.jsonLd ?? {}), false);
  });

  it('filters .svg URLs case-insensitively in isRasterOgImageUrl while keeping raster and extensionless upload URLs', () => {
    assert.equal(
      isRasterOgImageUrl('https://dev.example.com/avatars/official-trends.svg'),
      false,
    );
    assert.equal(
      isRasterOgImageUrl(
        'https://dev.example.com/avatars/OFFICIAL-TRENDS.SVG?v=1#top',
      ),
      false,
    );
    assert.equal(isRasterOgImageUrl('javascript:alert(1)'), false);
    assert.equal(isRasterOgImageUrl(null), false);
    assert.equal(isRasterOgImageUrl(''), false);

    assert.equal(
      isRasterOgImageUrl('https://dev.example.com/og-default.png'),
      true,
    );
    assert.equal(
      isRasterOgImageUrl('https://dev.example.com/api/uploads/avatar-42'),
      true,
    );
    assert.equal(
      isRasterOgImageUrl('https://cdn.example.com/photo.webp?w=1200'),
      true,
    );
  });

  it('falls back to /og-default.png for SVG-only official profiles in both og:image and ProfilePage.mainEntity.image with Organization type', async () => {
    const officialMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'official_trends',
        nickname: '热点观察',
        bio: '每日精选全球科技与开源热点',
        avatar_url: '/avatars/official-trends.svg',
        banner_url: '',
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 1,
        official_badge: '官方',
      },
      postsCount: 20,
      followersCount: 500,
      followingCount: 0,
      recentPosts: [],
    });

    const officialDoc = await buildUserSeoDocument(
      officialMock.db,
      'https://dev.example.com/',
      'official_trends',
      { visitorMode: 'crawler' },
    );

    assert.equal(
      officialDoc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(officialDoc.ogImageAlt, '热点观察的主页 - dev社区');
    assert.equal(officialDoc.twitterCard, 'summary_large_image');

    const mainEntity = officialDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.equal(mainEntity['@type'], 'Organization');
    assert.equal(
      mainEntity.image,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );

    const headHtml = buildHeadTagsHtml(officialDoc);
    assert.equal(
      headHtml.includes(
        '<meta property="og:image" content="https://dev.example.com/og-default.png" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta property="og:image:alt" content="热点观察的主页 - dev社区" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:image" content="https://dev.example.com/og-default.png" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
      true,
    );

    // Uppercase .SVG?v=1 banner falls back to raster avatar with summary card
    const svgBannerMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'user-svg-banner',
        nickname: '测试用户',
        bio: '',
        avatar_url: '/api/uploads/avatar-raster',
        banner_url: 'https://cdn.example.com/BANNER.SVG?v=1',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      postsCount: 1,
      followersCount: 2,
      followingCount: 3,
      recentPosts: [],
    });
    const svgBannerDoc = await buildUserSeoDocument(
      svgBannerMock.db,
      'https://dev.example.com',
      'user-svg-banner',
    );
    assert.equal(
      svgBannerDoc.ogImage,
      'https://dev.example.com/api/uploads/avatar-raster',
    );
    assert.equal(svgBannerDoc.ogImageAlt, '测试用户的头像 - dev社区');
    assert.equal(svgBannerDoc.twitterCard, 'summary');
  });

  it('emits default raster og:image, og:image:alt, and summary_large_image for /topics index pages', async () => {
    const createTopicsDb = (): D1Database =>
      ({
        prepare(sql: string) {
          const stmt = {
            bind() {
              return stmt;
            },
            async first() {
              return null;
            },
            async all() {
              return { results: [] };
            },
            async run() {
              return { success: true };
            },
            _sql: sql,
          };
          return stmt as unknown as D1PreparedStatement;
        },
        async batch(statements: D1PreparedStatement[]) {
          return statements.map((stmt) => {
            const sql = (stmt as unknown as { _sql: string })._sql;
            if (sql.includes('FROM admin_config')) {
              return { results: [{ site_name: 'dev社区' }] } as D1Result;
            }
            if (sql.includes('COUNT(*) AS cnt')) {
              return { results: [{ cnt: 30 }] } as D1Result;
            }
            return {
              results: [{ tag: 'AI工程', posts_count: 10, heat_score: 99 }],
            } as D1Result;
          });
        },
      }) as unknown as D1Database;

    const doc = await buildTopicsIndexSeoDocument(
      createTopicsDb(),
      'https://dev.example.com/',
      new URLSearchParams('page=2'),
      { visitorMode: 'crawler' },
    );
    assert.equal(
      doc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(doc.ogImageAlt, '热门话题目录 - dev社区');
    assert.equal(doc.twitterCard, 'summary_large_image');

    const headHtml = buildHeadTagsHtml(doc);
    assert.equal(
      headHtml.includes(
        '<meta property="og:image" content="https://dev.example.com/og-default.png" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta property="og:image:alt" content="热门话题目录 - dev社区" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:card" content="summary_large_image" />',
      ),
      true,
    );
    assert.equal(
      headHtml.includes(
        '<meta name="twitter:image" content="https://dev.example.com/og-default.png" />',
      ),
      true,
    );
  });

  it('provides a valid 1200x630 static PNG asset at client/public/og-default.png passed through by isStaticAssetPath', () => {
    assert.equal(isStaticAssetPath(DEFAULT_OG_IMAGE_PATH), true);
    assert.deepEqual(classifySeoRoute(DEFAULT_OG_IMAGE_PATH), {
      kind: 'passthrough',
    });

    const pngPath = path.resolve(
      process.cwd(),
      'client/public',
      DEFAULT_OG_IMAGE_PATH.replace(/^\/+/, ''),
    );
    assert.equal(fs.existsSync(pngPath), true, `Missing asset at ${pngPath}`);

    const buf = fs.readFileSync(pngPath);
    assert.equal(
      buf.subarray(0, 8).toString('hex'),
      '89504e470d0a1a0a',
      'og-default.png must have valid PNG magic signature',
    );
    assert.equal(
      buf.readUInt32BE(16),
      1200,
      'og-default.png width must be 1200',
    );
    assert.equal(
      buf.readUInt32BE(20),
      630,
      'og-default.png height must be 630',
    );
  });
});

describe('Profile rel="me" head tags, official entity types, featured tags SSR links, and user query crawl control', () => {
  it('emits deduplicated escaped <link rel="me"> tags in buildHeadTagsHtml and in both browser and crawler modes for public profiles while hiding them for private profiles', async () => {
    const headOnlyHtml = buildHeadTagsHtml({
      status: 200,
      title: 'Test',
      description: 'Desc',
      ogSiteName: 'dev社区',
      relMeUrls: [
        'https://mastodon.social/@creator',
        '  ',
        'https://mastodon.social/@creator',
        'https://blog.example.com/?a=1&b="2"',
      ],
      fallbackHtml: '',
      cacheControl: 'public, max-age=60',
    });

    assert.equal(
      (headOnlyHtml.match(/<link rel="me" /g) ?? []).length,
      2,
      'should deduplicate and skip blank relMeUrls',
    );
    assert.equal(
      headOnlyHtml.includes(
        '<link rel="me" href="https://mastodon.social/@creator" />',
      ),
      true,
    );
    assert.equal(
      headOnlyHtml.includes(
        '<link rel="me" href="https://blog.example.com/?a=1&amp;b=&quot;2&quot;" />',
      ),
      true,
    );

    const linksJson = JSON.stringify([
      {
        label: 'Mastodon',
        url: 'https://mastodon.social/@official',
        verifiedAt: '2026-06-01T00:00:00.000Z',
      },
      {
        label: 'GitHub',
        url: 'https://github.com/official?tab=repositories&type=source',
      },
    ]);

    const browserMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'official_trends',
        nickname: '热点观察',
        bio: '官方账号',
        avatar_url: '/avatars/official.svg',
        links_json: linksJson,
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 1,
        official_badge: '官方',
      },
      postsCount: 10,
      followersCount: 200,
      followingCount: 5,
    });
    const crawlerMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'official_trends',
        nickname: '热点观察',
        bio: '官方账号',
        avatar_url: '/avatars/official.svg',
        links_json: linksJson,
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 1,
        official_badge: '官方',
      },
      postsCount: 10,
      followersCount: 200,
      followingCount: 5,
    });

    const browserDoc = await buildUserSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'official_trends',
      { visitorMode: 'browser' },
    );
    const crawlerDoc = await buildUserSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'official_trends',
      { visitorMode: 'crawler' },
    );

    assert.deepEqual(browserDoc.relMeUrls, [
      'https://mastodon.social/@official',
      'https://github.com/official?tab=repositories&type=source',
    ]);
    assert.deepEqual(crawlerDoc.relMeUrls, browserDoc.relMeUrls);

    const browserHead = buildHeadTagsHtml(browserDoc);
    const crawlerHead = buildHeadTagsHtml(crawlerDoc);
    for (const headHtml of [browserHead, crawlerHead]) {
      assert.equal(
        headHtml.includes(
          '<link rel="me" href="https://mastodon.social/@official" />',
        ),
        true,
      );
      assert.equal(
        headHtml.includes(
          '<link rel="me" href="https://github.com/official?tab=repositories&amp;type=source" />',
        ),
        true,
      );
    }

    // Verified vs unverified rel attributes in crawler fallback HTML
    assert.equal(
      crawlerDoc.fallbackHtml.includes(
        'href="https://mastodon.social/@official" target="_blank" rel="me noopener noreferrer">Mastodon</a>',
      ),
      true,
    );
    assert.equal(
      crawlerDoc.fallbackHtml.includes(
        'href="https://github.com/official?tab=repositories&amp;type=source" target="_blank" rel="me nofollow ugc noopener noreferrer">GitHub</a>',
      ),
      true,
    );

    // Private profile must never leak relMeUrls or featured tags
    const privateMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'private_user',
        nickname: '私密用户',
        bio: '私密简介',
        avatar_url: '/api/uploads/private-avatar',
        links_json: linksJson,
        created_at: '2026-01-01T00:00:00.000Z',
        is_private: 1,
        is_official: 0,
        official_badge: '',
      },
      featuredTags: [{ tag: '秘密话题' }],
      postsCount: 5,
    });

    const privateBrowserDoc = await buildUserSeoDocument(
      privateMock.db,
      'https://dev.example.com',
      'private_user',
      { visitorMode: 'browser' },
    );
    const privateCrawlerDoc = await buildUserSeoDocument(
      privateMock.db,
      'https://dev.example.com',
      'private_user',
      { visitorMode: 'crawler' },
    );
    assert.equal(privateBrowserDoc.relMeUrls, undefined);
    assert.equal(privateCrawlerDoc.relMeUrls, undefined);
    assert.equal(
      buildHeadTagsHtml(privateBrowserDoc).includes('rel="me"'),
      false,
    );
    assert.equal(
      buildHeadTagsHtml(privateCrawlerDoc).includes('rel="me"'),
      false,
    );
    assert.equal(privateCrawlerDoc.fallbackHtml.includes('秘密话题'), false);
    assert.equal(
      privateCrawlerDoc.fallbackHtml.includes('user-featured-tags'),
      false,
    );
  });

  it('outputs Organization for official profiles and Person for regular profiles in both modes, falling back mainEntity.image for empty or .svg avatars', async () => {
    const officialBrowserMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'official_1',
        nickname: '官方号',
        bio: '官方公告',
        avatar_url: '',
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 1,
        official_badge: '官方',
      },
      postsCount: 4,
    });
    const officialBrowserDoc = await buildUserSeoDocument(
      officialBrowserMock.db,
      'https://dev.example.com',
      'official_1',
      { visitorMode: 'browser' },
    );
    const officialEntity = officialBrowserDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.equal(officialEntity['@type'], 'Organization');
    assert.equal(
      officialEntity.image,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );

    const regularMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'member_1',
        nickname: '普通开发者',
        bio: '日常分享',
        avatar_url: '/api/uploads/member-avatar',
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 0,
        official_badge: '',
      },
      postsCount: 4,
    });
    const regularDoc = await buildUserSeoDocument(
      regularMock.db,
      'https://dev.example.com',
      'member_1',
      { visitorMode: 'browser' },
    );
    const regularEntity = regularDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.equal(regularEntity['@type'], 'Person');
    assert.equal(
      regularEntity.image,
      'https://dev.example.com/api/uploads/member-avatar',
    );
  });

  it('sets sharedContent.author @type to Organization when quoted post author is official and Person otherwise', async () => {
    const officialQuotedMock = createPostMockD1({
      post: makeBasePostRow({
        quoted_post_id: 'orig-official',
        quoted_id: 'orig-official',
        quoted_content: '官方发布新版本公告。',
        quoted_created_at: '2026-04-08T06:00:00.000Z',
        quoted_author_id: 'official_trends',
        quoted_author_nickname: '热点观察',
        quoted_author_is_official: 1,
      }),
    });

    const officialQuotedDoc = await buildPostSeoDocument(
      officialQuotedMock.db,
      'https://dev.example.com',
      'post-100',
    );
    assert.equal(
      officialQuotedMock.queries.some((q) =>
        q.includes('LEFT JOIN official_accounts qoa ON qoa.user_id = qu.id'),
      ),
      true,
    );
    const sharedOfficial = officialQuotedDoc.jsonLd?.sharedContent as Record<
      string,
      unknown
    >;
    assert.deepEqual(sharedOfficial.author, {
      '@type': 'Organization',
      name: '热点观察',
      url: 'https://dev.example.com/users/official_trends',
    });

    const regularQuotedMock = createPostMockD1({
      post: makeBasePostRow({
        quoted_post_id: 'orig-regular',
        quoted_id: 'orig-regular',
        quoted_content: '普通用户分享。',
        quoted_created_at: '2026-04-08T06:00:00.000Z',
        quoted_author_id: 'user-regular',
        quoted_author_nickname: '开发者甲',
        quoted_author_is_official: 0,
      }),
    });
    const regularQuotedDoc = await buildPostSeoDocument(
      regularQuotedMock.db,
      'https://dev.example.com',
      'post-100',
    );
    const sharedRegular = regularQuotedDoc.jsonLd?.sharedContent as Record<
      string,
      unknown
    >;
    assert.deepEqual(sharedRegular.author, {
      '@type': 'Person',
      name: '开发者甲',
      url: 'https://dev.example.com/users/user-regular',
    });
  });

  it('renders user_featured_tags SSR links to /topics/{tag} in crawler mode and omits empty container when none exist', async () => {
    const withTagsMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'creator_tags',
        nickname: '话题作者',
        bio: '专注 AI 与前端工程',
        avatar_url: '/api/uploads/a1',
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 0,
        official_badge: '',
      },
      postsCount: 5,
      featuredTags: [
        { tag: 'AI Agent' },
        { tag: '网络安全' },
        { tag: 'AI Agent' },
        { tag: '   ' },
      ],
    });

    const withTagsDoc = await buildUserSeoDocument(
      withTagsMock.db,
      'https://dev.example.com',
      'creator_tags',
      { visitorMode: 'crawler' },
    );

    const featuredQuery = withTagsMock.queries.find((q) =>
      q.includes('FROM user_featured_tags'),
    );
    assert.ok(featuredQuery, 'should query user_featured_tags in crawler mode');
    assert.equal(
      featuredQuery.includes('ORDER BY position ASC, created_at ASC, tag ASC'),
      true,
    );
    assert.equal(
      withTagsDoc.fallbackHtml.includes(
        '<nav aria-label="精选话题" data-edge-seo="user-featured-tags">',
      ),
      true,
    );
    assert.equal(
      withTagsDoc.fallbackHtml.includes(
        '<li><a href="/topics/AI%20Agent">#AI Agent</a></li>',
      ),
      true,
    );
    assert.equal(
      withTagsDoc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('网络安全')}">#网络安全</a></li>`,
      ),
      true,
    );
    assert.equal(
      (withTagsDoc.fallbackHtml.match(/#AI Agent/g) ?? []).length,
      1,
      'should deduplicate featured tags',
    );

    // No featured tags => do not render empty container
    const withoutTagsMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'creator_no_tags',
        nickname: '无精选话题作者',
        bio: '',
        avatar_url: '/api/uploads/a2',
        created_at: '2026-01-01T00:00:00.000Z',
        is_official: 0,
        official_badge: '',
      },
      postsCount: 5,
      featuredTags: [],
    });
    const withoutTagsDoc = await buildUserSeoDocument(
      withoutTagsMock.db,
      'https://dev.example.com',
      'creator_no_tags',
      { visitorMode: 'crawler' },
    );
    assert.equal(
      withoutTagsDoc.fallbackHtml.includes(
        'data-edge-seo="user-featured-tags"',
      ),
      false,
    );
    assert.equal(
      withoutTagsDoc.fallbackHtml.includes('aria-label="精选话题"'),
      false,
    );
  });

  it('applies noindex, follow and __filtered=1 cache isolation for non-empty ?q=, ?tag=, or ?tab= user queries and ?list= feed queries while ignoring blank params', async () => {
    assert.equal(hasNonIndexableUserQuery(undefined), false);
    assert.equal(hasNonIndexableUserQuery(new URLSearchParams('')), false);
    assert.equal(
      hasNonIndexableUserQuery(
        new URLSearchParams('q=&tag=%20&tab=%20&page=2'),
      ),
      false,
    );
    assert.equal(
      hasNonIndexableUserQuery(new URLSearchParams('q=Cloudflare')),
      true,
    );
    assert.equal(hasNonIndexableUserQuery(new URLSearchParams('tag=AI')), true);
    assert.equal(
      hasNonIndexableUserQuery(new URLSearchParams('tab=likes')),
      true,
    );
    assert.equal(
      hasNonIndexableFeedQuery(new URLSearchParams('list=123')),
      true,
    );
    assert.equal(
      buildEdgeSeoCacheKey(
        new URL('https://dev.example.com/?list=123'),
        { kind: 'home' },
        'crawler',
      )?.url,
      'https://dev.example.com/?__filtered=1&__seo_visitor=crawler',
    );
    assert.equal(
      buildEdgeSeoCacheKey(
        new URL('https://dev.example.com/topics/AI?list=123'),
        { kind: 'topic', tag: 'AI' },
        'crawler',
      )?.url,
      'https://dev.example.com/topics/AI?__filtered=1&__seo_visitor=crawler',
    );

    const makeProfileMock = () =>
      createUserMockD1({
        siteName: 'dev社区',
        user: {
          id: 'official_trends',
          nickname: '热点观察',
          bio: '每日科技热点',
          avatar_url: '/api/uploads/official',
          created_at: '2026-01-01T00:00:00.000Z',
          is_official: 1,
          official_badge: '官方',
        },
        postsCount: USER_SEO_PAGE_SIZE * 2,
        followersCount: 100,
      });

    const filteredQDoc = await buildUserSeoDocument(
      makeProfileMock().db,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('q=test&page=2'),
      { visitorMode: 'crawler' },
    );
    assert.equal(filteredQDoc.robots, 'noindex, follow');
    assert.equal(
      filteredQDoc.canonicalUrl,
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(filteredQDoc.prevUrl, undefined);
    assert.equal(filteredQDoc.nextUrl, undefined);

    const filteredTagDoc = await buildUserSeoDocument(
      makeProfileMock().db,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('tag=AI&page=2'),
      { visitorMode: 'browser' },
    );
    assert.equal(filteredTagDoc.robots, 'noindex, follow');
    assert.equal(
      filteredTagDoc.canonicalUrl,
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(filteredTagDoc.prevUrl, undefined);
    assert.equal(filteredTagDoc.nextUrl, undefined);

    const filteredTabDoc = await buildUserSeoDocument(
      makeProfileMock().db,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('tab=likes'),
      { visitorMode: 'crawler' },
    );
    assert.equal(filteredTabDoc.robots, 'noindex, follow');
    assert.equal(
      filteredTabDoc.canonicalUrl,
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(filteredTabDoc.prevUrl, undefined);
    assert.equal(filteredTabDoc.nextUrl, undefined);

    const blankParamsDoc = await buildUserSeoDocument(
      makeProfileMock().db,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('q=&tag=%20&page=2'),
      { visitorMode: 'crawler' },
    );
    assert.equal(blankParamsDoc.robots, undefined);
    assert.equal(
      blankParamsDoc.canonicalUrl,
      'https://dev.example.com/users/official_trends?page=2',
    );
    assert.equal(
      blankParamsDoc.prevUrl,
      'https://dev.example.com/users/official_trends',
    );
    assert.equal(blankParamsDoc.nextUrl, undefined);

    const cleanKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const blankKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?q=&tag=%20'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const filteredQKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?q=test'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const filteredTagKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?tag=AI'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const filteredTabKey = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?tab=likes'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );
    const filteredPage2Key = buildEdgeSeoCacheKey(
      new URL('https://dev.example.com/users/official_trends?page=2&q=test'),
      { kind: 'user', id: 'official_trends' },
      'crawler',
    );

    assert.equal(
      cleanKey?.url,
      'https://dev.example.com/users/official_trends?__seo_visitor=crawler',
    );
    assert.equal(blankKey?.url, cleanKey?.url);
    assert.equal(
      filteredQKey?.url,
      'https://dev.example.com/users/official_trends?__filtered=1&__seo_visitor=crawler',
    );
    assert.equal(filteredTagKey?.url, filteredQKey?.url);
    assert.equal(filteredTabKey?.url, filteredQKey?.url);
    assert.notEqual(filteredQKey?.url, cleanKey?.url);
    assert.equal(
      filteredPage2Key?.url,
      'https://dev.example.com/users/official_trends?page=2&__filtered=1&__seo_visitor=crawler',
    );
  });
});

describe('windowed pagination navigation in edge SEO', () => {
  it('renders bounded windowed numeric pagination for multi-page home, topic, user, and topics index', async () => {
    // 1. Home page 11 of 21
    const homeMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: HOME_SEO_PAGE_SIZE * 21,
      posts: [
        {
          id: 'p-home-11',
          author_id: 'u-1',
          content: '第 11 页首页动态内容',
          tags_json: '["AI"]',
          likes_count: 5,
          comments_count: 1,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
    });
    const homeDoc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams('page=11'),
    );
    assert.ok(homeDoc.fallbackHtml.includes('<nav aria-label="分页导航"'));
    assert.ok(
      homeDoc.fallbackHtml.includes(
        '<a href="/?page=10" rel="prev">上一页</a>',
      ),
    );
    assert.ok(
      homeDoc.fallbackHtml.includes(
        '<a href="/">1</a><span aria-hidden="true">…</span><a href="/?page=9">9</a><a href="/?page=10">10</a><span aria-current="page">11</span><a href="/?page=12">12</a><a href="/?page=13">13</a><span aria-hidden="true">…</span><a href="/?page=21">21</a>',
      ),
    );
    assert.ok(
      homeDoc.fallbackHtml.includes(
        '<a href="/?page=12" rel="next">下一页</a>',
      ),
    );

    // 2. Topic page 8 of 15
    const topicMock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: FEED_PAGE_SIZE * 15,
      posts: [
        {
          id: 'p-topic-8',
          author_id: 'u-1',
          content: '话题第 8 页动态',
          tags_json: '["AI"]',
          likes_count: 3,
          comments_count: 0,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
    });
    const topicDoc = await buildTopicSeoDocument(
      topicMock.db,
      'https://dev.example.com',
      'AI',
      new URLSearchParams('page=8'),
    );
    assert.ok(
      topicDoc.fallbackHtml.includes(
        '<a href="/topics/AI?page=7" rel="prev">上一页</a>',
      ),
    );
    assert.ok(
      topicDoc.fallbackHtml.includes(
        '<a href="/topics/AI">1</a><span aria-hidden="true">…</span><a href="/topics/AI?page=6">6</a><a href="/topics/AI?page=7">7</a><span aria-current="page">8</span><a href="/topics/AI?page=9">9</a><a href="/topics/AI?page=10">10</a><span aria-hidden="true">…</span><a href="/topics/AI?page=15">15</a>',
      ),
    );
    assert.ok(
      topicDoc.fallbackHtml.includes(
        '<a href="/topics/AI?page=9" rel="next">下一页</a>',
      ),
    );

    // 3. User profile page 11 of 41
    const userMockDb = {
      prepare(sql: string) {
        const stmt = {
          sql,
          bind() {
            return stmt;
          },
        };
        return stmt;
      },
      async batch() {
        return [
          { results: [{ site_name: 'dev社区' }] },
          {
            results: [
              {
                id: 'official_trends',
                nickname: '热点观察',
                created_at: '2026-01-01T00:00:00.000Z',
                is_private: 0,
                avatar_url: '',
                bio: '官方账号',
                banner_url: '',
                links_json: '[]',
                is_official: 1,
                official_badge: '官方',
              },
            ],
          },
          { results: [{ cnt: USER_SEO_PAGE_SIZE * 41 }] },
          { results: [{ cnt: 100 }] },
          { results: [{ cnt: 10 }] },
          {
            results: [
              {
                id: 'p-user-11',
                content: '用户第 11 页动态',
                tags_json: '[]',
                likes_count: 2,
                comments_count: 0,
                created_at: '2026-05-01T00:00:00.000Z',
              },
            ],
          },
          { results: [] },
        ];
      },
    } as unknown as D1Database;
    const userDoc = await buildUserSeoDocument(
      userMockDb,
      'https://dev.example.com',
      'official_trends',
      new URLSearchParams('page=11'),
      { visitorMode: 'crawler' },
    );
    assert.ok(
      userDoc.fallbackHtml.includes(
        '<a href="/users/official_trends?page=10" rel="prev">上一页</a>',
      ),
    );
    assert.ok(
      userDoc.fallbackHtml.includes(
        '<a href="/users/official_trends">1</a><span aria-hidden="true">…</span><a href="/users/official_trends?page=9">9</a><a href="/users/official_trends?page=10">10</a><span aria-current="page">11</span><a href="/users/official_trends?page=12">12</a><a href="/users/official_trends?page=13">13</a><span aria-hidden="true">…</span><a href="/users/official_trends?page=41">41</a>',
      ),
    );
    assert.ok(
      userDoc.fallbackHtml.includes(
        '<a href="/users/official_trends?page=12" rel="next">下一页</a>',
      ),
    );

    // 4. Topics index page 6 of 11
    const topicsIndexDb = {
      prepare(sql: string) {
        const stmt = {
          sql,
          bind() {
            return stmt;
          },
        };
        return stmt;
      },
      async batch() {
        return [
          { results: [{ site_name: 'dev社区' }] },
          { results: [{ cnt: TOPICS_INDEX_SEO_PAGE_SIZE * 11 }] },
          {
            results: Array.from(
              { length: TOPICS_INDEX_SEO_PAGE_SIZE },
              (_, idx) => ({
                tag: `Topic_${TOPICS_INDEX_SEO_PAGE_SIZE * 5 + idx + 1}`,
                posts_count: 10,
                heat_score: 500 - idx,
                updated_at: '2026-05-01T00:00:00.000Z',
              }),
            ),
          },
        ];
      },
    } as unknown as D1Database;
    const topicsIndexDoc = await buildTopicsIndexSeoDocument(
      topicsIndexDb,
      'https://dev.example.com',
      new URLSearchParams('page=6'),
    );
    assert.ok(
      topicsIndexDoc.fallbackHtml.includes(
        '<a href="/topics?page=5" rel="prev">上一页</a>',
      ),
    );
    assert.ok(
      topicsIndexDoc.fallbackHtml.includes(
        '<a href="/topics">1</a><span aria-hidden="true">…</span><a href="/topics?page=4">4</a><a href="/topics?page=5">5</a><span aria-current="page">6</span><a href="/topics?page=7">7</a><a href="/topics?page=8">8</a><span aria-hidden="true">…</span><a href="/topics?page=11">11</a>',
      ),
    );
    assert.ok(
      topicsIndexDoc.fallbackHtml.includes(
        '<a href="/topics?page=7" rel="next">下一页</a>',
      ),
    );
  });
});

describe('orphan topic link interception and alias 301 canonical redirects', () => {
  it('renderTagsHtml renders indexable tags as <a> links and orphan tags as non-crawlable <span> badges', () => {
    const indexable = new Set(['数据泄露', 'AI安全']);
    const html = renderTagsHtml(
      ['数据泄露', '2026年度回顾', `AI安全`, `孤立 <tag>`],
      indexable,
    );
    assert.equal(
      html,
      `<ul aria-label="话题标签"><li><a href="/topics/${encodeURIComponent('数据泄露')}">#数据泄露</a></li><li><span>#2026年度回顾</span></li><li><a href="/topics/${encodeURIComponent('AI安全')}">#AI安全</a></li><li><span>#孤立 &lt;tag&gt;</span></li></ul>`,
    );
  });

  it('buildPostSeoDocument reuses indexableTagCandidates to suppress orphan topic links without extra queries', async () => {
    const statements: RecordedStatement[] = [];
    const postDb = {
      prepare(sql: string) {
        const makeStmt = (params: unknown[]) => ({
          sql,
          params,
          bind(...values: unknown[]) {
            return makeStmt(values);
          },
        });
        return makeStmt([]);
      },
      async batch(batchStmts: Array<{ sql: string; params: unknown[] }>) {
        for (const s of batchStmts) {
          statements.push({ sql: s.sql, params: s.params });
        }
        return [
          { results: [{ site_name: 'dev社区' }] },
          {
            results: [
              {
                id: 'post-orphan-test',
                author_id: 'official_trends',
                content: '测试帖子标题\n\n详细正文内容。',
                image_url: '',
                images_json: '[]',
                tags_json: JSON.stringify(['AI安全', '单帖孤立标签']),
                visibility: 'public',
                language: 'zh',
                likes_count: 3,
                comments_count: 1,
                created_at: '2026-12-26T00:00:00.000Z',
                updated_at: '2026-12-26T00:00:00.000Z',
                edited_at: null,
                quoted_post_id: null,
                author_nickname: '热点观察',
                author_avatar_url: '',
                author_is_official: 1,
                author_official_badge: '官方',
                quoted_id: null,
                quoted_content: null,
                quoted_author_id: null,
                quoted_author_nickname: null,
                quoted_created_at: null,
              },
            ],
          },
          { results: [] },
          {
            results: [
              { tag: 'AI安全', posts_count: 12, heat_score: 200 },
              { tag: '单帖孤立标签', posts_count: 1, heat_score: 10 },
            ],
          },
          { results: [] },
        ];
      },
    } as unknown as D1Database;

    const doc = await buildPostSeoDocument(
      postDb,
      'https://dev.example.com',
      'post-orphan-test',
      { visitorMode: 'crawler' },
    );

    assert.equal(doc.status, 200);
    assert.ok(
      doc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('AI安全')}">#AI安全</a></li>`,
      ),
    );
    assert.ok(doc.fallbackHtml.includes('<li><span>#单帖孤立标签</span></li>'));
    assert.ok(
      !doc.fallbackHtml.includes(
        `href="/topics/${encodeURIComponent('单帖孤立标签')}"`,
      ),
    );
  });

  it('home, user, and topic SEO builders query topic_stats once in crawler mode and zero times in browser mode', async () => {
    const homeCrawlerMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-home-1',
          author_id: 'u-1',
          content: '首页测试帖子',
          tags_json: JSON.stringify(['基础设施', '首页孤立标签']),
          likes_count: 2,
          comments_count: 0,
          created_at: '2026-12-26T00:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
      indexableTags: ['基础设施'],
    });
    const homeCrawlerDoc = await buildHomeSeoDocument(
      homeCrawlerMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(
      homeCrawlerMock.statements.filter((s) =>
        s.sql.includes('FROM topic_stats'),
      ).length,
      1,
    );
    assert.ok(
      homeCrawlerDoc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('基础设施')}">#基础设施</a></li>`,
      ),
    );
    assert.ok(
      homeCrawlerDoc.fallbackHtml.includes(
        '<li><span>#首页孤立标签</span></li>',
      ),
    );

    const homeBrowserMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-home-1',
          author_id: 'u-1',
          content: '首页测试帖子',
          tags_json: JSON.stringify(['基础设施', '首页孤立标签']),
          likes_count: 2,
          comments_count: 0,
          created_at: '2026-12-26T00:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
      indexableTags: ['基础设施'],
    });
    await buildHomeSeoDocument(
      homeBrowserMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'browser' },
    );
    assert.equal(
      homeBrowserMock.statements.filter((s) =>
        s.sql.includes('FROM topic_stats'),
      ).length,
      0,
    );

    const userSnapshot = {
      siteName: 'dev社区',
      user: {
        id: 'u-orphan',
        nickname: '作者B',
        bio: '',
        avatar_url: '',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      postsCount: 1,
      followersCount: 1,
      followingCount: 1,
      recentPosts: [
        {
          id: 'p-user-1',
          content: '用户主页测试帖子',
          tags_json: JSON.stringify(['网络安全', '用户页孤立标签']),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-26T00:00:00.000Z',
        },
      ],
      indexableTags: ['网络安全'],
    };
    const userCrawlerMock = createUserMockD1(userSnapshot);
    const userCrawlerDoc = await buildUserSeoDocument(
      userCrawlerMock.db,
      'https://dev.example.com',
      'u-orphan',
      { visitorMode: 'crawler' },
    );
    assert.equal(
      userCrawlerMock.queries.filter((q) => q.includes('FROM topic_stats'))
        .length,
      1,
    );
    assert.ok(
      userCrawlerDoc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('网络安全')}">#网络安全</a></li>`,
      ),
    );
    assert.ok(
      userCrawlerDoc.fallbackHtml.includes(
        '<li><span>#用户页孤立标签</span></li>',
      ),
    );

    const userBrowserMock = createUserMockD1(userSnapshot);
    await buildUserSeoDocument(
      userBrowserMock.db,
      'https://dev.example.com',
      'u-orphan',
      { visitorMode: 'browser' },
    );
    assert.equal(
      userBrowserMock.queries.filter((q) => q.includes('FROM topic_stats'))
        .length,
      0,
    );

    const topicCrawlerMock = createTopicMockD1({
      siteName: 'dev社区',
      totalPosts: 5,
      topicStats: [
        {
          tag: '数据泄露',
          posts_count: 5,
          heat_score: 120,
          updated_at: '2026-12-26T00:00:00.000Z',
        },
        {
          tag: '话题页孤立标签',
          posts_count: 1,
          heat_score: 10,
          updated_at: '2026-12-26T00:00:00.000Z',
        },
      ],
      posts: [
        {
          id: 'p-topic-1',
          author_id: 'u-1',
          content: '话题页测试帖子',
          tags_json: JSON.stringify(['数据泄露', '话题页孤立标签']),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-26T00:00:00.000Z',
          author_nickname: '作者C',
        },
      ],
    });
    const topicCrawlerDoc = await buildTopicSeoDocument(
      topicCrawlerMock.db,
      'https://dev.example.com',
      '数据泄露',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );
    assert.equal(
      topicCrawlerMock.queries.filter(
        (q) =>
          q.includes('SELECT ts.tag, ts.posts_count') &&
          q.includes('FROM topic_stats ts') &&
          q.includes('EXISTS (') &&
          q.includes('AND ts.tag IN ('),
      ).length,
      1,
    );
    assert.ok(
      topicCrawlerDoc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('数据泄露')}">#数据泄露</a></li>`,
      ),
    );
    assert.ok(
      topicCrawlerDoc.fallbackHtml.includes(
        '<li><span>#话题页孤立标签</span></li>',
      ),
    );
  });

  it('returns 301 canonical redirect for deprecated topic aliases in handleEdgeSeoRequest', async () => {
    assert.equal(
      resolveCanonicalTopicRedirectUrl(
        new URL(
          `https://dev.example.com/topics/${encodeURIComponent('信息泄露')}?sort=hot`,
        ),
        '信息泄露',
      ),
      `https://dev.example.com/topics/${encodeURIComponent('数据泄露')}?sort=hot`,
    );
    assert.equal(
      resolveCanonicalTopicRedirectUrl(
        new URL(
          `https://dev.example.com/topics/${encodeURIComponent('基础设施')}`,
        ),
        '基础设施',
      ),
      null,
    );
    assert.equal(
      buildEdgeSeoCacheKey(
        new URL(
          `https://dev.example.com/topics/${encodeURIComponent('AI基础设施')}`,
        ),
        { kind: 'topic', tag: 'AI基础设施' },
        'crawler',
      ),
      null,
    );

    const app = new Hono<AppEnv>();
    app.get('*', (c) => handleEdgeSeoRequest(c));

    const assetsStub = {
      async fetch() {
        throw new Error(
          'ASSETS.fetch must not be called on 301 alias redirect',
        );
      },
    } as unknown as Fetcher;

    const envStub = {
      ASSETS: assetsStub,
      DB: {} as unknown as D1Database,
    } as unknown as AppEnv['Bindings'];

    const cases: Array<[string, string]> = [
      ['信息泄露', '数据泄露'],
      ['AI基础设施', '基础设施'],
      ['AI攻防', 'AI安全'],
      ['企业防护', '网络安全'],
      ['数据合规', '数据安全'],
      ['隐私合规', '隐私保护'],
      ['开源安全', '开源生态'],
    ];

    for (const [alias, canonical] of cases) {
      const res = await app.request(
        `https://dev.example.com/topics/${encodeURIComponent(alias)}?page=2`,
        {
          headers: { 'User-Agent': 'Googlebot/2.1' },
        },
        envStub,
      );
      assert.equal(res.status, 301);
      assert.equal(
        res.headers.get('location'),
        `https://dev.example.com/topics/${encodeURIComponent(canonical)}?page=2`,
      );
      assert.equal(res.headers.get('x-edge-seo-cache'), 'BYPASS');
    }
  });
});

describe('buildPostSeoDocument hidden comments filtering and visible comment count', () => {
  it('filters c.hidden_by_author = 0 with composite-index-friendly ordering, excludes hidden comments from JSON-LD and SSR HTML, and aligns counts to visible_comments_count', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        likes_count: 18,
        comments_count: 3,
        visible_comments_count: 1,
      }),
      comments: [
        {
          id: 'comment-visible-1',
          content: '公开可见评论正文内容',
          created_at: '2026-04-10T09:00:00.000Z',
          author_id: 'user-2',
          author_nickname: '评论者A',
          hidden_by_author: 0,
        },
        {
          id: 'comment-hidden-1',
          content: '作者已隐藏的敏感评论不应泄露',
          created_at: '2026-04-10T09:05:00.000Z',
          author_id: 'user-3',
          author_nickname: '被隐藏用户',
          hidden_by_author: 1,
        },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-100',
    );

    assert.equal(mock.batchCalls(), 1);
    assert.equal(mock.queries.length, 6);

    const postQuery = mock.queries.find((q) => q.includes('FROM posts p'));
    assert.ok(postQuery);
    assert.equal(
      /SELECT COUNT\(\*\)\s+FROM comments vc\s+JOIN users cu ON cu\.id = vc\.author_id\s+WHERE vc\.post_id = p\.id\s+AND vc\.hidden_by_author = 0\s+AND cu\.status = 'active' AND COALESCE\(cu\.hide_from_logged_out, 0\) = 0\)\s+AS visible_comments_count/i.test(
        postQuery,
      ),
      true,
    );

    const commentsQuery = mock.queries.find((q) =>
      q.includes('FROM comments c'),
    );
    assert.ok(commentsQuery);
    assert.equal(commentsQuery.includes('AND c.hidden_by_author = 0'), true);
    assert.equal(
      /COALESCE\s*\(\s*c\.hidden_by_author/i.test(commentsQuery),
      false,
    );
    assert.equal(
      commentsQuery.includes('ORDER BY c.created_at ASC, c.id ASC'),
      true,
    );

    const jsonLdComments = doc.jsonLd?.comment as
      | Array<Record<string, unknown>>
      | undefined;
    assert.ok(Array.isArray(jsonLdComments));
    assert.equal(jsonLdComments.length, 1);
    assert.equal(jsonLdComments[0]?.text, '公开可见评论正文内容');
    assert.equal(
      jsonLdComments[0]?.url,
      'https://dev.example.com/posts/post-100?commentId=comment-visible-1',
    );

    const interactionStats = doc.jsonLd?.interactionStatistic as Array<{
      interactionType: string;
      userInteractionCount: number;
    }>;
    const commentAction = interactionStats.find(
      (item) => item.interactionType === 'https://schema.org/CommentAction',
    );
    assert.equal(commentAction?.userInteractionCount, 1);

    assert.equal(doc.fallbackHtml.includes('公开可见评论正文内容'), true);
    assert.equal(
      doc.fallbackHtml.includes('作者已隐藏的敏感评论不应泄露'),
      false,
    );
    assert.equal(doc.fallbackHtml.includes('被隐藏用户'), false);
    assert.equal(doc.fallbackHtml.includes('<h2>评论（1）</h2>'), true);
    assert.equal(doc.fallbackHtml.includes('<p>18 赞 · 1 评论</p>'), true);
  });

  it('omits jsonLd.comment and comments section with CommentAction count 0 when all comments are hidden by author', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        likes_count: 9,
        comments_count: 4,
        visible_comments_count: 0,
      }),
      comments: [
        {
          id: 'comment-hidden-only',
          content: '唯一一条已被作者隐藏的评论',
          created_at: '2026-04-10T09:10:00.000Z',
          author_id: 'user-4',
          author_nickname: '隐藏评论作者',
          hidden_by_author: 1,
        },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-100',
    );

    assert.equal('comment' in (doc.jsonLd ?? {}), false);
    const interactionStats = doc.jsonLd?.interactionStatistic as Array<{
      interactionType: string;
      userInteractionCount: number;
    }>;
    const commentAction = interactionStats.find(
      (item) => item.interactionType === 'https://schema.org/CommentAction',
    );
    assert.equal(commentAction?.userInteractionCount, 0);

    assert.equal(
      doc.fallbackHtml.includes('<section aria-label="评论列表">'),
      false,
    );
    assert.equal(
      doc.fallbackHtml.includes('唯一一条已被作者隐藏的评论'),
      false,
    );
    assert.equal(doc.fallbackHtml.includes('<p>9 赞 · 0 评论</p>'), true);
  });

  it('falls back to post.comments_count when visible_comments_count is missing or null', async () => {
    const missingMock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        likes_count: 5,
        comments_count: 7,
      }),
      comments: [
        {
          id: 'comment-legacy-1',
          content: '兼容回退评论内容',
          created_at: '2026-04-10T09:15:00.000Z',
          author_id: 'user-5',
          author_nickname: '老用户',
        },
      ],
    });

    const missingDoc = await buildPostSeoDocument(
      missingMock.db,
      'https://dev.example.com',
      'post-100',
    );
    const missingStats = missingDoc.jsonLd?.interactionStatistic as Array<{
      interactionType: string;
      userInteractionCount: number;
    }>;
    assert.equal(
      missingStats.find(
        (item) => item.interactionType === 'https://schema.org/CommentAction',
      )?.userInteractionCount,
      7,
    );
    assert.equal(missingDoc.fallbackHtml.includes('<h2>评论（7）</h2>'), true);
    assert.equal(
      missingDoc.fallbackHtml.includes('<p>5 赞 · 7 评论</p>'),
      true,
    );

    const nullMock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        likes_count: 6,
        comments_count: 4,
        visible_comments_count: null,
      }),
      comments: [
        {
          id: 'comment-null-fallback',
          content: '空值回退评论内容',
          created_at: '2026-04-10T09:20:00.000Z',
          author_id: 'user-6',
          author_nickname: '用户B',
        },
      ],
    });

    const nullDoc = await buildPostSeoDocument(
      nullMock.db,
      'https://dev.example.com',
      'post-100',
    );
    const nullStats = nullDoc.jsonLd?.interactionStatistic as Array<{
      interactionType: string;
      userInteractionCount: number;
    }>;
    assert.equal(
      nullStats.find(
        (item) => item.interactionType === 'https://schema.org/CommentAction',
      )?.userInteractionCount,
      4,
    );
    assert.equal(nullDoc.fallbackHtml.includes('<h2>评论（4）</h2>'), true);
    assert.equal(nullDoc.fallbackHtml.includes('<p>6 赞 · 4 评论</p>'), true);
  });
});

describe('edge SEO metadata, Organization JSON-LD, and official comment author compliance', () => {
  it('emits og:image:width and og:image:height for /og-default.png and explicit positive integers, while omitting for unknown images or invalid dimensions', () => {
    const defaultHtml = buildHeadTagsHtml({
      status: 200,
      title: '默认图测试',
      description: '描述',
      canonicalUrl: 'https://dev.example.com/',
      ogType: 'website',
      ogSiteName: 'dev社区',
      ogImage: `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
      ogImageAlt: '默认封面',
      fallbackHtml: '',
      cacheControl: 'public, max-age=60',
    });
    assert.equal(
      defaultHtml.includes(
        `<meta property="og:image:width" content="${DEFAULT_OG_IMAGE_WIDTH}" />`,
      ),
      true,
    );
    assert.equal(
      defaultHtml.includes(
        `<meta property="og:image:height" content="${DEFAULT_OG_IMAGE_HEIGHT}" />`,
      ),
      true,
    );
    assert.equal(
      defaultHtml.includes(
        '<meta property="og:image:alt" content="默认封面" />',
      ),
      true,
    );
    assert.equal(
      defaultHtml.includes(
        '<meta name="twitter:image:alt" content="默认封面" />',
      ),
      true,
    );

    const explicitHtml = buildHeadTagsHtml({
      status: 200,
      title: '显式尺寸测试',
      description: '描述',
      canonicalUrl: 'https://dev.example.com/posts/1',
      ogType: 'article',
      ogSiteName: 'dev社区',
      ogImage: 'https://cdn.example.com/custom-cover.webp',
      ogImageWidth: 1600,
      ogImageHeight: 900,
      fallbackHtml: '',
      cacheControl: 'public, max-age=60',
    });
    assert.equal(
      explicitHtml.includes(
        '<meta property="og:image:width" content="1600" />',
      ),
      true,
    );
    assert.equal(
      explicitHtml.includes(
        '<meta property="og:image:height" content="900" />',
      ),
      true,
    );

    const unknownExternalHtml = buildHeadTagsHtml({
      status: 200,
      title: '未知外链图测试',
      description: '描述',
      canonicalUrl: 'https://dev.example.com/posts/2',
      ogType: 'article',
      ogSiteName: 'dev社区',
      ogImage: 'https://cdn.external.example/og-default.png',
      fallbackHtml: '',
      cacheControl: 'public, max-age=60',
    });
    assert.equal(unknownExternalHtml.includes('og:image:width'), false);
    assert.equal(unknownExternalHtml.includes('og:image:height'), false);

    const invalidDimsHtml = buildHeadTagsHtml({
      status: 200,
      title: '非法尺寸测试',
      description: '描述',
      canonicalUrl: 'https://dev.example.com/posts/3',
      ogType: 'article',
      ogSiteName: 'dev社区',
      ogImage: 'https://dev.example.com/api/uploads/user-img-1',
      ogImageWidth: 0,
      ogImageHeight: -630,
      fallbackHtml: '',
      cacheControl: 'public, max-age=60',
    });
    assert.equal(invalidDimsHtml.includes('og:image:width'), false);
    assert.equal(invalidDimsHtml.includes('og:image:height'), false);

    const floatDimsHtml = buildHeadTagsHtml({
      status: 200,
      title: '小数尺寸测试',
      description: '描述',
      canonicalUrl: 'https://dev.example.com/posts/4',
      ogType: 'article',
      ogSiteName: 'dev社区',
      ogImage: 'https://dev.example.com/api/uploads/user-img-2',
      ogImageWidth: 1200.5,
      ogImageHeight: Number.NaN,
      fallbackHtml: '',
      cacheControl: 'public, max-age=60',
    });
    assert.equal(floatDimsHtml.includes('og:image:width'), false);
    assert.equal(floatDimsHtml.includes('og:image:height'), false);
  });

  it('populates home ogImageAlt and Organization JSON-LD, emitting default dimensions only for /og-default.png', async () => {
    const withAltMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-home-alt',
          author_id: 'u-1',
          content: '首页带图动态',
          images_json: JSON.stringify([
            { url: '/api/uploads/home-hero', alt: '首页架构配图' },
          ]),
          tags_json: '[]',
          likes_count: 10,
          comments_count: 1,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const withAltDoc = await buildHomeSeoDocument(
      withAltMock.db,
      'https://dev.example.com',
    );
    assert.equal(
      withAltDoc.ogImage,
      'https://dev.example.com/api/uploads/home-hero',
    );
    assert.equal(withAltDoc.ogImageAlt, '首页架构配图');
    assert.deepEqual(withAltDoc.extraJsonLd, [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: '极客社区',
        url: 'https://dev.example.com/',
        logo: {
          '@type': 'ImageObject',
          url: `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
          width: DEFAULT_OG_IMAGE_WIDTH,
          height: DEFAULT_OG_IMAGE_HEIGHT,
        },
      },
    ]);
    const withAltHead = buildHeadTagsHtml(withAltDoc);
    assert.equal(
      withAltHead.includes(
        '<meta property="og:image:alt" content="首页架构配图" />',
      ),
      true,
    );
    assert.equal(
      withAltHead.includes(
        '<meta name="twitter:image:alt" content="首页架构配图" />',
      ),
      true,
    );
    assert.equal(withAltHead.includes('og:image:width'), false);
    assert.equal(withAltHead.includes('og:image:height'), false);
    assert.equal(withAltHead.includes('"@type":"Organization"'), true);

    const fallbackMock = createMockHomeDb({
      siteName: '极客社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-home-no-img',
          author_id: 'u-1',
          content: '无图首页动态',
          tags_json: '[]',
          likes_count: 2,
          comments_count: 0,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Bob',
        },
      ],
    });
    const fallbackDoc = await buildHomeSeoDocument(
      fallbackMock.db,
      'https://dev.example.com',
    );
    assert.equal(
      fallbackDoc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(fallbackDoc.ogImageAlt, '极客社区 - 开发者技术社区');
    const fallbackHead = buildHeadTagsHtml(fallbackDoc);
    assert.equal(
      fallbackHead.includes(
        '<meta property="og:image:width" content="1200" />',
      ),
      true,
    );
    assert.equal(
      fallbackHead.includes(
        '<meta property="og:image:height" content="630" />',
      ),
      true,
    );
    assert.equal(
      fallbackHead.includes(
        '<meta property="og:image:alt" content="极客社区 - 开发者技术社区" />',
      ),
      true,
    );
  });

  it('populates topic ogImageAlt (preferring primary image alt with topic fallback) while preserving tiered topic indexability', async () => {
    const withAltMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 4,
      posts: [
        {
          id: 'p-topic-img',
          author_id: 'u-1',
          content: 'Rust 内存模型详解',
          image_url: '/api/uploads/rust-cover',
          images_json: JSON.stringify([
            { url: '/api/uploads/rust-cover', alt: 'Rust 所有权示意图' },
          ]),
          tags_json: JSON.stringify(['Rust']),
          likes_count: 12,
          comments_count: 3,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Alice',
        },
      ],
    });
    const withAltDoc = await buildTopicSeoDocument(
      withAltMock.db,
      'https://dev.example.com',
      'Rust',
    );
    assert.equal(withAltDoc.ogImageAlt, 'Rust 所有权示意图');
    const withAltHead = buildHeadTagsHtml(withAltDoc);
    assert.equal(
      withAltHead.includes(
        '<meta property="og:image:alt" content="Rust 所有权示意图" />',
      ),
      true,
    );
    assert.equal(
      withAltHead.includes(
        '<meta name="twitter:image:alt" content="Rust 所有权示意图" />',
      ),
      true,
    );
    assert.equal(withAltHead.includes('og:image:width'), false);

    const fallbackMock = createTopicMockD1({
      siteName: '极客社区',
      totalPosts: 2,
      posts: [
        {
          id: 'p-topic-plain',
          author_id: 'u-2',
          content: '小众话题无图讨论',
          image_url: '',
          tags_json: JSON.stringify(['冷门标签']),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-05-01T00:00:00.000Z',
          author_nickname: 'Bob',
        },
      ],
    });
    const fallbackDoc = await buildTopicSeoDocument(
      fallbackMock.db,
      'https://dev.example.com',
      '冷门标签',
    );
    assert.equal(
      fallbackDoc.ogImage,
      `https://dev.example.com${DEFAULT_OG_IMAGE_PATH}`,
    );
    assert.equal(fallbackDoc.ogImageAlt, '#冷门标签 - 极客社区');
    // Non-pillar topic with 2 posts remains noindex, follow under tiered thresholds
    assert.equal(fallbackDoc.robots, 'noindex, follow');
    const fallbackHead = buildHeadTagsHtml(fallbackDoc);
    assert.equal(
      fallbackHead.includes(
        '<meta property="og:image:width" content="1200" />',
      ),
      true,
    );
    assert.equal(
      fallbackHead.includes(
        '<meta property="og:image:height" content="630" />',
      ),
      true,
    );
    assert.equal(
      fallbackHead.includes(
        '<meta property="og:image:alt" content="#冷门标签 - 极客社区" />',
      ),
      true,
    );
  });

  it('sets post comment author @type to Organization for official accounts and Person for regular users while preserving hidden comment filtering', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: {
        id: 'post-official-comment',
        author_id: 'author-1',
        content: '官方评论实体类型验证帖子',
        image_url: '',
        tags_json: '[]',
        likes_count: 8,
        comments_count: 3,
        visible_comments_count: 2,
        created_at: '2026-05-02T10:00:00.000Z',
        updated_at: null,
        edited_at: null,
        quoted_post_id: null,
        quoted_id: null,
        quoted_content: null,
        quoted_created_at: null,
        quoted_author_id: null,
        quoted_author_nickname: null,
        author_nickname: '社区成员',
        author_avatar_url: '',
        author_is_official: 0,
        author_official_badge: '',
      },
      comments: [
        {
          id: 'c-official',
          content: '官方账号回复说明',
          created_at: '2026-05-02T10:05:00.000Z',
          author_id: 'official-1',
          author_nickname: 'dev社区官方',
          author_is_official: 1,
          hidden_by_author: 0,
        },
        {
          id: 'c-hidden',
          content: '被隐藏的评论不应出现',
          created_at: '2026-05-02T10:06:00.000Z',
          author_id: 'official-2',
          author_nickname: '隐藏评论者',
          author_is_official: 1,
          hidden_by_author: 1,
        },
        {
          id: 'c-person',
          content: '普通开发者评论',
          created_at: '2026-05-02T10:10:00.000Z',
          author_id: 'user-2',
          author_nickname: '普通用户',
          author_is_official: 0,
          hidden_by_author: 0,
        },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-official-comment',
    );
    const commentsSql = mock.queries.find((q) => q.includes('FROM comments c'));
    assert.ok(commentsSql, 'expected comments SQL query');
    assert.equal(
      commentsSql.includes(
        'LEFT JOIN official_accounts coa ON coa.user_id = u.id',
      ),
      true,
    );
    assert.equal(commentsSql.includes('AND c.hidden_by_author = 0'), true);
    assert.equal(
      commentsSql.includes('ORDER BY c.created_at ASC, c.id ASC'),
      true,
    );

    const jsonLdComments = doc.jsonLd?.comment as Array<{
      text: string;
      author: { '@type': string; name: string; url: string };
    }>;
    assert.equal(jsonLdComments.length, 2);
    assert.equal(jsonLdComments[0].author['@type'], 'Organization');
    assert.equal(jsonLdComments[0].author.name, 'dev社区官方');
    assert.equal(jsonLdComments[1].author['@type'], 'Person');
    assert.equal(jsonLdComments[1].author.name, '普通用户');
  });

  it('uses INDEXABLE_TOPICS_FROM_WHERE in fetchIndexableTagsForPosts and keeps batch bind params under D1 100-param limit', async () => {
    const manyTags = Array.from({ length: 120 }, (_, i) => `批量标签_${i + 1}`);
    const homeMock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 1,
      posts: [
        {
          id: 'p-many-tags',
          author_id: 'u-1',
          content: '包含大量标签的测试帖子',
          tags_json: JSON.stringify(manyTags),
          likes_count: 1,
          comments_count: 0,
          created_at: '2026-12-26T00:00:00.000Z',
          author_nickname: '作者A',
        },
      ],
      indexableTags: ['批量标签_1', '批量标签_95'],
    });

    const doc = await buildHomeSeoDocument(
      homeMock.db,
      'https://dev.example.com',
      new URLSearchParams(),
      { visitorMode: 'crawler' },
    );

    const tagQueries = homeMock.statements.filter((s) =>
      s.sql.includes('FROM topic_stats ts'),
    );
    assert.equal(tagQueries.length, 2);
    for (const stmt of tagQueries) {
      assert.equal(stmt.sql.includes('EXISTS ('), true);
      assert.equal(stmt.sql.includes('FROM post_tags pt'), true);
      assert.equal(stmt.sql.includes("p.visibility = 'public'"), true);
      assert.ok(
        stmt.params.length < 100,
        `Expected < 100 D1 bind params, got ${stmt.params.length}`,
      );
    }
    assert.equal(tagQueries[0].params.length, 92);
    assert.equal(tagQueries[1].params.length, 32);
    assert.equal(
      doc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('批量标签_1')}">#批量标签_1</a></li>`,
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        `<li><a href="/topics/${encodeURIComponent('批量标签_95')}">#批量标签_95</a></li>`,
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes('<li><span>#批量标签_2</span></li>'),
      true,
    );
  });
});

describe('buildPostSeoDocument rich-media comments and nested second-level replies', () => {
  it('serializes pure-image, mixed-media, text-only comments and nested replies in JSON-LD and crawler SSR HTML in a single db.batch', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        id: 'post-rich-comments',
        content: '评论富媒体与楼中楼 SEO 测试主帖。',
        likes_count: 20,
        comments_count: 3,
        visible_comments_count: 3,
      }),
      comments: [
        {
          id: 'c-pure-img',
          content: '   ',
          images_json: JSON.stringify([
            { url: '/api/uploads/comment-only.png', alt: '' },
            {
              url: 'https://cdn.example.com/comment-alt.webp',
              alt: '架构图 <v2>',
            },
          ]),
          likes_count: 9,
          created_at: '2026-05-10T10:00:00.000Z',
          author_id: 'u-img',
          author_nickname: '图评作者',
          hidden_by_author: 0,
        },
        {
          id: 'c-mixed',
          content: '图文评论正文内容',
          images_json: JSON.stringify([
            { url: 'https://cdn.example.com/mixed.jpg', alt: '实测截图' },
          ]),
          likes_count: 4,
          created_at: '2026-05-10T10:05:00.000Z',
          author_id: 'u-mix',
          author_nickname: '图文作者',
          hidden_by_author: 0,
        },
        {
          id: 'c-text-only',
          content: '纯文本评论内容',
          images_json: '[]',
          likes_count: 0,
          created_at: '2026-05-10T10:10:00.000Z',
          author_id: 'u-txt',
          author_nickname: '文本作者',
          hidden_by_author: 0,
        },
      ],
      commentReplies: [
        {
          id: 'r-2',
          comment_id: 'c-mixed',
          content: '',
          images_json: JSON.stringify([
            { url: '/api/uploads/reply-pure.png', alt: '' },
          ]),
          likes_count: 3,
          created_at: '2026-05-10T10:07:00.000Z',
          author_id: 'u-reply-2',
          author_nickname: '官方小助手',
          author_is_official: 1,
          hidden_by_author: 0,
        },
        {
          id: 'r-1',
          comment_id: 'c-mixed',
          content: '补充说明与截图',
          images_json: JSON.stringify([
            { url: 'https://cdn.example.com/reply-1.png', alt: '回复配图说明' },
          ]),
          likes_count: 5,
          created_at: '2026-05-10T10:06:00.000Z',
          author_id: 'u-reply-1',
          author_nickname: '回复者A',
          author_is_official: 0,
          hidden_by_author: 0,
        },
        {
          id: 'r-3',
          comment_id: 'c-mixed',
          content: '第三条回复',
          images_json: '[]',
          likes_count: 1,
          created_at: '2026-05-10T10:08:00.000Z',
          author_id: 'u-reply-3',
          author_nickname: '回复者C',
          hidden_by_author: 0,
        },
        {
          id: 'r-4-overflow',
          comment_id: 'c-mixed',
          content: '第四条超出每条评论上限的回复不应出现',
          images_json: '[]',
          likes_count: 99,
          created_at: '2026-05-10T10:09:00.000Z',
          author_id: 'u-reply-4',
          author_nickname: '回复者D',
          hidden_by_author: 0,
        },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-rich-comments',
      { visitorMode: 'crawler' },
    );

    assert.equal(mock.batchCalls(), 1);
    const commentsSql = mock.queries.find((q) => q.includes('FROM comments c'));
    const repliesSql = mock.queries.find((q) =>
      q.includes('CROSS JOIN comment_replies r'),
    );
    assert.ok(commentsSql);
    assert.ok(repliesSql);
    assert.equal(commentsSql.includes('c.images_json'), true);
    assert.equal(
      commentsSql.includes('COALESCE(c.likes_count, 0) AS likes_count'),
      true,
    );
    assert.equal(commentsSql.includes('LIMIT 15'), true);
    assert.equal(repliesSql.includes('r.hidden_by_author = 0'), true);
    assert.equal(repliesSql.includes('ROW_NUMBER() OVER'), true);
    assert.equal(repliesSql.includes('WHERE rn <= 3'), true);
    assert.equal(repliesSql.includes('LIMIT 45'), true);

    const jsonLdComments = doc.jsonLd?.comment as Array<
      Record<string, unknown>
    >;
    assert.equal(jsonLdComments.length, 3);

    // 1. Pure-image comment: no empty text field, ImageObject with non-empty caption/description, LikeAction
    const pureImgComment = jsonLdComments[0];
    assert.equal('text' in pureImgComment, false);
    assert.deepEqual(pureImgComment.image, [
      {
        '@type': 'ImageObject',
        url: 'https://dev.example.com/api/uploads/comment-only.png',
        caption: '图评作者 的评论配图',
        description: '图评作者 的评论配图',
      },
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/comment-alt.webp',
        caption: '架构图 <v2>',
        description: '架构图 <v2>',
      },
    ]);
    assert.deepEqual(pureImgComment.interactionStatistic, [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: 9,
      },
    ]);

    // 2. Mixed-media comment with nested chronological replies capped at 3
    const mixedComment = jsonLdComments[1];
    assert.equal(mixedComment.text, '图文评论正文内容');
    assert.deepEqual(mixedComment.image, [
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/mixed.jpg',
        caption: '实测截图',
        description: '实测截图',
      },
    ]);
    assert.deepEqual(mixedComment.interactionStatistic, [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: 4,
      },
    ]);
    const nestedReplies = mixedComment.comment as Array<
      Record<string, unknown>
    >;
    assert.ok(Array.isArray(nestedReplies));
    assert.equal(nestedReplies.length, 3);
    assert.equal(nestedReplies[0].text, '补充说明与截图');
    assert.equal(
      nestedReplies[0].url,
      'https://dev.example.com/posts/post-rich-comments?commentId=c-mixed#reply-r-1',
    );
    assert.deepEqual(nestedReplies[0].image, [
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/reply-1.png',
        caption: '回复配图说明',
        description: '回复配图说明',
      },
    ]);
    assert.deepEqual(nestedReplies[0].interactionStatistic, [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: 5,
      },
    ]);
    // Second reply is pure-image + official Organization author
    assert.equal('text' in nestedReplies[1], false);
    assert.deepEqual(nestedReplies[1].author, {
      '@type': 'Organization',
      name: '官方小助手',
      url: 'https://dev.example.com/users/u-reply-2',
    });
    assert.deepEqual(nestedReplies[1].image, [
      {
        '@type': 'ImageObject',
        url: 'https://dev.example.com/api/uploads/reply-pure.png',
        caption: '官方小助手 的回复配图',
        description: '官方小助手 的回复配图',
      },
    ]);
    assert.equal(nestedReplies[2].text, '第三条回复');

    // 3. Text-only comment omits image
    const textOnlyComment = jsonLdComments[2];
    assert.equal(textOnlyComment.text, '纯文本评论内容');
    assert.equal('image' in textOnlyComment, false);
    assert.equal('comment' in textOnlyComment, false);

    // SSR HTML assertions
    assert.equal(doc.fallbackHtml.includes('<p></p>'), false);
    assert.equal(doc.fallbackHtml.includes('<p>   </p>'), false);
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://dev.example.com/api/uploads/comment-only.png" alt="图评作者 的评论配图" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
      true,
    );
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://cdn.example.com/comment-alt.webp" alt="架构图 &lt;v2&gt;" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('· 9 赞</p>'), true);
    assert.equal(doc.fallbackHtml.includes('<ul aria-label="评论回复">'), true);
    assert.equal(
      doc.fallbackHtml.includes(
        '<figure><img src="https://dev.example.com/api/uploads/reply-pure.png" alt="官方小助手 的回复配图" referrerpolicy="no-referrer" decoding="async" loading="lazy" /></figure>',
      ),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('· 5 赞</p>'), true);
    assert.equal(
      doc.fallbackHtml.includes('第四条超出每条评论上限的回复不应出现'),
      false,
    );
  });

  it('filters hidden replies, hide_from_logged_out authors, invalid image URLs, and keeps browser mode parity', async () => {
    const snapshot = {
      siteName: 'dev社区',
      post: makeBasePostRow({
        id: 'post-filter-comments',
        content: '评论与回复隐私和非法图片过滤测试。',
        likes_count: 7,
        comments_count: 5,
        visible_comments_count: 2,
      }),
      comments: [
        {
          id: 'c-ok',
          content: '正常可见评论',
          images_json: JSON.stringify([
            { url: 'javascript:alert(1)', alt: '恶意协议' },
            { url: 'data:image/png;base64,AAAA', alt: 'data协议' },
            { url: 'https://cdn.example.com/safe.png', alt: '合法图片' },
          ]),
          likes_count: 2,
          created_at: '2026-05-11T08:00:00.000Z',
          author_id: 'u-ok',
          author_nickname: '正常用户',
          hidden_by_author: 0,
        },
        {
          id: 'c-invalid-img-only',
          content: '',
          images_json: JSON.stringify([
            { url: 'javascript:alert(2)', alt: '非法纯图' },
          ]),
          likes_count: 1,
          created_at: '2026-05-11T08:01:00.000Z',
          author_id: 'u-bad-img',
          author_nickname: '非法图用户',
          hidden_by_author: 0,
        },
        {
          id: 'c-restricted-author',
          content: '对未登录隐藏的评论作者内容',
          created_at: '2026-05-11T08:02:00.000Z',
          author_id: 'u-restricted',
          author_nickname: '隐私用户',
          author_hide_from_logged_out: 1,
        },
        {
          id: 'c-hidden-parent',
          content: '被隐藏的父评论',
          created_at: '2026-05-11T08:03:00.000Z',
          author_id: 'u-hidden',
          author_nickname: '隐藏父评作者',
          hidden_by_author: 1,
        },
      ],
      commentReplies: [
        {
          id: 'r-visible',
          comment_id: 'c-ok',
          content: '可见回复内容',
          images_json: JSON.stringify([
            { url: 'javascript:void(0)', alt: '非法回复图' },
          ]),
          likes_count: 1,
          created_at: '2026-05-11T08:05:00.000Z',
          author_id: 'u-r-ok',
          author_nickname: '可见回复者',
          hidden_by_author: 0,
        },
        {
          id: 'r-hidden',
          comment_id: 'c-ok',
          content: '被隐藏的回复不应泄露',
          created_at: '2026-05-11T08:06:00.000Z',
          author_id: 'u-r-hidden',
          author_nickname: '隐藏回复者',
          hidden_by_author: 1,
        },
        {
          id: 'r-restricted-author',
          comment_id: 'c-ok',
          content: '未登录隐藏用户的回复不应泄露',
          created_at: '2026-05-11T08:07:00.000Z',
          author_id: 'u-r-restricted',
          author_nickname: '隐私回复者',
          author_hide_from_logged_out: 1,
        },
        {
          id: 'r-under-hidden-parent',
          comment_id: 'c-hidden-parent',
          content: '挂在隐藏父评论下的回复不应泄露',
          created_at: '2026-05-11T08:08:00.000Z',
          author_id: 'u-r-orphan',
          author_nickname: '孤立回复者',
          hidden_by_author: 0,
        },
        {
          id: 'r-invalid-img-only',
          comment_id: 'c-ok',
          content: '   ',
          images_json: JSON.stringify([
            { url: 'data:text/html,<script>alert(1)</script>', alt: '非法' },
          ]),
          created_at: '2026-05-11T08:09:00.000Z',
          author_id: 'u-r-bad',
          author_nickname: '非法回复图作者',
          hidden_by_author: 0,
        },
      ],
    };

    const crawlerMock = createPostMockD1(snapshot);
    const browserMock = createPostMockD1(snapshot);

    const crawlerDoc = await buildPostSeoDocument(
      crawlerMock.db,
      'https://dev.example.com',
      'post-filter-comments',
      { visitorMode: 'crawler' },
    );
    const browserDoc = await buildPostSeoDocument(
      browserMock.db,
      'https://dev.example.com',
      'post-filter-comments',
      { visitorMode: 'browser' },
    );

    assert.equal(crawlerMock.batchCalls(), 1);
    assert.equal(browserMock.batchCalls(), 1);
    assert.deepEqual(browserDoc.jsonLd, crawlerDoc.jsonLd);
    assert.equal(browserDoc.fallbackHtml, '');

    const jsonLdComments = crawlerDoc.jsonLd?.comment as Array<
      Record<string, unknown>
    >;
    assert.equal(jsonLdComments.length, 1);
    assert.equal(jsonLdComments[0].text, '正常可见评论');
    assert.deepEqual(jsonLdComments[0].image, [
      {
        '@type': 'ImageObject',
        url: 'https://cdn.example.com/safe.png',
        caption: '合法图片',
        description: '合法图片',
      },
    ]);
    const replies = jsonLdComments[0].comment as Array<Record<string, unknown>>;
    assert.equal(replies.length, 1);
    assert.equal(replies[0].text, '可见回复内容');
    assert.equal('image' in replies[0], false);

    assert.equal(crawlerDoc.fallbackHtml.includes('javascript:'), false);
    assert.equal(crawlerDoc.fallbackHtml.includes('data:image'), false);
    assert.equal(
      crawlerDoc.fallbackHtml.includes('对未登录隐藏的评论作者内容'),
      false,
    );
    assert.equal(
      crawlerDoc.fallbackHtml.includes('被隐藏的回复不应泄露'),
      false,
    );
    assert.equal(
      crawlerDoc.fallbackHtml.includes('未登录隐藏用户的回复不应泄露'),
      false,
    );
    assert.equal(
      crawlerDoc.fallbackHtml.includes('挂在隐藏父评论下的回复不应泄露'),
      false,
    );
    assert.equal(crawlerDoc.fallbackHtml.includes('非法纯图'), false);
    assert.equal(crawlerDoc.fallbackHtml.includes('非法回复图作者'), false);
  });
});

describe('Edge SSR bot account disclosure (users.is_bot)', () => {
  it('renders [机器人] badge and SoftwareApplication additionalType on bot user profiles and preserves Organization for official+bot accounts', async () => {
    const botMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'u-bot',
        nickname: '新闻速递Bot',
        bio: '',
        avatar_url: 'https://cdn.example.com/bot.png',
        created_at: '2026-05-01T00:00:00.000Z',
        is_official: 0,
        official_badge: '',
        is_bot: 1,
      },
      postsCount: 12,
      followersCount: 34,
    });

    const botDoc = await buildUserSeoDocument(
      botMock.db,
      'https://dev.example.com',
      'u-bot',
      { visitorMode: 'crawler' },
    );

    const userSql = botMock.queries.find((q) => q.includes('FROM users u'));
    assert.ok(userSql);
    assert.equal(userSql.includes('COALESCE(u.is_bot, 0) AS is_bot'), true);
    assert.equal(
      botDoc.fallbackHtml.includes(
        '<h1>新闻速递Bot <span>[机器人]</span></h1>',
      ),
      true,
    );
    assert.equal(botDoc.description.includes('自动化机器人账号主页'), true);
    const botMainEntity = botDoc.jsonLd?.mainEntity as Record<string, unknown>;
    assert.equal(botMainEntity['@type'], 'Person');
    assert.equal(
      botMainEntity.additionalType,
      'https://schema.org/SoftwareApplication',
    );

    // Official + bot account must render both badges and keep @type === 'Organization'
    const officialBotMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'u-official-bot',
        nickname: '官方发布助手',
        bio: '自动同步版本更新日志',
        avatar_url: 'https://cdn.example.com/official-bot.png',
        created_at: '2026-05-01T00:00:00.000Z',
        is_official: 1,
        official_badge: '官方',
        is_bot: 1,
      },
      postsCount: 5,
      followersCount: 100,
    });

    const officialBotDoc = await buildUserSeoDocument(
      officialBotMock.db,
      'https://dev.example.com',
      'u-official-bot',
      { visitorMode: 'crawler' },
    );

    assert.equal(
      officialBotDoc.fallbackHtml.includes(
        '<h1>官方发布助手 <span>[官方]</span> <span>[机器人]</span></h1>',
      ),
      true,
    );
    const officialMainEntity = officialBotDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.equal(officialMainEntity['@type'], 'Organization');
    assert.equal(
      officialMainEntity.additionalType,
      'https://schema.org/SoftwareApplication',
    );

    // Missing is_bot field from legacy mock DB safely falls back to 0
    const humanMock = createUserMockD1({
      siteName: 'dev社区',
      user: {
        id: 'u-human',
        nickname: '普通用户',
        bio: '普通开发者',
        avatar_url: '',
        created_at: '2026-05-01T00:00:00.000Z',
        is_official: 0,
        official_badge: '',
      },
    });
    const humanDoc = await buildUserSeoDocument(
      humanMock.db,
      'https://dev.example.com',
      'u-human',
      { visitorMode: 'crawler' },
    );
    assert.equal(humanDoc.fallbackHtml.includes('[机器人]'), false);
    const humanMainEntity = humanDoc.jsonLd?.mainEntity as Record<
      string,
      unknown
    >;
    assert.equal('additionalType' in humanMainEntity, false);
  });

  it('renders [机器人] badges and JSON-LD additionalType for bot post, quoted post, comment, and second-level reply authors', async () => {
    const mock = createPostMockD1({
      siteName: 'dev社区',
      post: makeBasePostRow({
        id: 'post-bot-thread',
        content: '自动化巡检日报已生成。',
        author_id: 'u-official-bot',
        author_nickname: '官方巡检Bot',
        author_is_official: 1,
        author_official_badge: '官方',
        author_is_bot: 1,
        quoted_post_id: 'post-quoted-bot',
        quoted_id: 'post-quoted-bot',
        quoted_content: '上游构建流水线已完成。',
        quoted_created_at: '2026-05-10T09:00:00.000Z',
        quoted_author_id: 'u-ci-bot',
        quoted_author_nickname: 'CI机器人',
        quoted_author_is_official: 0,
        quoted_author_is_bot: 1,
        comments_count: 1,
        visible_comments_count: 1,
      }),
      comments: [
        {
          id: 'c-bot-1',
          content: '自动校验通过，无异常告警。',
          images_json: '[]',
          likes_count: 2,
          created_at: '2026-05-10T10:01:00.000Z',
          author_id: 'u-check-bot',
          author_nickname: '校验Bot',
          author_is_official: 0,
          author_is_bot: 1,
          hidden_by_author: 0,
        },
      ],
      commentReplies: [
        {
          id: 'r-official-bot-1',
          comment_id: 'c-bot-1',
          content: '已归档本次构建报告。',
          images_json: '[]',
          likes_count: 1,
          created_at: '2026-05-10T10:02:00.000Z',
          author_id: 'u-archive-bot',
          author_nickname: '官方归档Bot',
          author_is_official: 1,
          author_is_bot: 1,
          hidden_by_author: 0,
        },
      ],
    });

    const doc = await buildPostSeoDocument(
      mock.db,
      'https://dev.example.com',
      'post-bot-thread',
      { visitorMode: 'crawler' },
    );

    const postSql = mock.queries.find((q) => q.includes('FROM posts p'));
    const commentsSql = mock.queries.find((q) => q.includes('FROM comments c'));
    const repliesSql = mock.queries.find((q) =>
      q.includes('CROSS JOIN comment_replies r'),
    );
    assert.ok(postSql?.includes('COALESCE(u.is_bot, 0) AS author_is_bot'));
    assert.ok(commentsSql?.includes('COALESCE(u.is_bot, 0) AS author_is_bot'));
    assert.ok(repliesSql?.includes('COALESCE(u.is_bot, 0) AS author_is_bot'));

    // Main post author: official + bot coexist in HTML & JSON-LD
    assert.equal(
      doc.fallbackHtml.includes(
        '作者：<a href="/users/u-official-bot">官方巡检Bot</a> <span>[官方]</span> <span>[机器人]</span>',
      ),
      true,
    );
    assert.deepEqual(doc.jsonLd?.author, {
      '@type': 'Organization',
      name: '官方巡检Bot',
      url: 'https://dev.example.com/users/u-official-bot',
      additionalType: 'https://schema.org/SoftwareApplication',
    });

    // Quoted post author
    const sharedContent = doc.jsonLd?.sharedContent as Record<string, unknown>;
    assert.deepEqual(sharedContent.author, {
      '@type': 'Person',
      name: 'CI机器人',
      url: 'https://dev.example.com/users/u-ci-bot',
      additionalType: 'https://schema.org/SoftwareApplication',
    });

    // Comment author
    assert.equal(
      doc.fallbackHtml.includes(
        '<a href="/users/u-check-bot">校验Bot</a> <span>[机器人]</span>',
      ),
      true,
    );
    const jsonLdComments = doc.jsonLd?.comment as Array<
      Record<string, unknown>
    >;
    assert.deepEqual(jsonLdComments[0].author, {
      '@type': 'Person',
      name: '校验Bot',
      url: 'https://dev.example.com/users/u-check-bot',
      additionalType: 'https://schema.org/SoftwareApplication',
    });

    // Second-level reply author (official + bot)
    assert.equal(
      doc.fallbackHtml.includes(
        '<a href="/users/u-archive-bot">官方归档Bot</a> <span>[机器人]</span>',
      ),
      true,
    );
    const replies = jsonLdComments[0].comment as Array<Record<string, unknown>>;
    assert.deepEqual(replies[0].author, {
      '@type': 'Organization',
      name: '官方归档Bot',
      url: 'https://dev.example.com/users/u-archive-bot',
      additionalType: 'https://schema.org/SoftwareApplication',
    });
  });
});

interface SqliteMemoryDb {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: unknown[]): Array<Record<string, unknown>>;
    get(...params: unknown[]): Record<string, unknown> | undefined;
    run(...params: unknown[]): unknown;
  };
  close(): void;
}

async function openFullMigratedEdgeSeoMemoryDb(): Promise<SqliteMemoryDb> {
  const sqliteModName = 'node:sqlite';
  const { DatabaseSync } = (await import(sqliteModName)) as {
    DatabaseSync: new (filename: string) => SqliteMemoryDb;
  };
  const memDb = new DatabaseSync(':memory:');
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    memDb.exec(sql);
  }
  return memDb;
}

function createRealSqliteD1Adapter(memDb: SqliteMemoryDb) {
  const recordedStatements: RecordedStatement[] = [];
  let batchCalls = 0;

  const db = {
    prepare(sql: string) {
      const makeStmt = (params: unknown[]) => ({
        sql,
        params,
        bind(...values: unknown[]) {
          return makeStmt(values);
        },
        async first<T = unknown>(): Promise<T | null> {
          recordedStatements.push({ sql, params });
          const row = memDb.prepare(sql).get(...params);
          return (row ?? null) as T | null;
        },
        async all<T = unknown>(): Promise<D1Result<T>> {
          recordedStatements.push({ sql, params });
          const results = memDb.prepare(sql).all(...params) as T[];
          return {
            results,
            success: true,
            meta: {} as D1Result['meta'],
          };
        },
        async run(): Promise<D1Result> {
          recordedStatements.push({ sql, params });
          memDb.prepare(sql).run(...params);
          return {
            results: [],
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
      batchCalls += 1;
      return statements.map((stmt) => {
        const raw = stmt as unknown as { sql: string; params: unknown[] };
        recordedStatements.push({ sql: raw.sql, params: raw.params });
        const results = memDb.prepare(raw.sql).all(...raw.params) as T[];
        return {
          results,
          success: true as const,
          meta: {} as D1Result['meta'],
        };
      });
    },
  } as unknown as D1Database;

  return {
    db,
    recordedStatements,
    getBatchCalls: () => batchCalls,
  };
}

function explainSqliteQueryPlan(
  memDb: SqliteMemoryDb,
  sql: string,
  params: unknown[],
): string[] {
  return memDb
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...params)
    .map((row) => String(row.detail ?? ''));
}

describe('buildPostSeoDocument commentRepliesResult query plan and hot long-post regressions', () => {
  it('EXPLAIN QUERY PLAN materializes visible_comments and drives comment_replies via idx_comment_replies_comment_hidden_created_asc without idx_comment_replies_post or nested SCAN vc', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const insertUser = memDb.prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, status, hide_from_logged_out, is_bot, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      );
      const ts = '2026-06-01T00:00:00.000Z';
      insertUser.run(
        'u-hot-author',
        'hot-author@example.com',
        '热门帖作者',
        'seed-author',
        'active',
        0,
        ts,
        ts,
      );
      insertUser.run(
        'u-hidden-reply-author',
        'hidden-reply@example.com',
        '隐私回复作者',
        'seed-hidden',
        'active',
        1,
        ts,
        ts,
      );
      insertUser.run(
        'u-suspended-reply-author',
        'suspended-reply@example.com',
        '停用回复作者',
        'seed-suspended',
        'suspended',
        0,
        ts,
        ts,
      );
      for (let i = 1; i <= 30; i += 1) {
        insertUser.run(
          `u-commenter-${i}`,
          `commenter-${i}@example.com`,
          `评论者${i}`,
          `seed-c-${i}`,
          'active',
          0,
          ts,
          ts,
        );
      }

      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, visibility, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, 'public', 25, ?, ?)`,
        )
        .run(
          'post-hot-long',
          'u-hot-author',
          '热门长帖性能与索引回归测试主帖。',
          ts,
          ts,
        );

      const insertComment = memDb.prepare(
        `INSERT INTO comments (id, post_id, author_id, content, hidden_by_author, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      const insertReply = memDb.prepare(
        `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, hidden_by_author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );

      // Insert 1 hidden comment before visible comments to verify hidden top-level comments are skipped
      insertComment.run(
        'c-00-hidden',
        'post-hot-long',
        'u-commenter-1',
        '被隐藏的顶级评论',
        1,
        '2026-06-01T00:00:01.000Z',
      );
      insertReply.run(
        'r-under-hidden-top',
        'c-00-hidden',
        'post-hot-long',
        'u-commenter-2',
        '隐藏顶级评论下的回复不应出现',
        0,
        '2026-06-01T00:00:02.000Z',
      );

      // Insert 25 visible top-level comments (exceeding POST_SEO_COMMENT_LIMIT = 15)
      for (let c = 1; c <= 25; c += 1) {
        const cid = `c-${String(c).padStart(2, '0')}`;
        const cts = `2026-06-01T00:${String(c).padStart(2, '0')}:00.000Z`;
        insertComment.run(
          cid,
          'post-hot-long',
          `u-commenter-${c}`,
          `第 ${c} 条可见顶级评论`,
          0,
          cts,
        );

        if (c === 1) {
          // Preceding invisible replies must NOT consume the rn <= 3 quota for visible replies
          insertReply.run(
            'r-01-hidden-1',
            cid,
            'post-hot-long',
            'u-commenter-2',
            '被作者隐藏的回复不应计数',
            1,
            '2026-06-01T01:00:01.000Z',
          );
          insertReply.run(
            'r-01-logged-out-hidden',
            cid,
            'post-hot-long',
            'u-hidden-reply-author',
            '未登录隐藏作者的回复不应计数',
            0,
            '2026-06-01T01:00:02.000Z',
          );
          insertReply.run(
            'r-01-suspended-author',
            cid,
            'post-hot-long',
            'u-suspended-reply-author',
            '停用作者的回复不应计数',
            0,
            '2026-06-01T01:00:03.000Z',
          );
        }

        // Insert 5 visible replies per comment (exceeding POST_SEO_REPLIES_PER_COMMENT_LIMIT = 3)
        for (let r = 1; r <= 5; r += 1) {
          insertReply.run(
            `r-${String(c).padStart(2, '0')}-${r}`,
            cid,
            'post-hot-long',
            `u-commenter-${((c + r) % 30) + 1}`,
            `评论 ${c} 的第 ${r} 条可见回复`,
            0,
            `2026-06-01T01:${String(c).padStart(2, '0')}:${String(10 + r).padStart(2, '0')}.000Z`,
          );
        }
      }

      const adapter = createRealSqliteD1Adapter(memDb);
      const doc = await buildPostSeoDocument(
        adapter.db,
        'https://dev.example.com',
        'post-hot-long',
        { visitorMode: 'crawler' },
      );

      assert.equal(adapter.getBatchCalls(), 1);
      const repliesStmt = adapter.recordedStatements.find((entry) =>
        entry.sql.includes('CROSS JOIN comment_replies r'),
      );
      assert.ok(repliesStmt, 'expected commentRepliesResult statement');

      const assertPlan = (planLines: string[], label: string) => {
        const planText = planLines.join('\n');
        assert.equal(
          planText.includes('MATERIALIZE visible_comments'),
          true,
          `${label}: expected MATERIALIZE visible_comments, got:\n${planText}`,
        );
        assert.equal(
          planText.includes(
            'SEARCH r USING INDEX idx_comment_replies_comment_hidden_created_asc (comment_id=? AND hidden_by_author=?)',
          ),
          true,
          `${label}: expected idx_comment_replies_comment_hidden_created_asc, got:\n${planText}`,
        );
        assert.equal(
          planText.includes('idx_comment_replies_post'),
          false,
          `${label}: must not fall back to idx_comment_replies_post, got:\n${planText}`,
        );
        const scanVcIndex = planLines.indexOf('SCAN vc');
        const searchRIndex = planLines.findIndex((line) =>
          line.includes(
            'SEARCH r USING INDEX idx_comment_replies_comment_hidden_created_asc',
          ),
        );
        assert.ok(
          scanVcIndex !== -1 &&
            searchRIndex !== -1 &&
            scanVcIndex < searchRIndex,
          `${label}: expected vc to drive r (no nested SCAN vc after SEARCH r), got:\n${planText}`,
        );
        assert.equal(
          planLines.slice(searchRIndex + 1).some((line) => line === 'SCAN vc'),
          false,
          `${label}: must not execute nested SCAN vc after SEARCH r, got:\n${planText}`,
        );
      };

      // Verify EXPLAIN QUERY PLAN both before ANALYZE (default D1 state) and after ANALYZE
      assertPlan(
        explainSqliteQueryPlan(memDb, repliesStmt.sql, repliesStmt.params),
        'before ANALYZE',
      );
      memDb.exec('ANALYZE');
      assertPlan(
        explainSqliteQueryPlan(memDb, repliesStmt.sql, repliesStmt.params),
        'after ANALYZE',
      );

      // Functional assertions: exactly 15 visible comments, 3 visible replies each (45 total)
      const jsonLdComments = doc.jsonLd?.comment as Array<
        Record<string, unknown>
      >;
      assert.equal(jsonLdComments.length, 15);
      assert.equal(jsonLdComments[0].text, '第 1 条可见顶级评论');
      assert.equal(jsonLdComments[14].text, '第 15 条可见顶级评论');

      // Comment #1 had 3 invisible replies before 5 visible replies -> must still return 3 visible replies
      const firstCommentReplies = jsonLdComments[0].comment as Array<
        Record<string, unknown>
      >;
      assert.equal(firstCommentReplies.length, 3);
      assert.deepEqual(
        firstCommentReplies.map((reply) => reply.text),
        [
          '评论 1 的第 1 条可见回复',
          '评论 1 的第 2 条可见回复',
          '评论 1 的第 3 条可见回复',
        ],
      );

      // Total replies across all 15 comments capped at 45 (3 per comment)
      let totalReplies = 0;
      for (const comment of jsonLdComments) {
        const replies = comment.comment as Array<Record<string, unknown>>;
        assert.equal(replies.length, 3);
        totalReplies += replies.length;
      }
      assert.equal(totalReplies, 45);

      // Invisible replies and replies beyond comment #15 must never leak into SSR HTML
      assert.equal(doc.fallbackHtml.includes('被隐藏的顶级评论'), false);
      assert.equal(
        doc.fallbackHtml.includes('隐藏顶级评论下的回复不应出现'),
        false,
      );
      assert.equal(
        doc.fallbackHtml.includes('被作者隐藏的回复不应计数'),
        false,
      );
      assert.equal(
        doc.fallbackHtml.includes('未登录隐藏作者的回复不应计数'),
        false,
      );
      assert.equal(doc.fallbackHtml.includes('停用作者的回复不应计数'), false);
      assert.equal(
        doc.fallbackHtml.includes('评论 1 的第 4 条可见回复'),
        false,
      );
      assert.equal(doc.fallbackHtml.includes('第 16 条可见顶级评论'), false);
      assert.equal(
        doc.fallbackHtml.includes('评论 16 的第 1 条可见回复'),
        false,
      );
    } finally {
      memDb.close();
    }
  });

  it('handles posts with zero replies and posts with zero visible comments cleanly in a single db.batch', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const ts = '2026-06-02T00:00:00.000Z';
      memDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, hide_from_logged_out, is_bot, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', 0, 0, ?, ?)`,
        )
        .run('u-edge', 'edge@example.com', '边界测试作者', 'seed-edge', ts, ts);

      // Case 1: Post with visible comment but zero replies
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, visibility, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, 'public', 1, ?, ?)`,
        )
        .run('post-no-replies', 'u-edge', '无回复帖子。', ts, ts);
      memDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, hidden_by_author, created_at)
           VALUES (?, ?, ?, ?, 0, ?)`,
        )
        .run('c-no-reply', 'post-no-replies', 'u-edge', '没有回复的评论', ts);

      const noRepliesAdapter = createRealSqliteD1Adapter(memDb);
      const noRepliesDoc = await buildPostSeoDocument(
        noRepliesAdapter.db,
        'https://dev.example.com',
        'post-no-replies',
        { visitorMode: 'crawler' },
      );
      assert.equal(noRepliesAdapter.getBatchCalls(), 1);
      const noRepliesComments = noRepliesDoc.jsonLd?.comment as Array<
        Record<string, unknown>
      >;
      assert.equal(noRepliesComments.length, 1);
      assert.equal(noRepliesComments[0].text, '没有回复的评论');
      assert.equal('comment' in noRepliesComments[0], false);

      // Case 2: Post with only hidden top-level comments (visible_comments materializes 0 rows)
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, visibility, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, 'public', 1, ?, ?)`,
        )
        .run(
          'post-zero-visible-comments',
          'u-edge',
          '无可见评论帖子。',
          ts,
          ts,
        );
      memDb
        .prepare(
          `INSERT INTO comments (id, post_id, author_id, content, hidden_by_author, created_at)
           VALUES (?, ?, ?, ?, 1, ?)`,
        )
        .run(
          'c-only-hidden',
          'post-zero-visible-comments',
          'u-edge',
          '唯一隐藏评论',
          ts,
        );
      memDb
        .prepare(
          `INSERT INTO comment_replies (id, comment_id, post_id, author_id, content, hidden_by_author, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?)`,
        )
        .run(
          'r-orphan-hidden',
          'c-only-hidden',
          'post-zero-visible-comments',
          'u-edge',
          '隐藏评论下的孤立回复',
          ts,
        );

      const zeroVisibleAdapter = createRealSqliteD1Adapter(memDb);
      const zeroVisibleDoc = await buildPostSeoDocument(
        zeroVisibleAdapter.db,
        'https://dev.example.com',
        'post-zero-visible-comments',
        { visitorMode: 'crawler' },
      );
      assert.equal(zeroVisibleAdapter.getBatchCalls(), 1);
      assert.equal('comment' in (zeroVisibleDoc.jsonLd ?? {}), false);
      assert.equal(
        zeroVisibleDoc.fallbackHtml.includes('隐藏评论下的孤立回复'),
        false,
      );
    } finally {
      memDb.close();
    }
  });
});

describe('buildPostSeoDocument relatedPostsResult query plan and tag-driven regressions', () => {
  it('EXPLAIN QUERY PLAN drives from post_tags pt1 via sqlite_autoindex_post_tags_1 and idx_post_tags_tag_created without idx_posts_visibility_hot or count(DISTINCT) temp B-tree', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const ts = '2026-06-05T00:00:00.000Z';
      const insertUser = memDb.prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, status, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      );
      insertUser.run(
        'u-rel-active',
        'rel-active@example.com',
        '正常作者',
        'seed-rel-active',
        'active',
        0,
        0,
        ts,
        ts,
      );
      insertUser.run(
        'u-rel-suspended',
        'rel-suspended@example.com',
        '停用作者',
        'seed-rel-suspended',
        'suspended',
        0,
        0,
        ts,
        ts,
      );
      insertUser.run(
        'u-rel-noindex',
        'rel-noindex@example.com',
        '禁止收录作者',
        'seed-rel-noindex',
        'active',
        1,
        0,
        ts,
        ts,
      );
      insertUser.run(
        'u-rel-logged-out-hidden',
        'rel-hidden@example.com',
        '未登录隐藏作者',
        'seed-rel-hidden',
        'active',
        0,
        1,
        ts,
        ts,
      );

      const insertPost = memDb.prepare(
        `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      );
      const insertPostTag = memDb.prepare(
        `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
      );

      const seedPost = (
        id: string,
        authorId: string,
        content: string,
        tags: string[],
        visibility: string,
        likesCount: number,
        createdAt: string,
      ) => {
        insertPost.run(
          id,
          authorId,
          content,
          JSON.stringify(tags),
          visibility,
          likesCount,
          createdAt,
          createdAt,
        );
        for (const tag of tags) {
          insertPostTag.run(id, tag, createdAt);
        }
      };

      // Seed background public posts so the optimizer has realistic cardinality
      for (let i = 1; i <= 80; i += 1) {
        seedPost(
          `post-bg-${i}`,
          'u-rel-active',
          `背景公开动态 ${i}`,
          i % 2 === 0 ? [`OtherTag${i % 10}`] : [],
          'public',
          100 + i,
          `2026-06-01T00:${String(i % 60).padStart(2, '0')}:00.000Z`,
        );
      }

      // Main multi-tag post
      seedPost(
        'post-multi-main',
        'u-rel-active',
        '多标签主帖：Cloudflare D1 SQLite 实战',
        ['Cloudflare', 'D1', 'SQLite'],
        'public',
        50,
        '2026-06-05T10:00:00.000Z',
      );

      // Eligible related candidates covering 3-tag, 2-tag (likes & created_at tie-breakers), 1-tag, and LIMIT 5 cutoff
      seedPost(
        'post-rel-3tags',
        'u-rel-active',
        '共享三标签候选（点赞最低但共享数最高）',
        ['Cloudflare', 'D1', 'SQLite'],
        'public',
        1,
        '2026-06-02T01:00:00.000Z',
      );
      seedPost(
        'post-rel-2tags-high-likes',
        'u-rel-active',
        '共享两标签候选（高赞）',
        ['Cloudflare', 'D1'],
        'public',
        30,
        '2026-06-02T02:00:00.000Z',
      );
      seedPost(
        'post-rel-2tags-newer',
        'u-rel-active',
        '共享两标签候选（同赞较新）',
        ['D1', 'SQLite'],
        'public',
        10,
        '2026-06-04T09:00:00.000Z',
      );
      seedPost(
        'post-rel-2tags-older',
        'u-rel-active',
        '共享两标签候选（同赞较旧）',
        ['Cloudflare', 'SQLite'],
        'public',
        10,
        '2026-06-03T09:00:00.000Z',
      );
      seedPost(
        'post-rel-1tag-top',
        'u-rel-active',
        '共享单标签候选（高赞进入前五）',
        ['Cloudflare'],
        'public',
        99,
        '2026-06-04T12:00:00.000Z',
      );
      seedPost(
        'post-rel-1tag-cutoff',
        'u-rel-active',
        '共享单标签候选（第六名被 LIMIT 5 截断）',
        ['Cloudflare'],
        'public',
        5,
        '2026-06-01T12:00:00.000Z',
      );

      // Ineligible candidates that share all 3 tags but must be filtered out
      seedPost(
        'post-rel-unlisted',
        'u-rel-active',
        '非公开动态不应出现在相关推荐',
        ['Cloudflare', 'D1', 'SQLite'],
        'unlisted',
        500,
        '2026-06-05T09:00:00.000Z',
      );
      seedPost(
        'post-rel-suspended',
        'u-rel-suspended',
        '停用作者动态不应出现在相关推荐',
        ['Cloudflare', 'D1', 'SQLite'],
        'public',
        500,
        '2026-06-05T09:00:00.000Z',
      );
      seedPost(
        'post-rel-noindex',
        'u-rel-noindex',
        'noindex 作者动态不应出现在相关推荐',
        ['Cloudflare', 'D1', 'SQLite'],
        'public',
        500,
        '2026-06-05T09:00:00.000Z',
      );
      seedPost(
        'post-rel-logged-out-hidden',
        'u-rel-logged-out-hidden',
        '未登录隐藏作者动态不应出现在相关推荐',
        ['Cloudflare', 'D1', 'SQLite'],
        'public',
        500,
        '2026-06-05T09:00:00.000Z',
      );

      const adapter = createRealSqliteD1Adapter(memDb);
      const doc = await buildPostSeoDocument(
        adapter.db,
        'https://dev.example.com',
        'post-multi-main',
        { visitorMode: 'crawler' },
      );

      assert.equal(adapter.getBatchCalls(), 1);
      const relatedStmt = adapter.recordedStatements.find((entry) =>
        entry.sql.includes('FROM post_tags pt1'),
      );
      assert.ok(relatedStmt, 'expected relatedPostsResult statement');

      const assertRelatedPlan = (planLines: string[], label: string) => {
        const planText = planLines.join('\n');
        const pt1Index = planLines.findIndex((line) =>
          line.includes(
            'SEARCH pt1 USING COVERING INDEX sqlite_autoindex_post_tags_1 (post_id=?)',
          ),
        );
        const pt2Index = planLines.findIndex((line) =>
          line.includes(
            'SEARCH pt2 USING COVERING INDEX idx_post_tags_tag_created (tag=?)',
          ),
        );
        const pIndex = planLines.findIndex((line) =>
          line.includes('SEARCH p USING INDEX sqlite_autoindex_posts_1 (id=?)'),
        );
        const uIndex = planLines.findIndex((line) =>
          line.includes('SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)'),
        );

        assert.equal(
          pt1Index,
          0,
          `${label}: expected pt1 to be the outermost driving table via sqlite_autoindex_post_tags_1, got:\n${planText}`,
        );
        assert.ok(
          pt2Index > pt1Index && pIndex > pt2Index && uIndex > pIndex,
          `${label}: expected fixed join order pt1 -> pt2 -> p -> u, got:\n${planText}`,
        );
        assert.equal(
          planText.includes('idx_posts_visibility_hot'),
          false,
          `${label}: must not drive from idx_posts_visibility_hot, got:\n${planText}`,
        );
        assert.equal(
          planText.includes('count(DISTINCT)'),
          false,
          `${label}: must not allocate temp B-tree for count(DISTINCT), got:\n${planText}`,
        );
      };

      // Verify EXPLAIN QUERY PLAN both before ANALYZE (default D1 state) and after ANALYZE
      assertRelatedPlan(
        explainSqliteQueryPlan(memDb, relatedStmt.sql, relatedStmt.params),
        'before ANALYZE',
      );
      memDb.exec('ANALYZE');
      assertRelatedPlan(
        explainSqliteQueryPlan(memDb, relatedStmt.sql, relatedStmt.params),
        'after ANALYZE',
      );

      // Verify exact shared_tags_count and ordering from SQLite directly
      const rawRows = memDb
        .prepare(relatedStmt.sql)
        .all(...relatedStmt.params) as Array<{
        id: string;
        shared_tags_count: number;
      }>;
      assert.deepEqual(
        rawRows.map((row) => ({
          id: row.id,
          shared_tags_count: row.shared_tags_count,
        })),
        [
          { id: 'post-rel-3tags', shared_tags_count: 3 },
          { id: 'post-rel-2tags-high-likes', shared_tags_count: 2 },
          { id: 'post-rel-2tags-newer', shared_tags_count: 2 },
          { id: 'post-rel-2tags-older', shared_tags_count: 2 },
          { id: 'post-rel-1tag-top', shared_tags_count: 1 },
        ],
      );

      // Verify SSR HTML reflects exact order and excludes self, cutoff, and filtered posts
      const relatedSectionMatch = doc.fallbackHtml.match(
        /<section aria-label="相关推荐">[\s\S]*?<\/section>/,
      );
      assert.ok(relatedSectionMatch, 'expected related posts section in HTML');
      const relatedHtml = relatedSectionMatch[0];
      const expectedOrder = [
        '/posts/post-rel-3tags',
        '/posts/post-rel-2tags-high-likes',
        '/posts/post-rel-2tags-newer',
        '/posts/post-rel-2tags-older',
        '/posts/post-rel-1tag-top',
      ];
      let prevIdx = -1;
      for (const href of expectedOrder) {
        const idx = relatedHtml.indexOf(href);
        assert.ok(idx > prevIdx, `expected ${href} in order in related HTML`);
        prevIdx = idx;
      }
      for (const excludedId of [
        'post-multi-main',
        'post-rel-1tag-cutoff',
        'post-rel-unlisted',
        'post-rel-suspended',
        'post-rel-noindex',
        'post-rel-logged-out-hidden',
      ]) {
        assert.equal(
          relatedHtml.includes(`/posts/${excludedId}`),
          false,
          `excluded post ${excludedId} must not appear in related HTML`,
        );
      }
    } finally {
      memDb.close();
    }
  });

  it('short-circuits untagged posts with empty related recommendations and handles single-tag ordering accurately', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const ts = '2026-06-06T00:00:00.000Z';
      memDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', 0, 0, 0, ?, ?)`,
        )
        .run('u-single', 'single@example.com', '单标签作者', 'seed-s', ts, ts);

      const insertPost = memDb.prepare(
        `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'public', ?, 0, ?, ?)`,
      );
      const insertPostTag = memDb.prepare(
        `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
      );

      // Untagged main post alongside other public tagged posts
      insertPost.run(
        'post-untagged-main',
        'u-single',
        '没有任何标签的主帖内容。',
        '[]',
        10,
        ts,
        ts,
      );
      insertPost.run(
        'post-single-main',
        'u-single',
        '单标签主帖内容。',
        JSON.stringify(['Hono']),
        10,
        ts,
        ts,
      );
      insertPostTag.run('post-single-main', 'Hono', ts);

      insertPost.run(
        'post-single-rel-1',
        'u-single',
        '单标签相关帖一（较高赞）',
        JSON.stringify(['Hono']),
        20,
        '2026-06-05T08:00:00.000Z',
        '2026-06-05T08:00:00.000Z',
      );
      insertPostTag.run(
        'post-single-rel-1',
        'Hono',
        '2026-06-05T08:00:00.000Z',
      );

      insertPost.run(
        'post-single-rel-2',
        'u-single',
        '单标签相关帖二（同赞较新）',
        JSON.stringify(['Hono']),
        5,
        '2026-06-05T12:00:00.000Z',
        '2026-06-05T12:00:00.000Z',
      );
      insertPostTag.run(
        'post-single-rel-2',
        'Hono',
        '2026-06-05T12:00:00.000Z',
      );

      insertPost.run(
        'post-single-rel-3',
        'u-single',
        '单标签相关帖三（同赞较旧）',
        JSON.stringify(['Hono']),
        5,
        '2026-06-05T06:00:00.000Z',
        '2026-06-05T06:00:00.000Z',
      );
      insertPostTag.run(
        'post-single-rel-3',
        'Hono',
        '2026-06-05T06:00:00.000Z',
      );

      // Case 1: Untagged post short-circuits via pt1 index and renders no related section
      const untaggedAdapter = createRealSqliteD1Adapter(memDb);
      const untaggedDoc = await buildPostSeoDocument(
        untaggedAdapter.db,
        'https://dev.example.com',
        'post-untagged-main',
        { visitorMode: 'crawler' },
      );
      assert.equal(untaggedAdapter.getBatchCalls(), 1);
      assert.equal(
        untaggedDoc.fallbackHtml.includes('<section aria-label="相关推荐">'),
        false,
      );
      const untaggedStmt = untaggedAdapter.recordedStatements.find((entry) =>
        entry.sql.includes('FROM post_tags pt1'),
      );
      assert.ok(untaggedStmt);
      const untaggedPlan = explainSqliteQueryPlan(
        memDb,
        untaggedStmt.sql,
        untaggedStmt.params,
      );
      assert.ok(
        untaggedPlan[0]?.includes(
          'SEARCH pt1 USING COVERING INDEX sqlite_autoindex_post_tags_1 (post_id=?)',
        ),
        `expected pt1 driving table for untagged post, got:\n${untaggedPlan.join('\n')}`,
      );
      assert.equal(
        untaggedPlan.join('\n').includes('idx_posts_visibility_hot'),
        false,
      );

      // Case 2: Single-tag post returns candidates ordered by likes_count DESC, created_at DESC
      const singleAdapter = createRealSqliteD1Adapter(memDb);
      const singleDoc = await buildPostSeoDocument(
        singleAdapter.db,
        'https://dev.example.com',
        'post-single-main',
        { visitorMode: 'crawler' },
      );
      assert.equal(singleAdapter.getBatchCalls(), 1);
      const singleStmt = singleAdapter.recordedStatements.find((entry) =>
        entry.sql.includes('FROM post_tags pt1'),
      );
      assert.ok(singleStmt);
      const singleRows = memDb
        .prepare(singleStmt.sql)
        .all(...singleStmt.params) as Array<{
        id: string;
        shared_tags_count: number;
      }>;
      assert.deepEqual(
        singleRows.map((row) => ({
          id: row.id,
          shared_tags_count: row.shared_tags_count,
        })),
        [
          { id: 'post-single-rel-1', shared_tags_count: 1 },
          { id: 'post-single-rel-2', shared_tags_count: 1 },
          { id: 'post-single-rel-3', shared_tags_count: 1 },
        ],
      );
      const singleSectionMatch = singleDoc.fallbackHtml.match(
        /<section aria-label="相关推荐">[\s\S]*?<\/section>/,
      );
      assert.ok(singleSectionMatch);
      const singleHtml = singleSectionMatch[0];
      assert.ok(
        singleHtml.indexOf('/posts/post-single-rel-1') <
          singleHtml.indexOf('/posts/post-single-rel-2'),
      );
      assert.ok(
        singleHtml.indexOf('/posts/post-single-rel-2') <
          singleHtml.indexOf('/posts/post-single-rel-3'),
      );
      assert.equal(singleHtml.includes('/posts/post-single-main'), false);
    } finally {
      memDb.close();
    }
  });
});

describe('buildCuratedListSeoDocument recent posts query plan and result regressions', () => {
  it('EXPLAIN QUERY PLAN drives from user_list_members via sqlite_autoindex_user_list_members_1 and idx_posts_author_id without idx_posts_visibility_created_at, matching plain JOIN results', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const baseTs = '2026-07-01T00:00:00.000Z';
      const insertUser = memDb.prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      );
      insertUser.run(
        'u-list-owner',
        'list-owner@example.com',
        '策展人',
        'seed-owner',
        'active',
        0,
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-member-a',
        'member-a@example.com',
        '成员甲',
        'seed-ma',
        'active',
        0,
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-member-b',
        'member-b@example.com',
        '成员乙',
        'seed-mb',
        'active',
        0,
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-member-private',
        'member-private@example.com',
        '私密成员',
        'seed-mp',
        'active',
        1,
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-member-noindex',
        'member-noindex@example.com',
        '禁收录成员',
        'seed-mn',
        'active',
        0,
        1,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-member-hidden',
        'member-hidden@example.com',
        '隐藏成员',
        'seed-mh',
        'active',
        0,
        0,
        1,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-member-suspended',
        'member-suspended@example.com',
        '停用成员',
        'seed-ms',
        'suspended',
        0,
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-outside',
        'outside@example.com',
        '非成员作者',
        'seed-out',
        'active',
        0,
        0,
        0,
        baseTs,
        baseTs,
      );

      memDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'public', ?, ?)`,
        )
        .run(
          'list-niche-1',
          'u-list-owner',
          '小众精选列表',
          '用于验证策展列表近期动态连接顺序的小众列表',
          baseTs,
          baseTs,
        );

      const insertMember = memDb.prepare(
        `INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)`,
      );
      for (const memberId of [
        'u-member-a',
        'u-member-b',
        'u-member-private',
        'u-member-noindex',
        'u-member-hidden',
        'u-member-suspended',
      ]) {
        insertMember.run('list-niche-1', memberId, baseTs);
      }

      const insertPost = memDb.prepare(
        `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
      );

      // 12 eligible public posts from list members (including same-timestamp tie-breaker on p.id DESC)
      const eligiblePosts: Array<{
        id: string;
        authorId: string;
        createdAt: string;
      }> = [
        {
          id: 'post-list-tie-b',
          authorId: 'u-member-a',
          createdAt: '2026-07-02T12:00:00.000Z',
        },
        {
          id: 'post-list-tie-a',
          authorId: 'u-member-b',
          createdAt: '2026-07-02T12:00:00.000Z',
        },
        {
          id: 'post-list-03',
          authorId: 'u-member-a',
          createdAt: '2026-07-02T11:00:00.000Z',
        },
        {
          id: 'post-list-04',
          authorId: 'u-member-b',
          createdAt: '2026-07-02T10:00:00.000Z',
        },
        {
          id: 'post-list-05',
          authorId: 'u-member-a',
          createdAt: '2026-07-02T09:00:00.000Z',
        },
        {
          id: 'post-list-06',
          authorId: 'u-member-b',
          createdAt: '2026-07-02T08:00:00.000Z',
        },
        {
          id: 'post-list-07',
          authorId: 'u-member-a',
          createdAt: '2026-07-02T07:00:00.000Z',
        },
        {
          id: 'post-list-08',
          authorId: 'u-member-b',
          createdAt: '2026-07-02T06:00:00.000Z',
        },
        {
          id: 'post-list-09',
          authorId: 'u-member-a',
          createdAt: '2026-07-02T05:00:00.000Z',
        },
        {
          id: 'post-list-10',
          authorId: 'u-member-b',
          createdAt: '2026-07-02T04:00:00.000Z',
        },
        {
          id: 'post-list-11-cutoff',
          authorId: 'u-member-a',
          createdAt: '2026-07-02T03:00:00.000Z',
        },
        {
          id: 'post-list-12-cutoff',
          authorId: 'u-member-b',
          createdAt: '2026-07-02T02:00:00.000Z',
        },
      ];
      for (const post of eligiblePosts) {
        insertPost.run(
          post.id,
          post.authorId,
          `列表成员动态 ${post.id}`,
          'public',
          5,
          1,
          post.createdAt,
          post.createdAt,
        );
      }

      // Filtered member posts (newer timestamps to confirm they are excluded)
      insertPost.run(
        'post-list-unlisted',
        'u-member-a',
        '未公开动态',
        'unlisted',
        99,
        10,
        '2026-07-03T01:00:00.000Z',
        '2026-07-03T01:00:00.000Z',
      );
      insertPost.run(
        'post-list-private-author',
        'u-member-private',
        '私密成员动态',
        'public',
        99,
        10,
        '2026-07-03T02:00:00.000Z',
        '2026-07-03T02:00:00.000Z',
      );
      insertPost.run(
        'post-list-noindex-author',
        'u-member-noindex',
        '禁收录成员动态',
        'public',
        99,
        10,
        '2026-07-03T03:00:00.000Z',
        '2026-07-03T03:00:00.000Z',
      );
      insertPost.run(
        'post-list-hidden-author',
        'u-member-hidden',
        '隐藏成员动态',
        'public',
        99,
        10,
        '2026-07-03T04:00:00.000Z',
        '2026-07-03T04:00:00.000Z',
      );
      insertPost.run(
        'post-list-suspended-author',
        'u-member-suspended',
        '停用成员动态',
        'public',
        99,
        10,
        '2026-07-03T05:00:00.000Z',
        '2026-07-03T05:00:00.000Z',
      );

      // Many unrelated public posts from a non-member author
      for (let i = 1; i <= 60; i += 1) {
        const ts = `2026-07-04T00:${String(i % 60).padStart(2, '0')}:00.000Z`;
        insertPost.run(
          `post-outside-${i}`,
          'u-outside',
          `非成员公开动态 ${i}`,
          'public',
          100 + i,
          5,
          ts,
          ts,
        );
      }

      const adapter = createRealSqliteD1Adapter(memDb);
      const doc = await buildCuratedListSeoDocument(
        adapter.db,
        'https://dev.example.com',
        'list-niche-1',
        { visitorMode: 'crawler' },
      );
      assert.equal(doc.status, 200);
      assert.equal(adapter.getBatchCalls(), 1);

      const recentPostsStmt = adapter.recordedStatements.find(
        (entry) =>
          entry.sql.includes('FROM user_list_members ulm') &&
          entry.sql.includes('posts p'),
      );
      assert.ok(recentPostsStmt, 'expected curated list recent posts query');

      const assertCuratedListPlan = (planLines: string[], label: string) => {
        const planText = planLines.join('\n');
        const ulmIndex = planLines.findIndex((line) =>
          line.includes(
            'SEARCH ulm USING COVERING INDEX sqlite_autoindex_user_list_members_1 (list_id=?)',
          ),
        );
        const uIndex = planLines.findIndex((line) =>
          line.includes('SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)'),
        );
        const pIndex = planLines.findIndex(
          (line) =>
            line.includes(
              'SEARCH p USING INDEX idx_posts_author_id (author_id=?)',
            ) ||
            line.includes(
              'SEARCH p USING INDEX idx_posts_author_visibility_created_at (author_id=? AND visibility=?)',
            ),
        );

        assert.equal(
          ulmIndex,
          0,
          `${label}: expected ulm as outermost driving table via sqlite_autoindex_user_list_members_1, got:\n${planText}`,
        );
        assert.ok(
          uIndex > ulmIndex && pIndex > uIndex,
          `${label}: expected fixed join order ulm -> u -> p (idx_posts_author_id), got:\n${planText}`,
        );
        assert.equal(
          planText.includes('idx_posts_visibility_created_at'),
          false,
          `${label}: must not drive from idx_posts_visibility_created_at, got:\n${planText}`,
        );
        assert.equal(
          planText.includes('idx_posts_visibility_hot'),
          false,
          `${label}: must not drive from idx_posts_visibility_hot, got:\n${planText}`,
        );
      };

      assertCuratedListPlan(
        explainSqliteQueryPlan(
          memDb,
          recentPostsStmt.sql,
          recentPostsStmt.params,
        ),
        'before ANALYZE',
      );
      memDb.exec('ANALYZE');
      assertCuratedListPlan(
        explainSqliteQueryPlan(
          memDb,
          recentPostsStmt.sql,
          recentPostsStmt.params,
        ),
        'after ANALYZE',
      );

      // Verify exact equivalence with legacy plain JOIN query
      const legacySql = recentPostsStmt.sql.replace(/\bCROSS JOIN\b/g, 'JOIN');
      const newRows = memDb
        .prepare(recentPostsStmt.sql)
        .all(...recentPostsStmt.params) as Array<{ id: string }>;
      const legacyRows = memDb
        .prepare(legacySql)
        .all(...recentPostsStmt.params) as Array<{ id: string }>;

      assert.deepEqual(newRows, legacyRows);
      const expectedTop10Ids = [
        'post-list-tie-b',
        'post-list-tie-a',
        'post-list-03',
        'post-list-04',
        'post-list-05',
        'post-list-06',
        'post-list-07',
        'post-list-08',
        'post-list-09',
        'post-list-10',
      ];
      assert.deepEqual(
        newRows.map((row) => row.id),
        expectedTop10Ids,
      );

      // Verify SSR HTML reflects exact order and excludes cutoff/filtered/outside posts
      let prevIdx = -1;
      for (const id of expectedTop10Ids) {
        const idx = doc.fallbackHtml.indexOf(`/posts/${id}`);
        assert.ok(idx > prevIdx, `expected /posts/${id} in order in HTML`);
        prevIdx = idx;
      }
      for (const excludedId of [
        'post-list-11-cutoff',
        'post-list-12-cutoff',
        'post-list-unlisted',
        'post-list-private-author',
        'post-list-noindex-author',
        'post-list-hidden-author',
        'post-list-suspended-author',
        'post-outside-1',
      ]) {
        assert.equal(
          doc.fallbackHtml.includes(`/posts/${excludedId}`),
          false,
          `excluded post ${excludedId} must not appear in curated list HTML`,
        );
      }
    } finally {
      memDb.close();
    }
  });

  it('handles empty curated lists and lists with only hidden or non-public member posts cleanly', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const ts = '2026-07-05T00:00:00.000Z';
      const insertUser = memDb.prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, status, is_private, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', 0, 0, ?, 0, ?, ?)`,
      );
      insertUser.run(
        'u-empty-owner',
        'empty-owner@example.com',
        '空列表创建者',
        'seed-eo',
        0,
        ts,
        ts,
      );
      insertUser.run(
        'u-hidden-member',
        'hidden-member@example.com',
        '隐藏成员',
        'seed-hm',
        1,
        ts,
        ts,
      );
      insertUser.run(
        'u-unlisted-member',
        'unlisted-member@example.com',
        '无公开动态成员',
        'seed-um',
        0,
        ts,
        ts,
      );

      const insertList = memDb.prepare(
        `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
         VALUES (?, 'u-empty-owner', ?, '', 'public', ?, ?)`,
      );
      insertList.run('list-empty', '空策展列表', ts, ts);
      insertList.run('list-no-public', '无公开动态列表', ts, ts);

      memDb
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)`,
        )
        .run('list-no-public', 'u-hidden-member', ts);
      memDb
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at) VALUES (?, ?, ?)`,
        )
        .run('list-no-public', 'u-unlisted-member', ts);

      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '[]', ?, 10, 0, ?, ?)`,
        )
        .run(
          'post-hidden-member-pub',
          'u-hidden-member',
          '隐藏成员的动态',
          'public',
          ts,
          ts,
        );
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, ?, ?, '[]', ?, 10, 0, ?, ?)`,
        )
        .run(
          'post-unlisted-only',
          'u-unlisted-member',
          '仅不公开动态',
          'unlisted',
          ts,
          ts,
        );

      const emptyAdapter = createRealSqliteD1Adapter(memDb);
      const emptyDoc = await buildCuratedListSeoDocument(
        emptyAdapter.db,
        'https://dev.example.com',
        'list-empty',
        { visitorMode: 'crawler' },
      );
      assert.equal(emptyDoc.status, 200);
      assert.equal(emptyDoc.fallbackHtml.includes('/posts/'), false);

      const noPublicAdapter = createRealSqliteD1Adapter(memDb);
      const noPublicDoc = await buildCuratedListSeoDocument(
        noPublicAdapter.db,
        'https://dev.example.com',
        'list-no-public',
        { visitorMode: 'crawler' },
      );
      assert.equal(noPublicDoc.status, 200);
      assert.equal(noPublicDoc.fallbackHtml.includes('/posts/'), false);
    } finally {
      memDb.close();
    }
  });
});

describe('buildTopicSeoDocument hot and latest query plan and result regressions', () => {
  it('EXPLAIN QUERY PLAN drives sort=hot and sort=latest from post_tags via idx_post_tags_tag_created without idx_posts_visibility_hot or idx_posts_visibility_created_at, preserving exact results, ordering, and pagination', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const baseTs = '2026-07-10T00:00:00.000Z';
      const insertUser = memDb.prepare(
        `INSERT INTO users (id, email, nickname, avatar_seed, status, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      );
      insertUser.run(
        'u-topic-1',
        'topic-1@example.com',
        '话题作者一',
        'seed-t1',
        'active',
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-topic-2',
        'topic-2@example.com',
        '话题作者二',
        'seed-t2',
        'active',
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-topic-suspended',
        'topic-suspended@example.com',
        '停用作者',
        'seed-ts',
        'suspended',
        0,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-topic-noindex',
        'topic-noindex@example.com',
        '禁收录作者',
        'seed-tn',
        'active',
        1,
        0,
        baseTs,
        baseTs,
      );
      insertUser.run(
        'u-topic-hidden',
        'topic-hidden@example.com',
        '隐藏作者',
        'seed-th',
        'active',
        0,
        1,
        baseTs,
        baseTs,
      );

      const insertPost = memDb.prepare(
        `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const insertPostTag = memDb.prepare(
        `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, ?, ?)`,
      );

      const targetTag = '小众话题';
      // FEED_PAGE_SIZE + 3 eligible public posts in targetTag -> 2 pages (FEED_PAGE_SIZE + 3)
      // Includes tie-breakers for hot (likes, comments, created_at, post_id ASC)
      // and latest (post_created_at DESC, post_id ASC)
      const bulkCount = FEED_PAGE_SIZE - 2;
      const topicPosts: Array<{
        id: string;
        authorId: string;
        likes: number;
        comments: number;
        createdAt: string;
      }> = [
        {
          id: 'post-topic-hot-01',
          authorId: 'u-topic-1',
          likes: 50,
          comments: 10,
          createdAt: '2026-07-10T10:00:00.000Z',
        },
        {
          id: 'post-topic-hot-02-more-comments',
          authorId: 'u-topic-2',
          likes: 40,
          comments: 8,
          createdAt: '2026-07-10T09:00:00.000Z',
        },
        {
          id: 'post-topic-hot-03-newer',
          authorId: 'u-topic-1',
          likes: 40,
          comments: 5,
          createdAt: '2026-07-10T12:00:00.000Z',
        },
        {
          id: 'post-topic-hot-04-tie-a',
          authorId: 'u-topic-2',
          likes: 40,
          comments: 5,
          createdAt: '2026-07-10T11:00:00.000Z',
        },
        {
          id: 'post-topic-hot-04-tie-b',
          authorId: 'u-topic-1',
          likes: 40,
          comments: 5,
          createdAt: '2026-07-10T11:00:00.000Z',
        },
      ];
      for (let i = 1; i <= bulkCount; i += 1) {
        const idx = String(i).padStart(2, '0');
        topicPosts.push({
          id: `post-topic-bulk-${idx}`,
          authorId: i % 2 === 0 ? 'u-topic-2' : 'u-topic-1',
          likes: 35 - i,
          comments: i % 3,
          createdAt: `2026-07-10T08:${String(55 - i).padStart(2, '0')}:00.000Z`,
        });
      }

      for (const post of topicPosts) {
        insertPost.run(
          post.id,
          post.authorId,
          `话题内容 ${post.id}`,
          JSON.stringify([targetTag]),
          'public',
          post.likes,
          post.comments,
          post.createdAt,
          post.createdAt,
        );
        insertPostTag.run(post.id, targetTag, post.createdAt);
      }

      // Filtered posts in targetTag (high likes & newest timestamps)
      const filteredTopicPosts = [
        {
          id: 'post-topic-unlisted',
          authorId: 'u-topic-1',
          visibility: 'unlisted',
        },
        {
          id: 'post-topic-suspended',
          authorId: 'u-topic-suspended',
          visibility: 'public',
        },
        {
          id: 'post-topic-noindex',
          authorId: 'u-topic-noindex',
          visibility: 'public',
        },
        {
          id: 'post-topic-hidden',
          authorId: 'u-topic-hidden',
          visibility: 'public',
        },
      ];
      for (const post of filteredTopicPosts) {
        const ts = '2026-07-11T00:00:00.000Z';
        insertPost.run(
          post.id,
          post.authorId,
          `过滤话题内容 ${post.id}`,
          JSON.stringify([targetTag]),
          post.visibility,
          999,
          99,
          ts,
          ts,
        );
        insertPostTag.run(post.id, targetTag, ts);
      }

      // Many unrelated hot public posts in another topic
      for (let i = 1; i <= 80; i += 1) {
        const ts = `2026-07-12T00:${String(i % 60).padStart(2, '0')}:00.000Z`;
        const id = `post-noise-${String(i).padStart(3, '0')}`;
        insertPost.run(
          id,
          'u-topic-1',
          `无关热门动态 ${i}`,
          JSON.stringify(['热门噪音']),
          'public',
          500 + i,
          50,
          ts,
          ts,
        );
        insertPostTag.run(id, '热门噪音', ts);
      }

      const assertTopicMainPlan = (
        planLines: string[],
        sort: 'hot' | 'latest',
        label: string,
      ) => {
        const planText = planLines.join('\n');
        const ptIndex = planLines.findIndex((line) =>
          line.includes(
            'SEARCH pt USING COVERING INDEX idx_post_tags_tag_created (tag=?)',
          ),
        );
        const pIndex = planLines.findIndex((line) =>
          line.includes('SEARCH p USING INDEX sqlite_autoindex_posts_1 (id=?)'),
        );
        const uIndex = planLines.findIndex((line) =>
          line.includes('SEARCH u USING INDEX sqlite_autoindex_users_1 (id=?)'),
        );

        assert.equal(
          ptIndex,
          0,
          `${label} (${sort}): expected pt as outermost driving table via idx_post_tags_tag_created, got:\n${planText}`,
        );
        assert.ok(
          pIndex > ptIndex && uIndex > pIndex,
          `${label} (${sort}): expected fixed join order pt -> p -> u, got:\n${planText}`,
        );
        assert.equal(
          planText.includes('idx_posts_visibility_hot'),
          false,
          `${label} (${sort}): must not drive from idx_posts_visibility_hot, got:\n${planText}`,
        );
        assert.equal(
          planText.includes('idx_posts_visibility_created_at'),
          false,
          `${label} (${sort}): must not drive from idx_posts_visibility_created_at, got:\n${planText}`,
        );
        if (sort === 'latest') {
          assert.equal(
            planText.includes('USE TEMP B-TREE FOR ORDER BY'),
            false,
            `${label} (latest): must keep optimal index order without temp B-tree, got:\n${planText}`,
          );
        }
      };

      const runTopicCheck = async (sort: 'hot' | 'latest', page: number) => {
        const adapter = createRealSqliteD1Adapter(memDb);
        const params = new URLSearchParams();
        if (sort === 'hot') {
          params.set('sort', 'hot');
        }
        if (page > 1) {
          params.set('page', String(page));
        }
        const doc = await buildTopicSeoDocument(
          adapter.db,
          'https://dev.example.com',
          targetTag,
          params,
          { visitorMode: 'crawler' },
        );
        assert.equal(doc.status, 200);
        assert.equal(adapter.getBatchCalls(), 1);

        const mainPostsStmt = adapter.recordedStatements.find(
          (entry) =>
            entry.sql.includes('FROM post_tags pt') &&
            entry.sql.includes('LIMIT ? OFFSET ?'),
        );
        assert.ok(
          mainPostsStmt,
          `expected topic main posts query for ${sort} page ${page}`,
        );

        const newRows = memDb
          .prepare(mainPostsStmt.sql)
          .all(...mainPostsStmt.params) as Array<{ id: string }>;
        const legacySql = mainPostsStmt.sql.replace(/\bCROSS JOIN\b/g, 'JOIN');
        const legacyRows = memDb
          .prepare(legacySql)
          .all(...mainPostsStmt.params) as Array<{ id: string }>;

        assert.deepEqual(
          newRows,
          legacyRows,
          `expected identical results to plain JOIN for ${sort} page ${page}`,
        );

        return { doc, mainPostsStmt, rows: newRows };
      };

      // Check plans before ANALYZE
      const hotPage1 = await runTopicCheck('hot', 1);
      const hotPage2 = await runTopicCheck('hot', 2);
      const latestPage1 = await runTopicCheck('latest', 1);
      const latestPage2 = await runTopicCheck('latest', 2);

      assertTopicMainPlan(
        explainSqliteQueryPlan(
          memDb,
          hotPage1.mainPostsStmt.sql,
          hotPage1.mainPostsStmt.params,
        ),
        'hot',
        'before ANALYZE',
      );
      assertTopicMainPlan(
        explainSqliteQueryPlan(
          memDb,
          latestPage1.mainPostsStmt.sql,
          latestPage1.mainPostsStmt.params,
        ),
        'latest',
        'before ANALYZE',
      );

      // Check plans after ANALYZE
      memDb.exec('ANALYZE');
      assertTopicMainPlan(
        explainSqliteQueryPlan(
          memDb,
          hotPage1.mainPostsStmt.sql,
          hotPage1.mainPostsStmt.params,
        ),
        'hot',
        'after ANALYZE',
      );
      assertTopicMainPlan(
        explainSqliteQueryPlan(
          memDb,
          latestPage1.mainPostsStmt.sql,
          latestPage1.mainPostsStmt.params,
        ),
        'latest',
        'after ANALYZE',
      );

      // Verify exact pagination counts and ordering
      assert.equal(hotPage1.rows.length, FEED_PAGE_SIZE);
      assert.equal(hotPage2.rows.length, 3);
      assert.deepEqual(
        hotPage1.rows.slice(0, 5).map((row) => row.id),
        [
          'post-topic-hot-01',
          'post-topic-hot-02-more-comments',
          'post-topic-hot-03-newer',
          'post-topic-hot-04-tie-a',
          'post-topic-hot-04-tie-b',
        ],
      );
      const expectedPage2Ids = [
        `post-topic-bulk-${String(bulkCount - 2).padStart(2, '0')}`,
        `post-topic-bulk-${String(bulkCount - 1).padStart(2, '0')}`,
        `post-topic-bulk-${String(bulkCount).padStart(2, '0')}`,
      ];
      assert.deepEqual(
        hotPage2.rows.map((row) => row.id),
        expectedPage2Ids,
      );

      assert.equal(latestPage1.rows.length, FEED_PAGE_SIZE);
      assert.equal(latestPage2.rows.length, 3);
      assert.deepEqual(
        latestPage1.rows.slice(0, 5).map((row) => row.id),
        [
          'post-topic-hot-03-newer',
          'post-topic-hot-04-tie-a',
          'post-topic-hot-04-tie-b',
          'post-topic-hot-01',
          'post-topic-hot-02-more-comments',
        ],
      );
      assert.deepEqual(
        latestPage2.rows.map((row) => row.id),
        expectedPage2Ids,
      );

      // Verify SSR HTML order and exclusions for hot page 1
      let prevIdx = -1;
      for (const id of [
        'post-topic-hot-01',
        'post-topic-hot-02-more-comments',
        'post-topic-hot-03-newer',
        'post-topic-hot-04-tie-a',
        'post-topic-hot-04-tie-b',
      ]) {
        const idx = hotPage1.doc.fallbackHtml.indexOf(`/posts/${id}`);
        assert.ok(idx > prevIdx, `expected /posts/${id} in order in hot HTML`);
        prevIdx = idx;
      }
      for (const excludedId of [
        'post-topic-unlisted',
        'post-topic-suspended',
        'post-topic-noindex',
        'post-topic-hidden',
        'post-noise-001',
      ]) {
        assert.equal(
          hotPage1.doc.fallbackHtml.includes(`/posts/${excludedId}`),
          false,
          `excluded post ${excludedId} must not appear in topic HTML`,
        );
      }
    } finally {
      memDb.close();
    }
  });

  it('returns 404 SEO document when a topic has no public indexable posts', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const ts = '2026-07-15T00:00:00.000Z';
      memDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
           VALUES ('u-only-hidden', 'only-hidden@example.com', '隐藏用户', 'seed-oh', 'active', 1, 0, 0, ?, ?)`,
        )
        .run(ts, ts);
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES ('post-only-hidden', 'u-only-hidden', '不可索引话题帖', '["空话题"]', 'public', 10, 0, ?, ?)`,
        )
        .run(ts, ts);
      memDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES ('post-only-hidden', '空话题', ?)`,
        )
        .run(ts);

      const hotAdapter = createRealSqliteD1Adapter(memDb);
      const hotDoc = await buildTopicSeoDocument(
        hotAdapter.db,
        'https://dev.example.com',
        '空话题',
        new URLSearchParams('sort=hot'),
        { visitorMode: 'crawler' },
      );
      assert.equal(hotDoc.status, 404);

      const latestAdapter = createRealSqliteD1Adapter(memDb);
      const latestDoc = await buildTopicSeoDocument(
        latestAdapter.db,
        'https://dev.example.com',
        '空话题',
        new URLSearchParams(),
        { visitorMode: 'crawler' },
      );
      assert.equal(latestDoc.status, 404);
    } finally {
      memDb.close();
    }
  });
});

describe('Edge SEO unified content protection projection', () => {
  it('masks post detail SSR, JSON-LD, crawler fallbackHtml, and downgrades robots while preserving noindex priority', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const origin = 'https://dev.example.com';
      const ts1 = '2026-08-01T10:00:00.000Z';
      const ts2 = '2026-08-01T11:00:00.000Z';
      const ts3 = '2026-08-01T12:00:00.000Z';

      memDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
           VALUES
             ('u-cp-pub', 'cp-pub@example.com', '公开作者', 'seed-1', 'active', 0, 0, 0, ?, ?),
             ('u-cp-noindex', 'cp-ni@example.com', '隐私作者', 'seed-2', 'active', 1, 0, 0, ?, ?)`,
        )
        .run(ts1, ts1, ts1, ts1);

      // 1. Content-warning public post with sensitive image & citation
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, 'u-cp-pub', ?, ?, ?, '["剧透讨论"]', '最终季剧透', '[]', 1, 'public', 5, 0, ?, ?)`,
        )
        .run(
          'post-cp-cw',
          '绝密剧情正文：主角其实一直在梦里。\n\n参考出处：https://spoiler.example.com/secret',
          'https://cdn.example.com/spoiler-img.jpg',
          JSON.stringify([
            {
              url: 'https://cdn.example.com/spoiler-img.jpg',
              alt: '敏感剧透图',
            },
          ]),
          ts2,
          ts2,
        );

      // 2. Self-labeled post
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, 'u-cp-pub', ?, ?, '[]', '["剧透讨论"]', '', '["spoiler","graphic_media"]', 0, 'public', 3, 0, ?, ?)`,
        )
        .run(
          'post-cp-labels',
          '自标注原始正文内容不应泄露',
          'https://cdn.example.com/graphic.jpg',
          ts2,
          ts2,
        );

      // 3. is_sensitive only post
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, content_warning, self_labels_json, is_sensitive, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, 'u-cp-pub', ?, ?, '[]', '["剧透讨论"]', '', '[]', 1, 'public', 2, 0, ?, ?)`,
        )
        .run(
          'post-cp-sensitive',
          '仅标记敏感的原始正文不应泄露',
          'https://cdn.example.com/sensitive.jpg',
          ts2,
          ts2,
        );

      // 4. Unlisted protected post & author_noindex protected post
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, tags_json, content_warning, is_sensitive, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES
             ('post-cp-unlisted', 'u-cp-pub', '未公开敏感正文', '[]', '敏感警告', 1, 'unlisted', 0, 0, ?, ?),
             ('post-cp-author-ni', 'u-cp-noindex', '作者禁止索引敏感正文', '[]', '敏感警告', 1, 'public', 0, 0, ?, ?)`,
        )
        .run(ts2, ts2, ts2, ts2);

      // 5. Normal public post quoting the CW post & sharing tag with protected posts
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, images_json, tags_json, quoted_post_id, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES (?, 'u-cp-pub', ?, ?, ?, '["剧透讨论"]', 'post-cp-cw', 'public', 10, 0, ?, ?)`,
        )
        .run(
          'post-cp-normal',
          '这是一条普通公开讨论帖，引用了受保护原帖。',
          'https://cdn.example.com/safe-cover.jpg',
          JSON.stringify([
            { url: 'https://cdn.example.com/safe-cover.jpg', alt: '正常配图' },
          ]),
          ts3,
          ts3,
        );

      for (const pid of [
        'post-cp-cw',
        'post-cp-labels',
        'post-cp-sensitive',
        'post-cp-normal',
      ]) {
        memDb
          .prepare(
            `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES (?, '剧透讨论', ?)`,
          )
          .run(pid, ts3);
      }

      const adapter = createRealSqliteD1Adapter(memDb);

      // Check CW post
      const cwDoc = await buildPostSeoDocument(
        adapter.db,
        origin,
        'post-cp-cw',
        {
          visitorMode: 'crawler',
        },
      );
      assert.equal(cwDoc.status, 200);
      assert.equal(cwDoc.title, '内容警告：最终季剧透 - 公开作者 | dev社区');
      assert.equal(cwDoc.description, '内容警告：最终季剧透');
      assert.equal(cwDoc.robots, PROTECTED_MEDIA_INDEX_ROBOTS);
      assert.equal(cwDoc.ogImage, `${origin}${DEFAULT_OG_IMAGE_PATH}`);
      assert.equal(cwDoc.twitterCard, 'summary');
      assert.equal(cwDoc.jsonLd?.isFamilyFriendly, false);
      assert.equal(cwDoc.jsonLd?.headline, '内容警告：最终季剧透');
      assert.equal(cwDoc.jsonLd?.text, '内容警告：最终季剧透');
      assert.equal('image' in (cwDoc.jsonLd ?? {}), false);
      assert.equal('citation' in (cwDoc.jsonLd ?? {}), false);
      assert.ok(
        cwDoc.fallbackHtml.includes(
          '<details><summary>内容警告：最终季剧透</summary>',
        ),
      );
      assert.ok(cwDoc.fallbackHtml.includes('</details>'));

      const cwHead = buildHeadTagsHtml(cwDoc);
      assert.ok(
        cwHead.includes(
          `<meta name="robots" content="${PROTECTED_MEDIA_INDEX_ROBOTS}" />`,
        ),
      );
      assert.equal(cwHead.includes('绝密剧情正文'), false);
      assert.equal(cwHead.includes('spoiler-img.jpg'), false);

      const cwRewritten = applySeoRewriter(
        new Response(
          '<html><head><title>App</title></head><body><div id="root"></div></body></html>',
        ),
        cwDoc,
        'HEAD',
      );
      assert.equal(
        cwRewritten.headers.get('X-Robots-Tag'),
        PROTECTED_MEDIA_INDEX_ROBOTS,
      );

      // Check self-labeled post
      const labelDoc = await buildPostSeoDocument(
        adapter.db,
        origin,
        'post-cp-labels',
        { visitorMode: 'crawler' },
      );
      assert.equal(
        labelDoc.title,
        '内容提示：剧透内容、血腥 / 暴力画面 - 公开作者 | dev社区',
      );
      assert.equal(labelDoc.description, '内容提示：剧透内容、血腥 / 暴力画面');
      assert.equal(labelDoc.robots, PROTECTED_MEDIA_INDEX_ROBOTS);
      assert.equal(labelDoc.jsonLd?.isFamilyFriendly, false);
      assert.equal(labelDoc.ogImage, `${origin}${DEFAULT_OG_IMAGE_PATH}`);

      // Check is_sensitive only post
      const sensDoc = await buildPostSeoDocument(
        adapter.db,
        origin,
        'post-cp-sensitive',
        { visitorMode: 'crawler' },
      );
      assert.equal(sensDoc.title, '内容提示：敏感内容 - 公开作者 | dev社区');
      assert.equal(sensDoc.description, '内容提示：敏感内容');
      assert.equal(sensDoc.robots, PROTECTED_MEDIA_INDEX_ROBOTS);
      assert.equal(sensDoc.jsonLd?.isFamilyFriendly, false);
      assert.equal(sensDoc.ogImage, `${origin}${DEFAULT_OG_IMAGE_PATH}`);

      // Check unlisted & author_noindex priority over max-image-preview:none
      const unlistedDoc = await buildPostSeoDocument(
        adapter.db,
        origin,
        'post-cp-unlisted',
        { visitorMode: 'crawler' },
      );
      assert.equal(unlistedDoc.robots, 'noindex, nofollow');
      assert.equal(unlistedDoc.cacheControl, 'private, no-store');

      const authorNiDoc = await buildPostSeoDocument(
        adapter.db,
        origin,
        'post-cp-author-ni',
        { visitorMode: 'crawler' },
      );
      assert.equal(authorNiDoc.robots, 'noindex, nofollow');
      assert.equal(authorNiDoc.cacheControl, 'private, no-store');

      // Check normal public post quoting protected post & related protected posts
      const normalDoc = await buildPostSeoDocument(
        adapter.db,
        origin,
        'post-cp-normal',
        { visitorMode: 'crawler' },
      );
      assert.equal(normalDoc.robots, undefined);
      assert.equal(normalDoc.ogImage, 'https://cdn.example.com/safe-cover.jpg');
      assert.equal(normalDoc.twitterCard, 'summary_large_image');
      assert.equal('isFamilyFriendly' in (normalDoc.jsonLd ?? {}), false);
      const sharedContent = normalDoc.jsonLd?.sharedContent as
        | Record<string, unknown>
        | undefined;
      assert.equal(sharedContent?.isFamilyFriendly, false);
      assert.equal(sharedContent?.headline, '内容警告：最终季剧透');
      assert.equal(sharedContent?.text, '内容警告：最终季剧透');
      assert.equal(normalDoc.fallbackHtml.includes('绝密剧情正文'), false);
      assert.equal(
        normalDoc.fallbackHtml.includes('自标注原始正文内容不应泄露'),
        false,
      );
      assert.equal(
        normalDoc.fallbackHtml.includes('仅标记敏感的原始正文不应泄露'),
        false,
      );
      assert.ok(normalDoc.fallbackHtml.includes('内容警告：最终季剧透'));
    } finally {
      memDb.close();
    }
  });

  it('skips protected post images in findFirstPublicOgImage and masks protected posts on home, topic, user, and curated list pages', async () => {
    const memDb = await openFullMigratedEdgeSeoMemoryDb();
    try {
      const origin = 'https://dev.example.com';
      const tsOld = '2099-08-02T10:00:00.000Z';
      const tsNew = '2099-08-02T12:00:00.000Z';

      memDb
        .prepare(
          `INSERT INTO users (id, email, nickname, avatar_seed, status, noindex, hide_from_logged_out, is_bot, created_at, updated_at)
           VALUES ('u-agg', 'agg@example.com', '聚合作者', 'seed-agg', 'active', 0, 0, 0, ?, ?)`,
        )
        .run(tsOld, tsOld);

      // Newer post is sensitive with image; older post is normal public with safe image
      memDb
        .prepare(
          `INSERT INTO posts (id, author_id, content, image_url, tags_json, content_warning, is_sensitive, visibility, likes_count, comments_count, created_at, updated_at)
           VALUES
             ('p-agg-sens', 'u-agg', '敏感聚合正文不应泄露', 'https://cdn.example.com/nsfw-latest.jpg', '["聚合话题"]', '', 1, 'public', 1, 0, ?, ?),
             ('p-agg-safe', 'u-agg', '普通公开聚合正文正常展示', 'https://cdn.example.com/safe-older.jpg', '["聚合话题"]', '', 0, 'public', 1, 0, ?, ?)`,
        )
        .run(tsNew, tsNew, tsOld, tsOld);

      memDb
        .prepare(
          `INSERT INTO post_tags (post_id, tag, post_created_at) VALUES
             ('p-agg-sens', '聚合话题', ?),
             ('p-agg-safe', '聚合话题', ?)`,
        )
        .run(tsNew, tsOld);

      memDb
        .prepare(
          `INSERT INTO user_lists (id, owner_id, name, description, visibility, created_at, updated_at)
           VALUES ('list-agg', 'u-agg', '精选列表', '测试策展列表', 'public', ?, ?)`,
        )
        .run(tsOld, tsOld);
      memDb
        .prepare(
          `INSERT INTO user_list_members (list_id, member_user_id, added_at)
           VALUES ('list-agg', 'u-agg', ?)`,
        )
        .run(tsOld);

      const adapter = createRealSqliteD1Adapter(memDb);

      // Home (crawler & browser)
      const homeCrawler = await buildHomeSeoDocument(
        adapter.db,
        origin,
        undefined,
        {
          visitorMode: 'crawler',
        },
      );
      assert.equal(
        homeCrawler.ogImage,
        'https://cdn.example.com/safe-older.jpg',
      );
      assert.equal(
        homeCrawler.fallbackHtml.includes('敏感聚合正文不应泄露'),
        false,
      );
      assert.ok(homeCrawler.fallbackHtml.includes('内容提示：敏感内容'));
      assert.ok(homeCrawler.fallbackHtml.includes('普通公开聚合正文正常展示'));

      const homeBrowser = await buildHomeSeoDocument(
        adapter.db,
        origin,
        undefined,
        {
          visitorMode: 'browser',
        },
      );
      assert.equal(
        homeBrowser.ogImage,
        'https://cdn.example.com/safe-older.jpg',
      );

      // Topic page
      const topicDoc = await buildTopicSeoDocument(
        adapter.db,
        origin,
        '聚合话题',
        undefined,
        { visitorMode: 'crawler' },
      );
      assert.equal(topicDoc.ogImage, 'https://cdn.example.com/safe-older.jpg');
      assert.equal(
        topicDoc.description.includes('敏感聚合正文不应泄露'),
        false,
      );
      assert.ok(topicDoc.description.includes('内容提示：敏感内容'));
      assert.equal(
        topicDoc.fallbackHtml.includes('敏感聚合正文不应泄露'),
        false,
      );
      const topicItems = (
        topicDoc.jsonLd?.mainEntity as {
          itemListElement?: Array<{ name?: string }>;
        }
      )?.itemListElement;
      assert.equal(topicItems?.[0]?.name, '内容提示：敏感内容');
      assert.equal(topicItems?.[1]?.name, '普通公开聚合正文正常展示');

      // User profile page
      const userDoc = await buildUserSeoDocument(adapter.db, origin, 'u-agg', {
        visitorMode: 'crawler',
      });
      assert.equal(
        userDoc.fallbackHtml.includes('敏感聚合正文不应泄露'),
        false,
      );
      assert.ok(userDoc.fallbackHtml.includes('内容提示：敏感内容'));
      assert.ok(userDoc.fallbackHtml.includes('普通公开聚合正文正常展示'));

      // Curated list page
      const listDoc = await buildCuratedListSeoDocument(
        adapter.db,
        origin,
        'list-agg',
        { visitorMode: 'crawler' },
      );
      assert.equal(
        listDoc.fallbackHtml.includes('敏感聚合正文不应泄露'),
        false,
      );
      assert.ok(listDoc.fallbackHtml.includes('内容提示：敏感内容'));
      assert.ok(listDoc.fallbackHtml.includes('普通公开聚合正文正常展示'));
    } finally {
      memDb.close();
    }
  });
});
