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

test.describe('Saved searches & local recent search history', () => {
  test('desktop: saves cloud search, persists across reload, supports keyboard navigation, and manages recent history', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const suffix = Date.now().toString(36).slice(-5);
    await loginUser(
      page.request,
      makeEmail('saved-search-desktop'),
      `搜索用户_${suffix}`,
    );

    await page.goto('/');

    const desktopInput = page.locator(
      'aside[aria-label="发现导航"] input[aria-label="搜索动态"]',
    );
    await expect(desktopInput).toBeVisible();

    // 1. Submit first search & save it to cloud
    await desktopInput.fill('TypeScript');
    await desktopInput.press('Enter');

    const filterBar = page.getByTestId('active-filter-bar');
    await expect(filterBar).toBeVisible();

    const saveBtn = page.getByTestId('save-current-search-button');
    await expect(saveBtn).toContainText('保存当前搜索');
    await saveBtn.click();
    await expect(saveBtn).toContainText('已保存');

    // 2. Submit second search so both saved & recent sections have items
    await desktopInput.fill('Cloudflare');
    await desktopInput.press('Enter');
    await expect(filterBar).toContainText('Cloudflare');

    // 3. Focus input with empty text to inspect both groups in dropdown
    await desktopInput.fill('');
    await desktopInput.click();

    const dropdown = page.getByTestId('desktop-search-suggestions');
    await expect(dropdown).toBeVisible();
    await expect(dropdown).toContainText('已保存搜索');
    await expect(dropdown).toContainText('最近搜索');
    await expect(dropdown).toContainText('TypeScript');
    await expect(dropdown).toContainText('Cloudflare');

    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({ path: '/tmp/desktop-search-dropdown.png' });
    }

    // 4. Keyboard ArrowDown + Enter selects first saved search (TypeScript)
    await desktopInput.press('ArrowDown');
    await desktopInput.press('Enter');
    await expect(desktopInput).toHaveValue('TypeScript');
    await expect(dropdown).toBeHidden();

    // 5. Reload page -> cloud saved search and local recent history persist
    await page.reload();
    await expect(desktopInput).toBeVisible();
    await desktopInput.fill('');
    await desktopInput.click();
    await expect(dropdown).toBeVisible();
    await expect(dropdown).toContainText('已保存搜索');
    await expect(dropdown).toContainText('TypeScript');

    // 6. Escape closes dropdown
    await desktopInput.press('Escape');
    await expect(dropdown).toBeHidden();

    // 7. Reopen and clear recent history
    await desktopInput.click();
    await expect(dropdown).toBeVisible();
    await dropdown.getByRole('button', { name: '清空最近搜索' }).click();
    await expect(
      dropdown.getByTestId('desktop-search-suggestions-recent-section'),
    ).toHaveCount(0);
  });

  test('mobile: displays saved and recent search dropdown cleanly without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const suffix = Date.now().toString(36).slice(-5);
    await loginUser(
      page.request,
      makeEmail('saved-search-mobile'),
      `移动搜索_${suffix}`,
    );

    // Pre-create a cloud saved search via API
    const saveRes = await page.request.post('/api/saved-searches', {
      data: { query: 'Workers', lang: 'en', label: 'Workers 英文动态' },
    });
    expect(saveRes.status()).toBe(201);

    await page.goto('/');

    const mobileInput = page.locator('main input[aria-label="搜索动态"]');
    await expect(mobileInput).toBeVisible();

    await mobileInput.fill('Hono');
    await mobileInput.press('Enter');
    await expect(page.getByTestId('active-filter-bar')).toContainText('Hono');

    await mobileInput.fill('');
    await mobileInput.click();

    const mobileDropdown = page.getByTestId('mobile-search-suggestions');
    await expect(mobileDropdown).toBeVisible();
    await expect(mobileDropdown).toContainText('已保存搜索');
    await expect(mobileDropdown).toContainText('Workers 英文动态');
    await expect(mobileDropdown).toContainText('最近搜索');
    await expect(mobileDropdown).toContainText('Hono');

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({ path: '/tmp/mobile-search-dropdown.png' });
    }
  });
});
