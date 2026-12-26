import { expect, test } from '@playwright/test';

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

async function registerAndSignIn(
  page: import('@playwright/test').Page,
  email: string,
  nickname: string,
) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
}

function extractAssetFilename(url: string): string | null {
  const match = url.match(/\/assets\/([^/?#]+\.js)(?:$|[?#])/);
  return match ? match[1] : null;
}

test.describe('Sync ToastProvider & Cold-Start Waterfall Elimination', () => {
  test('Cold start on / and /admin requests route chunk directly after index without toast waterfall', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const communityAssets: string[] = [];
    const onRequest = (req: import('@playwright/test').Request) => {
      const file = extractAssetFilename(req.url());
      if (file) communityAssets.push(file);
    };

    page.on('request', onRequest);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });
    page.off('request', onRequest);

    const indexIdx = communityAssets.findIndex((f) => f.startsWith('index-'));
    const communityIdx = communityAssets.findIndex((f) =>
      f.startsWith('CommunityPage-'),
    );
    expect(indexIdx).toBeGreaterThanOrEqual(0);
    // CommunityPage is route-lazy-loaded and prefetched on startup for community routes
    expect(communityIdx).toBeGreaterThan(indexIdx);

    // Neither a legacy toast-* chunk nor lazy toast-viewport-* should block or load on cold start
    const toastChunksOnColdStart = communityAssets.filter((f) =>
      f.toLowerCase().includes('toast'),
    );
    expect(toastChunksOnColdStart).toEqual([]);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/toast-sync-cold-start.png' });
    }

    // Verify /admin cold start directly loads AdminPage without CommunityPage or toast chunks
    const adminAssets: string[] = [];
    const onAdminRequest = (req: import('@playwright/test').Request) => {
      const file = extractAssetFilename(req.url());
      if (file) adminAssets.push(file);
    };

    page.on('request', onAdminRequest);
    await page.goto('/admin', { waitUntil: 'networkidle' });
    page.off('request', onAdminRequest);

    const adminIndexIdx = adminAssets.findIndex((f) => f.startsWith('index-'));
    const adminPageIdx = adminAssets.findIndex((f) =>
      f.startsWith('AdminPage-'),
    );
    expect(adminIndexIdx).toBeGreaterThanOrEqual(0);
    expect(adminPageIdx).toBeGreaterThan(adminIndexIdx);
    expect(adminAssets.some((f) => f.startsWith('CommunityPage-'))).toBe(false);
    expect(adminAssets.some((f) => f.startsWith('userHoverCardCache-'))).toBe(
      false,
    );

    const toastChunksOnAdminColdStart = adminAssets.filter((f) =>
      f.toLowerCase().includes('toast'),
    );
    expect(toastChunksOnAdminColdStart).toEqual([]);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/admin-route-cold-start.png' });
    }

    // Verify /settings cold start loads SettingsPage without CommunityPage or userHoverCardCache
    const settingsAssets: string[] = [];
    const onSettingsRequest = (req: import('@playwright/test').Request) => {
      const file = extractAssetFilename(req.url());
      if (file) settingsAssets.push(file);
    };

    page.on('request', onSettingsRequest);
    await page.goto('/settings', { waitUntil: 'networkidle' });
    page.off('request', onSettingsRequest);

    const settingsIndexIdx = settingsAssets.findIndex((f) =>
      f.startsWith('index-'),
    );
    const settingsPageIdx = settingsAssets.findIndex((f) =>
      f.startsWith('SettingsPage-'),
    );
    expect(settingsIndexIdx).toBeGreaterThanOrEqual(0);
    expect(settingsPageIdx).toBeGreaterThan(settingsIndexIdx);
    expect(settingsAssets.some((f) => f.startsWith('CommunityPage-'))).toBe(
      false,
    );
    expect(
      settingsAssets.some((f) => f.startsWith('userHoverCardCache-')),
    ).toBe(false);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/settings-route-cold-start.png' });
    }

    expect(pageErrors).toEqual([]);
  });

  test('showToast lazily loads ToastViewport on demand and supports auto-dismiss and manual dismiss', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `toast-lazy-${suffix}@example.com`;
    await registerAndSignIn(page, email, `Toast测试_${suffix.slice(-4)}`);

    const postRes = await page.request.post('/api/posts', {
      data: {
        content: `同步 ToastProvider 回归测试动态 ${suffix}`,
      },
    });
    expect(postRes.status()).toBe(201);
    const { post } = (await postRes.json()) as { post: { id: string } };

    const requestedAssets: string[] = [];
    page.on('request', (req) => {
      const file = extractAssetFilename(req.url());
      if (file) requestedAssets.push(file);
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Confirm ToastViewport chunk is not loaded before any toast is shown
    expect(
      requestedAssets.filter((f) => f.startsWith('toast-viewport-')),
    ).toEqual([]);
    await expect(page.getByTestId('app-toast')).toHaveCount(0);

    const card = page.locator('article').filter({ hasText: suffix }).first();
    await expect(card).toBeVisible({ timeout: 10000 });

    // 1. Trigger success toast (Share -> Copy link) and verify lazy ToastViewport loads + auto-dismisses
    await card.getByRole('button', { name: '分享' }).click();
    await page.getByRole('menuitem', { name: /复制链接/ }).click();

    const statusToast = page.locator(
      'div[data-testid="app-toast"][role="status"][aria-live="polite"][aria-atomic="true"]',
    );
    await expect(statusToast).toBeVisible();
    await expect(statusToast).toHaveAttribute('data-toast-variant', 'success');
    expect(requestedAssets.some((f) => f.startsWith('toast-viewport-'))).toBe(
      true,
    );

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/toast-sync-active-toast.png' });
    }

    // Success toast default duration is 2800ms -> should auto-dismiss
    await expect(page.getByTestId('app-toast')).toHaveCount(0, {
      timeout: 7000,
    });

    // 2. Trigger error toast and verify manual dismiss works
    await page.route(`**/api/posts/${post.id}/like`, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '模拟操作失败' }),
      });
    });

    await card.getByRole('button', { name: '点赞' }).click();
    const alertToast = page.locator(
      'div[data-testid="app-toast"][role="alert"][aria-live="assertive"][aria-atomic="true"]',
    );
    await expect(alertToast).toBeVisible();
    await expect(alertToast).toHaveAttribute('data-toast-variant', 'error');
    await expect(alertToast).toContainText('模拟操作失败');

    const dismissBtn = page.getByTestId('app-toast-dismiss');
    await expect(dismissBtn).toHaveAttribute('aria-label', '关闭提示');
    await dismissBtn.click();
    await expect(page.getByTestId('app-toast')).toHaveCount(0);

    await page.unroute(`**/api/posts/${post.id}/like`);
    expect(pageErrors).toEqual([]);
  });
});
