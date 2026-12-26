import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginViaApi(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('设置中心列表深链、局部错误边界隔离与移动端导航加固', () => {
  test('从 /settings/lists 跳转列表时间线使用 listId 参数，且直接访问旧版 /?list= 向后兼容', async ({
    browser,
  }) => {
    const ownerCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const memberCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });

    try {
      await loginViaApi(
        ownerCtx.request,
        makeEmail('settings-list-owner'),
        '列表深链测试员',
      );
      const member = await loginViaApi(
        memberCtx.request,
        makeEmail('settings-list-member'),
        '列表成员作者',
      );

      const listPostContent = `自定义列表专属动态-${Date.now()}`;
      const postRes = await memberCtx.request.post('/api/posts', {
        data: { content: listPostContent },
      });
      expect(postRes.status()).toBe(201);

      const createListRes = await ownerCtx.request.post('/api/lists', {
        data: {
          name: '前端观察清单',
          description: '用于验证设置中心列表深链跳转',
        },
      });
      expect(createListRes.status()).toBe(201);
      const createdListJson = (await createListRes.json()) as {
        list: { id: string; name: string };
      };
      const listId = createdListJson.list.id;

      const addMemberRes = await ownerCtx.request.post(
        `/api/lists/${encodeURIComponent(listId)}/members`,
        { data: { userId: member.id } },
      );
      expect(addMemberRes.status()).toBe(200);

      const page = await ownerCtx.newPage();
      const accountRequests: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/api/auth/accounts')) {
          accountRequests.push(req.url());
        }
      });

      // 1. 进入 /settings/lists 并点击「查看时间线」
      await page.goto('/settings/lists', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('settings-section-lists')).toBeVisible({
        timeout: 10_000,
      });

      // 设置页不再发起冗余的 /api/auth/accounts 请求
      expect(accountRequests).toHaveLength(0);

      const viewTimelineBtn = page.getByTestId(
        'lists-manager-view-timeline-btn',
      );
      await expect(viewTimelineBtn).toBeVisible({ timeout: 10_000 });
      await viewTimelineBtn.click();

      // 验证地址栏为规范的 /?listId=<id> 且展示该列表时间线动态
      await expect(page).toHaveURL(
        new RegExp(`/\\?listId=${encodeURIComponent(listId)}$`),
        { timeout: 10_000 },
      );
      await expect(page.getByText(listPostContent)).toBeVisible({
        timeout: 10_000,
      });

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/settings-lists-deeplink-timeline.png',
          fullPage: false,
        });
      }

      // 2. 直接访问历史遗留的 /?list=<id> 链接，验证向后兼容解析 listId 并请求目标列表时间线
      const legacyFeedRequestPromise = page.waitForRequest((req) => {
        if (!req.url().includes('/api/posts')) return false;
        const url = new URL(req.url());
        return url.searchParams.get('listId') === listId;
      });
      await page.goto(`/?list=${encodeURIComponent(listId)}`, {
        waitUntil: 'domcontentloaded',
      });
      await legacyFeedRequestPromise;
      await expect(page.getByText(listPostContent)).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await ownerCtx.close();
      await memberCtx.close();
    }
  });

  test('单个设置分区渲染异常仅展示局部 section 错误卡片，顶栏与导航保持可用且切换分区立即恢复', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();

    try {
      await loginViaApi(
        ctx.request,
        makeEmail('settings-err-boundary'),
        '错误隔离测试员',
      );

      // 模拟定时发布面板懒加载模块异常
      await page.route('**/assets/ScheduledPostsDialog-*.js', (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/javascript',
          body: 'throw new Error("Simulated scheduled panel chunk crash");',
        }),
      );

      await page.goto('/settings/profile', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('settings-section-profile')).toBeVisible({
        timeout: 10_000,
      });

      // 切换到定时发布分区触发错误边界
      await page.getByTestId('settings-nav-scheduled').click();
      await expect(page).toHaveURL(/\/settings\/scheduled$/);

      const sectionFallback = page.getByTestId('error-boundary-section');
      await expect(sectionFallback).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('error-boundary-page')).toHaveCount(0);

      // 页面仅保留顶栏的单个 h1，不出现全屏错误页的嵌套 h1
      await expect(page.locator('h1')).toHaveCount(1);

      // 顶栏与侧边导航保持完整可见可点击
      await expect(page.getByTestId('settings-back-home-btn')).toBeVisible();
      await expect(page.getByTestId('settings-desktop-nav')).toBeVisible();

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/settings-section-error-boundary.png',
          fullPage: false,
        });
      }

      // 切换到其他设置分区，ErrorBoundary 通过 resetKeys 自动重置恢复正常
      await page.getByTestId('settings-nav-lists').click();
      await expect(page).toHaveURL(/\/settings\/lists$/);
      await expect(page.getByTestId('error-boundary-section')).toHaveCount(0);
      await expect(page.getByTestId('settings-section-lists')).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await ctx.close();
    }
  });

  test('移动端深链访问尾部设置分区时横向导航隐藏滚动条并自动聚焦，吸顶顶栏适配安全区且无冗余 listAccounts 请求', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 667 },
    });
    const page = await ctx.newPage();

    try {
      await loginViaApi(
        ctx.request,
        makeEmail('settings-mobile-nav'),
        '移动导航测试员',
      );

      const accountRequests: string[] = [];
      page.on('request', (req) => {
        if (req.url().includes('/api/auth/accounts')) {
          accountRequests.push(req.url());
        }
      });

      await page.goto('/settings/scheduled', { waitUntil: 'domcontentloaded' });
      const mobileNav = page.getByTestId('settings-mobile-nav');
      const scheduledPill = page.getByTestId('settings-mobile-nav-scheduled');
      await expect(mobileNav).toBeVisible({ timeout: 10_000 });
      await expect(scheduledPill).toBeVisible();

      // 1. 不发起冗余的 listAccounts 请求
      expect(accountRequests).toHaveLength(0);

      // 2. 隐藏原生滚动条类存在
      await expect(mobileNav).toHaveClass(/scrollbar-none/);

      // 3. 尾部激活项自动滚动进入可视区域
      await expect
        .poll(async () => {
          return page.evaluate(() => {
            const nav = document.querySelector(
              '[data-testid="settings-mobile-nav"]',
            );
            const pill = document.querySelector(
              '[data-testid="settings-mobile-nav-scheduled"]',
            );
            if (!nav || !pill) return false;
            const navRect = nav.getBoundingClientRect();
            const pillRect = pill.getBoundingClientRect();
            return (
              nav.scrollLeft > 0 &&
              pillRect.left >= navRect.left - 2 &&
              pillRect.right <= navRect.right + 2
            );
          });
        })
        .toBe(true);

      // 4. 吸顶顶栏适配移动端顶部安全区
      const defaultHeaderMetrics = await page.evaluate(() => {
        const header = document.querySelector('header');
        return {
          paddingTop: header
            ? Number.parseFloat(getComputedStyle(header).paddingTop)
            : -1,
          height: header ? header.getBoundingClientRect().height : -1,
        };
      });
      expect(Math.round(defaultHeaderMetrics.paddingTop)).toBe(0);

      await page.evaluate(() => {
        document.documentElement.style.setProperty('--safe-area-top', '44px');
      });

      const safeHeaderMetrics = await page.evaluate(() => {
        const header = document.querySelector('header');
        return {
          paddingTop: header
            ? Number.parseFloat(getComputedStyle(header).paddingTop)
            : -1,
          height: header ? header.getBoundingClientRect().height : -1,
        };
      });
      expect(Math.round(safeHeaderMetrics.paddingTop)).toBe(44);
      expect(Math.round(safeHeaderMetrics.height)).toBeGreaterThanOrEqual(100);

      if (shouldCapture) {
        await page.evaluate(() => {
          document.documentElement.style.removeProperty('--safe-area-top');
        });
        await page.waitForTimeout(100);
        await page.screenshot({
          path: '/tmp/settings-mobile-nav-scheduled.png',
          fullPage: false,
        });
      }
    } finally {
      await ctx.close();
    }
  });
});
