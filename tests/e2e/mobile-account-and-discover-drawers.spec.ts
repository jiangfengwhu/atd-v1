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

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('Mobile account dialog & discover drawer', () => {
  test('390px mobile header replaces 1-tap logout with avatar account dialog supporting multi-account switch and scoped logout', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });

    // Log in two accounts in the same browser context
    const acc1 = await loginUser(
      page.request,
      makeEmail('mob-acc1'),
      'Alice陈',
    );
    const acc2 = await loginUser(page.request, makeEmail('mob-acc2'), 'Bob林');
    expect(acc1.id).not.toBe(acc2.id);

    await page.goto('/');

    const mobileHeader = page.getByTestId('mobile-top-bar');
    await expect(mobileHeader).toBeVisible();

    // No 1-tap logout button in the mobile top bar
    await expect(
      mobileHeader.getByRole('button', { name: '退出登录' }),
    ).toHaveCount(0);

    // Avatar trigger is shown next to 发布动态
    const accountTrigger = page.getByTestId('mobile-account-trigger');
    await expect(accountTrigger).toBeVisible();
    await expect(accountTrigger).toHaveAttribute(
      'aria-label',
      `账号菜单 ${acc2.nickname}`,
    );

    // Open mobile account dialog
    await accountTrigger.click();
    const dialog = page.getByTestId('mobile-account-dialog');
    await expect(dialog).toBeVisible();

    // Lists both accounts and all required actions
    await expect(dialog.getByText('切换账号 (2/5)')).toBeVisible();
    await expect(dialog.getByText(acc1.nickname).first()).toBeVisible();
    await expect(dialog.getByText(acc2.nickname).first()).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '添加其他账号' }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '查看主页' }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '设置中心' }),
    ).toBeVisible();
    await expect(dialog.getByRole('button', { name: '编辑资料' })).toHaveCount(
      0,
    );
    await expect(
      dialog.getByRole('button', { name: '退出当前账号' }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '退出全部账号' }),
    ).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-account-dialog-light.png' });
    }

    // Switch to acc1
    await dialog
      .getByRole('button', { name: new RegExp(acc1.nickname) })
      .click();
    await expect(dialog).toBeHidden();
    await expect(accountTrigger).toHaveAttribute(
      'aria-label',
      `账号菜单 ${acc1.nickname}`,
    );

    // Reopen and log out current account -> switches back to acc2
    await accountTrigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '退出当前账号' }).click();
    await expect(dialog).toBeHidden();
    await expect(accountTrigger).toHaveAttribute(
      'aria-label',
      `账号菜单 ${acc2.nickname}`,
    );

    // Reopen with 1 remaining account -> shows single 退出登录 button
    await accountTrigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('切换账号 (1/5)')).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '退出登录' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: '退出登录' }).click();
    await expect(dialog).toBeHidden();

    // Logged out -> mobile top bar shows 登录 button
    await expect(
      mobileHeader.getByRole('button', { name: '登录' }),
    ).toBeVisible();
    await expect(accountTrigger).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('390px and 768px show discovery strip, discover drawer with topics & recommended users, follow toggle, and updated following empty state', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Date.now().toString().slice(-5);
    const topicTag = `移动发现${suffix}`;

    // Seed a creator with a tagged post so both trending topics & recommended users exist
    const ctxCreator = await browser.newContext();
    let creatorNickname = '';
    try {
      const creator = await loginUser(
        ctxCreator.request,
        makeEmail('mob-creator'),
        `创作者${suffix}`,
      );
      creatorNickname = creator.nickname;
      const postRes = await ctxCreator.request.post('/api/posts', {
        data: {
          content: `这是一条用于验证移动端发现抽屉与热门话题筛选的动态 #${topicTag} #前端架构`,
        },
      });
      expect(postRes.status()).toBe(201);
    } finally {
      await ctxCreator.close();
    }

    // 1) Guest at 390px: clicking follow in discover drawer triggers auth dialog
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const topicsBar = page.getByTestId('mobile-topics-bar');
    const discoverTrigger = page.getByTestId('mobile-discover-trigger');
    await expect(topicsBar).toBeVisible();
    await expect(discoverTrigger).toBeVisible();

    await discoverTrigger.click();
    const drawer = page.getByTestId('mobile-discover-drawer');
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole('heading', { name: '热门话题' }),
    ).toBeVisible();
    await expect(
      drawer.getByRole('heading', { name: '推荐关注' }),
    ).toBeVisible();
    const drawerSiteRssLink = drawer.getByTestId('site-rss-link');
    await expect(drawerSiteRssLink).toBeVisible();
    await expect(drawerSiteRssLink).toHaveAttribute('href', '/rss.xml');

    // Clicking follow while logged out opens login dialog
    const followBtnGuest = drawer.getByRole('button', { name: '关注' }).first();
    await expect(followBtnGuest).toBeVisible({ timeout: 10_000 });
    await followBtnGuest.click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    // 2) Logged-in user at 390px: capture light/dark screenshots, filter topic, follow creator, check following empty state
    await loginUser(page.request, makeEmail('mob-reader'), '读者小李');
    await page.goto('/');
    await expect(topicsBar).toBeVisible();
    await expect(discoverTrigger).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-feed-discover-light.png' });
    }

    // Open discover drawer and capture screenshot
    await discoverTrigger.click();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText(topicTag)).toBeVisible({ timeout: 10_000 });
    await expect(drawer.getByText(creatorNickname)).toBeVisible({
      timeout: 10_000,
    });

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-discover-drawer-light.png' });
    }

    // Select topic inside drawer -> updates activeTag, filters feed, closes drawer
    await drawer.getByRole('link', { name: new RegExp(topicTag) }).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(
      new RegExp(`/topics/${encodeURIComponent(topicTag)}$`),
    );

    // Clear tag filter via standalone topic header and check Following empty state
    await expect(page.getByTestId('topic-context-banner')).toBeVisible();
    await page.getByTestId('topic-back-btn').click();
    await page.getByRole('button', { name: '我的关注' }).click();

    await expect(page.getByText('关注的作者暂未发布动态')).toBeVisible();
    await expect(page.getByText(/右侧/)).toHaveCount(0);
    await expect(
      page.getByTestId('empty-following-starter-packs'),
    ).toBeVisible();
    await expect(page.getByTestId('empty-following-discover-btn')).toHaveCount(
      0,
    );

    // Opening discover drawer via top strip and following toggles button state
    await discoverTrigger.click();
    await expect(drawer).toBeVisible();
    const creatorRow = drawer.locator('li', { hasText: creatorNickname });
    await expect(creatorRow).toBeVisible({ timeout: 10_000 });
    const followBtn = creatorRow.getByRole('button', { name: '关注' });
    await followBtn.click();
    await expect(
      creatorRow.getByRole('button', { name: '已关注' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    // 3) Dark mode visual check at 390px
    await page.getByRole('link', { name: '最新' }).click();
    await page.getByTestId('mobile-theme-toggle').click();
    await page.getByTestId('mobile-theme-toggle-dark').click();
    await page.waitForTimeout(150);
    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-feed-discover-dark.png' });
      await discoverTrigger.click();
      await expect(drawer).toBeVisible();
      await page.screenshot({ path: '/tmp/mobile-discover-drawer-dark.png' });
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
    }

    // 4) Tablet 768px also displays discovery strip and discover drawer
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(topicsBar).toBeVisible();
    await expect(discoverTrigger).toBeVisible();
    await discoverTrigger.click();
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole('heading', { name: '热门话题' }),
    ).toBeVisible();
    await expect(
      drawer.getByRole('heading', { name: '推荐关注' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('390px mobile cold start skips desktop sidebar mount and recommended-users fetch, loads once on drawer open, shares state across reopen and resize to 1280px, and 1280px cold start fetches once', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Date.now().toString().slice(-5);
    const creatorNickname = `推荐作者${suffix}`;

    const ctxCreator = await browser.newContext();
    try {
      await loginUser(
        ctxCreator.request,
        makeEmail('mob-discover-creator'),
        creatorNickname,
      );
      const postRes = await ctxCreator.request.post('/api/posts', {
        data: {
          content: `用于验证移动端按需加载推荐作者的测试动态 #移动性能${suffix}`,
        },
      });
      expect(postRes.status()).toBe(201);
    } finally {
      await ctxCreator.close();
    }

    await loginUser(page.request, makeEmail('mob-discover-reader'), '测试读者');

    let recommendedUsersRequests = 0;
    await page.route('**/api/discover/recommended-users*', async (route) => {
      if (route.request().method() === 'GET') {
        recommendedUsersRequests += 1;
      }
      await route.continue();
    });

    // 1) 390px mobile cold start: 0 recommended-users requests and no desktop sidebar in DOM
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const discoverTrigger = page.getByTestId('mobile-discover-trigger');
    await expect(discoverTrigger).toBeVisible();
    await expect(page.locator('aside[aria-label="发现导航"]')).toHaveCount(0);
    expect(recommendedUsersRequests).toBe(0);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-cold-start-light.png' });
    }

    // 2) First open of MobileDiscoverDrawer: triggers exactly 1 request
    await discoverTrigger.click();
    const drawer = page.getByTestId('mobile-discover-drawer');
    await expect(drawer).toBeVisible();
    const targetRowInDrawer = drawer
      .locator('li', {
        has: page.getByRole('button', { name: '关注', exact: true }),
      })
      .first();
    await expect(targetRowInDrawer).toBeVisible({ timeout: 10_000 });
    expect(recommendedUsersRequests).toBe(1);

    const targetHref = await targetRowInDrawer
      .locator('a')
      .getAttribute('href');
    expect(targetHref).toBeTruthy();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/mobile-discover-drawer-opened-light.png',
      });
    }

    // Follow inside drawer
    const targetRowByHref = drawer.locator(`li:has(a[href="${targetHref}"])`);
    await targetRowByHref
      .getByRole('button', { name: '关注', exact: true })
      .click();
    await expect(
      targetRowByHref.getByRole('button', { name: '已关注', exact: true }),
    ).toBeVisible();

    // 3) Close and reopen drawer: 0 additional requests and follow state preserved
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await discoverTrigger.click();
    await expect(drawer).toBeVisible();
    await expect(
      drawer
        .locator(`li:has(a[href="${targetHref}"])`)
        .getByRole('button', { name: '已关注', exact: true }),
    ).toBeVisible();
    expect(recommendedUsersRequests).toBe(1);
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    // 4) Resize to 1280px desktop: mounts desktop sidebar reusing lifted state with 0 extra requests
    await page.setViewportSize({ width: 1280, height: 800 });
    const desktopSidebar = page.locator('aside[aria-label="发现导航"]');
    await expect(desktopSidebar).toBeVisible();
    await expect(
      desktopSidebar
        .locator(`li:has(a[href="${targetHref}"])`)
        .getByRole('button', { name: '已关注', exact: true }),
    ).toBeVisible();
    expect(recommendedUsersRequests).toBe(1);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/desktop-discover-sidebar-light.png',
      });
    }

    // 5) Fresh 1280px desktop cold start: triggers exactly 1 request and renders sidebar normally
    recommendedUsersRequests = 0;
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(desktopSidebar).toBeVisible();
    await expect(
      desktopSidebar.getByLabel('全局搜索动态、用户、话题与列表'),
    ).toBeVisible();
    await expect(
      desktopSidebar.getByRole('heading', { name: '推荐关注' }),
    ).toBeVisible();
    expect(recommendedUsersRequests).toBe(1);

    expect(pageErrors).toEqual([]);
  });

  test('390px mobile account dialog shows fixed skeleton while loading without shifting actions, and shows alert + retry on failure', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });

    const acc1 = await loginUser(
      page.request,
      makeEmail('mob-retry-1'),
      '移动成员甲',
    );
    const acc2 = await loginUser(
      page.request,
      makeEmail('mob-retry-2'),
      '移动成员乙',
    );
    expect(acc1.id).not.toBe(acc2.id);

    // 1) Slow response: skeleton placeholder keeps action items vertically stable
    let releaseSlowAccounts: () => void = () => {};
    const slowAccountsReady = new Promise<void>((resolve) => {
      releaseSlowAccounts = resolve;
    });
    await page.route('**/api/auth/accounts', async (route) => {
      await slowAccountsReady;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accounts: [
            {
              id: acc2.id,
              email: acc2.email,
              nickname: acc2.nickname,
              avatarSeed: 'seed-mob-2',
              avatarUrl: null,
              isActive: true,
            },
          ],
        }),
      });
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const accountTrigger = page.getByTestId('mobile-account-trigger');
    await expect(accountTrigger).toBeVisible({ timeout: 10_000 });
    await accountTrigger.click();

    const dialog = page.getByTestId('mobile-account-dialog');
    await expect(dialog).toBeVisible({ timeout: 5_000 });
    await expect(
      page.getByTestId('mobile-account-dialog-loading'),
    ).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/mobile-account-dialog-skeleton.png',
      });
    }

    const settingsBtn = page.getByTestId('mobile-account-settings-center-btn');
    const beforeBox = await settingsBtn.boundingBox();
    expect(beforeBox).not.toBeNull();

    releaseSlowAccounts();
    await expect(dialog.getByText('切换账号 (1/5)')).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByTestId('mobile-account-dialog-loading')).toHaveCount(
      0,
    );

    const afterBox = await settingsBtn.boundingBox();
    expect(afterBox).not.toBeNull();
    expect(
      Math.abs((afterBox?.y ?? 0) - (beforeBox?.y ?? 0)),
    ).toBeLessThanOrEqual(8);

    await page.unroute('**/api/auth/accounts');

    // 2) Error & retry recovery
    let shouldFail = true;
    await page.route('**/api/auth/accounts', async (route) => {
      if (shouldFail) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '获取账号列表失败' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(accountTrigger).toBeVisible({ timeout: 10_000 });
    await accountTrigger.click();
    await expect(dialog).toBeVisible({ timeout: 5_000 });

    const errorAlert = page.getByTestId('mobile-account-dialog-error');
    await expect(errorAlert).toBeVisible({ timeout: 5_000 });
    await expect(errorAlert).toHaveAttribute('role', 'alert');
    await expect(errorAlert).toContainText('获取账号列表失败');
    await expect(
      dialog.getByRole('button', { name: '退出全部账号' }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: '退出登录' }),
    ).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-account-dialog-error.png' });
    }

    shouldFail = false;
    await page.getByTestId('mobile-account-dialog-retry').click();

    await expect(dialog.getByText('切换账号 (2/5)')).toBeVisible({
      timeout: 5_000,
    });
    await expect(errorAlert).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: '退出当前账号' }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '退出全部账号' }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
