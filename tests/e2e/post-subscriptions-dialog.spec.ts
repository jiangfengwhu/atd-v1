import { expect, type Page, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function createUserViaApi(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe
  .serial('通知设置弹窗：已订阅创作者分页加载、错误重试与通知页主页跳转', () => {
    test('支持超过 50 人的增量分页加载、失败重试、取消订阅计数同步，以及从通知页点击创作者跳转个人主页', async ({
      browser,
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });

      // Create a real creator in an isolated browser context so navigating to their profile renders real data
      const creatorCtx = await browser.newContext();
      const creatorPage = await creatorCtx.newPage();
      const creator = await createUserViaApi(
        creatorPage,
        makeEmail('sub-creator'),
        '订阅跳转创作者',
      );
      await creatorCtx.close();

      // Login as the viewer
      await createUserViaApi(page, makeEmail('sub-viewer'), '订阅分页测试');

      // Build 55 subscribed accounts (index 0 is the real creator)
      const allAccounts = Array.from({ length: 55 }, (_, i) => {
        if (i === 0) {
          return {
            id: creator.id,
            nickname: creator.nickname,
            avatarSeed: 'creator_seed',
            avatarUrl: '',
            bio: '点击进入个人主页',
            isOfficial: false,
            postSubscriptionPolicy: 'followers',
            isSubscriptionDisabled: false,
            followedAt: '2026-06-15T10:00:00.000Z',
          };
        }
        return {
          id: `mock_creator_${String(i + 1).padStart(2, '0')}`,
          nickname: `创作者_${String(i + 1).padStart(2, '0')}`,
          avatarSeed: `seed_${i + 1}`,
          avatarUrl: '',
          bio: `第 ${i + 1} 位已订阅创作者`,
          isOfficial: false,
          postSubscriptionPolicy: 'followers',
          isSubscriptionDisabled: false,
          followedAt: '2026-06-15T10:00:00.000Z',
        };
      });

      let currentAccounts = [...allAccounts];
      let failNextLoadMore = true;
      const requestedOffsets: number[] = [];

      await page.route('**/api/users/me/post-subscriptions*', async (route) => {
        const url = new URL(route.request().url());
        const limit = Number(url.searchParams.get('limit') ?? '50');
        const offset = Number(url.searchParams.get('offset') ?? '0');
        requestedOffsets.push(offset);

        if (offset > 0 && failNextLoadMore) {
          failNextLoadMore = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '模拟加载更多失败' }),
          });
          return;
        }

        const slice = currentAccounts.slice(offset, offset + limit);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            accounts: slice,
            total: currentAccounts.length,
          }),
        });
      });

      await page.route('**/api/users/*/post-subscription', async (route) => {
        if (route.request().method() === 'PUT') {
          const match = route
            .request()
            .url()
            .match(/\/api\/users\/([^/]+)\/post-subscription/);
          const targetId = match?.[1] ? decodeURIComponent(match[1]) : '';
          currentAccounts = currentAccounts.filter((a) => a.id !== targetId);
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, notifyOnPost: false }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/notifications', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '通知设置' }).click();

      const dialog = page.getByTestId('notification-preferences-dialog');
      await expect(dialog).toBeVisible();

      // Verify first page (50 of 55) loaded with Load More button
      await expect(
        dialog.getByTestId('post-subscriptions-heading'),
      ).toContainText('已开启发帖订阅的账号（55）');
      await expect(
        dialog.getByTestId('post-subscriptions-list').locator('li'),
      ).toHaveCount(50);
      await expect(
        dialog.getByTestId('post-subscriptions-progress'),
      ).toContainText('已加载 50 / 55');

      const loadMoreBtn = dialog.getByTestId(
        'post-subscriptions-load-more-btn',
      );
      await loadMoreBtn.scrollIntoViewIfNeeded();
      await expect(loadMoreBtn).toBeVisible();

      await page.screenshot({
        path: '/tmp/post-subscriptions-dialog-paginated.png',
        animations: 'disabled',
      });

      // Trigger first Load More -> mocked 500 error shows retry UI without losing existing 50 rows
      await loadMoreBtn.click();
      await expect(
        dialog.getByTestId('post-subscriptions-load-more-error'),
      ).toContainText('模拟加载更多失败');
      await expect(
        dialog.getByTestId('post-subscriptions-list').locator('li'),
      ).toHaveCount(50);

      // Unsubscribe one creator from page 1 -> loaded count becomes 49, total becomes 54
      const unsubBtn = dialog.getByTestId(
        'post-subscription-unsubscribe-mock_creator_02',
      );
      await unsubBtn.scrollIntoViewIfNeeded();
      await unsubBtn.click();
      await expect(
        dialog.getByTestId('post-subscriptions-heading'),
      ).toContainText('已开启发帖订阅的账号（54）');
      await expect(
        dialog.getByTestId('post-subscriptions-list').locator('li'),
      ).toHaveCount(49);

      // Click Retry Load More -> requests offset=49 and appends remaining 5 accounts (total 54, no duplicates)
      const retryBtn = dialog.getByTestId(
        'post-subscriptions-load-more-retry-btn',
      );
      await retryBtn.scrollIntoViewIfNeeded();
      await retryBtn.click();
      await expect(
        dialog.getByTestId('post-subscriptions-list').locator('li'),
      ).toHaveCount(54);
      await expect(
        dialog.getByTestId('post-subscriptions-all-loaded'),
      ).toContainText('已显示全部 54 个已订阅账号');
      await expect(
        dialog.getByTestId('post-subscription-item-mock_creator_55'),
      ).toBeVisible();
      expect(requestedOffsets).toEqual([0, 50, 49]);

      // Click the real creator entry from NotificationsView's dialog -> closes dialog and opens profile
      const openCreatorBtn = dialog.getByTestId(
        `post-subscription-open-user-${creator.id}`,
      );
      await openCreatorBtn.scrollIntoViewIfNeeded();
      await expect(openCreatorBtn).toBeEnabled();
      await openCreatorBtn.click();

      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(new RegExp(`/users/${creator.id}`));
      await expect(
        page.getByRole('heading', { name: creator.nickname }),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/post-subscriptions-profile-nav.png',
        animations: 'disabled',
      });
    });
  });
