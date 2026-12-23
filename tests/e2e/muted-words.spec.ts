import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginApiUser(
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

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto('/', { waitUntil: 'networkidle' });
  return user;
}

test.describe('Muted words & topics management UI and feed filtering', () => {
  test('SafetyListsDialog 屏蔽词 tab validation, create, feed filtering, and delete flow', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxAuthor = await playwright.request.newContext({ baseURL: origin });

    const uniq = Date.now().toString(36);
    const spoilerWord = `剧透词${uniq}`;
    const topicTag = `热点话题${uniq}`;
    const spoilerPostText = `大结局抢先看：${spoilerWord} 剧情解析`;
    const topicPostText = `今日刷屏讨论 #${topicTag} 大家怎么看`;
    const normalPostText = `正常技术分享内容 ${uniq}`;

    try {
      await loginApiUser(
        ctxAuthor,
        makeEmail('mw-author'),
        `Author_${uniq.slice(-4)}`,
      );

      // Author publishes 3 posts: spoiler content, topic tag, and normal post
      for (const content of [spoilerPostText, topicPostText, normalPostText]) {
        const res = await ctxAuthor.post('/api/posts', {
          data: { content },
        });
        expect(res.status()).toBe(201);
      }

      // Viewer logs in on desktop viewport
      await page.setViewportSize({ width: 1280, height: 840 });
      await loginPageUser(
        page,
        makeEmail('mw-viewer'),
        `Viewer_${uniq.slice(-4)}`,
      );

      // All 3 posts initially visible in feed
      await expect(page.getByText(spoilerPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(topicPostText)).toBeVisible();
      await expect(page.getByText(normalPostText)).toBeVisible();

      // Open Profile -> SafetyListsDialog -> 屏蔽词 tab (via SPA nav)
      await page.locator('nav[aria-label="主导航"] a[href="/profile"]').click();
      await page.locator('[data-testid="profile-safety-lists-btn"]').click();

      const dialog = page.locator('[data-testid="safety-lists-dialog"]');
      await expect(dialog).toBeVisible();

      await dialog.locator('[data-testid="safety-tab-words"]').click();
      await expect(
        dialog.locator('[data-testid="muted-word-form"]'),
      ).toBeVisible();

      const input = dialog.locator('[data-testid="muted-word-input"]');
      const submitBtn = dialog.locator('[data-testid="muted-word-submit-btn"]');
      const formError = dialog.locator('[data-testid="muted-word-form-error"]');

      // 1. Empty validation
      await input.fill('   ');
      await submitBtn.click();
      await expect(formError).toContainText('请输入要屏蔽的关键词或话题');

      // 2. Over-length validation (> 64 chars)
      await input.fill('超'.repeat(65));
      await submitBtn.click();
      await expect(formError).toContainText('屏蔽词长度不能超过 64 个字符');

      // 3. Add keyword rule (both, all, 7 days, muteNotifications = true)
      await input.fill(spoilerWord);
      await dialog
        .locator('[data-testid="muted-word-target-select"]')
        .selectOption('both');
      await dialog
        .locator('[data-testid="muted-word-scope-select"]')
        .selectOption('all');
      await dialog
        .locator('[data-testid="muted-word-duration-select"]')
        .selectOption(String(24 * 7));
      await dialog
        .locator('[data-testid="muted-word-notifications-checkbox"]')
        .check();
      await submitBtn.click();

      const list = dialog.locator('[data-testid="muted-words-list"]');
      await expect(list).toContainText(spoilerWord);
      await expect(list).toContainText('静音通知');
      await expect(list).toContainText('剩余约 7 天');

      // 4. Add #topic rule (tag only, exclude_following, permanent, muteNotifications = false)
      await input.fill(`#${topicTag}`);
      await dialog
        .locator('[data-testid="muted-word-target-select"]')
        .selectOption('tag');
      await dialog
        .locator('[data-testid="muted-word-scope-select"]')
        .selectOption('exclude_following');
      await dialog
        .locator('[data-testid="muted-word-duration-select"]')
        .selectOption('permanent');
      await dialog
        .locator('[data-testid="muted-word-notifications-checkbox"]')
        .uncheck();
      await submitBtn.click();

      await expect(list).toContainText(`#${topicTag}`);
      await expect(list).toContainText('仅话题');
      await expect(list).toContainText('排除已关注');

      // Capture screenshot of the SafetyListsDialog 屏蔽词 tab
      await page.screenshot({
        path: '/tmp/muted-words-dialog.png',
      });

      // Close dialog and return to feed -> matching posts are hidden, normal post stays visible
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      await page.locator('nav[aria-label="主导航"] a[href="/"]').click();
      await expect(page.getByText(normalPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(spoilerPostText)).toHaveCount(0);
      await expect(page.getByText(topicPostText)).toHaveCount(0);

      // Capture screenshot of filtered feed
      await page.screenshot({
        path: '/tmp/muted-words-feed-filtered.png',
      });

      // Delete both rules and confirm posts reappear
      await page.locator('nav[aria-label="主导航"] a[href="/profile"]').click();
      await page.locator('[data-testid="profile-safety-lists-btn"]').click();
      await expect(dialog).toBeVisible();
      await dialog.locator('[data-testid="safety-tab-words"]').click();

      const deleteButtons = dialog.locator(
        '[data-testid="muted-word-delete-btn"]',
      );
      await expect(deleteButtons).toHaveCount(2);
      await deleteButtons.first().click();
      await expect(deleteButtons).toHaveCount(1);
      await deleteButtons.first().click();
      await expect(deleteButtons).toHaveCount(0);

      await page.keyboard.press('Escape');
      await page.locator('nav[aria-label="主导航"] a[href="/"]').click();

      await expect(page.getByText(spoilerPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(topicPostText)).toBeVisible();
      await expect(page.getByText(normalPostText)).toBeVisible();
    } finally {
      await ctxAuthor.dispose();
    }
  });
});
