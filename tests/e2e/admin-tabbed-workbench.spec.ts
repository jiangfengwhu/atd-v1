import { expect, test } from '@playwright/test';

const ADMIN_TEST_PASSWORD =
  process.env.ADMIN_INITIAL_PASSWORD || 'e2e-test-admin-password-2026';

function parseRgbChannels(color: string): [number, number, number] {
  const match = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) {
    throw new Error(`Unable to parse RGB color: ${color}`);
  }
  return [
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2], 10),
    Number.parseInt(match[3], 10),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linearize = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(
  fg: [number, number, number],
  bg: [number, number, number],
): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test.describe('Admin Tabbed Workbench & Responsive/Contrast Refactor', () => {
  test('1. Default /admin lands on reports above the fold, syncs URL, supports keyboard navigation & preserves state', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    let settingsFetchCount = 0;
    page.on('request', (req) => {
      if (req.method() === 'GET' && req.url().includes('/api/admin/settings')) {
        settingsFetchCount += 1;
      }
    });

    // Default /admin opens reports tab above the fold
    await page.goto('/admin');
    const reportsSection = page.getByTestId('admin-reports-section');
    await expect(reportsSection).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('admin-stats-bar')).toBeVisible();
    await expect(page.getByTestId('admin-tab-reports')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByTestId('admin-tab-badge-reports')).toBeVisible();
    await expect(page.getByTestId('admin-tab-badge-tickets')).toBeVisible();

    const reportsBox = await reportsSection.boundingBox();
    expect(reportsBox).not.toBeNull();
    expect(reportsBox?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(480);

    await page.screenshot({
      path: '/tmp/admin-workbench-desktop-reports.png',
      animations: 'disabled',
    });

    // Mutate filter state in reports tab, switch away, and switch back without re-fetching dashboard init
    const initialSettingsFetches = settingsFetchCount;
    await page.getByTestId('report-status-filter-resolved').click();
    await expect(page.getByTestId('admin-tab-tickets')).toBeVisible();

    // Click through tabs and verify URL sync & sections
    await page.getByTestId('admin-tab-tickets').click();
    await expect(page).toHaveURL(/\/admin\?tab=tickets$/);
    await expect(
      page.getByTestId('admin-feedback-tickets-section'),
    ).toBeVisible();
    await expect(page.getByTestId('admin-reports-section')).toHaveCount(0);

    await page.getByTestId('admin-tab-posts').click();
    await expect(page).toHaveURL(/\/admin\?tab=posts$/);
    await expect(page.getByTestId('admin-posts-section')).toBeVisible();

    await page.getByTestId('admin-tab-trends').click();
    await expect(page).toHaveURL(/\/admin\?tab=trends$/);
    await expect(page.getByTestId('admin-trends-section')).toBeVisible();

    await page.getByTestId('admin-tab-settings').click();
    await expect(page).toHaveURL(/\/admin\?tab=settings$/);
    await expect(page.getByTestId('admin-settings-section')).toBeVisible();

    // Reload stays on settings tab
    await page.reload();
    await expect(page).toHaveURL(/\/admin\?tab=settings$/);
    await expect(page.getByTestId('admin-settings-section')).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByTestId('admin-tab-settings')).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Browser back returns to trends tab
    await page.goBack();
    await expect(page).toHaveURL(/\/admin\?tab=trends$/);
    await expect(page.getByTestId('admin-trends-section')).toBeVisible();

    // Keyboard navigation: ArrowLeft -> posts, Home -> reports, End -> settings
    const trendsTab = page.getByTestId('admin-tab-trends');
    await trendsTab.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('admin-tab-posts')).toBeFocused();
    await expect(page.getByTestId('admin-tab-posts')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page).toHaveURL(/\/admin\?tab=posts$/);

    await page.keyboard.press('Home');
    await expect(page.getByTestId('admin-tab-reports')).toBeFocused();
    await expect(page).toHaveURL(/\/admin\?tab=reports$/);

    await page.keyboard.press('End');
    await expect(page.getByTestId('admin-tab-settings')).toBeFocused();
    await expect(page).toHaveURL(/\/admin\?tab=settings$/);

    // Verify switching tabs did not re-trigger /api/admin/settings fetches beyond the explicit reload
    expect(settingsFetchCount).toBe(initialSettingsFetches + 1);

    // Invalid ?tab parameter automatically falls back to reports
    await page.goto('/admin?tab=nonexistent');
    await expect(page.getByTestId('admin-reports-section')).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByTestId('admin-tab-reports')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page).toHaveURL(/\/admin\?tab=reports$/);

    expect(pageErrors).toEqual([]);
  });

  test('2. Forced password rotation screen skips loadDashboard, hides tabs, and focuses #cur-pwd', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    const privilegedRequests: string[] = [];
    await page.route('**/api/admin/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          mustChangeDefaultPassword: true,
        }),
      });
    });
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (
        url.pathname.startsWith('/api/admin/') &&
        url.pathname !== '/api/admin/me' &&
        url.pathname !== '/api/admin/password'
      ) {
        privilegedRequests.push(url.pathname);
      }
    });

    await page.goto('/admin');
    const forcePanel = page.getByTestId('admin-force-password-change-panel');
    const pwdBanner = page.getByTestId('admin-default-pwd-banner');
    await expect(forcePanel).toBeVisible({ timeout: 10000 });
    await expect(pwdBanner).toBeVisible();
    await expect(page.locator('#cur-pwd')).toBeFocused();
    await expect(page.getByTestId('admin-tabs-nav')).toHaveCount(0);
    expect(privilegedRequests).toEqual([]);

    await page.screenshot({
      path: '/tmp/admin-force-password-change.png',
      animations: 'disabled',
    });
  });

  test('3. Responsive header & tablist have zero horizontal overflow at 375px and 640px', async ({
    page,
  }) => {
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    // 375px mobile viewport: compact menu ThemeSwitcher, no horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/admin');
    await expect(page.getByTestId('admin-reports-section')).toBeVisible({
      timeout: 10000,
    });

    const themeBtnMobile = page.getByTestId('admin-theme-toggle');
    await expect(themeBtnMobile).toBeVisible();
    await expect(themeBtnMobile).toHaveAttribute('aria-haspopup', 'menu');

    const overflow375 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow375.scrollWidth).toBeLessThanOrEqual(
      overflow375.clientWidth,
    );

    await page.screenshot({
      path: '/tmp/admin-workbench-mobile-375.png',
      animations: 'disabled',
    });

    // 640px tablet/sm viewport: segmented ThemeSwitcher, no horizontal overflow
    await page.setViewportSize({ width: 640, height: 800 });
    await expect(page.getByTestId('admin-theme-toggle-light')).toBeVisible();
    await expect(page.getByTestId('admin-theme-toggle-dark')).toBeVisible();
    await expect(page.getByTestId('admin-theme-toggle-system')).toBeVisible();

    const overflow640 = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow640.scrollWidth).toBeLessThanOrEqual(
      overflow640.clientWidth,
    );
  });

  test('4. trends-enabled-toggle active button meets WCAG AA 4.5:1 contrast in both light and dark modes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    await page.goto('/admin?tab=trends');
    const toggleBtn = page.getByTestId('trends-enabled-toggle');
    await expect(toggleBtn).toBeVisible({ timeout: 10000 });

    // Ensure toggle is in enabled state
    const isPressed = await toggleBtn.getAttribute('aria-pressed');
    if (isPressed !== 'true') {
      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    }

    // Light mode contrast check
    await page.getByTestId('admin-theme-toggle-light').click();
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    const lightColors = await toggleBtn.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    const lightRatio = contrastRatio(
      parseRgbChannels(lightColors.color),
      parseRgbChannels(lightColors.backgroundColor),
    );
    expect(lightRatio).toBeGreaterThanOrEqual(4.5);

    // Dark mode contrast check
    await page.getByTestId('admin-theme-toggle-dark').click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    const darkColors = await toggleBtn.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    const darkRatio = contrastRatio(
      parseRgbChannels(darkColors.color),
      parseRgbChannels(darkColors.backgroundColor),
    );
    expect(darkRatio).toBeGreaterThanOrEqual(4.5);

    await page.screenshot({
      path: '/tmp/admin-workbench-dark-trends.png',
      animations: 'disabled',
    });

    // Reset theme back to light/system
    await page.getByTestId('admin-theme-toggle-system').click();
  });
});
