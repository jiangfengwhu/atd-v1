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

test.describe('Cross-view safety sync & global privacy lists', () => {
  test('PostDetailView block collapses main post, syncs menu, hides reposts/bookmarks, and global desktop unblock restores feed & mounted profile', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxB = await playwright.request.newContext({ baseURL: origin });
    const ctxC = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now();
      const userB = await loginApiUser(
        ctxB,
        makeEmail('sync-author-b'),
        `SyncAuthorB_${suffix.toString().slice(-4)}`,
      );
      await loginApiUser(
        ctxC,
        makeEmail('sync-author-c'),
        `SyncAuthorC_${suffix.toString().slice(-4)}`,
      );

      // User B creates an original post and comments on it
      const postBContent = `主贴作者B的原创动态 ${suffix}`;
      const postBRes = await ctxB.post('/api/posts', {
        data: { content: postBContent },
      });
      expect(postBRes.status()).toBe(201);
      const postB = (await postBRes.json()).post;

      const commentBContent = `作者B的自评内容 ${suffix}`;
      const commentBRes = await ctxB.post(`/api/posts/${postB.id}/comments`, {
        data: { content: commentBContent },
      });
      expect(commentBRes.status()).toBe(201);

      // User C creates a post, and User B reposts it
      const postCContent = `用户C被B转发的动态 ${suffix}`;
      const postCRes = await ctxC.post('/api/posts', {
        data: { content: postCContent },
      });
      expect(postCRes.status()).toBe(201);
      const postC = (await postCRes.json()).post;

      const repostRes = await ctxB.post(`/api/posts/${postC.id}/repost`);
      expect(repostRes.status()).toBe(200);

      await page.setViewportSize({ width: 1280, height: 860 });
      await loginPageUser(page, makeEmail('sync-viewer-a'), 'SyncViewerA');

      // Follow User B so B's repost cards appear in the following feed
      const followRes = await page.request.post(
        `/api/users/${userB.id}/follow`,
      );
      expect(followRes.status()).toBe(200);

      // Bookmark User B's post so we can verify bookmarks view sync
      const bookmarkRes = await page.request.post(
        `/api/posts/${postB.id}/bookmark`,
      );
      expect(bookmarkRes.status()).toBe(200);

      // Load following feed so both B's original post and B's repost card are mounted
      await page.goto('/?sort=following', { waitUntil: 'networkidle' });
      await expect(
        page.locator('article', { hasText: postBContent }).first(),
      ).toBeVisible();
      await expect(
        page
          .locator('article', { hasText: `由 ${userB.nickname} 转发` })
          .first(),
      ).toBeVisible();

      // Mount BookmarksView too, then return to Feed so both stay mounted
      await page.locator('aside nav a[href="/bookmarks"]').click();
      await expect(page.getByText(postBContent).first()).toBeVisible();

      await page.locator('aside nav a[href="/"]').click();
      await expect(
        page.locator('article', { hasText: postBContent }).first(),
      ).toBeVisible();
      await expect(
        page
          .locator('article', { hasText: `由 ${userB.nickname} 转发` })
          .first(),
      ).toBeVisible();

      // Open PostDetailView for User B's post
      await page
        .locator('article', { hasText: postBContent })
        .first()
        .getByText(postBContent)
        .click();
      await expect(page.getByTestId('post-detail-more-menu')).toBeVisible();
      await expect(page.getByText(commentBContent)).toBeVisible();

      // Block author from PostDetailView
      await page.getByTestId('post-detail-more-menu').click();
      await page.getByTestId('safety-menu-block').click();
      const confirmDialog = page.getByTestId('block-user-confirm-dialog');
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认拉黑' }).click();

      // Main post collapses immediately, author comment disappears
      const hiddenCard = page.getByTestId('post-detail-hidden-card');
      await expect(hiddenCard).toBeVisible();
      await expect(hiddenCard).toContainText('已拉黑该作者');
      await expect(page.getByTestId('post-detail-unblock-btn')).toBeVisible();
      await expect(page.getByText(commentBContent)).toBeHidden();

      await page.screenshot({ path: '/tmp/post-detail-blocked-collapsed.png' });

      // SafetyActionMenu reflects blocked state ("解除拉黑")
      await page.getByTestId('post-detail-more-menu').click();
      await expect(page.getByTestId('safety-menu-unblock')).toBeVisible();
      await expect(page.getByTestId('safety-menu-block')).toHaveCount(0);
      await page.keyboard.press('Escape');

      // Return to mounted Feed via button on collapsed card
      await page.getByTestId('post-detail-back-feed-btn').click();
      await expect(
        page.locator('article', { hasText: postBContent }),
      ).toHaveCount(0);
      await expect(
        page.locator('article', { hasText: `由 ${userB.nickname} 转发` }),
      ).toHaveCount(0);

      // Switch to mounted Bookmarks view -> User B's post is removed
      await page.locator('aside nav a[href="/bookmarks"]').click();
      await expect(page.getByText(postBContent)).toHaveCount(0);

      // Navigate to User B's profile to keep ProfileView mounted in blocked state
      await page.goto(`/users/${userB.id}`, { waitUntil: 'networkidle' });
      await expect(page.getByText('你已拉黑该用户')).toBeVisible();

      // Open desktop account menu -> Settings Center -> Privacy & Safety -> Blocks tab
      await page.locator('button[aria-label^="个人资料"]').click();
      await expect(
        page.getByTestId('desktop-account-settings-center-btn'),
      ).toBeVisible();
      await page.screenshot({ path: '/tmp/desktop-account-safety-menu.png' });

      await page.getByTestId('desktop-account-settings-center-btn').click();
      await expect(page.getByTestId('settings-page')).toBeVisible();
      await page.getByTestId('settings-nav-privacy').click();
      const safetySection = page.getByTestId('settings-section-privacy');
      await expect(safetySection).toBeVisible();
      await safetySection.getByTestId('safety-group-filtering').click();
      await safetySection.getByTestId('safety-tab-blocks').click();
      await expect(safetySection).toContainText(userB.nickname);
      await page.screenshot({ path: '/tmp/global-safety-lists-dialog.png' });

      // Unblock from /settings/privacy (with ConfirmDialog)
      await safetySection.getByRole('button', { name: '解除拉黑' }).click();
      const unblockConfirm = page.getByTestId('safety-confirm-dialog');
      await expect(unblockConfirm).toBeVisible();
      await unblockConfirm
        .getByRole('button', { name: '确认解除拉黑' })
        .click();
      await expect(unblockConfirm).toBeHidden();
      await expect(safetySection).not.toContainText(userB.nickname);

      // Return to User B's profile and verify blocked state is cleared
      await page.goto(`/users/${userB.id}`, { waitUntil: 'networkidle' });
      await expect(page.getByText('你已拉黑该用户')).toHaveCount(0);

      // Navigating to Feed (latest) re-fetches and restores User B's post
      await page.locator('aside nav a[href="/"]').click();
      await expect(
        page.locator('article', { hasText: postBContent }).first(),
      ).toBeVisible();
    } finally {
      await ctxB.dispose();
      await ctxC.dispose();
    }
  });

  test('MessagesView block syncs to mounted feed and global SafetyListsDialog unblock restores DM thread', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxB = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now();
      const userB = await loginApiUser(
        ctxB,
        makeEmail('dm-sync-b'),
        `DmSyncB_${suffix.toString().slice(-4)}`,
      );

      const postBContent = `私信拉黑同步测试动态 ${suffix}`;
      const postBRes = await ctxB.post('/api/posts', {
        data: { content: postBContent },
      });
      expect(postBRes.status()).toBe(201);

      await page.setViewportSize({ width: 1280, height: 860 });
      const userA = await loginPageUser(
        page,
        makeEmail('dm-sync-a'),
        'DmSyncA',
      );

      // User B sends a DM to User A
      const dmRes = await ctxB.post(`/api/messages/with/${userA.id}`, {
        data: { content: `你好A ${suffix}` },
      });
      expect(dmRes.status()).toBe(201);

      // Verify postB is visible on mounted feed
      await expect(
        page.locator('article', { hasText: postBContent }).first(),
      ).toBeVisible();

      // Navigate to Messages and open conversation with User B
      await page.locator('aside nav a[href="/messages"]').click();
      await page.getByText(userB.nickname).first().click();
      await expect(page.getByTestId('dm-safety-menu')).toBeVisible();

      // Block User B from MessagesView
      await page.getByTestId('dm-safety-menu').click();
      await page.getByTestId('safety-menu-block').click();
      const dmConfirm = page.getByTestId('dm-block-confirm-dialog');
      await expect(dmConfirm).toBeVisible();
      await dmConfirm.getByRole('button', { name: '确认拉黑' }).click();

      await expect(page.getByTestId('dm-blocked-by-me-banner')).toBeVisible();

      // Open Settings Center -> Privacy & Safety -> Blocks tab to unblock User B
      await page.locator('button[aria-label^="个人资料"]').click();
      await page.getByTestId('desktop-account-settings-center-btn').click();
      await expect(page.getByTestId('settings-page')).toBeVisible();
      await page.getByTestId('settings-nav-privacy').click();
      const safetySection = page.getByTestId('settings-section-privacy');
      await expect(safetySection).toBeVisible();
      await safetySection.getByTestId('safety-group-filtering').click();
      await safetySection.getByTestId('safety-tab-blocks').click();
      await expect(safetySection).toContainText(userB.nickname);
      await safetySection.getByRole('button', { name: '解除拉黑' }).click();
      const unblockConfirm = page.getByTestId('safety-confirm-dialog');
      await expect(unblockConfirm).toBeVisible();
      await unblockConfirm
        .getByRole('button', { name: '确认解除拉黑' })
        .click();
      await expect(unblockConfirm).toBeHidden();
      await expect(safetySection).not.toContainText(userB.nickname);

      // Return to MessagesView and verify blocked banner is cleared
      await page.goto('/messages', { waitUntil: 'networkidle' });
      await page.getByText(userB.nickname).first().click();
      await expect(page.getByTestId('dm-blocked-by-me-banner')).toHaveCount(0);
    } finally {
      await ctxB.dispose();
    }
  });

  test('MobileAccountDialog exposes Settings Center entry and navigates to /settings/privacy', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginPageUser(page, makeEmail('mob-safety-a'), 'MobileSafetyA');

    // Tap 1: open mobile account dialog
    await page.getByTestId('mobile-account-trigger').click();
    const mobileDialog = page.getByTestId('mobile-account-dialog');
    await expect(mobileDialog).toBeVisible();

    const settingsBtn = page.getByTestId('mobile-account-settings-center-btn');
    await expect(settingsBtn).toBeVisible();
    await page.screenshot({ path: '/tmp/mobile-account-safety-entry.png' });

    // Tap 2: open Settings Center and switch to Privacy section
    await settingsBtn.click();
    await expect(page.getByTestId('settings-mobile-nav')).toBeVisible();
    await page.getByTestId('settings-mobile-nav-privacy').click();
    await expect(page.getByTestId('settings-section-privacy')).toBeVisible();
  });

  test('Feed ReportDialog quick-mute removes both original posts and repost cards', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxB = await playwright.request.newContext({ baseURL: origin });
    const ctxC = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now();
      const userB = await loginApiUser(
        ctxB,
        makeEmail('report-mute-b'),
        `ReportMuteB_${suffix.toString().slice(-4)}`,
      );
      await loginApiUser(
        ctxC,
        makeEmail('report-mute-c'),
        `ReportMuteC_${suffix.toString().slice(-4)}`,
      );

      const postBContent = `举报顺手屏蔽动态B ${suffix}`;
      const postBRes = await ctxB.post('/api/posts', {
        data: { content: postBContent },
      });
      expect(postBRes.status()).toBe(201);
      const postB = (await postBRes.json()).post;

      const postCContent = `被B转发的动态C ${suffix}`;
      const postCRes = await ctxC.post('/api/posts', {
        data: { content: postCContent },
      });
      expect(postCRes.status()).toBe(201);
      const postC = (await postCRes.json()).post;

      const repostRes = await ctxB.post(`/api/posts/${postC.id}/repost`);
      expect(repostRes.status()).toBe(200);

      await page.setViewportSize({ width: 1280, height: 860 });
      await loginPageUser(page, makeEmail('report-mute-a'), 'ReportMuteA');

      // Follow User B and open following feed so repost card is visible
      const followRes = await page.request.post(
        `/api/users/${userB.id}/follow`,
      );
      expect(followRes.status()).toBe(200);
      await page.goto('/?sort=following', { waitUntil: 'networkidle' });

      const postBCard = page
        .locator('article', { hasText: postBContent })
        .first();
      await expect(postBCard).toBeVisible();
      await expect(
        page
          .locator('article', { hasText: `由 ${userB.nickname} 转发` })
          .first(),
      ).toBeVisible();

      // Open ReportDialog on postB and trigger quick-mute
      await postBCard
        .locator(`[data-testid="post-more-menu-${postB.id}"]`)
        .click();
      await page.getByTestId('safety-menu-report').click();
      const reportDialog = page.getByTestId('report-dialog');
      await expect(reportDialog).toBeVisible();
      await page.getByTestId('report-submit-btn').click();
      await page.getByTestId('report-quick-mute-btn').click();
      await reportDialog.getByRole('button', { name: '完成' }).click();

      // Both original post and repost card are removed from feed
      await expect(
        page.locator('article', { hasText: postBContent }),
      ).toHaveCount(0);
      await expect(
        page.locator('article', { hasText: `由 ${userB.nickname} 转发` }),
      ).toHaveCount(0);
    } finally {
      await ctxB.dispose();
      await ctxC.dispose();
    }
  });
});
