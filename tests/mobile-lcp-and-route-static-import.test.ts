import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildModulePreloadTagsHtml,
  MAX_PUBLIC_ROUTE_MODULEPRELOADS,
  parsePublicRoutePreloadManifest,
  sanitizePublicRouteModulePreloads,
} from '@shared/public-route-preload';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FeedPostList,
  findFirstPriorityLcpPostIndex,
} from '@/components/FeedPostList';
import { PostImagesGrid } from '@/components/PostImagesGrid';
import type { PostItem } from '@/lib/api';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function extractImgTags(html: string): string[] {
  return html.match(/<img\b[^>]*>/gi) ?? [];
}

function makeFeedPost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: overrides.id ?? 'post-1',
    content: overrides.content ?? '测试动态内容',
    tags: overrides.tags ?? [],
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 1,
    bookmarksCount: 0,
    sharesCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    author: {
      id: 'user-1',
      nickname: '作者A',
      avatarSeed: 'author-a',
      avatarUrl: '',
      isOfficial: false,
    },
    createdAt: '2026-12-26T00:00:00.000Z',
    ...overrides,
  };
}

function renderFeedList(posts: PostItem[]): string {
  const noop = () => {};
  return renderToStaticMarkup(
    React.createElement(FeedPostList, {
      posts,
      currentUserId: null,
      total: posts.length,
      baseOffset: 0,
      hasMore: false,
      loadingMore: false,
      loadMoreError: null,
      nextPageHref: null,
      onLoadMore: noop,
      onOpen: noop,
      onToggleLike: noop,
      onToggleBookmark: noop,
      onToggleRepost: noop,
      onQuotePost: noop,
      onShareViaDm: noop,
      onPostShared: noop,
      onRequireAuth: () => true,
      onPollUpdated: noop,
      onToast: noop,
      onOpenAuthor: noop,
      onSelectTag: noop,
    }),
  );
}

describe('Mobile LCP image priority in PostImagesGrid', () => {
  it('sets eager loading and high fetchPriority only on the first image of a priority card', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/1.webp', alt: '首图' },
          { url: 'https://cdn.example.com/2.webp', alt: '次图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
        isPriorityLcp: true,
      }),
    );

    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/i);
    assert.match(imgs[1], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[1], /\bfetchpriority=/i);
  });

  it('keeps non-priority feed cards lazy-loaded without fetchPriority', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          {
            url: 'https://cdn.example.com/non-priority.webp',
            alt: '普通卡片图',
          },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
      }),
    );

    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 1);
    assert.match(imgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[0], /\bfetchpriority=/i);
  });

  it('keeps blurred sensitive images lazy-loaded even on priority card or detail view', () => {
    const cardHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/sensitive-1.webp', alt: '敏感图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
        isPriorityLcp: true,
        isSensitive: true,
      }),
    );
    const cardImgs = extractImgTags(cardHtml);
    assert.equal(cardImgs.length, 1);
    assert.match(cardImgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(cardImgs[0], /\bfetchpriority=/i);

    const detailHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          {
            url: 'https://cdn.example.com/sensitive-2.webp',
            alt: '详情敏感图',
          },
        ],
        fallbackAlt: '动态配图',
        variant: 'detail',
        isSensitive: true,
      }),
    );
    const detailImgs = extractImgTags(detailHtml);
    assert.equal(detailImgs.length, 1);
    assert.match(detailImgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(detailImgs[0], /\bfetchpriority=/i);
  });

  it('preserves eager + high fetchPriority on the first non-blurred detail image', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/detail-1.webp', alt: '详情首图' },
          { url: 'https://cdn.example.com/detail-2.webp', alt: '详情次图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'detail',
      }),
    );

    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/i);
    assert.match(imgs[1], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[1], /\bfetchpriority=/i);
  });
});

describe('FeedPostList dynamic LCP priority, App.tsx lazy routing, and public route preload helpers', () => {
  it('promotes the first image of posts[1] when posts[0] is text-only and keeps remaining images lazy', () => {
    const posts: PostItem[] = [
      makeFeedPost({
        id: 'post-text-pinned',
        content: '纯文本置顶公告',
        isPinned: true,
      }),
      makeFeedPost({
        id: 'post-first-image',
        content: '第一条带图动态',
        images: [
          { url: 'https://cdn.example.com/lcp-1.webp', alt: '首屏首图' },
          { url: 'https://cdn.example.com/lcp-2.webp', alt: '首屏次图' },
        ],
      }),
      makeFeedPost({
        id: 'post-second-image',
        content: '第二条带图动态',
        images: [
          { url: 'https://cdn.example.com/later-1.webp', alt: '后续配图' },
        ],
      }),
    ];

    assert.equal(findFirstPriorityLcpPostIndex(posts), 1);

    const html = renderFeedList(posts);
    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 3);
    assert.match(imgs[0], /src="https:\/\/cdn\.example\.com\/lcp-1\.webp"/);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/i);
    assert.match(imgs[1], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[1], /\bfetchpriority=/i);
    assert.match(imgs[2], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[2], /\bfetchpriority=/i);
  });

  it('skips poll posts and sensitive blurred image posts when selecting the priority LCP post', () => {
    const posts: PostItem[] = [
      makeFeedPost({
        id: 'post-poll',
        content: '投票动态',
        imageUrl: 'https://cdn.example.com/ignored-poll-image.webp',
        poll: {
          id: 'poll-1',
          multiple: false,
          expiresAt: '2026-12-31T00:00:00.000Z',
          expired: false,
          votesCount: 0,
          votersCount: 0,
          voted: false,
          ownOptionIds: [],
          options: [
            { id: 'opt-1', position: 0, label: 'Vite', votesCount: 0 },
            { id: 'opt-2', position: 1, label: 'Rollup', votesCount: 0 },
          ],
        },
      }),
      makeFeedPost({
        id: 'post-sensitive',
        content: '敏感模糊图动态',
        isSensitive: true,
        images: [
          { url: 'https://cdn.example.com/sensitive.webp', alt: '敏感图' },
        ],
      }),
      makeFeedPost({
        id: 'post-visible-image',
        content: '首条非敏感可见图动态',
        images: [
          { url: 'https://cdn.example.com/visible-lcp.webp', alt: '可见首图' },
        ],
      }),
    ];

    assert.equal(findFirstPriorityLcpPostIndex(posts), 2);

    const html = renderFeedList(posts);
    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(imgs[0], /src="https:\/\/cdn\.example\.com\/sensitive\.webp"/);
    assert.match(imgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[0], /\bfetchpriority=/i);
    assert.match(
      imgs[1],
      /src="https:\/\/cdn\.example\.com\/visible-lcp\.webp"/,
    );
    assert.match(imgs[1], /\bloading="eager"/);
    assert.match(imgs[1], /\bfetchpriority="high"/i);
  });

  it('wires dynamic firstImagePostIndex from FeedPostList through PostCard to PostImagesGrid', () => {
    const feedPostListSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'components', 'FeedPostList.tsx'),
      'utf8',
    );
    const postCardSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'components', 'PostCard.tsx'),
      'utf8',
    );

    assert.match(
      feedPostListSrc,
      /isPriorityLcp=\{index === firstImagePostIndex\}/,
    );
    assert.match(postCardSrc, /\bisPriorityLcp\?:\s*boolean/);
    assert.match(
      postCardSrc,
      /<PostImagesGrid[\s\S]*?isPriorityLcp=\{isPriorityLcp\}/,
    );
  });

  it('keeps CommunityPage, AdminPage, and SettingsPage lazy-loaded in App.tsx with eager public-route prefetch', () => {
    const appSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'App.tsx'),
      'utf8',
    );

    assert.doesNotMatch(
      appSrc,
      /import\s*\{\s*CommunityPage\s*\}\s*from\s*['"]@\/pages\/CommunityPage['"]/,
    );
    assert.match(
      appSrc,
      /const\s+CommunityPage\s*=\s*React\.lazy\(loadCommunityPage\)/,
    );
    assert.match(
      appSrc,
      /!isAdminPath\(window\.location\.pathname\)\s*&&\s*!isSettingsPath\(window\.location\.pathname\)[\s\S]*?loadCommunityPage\(\)/,
    );
    assert.match(
      appSrc,
      /const\s+AdminPage\s*=\s*React\.lazy\([\s\S]*?import\(['"]@\/pages\/AdminPage['"]\)/,
    );
    assert.match(
      appSrc,
      /const\s+SettingsPage\s*=\s*React\.lazy\([\s\S]*?import\(['"]@\/pages\/SettingsPage['"]\)/,
    );
  });

  it('sanitizes public route modulepreload manifest entries with whitelist, deduplication, and count limit', () => {
    const rawManifest = {
      community: [
        '/assets/CommunityPage-abc123.js',
        '/assets/utils-123.js',
        '/assets/utils-123.js',
        'https://evil.example.com/assets/x.js',
        '/assets/../escape.js',
        '/assets/style.css',
        '/assets/chunk.js?foo=bar',
      ],
    };

    const parsed = parsePublicRoutePreloadManifest(rawManifest);
    assert.deepEqual(parsed, [
      '/assets/CommunityPage-abc123.js',
      '/assets/utils-123.js',
    ]);
    assert.equal(parsePublicRoutePreloadManifest(null), null);
    assert.equal(parsePublicRoutePreloadManifest({}), null);

    const overflow = Array.from(
      { length: MAX_PUBLIC_ROUTE_MODULEPRELOADS + 5 },
      (_, idx) => `/assets/chunk-${idx}.js`,
    );
    assert.equal(
      sanitizePublicRouteModulePreloads(overflow).length,
      MAX_PUBLIC_ROUTE_MODULEPRELOADS,
    );

    const html = buildModulePreloadTagsHtml(parsed ?? []);
    assert.match(
      html,
      /<link rel="modulepreload" crossorigin href="\/assets\/CommunityPage-abc123\.js" \/>/,
    );
    assert.match(
      html,
      /<link rel="modulepreload" crossorigin href="\/assets\/utils-123\.js" \/>/,
    );
  });
});
