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

        // 桌面端菜单与移动端对齐：包含设置中心、隐私与屏蔽、账号与安全、数据导出与备份，不再出现旧称「隐私与安全」
        await expect(
          page.getByTestId('desktop-account-settings-center-btn'),
        ).toContainText('设置中心');
        await expect(
          page.getByTestId('desktop-account-safety-lists-btn'),
        ).toContainText('隐私与屏蔽');
        await expect(
          page.getByTestId('desktop-account-security-btn'),
        ).toContainText('账号与安全');
        await expect(
          page.getByTestId('desktop-account-data-export-btn'),
        ).toContainText('数据导出与备份');
        await expect(desktopMenu).not.toContainText('隐私与安全');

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

        // 1) 账号与安全 (/settings/security)：仅含活跃设备/绑定邮箱/停用与注销，不含私密账号开关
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

        // 2) 隐私与屏蔽 (/settings/privacy)：默认展示私密与审批，并包含拉黑/屏蔽/屏蔽词/静音会话
        await page.getByTestId('settings-nav-privacy').click();
        await expect(page).toHaveURL(/\/settings\/privacy$/);
        await expect(
          page.getByTestId('settings-section-privacy'),
        ).toBeVisible();
        await expect(page.getByTestId('safety-tab-privacy')).toBeVisible({
          timeout: 10_000,
        });
        await expect(page.getByTestId('safety-tab-blocks')).toBeVisible();
        await expect(page.getByTestId('safety-tab-mutes')).toBeVisible();
        await expect(page.getByTestId('safety-tab-words')).toBeVisible();
        await expect(page.getByTestId('safety-tab-threads')).toBeVisible();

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

        // 3) 遍历其余 4 个子路由：notifications / export / lists / scheduled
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

        await expect(
          page.getByTestId('mobile-account-settings-center-btn'),
        ).toContainText('设置中心');
        await expect(
          page.getByTestId('mobile-account-safety-lists-btn'),
        ).toContainText('隐私与屏蔽');
        await expect(
          page.getByTestId('mobile-account-security-btn'),
        ).toContainText('账号与安全');
        await expect(
          page.getByTestId('mobile-account-data-export-btn'),
        ).toContainText('数据导出与备份');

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
  });
