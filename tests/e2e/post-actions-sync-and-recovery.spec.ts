import { type APIRequestContext, expect, test } from '@playwright/test';

const RUN_ID = `hardening-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function makeEmail(label: string): string {
  return `${label}-${RUN_ID}@example.com`;
}

async function loginUserViaApi(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = await sendRes.json();
  expect(devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe('Post actions hardening, cross-view sync & error recovery', () => {
  test('AC-1: rapid clicks dedupe in-flight requests, roll back UI on 500/network failure, and show error Toast', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const postMarker = `并发回滚验证-${RUN_ID}`;
    const authorNick = `回滚作者${RUN_ID.slice(-4)}`;
    const readerNick = `回滚读者${RUN_ID.slice(-4)}`;

    let authorId = '';
    let postId = '';

    const seedCtx = await browser.newContext();
    try {
      const author = await loginUserViaApi(
        seedCtx.request,
        makeEmail('ac1-author'),
        authorNick,
      );
      authorId = author.id;
      const createRes = await seedCtx.request.post('/api/posts', {
        data: { content: `${postMarker} 验证并发防重、乐观回滚与失败提示` },
      });
      expect(createRes.status()).toBe(201);
      postId = (await createRes.json()).post.id;
    } finally {
      await seedCtx.close();
    }

    await loginUserViaApi(page.request, makeEmail('ac1-reader'), readerNick);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const feedCard = page
      .locator('main article')
      .filter({ hasText: postMarker })
      .first();
    await expect(feedCard).toBeVisible({ timeout: 10000 });

    // 1) Feed Like: rapid double-click with delayed 500 -> 1 request, rollback, Toast
    let feedLikeCalls = 0;
    await page.route(`**/api/posts/${postId}/like`, async (route) => {
      feedLikeCalls += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '点赞服务异常' }),
      });
    });

    const feedLikeBtn = feedCard.getByRole('button', { name: '点赞' });
    await feedLikeBtn.click();
    await feedLikeBtn.click();

    const toast = page.locator('div[role="alert"][aria-live="assertive"]');
    await expect(toast).toContainText('点赞服务异常', {
      timeout: 5000,
    });
    expect(feedLikeCalls).toBe(1);
    await expect(feedLikeBtn).toContainText('0');
    await expect(feedLikeBtn).not.toHaveClass(/(^|\s)text-danger-fg(\s|$)/);
    await page.unroute(`**/api/posts/${postId}/like`);

    // 2) Feed Bookmark: rapid double-click with delayed 500 -> 1 request, rollback, Toast
    let feedBookmarkCalls = 0;
    await page.route(`**/api/posts/${postId}/bookmark`, async (route) => {
      feedBookmarkCalls += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '收藏服务异常' }),
      });
    });

    const feedBookmarkBtn = feedCard.getByRole('button', { name: '收藏' });
    await feedBookmarkBtn.click();
    await feedBookmarkBtn.click();

    await expect(toast).toContainText('收藏服务异常', {
      timeout: 5000,
    });
    expect(feedBookmarkCalls).toBe(1);
    await expect(feedCard.getByRole('button', { name: '收藏' })).toBeVisible();
    await page.unroute(`**/api/posts/${postId}/bookmark`);

    // 3) DiscoverSidebar follow: rapid double-click on the SAME user with delayed 500 -> 1 request, rollback, Toast
    const discoverAside = page.locator('aside[aria-label="发现导航"]');
    const firstUserRow = discoverAside.locator('li').first();
    const sidebarFollowBtn = firstUserRow.getByRole('button');
    await expect(sidebarFollowBtn).toBeVisible({ timeout: 10000 });
    await expect(sidebarFollowBtn).toContainText('关注');

    let sidebarFollowCalls = 0;
    await page.route('**/api/users/*/follow', async (route) => {
      sidebarFollowCalls += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '推荐关注服务异常' }),
      });
    });

    await sidebarFollowBtn.click();
    await sidebarFollowBtn.click({ force: true });

    await expect(toast).toContainText('推荐关注服务异常', {
      timeout: 5000,
    });
    expect(sidebarFollowCalls).toBe(1);
    await expect(sidebarFollowBtn).toContainText('关注');
    await page.unroute('**/api/users/*/follow');

    // 4) BookmarksView: bookmark post first, then simulate 500 on like & bookmark
    const bmSeed = await page.request.post(`/api/posts/${postId}/bookmark`);
    expect(bmSeed.status()).toBe(200);

    await page.getByRole('link', { name: '收藏' }).first().click();
    await expect(page).toHaveURL(/\/bookmarks$/);
    const bmCard = page
      .locator('main article')
      .filter({ hasText: postMarker })
      .first();
    await expect(bmCard).toBeVisible({ timeout: 10000 });

    let bmLikeCalls = 0;
    await page.route(`**/api/posts/${postId}/like`, async (route) => {
      bmLikeCalls += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '收藏页点赞异常' }),
      });
    });

    const bmLikeBtn = bmCard.getByRole('button', { name: '点赞' });
    await bmLikeBtn.click();
    await bmLikeBtn.click();

    await expect(toast).toContainText('收藏页点赞异常', {
      timeout: 5000,
    });
    expect(bmLikeCalls).toBe(1);
    await expect(bmLikeBtn).toContainText('0');
    await page.unroute(`**/api/posts/${postId}/like`);

    // 5) PostDetailView: simulate 500 on like
    await page.goto(`/posts/${postId}`);
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });

    let detailLikeCalls = 0;
    await page.route(`**/api/posts/${postId}/like`, async (route) => {
      detailLikeCalls += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '详情页点赞异常' }),
      });
    });

    const detailLikeBtn = detailView.getByRole('button', { name: '点赞' });
    await detailLikeBtn.click();
    await detailLikeBtn.click();

    await expect(toast).toContainText('详情页点赞异常', {
      timeout: 5000,
    });
    expect(detailLikeCalls).toBe(1);
    await expect(detailLikeBtn).toContainText('0');
    await page.unroute(`**/api/posts/${postId}/like`);

    // 6) ProfileView header follow: simulate 500 on follow
    await page.goto(`/users/${authorId}`);
    await expect(page.getByRole('heading', { name: authorNick })).toBeVisible({
      timeout: 10000,
    });

    let profileFollowCalls = 0;
    await page.route(`**/api/users/${authorId}/follow`, async (route) => {
      profileFollowCalls += 1;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '个人主页关注异常' }),
      });
    });

    const headerFollowBtn = page.getByRole('button', { name: '关注' }).first();
    await headerFollowBtn.click();
    await headerFollowBtn.click({ force: true });

    await expect(toast).toContainText('个人主页关注异常', {
      timeout: 5000,
    });
    expect(profileFollowCalls).toBe(1);
    await expect(headerFollowBtn).toContainText('关注');
    await page.unroute(`**/api/users/${authorId}/follow`);

    expect(pageErrors).toEqual([]);
  });

  test('AC-2: liking on feed syncs to kept-alive BookmarksView & ProfileView (including header likesCount) and vice versa', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const postMarker = `跨视图点赞同步-${RUN_ID}`;
    const readerNick = `同步读者${RUN_ID.slice(-4)}`;

    let postId = '';
    const seedCtx = await browser.newContext();
    try {
      await loginUserViaApi(
        seedCtx.request,
        makeEmail('ac2-author'),
        `同步作者${RUN_ID.slice(-4)}`,
      );
      const createRes = await seedCtx.request.post('/api/posts', {
        data: {
          content: `${postMarker} 验证首页、收藏页与个人主页实时点赞同步`,
        },
      });
      expect(createRes.status()).toBe(201);
      postId = (await createRes.json()).post.id;
    } finally {
      await seedCtx.close();
    }

    await loginUserViaApi(page.request, makeEmail('ac2-reader'), readerNick);
    // Bookmark the post so it appears in BookmarksView and ProfileView bookmarks tab
    const bmRes = await page.request.post(`/api/posts/${postId}/bookmark`);
    expect(bmRes.status()).toBe(200);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const feedCard = page
      .locator('main article:visible')
      .filter({ hasText: postMarker })
      .first();
    await expect(feedCard).toBeVisible({ timeout: 10000 });

    // Mount BookmarksView (kept-alive)
    await page.getByRole('link', { name: '收藏' }).first().click();
    await expect(page).toHaveURL(/\/bookmarks$/);
    const bmCard = page
      .locator('main article:visible')
      .filter({ hasText: postMarker })
      .first();
    await expect(bmCard).toBeVisible({ timeout: 10000 });

    // Mount ProfileView (kept-alive) and open bookmarks tab so the post card is also rendered there
    await page.getByRole('link', { name: '主页' }).first().click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('heading', { name: readerNick })).toBeVisible({
      timeout: 10000,
    });
    const likesTab = page.getByRole('tab', { name: /点赞/ });
    await expect(likesTab).toContainText('(0)');
    await page.getByRole('tab', { name: /收藏/ }).click();
    const profileCard = page
      .locator('main article:visible')
      .filter({ hasText: postMarker })
      .first();
    await expect(profileCard).toBeVisible({ timeout: 10000 });

    // Switch back to Feed and like the post
    await page.getByRole('link', { name: '动态' }).first().click();
    await expect(feedCard).toBeVisible({ timeout: 10000 });
    await feedCard.getByRole('button', { name: '点赞' }).click();
    await expect(feedCard.getByRole('button', { name: '点赞' })).toContainText(
      '1',
    );
    await expect(feedCard.getByRole('button', { name: '点赞' })).toHaveClass(
      /(^|\s)text-danger-fg(\s|$)/,
    );

    // Switch to kept-alive BookmarksView -> like highlight & count synced!
    await page.getByRole('link', { name: '收藏' }).first().click();
    await expect(bmCard.getByRole('button', { name: '点赞' })).toContainText(
      '1',
    );
    await expect(bmCard.getByRole('button', { name: '点赞' })).toHaveClass(
      /(^|\s)text-danger-fg(\s|$)/,
    );

    // Switch to ProfileView -> header likesCount (1) & bookmarked card state synced!
    await page.getByRole('link', { name: '主页' }).first().click();
    await expect(likesTab).toContainText('(1)');
    await page.getByRole('tab', { name: /收藏/ }).click();
    await expect(profileCard).toBeVisible({ timeout: 10000 });
    await expect(
      profileCard.getByRole('button', { name: '点赞' }),
    ).toContainText('1');
    await expect(profileCard.getByRole('button', { name: '点赞' })).toHaveClass(
      /(^|\s)text-danger-fg(\s|$)/,
    );

    // Unlike inside ProfileView -> header likesCount returns to (0) & syncs back to Feed and BookmarksView
    await profileCard.getByRole('button', { name: '点赞' }).click();
    await expect(likesTab).toContainText('(0)');
    await expect(
      profileCard.getByRole('button', { name: '点赞' }),
    ).toContainText('0');

    // Verify kept-alive ProfileView sync when toggling like inside PostDetailView
    await profileCard
      .locator(`a[href="/posts/${encodeURIComponent(postId)}"]`)
      .click();
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await detailView.getByRole('button', { name: '点赞' }).click();
    await expect(
      detailView.getByRole('button', { name: '点赞' }),
    ).toContainText('1');
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(detailView).toHaveCount(0);
    await expect(likesTab).toContainText('(1)');
    await expect(
      profileCard.getByRole('button', { name: '点赞' }),
    ).toContainText('1');

    // Unlike again in ProfileView and verify sync to Feed and BookmarksView
    await profileCard.getByRole('button', { name: '点赞' }).click();
    await expect(likesTab).toContainText('(0)');

    await page.getByRole('link', { name: '收藏' }).first().click();
    await expect(bmCard.getByRole('button', { name: '点赞' })).toContainText(
      '0',
    );
    await expect(bmCard.getByRole('button', { name: '点赞' })).not.toHaveClass(
      /(^|\s)text-danger-fg(\s|$)/,
    );

    await page.getByRole('link', { name: '动态' }).first().click();
    await expect(feedCard.getByRole('button', { name: '点赞' })).toContainText(
      '0',
    );

    expect(pageErrors).toEqual([]);
  });

  test('AC-3: avatar upload failure keeps ProfileView mounted with Toast, and follows modal supports quick follow toggle', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const readerNick = `头像弹窗主${RUN_ID.slice(-4)}`;
    const followerNick = `粉丝用户${RUN_ID.slice(-4)}`;

    const reader = await loginUserViaApi(
      page.request,
      makeEmail('ac3-reader'),
      readerNick,
    );

    // Create a follower who follows reader
    const followerCtx = await browser.newContext();
    try {
      await loginUserViaApi(
        followerCtx.request,
        makeEmail('ac3-follower'),
        followerNick,
      );
      const followRes = await followerCtx.request.post(
        `/api/users/${reader.id}/follow`,
      );
      expect(followRes.status()).toBe(200);
    } finally {
      await followerCtx.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: readerNick })).toBeVisible({
      timeout: 10000,
    });

    // 1) Simulate avatar upload failure -> profile stays mounted and Toast is shown
    await page.route('**/api/uploads', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '图片上传服务暂不可用' }),
      });
    });

    const avatarInput = page.locator('input[type="file"]').first();
    await avatarInput.setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: TINY_PNG,
    });
    const confirmCropBtn = page.getByRole('button', { name: '确认裁剪' });
    await expect(confirmCropBtn).toBeVisible({ timeout: 10000 });
    await confirmCropBtn.click();

    const toast = page.locator('div[role="alert"][aria-live="assertive"]');
    await expect(toast).toContainText('图片上传服务暂不可用', {
      timeout: 10000,
    });
    // ProfileView must remain mounted with loaded data intact!
    await expect(page.getByRole('heading', { name: readerNick })).toBeVisible();
    await page.unroute('**/api/uploads');

    // 2) Open followers modal and toggle quick follow without navigating away
    const followingStatBtn = page
      .locator('section button')
      .filter({ hasText: '关注' })
      .first();
    const followersStatBtn = page
      .locator('section button')
      .filter({ hasText: '粉丝' })
      .first();
    await expect(followingStatBtn).toContainText('0');
    await expect(followersStatBtn).toContainText('1');

    await followersStatBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    const followerRow = dialog.locator('li', { hasText: followerNick });
    await expect(followerRow).toBeVisible();

    const quickFollowBtn = followerRow.getByRole('button', { name: '关注' });
    await expect(quickFollowBtn).toBeVisible();
    await quickFollowBtn.click();

    // Button toggles to 已关注, modal stays open, URL stays /profile, header followingCount becomes 1
    await expect(
      followerRow.getByRole('button', { name: '已关注' }),
    ).toBeVisible({ timeout: 5000 });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(followingStatBtn).toContainText('1');

    // Toggle back to unfollow
    await followerRow.getByRole('button', { name: '已关注' }).click();
    await expect(followerRow.getByRole('button', { name: '关注' })).toBeVisible(
      { timeout: 5000 },
    );
    await expect(followingStatBtn).toContainText('0');

    expect(pageErrors).toEqual([]);
  });

  test('AC-4: PostDetailView distinguishes 404 vs 500/network failure and recovers via in-place reload button', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const postTitle = `详情页错误恢复验证 ${RUN_ID}`;
    let postId = '';
    const seedCtx = await browser.newContext();
    try {
      await loginUserViaApi(
        seedCtx.request,
        makeEmail('ac4-author'),
        `恢复作者${RUN_ID.slice(-4)}`,
      );
      const createRes = await seedCtx.request.post('/api/posts', {
        data: {
          content: `${postTitle}\n用于验证 404 与 500 错误区分及就地重试`,
        },
      });
      expect(createRes.status()).toBe(201);
      postId = (await createRes.json()).post.id;
    } finally {
      await seedCtx.close();
    }

    await page.setViewportSize({ width: 1280, height: 800 });

    // 1) 404 Not Found: shows "无法访问该动态" + home link only (no reload button)
    await page.goto(`/posts/does-not-exist-${RUN_ID}`);
    const errorBox = page.getByTestId('post-detail-error');
    await expect(errorBox).toBeVisible({ timeout: 10000 });
    await expect(errorBox).toHaveAttribute('data-error-kind', 'not_found');
    await expect(errorBox.locator('h1')).toHaveText('无法访问该动态');
    await expect(errorBox.locator('a[href="/"]')).toBeVisible();
    await expect(
      errorBox.getByRole('button', { name: '重新加载' }),
    ).toHaveCount(0);

    // 2) 500 Transient error: shows "动态加载失败" + "重新加载" button that recovers on click
    let attempts = 0;
    await page.route(`**/api/posts/${postId}`, async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue();
        return;
      }
      attempts += 1;
      if (attempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '服务端临时故障，请稍后重试' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`/posts/${postId}`);
    await expect(errorBox).toBeVisible({ timeout: 10000 });
    await expect(errorBox).toHaveAttribute('data-error-kind', 'transient');
    await expect(errorBox.locator('h1')).toHaveText('动态加载失败');
    await expect(errorBox).toContainText('服务端临时故障，请稍后重试');
    const reloadBtn = errorBox.getByRole('button', { name: '重新加载' });
    await expect(reloadBtn).toBeVisible();

    // Click reload -> recovers and renders post content
    await reloadBtn.click();
    await expect(page.locator('main article h1')).toContainText(postTitle, {
      timeout: 10000,
    });
    expect(attempts).toBe(2);

    expect(pageErrors).toEqual([]);
  });
});
