import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostCard } from '@/components/PostCard';
import { PostComposer } from '@/components/PostComposer';
import { ToastProvider } from '@/components/ui/toast-context';
import type { PostItem } from '@/lib/api';

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-a11y-1',
    content: '这是一条包含 #无障碍 与 @测试作者 的动态正文',
    imageUrl: '',
    images: [],
    tags: ['无障碍'],
    mentions: [
      {
        userId: 'user-mention-1',
        nickname: '测试作者',
        isOfficial: false,
      },
    ],
    author: {
      id: 'author-a11y-1',
      nickname: '动态作者',
      avatarSeed: 'seed-author-a11y',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-28T08:00:00.000Z',
    updatedAt: '2026-12-28T08:00:00.000Z',
    editedAt: '2026-12-28T08:15:00.000Z',
    likesCount: 3,
    commentsCount: 2,
    bookmarksCount: 4,
    repostsCount: 1,
    quotesCount: 0,
    sharesCount: 2,
    viewsCount: 128,
    likedByMe: false,
    bookmarkedByMe: false,
    repostedByMe: false,
    visibility: 'public',
    replyPolicy: 'everyone',
    ...overrides,
  };
}

describe('PostCard accessibility semantics & stretched link model', () => {
  it('omits role="button" and tabIndex on <article>, uses stretched timestamp <a>, and removes role="status" from static view count', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makePost({
          bookmarkedByMe: false,
          images: [{ url: 'https://example.com/photo.jpg', alt: '示例图' }],
        }),
        onOpen: () => {},
        onToggleLike: () => {},
        onToggleBookmark: () => {},
        onOpenAuthor: () => {},
        onViewHistory: () => {},
      }),
    );

    const articleOpenTag = html.match(/<article\b[^>]*>/)?.[0] ?? '';
    assert.ok(articleOpenTag.includes('data-post-id="post-a11y-1"'));
    assert.equal(
      /role="button"/.test(articleOpenTag),
      false,
      '<article> must not have role="button"',
    );
    assert.equal(
      /tabindex=/i.test(articleOpenTag),
      false,
      '<article> must not have tabIndex',
    );

    // Stretched primary link on timestamp <a>
    const primaryLinkTag =
      html.match(/<a\b[^>]*data-testid="post-card-primary-link"[^>]*>/)?.[0] ??
      '';
    assert.ok(primaryLinkTag.includes('href="/posts/post-a11y-1"'));
    assert.ok(primaryLinkTag.includes('after:absolute'));
    assert.ok(primaryLinkTag.includes('after:inset-0'));

    // Static views count must not have role="status" or aria-live
    const viewsSpan =
      html.match(
        /<span\b[^>]*title="浏览数"[^>]*>[\s\S]*?<\/span><\/span>/,
      )?.[0] ?? '';
    assert.ok(viewsSpan.length > 0, 'views count span should be rendered');
    assert.ok(viewsSpan.includes('sr-only">浏览 </span>'));
    assert.ok(viewsSpan.includes('>128<'));
    assert.equal(
      /role="status"/.test(viewsSpan),
      false,
      'static views count must not declare role="status"',
    );
    assert.equal(
      /aria-live=/.test(viewsSpan),
      false,
      'static views count must not declare aria-live',
    );

    // Bookmark button exposes aria-pressed="false" when not bookmarked
    const bookmarkBtn =
      html.match(/<button\b[^>]*aria-label="收藏"[^>]*>/)?.[0] ?? '';
    assert.ok(bookmarkBtn.includes('aria-pressed="false"'));

    // Inner interactive controls sit above stretched link (z-[1])
    const editedBtn =
      html.match(
        /<button\b[^>]*data-testid="post-card-edited-badge"[^>]*>/,
      )?.[0] ?? '';
    assert.ok(editedBtn.includes('z-[1]'));

    const shareBtn =
      html.match(/<button\b[^>]*aria-label="分享"[^>]*>/)?.[0] ?? '';
    assert.ok(shareBtn.includes('z-[1]'));
  });

  it('renders bookmark button with aria-pressed="true" when bookmarkedByMe is true', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makePost({ bookmarkedByMe: true }),
        onOpen: () => {},
        onToggleLike: () => {},
        onToggleBookmark: () => {},
      }),
    );

    const bookmarkBtn =
      html.match(/<button\b[^>]*aria-label="取消收藏"[^>]*>/)?.[0] ?? '';
    assert.ok(bookmarkBtn.includes('aria-pressed="true"'));
  });

  it('keeps keyboard-focused visual indicator on <article> without role="button"', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostCard, {
        post: makePost(),
        isKeyboardFocused: true,
        onOpen: () => {},
        onToggleLike: () => {},
      }),
    );

    const articleOpenTag = html.match(/<article\b[^>]*>/)?.[0] ?? '';
    assert.ok(articleOpenTag.includes('data-keyboard-focused="true"'));
    assert.ok(articleOpenTag.includes('ring-2'));
    assert.equal(/role="button"/.test(articleOpenTag), false);
  });

  it('has no biome-ignore a11y suppressions remaining in PostCard.tsx', () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/PostCard.tsx'),
      'utf8',
    );
    assert.equal(source.includes('biome-ignore lint/a11y/'), false);
  });
});

describe('PostDetailView bookmark toggle semantics', () => {
  it('declares aria-pressed on the detail action bar bookmark button', () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), 'client/src/components/PostDetailView.tsx'),
      'utf8',
    );
    assert.match(
      source,
      /onClick=\{\(\) => handleToggleBookmark\(post\.id\)\}[\s\S]{0,160}aria-pressed=\{Boolean\(post\.bookmarkedByMe\)\}/,
    );
  });
});

describe('PostComposer mobile 44x44px primary toolbar touch targets', () => {
  it('renders min-h-[44px] min-w-[44px] touch targets for all 6 primary toolbar controls', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ToastProvider,
        null,
        React.createElement(PostComposer, {
          userId: 'user-composer-1',
          nickname: '创作者',
          avatarSeed: 'seed-composer-1',
          onCreated: () => {},
        }),
      ),
    );

    const buttonTestIds = [
      'composer-image-picker-button',
      'composer-poll-toggle-button',
      'composer-cw-toggle-button',
      'composer-add-thread-post-button',
      'composer-publish-settings-button',
    ];

    for (const testId of buttonTestIds) {
      const btnTag =
        html.match(
          new RegExp(`<button\\b[^>]*data-testid="${testId}"[^>]*>`),
        )?.[0] ?? '';
      assert.ok(btnTag.length > 0, `${testId} should be rendered`);
      assert.ok(
        btnTag.includes('min-h-[44px]') && btnTag.includes('min-w-[44px]'),
        `${testId} must declare min-h-[44px] min-w-[44px] for mobile touch target`,
      );
    }

    // Language wrapper around <select data-testid="composer-language-select">
    assert.match(
      html,
      /<div\b[^>]*min-h-\[44px\][^>]*min-w-\[44px\][^>]*>[\s\S]*?<select\b[^>]*data-testid="composer-language-select"/,
    );
  });
});
