import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import type { QuotedPostSummary } from '@/lib/api';

function makeQuotedPost(
  overrides: Partial<QuotedPostSummary> = {},
): QuotedPostSummary {
  return {
    id: 'quoted-cw-1',
    unavailable: false,
    content: '这是被引用动态的完整正文内容',
    imageUrl: 'https://example.com/sensitive-1.jpg',
    images: [
      {
        url: 'https://example.com/sensitive-1.jpg',
        alt: '敏感示例图 1',
      },
      {
        url: 'https://example.com/sensitive-2.jpg',
        alt: '敏感示例图 2',
      },
    ],
    tags: [],
    contentWarning: '',
    isSensitive: false,
    visibility: 'public',
    author: {
      id: 'author-quoted',
      nickname: '被引用作者',
      avatarSeed: 'seed-quoted',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-28T08:00:00.000Z',
    editedAt: null,
    ...overrides,
  };
}

function assertNoNestedButtonInsideAnchor(html: string, label: string) {
  const anchorRegex = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
  const anchors = html.match(anchorRegex) ?? [];
  assert.ok(anchors.length > 0, `${label}: expected at least one <a> element`);
  for (const anchorHtml of anchors) {
    assert.equal(
      /<button\b/i.test(anchorHtml),
      false,
      `${label}: <a> must never contain a nested <button>`,
    );
  }
}

describe('QuotedPostCard CW inline toggle', () => {
  it('renders quoted-post-cw-toggle with aria-expanded="false" by default when interactive', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ contentWarning: '剧透警告' }),
        interactive: true,
        alwaysExpandCw: false,
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.includes('data-testid="quoted-post-cw"'));
    assert.ok(html.includes('data-testid="quoted-post-cw-toggle"'));
    assert.ok(html.includes('aria-expanded="false"'));
    assert.ok(html.includes('aria-label="展开内容警告正文"'));
    assert.ok(html.includes('>展开<'));
    assert.equal(
      html.includes('这是被引用动态的完整正文内容'),
      false,
      'CW body should be collapsed by default',
    );
  });

  it('defaults to expanded with collapse button when alwaysExpandCw is true', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ contentWarning: '剧透警告' }),
        interactive: true,
        alwaysExpandCw: true,
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.includes('data-testid="quoted-post-cw-toggle"'));
    assert.ok(html.includes('aria-expanded="true"'));
    assert.ok(html.includes('aria-label="收起内容警告正文"'));
    assert.ok(html.includes('>收起<'));
    assert.ok(html.includes('这是被引用动态的完整正文内容'));
  });

  it('omits quoted-post-cw-toggle in non-interactive preview mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ contentWarning: '剧透警告' }),
        interactive: false,
        alwaysExpandCw: false,
      }),
    );

    assert.ok(html.includes('data-testid="quoted-post-preview"'));
    assert.ok(html.includes('data-testid="quoted-post-cw"'));
    assert.equal(
      html.includes('data-testid="quoted-post-cw-toggle"'),
      false,
      'preview mode must not render CW toggle button',
    );
  });
});

describe('QuotedPostCard sensitive blurred thumbnail overlay', () => {
  it('renders EyeOff overlay, sr-only description, and +N count badge when blurred', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ isSensitive: true }),
        interactive: true,
        mediaDisplayMode: 'hide_sensitive',
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.includes('data-sensitive-blurred="true"'));
    assert.ok(html.includes('data-testid="quoted-post-sensitive-overlay"'));
    assert.ok(html.includes('敏感媒体已模糊隐藏'));
    assert.ok(html.includes('pointer-events-none'));
    assert.ok(html.includes('data-testid="quoted-post-image-count"'));
    assert.ok(html.includes('+1'));
  });

  it('omits sensitive overlay when thumbnail is not blurred', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ isSensitive: true }),
        interactive: true,
        mediaDisplayMode: 'show_all',
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.includes('data-sensitive-blurred="false"'));
    assert.equal(
      html.includes('data-testid="quoted-post-sensitive-overlay"'),
      false,
    );
    assert.equal(html.includes('敏感媒体已模糊隐藏'), false);
  });
});

describe('QuotedPostCard stretched link semantics and no a>button nesting', () => {
  it('uses stretched link and avoids nesting buttons inside <a> in !canDetach mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({
          contentWarning: '剧透警告',
          filteredBy: [{ ruleId: 'rule-1', keyword: '剧透', action: 'warn' }],
        }),
        interactive: true,
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.startsWith('<div '));
    assert.ok(html.includes('data-testid="quoted-post-card"'));
    assert.ok(html.includes('data-testid="quoted-post-link"'));
    assert.ok(html.includes('href="/posts/quoted-cw-1"'));
    assert.ok(html.includes('after:absolute after:inset-0'));
    assert.ok(html.includes('data-testid="quoted-post-muted-word-toggle"'));
    assertNoNestedButtonInsideAnchor(html, '!canDetach mode');
  });

  it('uses stretched link and avoids nesting buttons inside <a> in canDetach mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(QuotedPostCard, {
        quotedPost: makeQuotedPost({ contentWarning: '剧透警告' }),
        interactive: true,
        currentUserId: 'author-quoted',
        quotingPostId: 'quoting-post-1',
        quotingPostAuthorId: 'other-user',
        onDetachQuote: () => {},
        onOpenPost: () => {},
      }),
    );

    assert.ok(html.startsWith('<div '));
    assert.ok(html.includes('data-testid="quoted-post-card"'));
    assert.ok(html.includes('data-testid="quoted-post-link"'));
    assert.ok(html.includes('data-testid="detach-quote-trigger"'));
    assert.ok(html.includes('data-testid="quoted-post-cw-toggle"'));
    assert.ok(html.includes('after:absolute after:inset-0'));
    assertNoNestedButtonInsideAnchor(html, 'canDetach mode');
  });
});
