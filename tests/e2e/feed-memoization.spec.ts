import { expect, test, type WebSocketRoute } from '@playwright/test';
import type { PostMentionItem } from '../../client/src/lib/api';
import { buildMentionLookup } from '../../client/src/lib/mentions';
import { parsePostContent } from '../../client/src/lib/postTextParser';

const SAMPLE_MENTIONS: PostMentionItem[] = [
  {
    userId: 'user-alice',
    nickname: 'Alice',
    matchedText: 'Alice_Dev',
    isOfficial: false,
  },
  {
    userId: 'user-official',
    nickname: '官方团队',
    matchedText: '官方反馈',
    isOfficial: true,
    officialBadge: '官方',
  },
];

const MOCK_USER = {
  id: 'user-memo-tester',
  email: 'memo-tester@example.com',
  nickname: 'MemoTester',
  bio: 'Performance testing user',
  avatarSeed: 'memo-seed',
  avatarUrl: null,
  isAdmin: false,
  isOfficial: false,
  officialBadge: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function buildMockPosts(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `post-memo-${idx + 1}`,
    content: `第 ${idx + 1} 条测试动态：分享 #React${(idx % 5) + 1} 与 #TypeScript 实践，感谢 @Alice 和 @官方反馈 的建议！参考文档 https://example.com/docs/perf-${idx + 1} 一起讨论 #前端性能`,
    tags: [`React${(idx % 5) + 1}`, 'TypeScript', '前端性能'],
    imageUrl: null as string | null,
    createdAt: new Date(Date.now() - idx * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - idx * 60_000).toISOString(),
    author: {
      id: `author-${(idx % 6) + 1}`,
      nickname: `开发者${(idx % 6) + 1}`,
      avatarSeed: `seed-${idx + 1}`,
      avatarUrl: null,
      isOfficial: idx === 0,
      officialBadge: idx === 0 ? '官方' : null,
    },
    mentions: [
      {
        userId: 'user-alice',
        nickname: 'Alice',
        matchedText: 'Alice',
        isOfficial: false,
        officialBadge: null,
      },
      {
        userId: 'user-official',
        nickname: '官方团队',
        matchedText: '官方反馈',
        isOfficial: true,
        officialBadge: '官方',
      },
    ],
    likesCount: idx + 1,
    commentsCount: idx % 4,
    bookmarksCount: idx % 3,
    sharesCount: 0,
    viewsCount: 100 + idx,
    likedByMe: false,
    bookmarkedByMe: false,
    feedbackTicket: null,
  }));
}

interface PerfMetrics {
  postCardRenders: number;
  renderedPostIds: string[];
  hashtagTextParses: number;
  titleWrites: number;
  canonicalWrites: number;
}

declare global {
  interface Window {
    __ATD_METRICS__?: PerfMetrics;
    __ATD_RESET_METRICS__?: () => void;
  }
}

async function setupCommonMocks(
  page: import('@playwright/test').Page,
  mockPosts: ReturnType<typeof buildMockPosts>,
  options?: {
    total?: number;
    secondPagePosts?: ReturnType<typeof buildMockPosts>;
    bookmarkedPosts?: ReturnType<typeof buildMockPosts>;
    onWsConnect?: (ws: import('@playwright/test').WebSocketRoute) => void;
  },
) {
  await page.addInitScript(() => {
    const metrics: PerfMetrics = {
      postCardRenders: 0,
      renderedPostIds: [],
      hashtagTextParses: 0,
      titleWrites: 0,
      canonicalWrites: 0,
    };
    window.__ATD_METRICS__ = metrics;
    window.__ATD_RESET_METRICS__ = () => {
      metrics.postCardRenders = 0;
      metrics.renderedPostIds = [];
      metrics.hashtagTextParses = 0;
      metrics.titleWrites = 0;
      metrics.canonicalWrites = 0;
    };
    window.__ATD_PERF_HOOK__ = {
      onPostCardRender: (postId: string) => {
        metrics.postCardRenders += 1;
        metrics.renderedPostIds.push(postId);
      },
      onHashtagTextParse: () => {
        metrics.hashtagTextParses += 1;
      },
    };

    const titleDesc = Object.getOwnPropertyDescriptor(
      Document.prototype,
      'title',
    );
    const titleGet = titleDesc?.get;
    const titleSet = titleDesc?.set;
    if (titleGet && titleSet) {
      Object.defineProperty(document, 'title', {
        configurable: true,
        get() {
          return titleGet.call(document);
        },
        set(value: string) {
          metrics.titleWrites += 1;
          titleSet.call(document, value);
        },
      });
    }

    const linkHrefDesc = Object.getOwnPropertyDescriptor(
      HTMLLinkElement.prototype,
      'href',
    );
    const linkHrefGet = linkHrefDesc?.get;
    const linkHrefSet = linkHrefDesc?.set;
    if (linkHrefGet && linkHrefSet) {
      Object.defineProperty(HTMLLinkElement.prototype, 'href', {
        configurable: true,
        get() {
          return linkHrefGet.call(this);
        },
        set(value: string) {
          if (this.rel === 'canonical') {
            metrics.canonicalWrites += 1;
          }
          linkHrefSet.call(this, value);
        },
      });
    }
  });

  await page.routeWebSocket('**/api/ws', (ws) => {
    options?.onWsConnect?.(ws);
    ws.send(
      JSON.stringify({
        type: 'connected',
        userId: MOCK_USER.id,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, user: MOCK_USER }),
    }),
  );

  await page.route('**/api/auth/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeUserId: MOCK_USER.id,
        accounts: [
          {
            id: MOCK_USER.id,
            email: MOCK_USER.email,
            nickname: MOCK_USER.nickname,
            avatarSeed: MOCK_USER.avatarSeed,
            avatarUrl: null,
            isActive: true,
          },
        ],
      }),
    }),
  );

  await page.route('**/api/lists', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ lists: [] }),
    }),
  );

  await page.route('**/api/notifications/unread-count', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        notificationsUnread: 2,
        messagesUnread: 1,
      }),
    }),
  );

  await page.route('**/api/discover/topics*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        topics: [
          { tag: 'React1', postsCount: 12 },
          { tag: 'TypeScript', postsCount: 36 },
        ],
      }),
    }),
  );

  await page.route('**/api/discover/recommended-users*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ users: [] }),
    }),
  );

  await page.route('**/api/link-preview*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ preview: null }),
    }),
  );

  await page.route('**/api/posts?*', (route) => {
    const url = new URL(route.request().url());
    const offset = Number(url.searchParams.get('offset') ?? '0');
    const pagePosts =
      offset > 0 && options?.secondPagePosts
        ? options.secondPagePosts
        : mockPosts;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        posts: pagePosts,
        total: options?.total ?? mockPosts.length,
        siteName: 'dev社区',
      }),
    });
  });

  if (options?.bookmarkedPosts) {
    const bookmarkedPosts = options.bookmarkedPosts;
    await page.route('**/api/users/me/activity?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: bookmarkedPosts,
          total: bookmarkedPosts.length,
        }),
      }),
    );
  }
}

test.describe('Feed memoization & text parsing regression', () => {
  test('buildMentionLookup and parsePostContent resolve mentions case-insensitively and handle empty inputs', () => {
    const lookup = buildMentionLookup(SAMPLE_MENTIONS);
    expect(lookup.get('alice')).toEqual(SAMPLE_MENTIONS[0]);
    expect(lookup.get('alice_dev')).toEqual(SAMPLE_MENTIONS[0]);
    expect(lookup.get('官方团队')).toEqual(SAMPLE_MENTIONS[1]);
    expect(lookup.get('官方反馈')).toEqual(SAMPLE_MENTIONS[1]);
    expect(lookup.get('官方')).toEqual(SAMPLE_MENTIONS[1]);
    expect(lookup.get('official')).toEqual(SAMPLE_MENTIONS[1]);

    const parsedResolved = parsePostContent(
      '你好 @Alice 和 @alice_dev，以及 @官方反馈 和 @official！',
      SAMPLE_MENTIONS,
    );
    expect(
      parsedResolved.nodes
        .filter((node) => node.type === 'mention')
        .map((node) => ({ raw: node.raw, userId: node.mention.userId })),
    ).toEqual([
      { raw: '@Alice', userId: 'user-alice' },
      { raw: '@alice_dev', userId: 'user-alice' },
      { raw: '@官方反馈', userId: 'user-official' },
      { raw: '@official', userId: 'user-official' },
    ]);

    const parsedFiltered = parsePostContent(
      '邮箱 test@Alice.com 和未知 @nobody 不应被解析，但 @官方 应该解析。',
      SAMPLE_MENTIONS,
    );
    expect(
      parsedFiltered.nodes.map((node) =>
        node.type === 'mention'
          ? { type: 'mention', raw: node.raw, userId: node.mention.userId }
          : { type: node.type, value: node.value },
      ),
    ).toEqual([
      {
        type: 'plain',
        value: '邮箱 test@Alice.com 和未知 @nobody 不应被解析，但 ',
      },
      { type: 'mention', raw: '@官方', userId: 'user-official' },
      { type: 'plain', value: ' 应该解析。' },
    ]);

    expect(
      parsePostContent('纯文本内容，不包含任何提及。', SAMPLE_MENTIONS).nodes,
    ).toEqual([
      {
        type: 'plain',
        key: 'plain-0',
        value: '纯文本内容，不包含任何提及。',
      },
    ]);
    expect(parsePostContent('', SAMPLE_MENTIONS).nodes).toEqual([]);

    const emptyLookup = buildMentionLookup([]);
    expect(emptyLookup.size).toBe(0);
    expect(buildMentionLookup(undefined).size).toBe(0);
    expect(parsePostContent('hello @Alice', []).nodes).toEqual([
      { type: 'plain', key: 'plain-0', value: 'hello @Alice' },
    ]);
    expect(parsePostContent('hello @Alice', undefined).nodes).toEqual([
      { type: 'plain', key: 'plain-0', value: 'hello @Alice' },
    ]);
  });

  test('typing searchInput, showing toast, toggling account menu, unread pushes, and liking/bookmarking one post minimize PostCard renders and skip head DOM writes', async ({
    page,
  }) => {
    const mockPosts = buildMockPosts(36);
    const activeWsRef: { current: WebSocketRoute | null } = { current: null };

    await setupCommonMocks(page, mockPosts, {
      onWsConnect: (ws) => {
        activeWsRef.current = ws;
      },
    });

    await page.route('**/api/posts/post-memo-1/like', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ liked: true, likesCount: 2 }),
      }),
    );

    await page.route('**/api/posts/post-memo-2/bookmark', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ bookmarked: true, bookmarksCount: 2 }),
      }),
    );

    // Return an error on share so SharePostMenu triggers onToast without mutating post.sharesCount
    await page.route('**/api/posts/post-memo-1/share', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Simulated toast trigger' }),
      }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Wait for all 36 PostCards to mount
    await expect(page.locator('article')).toHaveCount(36);

    const initialMetrics = await page.evaluate(() => window.__ATD_METRICS__);
    expect(initialMetrics?.postCardRenders).toBeGreaterThanOrEqual(36);
    expect(initialMetrics?.hashtagTextParses).toBeGreaterThanOrEqual(36);

    // 1. Typing 10 characters into searchInput should cause 0 PostCard re-renders and 0 HashtagText re-parses
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const searchInput = page
      .locator('aside input[placeholder*="搜索"]')
      .first();
    await expect(searchInput).toBeVisible();

    const typeStart = Date.now();
    await searchInput.pressSequentially('ReactHooks', { delay: 10 });
    const typeDurationMs = Date.now() - typeStart;

    const afterSearchMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    console.log(
      `[PERF] 10-char search input: postCardRenders=${afterSearchMetrics.postCardRenders}, hashtagTextParses=${afterSearchMetrics.hashtagTextParses}, durationMs=${typeDurationMs}`,
    );
    expect(afterSearchMetrics.postCardRenders).toBe(0);
    expect(afterSearchMetrics.hashtagTextParses).toBe(0);

    // 2. Toggling accountMenuOpen should cause 0 PostCard re-renders
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const accountTrigger = page.getByRole('button', {
      name: /个人资料 MemoTester/,
    });
    await accountTrigger.click();
    await expect(
      page.getByRole('menu', { name: '个人资料选项' }),
    ).toBeVisible();
    await accountTrigger.click();
    await expect(page.getByRole('menu', { name: '个人资料选项' })).toBeHidden();

    const afterMenuMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterMenuMetrics.postCardRenders).toBe(0);
    expect(afterMenuMetrics.hashtagTextParses).toBe(0);

    // 3. Showing toastMessage should cause 0 PostCard re-renders
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const firstCard = page.locator('article').first();
    await firstCard.getByRole('button', { name: '分享' }).click();
    await page.getByRole('menuitem', { name: /复制链接/ }).click();
    await expect(
      page.getByTestId('app-toast').filter({ hasText: /分享|复制|Simulated/ }),
    ).toBeVisible();

    const afterToastMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterToastMetrics.postCardRenders).toBe(0);
    expect(afterToastMetrics.hashtagTextParses).toBe(0);

    // 4. Updating notificationsUnread and messagesUnread via realtime push should cause 0 PostCard re-renders
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const activeWs = activeWsRef.current;
    if (!activeWs) {
      throw new Error('Expected active WebSocket connection');
    }
    activeWs.send(
      JSON.stringify({
        type: 'notification:read',
        unreadCount: 9,
      }),
    );
    activeWs.send(
      JSON.stringify({
        type: 'dm:read',
        peerId: 'peer-1',
        totalUnread: 5,
      }),
    );
    await expect(
      page
        .locator('header, aside, nav')
        .getByText('9', { exact: true })
        .first(),
    ).toBeVisible();
    await expect(
      page
        .locator('header, aside, nav')
        .getByText('5', { exact: true })
        .first(),
    ).toBeVisible();

    const afterUnreadMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterUnreadMetrics.postCardRenders).toBe(0);
    expect(afterUnreadMetrics.hashtagTextParses).toBe(0);

    // 5. Liking a single post should re-render ONLY that PostCard, skip HashtagText re-parsing, and skip head DOM writes
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    await firstCard.getByRole('button', { name: '点赞' }).click();
    await expect(
      firstCard.getByRole('button', { name: '取消点赞' }),
    ).toContainText('2');

    const afterLikeMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterLikeMetrics.postCardRenders).toBe(1);
    expect(afterLikeMetrics.renderedPostIds).toEqual(['post-memo-1']);
    expect(afterLikeMetrics.hashtagTextParses).toBe(0);
    expect(afterLikeMetrics.titleWrites).toBe(0);
    expect(afterLikeMetrics.canonicalWrites).toBe(0);

    // 6. Bookmarking a single post should re-render ONLY that PostCard, skip HashtagText re-parsing, and skip head DOM writes
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const secondCard = page.locator('article').nth(1);
    await secondCard.getByRole('button', { name: '收藏' }).click();
    await expect(
      secondCard.getByRole('button', { name: '取消收藏' }),
    ).toContainText('2');

    const afterBookmarkMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterBookmarkMetrics.postCardRenders).toBe(1);
    expect(afterBookmarkMetrics.renderedPostIds).toEqual(['post-memo-2']);
    expect(afterBookmarkMetrics.hashtagTextParses).toBe(0);
    expect(afterBookmarkMetrics.titleWrites).toBe(0);
    expect(afterBookmarkMetrics.canonicalWrites).toBe(0);
  });

  test('opening PostDetailView isolates hidden feed PostCards from detail metadata and unread updates', async ({
    page,
  }) => {
    const mockPosts = buildMockPosts(12);
    const activeWsRef: { current: WebSocketRoute | null } = { current: null };

    await setupCommonMocks(page, mockPosts, {
      onWsConnect: (ws) => {
        activeWsRef.current = ws;
      },
    });

    await page.route('**/api/posts/post-memo-1', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          post: mockPosts[0],
          comments: [],
          commentsTotal: 0,
        }),
      }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('article')).toHaveCount(12);

    // Open PostDetailView from feed
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    await page
      .locator('article')
      .first()
      .getByRole('link', { name: /查看 .* 的动态详情/ })
      .click();
    await expect(page).toHaveURL(/\/posts\/post-memo-1/);
    await expect(
      page.getByRole('button', { name: /返回/ }).first(),
    ).toBeVisible();

    // Push unread updates while PostDetailView is open
    const activeWs = activeWsRef.current;
    if (!activeWs) {
      throw new Error('Expected active WebSocket connection');
    }
    activeWs.send(
      JSON.stringify({
        type: 'notification:read',
        unreadCount: 7,
      }),
    );
    activeWs.send(
      JSON.stringify({
        type: 'dm:read',
        peerId: 'peer-2',
        totalUnread: 4,
      }),
    );
    await expect(
      page
        .locator('header, aside, nav')
        .getByText('7', { exact: true })
        .first(),
    ).toBeVisible();

    const whileInDetailMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(whileInDetailMetrics.postCardRenders).toBe(0);

    // Return to feed: all 12 posts remain intact without unnecessary re-renders
    await page.getByRole('button', { name: /返回/ }).first().click();
    await expect(page.locator('article')).toHaveCount(12);

    const afterReturnMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterReturnMetrics.postCardRenders).toBe(0);
  });

  test('BookmarksView PostCards skip re-renders on unrelated parent state updates', async ({
    page,
  }) => {
    const mockPosts = buildMockPosts(6);
    const bookmarkedPosts = mockPosts.slice(0, 4).map((p) => ({
      ...p,
      bookmarkedByMe: true,
      bookmarksCount: Math.max(1, p.bookmarksCount),
    }));
    const activeWsRef: { current: WebSocketRoute | null } = { current: null };

    await setupCommonMocks(page, mockPosts, {
      bookmarkedPosts,
      onWsConnect: (ws) => {
        activeWsRef.current = ws;
      },
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/bookmarks');
    await expect(page.locator('article')).toHaveCount(4);

    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());

    // Trigger unrelated parent state updates (account menu + realtime unread push)
    const accountTrigger = page.getByRole('button', {
      name: /个人资料 MemoTester/,
    });
    await accountTrigger.click();
    await expect(
      page.getByRole('menu', { name: '个人资料选项' }),
    ).toBeVisible();
    await accountTrigger.click();

    const activeWs = activeWsRef.current;
    if (!activeWs) {
      throw new Error('Expected active WebSocket connection');
    }
    activeWs.send(
      JSON.stringify({
        type: 'notification:read',
        unreadCount: 8,
      }),
    );
    await expect(
      page
        .locator('header, aside, nav')
        .getByText('8', { exact: true })
        .first(),
    ).toBeVisible();

    const afterBookmarksUpdates = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterBookmarksUpdates.postCardRenders).toBe(0);
  });

  test('feed pagination skips head DOM rewrites and PostImagesGrid stays stable on card like toggle', async ({
    page,
  }) => {
    const firstPage = buildMockPosts(20);
    const svgDataUrl =
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="%233b82f6"/></svg>';
    firstPage[0] = {
      ...firstPage[0],
      imageUrl: svgDataUrl,
    };
    const secondPage = buildMockPosts(2).map((p, idx) => ({
      ...p,
      id: `post-memo-page2-${idx + 1}`,
      content: `第 2 页动态 ${idx + 1}`,
    }));

    await setupCommonMocks(page, firstPage, {
      total: 22,
      secondPagePosts: secondPage,
    });

    await page.route('**/api/posts/post-memo-1/like', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ liked: true, likesCount: 2 }),
      }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('article')).toHaveCount(20);
    await expect(page.getByTestId('post-images-grid')).toHaveCount(1);

    // Paginating via LoadMoreFooter should not rewrite document.title or canonical link
    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const loadMoreLink = page.getByRole('link', { name: /加载更多/ });
    await expect(loadMoreLink).toBeVisible();
    await loadMoreLink.click();
    await expect(page.locator('article')).toHaveCount(22);

    const afterPaginationMetrics = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterPaginationMetrics.titleWrites).toBe(0);
    expect(afterPaginationMetrics.canonicalWrites).toBe(0);
    expect(afterPaginationMetrics.renderedPostIds).toEqual([
      'post-memo-page2-1',
      'post-memo-page2-2',
    ]);

    // Liking the image post should keep the PostImagesGrid img node intact
    const firstImgHandle = await page
      .locator('article')
      .first()
      .locator('[data-testid="post-images-grid"] img')
      .elementHandle();
    expect(firstImgHandle).not.toBeNull();

    await page.evaluate(() => window.__ATD_RESET_METRICS__?.());
    const firstCard = page.locator('article').first();
    await firstCard.getByRole('button', { name: '点赞' }).click();
    await expect(
      firstCard.getByRole('button', { name: '取消点赞' }),
    ).toContainText('2');

    const afterImagePostLike = await page.evaluate(() => ({
      ...window.__ATD_METRICS__,
    }));
    expect(afterImagePostLike.postCardRenders).toBe(1);
    expect(afterImagePostLike.renderedPostIds).toEqual(['post-memo-1']);

    const sameImgNode = await page.evaluate((el) => {
      const current = document.querySelector(
        'article [data-testid="post-images-grid"] img',
      );
      return current === el;
    }, firstImgHandle);
    expect(sameImgNode).toBe(true);
  });
});
