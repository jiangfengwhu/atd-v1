import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildModulePreloadTagsHtml,
  MAX_PUBLIC_ROUTE_MODULEPRELOADS,
  MIN_PUBLIC_ROUTE_PRELOAD_BYTES,
  parsePublicRoutePreloadManifest,
  sanitizePublicRouteModulePreloads,
  selectPublicRouteModulePreloadHrefs,
} from '@shared/public-route-preload';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FeedPostList,
  findFirstPriorityLcpPostIndex,
} from '@/components/FeedPostList';
import { PostImagesGrid } from '@/components/PostImagesGrid';
import type { PostItem } from '@/lib/api';
import {
  resetDisplayPreferencesStateForTests,
  syncActiveDisplayPreferencesUser,
} from '@/lib/displayPreferences';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function extractImgTags(html: string): string[] {
  return html.match(/<img\b[^>]*>/gi) ?? [];
}

function renderWithoutConsoleErrors(renderFn: () => string): {
  html: string;
  consoleErrors: string[];
} {
  const originalConsoleError = console.error;
  const consoleErrors: string[] = [];
  console.error = (...args: unknown[]) => {
    consoleErrors.push(args.map((arg) => String(arg)).join(' '));
  };
  try {
    return { html: renderFn(), consoleErrors };
  } finally {
    console.error = originalConsoleError;
  }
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

function renderFeedList(
  posts: PostItem[],
  options?: { hiddenPostIds?: ReadonlySet<string> },
): string {
  const noop = () => {};
  return renderToStaticMarkup(
    React.createElement(FeedPostList, {
      posts,
      currentUserId: null,
      hiddenPostIds: options?.hiddenPostIds,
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
  it('sets eager loading and high fetchpriority only on the first image of a priority card without React DOM warnings', () => {
    const { html, consoleErrors } = renderWithoutConsoleErrors(() =>
      renderToStaticMarkup(
        React.createElement(PostImagesGrid, {
          images: [
            { url: 'https://cdn.example.com/1.webp', alt: '首图' },
            { url: 'https://cdn.example.com/2.webp', alt: '次图' },
          ],
          fallbackAlt: '动态配图',
          variant: 'card',
          isPriorityLcp: true,
        }),
      ),
    );

    assert.deepEqual(consoleErrors, []);
    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/);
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

  it('renders priority LCP first images immediately with opacity-100 above the z-0 skeleton while keeping non-priority and blurred images opacity-0', () => {
    const priorityCardHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/lcp-first.webp', alt: '高优先首图' },
          { url: 'https://cdn.example.com/lcp-second.webp', alt: '次图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
        isPriorityLcp: true,
      }),
    );

    const skeletons =
      priorityCardHtml.match(
        /<div\b[^>]*data-testid="post-image-skeleton"[^>]*>/gi,
      ) ?? [];
    assert.equal(skeletons.length, 2);
    assert.match(skeletons[0], /\bz-0\b/);

    const cardImgs = extractImgTags(priorityCardHtml);
    assert.equal(cardImgs.length, 2);
    assert.match(cardImgs[0], /\brelative\b/);
    assert.match(cardImgs[0], /\bopacity-100\b/);
    assert.doesNotMatch(cardImgs[0], /\bopacity-0\b/);
    assert.match(cardImgs[1], /\bopacity-0\b/);
    assert.doesNotMatch(cardImgs[1], /\bopacity-100\b/);

    const detailHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/detail-first.webp', alt: '详情首图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'detail',
      }),
    );
    const detailImgs = extractImgTags(detailHtml);
    assert.equal(detailImgs.length, 1);
    assert.match(detailImgs[0], /\brelative\b/);
    assert.match(detailImgs[0], /\bopacity-100\b/);
    assert.doesNotMatch(detailImgs[0], /\bopacity-0\b/);

    const sensitiveHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/sensitive-lcp.webp', alt: '敏感图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
        isPriorityLcp: true,
        isSensitive: true,
      }),
    );
    const sensitiveImgs = extractImgTags(sensitiveHtml);
    assert.equal(sensitiveImgs.length, 1);
    assert.match(sensitiveImgs[0], /\bblur-2xl\b/);
    assert.match(sensitiveImgs[0], /\bopacity-0\b/);
    assert.doesNotMatch(sensitiveImgs[0], /\bopacity-100\b/);
  });

  it('uses React 18 compatible lowercase fetchpriority spread on ProfileView banner image without console warnings', () => {
    const profileViewSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'components', 'ProfileView.tsx'),
      'utf8',
    );

    assert.doesNotMatch(
      profileViewSrc,
      /\bfetchPriority\s*=/,
      'ProfileView.tsx must not pass camelCase fetchPriority under React 18',
    );
    assert.match(
      profileViewSrc,
      /data-testid="profile-banner"[\s\S]*?<img[\s\S]*?loading="eager"[\s\S]*?decoding="async"[\s\S]*?\{\.\.\.\(\{\s*fetchpriority:\s*'high'\s*\}\s*as\s*Record<string,\s*string>\)\}[\s\S]*?onError=\{\(\)\s*=>\s*setBannerLoadFailed\(true\)\}/,
    );

    const { html, consoleErrors } = renderWithoutConsoleErrors(() =>
      renderToStaticMarkup(
        React.createElement('img', {
          src: 'https://cdn.example.com/banner.webp',
          alt: '测试用户的主页封面',
          loading: 'eager',
          decoding: 'async',
          ...({ fetchpriority: 'high' } as Record<string, string>),
        }),
      ),
    );
    assert.deepEqual(consoleErrors, []);
    assert.match(html, /\bloading="eager"/);
    assert.match(html, /\bfetchpriority="high"/);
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

    const { html, consoleErrors } = renderWithoutConsoleErrors(() =>
      renderFeedList(posts),
    );
    assert.deepEqual(consoleErrors, []);
    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 3);
    assert.match(imgs[0], /src="https:\/\/cdn\.example\.com\/lcp-1\.webp"/);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/);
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

  it('skips content warning, self-label, muted-word, and hidden posts under default preferences', () => {
    resetDisplayPreferencesStateForTests();
    const posts: PostItem[] = [
      makeFeedPost({
        id: 'post-hidden',
        content: '用户隐藏的带图动态',
        images: [
          { url: 'https://cdn.example.com/hidden-img.webp', alt: '隐藏图' },
        ],
      }),
      makeFeedPost({
        id: 'post-cw',
        content: '带内容警告的图',
        contentWarning: '剧透预警',
        images: [{ url: 'https://cdn.example.com/cw-img.webp', alt: 'CW图' }],
      }),
      makeFeedPost({
        id: 'post-spoiler',
        content: '自标剧透动态',
        selfLabels: ['spoiler'],
        images: [
          { url: 'https://cdn.example.com/spoiler-img.webp', alt: '剧透图' },
        ],
      }),
      makeFeedPost({
        id: 'post-nudity',
        content: '自标裸露动态',
        selfLabels: ['nudity'],
        images: [
          { url: 'https://cdn.example.com/nudity-img.webp', alt: '裸露图' },
        ],
      }),
      makeFeedPost({
        id: 'post-muted-word',
        content: '命中屏蔽词动态',
        filteredBy: [{ ruleId: 'rule-1', keyword: '剧透', action: 'warn' }],
        images: [
          { url: 'https://cdn.example.com/muted-img.webp', alt: '屏蔽词图' },
        ],
      }),
      makeFeedPost({
        id: 'post-visible-target',
        content: '真正可见的首条图片动态',
        images: [
          {
            url: 'https://cdn.example.com/first-visible.webp',
            alt: '真正可见首图',
          },
        ],
      }),
      makeFeedPost({
        id: 'post-later-visible',
        content: '后续可见图片动态',
        images: [
          {
            url: 'https://cdn.example.com/second-visible.webp',
            alt: '后续可见图',
          },
        ],
      }),
    ];

    const hiddenPostIds = new Set(['post-hidden']);
    assert.equal(findFirstPriorityLcpPostIndex(posts, { hiddenPostIds }), 5);
    // Without hiddenPostIds (single-arg call), posts[0] is eligible while CW/self-label/muted posts are skipped
    assert.equal(findFirstPriorityLcpPostIndex(posts.slice(1)), 4);

    const html = renderFeedList(posts, { hiddenPostIds });
    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(
      imgs[0],
      /src="https:\/\/cdn\.example\.com\/first-visible\.webp"/,
    );
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/i);
    assert.match(
      imgs[1],
      /src="https:\/\/cdn\.example\.com\/second-visible\.webp"/,
    );
    assert.match(imgs[1], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[1], /\bfetchpriority=/i);
  });

  it('respects custom display preferences (alwaysExpandCw, labelPreferences, mediaDisplayMode) and keeps SSR output aligned', () => {
    try {
      // 1. alwaysExpandCw: true promotes plain CW post, but still skips post with selfLabels warn
      const cwPosts: PostItem[] = [
        makeFeedPost({
          id: 'post-cw-and-spoiler',
          content: '同时带 CW 与剧透标签',
          contentWarning: '含剧透',
          selfLabels: ['spoiler'],
          images: [
            {
              url: 'https://cdn.example.com/cw-spoiler.webp',
              alt: 'CW加剧透',
            },
          ],
        }),
        makeFeedPost({
          id: 'post-plain-cw',
          content: '仅带普通内容警告',
          contentWarning: '长文预警',
          images: [
            { url: 'https://cdn.example.com/plain-cw.webp', alt: '普通CW图' },
          ],
        }),
      ];

      assert.equal(
        findFirstPriorityLcpPostIndex(cwPosts, { alwaysExpandCw: true }),
        1,
      );
      syncActiveDisplayPreferencesUser({
        id: 'user-cw',
        alwaysExpandCw: true,
      });
      const cwHtml = renderFeedList(cwPosts);
      const cwImgs = extractImgTags(cwHtml);
      assert.equal(cwImgs.length, 1);
      assert.match(
        cwImgs[0],
        /src="https:\/\/cdn\.example\.com\/plain-cw\.webp"/,
      );
      assert.match(cwImgs[0], /\bloading="eager"/);
      assert.match(cwImgs[0], /\bfetchpriority="high"/i);

      // 2. labelPreferences: hide skips hidden-by-label post, show promotes matching self-label post
      const labelPosts: PostItem[] = [
        makeFeedPost({
          id: 'post-hidden-by-label',
          content: '标签隐藏动态',
          selfLabels: ['graphic_media'],
          images: [
            {
              url: 'https://cdn.example.com/hidden-label.webp',
              alt: '隐藏标签图',
            },
          ],
        }),
        makeFeedPost({
          id: 'post-nudity-shown',
          content: '用户允许直接显示的裸露标签动态',
          selfLabels: ['nudity'],
          images: [
            {
              url: 'https://cdn.example.com/nudity-shown.webp',
              alt: '允许显示的裸露图',
            },
          ],
        }),
        makeFeedPost({
          id: 'post-spoiler-shown',
          content: '用户允许直接显示的剧透标签动态',
          selfLabels: ['spoiler'],
          images: [
            {
              url: 'https://cdn.example.com/spoiler-shown.webp',
              alt: '允许显示的剧透图',
            },
          ],
        }),
      ];

      const customLabelPrefs = {
        graphic_media: 'hide' as const,
        nudity: 'show' as const,
        spoiler: 'show' as const,
        sexual: 'warn' as const,
      };
      assert.equal(
        findFirstPriorityLcpPostIndex(labelPosts, {
          labelPreferences: customLabelPrefs,
        }),
        1,
      );
      syncActiveDisplayPreferencesUser({
        id: 'user-labels',
        labelPreferences: customLabelPrefs,
      });
      const labelHtml = renderFeedList(labelPosts);
      const labelImgs = extractImgTags(labelHtml);
      assert.equal(labelImgs.length, 2);
      assert.match(
        labelImgs[0],
        /src="https:\/\/cdn\.example\.com\/nudity-shown\.webp"/,
      );
      assert.match(labelImgs[0], /\bloading="eager"/);
      assert.match(labelImgs[0], /\bfetchpriority="high"/i);
      assert.match(
        labelImgs[1],
        /src="https:\/\/cdn\.example\.com\/spoiler-shown\.webp"/,
      );
      assert.match(labelImgs[1], /\bloading="lazy"/);
      assert.doesNotMatch(labelImgs[1], /\bfetchpriority=/i);

      // 3. mediaDisplayMode: show_all promotes sensitive post; hide_all returns -1 with no high-priority LCP image
      const sensitivePosts: PostItem[] = [
        makeFeedPost({
          id: 'post-sensitive-only',
          content: '敏感标记图片动态',
          isSensitive: true,
          images: [
            {
              url: 'https://cdn.example.com/sensitive-show-all.webp',
              alt: '敏感图',
            },
          ],
        }),
        makeFeedPost({
          id: 'post-normal-after-sensitive',
          content: '普通图片动态',
          images: [
            {
              url: 'https://cdn.example.com/normal-after.webp',
              alt: '普通图',
            },
          ],
        }),
      ];

      assert.equal(
        findFirstPriorityLcpPostIndex(sensitivePosts, {
          mediaDisplayMode: 'show_all',
        }),
        0,
      );
      syncActiveDisplayPreferencesUser({
        id: 'user-show-all',
        mediaDisplayMode: 'show_all',
      });
      const showAllHtml = renderFeedList(sensitivePosts);
      const showAllImgs = extractImgTags(showAllHtml);
      assert.equal(showAllImgs.length, 2);
      assert.match(
        showAllImgs[0],
        /src="https:\/\/cdn\.example\.com\/sensitive-show-all\.webp"/,
      );
      assert.match(showAllImgs[0], /\bloading="eager"/);
      assert.match(showAllImgs[0], /\bfetchpriority="high"/i);
      assert.match(showAllImgs[1], /\bloading="lazy"/);
      assert.doesNotMatch(showAllImgs[1], /\bfetchpriority=/i);

      assert.equal(
        findFirstPriorityLcpPostIndex(sensitivePosts, {
          mediaDisplayMode: 'hide_all',
        }),
        -1,
      );
      syncActiveDisplayPreferencesUser({
        id: 'user-hide-all',
        mediaDisplayMode: 'hide_all',
      });
      const hideAllHtml = renderFeedList(sensitivePosts);
      const hideAllImgs = extractImgTags(hideAllHtml);
      assert.equal(hideAllImgs.length, 2);
      for (const img of hideAllImgs) {
        assert.match(img, /\bloading="lazy"/);
        assert.doesNotMatch(img, /\bfetchpriority=/i);
      }

      // 4. Returns -1 when all image posts are collapsed or blurred under default preferences
      assert.equal(
        findFirstPriorityLcpPostIndex([
          makeFeedPost({
            id: 'only-cw',
            contentWarning: '折叠',
            images: [{ url: 'https://cdn.example.com/1.webp', alt: '1' }],
          }),
          makeFeedPost({
            id: 'only-nudity',
            selfLabels: ['nudity'],
            images: [{ url: 'https://cdn.example.com/2.webp', alt: '2' }],
          }),
        ]),
        -1,
      );
    } finally {
      resetDisplayPreferencesStateForTests();
    }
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

  it('filters sub-2KiB chunks, pins CommunityPage first, sorts by bytes descending, and caps at 10', () => {
    assert.equal(MAX_PUBLIC_ROUTE_MODULEPRELOADS, 10);
    assert.equal(MIN_PUBLIC_ROUTE_PRELOAD_BYTES, 2048);

    const selected = selectPublicRouteModulePreloadHrefs([
      { href: '/assets/tiny-icon-a.js', bytes: 420 },
      { href: '/assets/utils-abc.js', bytes: 30_104 },
      { href: '/assets/CommunityPage-main.js', bytes: 18_000 },
      { href: '/assets/vendor-icons-xyz.js', bytes: 53_823 },
      { href: '/assets/below-threshold.js', bytes: 2047 },
      { href: '/assets/at-threshold.js', bytes: 2048 },
      { href: '/assets/seo-head-123.js', bytes: 28_788 },
      { href: '/assets/userApi-456.js', bytes: 16_052 },
      { href: '/assets/LazyBoundaries-789.js', bytes: 4_204 },
      { href: '/assets/authPrompt-111.js', bytes: 2_465 },
      { href: '/assets/authApi-222.js', bytes: 2_268 },
      { href: '/assets/chunk-a.js', bytes: 6_000 },
      { href: '/assets/chunk-b.js', bytes: 5_000 },
      { href: '/assets/chunk-c.js', bytes: 3_000 },
      { href: 'https://evil.example.com/assets/x.js', bytes: 99_999 },
      { href: '/assets/vendor-icons-xyz.js', bytes: 1_024 },
    ]);

    assert.equal(selected.length, MAX_PUBLIC_ROUTE_MODULEPRELOADS);
    assert.deepEqual(selected, [
      '/assets/CommunityPage-main.js',
      '/assets/vendor-icons-xyz.js',
      '/assets/utils-abc.js',
      '/assets/seo-head-123.js',
      '/assets/userApi-456.js',
      '/assets/chunk-a.js',
      '/assets/chunk-b.js',
      '/assets/LazyBoundaries-789.js',
      '/assets/chunk-c.js',
      '/assets/authPrompt-111.js',
    ]);

    // Edge case: always preserve CommunityPage entry even when all dependencies (and entry itself) are < 2 KiB
    const onlyCommunity = selectPublicRouteModulePreloadHrefs([
      { href: '/assets/micro-1.js', bytes: 337 },
      { href: '/assets/CommunityPage-small.js', bytes: 1024 },
      { href: '/assets/micro-2.js', bytes: 1730 },
    ]);
    assert.deepEqual(onlyCommunity, ['/assets/CommunityPage-small.js']);
  });

  it('splits first-screen and deferred lucide icons in vite.config.ts without a global vendor-icons chunk', () => {
    const viteConfigSrc = fs.readFileSync(
      path.join(repoRoot, 'vite.config.ts'),
      'utf8',
    );

    assert.doesNotMatch(
      viteConfigSrc,
      /return\s+['"]vendor-icons['"]/,
      'vite.config.ts must not force-bundle all lucide-react modules into a global vendor-icons chunk',
    );
    assert.match(viteConfigSrc, /['"]icons-core['"]/);
    assert.match(viteConfigSrc, /['"]icons-deferred['"]/);
    assert.match(viteConfigSrc, /['"]icons-deferred-['"]/);
    assert.match(viteConfigSrc, /['"]NotificationPreferencesDialog-['"]/);
    assert.match(viteConfigSrc, /['"]NewDmDialog-['"]/);
  });

  it('keeps built public-route-preload.json within count and byte thresholds without vendor-icons, deferred icons, or lazy dialogs', () => {
    const distClientDir = path.join(repoRoot, 'dist', 'client');
    const manifestPath = path.join(distClientDir, 'public-route-preload.json');
    const assetsDir = path.join(distClientDir, 'assets');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(assetsDir)) {
      return;
    }

    const parsed = parsePublicRoutePreloadManifest(
      JSON.parse(fs.readFileSync(manifestPath, 'utf8')),
    );
    assert.ok(parsed && parsed.length > 0, 'Expected non-empty preload list');
    assert.ok(
      parsed.length <= MAX_PUBLIC_ROUTE_MODULEPRELOADS,
      `Expected <= ${MAX_PUBLIC_ROUTE_MODULEPRELOADS} preloads, got ${parsed.length}`,
    );
    assert.ok(
      parsed[0].startsWith('/assets/CommunityPage-'),
      `Expected CommunityPage entry first, got ${parsed[0]}`,
    );
    assert.ok(
      parsed.some((href) => href.startsWith('/assets/icons-core-')),
      'Expected icons-core chunk in public-route-preload.json',
    );

    const forbiddenPrefixes = [
      '/assets/vendor-icons-',
      '/assets/icons-deferred-',
      '/assets/vendor-radix-',
      '/assets/ConfirmDialog-',
      '/assets/NotificationPreferencesDialog-',
      '/assets/NewDmDialog-',
    ];
    for (const href of parsed) {
      for (const prefix of forbiddenPrefixes) {
        assert.ok(
          !href.startsWith(prefix),
          `public-route-preload.json must not include ${href}`,
        );
      }
      const fileName = href.slice('/assets/'.length);
      const filePath = path.join(assetsDir, fileName);
      assert.ok(fs.existsSync(filePath), `Missing preloaded asset ${href}`);
      if (!href.startsWith('/assets/CommunityPage-')) {
        const bytes = fs.statSync(filePath).size;
        assert.ok(
          bytes >= MIN_PUBLIC_ROUTE_PRELOAD_BYTES,
          `Preloaded chunk ${href} (${bytes} B) must be >= ${MIN_PUBLIC_ROUTE_PRELOAD_BYTES} B`,
        );
      }
    }
  });
});
