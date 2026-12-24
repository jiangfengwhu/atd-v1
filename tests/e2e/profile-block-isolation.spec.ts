import { type APIRequestContext, expect, test } from '@playwright/test';

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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

test.describe('Profile bidirectional block isolation & unblock refresh', () => {
  test('blocks Tabs.Root and activity requests for both blocker and blocked user, then restores on unblock', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const contextA = await browser.newContext({
      baseURL: origin,
      userAgent: DESKTOP_CHROME_UA,
      viewport: { width: 1280, height: 800 },
    });
    const contextB = await browser.newContext({
      baseURL: origin,
      userAgent: DESKTOP_CHROME_UA,
      viewport: { width: 1280, height: 800 },
    });

    try {
      const userA = await loginApiUser(
        contextA.request,
        makeEmail('blk-iso-a'),
        'BlockIsoA',
      );
      const userB = await loginApiUser(
        contextB.request,
        makeEmail('blk-iso-b'),
        'BlockIsoB',
      );

      const postAText = `UserA visible post ${Date.now()}`;
      const postBText = `UserB visible post ${Date.now()}`;

      expect(
        (
          await contextA.request.post('/api/posts', {
            data: { content: postAText },
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await contextB.request.post('/api/posts', {
            data: { content: postBText },
          })
        ).status(),
      ).toBe(201);

      // User A blocks User B
      expect(
        (await contextA.request.post(`/api/users/${userB.id}/block`)).status(),
      ).toBe(200);

      // 1) User A visits User B's profile -> zero /activity requests, placeholder shown, no Tabs.Root
      const pageA = await contextA.newPage();
      const activityRequestsA: string[] = [];
      pageA.on('request', (req) => {
        if (req.url().includes(`/api/users/${userB.id}/activity`)) {
          activityRequestsA.push(req.url());
        }
      });

      await pageA.goto(`/users/${userB.id}`, { waitUntil: 'networkidle' });
      await expect(
        pageA.getByTestId('profile-blocked-placeholder'),
      ).toBeVisible();
      await expect(
        pageA.getByTestId('profile-blocked-placeholder'),
      ).toContainText('已隐藏该用户的动态');
      await expect(pageA.locator('[role="tablist"]')).toHaveCount(0);
      await expect(pageA.getByText(postBText)).toHaveCount(0);
      expect(activityRequestsA).toEqual([]);

      await pageA.screenshot({
        path: '/tmp/profile-blocked-by-me.png',
        fullPage: false,
      });

      // 2) User B visits User A's profile -> zero /activity requests, placeholder shown, no Tabs.Root
      const pageB = await contextB.newPage();
      const activityRequestsB: string[] = [];
      pageB.on('request', (req) => {
        if (req.url().includes(`/api/users/${userA.id}/activity`)) {
          activityRequestsB.push(req.url());
        }
      });

      await pageB.goto(`/users/${userA.id}`, { waitUntil: 'networkidle' });
      await expect(
        pageB.getByTestId('profile-blocked-placeholder'),
      ).toBeVisible();
      await expect(
        pageB.getByTestId('profile-blocked-placeholder'),
      ).toContainText('暂时无法查看对方动态');
      await expect(pageB.locator('[role="tablist"]')).toHaveCount(0);
      await expect(pageB.getByText(postAText)).toHaveCount(0);
      expect(activityRequestsB).toEqual([]);

      await pageB.screenshot({
        path: '/tmp/profile-has-blocked-me.png',
        fullPage: false,
      });

      // 3) User A clicks "解除拉黑" in top banner -> profile refreshes and activity tabs load
      const unblockBtn = pageA.getByRole('button', { name: '解除拉黑' });
      await expect(unblockBtn).toBeVisible();
      await unblockBtn.click();

      await expect(
        pageA.getByTestId('profile-blocked-placeholder'),
      ).toHaveCount(0);
      await expect(pageA.locator('[role="tablist"]')).toBeVisible();
      await expect(pageA.getByText(postBText)).toBeVisible();
      expect(activityRequestsA.length).toBeGreaterThan(0);

      await pageA.screenshot({
        path: '/tmp/profile-after-unblock.png',
        fullPage: false,
      });
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
