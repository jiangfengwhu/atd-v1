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
      'aside[aria-label="发现导航"] input[aria-label="全局搜索动态、用户、话题与列表"]',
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

    const mobileInput = page.locator(
      'main input[aria-label="全局搜索动态、用户、话题与列表"]',
    );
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

  test('desktop: combobox WAI-ARIA semantics, full criteria badges, keyboard scroll sync, index clamping, and Tab blur close', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const suffix = Date.now().toString(36).slice(-5);
    await loginUser(
      page.request,
      makeEmail('saved-search-a11y'),
      `无障碍搜索_${suffix}`,
    );

    // Pre-create 9 saved searches so the dropdown exceeds max-h-80 and requires scrolling
    for (let i = 1; i <= 8; i += 1) {
      const res = await page.request.post('/api/saved-searches', {
        data: {
          query: `长列表检索条目_${i}_${suffix}`,
          has: i % 2 === 0 ? 'poll' : 'image',
          domain: `example${i}.dev`,
          label: `长列表检索条目 #${i}`,
        },
      });
      expect(res.status()).toBe(201);
    }

    const richRes = await page.request.post('/api/saved-searches', {
      data: {
        query: 'Cloudflare',
        author: 'me',
        since: '2026-05-01',
        until: '2026-05-31',
        lang: 'en',
        has: 'media,link',
        exclude: '广告',
        mentions: 'me',
        domain: 'github.com',
        label: 'Cloudflare 全量徽章',
      },
    });
    expect(richRes.status()).toBe(201);

    await page.goto('/');

    const desktopInput = page.locator(
      'aside[aria-label="发现导航"] input[aria-label="全局搜索动态、用户、话题与列表"]',
    );
    await expect(desktopInput).toBeVisible();
    await expect(desktopInput).toHaveAttribute('role', 'combobox');
    await expect(desktopInput).toHaveAttribute('aria-autocomplete', 'list');
    await expect(desktopInput).toHaveAttribute('aria-haspopup', 'listbox');
    await expect(desktopInput).toHaveAttribute('aria-expanded', 'false');

    // Open dropdown
    await desktopInput.click();
    const dropdown = page.getByTestId('desktop-search-suggestions');
    await expect(dropdown).toBeVisible();
    await expect(desktopInput).toHaveAttribute('aria-expanded', 'true');

    const listboxId = await desktopInput.getAttribute('aria-controls');
    expect(listboxId).toBeTruthy();

    const listbox = dropdown.locator(`[id="${listboxId}"][role="listbox"]`);
    await expect(listbox).toBeVisible();

    // Verify all 8 criteria badges are visible on the rich saved search
    await expect(listbox).toContainText('Cloudflare 全量徽章');
    await expect(listbox).toContainText('含图');
    await expect(listbox).toContainText('含链接');
    await expect(listbox).toContainText('作者:我自己');
    await expect(listbox).toContainText('排除:广告');
    await expect(listbox).toContainText('提及:我自己');
    await expect(listbox).toContainText('域名:github.com');
    await expect(listbox).toContainText('起始:2026-05-01');
    await expect(listbox).toContainText('截止:2026-05-31');

    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({
        path: '/tmp/desktop-search-combobox-badges.png',
      });
    }

    // ArrowDown through all items: aria-activedescendant tracks option IDs and scrolls container
    const options = listbox.locator('[role="option"]');
    const optionCount = await options.count();
    expect(optionCount).toBeGreaterThanOrEqual(9);

    for (let step = 0; step < optionCount; step += 1) {
      await desktopInput.press('ArrowDown');
    }

    const lastActiveId = await desktopInput.getAttribute(
      'aria-activedescendant',
    );
    expect(lastActiveId).toBe(`${listboxId}-option-${optionCount - 1}`);
    const lastOption = listbox.locator(`[id="${lastActiveId}"]`);
    await expect(lastOption).toHaveAttribute('aria-selected', 'true');

    // Verify the listbox scrolled down so the last option is within the scrollable viewport
    const scrollMetrics = await listbox.evaluate((el) => ({
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(
      scrollMetrics.clientHeight,
    );
    expect(scrollMetrics.scrollTop).toBeGreaterThan(0);

    // Deleting the last saved search while it is highlighted clamps activeSuggestionIndex
    const lastDeleteBtn = dropdown.locator('button[title="取消保存"]').last();
    await lastDeleteBtn.click();
    await expect(options).toHaveCount(optionCount - 1);
    const clampedActiveId = await desktopInput.getAttribute(
      'aria-activedescendant',
    );
    expect(clampedActiveId).toBe(`${listboxId}-option-${optionCount - 2}`);

    // Pressing Tab out of the search container closes the dropdown automatically
    await desktopInput.focus();
    // Tab once moves to FeedFilterTrigger inside searchContainerRef; Tab again leaves container
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(dropdown).toBeHidden();
    await expect(desktopInput).toHaveAttribute('aria-expanded', 'false');
  });
});
