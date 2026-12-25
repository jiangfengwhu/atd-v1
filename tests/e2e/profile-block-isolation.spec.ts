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

      // 1) User A visits User B's profile -> parallel /activity returns empty items, placeholder shown, no Tabs.Root
      const pageA = await contextA.newPage();
      const activityResponsesA: Array<{
        url: string;
        itemsCount: number;
        total: number;
      }> = [];
      pageA.on('response', async (res) => {
        if (res.url().includes(`/api/users/${userB.id}/activity`)) {
          try {
            const json = (await res.json()) as {
              items?: unknown[];
              total?: number;
            };
            activityResponsesA.push({
              url: res.url(),
              itemsCount: Array.isArray(json.items) ? json.items.length : -1,
              total: typeof json.total === 'number' ? json.total : -1,
            });
          } catch {
            // ignore non-json responses
          }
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
      for (const entry of activityResponsesA) {
        expect(entry.itemsCount).toBe(0);
        expect(entry.total).toBe(0);
      }

      await pageA.screenshot({
        path: '/tmp/profile-blocked-by-me.png',
        fullPage: false,
      });

      // 2) User B visits User A's profile -> parallel /activity returns empty items, placeholder shown, no Tabs.Root
      const pageB = await contextB.newPage();
      const activityResponsesB: Array<{
        url: string;
        itemsCount: number;
        total: number;
      }> = [];
      pageB.on('response', async (res) => {
        if (res.url().includes(`/api/users/${userA.id}/activity`)) {
          try {
            const json = (await res.json()) as {
              items?: unknown[];
              total?: number;
            };
            activityResponsesB.push({
              url: res.url(),
              itemsCount: Array.isArray(json.items) ? json.items.length : -1,
              total: typeof json.total === 'number' ? json.total : -1,
            });
          } catch {
            // ignore non-json responses
          }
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
      for (const entry of activityResponsesB) {
        expect(entry.itemsCount).toBe(0);
        expect(entry.total).toBe(0);
      }

      await pageB.screenshot({
        path: '/tmp/profile-has-blocked-me.png',
        fullPage: false,
      });

      // 3) User A clicks "解除拉黑" in top banner -> profile refreshes and activity tabs load
      const beforeUnblockCount = activityResponsesA.length;
      const unblockBtn = pageA.getByRole('button', { name: '解除拉黑' });
      await expect(unblockBtn).toBeVisible();
      await unblockBtn.click();

      await expect(
        pageA.getByTestId('profile-blocked-placeholder'),
      ).toHaveCount(0);
      await expect(pageA.locator('[role="tablist"]')).toBeVisible();
      await expect(pageA.getByText(postBText)).toBeVisible();
      expect(activityResponsesA.length).toBeGreaterThan(beforeUnblockCount);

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
