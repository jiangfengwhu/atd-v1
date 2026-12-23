import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

const RUN_ID = `auth-sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

function makeEmail(label: string): string {
  return `${label}-${RUN_ID}@example.com`;
}

async function loginUserViaApi(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = await sendRes.json();
  expect(devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

interface ApiTracker {
  posts: string[];
  discoverTopics: string[];
  recommendedUsers: string[];
  userProfile: string[];
  userActivity: string[];
  unauthorizedResponses: string[];
  reset: () => void;
}

function attachApiTracker(page: Page): ApiTracker {
  const tracker: ApiTracker = {
    posts: [],
    discoverTopics: [],
    recommendedUsers: [],
    userProfile: [],
    userActivity: [],
    unauthorizedResponses: [],
    reset() {
      this.posts.length = 0;
      this.discoverTopics.length = 0;
      this.recommendedUsers.length = 0;
      this.userProfile.length = 0;
      this.userActivity.length = 0;
      this.unauthorizedResponses.length = 0;
    },
  };

  page.on('request', (req) => {
    if (req.method() !== 'GET') return;
    const url = new URL(req.url());
    const pathname = url.pathname;
    if (pathname === '/api/posts') {
      tracker.posts.push(`${pathname}${url.search}`);
    } else if (pathname === '/api/discover/topics') {
      tracker.discoverTopics.push(`${pathname}${url.search}`);
    } else if (pathname === '/api/discover/recommended-users') {
      tracker.recommendedUsers.push(`${pathname}${url.search}`);
    } else if (/^\/api\/users\/[^/]+$/.test(pathname)) {
      tracker.userProfile.push(`${pathname}${url.search}`);
    } else if (/^\/api\/users\/[^/]+\/activity$/.test(pathname)) {
      tracker.userActivity.push(`${pathname}${url.search}`);
    }
  });

  page.on('response', (res) => {
    if (res.status() === 401) {
      tracker.unauthorizedResponses.push(res.url());
    }
  });

  return tracker;
}

test.describe('Auth hydration decoupling & in-place post sync', () => {
  test('AC-1/2: initial load issues 1 request per endpoint (anon & authed) and post interactions trigger 0 cascading refetches', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const tag = `同步回归${RUN_ID.slice(-6)}`;
    const primaryMarker = `主测动态-${RUN_ID}`;
    const userEmail = makeEmail('main-reader');
    const userNickname = `主测读者${RUN_ID.slice(-4)}`;

    // Seed 4 posts under the same tag so related posts stay on tag query without author activity fallback
    const seedCtx = await browser.newContext();
    let primaryPostId = '';
    try {
      await loginUserViaApi(
        seedCtx.request,
        makeEmail('seed-author'),
        `种子作者${RUN_ID.slice(-4)}`,
      );
      for (let i = 1; i <= 3; i += 1) {
        const res = await seedCtx.request.post('/api/posts', {
          data: { content: `关联动态 ${i} ${RUN_ID} #${tag}` },
        });
        expect(res.status()).toBe(201);
      }
      const primaryRes = await seedCtx.request.post('/api/posts', {
        data: {
          content: `${primaryMarker} 验证首屏请求次数与就地状态同步 #${tag}`,
        },
      });
      expect(primaryRes.status()).toBe(201);
      primaryPostId = (await primaryRes.json()).post.id;
    } finally {
      await seedCtx.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    const tracker = attachApiTracker(page);

    // 1) Anonymous initial visit to /
    await page.goto('/');
    await expect(page.getByText(primaryMarker).first()).toBeVisible({
      timeout: 10000,
    });
    // Wait briefly to ensure any post-hydration duplicate requests would have fired
    await page.waitForTimeout(500);

    expect(
      tracker.posts,
      '未登录访问 / 应精确发出 1 次 GET /api/posts',
    ).toHaveLength(1);
    expect(
      tracker.discoverTopics,
      '未登录访问 / 应精确发出 1 次 GET /api/discover/topics',
    ).toHaveLength(1);
    expect(
      tracker.recommendedUsers,
      '未登录访问 / 应精确发出 1 次 GET /api/discover/recommended-users',
    ).toHaveLength(1);

    // Anonymous switching to "我的关注" shows login empty state with 0 401 errors
    await page.getByRole('button', { name: '我的关注' }).click();
    await expect(page.getByText('登录后查看「我的关注」动态')).toBeVisible({
      timeout: 10000,
    });
    expect(tracker.unauthorizedResponses).toEqual([]);

    // 2) Authenticated initial visit to /
    const readerUser = await loginUserViaApi(
      page.request,
      userEmail,
      userNickname,
    );
    tracker.reset();

    await page.goto('/');
    await expect(page.getByText(primaryMarker).first()).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page.getByRole('button', { name: `个人资料 ${userNickname}` }),
    ).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(500);

    expect(
      tracker.posts,
      '已登录访问 / 应精确发出 1 次 GET /api/posts',
    ).toHaveLength(1);
    expect(
      tracker.discoverTopics,
      '已登录访问 / 应精确发出 1 次 GET /api/discover/topics',
    ).toHaveLength(1);
    expect(
      tracker.recommendedUsers,
      '已登录访问 / 应精确发出 1 次 GET /api/discover/recommended-users',
    ).toHaveLength(1);

    // 3) Interaction cascade measurement: bookmark + share on card, open post detail, bookmark + share in detail, return to feed
    tracker.reset();

    const feedCard = page
      .locator('main article')
      .filter({ hasText: primaryMarker })
      .first();
    await expect(feedCard).toBeVisible();

    // Bookmark on feed card
    await feedCard.getByRole('button', { name: '收藏' }).click();
    await expect(
      feedCard.getByRole('button', { name: '取消收藏' }),
    ).toContainText('1');

    // Share on feed card
    await feedCard.getByRole('button', { name: '分享' }).click();
    await page.getByRole('menuitem', { name: '复制链接' }).click();
    await expect(page.getByText('已复制分享链接')).toBeVisible({
      timeout: 5000,
    });

    // Open post detail
    const viewRecorded = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${primaryPostId}/view`) &&
        res.request().method() === 'POST',
    );
    await feedCard
      .locator(`a[href="/posts/${encodeURIComponent(primaryPostId)}"]`)
      .click();
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    expect((await viewRecorded).status()).toBe(200);

    // Toggle bookmark (unbookmark -> 0, then bookmark -> 1) and share again in PostDetailView
    await detailView.getByRole('button', { name: '取消收藏' }).click();
    await expect(
      detailView.getByRole('button', { name: '收藏' }),
    ).toContainText('0');
    await detailView.getByRole('button', { name: '收藏' }).click();
    await expect(
      detailView.getByRole('button', { name: '取消收藏' }),
    ).toContainText('1');

    await detailView.getByRole('button', { name: '分享' }).click();
    await page.getByRole('menuitem', { name: '复制链接' }).click();
    await page.waitForTimeout(300);

    // Return to feed
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(detailView).toHaveCount(0);
    await page.waitForTimeout(400);

    expect(
      tracker.discoverTopics,
      '打开帖子、收藏与分享不应触发 /api/discover/topics 重拉',
    ).toEqual([]);
    expect(
      tracker.recommendedUsers,
      '打开帖子、收藏与分享不应触发 /api/discover/recommended-users 重拉',
    ).toEqual([]);
    expect(
      tracker.userProfile,
      '打开帖子、收藏与分享不应触发 /api/users/:id 重拉',
    ).toEqual([]);
    expect(
      tracker.userActivity.filter((url) =>
        url.startsWith(`/api/users/${readerUser.id}/activity`),
      ),
      '打开帖子、收藏与分享不应触发当前用户的 /api/users/:id/activity 重拉',
    ).toEqual([]);

    // Confirm feed card reflects updated viewsCount, bookmarksCount, and sharesCount in place
    const updatedCard = page
      .locator('main article')
      .filter({ hasText: primaryMarker })
      .first();
    await expect(
      updatedCard.getByRole('button', { name: '取消收藏' }),
    ).toContainText('1');
    await expect(
      updatedCard.locator('[title*="浏览"], [aria-label*="浏览"]').first(),
    ).toContainText(/[1-9]/);
    // Shares count should be 2 (1 from card + 1 from detail) after copy toast clears or immediately
    await expect
      .poll(
        async () =>
          updatedCard.getByRole('button', { name: '分享' }).innerText(),
        { timeout: 5000 },
      )
      .toContain('2');

    // Confirm navigating to /bookmarks shows the bookmarked post and unbookmarking removes it
    await page.getByRole('link', { name: '收藏' }).first().click();
    await expect(page).toHaveURL(/\/bookmarks$/);
    const bookmarkCard = page
      .locator('main article')
      .filter({ hasText: primaryMarker })
      .first();
    await expect(bookmarkCard).toBeVisible({ timeout: 10000 });
    await bookmarkCard.getByRole('button', { name: '取消收藏' }).click();
    await expect(bookmarkCard).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('AC-3: ProfileView preserves activeTab (likes & bookmarks) and triggers 0 profile refetches when opening a post', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const tag = `主页保持${RUN_ID.slice(-6)}`;
    const likedMarker = `主页点赞验证-${RUN_ID}`;
    const readerEmail = makeEmail('profile-tab-reader');
    const readerNickname = `主页读者${RUN_ID.slice(-4)}`;

    // Seed posts from another user so author activity isn't needed for related posts
    const seedCtx = await browser.newContext();
    let targetPostId = '';
    try {
      await loginUserViaApi(
        seedCtx.request,
        makeEmail('profile-seed-author'),
        `主页作者${RUN_ID.slice(-4)}`,
      );
      for (let i = 1; i <= 3; i += 1) {
        const res = await seedCtx.request.post('/api/posts', {
          data: { content: `主页关联动态 ${i} ${RUN_ID} #${tag}` },
        });
        expect(res.status()).toBe(201);
      }
      const postRes = await seedCtx.request.post('/api/posts', {
        data: { content: `${likedMarker} 验证个人主页标签保留 #${tag}` },
      });
      expect(postRes.status()).toBe(201);
      targetPostId = (await postRes.json()).post.id;
    } finally {
      await seedCtx.close();
    }

    // Login reader and like + bookmark the target post
    const reader = await loginUserViaApi(
      page.request,
      readerEmail,
      readerNickname,
    );
    const likeRes = await page.request.post(`/api/posts/${targetPostId}/like`);
    expect(likeRes.status()).toBe(200);
    const bmRes = await page.request.post(
      `/api/posts/${targetPostId}/bookmark`,
    );
    expect(bmRes.status()).toBe(200);

    await page.setViewportSize({ width: 1280, height: 800 });
    const tracker = attachApiTracker(page);

    await page.goto('/profile');
    await expect(
      page.getByRole('heading', { name: readerNickname }),
    ).toBeVisible({ timeout: 10000 });

    // Switch to "点赞" tab
    const likesTab = page.getByRole('tab', { name: /点赞/ });
    await likesTab.click();
    await expect(likesTab).toHaveAttribute('data-state', 'active');
    const likedCard = page
      .locator('main article')
      .filter({ hasText: likedMarker })
      .first();
    await expect(likedCard).toBeVisible({ timeout: 10000 });

    // Reset network counters before opening post from "likes" tab
    tracker.reset();

    await likedCard
      .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
      .click();
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(300);

    // Return to ProfileView
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(detailView).toHaveCount(0);
    await page.waitForTimeout(300);

    await expect(likesTab).toHaveAttribute('data-state', 'active');
    await expect(likedCard).toBeVisible();
    expect(
      tracker.userProfile,
      '从个人主页 likes 标签页打开并返回帖子不应重拉 /api/users/:id',
    ).toEqual([]);
    expect(
      tracker.userActivity.filter((url) =>
        url.startsWith(`/api/users/${reader.id}/activity`),
      ),
      '从个人主页 likes 标签页打开并返回帖子不应重拉当前主页的 /api/users/:id/activity',
    ).toEqual([]);

    // Now test "收藏" tab as well
    const bookmarksTab = page.getByRole('tab', { name: /收藏/ });
    await bookmarksTab.click();
    await expect(bookmarksTab).toHaveAttribute('data-state', 'active');
    const bookmarkedCard = page
      .locator('main article')
      .filter({ hasText: likedMarker })
      .first();
    await expect(bookmarkedCard).toBeVisible({ timeout: 10000 });

    tracker.reset();
    await bookmarkedCard
      .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
      .click();
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(300);

    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(detailView).toHaveCount(0);
    await page.waitForTimeout(300);

    await expect(bookmarksTab).toHaveAttribute('data-state', 'active');
    expect(tracker.userProfile).toEqual([]);
    expect(
      tracker.userActivity.filter((url) =>
        url.startsWith(`/api/users/${reader.id}/activity`),
      ),
    ).toEqual([]);

    expect(pageErrors).toEqual([]);
  });

  test('AC-4: login, account switch, and logout each refresh feed flags and recommended users exactly once', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const userAEmail = makeEmail('switch-user-a');
    const userANick = `切换账号A${RUN_ID.slice(-4)}`;
    const userBEmail = makeEmail('switch-user-b');
    const userBNick = `切换账号B${RUN_ID.slice(-4)}`;
    const postMarker = `账号切换标记-${RUN_ID}`;

    // Seed target post with a separate author so User A and User B each call /api/auth/send-code only once (no 429 rate-limit)
    const ctxSeed = await browser.newContext();
    let targetPostId = '';
    try {
      await loginUserViaApi(
        ctxSeed.request,
        makeEmail('switch-seed-author'),
        `切换种子作者${RUN_ID.slice(-4)}`,
      );
      const createRes = await ctxSeed.request.post('/api/posts', {
        data: { content: `${postMarker} 验证账号切换后点赞收藏状态刷新` },
      });
      expect(createRes.status()).toBe(201);
      targetPostId = (await createRes.json()).post.id;
    } finally {
      await ctxSeed.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    const tracker = attachApiTracker(page);

    // Start anonymous on /
    await page.goto('/');
    const targetCard = page
      .locator('main article')
      .filter({ hasText: postMarker })
      .first();
    await expect(targetCard).toBeVisible({ timeout: 10000 });
    await expect(
      targetCard.getByRole('button', { name: '收藏' }),
    ).toBeVisible();

    // 1) Login as User A via UI AuthDialog
    tracker.reset();
    await page.getByRole('button', { name: '登录 / 注册' }).click();
    await page.locator('#auth-email').fill(userAEmail);
    await page.getByRole('button', { name: '获取验证码' }).click();
    await page.getByRole('button', { name: '一键填入' }).click();
    await page.locator('#auth-nickname').fill(userANick);
    await page.getByRole('button', { name: '验证并登录' }).click();

    // New user registration opens the skippable onboarding wizard; skip it to continue testing feed hydration
    const onboardingSkipBtn = page.getByTestId('onboarding-skip-all-btn');
    await expect(onboardingSkipBtn).toBeVisible({ timeout: 10000 });
    await onboardingSkipBtn.click();

    await expect(
      page.getByRole('button', { name: `个人资料 ${userANick}` }),
    ).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(400);

    expect(tracker.posts, '登录后应精确刷新 1 次 GET /api/posts').toHaveLength(
      1,
    );
    expect(
      tracker.recommendedUsers,
      '登录后应精确刷新 1 次 GET /api/discover/recommended-users',
    ).toHaveLength(1);

    // User A likes and bookmarks the target post
    await targetCard.getByRole('button', { name: '点赞' }).click();
    await expect(
      targetCard.getByRole('button', { name: '点赞' }),
    ).toContainText('1');
    await targetCard.getByRole('button', { name: '收藏' }).click();
    await expect(
      targetCard.getByRole('button', { name: '取消收藏' }),
    ).toBeVisible({ timeout: 10000 });
    // Confirm targetPostId is non-empty for sanity
    expect(targetPostId).toBeTruthy();

    // 2) Add & switch to User B via account menu -> AuthDialog
    tracker.reset();
    await page.getByRole('button', { name: `个人资料 ${userANick}` }).click();
    await page.getByRole('menuitem', { name: '添加其他账号' }).click();
    await page.locator('#auth-email').fill(userBEmail);
    await page.getByRole('button', { name: '获取验证码' }).click();
    await page.getByRole('button', { name: '一键填入' }).click();
    await page.locator('#auth-nickname').fill(userBNick);
    await page.getByRole('button', { name: '验证并登录' }).click();

    await expect(
      page.getByRole('button', { name: `个人资料 ${userBNick}` }),
    ).toBeVisible({ timeout: 10000 });
    await expect(targetCard.getByRole('button', { name: '收藏' })).toBeVisible({
      timeout: 10000,
    });
    await expect(
      targetCard.getByRole('button', { name: '点赞' }),
    ).not.toHaveClass(/(^|\s)text-danger-fg(\s|$)/);
    await page.waitForTimeout(400);

    expect(
      tracker.posts,
      '添加并切换账号后应精确刷新 1 次 GET /api/posts',
    ).toHaveLength(1);
    expect(
      tracker.recommendedUsers,
      '添加并切换账号后应精确刷新 1 次 GET /api/discover/recommended-users',
    ).toHaveLength(1);

    // 3) Switch back to User A via account menu
    tracker.reset();
    await page.getByRole('button', { name: `个人资料 ${userBNick}` }).click();
    await page.getByRole('menuitem', { name: new RegExp(userANick) }).click();

    await expect(
      page.getByRole('button', { name: `个人资料 ${userANick}` }),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      targetCard.getByRole('button', { name: '取消收藏' }),
    ).toBeVisible({ timeout: 10000 });
    await expect(targetCard.getByRole('button', { name: '点赞' })).toHaveClass(
      /(^|\s)text-danger-fg(\s|$)/,
    );
    await page.waitForTimeout(400);

    expect(
      tracker.posts,
      '切换回账号 A 后应精确刷新 1 次 GET /api/posts',
    ).toHaveLength(1);
    expect(
      tracker.recommendedUsers,
      '切换回账号 A 后应精确刷新 1 次 GET /api/discover/recommended-users',
    ).toHaveLength(1);

    // 4) Logout all accounts
    tracker.reset();
    await page.getByRole('button', { name: `个人资料 ${userANick}` }).click();
    await page.getByRole('menuitem', { name: '退出全部账号' }).click();

    await expect(page.getByRole('button', { name: '登录 / 注册' })).toBeVisible(
      {
        timeout: 10000,
      },
    );
    await expect(targetCard.getByRole('button', { name: '收藏' })).toBeVisible({
      timeout: 10000,
    });
    await expect(
      targetCard.getByRole('button', { name: '点赞' }),
    ).not.toHaveClass(/(^|\s)text-danger-fg(\s|$)/);
    await page.waitForTimeout(400);

    expect(
      tracker.posts,
      '退出登录后应精确刷新 1 次 GET /api/posts',
    ).toHaveLength(1);
    expect(
      tracker.recommendedUsers,
      '退出登录后应精确刷新 1 次 GET /api/discover/recommended-users',
    ).toHaveLength(1);

    expect(pageErrors).toEqual([]);
  });
});
