import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode: string };
  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return (await verifyRes.json()) as {
    user: { id: string; nickname: string; email: string };
  };
}

test.describe
  .serial('Shared useFollowToggle hook behavior', () => {
    test('1. 个人主页头部：乐观更新、快速连击防重、失败回滚与 401 回滚', async ({
      browser,
    }) => {
      const targetCtx = await browser.newContext();
      const target = await loginUser(
        targetCtx.request,
        makeEmail('follow-target'),
        '被关注作者',
      );
      await targetCtx.close();

      const viewerCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const page = await viewerCtx.newPage();
      await loginUser(page.request, makeEmail('follow-viewer'), '测试观察者');

      await page.goto(`/users/${encodeURIComponent(target.user.id)}`);
      const followBtn = page
        .locator('main')
        .getByRole('button', { name: /^(关注|已关注)$/ })
        .first();
      await expect(followBtn).toBeVisible({ timeout: 10000 });
      await expect(followBtn).toHaveText(/关注/);

      // 1a. Slow request + rapid click dedup
      let followRequestCount = 0;
      let releaseRequest!: () => void;
      const requestGate = new Promise<void>((resolve) => {
        releaseRequest = resolve;
      });

      const routePattern = `**/api/users/${encodeURIComponent(target.user.id)}/follow`;
      await page.route(routePattern, async (route) => {
        if (route.request().method() === 'POST') {
          followRequestCount += 1;
          await requestGate;
        }
        await route.continue();
      });

      await followBtn.click();
      // Optimistic state: button text switches to 已关注 and is disabled while in-flight
      await expect(followBtn).toHaveText(/已关注/);
      await expect(followBtn).toBeDisabled();
      // Force a second click while in-flight to verify inFlightRef dedup
      await followBtn.click({ force: true });
      expect(followRequestCount).toBe(1);

      releaseRequest();
      await expect(followBtn).toBeEnabled({ timeout: 5000 });
      await expect(followBtn).toHaveText(/已关注/);
      expect(followRequestCount).toBe(1);

      await page.unroute(routePattern);

      // 1b. Server error (500) rolls back optimistic state and shows error toast
      await page.route(routePattern, async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '关注服务暂时不可用' }),
          });
          return;
        }
        await route.continue();
      });

      await followBtn.click();
      await expect(page.getByText('关注服务暂时不可用')).toBeVisible({
        timeout: 5000,
      });
      await expect(followBtn).toHaveText(/已关注/);
      await expect(followBtn).toBeEnabled();
      await page.unroute(routePattern);

      // 1c. 401 unauthorized rolls back optimistic state and triggers auth dialog
      await page.route(routePattern, async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ error: '登录状态已过期' }),
          });
          return;
        }
        await route.continue();
      });

      await followBtn.click();
      await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden({ timeout: 5000 });
      await expect(followBtn).toHaveText(/已关注/);

      await viewerCtx.close();
    });

    test('2. 个人主页关注弹窗：同步本人 followingCount、失败回滚与服务端不一致修正', async ({
      browser,
    }) => {
      const targetCtx = await browser.newContext();
      const target = await loginUser(
        targetCtx.request,
        makeEmail('modal-target'),
        '弹窗目标作者',
      );
      await targetCtx.close();

      const viewerCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const page = await viewerCtx.newPage();
      const viewer = await loginUser(
        page.request,
        makeEmail('modal-viewer'),
        '弹窗测试用户',
      );

      // Pre-follow target via API so they appear in viewer's following modal
      const preFollowRes = await page.request.post(
        `/api/users/${encodeURIComponent(target.user.id)}/follow`,
      );
      expect(preFollowRes.status()).toBe(200);

      await page.goto(`/users/${encodeURIComponent(viewer.user.id)}`);
      const followingCountBtn = page
        .locator('main button')
        .filter({ hasText: /^\d+\s*关注$/ })
        .first();
      await expect(followingCountBtn).toBeVisible({ timeout: 10000 });
      await expect(followingCountBtn).toContainText('1');

      // Open following modal
      await followingCountBtn.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible({ timeout: 5000 });
      const modalFollowBtn = dialog
        .getByRole('button', { name: /^(关注|已关注)$/ })
        .first();
      await expect(modalFollowBtn).toHaveText(/已关注/);

      const routePattern = `**/api/users/${encodeURIComponent(target.user.id)}/follow`;

      // 2a. Failure rolls back modal button and self followingCount
      await page.route(routePattern, async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '取消关注失败' }),
          });
          return;
        }
        await route.continue();
      });

      await modalFollowBtn.click();
      await expect(page.getByText('取消关注失败')).toBeVisible({
        timeout: 5000,
      });
      await expect(modalFollowBtn).toHaveText(/已关注/);
      await expect(followingCountBtn).toContainText('1');
      await page.unroute(routePattern);

      // 2b. Server returns following=true when optimistic unfollow expected false -> reconciles count back to 1
      await page.route(routePattern, async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true,
              following: true,
              followersCount: 1,
              followingCount: 1,
            }),
          });
          return;
        }
        await route.continue();
      });

      await modalFollowBtn.click();
      await expect(modalFollowBtn).toHaveText(/已关注/);
      await expect(followingCountBtn).toContainText('1');
      await page.unroute(routePattern);

      // 2c. Real unfollow succeeds -> modal button becomes 关注 and self followingCount becomes 0
      await modalFollowBtn.click();
      await expect(modalFollowBtn).toHaveText(/关注/);
      await expect(followingCountBtn).toContainText('0');

      await viewerCtx.close();
    });

    test('3. 发现侧边栏：未登录触发登录弹窗、已登录关注乐观更新与失败回滚', async ({
      browser,
    }) => {
      // Ensure there is at least one recommended author by creating a user with a post
      const authorCtx = await browser.newContext();
      await loginUser(
        authorCtx.request,
        makeEmail('discover-author'),
        '发现推荐作者',
      );
      await authorCtx.request.post('/api/posts', {
        data: { content: `发现侧边栏推荐作者测试动态 ${Date.now()}` },
      });
      await authorCtx.close();

      // 3a. Unauthenticated user clicking follow opens auth dialog without calling API
      const anonCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const anonPage = await anonCtx.newPage();
      let anonFollowCalls = 0;
      await anonPage.route('**/api/users/*/follow', async (route) => {
        anonFollowCalls += 1;
        await route.continue();
      });

      await anonPage.goto('/');
      const sidebarSection = anonPage
        .locator('section')
        .filter({ hasText: '推荐关注' })
        .first();
      await expect(sidebarSection).toBeVisible({ timeout: 10000 });
      const anonFollowBtn = sidebarSection
        .getByRole('button', { name: /^关注$/ })
        .first();
      await expect(anonFollowBtn).toBeVisible({ timeout: 10000 });
      await anonFollowBtn.click();
      await expect(anonPage.getByRole('dialog')).toBeVisible({ timeout: 5000 });
      expect(anonFollowCalls).toBe(0);
      await anonCtx.close();

      // 3b. Logged-in user: failure rolls back, then real follow succeeds
      const userCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const page = await userCtx.newPage();
      await loginUser(
        page.request,
        makeEmail('discover-viewer'),
        '侧边栏测试者',
      );
      await page.goto('/');

      const loggedInSidebar = page
        .locator('section')
        .filter({ hasText: '推荐关注' })
        .first();
      await expect(loggedInSidebar).toBeVisible({ timeout: 10000 });
      const sidebarFollowBtn = loggedInSidebar
        .getByRole('button', { name: /^关注$/ })
        .first();
      await expect(sidebarFollowBtn).toBeVisible({ timeout: 10000 });

      // Failure rollback
      await page.route('**/api/users/*/follow', async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '推荐关注失败测试' }),
          });
          return;
        }
        await route.continue();
      });

      await sidebarFollowBtn.click();
      await expect(page.getByText('推荐关注失败测试')).toBeVisible({
        timeout: 5000,
      });
      await expect(sidebarFollowBtn).toHaveText(/^关注$/);
      await page.unroute('**/api/users/*/follow');

      // Successful follow
      const firstItem = loggedInSidebar.locator('li').first();
      const firstItemBtn = firstItem
        .getByRole('button', { name: /^(关注|已关注)$/ })
        .first();
      await firstItemBtn.click();
      await expect(firstItemBtn).toHaveText(/已关注/, { timeout: 5000 });

      await userCtx.close();
    });
  });
