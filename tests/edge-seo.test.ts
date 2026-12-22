import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import {
  buildHeadTagsHtml,
  buildTopicSeoDocument,
  classifySeoRoute,
  escapeHtml,
  extractPostHeadline,
  renderTagsHtml,
  resolvePublicImageUrl,
  serializeJsonLd,
} from '../src/lib/edge-seo';

function createTopicMockD1(options: {
  siteName?: string;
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
    tags_json: string;
    likes_count: number;
    comments_count: number;
    created_at: string;
    author_nickname: string;
  }>;
}): { db: D1Database; batchCalls: () => number; queries: string[] } {
  let batchCount = 0;
  const queries: string[] = [];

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
        } else if (sql.includes('FROM topic_stats')) {
          results = options.topicStats ?? [];
        } else if (sql.includes('FROM post_tags')) {
          results = options.posts ?? [];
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
    assert.equal(doc.twitterCard, 'summary');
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
});
