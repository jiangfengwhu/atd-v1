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

test.describe('Per-post and per-thread notification muting E2E', () => {
  test('mutes a thread from NotificationsView with undo, shows PostDetailView banner, and manages/unmutes via SafetyListsDialog', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxB = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now().toString().slice(-5);
      await page.setViewportSize({ width: 1280, height: 860 });
      const userA = await loginPageUser(
        page,
        makeEmail('tm-author-a'),
        `ThreadAuthor_${suffix}`,
      );
      const userB = await loginApiUser(
        ctxB,
        makeEmail('tm-commenter-b'),
        `ThreadCommenter_${suffix}`,
      );

      // User A publishes a 2-post thread
      const rootContent = `关于前端性能优化的串联讨论 1/2 (${suffix})`;
      const childContent = `串联续帖补充指标与实践 2/2 (${suffix})`;
      const threadRes = await page.request.post('/api/posts/threads', {
        data: {
          posts: [{ content: rootContent }, { content: childContent }],
        },
      });
      expect(threadRes.status()).toBe(201);
      const threadJson = await threadRes.json();
      const rootPostId: string = threadJson.posts[0].id;
      const childPostId: string = threadJson.posts[1].id;

      // User B comments on the child post, likes the root post, and follows User A
      const commentRes = await ctxB.post(`/api/posts/${childPostId}/comments`, {
        data: { content: `非常有启发性的串联分享！(${suffix})` },
      });
      expect(commentRes.status()).toBe(201);

      const likeRes = await ctxB.post(`/api/posts/${rootPostId}/like`);
      expect(likeRes.status()).toBe(200);

      const followRes = await ctxB.post(`/api/users/${userA.id}/follow`);
      expect(followRes.status()).toBe(200);

      // Navigate to NotificationsView
      await page.goto('/notifications', { waitUntil: 'networkidle' });

      // Thread notifications and follow notification should be visible
      await expect(page.getByText(userB.nickname).first()).toBeVisible();
      const muteBtn = page.getByTestId('notification-mute-thread-btn').first();
      await expect(muteBtn).toBeVisible();

      // Click quick mute on the thread notification
      await muteBtn.click();

      // Soft-blue confirmation banner with undo button should appear
      const undoBanner = page.getByTestId('notifications-thread-muted-banner');
      await expect(undoBanner).toBeVisible();
      await expect(undoBanner).toContainText('已静音该串联对话的新通知');
      const undoBtn = page.getByTestId('notifications-undo-mute-thread-btn');
      await expect(undoBtn).toBeVisible();

      // Capture NotificationsView screenshot with confirmation banner
      await page.screenshot({ path: '/tmp/thread-mute-notifications.png' });

      // Follow notification must still remain visible, while thread notifications are gone
      await expect(page.getByText('关注了你')).toBeVisible();
      await expect(
        page.getByTestId('notification-mute-thread-btn'),
      ).toHaveCount(0);

      // Click undo -> thread notifications reappear
      await undoBtn.click();
      await expect(undoBanner).toBeHidden();
      await expect(
        page.getByTestId('notification-mute-thread-btn').first(),
      ).toBeVisible();

      // Mute again before checking PostDetailView and SafetyListsDialog
      await page.getByTestId('notification-mute-thread-btn').first().click();
      await expect(undoBanner).toBeVisible();

      // Navigate to PostDetailView of the root post
      await page.goto(`/posts/${rootPostId}`, { waitUntil: 'networkidle' });

      // Muted banner should be visible, while post content remains fully readable
      await expect(page.locator('p', { hasText: rootContent })).toBeVisible();
      const detailBanner = page.getByTestId('post-detail-thread-muted-banner');
      await expect(detailBanner).toBeVisible();
      await expect(detailBanner).toContainText('已静音此对话通知');
      await expect(
        page.getByTestId('post-detail-unmute-thread-btn'),
      ).toBeVisible();

      // Capture PostDetailView screenshot with muted banner
      await page.screenshot({ path: '/tmp/thread-mute-post-detail.png' });

      // Open Settings Center -> 隐私与屏蔽 -> "已静音对话" tab
      await page.locator('button[aria-label^="个人资料"]').click();
      await page.getByTestId('desktop-account-settings-center-btn').click();
      await expect(page.getByTestId('settings-page')).toBeVisible();
      await page.getByTestId('settings-nav-privacy').click();
      const safetySection = page.getByTestId('settings-section-privacy');
      await expect(safetySection).toBeVisible();

      const threadsTab = page.getByTestId('safety-tab-threads');
      await expect(threadsTab).toBeVisible();
      await threadsTab.click();

      // Verify muted thread root post summary & thread badge are displayed
      await expect(safetySection).toContainText(rootContent);
      await expect(safetySection).toContainText('串联 · 共 2 条');
      const unmuteThreadBtn = safetySection
        .getByTestId('unmute-thread-btn')
        .first();
      await expect(unmuteThreadBtn).toBeVisible();

      // Capture screenshot on the "已静音对话" tab
      await page.screenshot({ path: '/tmp/thread-mute-safety-dialog.png' });

      // Unmute from /settings/privacy -> item removed & return to PostDetailView
      await unmuteThreadBtn.click();
      await expect(safetySection).toContainText('当前没有静音任何对话');

      // Navigate back to PostDetailView and verify muted banner disappeared
      await page.goBack();
      await page.goBack();
      await expect(page).toHaveURL(/\/posts\//);
      await expect(detailBanner).toBeHidden();
    } finally {
      await ctxB.dispose();
    }
  });
});
