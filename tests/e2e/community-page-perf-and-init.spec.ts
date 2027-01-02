import { expect, test } from '@playwright/test';

const MOCK_USER = {
  id: 'user-perf-tester',
  email: 'perf-tester@example.com',
  nickname: 'PerfTester',
  bio: 'Community page perf optimization tester',
  avatarSeed: 'perf-seed',
  avatarUrl: null,
  isAdmin: false,
  isOfficial: false,
  officialBadge: null,
  preferredLanguages: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const MOCK_POSTS = Array.from({ length: 6 }, (_, idx) => ({
  id: `post-perf-${idx + 1}`,
  content: `性能优化测试动态 #${idx + 1}：分享 #React 与 #Vite 实践`,
  tags: ['React', 'Vite'],
  imageUrl: null as string | null,
  images: [],
  createdAt: new Date(Date.now() - idx * 60_000).toISOString(),
  updatedAt: new Date(Date.now() - idx * 60_000).toISOString(),
  author: {
    id: idx === 0 ? MOCK_USER.id : `author-${idx + 1}`,
    nickname: idx === 0 ? MOCK_USER.nickname : `开发者${idx + 1}`,
    avatarSeed: `seed-${idx + 1}`,
    avatarUrl: null,
    isOfficial: idx === 0,
    officialBadge: idx === 0 ? '官方' : null,
  },
  mentions: [],
  likesCount: idx + 2,
  commentsCount: idx,
  bookmarksCount: 1,
  sharesCount: 0,
  viewsCount: 100 + idx,
  likedByMe: false,
  bookmarkedByMe: false,
  feedbackTicket: null,
}));

const MOCK_TRENDING_TOPICS = [
  { tag: 'React', postsCount: 42, heatScore: 95, followedByMe: false },
  { tag: 'Vite', postsCount: 28, heatScore: 80, followedByMe: false },
  { tag: 'TypeScript', postsCount: 35, heatScore: 88, followedByMe: false },
];

const MOCK_RECOMMENDED_USERS = [
  {
    id: 'author-2',
    nickname: '开发者2',
    bio: '前端工程师',
    avatarSeed: 'seed-2',
    avatarUrl: null,
    isOfficial: false,
    officialBadge: null,
    followersCount: 120,
    postsCount: 15,
    isFollowing: false,
  },
];

interface CommunityPerfMetrics {
  communityPageRenders: number;
  discoverSidebarRenders: number;
  discoverCardsRenders: number;
  postCardRenders: number;
  profileViewRenders: number;
  profileViewHiddenRenders: number;
}

declare global {
  interface Window {
    __COMMUNITY_PERF_METRICS__?: CommunityPerfMetrics;
    __RESET_COMMUNITY_PERF_METRICS__?: () => void;
  }
}

async function installPerfHook(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const metrics: CommunityPerfMetrics = {
      communityPageRenders: 0,
      discoverSidebarRenders: 0,
      discoverCardsRenders: 0,
      postCardRenders: 0,
      profileViewRenders: 0,
      profileViewHiddenRenders: 0,
    };
    window.__COMMUNITY_PERF_METRICS__ = metrics;
    window.__RESET_COMMUNITY_PERF_METRICS__ = () => {
      metrics.communityPageRenders = 0;
      metrics.discoverSidebarRenders = 0;
      metrics.discoverCardsRenders = 0;
      metrics.postCardRenders = 0;
      metrics.profileViewRenders = 0;
      metrics.profileViewHiddenRenders = 0;
    };
    window.__ATD_PERF_HOOK__ = {
      onCommunityPageRender: () => {
        metrics.communityPageRenders += 1;
      },
      onDiscoverSidebarRender: () => {
        metrics.discoverSidebarRenders += 1;
      },
      onDiscoverCardsRender: () => {
        metrics.discoverCardsRenders += 1;
      },
      onPostCardRender: () => {
        metrics.postCardRenders += 1;
      },
      onProfileViewRender: (_userId: string, hidden: boolean) => {
        metrics.profileViewRenders += 1;
        if (hidden) {
          metrics.profileViewHiddenRenders += 1;
        }
      },
    };
  });
}

async function setupCommonApiMocks(
  page: import('@playwright/test').Page,
  options?: {
    authenticated?: boolean;
    onAccountsRequest?: () => Promise<void> | void;
    onUnreadRequest?: () => Promise<void> | void;
    onListsRequest?: () => Promise<void> | void;
    onSavedSearchesRequest?: () => Promise<void> | void;
  },
) {
  const authenticated = options?.authenticated ?? true;

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    const method = route.request().method();

    if (pathname === '/api/auth/me') {
      if (!authenticated) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ authenticated: false, user: null }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ authenticated: true, user: MOCK_USER }),
      });
      return;
    }

    if (pathname === '/api/auth/accounts') {
      await options?.onAccountsRequest?.();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          activeUserId: authenticated ? MOCK_USER.id : null,
          accounts: authenticated
            ? [
                {
                  id: MOCK_USER.id,
                  email: MOCK_USER.email,
                  nickname: MOCK_USER.nickname,
                  avatarSeed: MOCK_USER.avatarSeed,
                  avatarUrl: MOCK_USER.avatarUrl,
                  isActive: true,
                },
              ]
            : [],
        }),
      });
      return;
    }

    if (pathname === '/api/notifications/unread-count') {
      await options?.onUnreadRequest?.();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          notificationsUnread: 3,
          messagesUnread: 1,
        }),
      });
      return;
    }

    if (pathname === '/api/lists' && method === 'GET') {
      await options?.onListsRequest?.();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          lists: [
            {
              id: 'list-perf-1',
              ownerId: MOCK_USER.id,
              name: '前端精选',
              description: 'React 与 Vite 精选列表',
              visibility: 'private',
              isPinned: false,
              pinOrder: 0,
              isExclusive: false,
              membersCount: 2,
              subscribersCount: 0,
              isOwner: true,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
          subscribedLists: [],
        }),
      });
      return;
    }

    if (pathname === '/api/saved-searches' && method === 'GET') {
      await options?.onSavedSearchesRequest?.();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          savedSearches: [
            {
              id: 'saved-1',
              query: 'React',
              author: '',
              since: '',
              until: '',
              lang: '',
              label: 'React',
              normalizedKey: 'q=react',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        }),
      });
      return;
    }

    if (pathname === '/api/posts' && method === 'GET') {
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      const filtered = q
        ? MOCK_POSTS.filter((p) => p.content.toLowerCase().includes(q))
        : MOCK_POSTS;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          posts: filtered,
          total: filtered.length,
          page: 1,
          pageSize: 20,
          hasMore: false,
        }),
      });
      return;
    }

    if (pathname.startsWith('/api/posts/') && method === 'GET') {
      const postId = pathname.split('/')[3];
      const found = MOCK_POSTS.find((p) => p.id === postId) ?? MOCK_POSTS[0];
      if (pathname.endsWith('/comments')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            comments: [],
            total: 0,
            page: 1,
            pageSize: 20,
            hasMore: false,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ post: found }),
      });
      return;
    }

    if (pathname === '/api/discover/topics') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ topics: MOCK_TRENDING_TOPICS }),
      });
      return;
    }

    if (pathname === '/api/discover/recommended-users') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ users: MOCK_RECOMMENDED_USERS }),
      });
      return;
    }

    if (pathname === '/api/topics/following') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ topics: [], total: 0, maxLimit: 100 }),
      });
      return;
    }

    if (pathname.startsWith('/api/users/') && method === 'GET') {
      const userId = pathname.split('/')[3];
      if (pathname.endsWith('/posts') || pathname.endsWith('/activity')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            posts: [MOCK_POSTS[0]],
            items: [MOCK_POSTS[0]],
            total: 1,
            page: 1,
            pageSize: 20,
            hasMore: false,
          }),
        });
        return;
      }
      if (pathname.endsWith('/known-followers')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ items: [], total: 0 }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            id: userId,
            nickname: MOCK_USER.nickname,
            bio: MOCK_USER.bio,
            avatarSeed: MOCK_USER.avatarSeed,
            avatarUrl: null,
            isOfficial: false,
            officialBadge: null,
            createdAt: MOCK_USER.createdAt,
            postsCount: 1,
            followersCount: 10,
            followingCount: 5,
            likesReceivedCount: 2,
            isFollowing: false,
            isSelf: userId === MOCK_USER.id,
            featuredTags: [],
          },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    });
  });

  await page.routeWebSocket('**/api/ws**', (ws) => {
    ws.onMessage(() => {});
  });
}

test.describe('CommunityPage render isolation, parallel init, and lazy splitting', () => {
  test('typing in desktop search box triggers 0 CommunityPage / DiscoverCards / PostCard re-renders and preserves /, Enter, and Clear flows', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await installPerfHook(page);
    await setupCommonApiMocks(page, { authenticated: true });

    await page.goto('/');
    const searchInput = page.locator(
      'aside input[aria-label="全局搜索动态、用户、话题与列表"]',
    );
    await expect(searchInput).toBeVisible();
    await expect(page.getByText('性能优化测试动态 #1')).toBeVisible();

    // Capture baseline desktop screenshot for visual review
    await page.screenshot({ path: '/tmp/community-home-desktop.png' });

    // Wait for initial async effects to settle, then reset render counters
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__RESET_COMMUNITY_PERF_METRICS__?.());

    // Press global '/' shortcut to focus desktop search input
    await page.keyboard.press('/');
    await expect(searchInput).toBeFocused();

    // Type 10 characters one by one
    await searchInput.pressSequentially('ReactPerf1', { delay: 20 });
    await expect(searchInput).toHaveValue('ReactPerf1');

    // Capture search suggestions dropdown screenshot
    await page.screenshot({ path: '/tmp/community-search-suggestions.png' });

    const metricsWhileTyping = await page.evaluate(
      () => window.__COMMUNITY_PERF_METRICS__,
    );
    expect(metricsWhileTyping).toBeDefined();
    expect(metricsWhileTyping?.communityPageRenders).toBe(0);
    expect(metricsWhileTyping?.discoverSidebarRenders).toBe(0);
    expect(metricsWhileTyping?.discoverCardsRenders).toBe(0);
    expect(metricsWhileTyping?.postCardRenders).toBe(0);

    // Submitting search updates URL and notifies CommunityPage
    await searchInput.fill('React');
    await searchInput.press('Enter');
    await expect(page).toHaveURL(/[?&]q=React/);

    // Clearing search resets both input and URL
    const clearBtn = page
      .locator('aside button[aria-label="清除搜索"]')
      .first();
    await clearBtn.click();
    await expect(searchInput).toHaveValue('');
    await expect(page).not.toHaveURL(/[?&]q=/);
  });

  test('authenticated feed initial load hydrates unread-count and lists without eager accounts or saved-searches, then loads them on demand', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    let accountsCalls = 0;
    let unreadCalls = 0;
    let listsCalls = 0;
    let savedSearchesCalls = 0;

    await setupCommonApiMocks(page, {
      authenticated: true,
      onAccountsRequest: () => {
        accountsCalls += 1;
      },
      onUnreadRequest: () => {
        unreadCalls += 1;
      },
      onListsRequest: () => {
        listsCalls += 1;
      },
      onSavedSearchesRequest: () => {
        savedSearchesCalls += 1;
      },
    });

    await page.goto('/');
    await expect(page.getByText('性能优化测试动态 #1')).toBeVisible();
    await expect(
      page.getByRole('button', { name: `个人资料 ${MOCK_USER.nickname}` }),
    ).toBeVisible();
    await page.waitForTimeout(400);

    expect(unreadCalls).toBe(1);
    expect(listsCalls).toBe(1);
    expect(accountsCalls).toBe(1);
    expect(savedSearchesCalls).toBe(0);

    // Opening desktop account menu reuses preloaded /api/auth/accounts without duplicate fetches
    const accountBtn = page.getByRole('button', {
      name: `个人资料 ${MOCK_USER.nickname}`,
    });
    await accountBtn.click();
    await expect(page.getByTestId('desktop-account-menu')).toBeVisible();
    await expect(page.getByText('切换账号 (1/5)')).toBeVisible();
    expect(accountsCalls).toBe(1);

    await page.screenshot({ path: '/tmp/community-account-menu-ondemand.png' });

    // Closing and reopening account menu reuses cached accounts without duplicate fetches
    await accountBtn.click();
    await expect(page.getByTestId('desktop-account-menu')).toHaveCount(0);
    await accountBtn.click();
    await expect(page.getByTestId('desktop-account-menu')).toBeVisible();
    await page.waitForTimeout(200);
    expect(accountsCalls).toBe(1);
    await accountBtn.click();

    // Opening search dropdown triggers /api/saved-searches once on demand
    const searchInput = page.locator(
      'aside input[aria-label="全局搜索动态、用户、话题与列表"]',
    );
    await searchInput.click();
    const dropdown = page.getByTestId('desktop-search-suggestions');
    await expect(dropdown).toBeVisible();
    await expect(dropdown).toContainText('已保存搜索');
    await expect(dropdown).toContainText('React');
    expect(savedSearchesCalls).toBe(1);
  });

  test('guest cold start on / and /posts/:id makes 0 requests to accounts, unread-count, lists, and saved-searches', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    const unauthorizedCalls: string[] = [];
    await setupCommonApiMocks(page, {
      authenticated: false,
      onAccountsRequest: () => {
        unauthorizedCalls.push('/api/auth/accounts');
      },
      onUnreadRequest: () => {
        unauthorizedCalls.push('/api/notifications/unread-count');
      },
      onListsRequest: () => {
        unauthorizedCalls.push('/api/lists');
      },
      onSavedSearchesRequest: () => {
        unauthorizedCalls.push('/api/saved-searches');
      },
    });

    await page.goto('/');
    await expect(page.getByText('性能优化测试动态 #1')).toBeVisible();
    await page.waitForTimeout(400);
    expect(unauthorizedCalls).toEqual([]);

    await page.goto('/posts/post-perf-1');
    await expect(page.getByTestId('post-detail-view')).toBeVisible();
    await page.waitForTimeout(400);
    expect(unauthorizedCalls).toEqual([]);
  });

  test('authenticated cold start on /posts/:id and /messages defers accounts, lists, and saved-searches; deep links to /?list=... and /search?q=... auto-load them', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    let accountsCalls = 0;
    let unreadCalls = 0;
    let listsCalls = 0;
    let savedSearchesCalls = 0;

    await setupCommonApiMocks(page, {
      authenticated: true,
      onAccountsRequest: () => {
        accountsCalls += 1;
      },
      onUnreadRequest: () => {
        unreadCalls += 1;
      },
      onListsRequest: () => {
        listsCalls += 1;
      },
      onSavedSearchesRequest: () => {
        savedSearchesCalls += 1;
      },
    });

    // 1. Cold start on /posts/:id -> preloads unread-count & accounts; 0 lists/saved-searches
    await page.goto('/posts/post-perf-1');
    await expect(page.getByTestId('post-detail-view')).toBeVisible();
    await expect(
      page.getByRole('button', { name: `个人资料 ${MOCK_USER.nickname}` }),
    ).toBeVisible();
    await page.waitForTimeout(400);
    expect(unreadCalls).toBe(1);
    expect(accountsCalls).toBe(1);
    expect(listsCalls).toBe(0);
    expect(savedSearchesCalls).toBe(0);

    // 2. Cold start on /messages -> preloads unread-count & accounts; 0 lists/saved-searches
    accountsCalls = 0;
    unreadCalls = 0;
    listsCalls = 0;
    savedSearchesCalls = 0;
    await page.goto('/messages');
    await expect(
      page.getByRole('button', { name: `个人资料 ${MOCK_USER.nickname}` }),
    ).toBeVisible();
    await page.waitForTimeout(400);
    expect(unreadCalls).toBe(1);
    expect(accountsCalls).toBe(1);
    expect(listsCalls).toBe(0);
    expect(savedSearchesCalls).toBe(0);

    // 3. Deep-link to /?list=list-perf-1 -> auto-loads /api/lists and preloads /api/auth/accounts
    listsCalls = 0;
    savedSearchesCalls = 0;
    accountsCalls = 0;
    await page.goto('/?list=list-perf-1');
    await expect(page.getByTestId('feed-list-switcher-btn')).toContainText(
      '前端精选',
    );
    await page.waitForTimeout(300);
    expect(listsCalls).toBe(1);
    expect(accountsCalls).toBe(1);
    expect(savedSearchesCalls).toBe(0);

    // 4. Deep-link to /search?q=React -> auto-loads /api/saved-searches and preloads /api/auth/accounts without /api/lists
    listsCalls = 0;
    savedSearchesCalls = 0;
    accountsCalls = 0;
    await page.goto('/search?q=React');
    await expect(
      page.getByRole('button', { name: `个人资料 ${MOCK_USER.nickname}` }),
    ).toBeVisible();
    await page.waitForTimeout(300);
    expect(savedSearchesCalls).toBe(1);
    expect(listsCalls).toBe(0);
    expect(accountsCalls).toBe(1);
  });

  test('hidden keep-alive ProfileView triggers 0 re-renders on unrelated updates', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await installPerfHook(page);
    await setupCommonApiMocks(page, { authenticated: true });

    await page.goto(`/u/${MOCK_USER.id}`);
    await expect(page.getByText('性能优化测试动态 #1')).toBeVisible();

    // Open post detail from profile so ProfileView stays mounted in hidden keep-alive state
    await page.locator('a[href="/posts/post-perf-1"]').first().click();
    await expect(page).toHaveURL(/\/posts\/post-perf-1/);
    await page.waitForTimeout(300);

    // Reset counters and trigger an unrelated top-level UI update (opening shortcuts help dialog)
    await page.evaluate(() => window.__RESET_COMMUNITY_PERF_METRICS__?.());
    await page.keyboard.press('Shift+?');
    await expect(page.getByTestId('keyboard-shortcuts-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.getByTestId('keyboard-shortcuts-dialog'),
    ).not.toBeVisible();

    const metrics = await page.evaluate(
      () => window.__COMMUNITY_PERF_METRICS__,
    );
    expect(metrics?.profileViewHiddenRenders).toBe(0);
  });

  test('initial feed load does not eagerly download CommunityDialogsHost or CommunitySecondaryViews chunks', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const loadedJsUrls: string[] = [];
    page.on('response', (res) => {
      const url = res.url();
      if (url.includes('/assets/') && url.endsWith('.js')) {
        loadedJsUrls.push(url);
      }
    });

    await setupCommonApiMocks(page, { authenticated: true });
    await page.goto('/');
    await expect(page.getByText('性能优化测试动态 #1')).toBeVisible();
    await page.waitForTimeout(300);

    // Note: in vite dev server assets are served from /src/, in preview/build from /assets/
    const hasEagerDialogsHost = loadedJsUrls.some((u) =>
      u.includes('CommunityDialogsHost'),
    );
    const hasEagerSecondaryViews = loadedJsUrls.some((u) =>
      u.includes('CommunitySecondaryViews'),
    );
    expect(hasEagerDialogsHost).toBe(false);
    expect(hasEagerSecondaryViews).toBe(false);

    // Opening shortcuts dialog works on demand
    await page.keyboard.press('Shift+?');
    await expect(page.getByTestId('keyboard-shortcuts-dialog')).toBeVisible();
  });
});
