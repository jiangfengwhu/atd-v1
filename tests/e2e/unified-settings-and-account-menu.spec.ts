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

test.describe
  .serial('统一设置中心路由、隐私/安全边界与多账号菜单滚动保护', () => {
    test('未登录访问 /settings/privacy 展示登录引导并可返回社区首页', async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await ctx.newPage();

      try {
        const res = await page.goto('/settings/privacy', {
          waitUntil: 'domcontentloaded',
        });
        expect(res?.status()).toBe(200);

        await expect(page.getByTestId('settings-page')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('settings-auth-gate')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('settings-auth-login-btn')).toBeVisible();
        await expect(page.getByTestId('settings-auth-home-btn')).toBeVisible();

        await page.getByTestId('settings-auth-home-btn').click();
        await expect(page).toHaveURL(/\/$/);
      } finally {
        await ctx.close();
      }
    });

    test('已登录用户可经设置中心遍历 7 个子路由、直达刷新、前进/后退，并验证隐私与安全边界及双端菜单对齐', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
      });
      const page = await ctx.newPage();

      try {
        const email = makeEmail('settings-main');
        const nickname = '设置中心测试员';
        await loginViaApi(ctx.request, email, nickname);

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const desktopTrigger = page.getByRole('button', {
          name: `个人资料 ${nickname}`,
        });
        await expect(desktopTrigger).toBeVisible({ timeout: 10_000 });
        await desktopTrigger.click();

        const desktopMenu = page.getByTestId('desktop-account-menu');
        await expect(desktopMenu).toBeVisible({ timeout: 5_000 });

        // 桌面端账号菜单精简为单一设置中心入口，不再展示 6 个旧设置弹窗入口
        await expect(
          desktopMenu.getByRole('menuitem', { name: '添加其他账号' }),
        ).toBeVisible();
        await expect(
          desktopMenu.getByRole('menuitem', { name: '查看主页' }),
        ).toBeVisible();
        await expect(
          page.getByTestId('desktop-account-settings-center-btn'),
        ).toContainText('设置中心');
        await expect(
          page.getByTestId('desktop-account-safety-lists-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('desktop-account-security-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('desktop-account-data-export-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('desktop-account-user-lists-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('desktop-account-notification-settings-btn'),
        ).toHaveCount(0);
        await expect(
          desktopMenu.getByRole('menuitem', { name: '编辑资料' }),
        ).toHaveCount(0);
        await expect(desktopMenu).not.toContainText('隐私与安全');

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/desktop-account-menu-simplified.png',
            fullPage: false,
          });
        }

        // 点击「设置中心」进入 /settings/profile
        await page.getByTestId('desktop-account-settings-center-btn').click();
        await expect(page).toHaveURL(/\/settings\/profile$/);
        await expect(page.getByTestId('settings-page')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('settings-section-profile')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByText('展示昵称')).toBeVisible({
          timeout: 10_000,
        });

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/settings-center-desktop.png',
            fullPage: false,
          });
        }

        // 1) 账号与安全 (/settings/security)：仅含活跃设备/绑定邮箱/停用与注销，不含私密账号开关与无障碍卡片
        await page.getByTestId('settings-nav-security').click();
        await expect(page).toHaveURL(/\/settings\/security$/);
        await expect(
          page.getByTestId('settings-section-security'),
        ).toBeVisible();
        await expect(page.getByTestId('security-tab-sessions')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('security-tab-email')).toBeVisible();
        await expect(page.getByTestId('security-tab-lifecycle')).toBeVisible();
        await expect(page.getByTestId('private-account-switch')).toHaveCount(0);
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toHaveCount(0);
        await page.getByTestId('security-tab-email').click();
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toHaveCount(0);
        await page.getByTestId('security-tab-lifecycle').click();
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toHaveCount(0);

        // 2) 隐私与屏蔽 (/settings/privacy)：默认展示私密与审批，不再渲染无障碍与语言偏好卡片
        await page.getByTestId('settings-nav-privacy').click();
        await expect(page).toHaveURL(/\/settings\/privacy$/);
        await expect(
          page.getByTestId('settings-section-privacy'),
        ).toBeVisible();
        await expect(page.getByTestId('safety-tab-privacy')).toBeVisible({
          timeout: 10_000,
        });
        await page.getByTestId('safety-group-filtering').click();
        await expect(page.getByTestId('safety-tab-blocks')).toBeVisible();
        await expect(page.getByTestId('safety-tab-mutes')).toBeVisible();
        await expect(page.getByTestId('safety-tab-words')).toBeVisible();
        await expect(page.getByTestId('safety-tab-threads')).toBeVisible();
        await expect(page.getByTestId('safety-tab-hidden-posts')).toBeVisible();
        await page.getByTestId('safety-group-account-privacy').click();
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toHaveCount(0);
        await expect(page.getByTestId('language-preferences-card')).toHaveCount(
          0,
        );

        const privateSwitch = page.getByTestId('private-account-switch');
        await expect(privateSwitch).toBeVisible({ timeout: 10_000 });
        await expect(privateSwitch).toHaveAttribute('aria-checked', 'false');
        await privateSwitch.click();
        await expect(privateSwitch).toHaveAttribute('aria-checked', 'true', {
          timeout: 10_000,
        });

        if (captureScreenshots) {
          await page.evaluate(() => {
            document.documentElement.classList.add('dark');
          });
          await page.waitForTimeout(150);
          await page.screenshot({
            path: '/tmp/settings-center-privacy-dark.png',
            fullPage: false,
          });
          await page.evaluate(() => {
            document.documentElement.classList.remove('dark');
          });
        }

        // 3) 内容与发帖偏好 (/settings/feed)：聚焦关注流过滤、已隐藏转发账号、默认发帖策略与语言偏好（不再包含外观与无障碍卡片）
        const feedNav = page.getByTestId('settings-nav-feed');
        await expect(feedNav).toContainText('内容与发帖偏好');
        await feedNav.click();
        await expect(page).toHaveURL(/\/settings\/feed$/);
        await expect(page.getByTestId('settings-section-feed')).toBeVisible({
          timeout: 10_000,
        });
        await expect(
          page.getByTestId('following-feed-preferences-panel'),
        ).toBeVisible({ timeout: 10_000 });
        await expect(page.getByTestId('posting-defaults-card')).toBeVisible();
        await expect(
          page.getByTestId('language-preferences-card'),
        ).toBeVisible();
        await expect(page.getByTestId('display-preferences-card')).toHaveCount(
          0,
        );
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toHaveCount(0);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/settings-center-feed-content-prefs.png',
            fullPage: true,
          });
        }

        // 3.5) 外观与无障碍 (/settings/appearance)：承接主题切换、展示偏好与无障碍偏好
        const appearanceNav = page.getByTestId('settings-nav-appearance');
        await expect(appearanceNav).toContainText('外观与无障碍');
        await appearanceNav.click();
        await expect(page).toHaveURL(/\/settings\/appearance$/);
        await expect(
          page.getByTestId('settings-section-appearance'),
        ).toBeVisible({ timeout: 10_000 });
        await expect(page.getByTestId('appearance-theme-card')).toBeVisible();
        await expect(
          page.getByTestId('display-preferences-card'),
        ).toBeVisible();
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toBeVisible();

        // 4) 遍历其余 4 个子路由：notifications / export / lists / scheduled
        for (const section of [
          'notifications',
          'export',
          'lists',
          'scheduled',
        ] as const) {
          await page.getByTestId(`settings-nav-${section}`).click();
          await expect(page).toHaveURL(new RegExp(`/settings/${section}$`));
          await expect(
            page.getByTestId(`settings-section-${section}`),
          ).toBeVisible({ timeout: 10_000 });
        }

        // 4) 浏览器后退 / 前进
        await page.goBack();
        await expect(page).toHaveURL(/\/settings\/lists$/);
        await expect(page.getByTestId('settings-section-lists')).toBeVisible();

        await page.goForward();
        await expect(page).toHaveURL(/\/settings\/scheduled$/);
        await expect(
          page.getByTestId('settings-section-scheduled'),
        ).toBeVisible();

        // 5) 直达刷新 /settings/privacy，验证状态持久化与 HTTP 200
        const directRes = await page.goto('/settings/privacy', {
          waitUntil: 'domcontentloaded',
        });
        expect(directRes?.status()).toBe(200);
        await expect(
          page.getByTestId('private-account-switch'),
        ).toHaveAttribute('aria-checked', 'true', { timeout: 10_000 });

        // 6) 点击返回社区按钮回到首页
        await page.getByTestId('settings-back-home-btn').click();
        await expect(page).toHaveURL(/\/$/);

        // 7) 移动端 (375x667) 账号抽屉菜单对齐 & 移动端设置中心横向分段导航无溢出
        await page.setViewportSize({ width: 375, height: 667 });
        const mobileTrigger = page.getByTestId('mobile-account-trigger');
        await expect(mobileTrigger).toBeVisible({ timeout: 10_000 });
        await mobileTrigger.click();

        const mobileDialog = page.getByTestId('mobile-account-dialog');
        await expect(mobileDialog).toBeVisible({ timeout: 5_000 });
        await expect(
          mobileDialog.getByRole('button', { name: '添加其他账号' }),
        ).toBeVisible();
        await expect(
          mobileDialog.getByRole('button', { name: '查看主页' }),
        ).toBeVisible();
        await expect(
          page.getByTestId('mobile-account-settings-center-btn'),
        ).toContainText('设置中心');
        await expect(
          page.getByTestId('mobile-account-safety-lists-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('mobile-account-security-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('mobile-account-data-export-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('mobile-account-user-lists-btn'),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('mobile-account-notification-settings-btn'),
        ).toHaveCount(0);
        await expect(
          mobileDialog.getByRole('button', { name: '编辑资料' }),
        ).toHaveCount(0);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/mobile-account-menu-simplified.png',
            fullPage: false,
          });
        }

        await page.getByTestId('mobile-account-settings-center-btn').click();
        await expect(page).toHaveURL(/\/settings\/profile$/);
        await expect(page.getByTestId('settings-mobile-nav')).toBeVisible({
          timeout: 10_000,
        });

        const hasHorizontalOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(hasHorizontalOverflow).toBe(false);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/settings-center-mobile.png',
            fullPage: false,
          });
        }
      } finally {
        await ctx.close();
      }
    });

    test('桌面端 1280x720 视口下 5 个已登录账号的左侧账号菜单不裁切且可滚轮与键盘滚动触达首尾项', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 720 },
      });
      const page = await ctx.newPage();

      try {
        let lastNickname = '';
        for (let i = 1; i <= 5; i += 1) {
          lastNickname = `多账号成员${i}`;
          await loginViaApi(
            ctx.request,
            makeEmail(`multi-acc-${i}`),
            lastNickname,
          );
        }

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const desktopTrigger = page.getByRole('button', {
          name: `个人资料 ${lastNickname}`,
        });
        await expect(desktopTrigger).toBeVisible({ timeout: 10_000 });
        await desktopTrigger.click();

        const menu = page.getByTestId('desktop-account-menu');
        await expect(menu).toBeVisible({ timeout: 5_000 });

        // 1) 整个弹出菜单完整落在 1280x720 视口内，顶部不被裁切
        const box = await menu.boundingBox();
        expect(box).not.toBeNull();
        expect(box?.y).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(720);

        // 2) 容器具有纵向滚动保护能力，滚轮可滚动至底部退出按钮
        const scrollMetrics = await menu.evaluate((el) => ({
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          overflowY: window.getComputedStyle(el).overflowY,
        }));
        expect(['auto', 'scroll']).toContain(scrollMetrics.overflowY);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/desktop-account-menu-5-accounts-720p.png',
            fullPage: false,
          });
        }

        if (scrollMetrics.scrollHeight > scrollMetrics.clientHeight) {
          await page.mouse.move(
            (box?.x ?? 0) + (box?.width ?? 0) / 2,
            (box?.y ?? 0) + (box?.height ?? 0) / 2,
          );
          await page.mouse.wheel(0, 600);
          await expect
            .poll(async () => menu.evaluate((el) => el.scrollTop))
            .toBeGreaterThan(0);
        }

        // 3) 键盘聚焦可触达顶部项与底部退出按钮
        const settingsCenterBtn = page.getByTestId(
          'desktop-account-settings-center-btn',
        );
        await settingsCenterBtn.focus();
        await expect(settingsCenterBtn).toBeFocused();

        const logoutBtn = menu.getByRole('menuitem', { name: '退出全部账号' });
        await logoutBtn.focus();
        await expect(logoutBtn).toBeFocused();
      } finally {
        await ctx.close();
      }
    });

    test('/settings/appearance、/settings/feed 自动保存与 /settings/privacy 私信隐私双向同步正常', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await ctx.newPage();

      try {
        await loginViaApi(
          ctx.request,
          makeEmail('settings-ia-dm'),
          '设置重构验证者',
        );

        // 1) /settings/appearance 承接主题、显示与无障碍偏好
        await page.goto('/settings/appearance', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByTestId('appearance-theme-card')).toBeVisible({
          timeout: 10_000,
        });
        await expect(
          page.getByTestId('display-preferences-card'),
        ).toBeVisible();
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toBeVisible();
        await expect(page.getByTestId('posting-defaults-card')).toHaveCount(0);

        // 切换深色主题并与顶栏同步
        await page.getByTestId('appearance-theme-mode-dark').click();
        await expect
          .poll(() =>
            page.evaluate(() =>
              document.documentElement.classList.contains('dark'),
            ),
          )
          .toBe(true);
        // 切回浅色主题便于截图对比清晰
        await page.getByTestId('appearance-theme-mode-light').click();
        await expect
          .poll(() =>
            page.evaluate(() =>
              document.documentElement.classList.contains('dark'),
            ),
          )
          .toBe(false);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/settings-appearance.png',
            fullPage: false,
          });
        }

        // 2) /settings/feed 聚焦内容与发帖偏好，发帖默认与语言偏好自动保存且无手动保存按钮
        await page.getByTestId('settings-nav-feed').click();
        await expect(page).toHaveURL(/\/settings\/feed$/);
        await expect(page.getByTestId('posting-defaults-card')).toBeVisible({
          timeout: 10_000,
        });
        await expect(
          page.getByTestId('language-preferences-card'),
        ).toBeVisible();
        await expect(page.getByTestId('display-preferences-card')).toHaveCount(
          0,
        );
        await expect(
          page.getByTestId('accessibility-preferences-card'),
        ).toHaveCount(0);
        await expect(page.getByTestId('save-posting-defaults-btn')).toHaveCount(
          0,
        );
        await expect(
          page.getByTestId('save-language-preferences-btn'),
        ).toHaveCount(0);

        const postingSavePromise = page.waitForResponse(
          (res) =>
            res.url().endsWith('/api/users/me/posting-defaults') &&
            res.request().method() === 'PUT',
        );
        await page.getByTestId('default-sensitive-media-switch').click();
        const postingSaveRes = await postingSavePromise;
        expect(postingSaveRes.status()).toBe(200);
        await expect(
          page.getByTestId('posting-defaults-save-status'),
        ).toContainText('已自动保存');

        if (captureScreenshots) {
          await page
            .getByTestId('posting-defaults-card')
            .scrollIntoViewIfNeeded();
          await page.screenshot({
            path: '/tmp/settings-feed.png',
            fullPage: false,
          });
        }

        // 3) /settings/privacy 内置私信隐私与已读回执，持久化且与 /messages 双向同步
        await page.getByTestId('settings-nav-privacy').click();
        await expect(page).toHaveURL(/\/settings\/privacy$/);
        await expect(page.getByTestId('dm-privacy-card')).toBeVisible({
          timeout: 10_000,
        });

        const dmPolicySavePromise = page.waitForResponse(
          (res) =>
            res.url().endsWith('/api/messages/privacy') &&
            res.request().method() === 'PUT',
        );
        await page.getByTestId('settings-dm-privacy-option-none').click();
        expect((await dmPolicySavePromise).status()).toBe(200);
        await expect(
          page.getByTestId('settings-dm-privacy-option-none'),
        ).toHaveAttribute('aria-pressed', 'true');

        const dmReceiptSavePromise = page.waitForResponse(
          (res) =>
            res.url().endsWith('/api/messages/privacy') &&
            res.request().method() === 'PUT',
        );
        await page.getByTestId('settings-dm-read-receipts-switch').click();
        expect((await dmReceiptSavePromise).status()).toBe(200);
        await expect(
          page.getByTestId('settings-dm-read-receipts-switch'),
        ).toHaveAttribute('aria-checked', 'false');

        if (captureScreenshots) {
          await page.getByTestId('dm-privacy-card').scrollIntoViewIfNeeded();
          await page.screenshot({
            path: '/tmp/settings-privacy-dm.png',
            fullPage: false,
          });
        }

        // 前往 /messages 验证私信页弹窗与设置中心一致，并在 /messages 修改后反向同步回 /settings/privacy
        await page.goto('/messages', { waitUntil: 'domcontentloaded' });
        const dmPrivacyBtn = page.getByRole('button', { name: '隐私设置' });
        await expect(dmPrivacyBtn).toBeVisible({
          timeout: 10_000,
        });
        await dmPrivacyBtn.click();
        await expect(page.getByTestId('dm-privacy-popover')).toBeVisible();
        await expect(
          page.getByTestId('dm-privacy-option-none'),
        ).toHaveAttribute('aria-pressed', 'true');

        const messagesUpdatePromise = page.waitForResponse(
          (res) =>
            res.url().endsWith('/api/messages/privacy') &&
            res.request().method() === 'PUT',
        );
        await page.getByTestId('dm-privacy-option-following').click();
        expect((await messagesUpdatePromise).status()).toBe(200);

        await page.goto('/settings/privacy', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByTestId('settings-dm-privacy-option-following'),
        ).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
        await expect(
          page.getByTestId('settings-dm-read-receipts-switch'),
        ).toHaveAttribute('aria-checked', 'false');
      } finally {
        await ctx.close();
      }
    });

    test('桌面端登录后预加载账号列表并直接显示多账号数量，慢返回渲染固定骨架不发生位移，失败可展示错误并重试恢复', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await ctx.newPage();

      try {
        const acc1 = await loginViaApi(
          ctx.request,
          makeEmail('desktop-preload-1'),
          '预加载成员甲',
        );
        const acc2 = await loginViaApi(
          ctx.request,
          makeEmail('desktop-preload-2'),
          '预加载成员乙',
        );
        expect(acc1.id).not.toBe(acc2.id);

        // 1) 登录后首次访问首页，无需点开菜单即可看到「个人资料 · 2账号」
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const desktopTrigger = page.getByRole('button', {
          name: `个人资料 ${acc2.nickname}`,
        });
        await expect(desktopTrigger).toBeVisible({ timeout: 10_000 });
        await expect(desktopTrigger).toContainText('个人资料 · 2账号', {
          timeout: 10_000,
        });
        await expect(page.getByTestId('desktop-account-menu')).toHaveCount(0);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/desktop-account-trigger-preloaded.png',
            fullPage: false,
          });
        }

        // 2) 慢返回场景：单账号响应延迟期间渲染骨架占位，数据返回后下方操作项位置稳定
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
                  avatarSeed: 'seed-2',
                  avatarUrl: null,
                  isActive: true,
                },
              ],
            }),
          });
        });

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(desktopTrigger).toBeVisible({ timeout: 10_000 });
        await desktopTrigger.click();

        const desktopMenu = page.getByTestId('desktop-account-menu');
        await expect(desktopMenu).toBeVisible({ timeout: 5_000 });
        await expect(
          page.getByTestId('desktop-account-menu-loading'),
        ).toBeVisible();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/desktop-account-menu-skeleton.png',
            fullPage: false,
          });
        }

        const settingsBtn = page.getByTestId(
          'desktop-account-settings-center-btn',
        );
        const beforeBox = await settingsBtn.boundingBox();
        expect(beforeBox).not.toBeNull();

        releaseSlowAccounts();
        await expect(desktopMenu.getByText('切换账号 (1/5)')).toBeVisible({
          timeout: 5_000,
        });
        await expect(
          page.getByTestId('desktop-account-menu-loading'),
        ).toHaveCount(0);

        const afterBox = await settingsBtn.boundingBox();
        expect(afterBox).not.toBeNull();
        expect(
          Math.abs((afterBox?.y ?? 0) - (beforeBox?.y ?? 0)),
        ).toBeLessThanOrEqual(8);

        await page.unroute('**/api/auth/accounts');

        // 3) 失败与重试恢复：接口 500 时展示 role="alert" 与重试按钮，不误显示「退出全部账号」，重试后恢复多账号列表
        let shouldFail = true;
        await page.route('**/api/auth/accounts', async (route) => {
          if (shouldFail) {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '账号服务暂时不可用' }),
            });
            return;
          }
          await route.continue();
        });

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(desktopTrigger).toBeVisible({ timeout: 10_000 });
        await desktopTrigger.click();

        const errorAlert = page.getByTestId('desktop-account-menu-error');
        await expect(errorAlert).toBeVisible({ timeout: 5_000 });
        await expect(errorAlert).toHaveAttribute('role', 'alert');
        await expect(errorAlert).toContainText('账号服务暂时不可用');
        await expect(
          desktopMenu.getByRole('menuitem', { name: '退出全部账号' }),
        ).toHaveCount(0);
        await expect(
          desktopMenu.getByRole('menuitem', { name: '退出登录' }),
        ).toBeVisible();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/desktop-account-menu-error.png',
            fullPage: false,
          });
        }

        shouldFail = false;
        await page.getByTestId('desktop-account-menu-retry').click();

        await expect(desktopMenu.getByText('切换账号 (2/5)')).toBeVisible({
          timeout: 5_000,
        });
        await expect(errorAlert).toHaveCount(0);
        await expect(
          desktopMenu.getByRole('menuitem', { name: '退出当前账号' }),
        ).toBeVisible();
        await expect(
          desktopMenu.getByRole('menuitem', { name: '退出全部账号' }),
        ).toBeVisible();
        await expect(desktopTrigger).toContainText('个人资料 · 2账号');
      } finally {
        await ctx.close();
      }
    });
  });
