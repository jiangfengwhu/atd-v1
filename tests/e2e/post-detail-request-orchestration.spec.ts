import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

const RUN_ID = `detail-orch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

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

interface RequestLog {
  getPost: string[];
  recordView: string[];
  adminMe: string[];
  discoverTopics: string[];
  recommendedUsers: string[];
  tagListPosts: string[];
  authorActivity: string[];
  reset: () => void;
}

function attachRequestLog(page: Page): RequestLog {
  const log: RequestLog = {
    getPost: [],
    recordView: [],
    adminMe: [],
    discoverTopics: [],
    recommendedUsers: [],
    tagListPosts: [],
    authorActivity: [],
    reset() {
      this.getPost.length = 0;
      this.recordView.length = 0;
      this.adminMe.length = 0;
      this.discoverTopics.length = 0;
      this.recommendedUsers.length = 0;
      this.tagListPosts.length = 0;
      this.authorActivity.length = 0;
    },
  };

  page.on('request', (req) => {
    const url = new URL(req.url());
    const { pathname, search } = url;
    if (req.method() === 'GET') {
      if (/^\/api\/posts\/[^/]+$/.test(pathname)) {
        log.getPost.push(pathname);
      } else if (pathname === '/api/admin/me') {
        log.adminMe.push(pathname);
      } else if (pathname === '/api/discover/topics') {
        log.discoverTopics.push(`${pathname}${search}`);
      } else if (pathname === '/api/discover/recommended-users') {
        log.recommendedUsers.push(`${pathname}${search}`);
      } else if (pathname === '/api/posts' && url.searchParams.has('tag')) {
        log.tagListPosts.push(`${pathname}${search}`);
      } else if (/^\/api\/users\/[^/]+\/activity$/.test(pathname)) {
        log.authorActivity.push(`${pathname}${search}`);
      }
    } else if (
      req.method() === 'POST' &&
      /^\/api\/posts\/[^/]+\/view$/.test(pathname)
    ) {
      log.recordView.push(pathname);
    }
  });

  return log;
}

test.describe('PostDetailView request orchestration & DiscoverSidebar refresh isolation', () => {
  test('AC-1/2: view reporting does not refresh hidden sidebar; editing tag or deleting post defers refresh until returning to feed', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const author = await loginUserViaApi(
      page.request,
      makeEmail('sidebar-author'),
      `侧栏作者${RUN_ID.slice(-4)}`,
    );
    expect(author.id).toBeTruthy();

    const initialTag = `旧话题${RUN_ID.slice(-5)}`;
    const updatedTag = `新话题${RUN_ID.slice(-5)}`;
    const editPostMarker = `编辑标签验证-${RUN_ID}`;
    const deletePostMarker = `删除刷新验证-${RUN_ID}`;

    const editPostRes = await page.request.post('/api/posts', {
      data: { content: `${editPostMarker} 内容正文 #${initialTag}` },
    });
    expect(editPostRes.status()).toBe(201);
    const editPostId = ((await editPostRes.json()) as { post: { id: string } })
      .post.id;

    const deletePostRes = await page.request.post('/api/posts', {
      data: { content: `${deletePostMarker} 准备删除 #${initialTag}` },
    });
    expect(deletePostRes.status()).toBe(201);
    const deletePostId = (
      (await deletePostRes.json()) as { post: { id: string } }
    ).post.id;

    await page.setViewportSize({ width: 1280, height: 860 });
    const log = attachRequestLog(page);

    await page.goto('/');
    await expect(page.getByText(editPostMarker).first()).toBeVisible({
      timeout: 10000,
    });
    await page.waitForTimeout(400);

    // Clear initial feed load requests
    log.reset();

    // 1) Open post detail from feed -> recordPostView fires, but discover sidebar does NOT refresh
    const viewRecorded = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${editPostId}/view`) &&
        res.request().method() === 'POST',
    );
    await page
      .locator(`a[href="/posts/${encodeURIComponent(editPostId)}"]`)
      .first()
      .click();
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    expect((await viewRecorded).status()).toBe(200);
    await page.waitForTimeout(400);

    expect(log.recordView).toEqual([`/api/posts/${editPostId}/view`]);
    expect(
      log.discoverTopics,
      'recordPostView 不应触发隐藏侧边栏 /api/discover/topics 刷新',
    ).toEqual([]);
    expect(
      log.recommendedUsers,
      'recordPostView 不应触发隐藏侧边栏 /api/discover/recommended-users 刷新',
    ).toEqual([]);

    // 2) Edit post tags in detail -> discover refresh MUST be deferred while sidebar is hidden
    await detailView.getByTestId('edit-post-button').click();
    const editInput = detailView.getByTestId('edit-post-content-input');
    await expect(editInput).toBeVisible();
    await editInput.fill(`${editPostMarker} 已更新正文 #${updatedTag}`);
    const saveResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/posts/${editPostId}`) &&
        res.request().method() === 'PATCH',
    );
    await detailView.getByTestId('save-post-edit-btn').click();
    expect((await saveResPromise).status()).toBe(200);
    await expect(detailView.getByText(`#${updatedTag}`).first()).toBeVisible({
      timeout: 10000,
    });
    await page.waitForTimeout(400);

    expect(
      log.discoverTopics,
      '详情页编辑标签期间隐藏侧边栏不应立即请求 /api/discover/topics',
    ).toEqual([]);
    expect(
      log.recommendedUsers,
      '详情页编辑标签期间隐藏侧边栏不应立即请求 /api/discover/recommended-users',
    ).toEqual([]);

    // 3) Return to feed -> deferred discover refresh executes now
    const topicsRefreshPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/discover/topics') &&
        res.request().method() === 'GET',
    );
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(detailView).toHaveCount(0);
    expect((await topicsRefreshPromise).status()).toBe(200);
    await page.waitForTimeout(300);

    expect(log.discoverTopics.length).toBeGreaterThanOrEqual(1);
    expect(log.recommendedUsers.length).toBeGreaterThanOrEqual(1);

    // 4) Open second post and delete it -> returns to feed and refreshes discover topics
    log.reset();
    await page
      .locator(`a[href="/posts/${encodeURIComponent(deletePostId)}"]`)
      .first()
      .click();
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(300);
    expect(log.discoverTopics).toEqual([]);
    expect(log.recommendedUsers).toEqual([]);

    const topicsAfterDeletePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/discover/topics') &&
        res.request().method() === 'GET',
    );
    await detailView.getByRole('button', { name: '删除', exact: true }).click();
    await page.getByRole('button', { name: '确认删除' }).click();
    await expect(detailView).toHaveCount(0, { timeout: 10000 });
    expect((await topicsAfterDeletePromise).status()).toBe(200);

    expect(pageErrors).toEqual([]);
  });

  test('AC-3/4/5: guest skips adminMe, direct authed visit calls getPost once & caches adminMe, related posts load in parallel', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const rareTag = `并行推荐${RUN_ID.slice(-5)}`;
    const authorNick = `并行作者${RUN_ID.slice(-4)}`;
    const mainPostMarker = `并行主贴-${RUN_ID}`;
    const tagPeerMarker = `同标签动态-${RUN_ID}`;
    const authorExtra1Marker = `作者补足1-${RUN_ID}`;
    const authorExtra2Marker = `作者补足2-${RUN_ID}`;

    let mainPostId = '';
    let tagPeerPostId = '';
    let authorId = '';

    // Seed: 1 main post with #rareTag, 1 same-tag post (< 3), and 2 other posts by the same author
    const seedCtx = await browser.newContext();
    try {
      const author = await loginUserViaApi(
        seedCtx.request,
        makeEmail('parallel-author'),
        authorNick,
      );
      authorId = author.id;

      const extra1Res = await seedCtx.request.post('/api/posts', {
        data: { content: `${authorExtra1Marker} 无主标签的作者动态` },
      });
      expect(extra1Res.status()).toBe(201);

      const extra2Res = await seedCtx.request.post('/api/posts', {
        data: { content: `${authorExtra2Marker} 另一条作者动态` },
      });
      expect(extra2Res.status()).toBe(201);

      const peerRes = await seedCtx.request.post('/api/posts', {
        data: { content: `${tagPeerMarker} 同话题动态 #${rareTag}` },
      });
      expect(peerRes.status()).toBe(201);
      tagPeerPostId = ((await peerRes.json()) as { post: { id: string } }).post
        .id;

      const mainRes = await seedCtx.request.post('/api/posts', {
        data: { content: `${mainPostMarker} 主贴正文 #${rareTag}` },
      });
      expect(mainRes.status()).toBe(201);
      mainPostId = ((await mainRes.json()) as { post: { id: string } }).post.id;
    } finally {
      await seedCtx.close();
    }

    await page.setViewportSize({ width: 1280, height: 860 });

    // Intercept tag listPosts to delay it and prove author activity request starts BEFORE tag response finishes
    let tagResponseReleased = false;
    let authorRequestedBeforeTagFinished = false;
    let releaseTagRoute: (() => void) | null = null;
    const tagRouteHit = new Promise<void>((resolve) => {
      releaseTagRoute = resolve;
    });

    await page.route(
      (url) =>
        url.pathname === '/api/posts' &&
        url.searchParams.get('tag') === rareTag,
      async (route) => {
        releaseTagRoute?.();
        // Wait briefly to give parallel author request time to fire before tag response returns
        await new Promise((r) => setTimeout(r, 250));
        tagResponseReleased = true;
        await route.continue();
      },
    );

    page.on('request', (req) => {
      if (
        req.method() === 'GET' &&
        new URL(req.url()).pathname === `/api/users/${authorId}/activity` &&
        !tagResponseReleased
      ) {
        authorRequestedBeforeTagFinished = true;
      }
    });

    const log = attachRequestLog(page);

    // 1) Guest direct visit to /posts/:id -> 0 adminMe, 1 getPost, parallel related posts
    await page.goto(`/posts/${mainPostId}`);
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await tagRouteHit;

    // Verify merged related posts heading and order (tag peer first, then author posts)
    const relatedSection = detailView.getByRole('heading', {
      name: `#${rareTag} 与作者相关动态`,
    });
    await expect(relatedSection).toBeVisible({ timeout: 10000 });
    await expect(detailView.getByText(tagPeerMarker)).toBeVisible();
    await expect(detailView.getByText(authorExtra1Marker)).toBeVisible();
    await expect(detailView.getByText(authorExtra2Marker)).toBeVisible();
    await page.waitForTimeout(300);

    expect(
      authorRequestedBeforeTagFinished,
      '同标签与作者相关动态请求应并行发出，作者请求不应等待标签请求返回',
    ).toBe(true);
    expect(log.adminMe, '未登录访客打开帖子详情不应调用 api.adminMe()').toEqual(
      [],
    );
    expect(log.getPost, '未登录访客直达帖子详情应仅请求 1 次 getPost').toEqual([
      `/api/posts/${mainPostId}`,
    ]);

    // Remove delay route for next check
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // 2) Authenticated user direct visit to /posts/:id -> 1 getPost (no hydration duplicate), 1 adminMe
    await loginUserViaApi(
      page.request,
      makeEmail('authed-direct-reader'),
      `直达读者${RUN_ID.slice(-4)}`,
    );
    log.reset();

    await page.goto(`/posts/${mainPostId}`);
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByRole('button', { name: /个人资料 直达读者/ }),
    ).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(400);

    expect(
      log.getPost,
      '已登录用户直达 /posts/:id 不应因登录态初始化重复请求 getPost',
    ).toEqual([`/api/posts/${mainPostId}`]);
    expect(
      log.adminMe,
      '已登录用户打开详情页应仅请求 1 次 adminMe',
    ).toHaveLength(1);

    // 3) Navigating to another post reuses cached session adminMe (0 extra adminMe calls)
    await detailView
      .locator(`a[href="/posts/${encodeURIComponent(tagPeerPostId)}"]`)
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/posts/${tagPeerPostId}$`));
    await expect(detailView.getByText(tagPeerMarker).first()).toBeVisible({
      timeout: 10000,
    });
    await page.waitForTimeout(300);

    expect(
      log.adminMe,
      '同一会话内切换帖子不应重复调用 api.adminMe()',
    ).toHaveLength(1);

    expect(pageErrors).toEqual([]);
  });
});
