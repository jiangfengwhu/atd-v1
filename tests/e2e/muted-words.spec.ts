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

test.describe('Muted words & topics management UI and feed filtering', () => {
  test('SafetyListsDialog 屏蔽词 tab validation, create, feed filtering, and delete flow', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxAuthor = await playwright.request.newContext({ baseURL: origin });

    const uniq = Date.now().toString(36);
    const spoilerWord = `剧透词${uniq}`;
    const topicTag = `热点话题${uniq}`;
    const spoilerPostText = `大结局抢先看：${spoilerWord} 剧情解析`;
    const topicPostText = `今日刷屏讨论 #${topicTag} 大家怎么看`;
    const normalPostText = `正常技术分享内容 ${uniq}`;

    try {
      await loginApiUser(
        ctxAuthor,
        makeEmail('mw-author'),
        `Author_${uniq.slice(-4)}`,
      );

      // Author publishes 3 posts: spoiler content, topic tag, and normal post
      for (const content of [spoilerPostText, topicPostText, normalPostText]) {
        const res = await ctxAuthor.post('/api/posts', {
          data: { content },
        });
        expect(res.status()).toBe(201);
      }

      // Viewer logs in on desktop viewport
      await page.setViewportSize({ width: 1280, height: 840 });
      await loginPageUser(
        page,
        makeEmail('mw-viewer'),
        `Viewer_${uniq.slice(-4)}`,
      );

      // All 3 posts initially visible in feed
      await expect(page.getByText(spoilerPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(topicPostText)).toBeVisible();
      await expect(page.getByText(normalPostText)).toBeVisible();

      // Open Profile -> SafetyListsDialog -> 屏蔽词 tab (via SPA nav)
      await page.locator('nav[aria-label="主导航"] a[href="/profile"]').click();
      await page.locator('[data-testid="profile-more-actions-btn"]').click();
      await page.locator('[data-testid="profile-safety-lists-btn"]').click();

      const dialog = page.locator('[data-testid="safety-lists-dialog"]');
      await expect(dialog).toBeVisible();

      await dialog.locator('[data-testid="safety-tab-words"]').click();
      await expect(
        dialog.locator('[data-testid="muted-word-form"]'),
      ).toBeVisible();

      const input = dialog.locator('[data-testid="muted-word-input"]');
      const submitBtn = dialog.locator('[data-testid="muted-word-submit-btn"]');
      const formError = dialog.locator('[data-testid="muted-word-form-error"]');

      // 1. Empty validation
      await input.fill('   ');
      await submitBtn.click();
      await expect(formError).toContainText('请输入要屏蔽的关键词或话题');

      // 2. Over-length validation (> 64 chars)
      await input.fill('超'.repeat(65));
      await submitBtn.click();
      await expect(formError).toContainText('屏蔽词长度不能超过 64 个字符');

      // 3. Add keyword rule (both, all, 7 days, muteNotifications = true)
      await input.fill(spoilerWord);
      await dialog
        .locator('[data-testid="muted-word-target-select"]')
        .selectOption('both');
      await dialog
        .locator('[data-testid="muted-word-scope-select"]')
        .selectOption('all');
      await dialog
        .locator('[data-testid="muted-word-duration-select"]')
        .selectOption(String(24 * 7));
      await dialog
        .locator('[data-testid="muted-word-notifications-checkbox"]')
        .check();
      await submitBtn.click();

      const list = dialog.locator('[data-testid="muted-words-list"]');
      await expect(list).toContainText(spoilerWord);
      await expect(list).toContainText('静音通知');
      await expect(list).toContainText('剩余约 7 天');

      // 4. Add #topic rule (tag only, exclude_following, permanent, muteNotifications = false)
      await input.fill(`#${topicTag}`);
      await dialog
        .locator('[data-testid="muted-word-target-select"]')
        .selectOption('tag');
      await dialog
        .locator('[data-testid="muted-word-scope-select"]')
        .selectOption('exclude_following');
      await dialog
        .locator('[data-testid="muted-word-duration-select"]')
        .selectOption('permanent');
      await dialog
        .locator('[data-testid="muted-word-notifications-checkbox"]')
        .uncheck();
      await submitBtn.click();

      await expect(list).toContainText(`#${topicTag}`);
      await expect(list).toContainText('仅话题');
      await expect(list).toContainText('排除已关注');

      // 5. Duplicate keyword overwrite hint when typing an existing keyword
      await input.fill(spoilerWord);
      const overwriteHint = dialog.locator(
        '[data-testid="muted-word-overwrite-hint"]',
      );
      await expect(overwriteHint).toBeVisible();
      await expect(overwriteHint).toContainText('覆盖更新');
      await expect(submitBtn).toContainText('更新规则');
      await input.fill('');
      await expect(overwriteHint).toBeHidden();
      await expect(submitBtn).toContainText('添加');

      // 6. In-place edit existing rule via 编辑 button
      const spoilerItem = dialog
        .locator('[data-testid="muted-word-item"]')
        .filter({ hasText: spoilerWord });
      await spoilerItem.locator('[data-testid="muted-word-edit-btn"]').click();
      await expect(input).toHaveValue(spoilerWord);
      await expect(overwriteHint).toContainText('正在编辑规则');
      await expect(submitBtn).toContainText('更新规则');
      await expect(
        dialog.locator('[data-testid="muted-word-cancel-edit-btn"]'),
      ).toBeVisible();

      // Change duration to 24h and actorScope to all, then capture edit-mode screenshot
      await dialog
        .locator('[data-testid="muted-word-duration-select"]')
        .selectOption('24');
      await page.screenshot({
        path: '/tmp/muted-words-dialog-edit.png',
      });

      await submitBtn.click();
      await expect(
        dialog.locator('[data-testid="muted-word-cancel-edit-btn"]'),
      ).toBeHidden();
      await expect(spoilerItem).toContainText('剩余约 1 天');

      // Capture screenshot of the SafetyListsDialog 屏蔽词 tab
      await page.screenshot({
        path: '/tmp/muted-words-dialog.png',
      });

      // Close dialog and return to feed -> matching posts are hidden, normal post stays visible
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      await page.locator('nav[aria-label="主导航"] a[href="/"]').click();
      await expect(page.getByText(normalPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(spoilerPostText)).toHaveCount(0);
      await expect(page.getByText(topicPostText)).toHaveCount(0);

      // Capture screenshot of filtered feed
      await page.screenshot({
        path: '/tmp/muted-words-feed-filtered.png',
      });

      // Delete both rules and confirm posts reappear
      await page.locator('nav[aria-label="主导航"] a[href="/profile"]').click();
      await page.locator('[data-testid="profile-more-actions-btn"]').click();
      await page.locator('[data-testid="profile-safety-lists-btn"]').click();
      await expect(dialog).toBeVisible();
      await dialog.locator('[data-testid="safety-tab-words"]').click();

      const deleteButtons = dialog.locator(
        '[data-testid="muted-word-delete-btn"]',
      );
      await expect(deleteButtons).toHaveCount(2);
      await deleteButtons.first().click();
      const confirmDialog = page.locator(
        '[data-testid="safety-confirm-dialog"]',
      );
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();
      await expect(confirmDialog).toBeHidden();
      await expect(deleteButtons).toHaveCount(1);
      await deleteButtons.first().click();
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();
      await expect(confirmDialog).toBeHidden();
      await expect(deleteButtons).toHaveCount(0);

      await page.keyboard.press('Escape');
      await page.locator('nav[aria-label="主导航"] a[href="/"]').click();

      await expect(page.getByText(spoilerPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(topicPostText)).toBeVisible();
      await expect(page.getByText(normalPostText)).toBeVisible();
    } finally {
      await ctxAuthor.dispose();
    }
  });

  test('Muted words filter comments, profile, bookmarks, and suppress realtime notifications', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxAuthor = await playwright.request.newContext({ baseURL: origin });

    const uniq = Date.now().toString(36);
    const spoilerWord = `剧透屏蔽${uniq}`;
    const authorSpoilerPost = `作者剧透贴 ${spoilerWord}`;
    const authorNormalPost = `作者正常贴 ${uniq}`;
    const strangerSpoilerComment = `陌生人剧透评论 ${spoilerWord}`;
    const selfSpoilerComment = `我自己剧透评论 ${spoilerWord}`;
    const normalComment = `正常评论内容 ${uniq}`;

    try {
      const author = await loginApiUser(
        ctxAuthor,
        makeEmail('mw-cross-author'),
        `CrossAuthor_${uniq.slice(-4)}`,
      );

      await page.setViewportSize({ width: 1280, height: 840 });
      await loginPageUser(
        page,
        makeEmail('mw-cross-viewer'),
        `CrossViewer_${uniq.slice(-4)}`,
      );

      // Author creates a spoiler post and a normal post
      const spoilerPostRes = await ctxAuthor.post('/api/posts', {
        data: { content: authorSpoilerPost },
      });
      expect(spoilerPostRes.status()).toBe(201);
      const spoilerPostId = (await spoilerPostRes.json()).post.id as string;

      const normalPostRes = await ctxAuthor.post('/api/posts', {
        data: { content: authorNormalPost },
      });
      expect(normalPostRes.status()).toBe(201);
      const normalPostId = (await normalPostRes.json()).post.id as string;

      // Viewer creates their own post so author can comment on it to trigger notification
      const viewerPostRes = await page.request.post('/api/posts', {
        data: { content: `我的测试动态 ${uniq}` },
      });
      expect(viewerPostRes.status()).toBe(201);
      const viewerPostId = (await viewerPostRes.json()).post.id as string;

      // Bookmark both author posts as viewer
      expect(
        (
          await page.request.post(`/api/posts/${spoilerPostId}/bookmark`)
        ).status(),
      ).toBe(200);
      expect(
        (
          await page.request.post(`/api/posts/${normalPostId}/bookmark`)
        ).status(),
      ).toBe(200);

      // Seed comments on normalPost: stranger spoiler, stranger normal, viewer self spoiler
      expect(
        (
          await ctxAuthor.post(`/api/posts/${normalPostId}/comments`, {
            data: { content: strangerSpoilerComment },
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await ctxAuthor.post(`/api/posts/${normalPostId}/comments`, {
            data: { content: normalComment },
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await page.request.post(`/api/posts/${normalPostId}/comments`, {
            data: { content: selfSpoilerComment },
          })
        ).status(),
      ).toBe(201);

      // Viewer adds muted word rule with muteNotifications = true
      const addRuleRes = await page.request.post('/api/users/me/muted-words', {
        data: {
          keyword: spoilerWord,
          target: 'both',
          actorScope: 'all',
          muteNotifications: true,
        },
      });
      expect(addRuleRes.status()).toBe(200);

      // 1. Open Post Detail -> stranger spoiler comment is hidden; normal & self spoiler comments visible
      await page.goto(`/posts/${normalPostId}`, { waitUntil: 'networkidle' });
      await expect(page.getByText(normalComment)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(selfSpoilerComment)).toBeVisible();
      await expect(page.getByText(strangerSpoilerComment)).toHaveCount(0);

      // 2. Open Bookmarks -> spoiler post hidden, normal post visible
      await page.goto('/bookmarks', { waitUntil: 'networkidle' });
      await expect(page.getByText(authorNormalPost)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(authorSpoilerPost)).toHaveCount(0);

      // 3. Open Author's Profile -> spoiler post hidden, normal post visible
      await page.goto(`/users/${author.id}`, { waitUntil: 'networkidle' });
      await expect(page.getByText(authorNormalPost)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(authorSpoilerPost)).toHaveCount(0);

      // 4. Open Notifications -> author comments with spoilerWord on viewer's post -> suppressed from realtime push
      await page.goto('/notifications', { waitUntil: 'networkidle' });
      const mutedCommentText = `实时静音测试 ${spoilerWord}`;
      expect(
        (
          await ctxAuthor.post(`/api/posts/${viewerPostId}/comments`, {
            data: { content: mutedCommentText },
          })
        ).status(),
      ).toBe(201);

      // Wait briefly to confirm no realtime notification:new is inserted
      await page.waitForTimeout(1000);
      await expect(page.getByText(mutedCommentText)).toHaveCount(0);

      // Unread count remains 0
      const unreadRes = await page.request.get(
        '/api/notifications/unread-count',
      );
      expect(unreadRes.status()).toBe(200);
      const unreadJson = await unreadRes.json();
      expect(unreadJson.notificationsUnread).toBe(0);
    } finally {
      await ctxAuthor.dispose();
    }
  });

  test('Muted words warn action folds post with expand/collapse toggle and respects context scope', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const ctxAuthor = await playwright.request.newContext({ baseURL: origin });

    const uniq = `${Date.now().toString(36)}w`;
    const warnWord = `剧透警告${uniq}`;
    const warnPostText = `最新一集深度解析：${warnWord} 隐藏结局全流程复盘`;
    const normalPostText = `普通日常动态 ${uniq}`;

    try {
      const author = await loginApiUser(
        ctxAuthor,
        makeEmail('mw-warn-author'),
        `WarnAuthor_${uniq.slice(-4)}`,
      );

      for (const content of [warnPostText, normalPostText]) {
        const res = await ctxAuthor.post('/api/posts', {
          data: { content },
        });
        expect(res.status()).toBe(201);
      }

      await page.setViewportSize({ width: 1280, height: 840 });
      await loginPageUser(
        page,
        makeEmail('mw-warn-viewer'),
        `WarnViewer_${uniq.slice(-4)}`,
      );

      // Open SafetyListsDialog -> 屏蔽词 tab
      await page.locator('nav[aria-label="主导航"] a[href="/profile"]').click();
      await page.locator('[data-testid="profile-more-actions-btn"]').click();
      await page.locator('[data-testid="profile-safety-lists-btn"]').click();

      const dialog = page.locator('[data-testid="safety-lists-dialog"]');
      await expect(dialog).toBeVisible();
      await dialog.locator('[data-testid="safety-tab-words"]').click();

      // Create warn rule scoped ONLY to discover (uncheck home & profile)
      await dialog.locator('[data-testid="muted-word-input"]').fill(warnWord);
      await dialog
        .locator('[data-testid="muted-word-action-select"]')
        .selectOption('warn');
      await dialog.locator('[data-testid="muted-word-context-home"]').uncheck();
      await dialog
        .locator('[data-testid="muted-word-context-profile"]')
        .uncheck();
      await dialog.locator('[data-testid="muted-word-submit-btn"]').click();

      const list = dialog.locator('[data-testid="muted-words-list"]');
      await expect(list).toContainText(warnWord);
      await expect(list).toContainText('折叠警告');
      await expect(list).toContainText('发现');

      // Capture screenshot of SafetyListsDialog with action selector, contexts checkboxes, and badges
      await page.screenshot({
        path: '/tmp/muted-words-dialog-v2.png',
      });

      // Verify edit backfill preserves action='warn' and contexts=['discover']
      const warnItem = dialog
        .locator('[data-testid="muted-word-item"]')
        .filter({ hasText: warnWord });
      await warnItem.locator('[data-testid="muted-word-edit-btn"]').click();
      await expect(
        dialog.locator('[data-testid="muted-word-action-select"]'),
      ).toHaveValue('warn');
      await expect(
        dialog.locator('[data-testid="muted-word-context-discover"]'),
      ).toBeChecked();
      await expect(
        dialog.locator('[data-testid="muted-word-context-home"]'),
      ).not.toBeChecked();
      await expect(
        dialog.locator('[data-testid="muted-word-context-profile"]'),
      ).not.toBeChecked();
      await dialog
        .locator('[data-testid="muted-word-cancel-edit-btn"]')
        .click();

      // Navigate to Discover feed -> post is folded behind muted-word-warning-banner
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.getByText(normalPostText)).toBeVisible({
        timeout: 10000,
      });

      const warnBanner = page
        .locator('[data-testid="muted-word-warning-banner"]')
        .filter({ hasText: warnWord });
      await expect(warnBanner).toBeVisible({ timeout: 10000 });
      await expect(warnBanner).toContainText(`已命中屏蔽词「${warnWord}」`);
      await expect(page.getByText(warnPostText)).toHaveCount(0);

      await page.screenshot({
        path: '/tmp/muted-words-warn-collapsed.png',
      });

      // Expand folded post -> body becomes visible
      await warnBanner
        .locator('[data-testid="muted-word-warning-toggle"]')
        .click();
      await expect(page.getByText(warnPostText)).toBeVisible();

      await page.screenshot({
        path: '/tmp/muted-words-warn-expanded.png',
      });

      // Collapse again -> body hidden
      await warnBanner
        .locator('[data-testid="muted-word-warning-toggle"]')
        .click();
      await expect(page.getByText(warnPostText)).toHaveCount(0);

      // Visit Author's Profile -> context 'profile' was unchecked, so post is directly visible without banner
      await page.goto(`/users/${author.id}`, { waitUntil: 'networkidle' });
      await expect(page.getByText(warnPostText)).toBeVisible({
        timeout: 10000,
      });
      await expect(
        page.locator('[data-testid="muted-word-warning-banner"]'),
      ).toHaveCount(0);
    } finally {
      await ctxAuthor.dispose();
    }
  });

  test('SafetyListsDialog supports atomic PATCH keyword rename, load-failure retry across all 4 tabs, and ConfirmDialog protection', async ({
    page,
  }) => {
    const unique = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const typoWord = `typo_${unique}`;
    const fixedWord = `fixed_${unique}`;

    await page.setViewportSize({ width: 1280, height: 860 });
    await loginPageUser(page, makeEmail('safety-ux'), 'SafetyUxUser');

    // Open Profile -> SafetyListsDialog -> 屏蔽词 tab
    await page.locator('nav[aria-label="主导航"] a[href="/profile"]').click();
    await page.locator('[data-testid="profile-more-actions-btn"]').click();
    await page.locator('[data-testid="profile-safety-lists-btn"]').click();

    const dialog = page.locator('[data-testid="safety-lists-dialog"]');
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-testid="safety-tab-words"]').click();

    // 1. Create initial rule with typo
    const input = dialog.locator('[data-testid="muted-word-input"]');
    const submitBtn = dialog.locator('[data-testid="muted-word-submit-btn"]');
    await input.fill(typoWord);
    await submitBtn.click();
    const list = dialog.locator('[data-testid="muted-words-list"]');
    await expect(list).toContainText(typoWord);

    // 2. Edit rule and change keyword spelling -> button stays 「更新规则」 and calls PATCH
    const typoItem = dialog
      .locator('[data-testid="muted-word-item"]')
      .filter({ hasText: typoWord });
    await typoItem.locator('[data-testid="muted-word-edit-btn"]').click();
    await expect(submitBtn).toContainText('更新规则');

    await input.fill(fixedWord);
    await expect(submitBtn).toContainText('更新规则');
    await expect(
      dialog.locator('[data-testid="muted-word-overwrite-hint"]'),
    ).toContainText('正在编辑规则');

    const patchPromise = page.waitForRequest(
      (req) =>
        req.method() === 'PATCH' &&
        req.url().includes('/api/users/me/muted-words/'),
    );
    await submitBtn.click();
    await patchPromise;

    await expect(list).toContainText(fixedWord);
    await expect(list).not.toContainText(typoWord);
    await expect(dialog.locator('[data-testid="muted-word-item"]')).toHaveCount(
      1,
    );

    // 3. Delete confirmation: Cancel makes no DELETE request; Confirm deletes the rule
    let deleteRequests = 0;
    const onDeleteReq = (req: import('@playwright/test').Request) => {
      if (
        req.method() === 'DELETE' &&
        req.url().includes('/api/users/me/muted-words/')
      ) {
        deleteRequests += 1;
      }
    };
    page.on('request', onDeleteReq);

    await dialog.locator('[data-testid="muted-word-delete-btn"]').click();
    const confirmDialog = page.locator('[data-testid="safety-confirm-dialog"]');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText(fixedWord);
    await page.screenshot({ path: '/tmp/safety-lists-confirm-dialog.png' });

    await confirmDialog.getByRole('button', { name: '取消' }).click();
    await expect(confirmDialog).toBeHidden();
    expect(deleteRequests).toBe(0);
    await expect(list).toContainText(fixedWord);

    await dialog.locator('[data-testid="muted-word-delete-btn"]').click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '确认删除' }).click();
    await expect(confirmDialog).toBeHidden();
    expect(deleteRequests).toBe(1);
    await expect(dialog.locator('[data-testid="muted-word-item"]')).toHaveCount(
      0,
    );
    page.off('request', onDeleteReq);

    // Close dialog before simulating load failure
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 4. Simulate 500 error on safety lists API -> top banner + all 4 tabs show error recovery & retry, NEVER empty-list text
    const failRoute = (route: import('@playwright/test').Route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '服务暂时不可用，请稍后重试' }),
      });
    await page.route('**/api/users/me/blocks', failRoute);
    await page.route('**/api/users/me/mutes', failRoute);
    await page.route('**/api/users/me/muted-words', failRoute);
    await page.route('**/api/safety/muted-threads*', failRoute);

    await page.locator('[data-testid="profile-more-actions-btn"]').click();
    await page.locator('[data-testid="profile-safety-lists-btn"]').click();
    await expect(dialog).toBeVisible();

    await expect(
      dialog.locator('[data-testid="safety-lists-error-banner"]'),
    ).toBeVisible();
    await expect(
      dialog.locator('[data-testid="safety-lists-banner-retry-btn"]'),
    ).toBeVisible();

    // Blocks tab shows error state, not empty message
    await dialog.locator('[data-testid="safety-tab-blocks"]').click();
    await expect(
      dialog.locator('[data-testid="safety-list-error-blocks"]'),
    ).toBeVisible();
    await expect(dialog).not.toContainText('当前没有拉黑任何用户');
    await page.screenshot({ path: '/tmp/safety-lists-load-error.png' });

    // Mutes tab
    await dialog.locator('[data-testid="safety-tab-mutes"]').click();
    await expect(
      dialog.locator('[data-testid="safety-list-error-mutes"]'),
    ).toBeVisible();
    await expect(dialog).not.toContainText('当前没有屏蔽任何用户');

    // Words tab
    await dialog.locator('[data-testid="safety-tab-words"]').click();
    await expect(
      dialog.locator('[data-testid="safety-list-error-words"]'),
    ).toBeVisible();
    await expect(dialog).not.toContainText('当前没有设置屏蔽词或话题规则');

    // Threads tab
    await dialog.locator('[data-testid="safety-tab-threads"]').click();
    await expect(
      dialog.locator('[data-testid="safety-list-error-threads"]'),
    ).toBeVisible();
    await expect(dialog).not.toContainText('当前没有静音任何对话');

    // Unroute and click 「重新加载」 to verify recovery
    await page.unroute('**/api/users/me/blocks', failRoute);
    await page.unroute('**/api/users/me/mutes', failRoute);
    await page.unroute('**/api/users/me/muted-words', failRoute);
    await page.unroute('**/api/safety/muted-threads*', failRoute);

    await dialog
      .locator('[data-testid="safety-list-retry-btn-threads"]')
      .click();
    await expect(
      dialog.locator('[data-testid="safety-lists-error-banner"]'),
    ).toBeHidden();
    await expect(dialog).toContainText('当前没有静音任何对话');
  });
});
