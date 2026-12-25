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

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test.describe
  .serial('关注流偏好设置与单账号隐藏转发 E2E', () => {
    test('已关注作者主页菜单切换隐藏转发，并在设置中心 /settings/feed 持久化管理全局偏好与已隐藏转发列表', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      // Create Author account in an isolated context
      const authorCtx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const author = await loginViaApi(
        authorCtx.request,
        makeEmail('ffp-author'),
        '高频转发作者',
      );
      await authorCtx.close();

      // Create Viewer account
      const viewerCtx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const page = await viewerCtx.newPage();

      try {
        await loginViaApi(
          viewerCtx.request,
          makeEmail('ffp-viewer'),
          '关注流测试员',
        );

        // 1. Visit Author's profile BEFORE following: menu should NOT show hide reposts
        await page.goto(`/users/${encodeURIComponent(author.id)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByTestId('profile-safety-menu')).toBeVisible({
          timeout: 15_000,
        });
        await page.getByTestId('profile-safety-menu').click();
        await expect(page.getByTestId('safety-menu-mute')).toBeVisible();
        await expect(page.getByTestId('safety-menu-hide-reposts')).toHaveCount(
          0,
        );
        await page.keyboard.press('Escape');

        // 2. Follow Author via API and reload profile
        const followRes = await viewerCtx.request.post(
          `/api/users/${encodeURIComponent(author.id)}/follow`,
        );
        expect(followRes.status()).toBe(200);

        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('profile-safety-menu')).toBeVisible({
          timeout: 15_000,
        });

        // Open SafetyActionMenu: "隐藏此人转发" should be visible
        await page.getByTestId('profile-safety-menu').click();
        await expect(
          page.getByTestId('safety-menu-hide-reposts'),
        ).toBeVisible();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/profile-hide-reposts-menu.png',
            fullPage: false,
          });
        }

        // Click "隐藏此人转发"
        await page.getByTestId('safety-menu-hide-reposts').click();

        // Re-open menu and verify it switched to "恢复此人转发"
        await page.getByTestId('profile-safety-menu').click();
        await expect(
          page.getByTestId('safety-menu-show-reposts'),
        ).toBeVisible();
        await page.keyboard.press('Escape');

        // 3. Navigate to /settings/feed
        await page.goto('/settings/feed', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByTestId('following-feed-preferences-panel'),
        ).toBeVisible({ timeout: 15_000 });

        const hideRepostsSwitch = page.getByTestId('feed-pref-hide-reposts');
        const hideRepliesSwitch = page.getByTestId('feed-pref-hide-replies');
        const hideQuotesSwitch = page.getByTestId('feed-pref-hide-quotes');

        await expect(hideRepostsSwitch).toHaveAttribute(
          'aria-checked',
          'false',
        );
        await expect(hideRepliesSwitch).toHaveAttribute(
          'aria-checked',
          'false',
        );
        await expect(hideQuotesSwitch).toHaveAttribute('aria-checked', 'false');

        // Author should appear in the hidden repost accounts management list
        await expect(
          page.getByTestId(`hidden-repost-account-${author.id}`),
        ).toBeVisible({ timeout: 10_000 });

        // Toggle global "隐藏转发" and "隐藏引用帖" ON
        await hideRepostsSwitch.click();
        await expect(hideRepostsSwitch).toHaveAttribute('aria-checked', 'true');

        await hideQuotesSwitch.click();
        await expect(hideQuotesSwitch).toHaveAttribute('aria-checked', 'true');

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/following-feed-preferences-settings.png',
            fullPage: false,
          });
        }

        // Reload page to confirm server persistence
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          page.getByTestId('following-feed-preferences-panel'),
        ).toBeVisible({ timeout: 15_000 });
        await expect(
          page.getByTestId('feed-pref-hide-reposts'),
        ).toHaveAttribute('aria-checked', 'true');
        await expect(
          page.getByTestId('feed-pref-hide-replies'),
        ).toHaveAttribute('aria-checked', 'false');
        await expect(page.getByTestId('feed-pref-hide-quotes')).toHaveAttribute(
          'aria-checked',
          'true',
        );

        // Restore Author's reposts directly from Settings
        await page.getByTestId(`restore-reposts-${author.id}`).click();
        await expect(
          page.getByTestId(`hidden-repost-account-${author.id}`),
        ).toHaveCount(0);
        await expect(
          page.getByTestId('hidden-repost-accounts-empty'),
        ).toBeVisible();
      } finally {
        await viewerCtx.close();
      }
    });

    test('我的关注顶部展示生效过滤状态条、直达设置页，并在他人主页隐藏转发后即时同步关注流', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const uniqueSuffix = Date.now().toString(36);
      const authorOrigText = `作者原创动态-${uniqueSuffix}`;
      const outsiderPostText = `外部作者被转发动态-${uniqueSuffix}`;

      // 1. Outsider publishes a post
      const outsiderCtx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        userAgent: DESKTOP_CHROME_UA,
      });
      await loginViaApi(
        outsiderCtx.request,
        makeEmail('ffp-outsider'),
        `外部作者${uniqueSuffix}`,
      );
      const outsiderPostRes = await outsiderCtx.request.post('/api/posts', {
        data: { content: outsiderPostText },
      });
      expect(outsiderPostRes.status()).toBe(201);
      const outsiderPostJson = await outsiderPostRes.json();
      const outsiderPostId = outsiderPostJson.post.id as string;
      await outsiderCtx.close();

      // 2. Author publishes an original post and reposts Outsider's post
      const authorCtx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const authorNickname = `关注同步作者${uniqueSuffix}`;
      const author = await loginViaApi(
        authorCtx.request,
        makeEmail('ffp-sync-author'),
        authorNickname,
      );
      const authorOrigRes = await authorCtx.request.post('/api/posts', {
        data: { content: authorOrigText },
      });
      expect(authorOrigRes.status()).toBe(201);
      const repostRes = await authorCtx.request.post(
        `/api/posts/${encodeURIComponent(outsiderPostId)}/repost`,
      );
      expect(repostRes.status()).toBe(200);
      await authorCtx.close();

      // 3. Viewer follows Author and opens "我的关注"
      const viewerCtx = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const page = await viewerCtx.newPage();

      try {
        await loginViaApi(
          viewerCtx.request,
          makeEmail('ffp-sync-viewer'),
          '同步验证测试员',
        );
        const followRes = await viewerCtx.request.post(
          `/api/users/${encodeURIComponent(author.id)}/follow`,
        );
        expect(followRes.status()).toBe(200);

        await page.goto('/?sort=following', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText(authorOrigText)).toBeVisible({
          timeout: 15_000,
        });
        await expect(page.getByText(outsiderPostText)).toBeVisible({
          timeout: 15_000,
        });

        // No global filters enabled -> status bar should not occupy first-screen space
        await expect(
          page.getByTestId('following-feed-filter-status-bar'),
        ).toHaveCount(0);

        // Navigate via SPA to Author's profile (keeping feed mounted)
        await page
          .locator(`a[href="/users/${encodeURIComponent(author.id)}"]`)
          .first()
          .click();
        await expect(page.getByTestId('profile-safety-menu')).toBeVisible({
          timeout: 15_000,
        });

        // Toggle "隐藏此人转发"
        await page.getByTestId('profile-safety-menu').click();
        await page.getByTestId('safety-menu-hide-reposts').click();
        await expect(page.getByTestId('profile-safety-menu')).toBeVisible();

        // Return to mounted Home following feed via browser back
        await page.goBack({ waitUntil: 'domcontentloaded' });
        await expect(page.getByText(authorOrigText)).toBeVisible({
          timeout: 15_000,
        });
        // Repost card should be immediately removed without manual reload
        await expect(page.getByText(outsiderPostText)).toHaveCount(0);

        // Enable global filters and verify status bar + /settings/feed navigation
        const prefRes = await viewerCtx.request.put(
          '/api/users/me/feed-preferences',
          {
            data: {
              followingHideReposts: true,
              followingHideReplies: true,
              followingHideQuotes: false,
            },
          },
        );
        expect(prefRes.status()).toBe(200);

        await page.goto('/?sort=following', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByTestId('following-feed-filter-status-bar'),
        ).toBeVisible({ timeout: 15_000 });
        await expect(
          page.getByTestId('following-filter-badge-reposts'),
        ).toContainText('已隐藏转发');
        await expect(
          page.getByTestId('following-filter-badge-replies'),
        ).toContainText('已隐藏回复');
        await expect(
          page.getByTestId('following-filter-badge-quotes'),
        ).toHaveCount(0);

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/following-filter-status-bar.png',
            fullPage: false,
          });
        }

        // Click "偏好设置" link and verify navigation to /settings/feed
        await page.getByTestId('following-filter-settings-link').click();
        await expect(page).toHaveURL(/\/settings\/feed/);
        await expect(
          page.getByTestId('following-feed-preferences-panel'),
        ).toBeVisible({ timeout: 15_000 });
      } finally {
        await viewerCtx.close();
      }
    });
  });
