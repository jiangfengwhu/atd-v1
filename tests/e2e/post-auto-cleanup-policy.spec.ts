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
  .serial('历史动态自动清理策略设置与二次确认', () => {
    test('用户在 /settings/privacy 配置自动清理、预览命中数、二次确认保存、缩短周期确认以及关闭保留配置', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const page = await ctx.newPage();

      try {
        const email = makeEmail('post-cleanup-ui');
        await loginViaApi(ctx.request, email, '清理策略测试员');

        await page.goto('/settings/privacy', { waitUntil: 'domcontentloaded' });

        const card = page.getByTestId('post-cleanup-policy-card');
        await expect(card).toBeVisible({ timeout: 10_000 });

        const enabledSwitch = page.getByTestId('post-cleanup-enabled-switch');
        const ageSelect = page.getByTestId('post-cleanup-age-select');
        const keepPinned = page.getByTestId('post-cleanup-keep-pinned');
        const keepMedia = page.getByTestId('post-cleanup-keep-media');
        const keepPolls = page.getByTestId('post-cleanup-keep-polls');
        const minLikes = page.getByTestId('post-cleanup-min-likes');
        const minReposts = page.getByTestId('post-cleanup-min-reposts');
        const saveBtn = page.getByTestId('post-cleanup-save-btn');
        const previewCount = page.getByTestId('post-cleanup-preview-count');

        // Initial defaults: disabled, 2 weeks (1209600), keepPinned checked
        await expect(enabledSwitch).toHaveAttribute('aria-checked', 'false');
        await expect(ageSelect).toHaveValue('1209600');
        await expect(keepPinned).toBeChecked();
        await expect(previewCount).toHaveText('0', { timeout: 10_000 });
        await expect(saveBtn).toBeDisabled();

        // Configure: enable, 3 months (7776000), keepMedia + keepPolls, minLikes=10, minReposts=5
        await enabledSwitch.click();
        await expect(enabledSwitch).toHaveAttribute('aria-checked', 'true');
        await ageSelect.selectOption('7776000');
        await keepMedia.check();
        await keepPolls.check();
        await minLikes.fill('10');
        await minReposts.fill('5');

        await expect(saveBtn).toBeEnabled();

        if (captureScreenshots) {
          await card.scrollIntoViewIfNeeded();
          await page.screenshot({
            path: '/tmp/post-cleanup-card.png',
            fullPage: false,
          });
        }

        // Click save -> first-time enable MUST show confirmation dialog
        await saveBtn.click();
        const confirmDialog = page.getByTestId('post-cleanup-confirm-dialog');
        await expect(confirmDialog).toBeVisible({ timeout: 5_000 });
        await expect(page.getByTestId('post-cleanup-confirm-count')).toHaveText(
          '0',
        );

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/post-cleanup-confirm-dialog.png',
            fullPage: false,
          });
        }

        // Confirm save
        await page.getByTestId('post-cleanup-confirm-submit-btn').click();
        await expect(confirmDialog).toBeHidden({ timeout: 5_000 });
        await expect(saveBtn).toBeDisabled();

        // Reload page and verify persistence
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(card).toBeVisible({ timeout: 10_000 });
        await expect(enabledSwitch).toHaveAttribute('aria-checked', 'true');
        await expect(ageSelect).toHaveValue('7776000');
        await expect(keepPinned).toBeChecked();
        await expect(keepMedia).toBeChecked();
        await expect(keepPolls).toBeChecked();
        await expect(minLikes).toHaveValue('10');
        await expect(minReposts).toHaveValue('5');

        // Shorten retention period from 3 months to 1 month (2592000) -> MUST show confirmation dialog
        await ageSelect.selectOption('2592000');
        await saveBtn.click();
        await expect(confirmDialog).toBeVisible({ timeout: 5_000 });
        await page.getByTestId('post-cleanup-confirm-submit-btn').click();
        await expect(confirmDialog).toBeHidden({ timeout: 5_000 });

        // Disable auto-cleanup -> saves directly without destructive confirmation, keeping exception settings
        await enabledSwitch.click();
        await expect(enabledSwitch).toHaveAttribute('aria-checked', 'false');
        await saveBtn.click();
        await expect(confirmDialog).toBeHidden();
        await expect(saveBtn).toBeDisabled({ timeout: 5_000 });

        // Reload and verify disabled state preserved exception rules
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(enabledSwitch).toHaveAttribute('aria-checked', 'false');
        await expect(ageSelect).toHaveValue('2592000');
        await expect(keepMedia).toBeChecked();
        await expect(keepPolls).toBeChecked();
        await expect(minLikes).toHaveValue('10');
        await expect(minReposts).toHaveValue('5');
      } finally {
        await ctx.close();
      }
    });
  });
