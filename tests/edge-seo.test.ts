import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import {
  buildHeadTagsHtml,
  buildHomeSeoDocument,
  buildHomeSeoUrl,
  classifySeoRoute,
  escapeHtml,
  extractPostHeadline,
  HOME_SEO_PAGE_SIZE,
  parseHomeSeoQuery,
  resolvePublicImageUrl,
  serializeJsonLd,
} from '../src/lib/edge-seo';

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
    tags_json: string;
    likes_count: number;
    comments_count: number;
    created_at: string;
    author_nickname: string;
  }>;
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
        _record: record,
      };
      return stmt;
    },
    async batch(batchStmts: Array<{ _record: RecordedStatement }>) {
      batchCalls += 1;
      for (const s of batchStmts) {
        statements.push(s._record);
      }
      return [
        {
          results: options.siteName ? [{ site_name: options.siteName }] : [],
        },
        {
          results: [{ cnt: options.totalPosts }],
        },
        {
          results: options.posts,
        },
      ];
    },
  } as unknown as D1Database;

  return { db, statements, getBatchCalls: () => batchCalls };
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
    assert.equal(
      extractPostHeadline('边缘 SEO 实战总结。后面还有很多详细内容'),
      '边缘 SEO 实战总结',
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

  it('builds canonical home SEO URLs omitting default sort=latest and page=1', () => {
    assert.equal(
      buildHomeSeoUrl('https://dev.example.com', 'latest', 1),
      'https://dev.example.com/',
    );
    assert.equal(
      buildHomeSeoUrl('https://dev.example.com/', 'latest', 1),
      'https://dev.example.com/',
    );
    assert.equal(
      buildHomeSeoUrl('https://dev.example.com', 'hot', 1),
      'https://dev.example.com/?sort=hot',
    );
    assert.equal(
      buildHomeSeoUrl('https://dev.example.com', 'latest', 2),
      'https://dev.example.com/?page=2',
    );
    assert.equal(
      buildHomeSeoUrl('https://dev.example.com', 'hot', 2),
      'https://dev.example.com/?sort=hot&page=2',
    );
  });

  it('builds home SEO document for /?sort=hot with hot ordering and next link', async () => {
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
      totalPosts: 25,
      posts: [samplePost],
    });

    const doc = await buildHomeSeoDocument(
      mock.db,
      'https://dev.example.com',
      new URLSearchParams('sort=hot'),
    );

    assert.equal(mock.getBatchCalls(), 1);
    assert.equal(mock.statements.length, 3);
    assert.equal(
      mock.statements[2].sql.includes(
        'ORDER BY p.likes_count DESC, p.comments_count DESC, p.created_at DESC',
      ),
      true,
    );
    assert.deepEqual(mock.statements[2].params, [HOME_SEO_PAGE_SIZE, 0]);
    assert.equal(doc.title, '最热动态 - dev社区');
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/?sort=hot');
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, 'https://dev.example.com/?sort=hot&page=2');
    assert.equal(doc.robots, undefined);
    assert.equal(doc.fallbackHtml.includes('<a href="/">最新</a>'), true);
    assert.equal(
      doc.fallbackHtml.includes(
        '<a href="/?sort=hot" aria-current="page">最热</a>',
      ),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('<nav aria-label="分页导航"'), true);
    assert.equal(
      doc.fallbackHtml.includes(
        '<a href="/?sort=hot&amp;page=2" rel="next">下一页</a>',
      ),
      true,
    );
  });

  it('builds home SEO document for /?page=2 with offset, prev, and next links', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 30,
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

  it('builds home SEO document for /?sort=hot&page=2 on last page', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 20,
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
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/?sort=hot&page=2');
    assert.equal(doc.prevUrl, 'https://dev.example.com/?sort=hot');
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.robots, undefined);
    assert.equal(
      doc.fallbackHtml.includes('<a href="/?sort=hot" rel="prev">上一页</a>'),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('rel="next"'), false);
  });

  it('falls back to latest page 1 for invalid sort and page query params', async () => {
    for (const query of ['sort=invalid&page=0', 'sort=following&page=abc']) {
      const mock = createMockHomeDb({
        siteName: 'dev社区',
        totalPosts: 5,
        posts: [],
      });
      const doc = await buildHomeSeoDocument(
        mock.db,
        'https://dev.example.com',
        new URLSearchParams(query),
      );
      assert.deepEqual(mock.statements[2].params, [HOME_SEO_PAGE_SIZE, 0]);
      assert.equal(doc.title, 'dev社区');
      assert.equal(doc.canonicalUrl, 'https://dev.example.com/');
      assert.equal(doc.prevUrl, undefined);
      assert.equal(doc.nextUrl, undefined);
      assert.equal(doc.robots, undefined);
    }
  });

  it('returns empty list with noindex, follow and recovery links for out-of-range page', async () => {
    const mock = createMockHomeDb({
      siteName: 'dev社区',
      totalPosts: 20,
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
    assert.equal(doc.canonicalUrl, 'https://dev.example.com/?page=999');
    assert.equal(doc.prevUrl, undefined);
    assert.equal(doc.nextUrl, undefined);
    assert.equal(doc.robots, 'noindex, follow');
    assert.equal(doc.fallbackHtml.includes('<ul'), false);
    assert.equal(doc.fallbackHtml.includes('当前页码超出范围'), true);
    assert.equal(doc.fallbackHtml.includes('<nav aria-label="分页导航"'), true);
    assert.equal(
      doc.fallbackHtml.includes('<a href="/?page=2">返回第 2 页</a>'),
      true,
    );
    assert.equal(doc.fallbackHtml.includes('<a href="/">返回首页</a>'), true);
  });
});
