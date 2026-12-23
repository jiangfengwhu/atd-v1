import { expect, test } from '@playwright/test';

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

async function registerAndSignIn(
  page: import('@playwright/test').Page,
  email: string,
  nickname: string,
) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
}

test.describe('Semantic Toast/Banner, Three-State Theme Switcher & Subtle Scrollbars', () => {
  test('AC-1 & AC-3: CommunityPage semantic error/success Toast with dismiss, three-state ThemeSwitcher (desktop & 375px mobile), and subtle scrollbar rules', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `feedback-user-${suffix}@example.com`;
    await registerAndSignIn(page, email, `反馈测试_${suffix.slice(-4)}`);

    // Seed a post so we can trigger share (success toast) and like failure (error toast)
    const postRes = await page.request.post('/api/posts', {
      data: {
        content: `语义化反馈与三态主题测试动态 #UI规范 ${suffix}`,
      },
    });
    expect(postRes.status()).toBe(201);
    const { post } = (await postRes.json()) as { post: { id: string } };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/', { waitUntil: 'networkidle' });

    // 1. Desktop three-state ThemeSwitcher: light -> dark -> system (live media sync)
    const desktopSwitcher = page.getByTestId('theme-toggle');
    await expect(desktopSwitcher).toBeVisible();

    await page.getByTestId('theme-toggle-dark').click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    expect(
      await page.evaluate(() => localStorage.getItem('dev-community-theme')),
    ).toBe('dark');

    await page.getByTestId('theme-toggle-light').click();
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    expect(
      await page.evaluate(() => localStorage.getItem('dev-community-theme')),
    ).toBe('light');

    await page.getByTestId('theme-toggle-system').click();
    expect(
      await page.evaluate(() => localStorage.getItem('dev-community-theme')),
    ).toBe('system');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

    // 2. Semantic Toast: success (role="status") -> error (role="alert") -> manual dismiss
    const card = page.locator('article').filter({ hasText: suffix }).first();
    await expect(card).toBeVisible({ timeout: 10000 });

    // Trigger success toast via Share -> Copy link
    await card.getByRole('button', { name: '分享' }).click();
    await page.getByRole('menuitem', { name: /复制链接/ }).click();
    const statusToast = page.locator(
      'div[data-testid="app-toast"][role="status"][aria-live="polite"]',
    );
    await expect(statusToast).toBeVisible();
    await expect(statusToast).toHaveAttribute('data-toast-variant', 'success');

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/community-light-success-toast-theme.png',
      });
    }

    // Trigger error toast immediately after (verifying timer replacement + role="alert")
    await page.route(`**/api/posts/${post.id}/like`, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '点赞接口模拟故障' }),
      });
    });

    await card.getByRole('button', { name: '点赞' }).click();
    const alertToast = page.locator(
      'div[data-testid="app-toast"][role="alert"][aria-live="assertive"]',
    );
    await expect(alertToast).toBeVisible();
    await expect(alertToast).toHaveAttribute('data-toast-variant', 'error');
    await expect(alertToast).toContainText('点赞接口模拟故障');

    // Switch to dark mode to inspect error toast in dark theme too
    await page.getByTestId('theme-toggle-dark').click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.waitForTimeout(150);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/community-dark-error-toast-theme.png',
      });
    }

    // Manual dismiss button works
    const dismissBtn = page.getByTestId('app-toast-dismiss');
    await expect(dismissBtn).toHaveAttribute('aria-label', '关闭提示');
    await dismissBtn.click();
    await expect(page.getByTestId('app-toast')).toHaveCount(0);
    await page.unroute(`**/api/posts/${post.id}/like`);

    // 3. Subtle scrollbar CSS verification (not hidden globally; .scrollbar-none hides explicitly)
    const scrollbarStyles = await page.evaluate(() => {
      const bodyScrollbar = window.getComputedStyle(
        document.body,
      ).scrollbarWidth;
      const htmlScrollbar = window.getComputedStyle(
        document.documentElement,
      ).scrollbarWidth;
      return { bodyScrollbar, htmlScrollbar };
    });
    expect(scrollbarStyles.bodyScrollbar).toBe('thin');
    expect(scrollbarStyles.htmlScrollbar).toBe('thin');

    // 4. Mobile 375px three-state ThemeSwitcher menu & .scrollbar-none on MobileTopicsBar
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileToggle = page.getByTestId('mobile-theme-toggle');
    await expect(mobileToggle).toBeVisible();
    await mobileToggle.click();
    const mobileMenu = page.getByTestId('mobile-theme-toggle-menu');
    await expect(mobileMenu).toBeVisible();
    await expect(page.getByTestId('mobile-theme-toggle-light')).toBeVisible();
    await expect(page.getByTestId('mobile-theme-toggle-dark')).toBeVisible();
    await expect(page.getByTestId('mobile-theme-toggle-system')).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/community-mobile-theme-menu.png',
      });
    }

    await page.getByTestId('mobile-theme-toggle-system').click();
    await expect(mobileMenu).toBeHidden();
    expect(
      await page.evaluate(() => localStorage.getItem('dev-community-theme')),
    ).toBe('system');

    const mobileMetrics = await page.evaluate(() => {
      const header = document.querySelector('header');
      const headerRect = header?.getBoundingClientRect();
      const headerFits =
        Boolean(header) &&
        Boolean(headerRect) &&
        (header?.scrollWidth ?? 0) <= (header?.clientWidth ?? 0) &&
        (headerRect?.right ?? 999) <= 376;
      const topicsScroll = document.querySelector(
        '[data-testid="mobile-topics-bar"] .scrollbar-none',
      );
      const topicsScrollbarWidth = topicsScroll
        ? window.getComputedStyle(topicsScroll).scrollbarWidth
        : null;
      return { headerFits, topicsScrollbarWidth };
    });
    expect(mobileMetrics.headerFits).toBe(true);
    expect(mobileMetrics.topicsScrollbarWidth).toBe('none');

    expect(pageErrors).toEqual([]);
  });

  test('AC-2 & AC-3: AdminPage three-state ThemeSwitcher (login & dashboard), Toast for success, and dismissible danger Banner with default role="alert"', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/admin', { waitUntil: 'networkidle' });

    // 1. Admin login card theme menu supports light/dark/system
    const loginThemeBtn = page.getByTestId('admin-theme-toggle');
    await expect(loginThemeBtn).toBeVisible();
    await loginThemeBtn.click();
    await page.getByTestId('admin-theme-toggle-dark').click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await loginThemeBtn.click();
    await page.getByTestId('admin-theme-toggle-system').click();
    expect(
      await page.evaluate(() => localStorage.getItem('dev-community-theme')),
    ).toBe('system');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

    // Trigger login error -> dismissible Banner with default role="alert"
    await page.fill('#admin-password', 'wrong-password-123');
    await page.getByRole('button', { name: '进入后台' }).click();
    const loginAlert = page.getByRole('alert').filter({ hasText: /密码/ });
    await expect(loginAlert).toBeVisible();
    await loginAlert.getByRole('button', { name: '关闭提示' }).click();
    await expect(loginAlert).toHaveCount(0);

    // 2. Sign in to Admin dashboard
    await page.fill('#admin-password', 'admin');
    await page.getByRole('button', { name: '进入后台' }).click();
    await expect(
      page.getByRole('heading', { name: '社区管理后台' }),
    ).toBeVisible({ timeout: 10000 });

    // Dashboard header three-state segmented ThemeSwitcher
    await expect(page.getByTestId('admin-theme-toggle-light')).toBeVisible();
    await expect(page.getByTestId('admin-theme-toggle-dark')).toBeVisible();
    await expect(page.getByTestId('admin-theme-toggle-system')).toBeVisible();

    // Trigger password validation error -> dismissible Banner with role="alert"
    await page.fill('#cur-pwd', 'admin');
    await page.fill('#new-pwd', 'StrongPass123!');
    await page.fill('#confirm-pwd', '');
    await page.getByRole('button', { name: '更新管理员密码' }).click();
    const pwdAlert = page
      .getByRole('alert')
      .filter({ hasText: '请再次输入确认新密码' });
    await expect(pwdAlert).toBeVisible();

    // Trigger settings save -> global Toast with role="status"
    await page.getByRole('button', { name: '保存配置' }).click();
    const successToast = page.locator(
      'div[data-testid="app-toast"][role="status"][aria-live="polite"]',
    );
    await expect(successToast).toBeVisible();
    await expect(successToast).toContainText('配置已保存并即时生效');

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/admin-dashboard-toast-banner-theme.png',
      });
    }

    // Dismiss inline password error banner
    await pwdAlert.getByRole('button', { name: '关闭提示' }).click();
    await expect(pwdAlert).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });
});
