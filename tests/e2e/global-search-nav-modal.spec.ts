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

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe('全端导航常驻搜索入口与上下文无损全局搜索浮层', () => {
  test('桌面端非首页按 / 或点击侧栏搜索入口打开全局搜索浮层，Esc/遮罩关闭保持上下文与焦点，提交/点击联想可直达并支持返回', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-5);
    const targetTag = `全局搜索话题${suffix}`;
    const targetUserNickname = `联想创作者${suffix}`;
    const searchableKeyword = `命令面板检索词${suffix}`;

    // Seed another user + searchable post with topic
    const seedCtx = await browser.newContext();
    let targetUserId: string;
    let detailPostId: string;
    try {
      const seededUser = await loginUser(
        seedCtx.request,
        makeEmail('global-search-target'),
        targetUserNickname,
      );
      targetUserId = seededUser.id;
      const postRes = await seedCtx.request.post('/api/posts', {
        data: {
          content: `${searchableKeyword} 这是用于验证非首页全局搜索浮层与上下文保留的长动态内容。\n\n#${targetTag}`,
        },
      });
      expect(postRes.status()).toBe(201);
      detailPostId = (await postRes.json()).post.id as string;
    } finally {
      await seedCtx.close();
    }

    // Login viewer
    await loginUser(
      page.request,
      makeEmail('global-search-viewer'),
      `搜索体验者${suffix}`,
    );

    // 1. Navigate directly to Post Detail view (non-feed view without inline search box)
    await page.goto(`/posts/${detailPostId}`, {
      waitUntil: 'domcontentloaded',
    });
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 15000 });

    // Desktop left nav search trigger is visible on non-feed view
    const desktopNavSearchBtn = page.getByTestId('desktop-nav-search-trigger');
    await expect(desktopNavSearchBtn).toBeVisible();

    // 2. Press '/' on Post Detail -> opens GlobalSearchModal WITHOUT navigating to feed
    await page.keyboard.press('/');
    const modal = page.getByTestId('global-search-modal');
    const modalInput = page.getByTestId('global-search-modal-input');
    await expect(modal).toBeVisible({ timeout: 10000 });
    await expect(modalInput).toBeFocused({ timeout: 5000 });
    expect(new URL(page.url()).pathname).toBe(`/posts/${detailPostId}`);

    // Typing '/' inside modal input inserts '/' normally without re-triggering toggle
    await page.keyboard.type('a/b');
    await expect(modalInput).toHaveValue('a/b');
    await modalInput.fill('');

    // Capture desktop screenshot of GlobalSearchModal on Post Detail
    await page.screenshot({
      path: '/tmp/global-search-desktop-modal.png',
    });

    // 3. Press Esc -> closes modal cleanly, stays on Post Detail (no redirect to '/')
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    expect(new URL(page.url()).pathname).toBe(`/posts/${detailPostId}`);
    await expect(detailView).toBeVisible();

    // 4. Typing '/' inside detail comment composer inserts '/' without opening modal
    const commentTextarea = detailView.getByTestId('comment-mention-textarea');
    await expect(commentTextarea).toBeVisible({ timeout: 10000 });
    await commentTextarea.click();
    await page.keyboard.type('评论中的斜杠/');
    await expect(commentTextarea).toHaveValue('评论中的斜杠/');
    await expect(modal).not.toBeVisible();

    // Blur comment textarea and click sidebar search button -> focus restores to trigger on Esc
    await desktopNavSearchBtn.click();
    await expect(modal).toBeVisible({ timeout: 10000 });
    await expect(modalInput).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    await expect(desktopNavSearchBtn).toBeFocused();

    // 5. Open via sidebar button, click backdrop overlay -> closes without leaving detail view
    await desktopNavSearchBtn.click();
    await expect(modal).toBeVisible();
    await page.mouse.click(20, 20);
    await expect(modal).toBeHidden();
    expect(new URL(page.url()).pathname).toBe(`/posts/${detailPostId}`);

    // 6. Open via '/', search keyword and press Enter -> navigates to SearchResultsView, Back returns to detail
    await page.keyboard.press('/');
    await expect(modal).toBeVisible();
    await modalInput.fill(searchableKeyword);
    await page.keyboard.press('Enter');
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(/\/search\?/);
    await expect(page.getByText(searchableKeyword).first()).toBeVisible({
      timeout: 15000,
    });

    // Browser Back returns to original Post Detail view
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/posts/${detailPostId}$`));
    await expect(detailView).toBeVisible({ timeout: 10000 });

    // 7. Open modal on detail view, wait for entity suggestion (user), click suggested user -> navigates to user profile
    await desktopNavSearchBtn.click();
    await expect(modal).toBeVisible();
    await modalInput.fill(targetUserNickname);
    const suggestions = page.getByTestId('global-search-modal-suggestions');
    const suggestedUserBtn = suggestions
      .getByRole('option', { name: new RegExp(targetUserNickname) })
      .first();
    await expect(suggestedUserBtn).toBeVisible({ timeout: 10000 });
    await suggestedUserBtn.click();
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/users/${targetUserId}$`));

    // 8. On Profile view, pressing '/' also opens GlobalSearchModal; clicking suggested topic navigates to topic feed
    await page.keyboard.press('/');
    await expect(modal).toBeVisible();
    await modalInput.fill(targetTag);
    const suggestedTopicBtn = suggestions
      .getByRole('option', { name: new RegExp(`#${targetTag}`) })
      .first();
    await expect(suggestedTopicBtn).toBeVisible({ timeout: 10000 });
    await suggestedTopicBtn.click();
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(
      new RegExp(`/topics/${encodeURIComponent(targetTag)}`),
    );

    // 9. On Feed (home), pressing '/' still focuses the visible desktop inline search box directly
    const desktopInlineSearch = page
      .locator(
        'aside[aria-label="发现导航"] input[aria-label="全局搜索动态、用户、话题与列表"]',
      )
      .first();
    await expect(desktopInlineSearch).toBeVisible({ timeout: 10000 });
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await page.keyboard.press('/');
    await expect(desktopInlineSearch).toBeFocused();
    await expect(modal).not.toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('平板端左侧栏与移动端顶部栏在二级页面均提供常驻搜索入口并可一键打开浮层（移动端底部保持 5 项）', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Date.now().toString().slice(-5);
    await loginUser(
      page.request,
      makeEmail('global-search-responsive'),
      `多端用户${suffix}`,
    );

    // 1. Tablet viewport (768x1024): left sidebar visible, right DiscoverSidebar hidden
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/notifications', { waitUntil: 'domcontentloaded' });

    const tabletNavSearchBtn = page.getByTestId('desktop-nav-search-trigger');
    await expect(tabletNavSearchBtn).toBeVisible({ timeout: 15000 });
    await tabletNavSearchBtn.click();

    const modal = page.getByTestId('global-search-modal');
    const modalInput = page.getByTestId('global-search-modal-input');
    await expect(modal).toBeVisible({ timeout: 10000 });
    await expect(modalInput).toBeFocused();
    await page.screenshot({
      path: '/tmp/global-search-tablet-modal.png',
    });
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
    expect(new URL(page.url()).pathname).toBe('/notifications');

    // 2. Mobile viewport (390x844): top bar search icon visible, bottom nav stays 5 items
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bookmarks', { waitUntil: 'domcontentloaded' });

    const mobileTopSearchBtn = page.getByTestId('mobile-top-search-trigger');
    await expect(mobileTopSearchBtn).toBeVisible({ timeout: 15000 });

    const mobileBottomNavLinks = page.locator('nav[aria-label="移动端导航"] a');
    await expect(mobileBottomNavLinks).toHaveCount(5);

    await page.screenshot({
      path: '/tmp/global-search-mobile-topbar.png',
    });

    await mobileTopSearchBtn.click();
    await expect(modal).toBeVisible({ timeout: 10000 });
    await expect(modalInput).toBeFocused();

    await page.screenshot({
      path: '/tmp/global-search-mobile-modal.png',
    });

    // Submit query from mobile modal -> enters SearchResultsView
    await modalInput.fill('React');
    await page.keyboard.press('Enter');
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(/\/search\?.*q=React/);

    expect(pageErrors).toEqual([]);
  });
});
