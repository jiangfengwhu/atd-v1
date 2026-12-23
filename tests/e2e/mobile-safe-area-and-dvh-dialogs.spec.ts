import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

function requireBox(
  box: { x: number; y: number; width: number; height: number } | null,
  label: string,
): { x: number; y: number; width: number; height: number } {
  expect(box, `${label} should have a bounding box`).not.toBeNull();
  if (!box) {
    throw new Error(`${label} bounding box was null`);
  }
  return box;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Global safe-area variables & mobile dvh dialogs/drawers', () => {
  test('viewport-fit=cover and safe-area offsets apply cleanly on 375x667 and 390x844 without overlapping bottom nav', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await loginUser(page.request, makeEmail('safe-area'), '安全区测试用户');
    for (let i = 1; i <= 5; i += 1) {
      const res = await page.request.post('/api/posts', {
        data: {
          content: `安全区与底部留白验证动态 #${i} - 确保最后一条动态卡片不被移动端底部导航栏遮挡。`,
        },
      });
      expect(res.status()).toBe(201);
    }

    for (const viewport of [
      { width: 375, height: 667 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');

      // 1. Verify viewport-fit=cover in <meta name="viewport">
      const viewportMeta = await page
        .locator('meta[name="viewport"]')
        .getAttribute('content');
      expect(viewportMeta).toContain('viewport-fit=cover');

      const bottomNav = page.getByRole('navigation', { name: '移动端导航' });
      const mobileTopBar = page.getByTestId('mobile-top-bar');
      const feedSortBar = page.getByTestId('feed-sort-bar');
      const mainWrapper = page.locator('.pb-mobile-nav-safe').first();

      await expect(bottomNav).toBeVisible();
      await expect(mobileTopBar).toBeVisible();
      await expect(feedSortBar).toBeVisible();

      // Default safe-area insets (0px in headless Chromium)
      const defaultMetrics = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="移动端导航"]');
        const wrapper = document.querySelector('.pb-mobile-nav-safe');
        const header = document.querySelector('[data-testid="mobile-top-bar"]');
        const sortBar = document.querySelector('[data-testid="feed-sort-bar"]');
        return {
          navPb: nav
            ? Number.parseFloat(getComputedStyle(nav).paddingBottom)
            : -1,
          wrapperPb: wrapper
            ? Number.parseFloat(getComputedStyle(wrapper).paddingBottom)
            : -1,
          headerH: header ? header.getBoundingClientRect().height : -1,
          sortTop: sortBar
            ? Number.parseFloat(getComputedStyle(sortBar).top)
            : -1,
        };
      });
      expect(Math.round(defaultMetrics.navPb)).toBe(8);
      expect(Math.round(defaultMetrics.wrapperPb)).toBe(80);
      expect(Math.round(defaultMetrics.headerH)).toBe(56);
      expect(Math.round(defaultMetrics.sortTop)).toBe(56);

      // Simulate notched / home-indicator device safe areas (top 44px, bottom 34px)
      await page.evaluate(() => {
        document.documentElement.style.setProperty('--safe-area-top', '44px');
        document.documentElement.style.setProperty(
          '--safe-area-bottom',
          '34px',
        );
      });

      // Trigger a Toast via Share -> 复制链接 on first visible post
      const firstShareBtn = page
        .locator('main article:visible')
        .first()
        .getByRole('button', { name: '分享' });
      await firstShareBtn.click();
      await page.getByRole('menuitem', { name: /复制链接/ }).click();
      const toast = page.getByTestId('app-toast');
      await expect(toast).toBeVisible();

      const safeAreaMetrics = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="移动端导航"]');
        const wrapper = document.querySelector('.pb-mobile-nav-safe');
        const header = document.querySelector('[data-testid="mobile-top-bar"]');
        const sortBar = document.querySelector('[data-testid="feed-sort-bar"]');
        const toastContainer = document.querySelector('.bottom-toast-safe');
        return {
          navPb: nav
            ? Number.parseFloat(getComputedStyle(nav).paddingBottom)
            : -1,
          navTop: nav ? nav.getBoundingClientRect().top : -1,
          wrapperPb: wrapper
            ? Number.parseFloat(getComputedStyle(wrapper).paddingBottom)
            : -1,
          headerH: header ? header.getBoundingClientRect().height : -1,
          sortTop: sortBar
            ? Number.parseFloat(getComputedStyle(sortBar).top)
            : -1,
          toastBottom: toastContainer
            ? Number.parseFloat(getComputedStyle(toastContainer).bottom)
            : -1,
          toastBoxBottom: toastContainer
            ? toastContainer.getBoundingClientRect().bottom
            : -1,
        };
      });

      expect(Math.round(safeAreaMetrics.navPb)).toBe(42); // 8px + 34px
      expect(Math.round(safeAreaMetrics.wrapperPb)).toBe(114); // 80px + 34px
      expect(Math.round(safeAreaMetrics.headerH)).toBe(100); // 56px + 44px
      expect(Math.round(safeAreaMetrics.sortTop)).toBe(100); // 56px + 44px
      expect(Math.round(safeAreaMetrics.toastBottom)).toBe(114); // 80px + 34px
      expect(safeAreaMetrics.toastBoxBottom).toBeLessThanOrEqual(
        safeAreaMetrics.navTop + 1,
      );

      if (shouldCapture && viewport.width === 390) {
        await page.screenshot({ path: '/tmp/mobile-safe-area-feed.png' });
      }

      // Scroll to page bottom and verify last visible article is above bottom nav
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(150);
      const lastArticleBox = requireBox(
        await page.locator('main article:visible').last().boundingBox(),
        'lastArticle',
      );
      const bottomNavBox = requireBox(
        await bottomNav.boundingBox(),
        'bottomNav',
      );
      expect(lastArticleBox.y + lastArticleBox.height).toBeLessThanOrEqual(
        bottomNavBox.y + 2,
      );

      // Reset CSS overrides
      await page.evaluate(() => {
        document.documentElement.style.removeProperty('--safe-area-top');
        document.documentElement.style.removeProperty('--safe-area-bottom');
      });
      await expect(mainWrapper).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });

  test('mobile input dialogs use top-sheet dvh layout under soft-keyboard viewport and discover drawer uses bottom-sheet', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const ctxPeer = await browser.newContext();
    try {
      await loginUser(page.request, makeEmail('mob-dlg-me'), '弹窗测试甲');
      await loginUser(ctxPeer.request, makeEmail('mob-dlg-peer'), '弹窗测试乙');
      const postRes = await page.request.post('/api/posts', {
        data: {
          content:
            '用于测试移动端输入弹窗与私信分享弹窗动态视口的动态 #前端工程',
        },
      });
      expect(postRes.status()).toBe(201);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      await expect(page.getByTestId('mobile-account-trigger')).toBeVisible();

      // 1. ComposeDialog on mobile: top-aligned sheet
      await page
        .getByTestId('mobile-top-bar')
        .getByRole('button', { name: '发布动态' })
        .click();
      const composeDialog = page.getByRole('dialog');
      await expect(composeDialog).toBeVisible();
      await expect(composeDialog).toHaveAttribute('data-mobile-layout', 'top');
      await expect(composeDialog.getByText('发布动态')).toBeVisible();

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/mobile-compose-dialog-top.png' });
      }

      // Compress viewport to simulate mobile soft keyboard (390x440)
      await page.setViewportSize({ width: 390, height: 440 });
      await page.waitForTimeout(150);

      const composeBox = requireBox(
        await composeDialog.boundingBox(),
        'composeDialog',
      );
      expect(composeBox.y).toBeGreaterThanOrEqual(0);
      expect(composeBox.y).toBeLessThanOrEqual(24);
      expect(composeBox.y + composeBox.height).toBeLessThanOrEqual(442);

      // Submit button is scrollable into view and visible inside compressed viewport
      const submitBtn = composeDialog.getByRole('button', { name: '立即发布' });
      await submitBtn.scrollIntoViewIfNeeded();
      await expect(submitBtn).toBeVisible();

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/mobile-compose-dialog-keyboard.png',
        });
      }

      await page.keyboard.press('Escape');
      await expect(composeDialog).toBeHidden();

      // 2. MobileDiscoverDrawer: bottom-sheet drawer at 390x844
      await page.setViewportSize({ width: 390, height: 844 });
      const discoverTrigger = page.getByTestId('mobile-discover-trigger');
      await expect(discoverTrigger).toBeVisible();
      await discoverTrigger.click();

      const discoverDrawer = page.getByTestId('mobile-discover-drawer');
      await expect(discoverDrawer).toBeVisible();
      await expect(discoverDrawer).toHaveAttribute(
        'data-mobile-layout',
        'drawer',
      );
      const drawerBox = requireBox(
        await discoverDrawer.boundingBox(),
        'discoverDrawer',
      );
      expect(Math.round(drawerBox.width)).toBe(390);
      expect(
        Math.abs(drawerBox.y + drawerBox.height - 844),
      ).toBeLessThanOrEqual(2);
      expect(drawerBox.height).toBeLessThanOrEqual(Math.ceil(844 * 0.85) + 2);

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/mobile-discover-drawer-bottom.png',
        });
      }

      await page.keyboard.press('Escape');
      await expect(discoverDrawer).toBeHidden();

      // 3. ShareViaDmDialog under compressed soft-keyboard viewport
      const shareBtn = page
        .locator('main article:visible')
        .first()
        .getByRole('button', { name: '分享' });
      await shareBtn.click();
      await page.getByRole('menuitem', { name: /通过私信发送/ }).click();

      const shareDialog = page.getByRole('dialog');
      await expect(shareDialog).toBeVisible();
      await expect(shareDialog).toHaveAttribute('data-mobile-layout', 'top');

      await page.setViewportSize({ width: 390, height: 440 });
      await page.waitForTimeout(150);

      const shareBox = requireBox(
        await shareDialog.boundingBox(),
        'shareDialog',
      );
      expect(shareBox.y).toBeGreaterThanOrEqual(0);
      expect(shareBox.y + shareBox.height).toBeLessThanOrEqual(442);

      const shareSubmitBtn = shareDialog.getByRole('button', { name: /^发送/ });
      await shareSubmitBtn.scrollIntoViewIfNeeded();
      await expect(shareSubmitBtn).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(shareDialog).toBeHidden();

      // 4. NewDmDialog under compressed soft-keyboard viewport
      await page.goto('/messages');
      await page.getByTestId('messages-empty-new-dm-button').click();
      const newDmDialog = page.getByTestId('new-dm-dialog');
      await expect(newDmDialog).toBeVisible();
      await expect(newDmDialog).toHaveAttribute('data-mobile-layout', 'top');
      await expect(page.getByTestId('new-dm-search-input')).toBeFocused();

      const newDmBox = requireBox(
        await newDmDialog.boundingBox(),
        'newDmDialog',
      );
      expect(newDmBox.y).toBeGreaterThanOrEqual(0);
      expect(newDmBox.y + newDmBox.height).toBeLessThanOrEqual(442);

      await page.keyboard.press('Escape');
      await expect(newDmDialog).toBeHidden();

      // 5. Desktop 1280x800 regression check: centered dialog, Escape close, md:pb-0 / md:top-0
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/');
      await expect(page.getByTestId('feed-sort-bar')).toBeVisible();

      const desktopMetrics = await page.evaluate(() => {
        const wrapper = document.querySelector('.pb-mobile-nav-safe');
        const sortBar = document.querySelector('[data-testid="feed-sort-bar"]');
        return {
          wrapperPb: wrapper
            ? Number.parseFloat(getComputedStyle(wrapper).paddingBottom)
            : -1,
          sortTop: sortBar
            ? Number.parseFloat(getComputedStyle(sortBar).top)
            : -1,
        };
      });
      expect(desktopMetrics.wrapperPb).toBe(0);
      expect(desktopMetrics.sortTop).toBe(0);

      await page.getByRole('button', { name: '发布动态' }).first().click();
      const desktopCompose = page.getByRole('dialog');
      await expect(desktopCompose).toBeVisible();
      const desktopBox = requireBox(
        await desktopCompose.boundingBox(),
        'desktopCompose',
      );
      expect(
        Math.abs(desktopBox.x + desktopBox.width / 2 - 640),
      ).toBeLessThanOrEqual(6);
      expect(
        Math.abs(desktopBox.y + desktopBox.height / 2 - 400),
      ).toBeLessThanOrEqual(6);

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/desktop-compose-dialog-center.png',
        });
      }

      await page.keyboard.press('Escape');
      await expect(desktopCompose).toBeHidden();

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxPeer.close();
    }
  });
});
