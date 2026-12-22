import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildHeadTagsHtml,
  classifySeoRoute,
  escapeHtml,
  extractPostHeadline,
  resolvePublicImageUrl,
  serializeJsonLd,
} from '../src/lib/edge-seo';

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
});
