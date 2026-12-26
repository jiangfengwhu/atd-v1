import { type APIRequestContext, expect, test } from '@playwright/test';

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

test.describe('StarterPackEditorDialog member load failure, retry recovery & race guards', () => {
  test('disables save on member load failure, recovers on retry, avoids stale members across packs, and preserves initialMembers flow', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const memberACtx = await playwright.request.newContext({ baseURL: origin });
    const memberBCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now().toString().slice(-5);
      const memberA = await loginApiUser(
        memberACtx,
        makeEmail('sp-err-a'),
        `成员甲_${suffix}`,
      );
      const memberB = await loginApiUser(
        memberBCtx,
        makeEmail('sp-err-b'),
        `成员乙_${suffix}`,
      );

      // Curator logs in via page.request so browser context holds session cookie
      const curator = await loginApiUser(
        page.request,
        makeEmail('sp-err-curator'),
        `策展人_${suffix}`,
      );

      // Create Pack A (contains memberA) and Pack B (contains memberB)
      const createPackARes = await page.request.post('/api/starter-packs', {
        data: {
          title: `关注包A_${suffix}`,
          description: '包含成员甲的关注包',
          memberUserIds: [memberA.id],
        },
      });
      expect(createPackARes.status()).toBe(201);
      const packA = (await createPackARes.json()).pack as {
        id: string;
        title: string;
      };

      const createPackBRes = await page.request.post('/api/starter-packs', {
        data: {
          title: `关注包B_${suffix}`,
          description: '包含成员乙的关注包',
          memberUserIds: [memberB.id],
        },
      });
      expect(createPackBRes.status()).toBe(201);
      const packB = (await createPackBRes.json()).pack as {
        id: string;
        title: string;
      };

      // Navigate to curator profile -> 关注包 tab
      await page.goto(`/users/${encodeURIComponent(curator.id)}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.getByTestId('profile-tab-starter-packs').click();
      await expect(
        page.getByTestId(`profile-starter-pack-edit-${packA.id}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`profile-starter-pack-edit-${packB.id}`),
      ).toBeVisible();

      // Track update (PATCH/PUT) calls & control GET responses for Pack A and Pack B
      const routeState: {
        updateCount: number;
        lastUpdateBody: {
          title?: string;
          description?: string;
          memberUserIds?: string[];
        } | null;
        failPackB: boolean;
        delayPackA: boolean;
        resolveDelayedPackA: (() => void) | null;
        packAGetCount: number;
      } = {
        updateCount: 0,
        lastUpdateBody: null,
        failPackB: true,
        delayPackA: false,
        resolveDelayedPackA: null,
        packAGetCount: 0,
      };

      await page.route(`**/api/starter-packs/${packB.id}`, async (route) => {
        const req = route.request();
        if (req.method() === 'PATCH' || req.method() === 'PUT') {
          routeState.updateCount += 1;
          routeState.lastUpdateBody = req.postDataJSON();
          await route.continue();
          return;
        }
        if (req.method() === 'GET' && routeState.failPackB) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '成员列表加载失败，请稍后重试' }),
          });
          return;
        }
        await route.continue();
      });

      await page.route(`**/api/starter-packs/${packA.id}`, async (route) => {
        const req = route.request();
        if (req.method() === 'PATCH' || req.method() === 'PUT') {
          routeState.updateCount += 1;
          routeState.lastUpdateBody = req.postDataJSON();
          await route.continue();
          return;
        }
        if (req.method() === 'GET') {
          routeState.packAGetCount += 1;
          if (routeState.delayPackA) {
            await new Promise<void>((resolve) => {
              routeState.resolveDelayedPackA = resolve;
            });
          }
        }
        await route.continue();
      });

      // === Scenario 1: Load failure shows error card & retry button, hides search, disables save & blocks Enter submit ===
      await page.getByTestId(`profile-starter-pack-edit-${packB.id}`).click();
      await expect(
        page.getByTestId('starter-pack-members-load-error'),
      ).toBeVisible();
      await expect(
        page.getByTestId('starter-pack-members-load-error'),
      ).toContainText('成员列表加载失败，请稍后重试');
      await expect(
        page.getByTestId('starter-pack-members-retry-btn'),
      ).toBeVisible();
      await expect(page.getByText('暂未添加成员')).toHaveCount(0);
      await expect(page.getByTestId('starter-pack-member-search')).toHaveCount(
        0,
      );
      await expect(page.getByTestId('starter-pack-submit-btn')).toBeDisabled();

      // Screenshot of error state
      await page.screenshot({
        path: '/tmp/starter-pack-member-load-error.png',
        fullPage: false,
      });

      // Pressing Enter in title input must NOT submit update request
      await page.getByTestId('starter-pack-title-input').focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      expect(routeState.updateCount).toBe(0);

      // === Scenario 2: Clicking retry recovers existing members and allows saving full memberUserIds ===
      routeState.failPackB = false;
      await page.getByTestId('starter-pack-members-retry-btn').click();
      await expect(
        page.getByTestId(`starter-pack-selected-member-${memberB.id}`),
      ).toBeVisible();
      await expect(
        page.getByTestId('starter-pack-members-load-error'),
      ).toHaveCount(0);
      await expect(
        page.getByTestId('starter-pack-member-search'),
      ).toBeVisible();
      await expect(page.getByTestId('starter-pack-submit-btn')).toBeEnabled();

      // Screenshot of recovered state
      await page.screenshot({
        path: '/tmp/starter-pack-member-load-recovered.png',
        fullPage: false,
      });

      const updatedTitleB = `关注包B_已恢复_${suffix}`;
      await page.getByTestId('starter-pack-title-input').fill(updatedTitleB);
      await page.getByTestId('starter-pack-submit-btn').click();
      await expect(page.getByTestId('starter-pack-submit-btn')).toHaveCount(0);
      expect(routeState.updateCount).toBe(1);
      expect(routeState.lastUpdateBody?.title).toBe(updatedTitleB);
      expect(routeState.lastUpdateBody?.memberUserIds).toEqual([memberB.id]);

      // === Scenario 3: Switching from Pack A -> Pack B (failing) does NOT retain Pack A's members, and slow Pack A response is discarded ===
      // 3a. Open Pack A normally so memberA is loaded, then close
      await page.getByTestId(`profile-starter-pack-edit-${packA.id}`).click();
      await expect(
        page.getByTestId(`starter-pack-selected-member-${memberA.id}`),
      ).toBeVisible();
      await page.getByRole('button', { name: '取消' }).click();
      await expect(page.getByTestId('starter-pack-submit-btn')).toHaveCount(0);

      // 3b. Open Pack A with delayed response, close immediately, open failing Pack B, then release delayed Pack A response
      routeState.delayPackA = true;
      routeState.failPackB = true;
      await page.getByTestId(`profile-starter-pack-edit-${packA.id}`).click();
      await expect(page.getByText('加载已有成员...')).toBeVisible();
      await page.getByRole('button', { name: '取消' }).click();
      await expect(page.getByTestId('starter-pack-submit-btn')).toHaveCount(0);

      await page.getByTestId(`profile-starter-pack-edit-${packB.id}`).click();
      await expect(
        page.getByTestId('starter-pack-members-load-error'),
      ).toBeVisible();
      await expect(
        page.getByTestId(`starter-pack-selected-member-${memberA.id}`),
      ).toHaveCount(0);
      await expect(page.getByTestId('starter-pack-submit-btn')).toBeDisabled();

      // Release slow Pack A response — loadSeqRef guard must discard it
      routeState.delayPackA = false;
      routeState.resolveDelayedPackA?.();
      await page.waitForTimeout(250);
      await expect(
        page.getByTestId('starter-pack-members-load-error'),
      ).toBeVisible();
      await expect(
        page.getByTestId(`starter-pack-selected-member-${memberA.id}`),
      ).toHaveCount(0);
      await expect(page.getByTestId('starter-pack-submit-btn')).toBeDisabled();

      // Close Pack B dialog
      await page.getByRole('button', { name: '取消' }).click();
      await expect(page.getByTestId('starter-pack-submit-btn')).toHaveCount(0);

      // === Scenario 4: StarterPackDetailView passes initialMembers -> displays immediately without extra GET & saves normally ===
      await page.goto(`/starter-packs/${encodeURIComponent(packA.id)}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.getByTestId('starter-pack-edit-btn')).toBeVisible();
      const getCountBeforeOpen = routeState.packAGetCount;
      await page.getByTestId('starter-pack-edit-btn').click();

      await expect(
        page.getByTestId(`starter-pack-selected-member-${memberA.id}`),
      ).toBeVisible();
      await expect(page.getByTestId('starter-pack-submit-btn')).toBeEnabled();
      expect(routeState.packAGetCount).toBe(getCountBeforeOpen);

      const updatedTitleA = `关注包A_详情编辑_${suffix}`;
      await page.getByTestId('starter-pack-title-input').fill(updatedTitleA);
      await page.getByTestId('starter-pack-submit-btn').click();
      await expect(page.getByTestId('starter-pack-submit-btn')).toHaveCount(0);
      expect(routeState.updateCount).toBe(2);
      expect(routeState.lastUpdateBody?.title).toBe(updatedTitleA);
      expect(routeState.lastUpdateBody?.memberUserIds).toEqual([memberA.id]);
    } finally {
      await memberACtx.dispose();
      await memberBCtx.dispose();
    }
  });
});
