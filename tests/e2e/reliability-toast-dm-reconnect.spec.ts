import { test, expect, type APIRequestContext, type WebSocketRoute } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', { data: { email } });
  expect(sendRes.status(), 'send-code 应返回 200').toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status(), 'verify-code 应返回 200').toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe.serial('Shared mutation toast, DM dedup, and reconnect resync E2E', () => {
  test('AC-1 & AC-3: HTTP 500 reverts optimistic like/bookmark/follow with retry toast & double-click sends only 1 request', async ({
    browser,
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1440, height: 900 });

    const suffix = Date.now().toString().slice(-5);
    const peerCtx = await browser.newContext();
    let peerUser: { id: string; email: string; nickname: string };
    try {
      peerUser = await loginUser(peerCtx.request, makeEmail('rel-peer'), `同行开发者${suffix}`);
    } finally {
      await peerCtx.close();
    }

    await loginUser(page.request, makeEmail('rel-user'), `测试用户${suffix}`);
    const postContent = `可靠性测试动态-${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: postContent },
    });
    expect(createRes.status()).toBe(201);
    const createdPost = (await createRes.json()).post as { id: string };

    await page.goto('/');
    const card = page.locator('article').filter({ hasText: postContent }).first();
    await expect(card).toBeVisible({ timeout: 10_000 });

    // 1) Simulate HTTP 500 on like -> optimistic state reverts, plain-language toast with retry appears, retry succeeds
    let failLike = true;
    await page.route(`**/api/posts/${createdPost.id}/like`, async (route) => {
      if (failLike) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal Server Error' }),
        });
      } else {
        await route.continue();
      }
    });

    const likeBtn = card.getByRole('button', { name: '点赞' });
    await expect(likeBtn).toContainText('0');
    await likeBtn.click();

    const errorToast = page.getByTestId('toast-error');
    await expect(errorToast).toBeVisible({ timeout: 5_000 });
    const toastText = await errorToast.innerText();
    expect(toastText).toContain('点赞失败');
    expect(toastText).not.toMatch(/500|HTTP|stack|Error/i);
    await expect(likeBtn).toContainText('0');

    // Capture screenshot of error toast with retry button
    await page.screenshot({ path: '/tmp/toast-error-retry.png' });

    // Retry succeeds when server recovers
    failLike = false;
    await errorToast.getByTestId('toast-retry-button').click();
    await expect(likeBtn).toContainText('1', { timeout: 5_000 });
    await page.unroute(`**/api/posts/${createdPost.id}/like`);

    // 2) Simulate HTTP 500 on bookmark -> reverts & shows retry toast
    let failBookmark = true;
    await page.route(`**/api/posts/${createdPost.id}/bookmark`, async (route) => {
      if (failBookmark) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Database offline' }),
        });
      } else {
        await route.continue();
      }
    });

    const bookmarkBtn = card.getByRole('button', { name: '收藏' });
    await expect(bookmarkBtn).toContainText('0');
    await bookmarkBtn.click();
    await expect(page.getByTestId('toast-error')).toBeVisible({ timeout: 5_000 });
    await expect(bookmarkBtn).toContainText('0');

    failBookmark = false;
    await page.getByTestId('toast-error').getByTestId('toast-retry-button').click();
    await expect(card.getByRole('button', { name: '取消收藏' })).toContainText('1', {
      timeout: 5_000,
    });
    await page.unroute(`**/api/posts/${createdPost.id}/bookmark`);

    // 3) Double-click on like during a slow response issues only ONE request
    let likeRequestCount = 0;
    await page.route(`**/api/posts/${createdPost.id}/like`, async (route) => {
      likeRequestCount += 1;
      await new Promise((r) => setTimeout(r, 450));
      await route.continue();
    });

    const likeResponsePromise = page.waitForResponse(
      (res) => res.url().includes(`/api/posts/${createdPost.id}/like`) && res.status() === 200
    );
    await likeBtn.click();
    // Attempt a rapid second click while in-flight
    await likeBtn.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await expect(likeBtn).toContainText('0', { timeout: 5_000 });
    await likeResponsePromise;
    await page.waitForTimeout(150);
    expect(likeRequestCount).toBe(1);
    await page.unroute(`**/api/posts/${createdPost.id}/like`);

    // 4) Follow failure on ProfileView reverts optimistic state and displays error toast with retry
    await page.goto(`/users/${encodeURIComponent(peerUser.id)}`);
    const followBtn = page.getByRole('button', { name: '关注', exact: true });
    await expect(followBtn).toBeVisible({ timeout: 10_000 });

    let failFollow = true;
    await page.route(`**/api/users/${peerUser.id}/follow`, async (route) => {
      if (failFollow) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Server error' }),
        });
      } else {
        await route.continue();
      }
    });

    await followBtn.click();
    await expect(page.getByTestId('toast-error')).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole('button', { name: '关注', exact: true })).toBeVisible();

    failFollow = false;
    await page.getByTestId('toast-error').getByTestId('toast-retry-button').click();
    await expect(page.getByRole('button', { name: '已关注', exact: true })).toBeVisible({
      timeout: 5_000,
    });
    await page.unroute(`**/api/users/${peerUser.id}/follow`);

    expect(pageErrors).toEqual([]);
  });

  test('AC-1 (Admin): Admin post delete failure keeps post visible, clears loading, and shows error toast', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1440, height: 900 });

    const suffix = Date.now().toString().slice(-5);
    await loginUser(page.request, makeEmail('adm-author'), `发帖作者${suffix}`);
    const postContent = `管理员删除失败测试-${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: postContent },
    });
    expect(createRes.status()).toBe(201);
    const createdPost = (await createRes.json()).post as { id: string };

    // Log in as admin
    const adminLoginRes = await page.request.post('/api/admin/login', {
      data: { password: 'admin' },
    });
    expect(adminLoginRes.status()).toBe(200);

    await page.goto('/admin');
    const postRow = page.locator('div, li, tr').filter({ hasText: postContent }).first();
    await expect(postRow).toBeVisible({ timeout: 10_000 });

    await page.route(`**/api/admin/posts/${createdPost.id}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Delete failed' }),
        });
      } else {
        await route.continue();
      }
    });

    const deleteBtn = postRow.getByRole('button', { name: /删除/ }).first();
    await deleteBtn.click();

    const errorToast = page.getByTestId('toast-error');
    await expect(errorToast).toBeVisible({ timeout: 5_000 });
    await expect(errorToast).toContainText('删除动态失败');
    await expect(errorToast.getByTestId('toast-retry-button')).toBeVisible();

    // Post stays visible and button is re-enabled
    await expect(postRow).toBeVisible();
    await expect(deleteBtn).toBeEnabled();

    await page.screenshot({ path: '/tmp/admin-delete-error-toast.png' });
    await page.unroute(`**/api/admin/posts/${createdPost.id}`);
    expect(pageErrors).toEqual([]);
  });

  test('AC-2: HTTP 401 on like or bookmark in BookmarksView opens authentication dialog', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1440, height: 900 });

    const suffix = Date.now().toString().slice(-5);
    await loginUser(page.request, makeEmail('bm-401'), `收藏用户${suffix}`);
    const postContent = `收藏401测试-${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: postContent },
    });
    expect(createRes.status()).toBe(201);
    const createdPost = (await createRes.json()).post as { id: string };

    // Bookmark the post first via API
    const bmRes = await page.request.post(`/api/posts/${createdPost.id}/bookmark`);
    expect(bmRes.status()).toBe(200);

    await page.goto('/bookmarks');
    const card = page.locator('article').filter({ hasText: postContent }).first();
    await expect(card).toBeVisible({ timeout: 10_000 });

    // Simulate expired session (HTTP 401) on like inside BookmarksView
    await page.route(`**/api/posts/${createdPost.id}/like`, async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: '请先登录' }),
      });
    });

    await card.getByRole('button', { name: '点赞' }).click();

    // AuthDialog should open
    const authDialog = page.getByRole('dialog');
    await expect(authDialog).toBeVisible({ timeout: 5_000 });
    await expect(authDialog).toContainText(/登录|邮箱/);

    await page.unroute(`**/api/posts/${createdPost.id}/like`);
    expect(pageErrors).toEqual([]);
  });

  test('AC-4: Failing api.getFollows in ProfileView renders error notice with retry instead of empty-list copy', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1440, height: 900 });

    const suffix = Date.now().toString().slice(-5);
    const user = await loginUser(page.request, makeEmail('follows-err'), `关系用户${suffix}`);

    let failFollows = true;
    await page.route(`**/api/users/${user.id}/follows*`, async (route) => {
      if (failFollows) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal Error' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/profile');
    const followersBtn = page.getByRole('button', { name: /粉丝/ }).first();
    await expect(followersBtn).toBeVisible({ timeout: 10_000 });
    await followersBtn.click();

    const errorState = page.getByTestId('follows-error-state');
    await expect(errorState).toBeVisible({ timeout: 5_000 });
    await expect(errorState).toContainText('加载粉丝列表失败');
    await expect(page.getByText('还没有粉丝')).toHaveCount(0);

    await page.screenshot({ path: '/tmp/follows-error-retry.png' });

    // Retry recovers and shows real empty state
    failFollows = false;
    await errorState.getByRole('button', { name: '重试' }).click();
    await expect(page.getByText('还没有粉丝')).toBeVisible({ timeout: 5_000 });

    await page.unroute(`**/api/users/${user.id}/follows*`);
    expect(pageErrors).toEqual([]);
  });

  test('AC-5: Sending a DM when dm:new arrives before HTTP 201 renders exactly one bubble with zero React key warnings', async ({
    browser,
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1440, height: 900 });

    const suffix = Date.now().toString().slice(-5);
    const peerCtx = await browser.newContext();
    let peerUser: { id: string; email: string; nickname: string };
    try {
      peerUser = await loginUser(peerCtx.request, makeEmail('dm-peer'), `私信好友${suffix}`);
    } finally {
      await peerCtx.close();
    }

    await loginUser(page.request, makeEmail('dm-sender'), `私信发送者${suffix}`);

    // Open peer profile and click "发私信"
    await page.goto(`/users/${encodeURIComponent(peerUser.id)}`);
    await page.getByRole('button', { name: '发私信' }).click();
    const input = page.getByPlaceholder(/输入私信内容|发送消息/);
    await expect(input).toBeVisible({ timeout: 10_000 });

    // Delay the HTTP 201 response to POST /api/messages/with/:peerId so the dm:new WebSocket echo arrives first
    await page.route(`**/api/messages/with/${peerUser.id}`, async (route) => {
      if (route.request().method() === 'POST') {
        const response = await route.fetch();
        // Hold HTTP response for 600ms so WS dm:new frame arrives first
        await new Promise((r) => setTimeout(r, 600));
        await route.fulfill({ response });
      } else {
        await route.continue();
      }
    });

    const uniqueDmText = `去重私信验证-${suffix}`;
    await input.fill(uniqueDmText);
    await page.getByRole('button', { name: '发送', exact: true }).click();

    // Wait for message to appear AND for delayed HTTP 201 response to settle
    await expect(page.getByText(uniqueDmText).first()).toBeVisible({ timeout: 5_000 });
    await page.waitForTimeout(1_000);

    // Count message bubbles (whitespace-pre-wrap rounded-2xl) containing the message text
    const bubbleCount = await page
      .locator('div.whitespace-pre-wrap')
      .filter({ hasText: uniqueDmText })
      .count();
    expect(bubbleCount).toBe(1);

    // Zero React duplicate key warnings
    const keyWarnings = consoleErrors.filter((msg) =>
      /same key|duplicate key|unique "key"/i.test(msg)
    );
    expect(keyWarnings).toEqual([]);
    expect(pageErrors).toEqual([]);

    await page.screenshot({ path: '/tmp/dm-dedup-thread.png' });
    await page.unroute(`**/api/messages/with/${peerUser.id}`);
  });

  test('AC-6: Dropping and restoring /api/ws shows reconnecting indicator and refreshes unread counts, active DM thread, and notifications', async ({
    browser,
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1440, height: 900 });

    const suffix = Date.now().toString().slice(-5);
    const mainUser = await loginUser(page.request, makeEmail('ws-main'), `重连主用户${suffix}`);
    const mainPostRes = await page.request.post('/api/posts', {
      data: { content: `重连通知测试帖-${suffix}` },
    });
    expect(mainPostRes.status()).toBe(201);
    const mainPost = (await mainPostRes.json()).post as { id: string };

    const peerCtx = await browser.newContext();
    const peerUser = await loginUser(peerCtx.request, makeEmail('ws-peer'), `重连好友${suffix}`);

    // Seed an initial DM so the thread exists
    const initDmRes = await peerCtx.request.post(`/api/messages/with/${mainUser.id}`, {
      data: { content: `初始私信-${suffix}` },
    });
    expect(initDmRes.status()).toBe(201);

    // Intercept /api/ws to simulate drop and recovery
    let blockWs = false;
    let activeClientWs: WebSocketRoute | null = null;
    await page.routeWebSocket(/\/api\/ws/, (ws) => {
      if (blockWs) {
        ws.close({ code: 1006, reason: 'Simulated offline' });
        return;
      }
      activeClientWs = ws;
      ws.connectToServer();
    });

    // 1) Open DM thread with peer
    await page.goto('/messages');
    await expect(page.getByText(peerUser.nickname).first()).toBeVisible({ timeout: 10_000 });
    await page.getByText(peerUser.nickname).first().click();
    await expect(page.getByText(`初始私信-${suffix}`).first()).toBeVisible({ timeout: 10_000 });

    // Wait briefly to ensure initial WS is connected
    await page.waitForTimeout(500);
    expect(activeClientWs).not.toBeNull();

    // Drop the WebSocket connection and block reconnect temporarily
    blockWs = true;
    activeClientWs!.close({ code: 1006, reason: 'Simulated Wi-Fi drop' });

    // Reconnecting indicator must appear
    const indicator = page.getByTestId('realtime-reconnecting-indicator');
    await expect(indicator).toBeVisible({ timeout: 5_000 });
    await expect(indicator).toContainText('正在重连');

    await page.screenshot({ path: '/tmp/realtime-reconnecting.png' });

    // While disconnected, peer sends a missed DM AND likes mainUser's post (missed notification)
    const missedDmText = `断线补发私信-${suffix}`;
    const missedDmRes = await peerCtx.request.post(`/api/messages/with/${mainUser.id}`, {
      data: { content: missedDmText },
    });
    expect(missedDmRes.status()).toBe(201);

    const missedLikeRes = await peerCtx.request.post(`/api/posts/${mainPost.id}/like`);
    expect(missedLikeRes.status()).toBe(200);

    // Restore WS connectivity
    blockWs = false;

    // Indicator should clear once reconnected, active DM thread should receive missedDmText, and notification unread badge should refresh!
    await expect(indicator).toBeHidden({ timeout: 8_000 });
    await expect(page.getByText(missedDmText).first()).toBeVisible({ timeout: 6_000 });

    // Check notification unread badge on sidebar updated via reconnect catch-up
    const notifNavBtn = page.getByRole('button', { name: /通知/ }).first();
    await expect(notifNavBtn).toContainText('1', { timeout: 6_000 });

    // 2) Now navigate to NotificationsView and verify reconnect resyncs notifications list
    await notifNavBtn.click();
    await expect(page.getByText(peerUser.nickname).first()).toBeVisible({ timeout: 10_000 });

    // Wait for WS active reference and drop again
    await page.waitForTimeout(500);
    blockWs = true;
    activeClientWs!.close({ code: 1006, reason: 'Second drop' });
    await expect(indicator).toBeVisible({ timeout: 5_000 });

    // Peer comments on mainUser's post while disconnected
    const missedCommentText = `断线期间新评论-${suffix}`;
    const missedCommentRes = await peerCtx.request.post(`/api/posts/${mainPost.id}/comments`, {
      data: { content: missedCommentText },
    });
    expect(missedCommentRes.status()).toBe(201);

    // Restore WS connectivity -> NotificationsView should silently catch up and render the new comment notification
    blockWs = false;
    await expect(indicator).toBeHidden({ timeout: 8_000 });
    await expect(page.getByText(missedCommentText).first()).toBeVisible({ timeout: 6_000 });

    await peerCtx.close();
    expect(pageErrors).toEqual([]);
  });
});
