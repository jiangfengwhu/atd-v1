import { expect, type Page, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

async function loginViaApi(page: Page, email: string, nickname: string) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.ok()).toBeTruthy();
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.ok()).toBeTruthy();
}

test.describe('Multi-post thread composer and atomic publishing E2E', () => {
  test('compose 3-post thread, restore draft on reload, publish atomically, view thread in feed & detail, and handle partial delete', async ({
    page,
  }) => {
    const captureScreens = process.env.CAPTURE_THREAD_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `thread-e2e-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `ThreadDev${stamp % 1000}`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    // Dismiss onboarding modal if shown for new user
    const skipOnboarding = page.getByRole('button', { name: /跳过|稍后/ });
    if (await skipOnboarding.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    await openInlineComposer(page);
    const composerForm = page.getByTestId('post-composer-form').first();
    await expect(composerForm).toBeVisible();

    const p1Text = `串联教程 1/3 (${stamp})：背景介绍与架构设计 #前端架构`;
    const p2Text = `串联教程 2/3 (${stamp})：D1 原子批处理写入与索引优化`;
    const p3Text = `串联教程 3/3 (${stamp})：总结复盘与后续迭代计划`;

    // 1. Compose 3-post thread in inline composer
    await composerForm.locator('textarea').fill(p1Text);
    await composerForm.locator('textarea').press('Escape');
    await composerForm.getByTestId('composer-add-thread-post-button').click();
    await composerForm.locator('textarea').fill(p2Text);
    await composerForm.getByTestId('composer-add-thread-post-button').click();
    await composerForm.locator('textarea').fill(p3Text);

    await expect(composerForm.locator('button[type="submit"]')).toContainText(
      '发布串联（3 条）',
    );

    if (captureScreens) {
      await composerForm.screenshot({ path: '/tmp/thread-composer.png' });
    }

    // 2. Wait for debounced draft autosave, reload, and verify multi-post draft restoration
    await page.waitForTimeout(450);
    await page.reload();

    const reloadedComposer = page.getByTestId('post-composer-form').first();
    await expect(reloadedComposer).toBeVisible();
    await expect(
      reloadedComposer.getByTestId('composer-draft-banner'),
    ).toContainText('已恢复未发布串联草稿（共 3 条）');
    await expect(reloadedComposer.locator('textarea')).toHaveValue(p3Text);
    await expect(
      reloadedComposer.getByTestId('composer-thread-item-0'),
    ).toContainText(p1Text);
    await expect(
      reloadedComposer.getByTestId('composer-thread-item-1'),
    ).toContainText(p2Text);

    // 3. Submit thread atomically via POST /api/posts/threads
    const createThreadPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/posts/threads') &&
        res.request().method() === 'POST',
    );
    await reloadedComposer.locator('button[type="submit"]').click();
    const createThreadRes = await createThreadPromise;
    expect(createThreadRes.status()).toBe(201);
    const createdJson = (await createThreadRes.json()) as {
      ok: boolean;
      threadRootId: string;
      post: { id: string; threadCount: number };
      posts: Array<{ id: string }>;
    };
    expect(createdJson.ok).toBe(true);
    expect(createdJson.posts.length).toBe(3);

    // 4. Verify feed shows ONLY the root post with thread badge and view-thread link
    const rootCard = page
      .locator('main article:visible')
      .filter({ hasText: p1Text })
      .first();
    await expect(rootCard).toBeVisible();
    await expect(rootCard.getByTestId('post-card-thread-badge')).toContainText(
      '串联 · 共 3 条',
    );
    await expect(
      rootCard.getByTestId('post-card-view-thread-link'),
    ).toContainText('查看完整串联');

    // Non-root thread posts must NOT appear as standalone feed cards
    await expect(
      page.locator('main article:visible').filter({ hasText: p2Text }),
    ).toHaveCount(0);
    await expect(
      page.locator('main article:visible').filter({ hasText: p3Text }),
    ).toHaveCount(0);

    if (captureScreens) {
      await rootCard.screenshot({ path: '/tmp/thread-feed-card.png' });
    }

    // 5. Open thread detail view and verify ordered rendering + active highlight
    await rootCard.getByTestId('post-card-view-thread-link').click();
    const threadList = page.getByTestId('post-detail-thread-list');
    await expect(threadList).toBeVisible();
    await expect(threadList).toContainText('串联动态 · 共 3 条（当前第 1 条）');
    await expect(
      threadList.getByTestId('thread-post-item-active'),
    ).toContainText(p1Text);
    const siblingItems = threadList.getByTestId('thread-post-item');
    await expect(siblingItems).toHaveCount(2);
    await expect(siblingItems.nth(0)).toContainText(p2Text);
    await expect(siblingItems.nth(1)).toContainText(p3Text);

    if (captureScreens) {
      await threadList.screenshot({ path: '/tmp/thread-detail-view.png' });
    }

    // 6. Navigate to node 2, delete it, and verify remaining nodes (1 & 3) still load cleanly
    const node2Id = createdJson.posts[1].id;
    const node3Id = createdJson.posts[2].id;
    const delRes = await page.request.delete(`/api/posts/${node2Id}`);
    expect(delRes.ok()).toBeTruthy();

    await page.goto(`/posts/${node3Id}`);
    const afterDelThreadList = page.getByTestId('post-detail-thread-list');
    await expect(afterDelThreadList).toBeVisible();
    await expect(afterDelThreadList).toContainText(
      '串联动态 · 共 2 条（当前第 2 条）',
    );
    await expect(
      afterDelThreadList.getByTestId('thread-post-item-active'),
    ).toContainText(p3Text);
    await expect(
      afterDelThreadList.getByTestId('thread-post-item'),
    ).toHaveCount(1);
    await expect(
      afterDelThreadList.getByTestId('thread-post-item').first(),
    ).toContainText(p1Text);
  });

  test('append posts to standalone post from detail view with auto-numbering, merge in-place, and hide entry from non-authors', async ({
    page,
    browser,
  }) => {
    const captureScreens = process.env.CAPTURE_THREAD_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `thread-append-author-${stamp}@example.com`;
    const readerEmail = `thread-append-reader-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `AppendAuthor${stamp % 1000}`);
    await page.setViewportSize({ width: 1280, height: 900 });

    // Create a standalone post via API
    const createRes = await page.request.post('/api/posts', {
      data: {
        content: `单帖首条 (${stamp})：发布后发现还需要补充两段后续说明`,
        replyPolicy: 'following',
        quotePolicy: 'followers',
      },
    });
    expect(createRes.status()).toBe(201);
    const createdJson = (await createRes.json()) as {
      ok: boolean;
      post: { id: string };
    };
    const rootPostId = createdJson.post.id;

    // Open detail page as author
    await page.goto(`/posts/${rootPostId}`);
    const appendBar = page.getByTestId('post-detail-thread-append-bar');
    await expect(appendBar).toBeVisible();
    const appendBtn = page.getByTestId('post-detail-thread-append-btn');
    await expect(appendBtn).toBeVisible();

    // Click "继续串联" to open append composer dialog
    await appendBtn.click();
    const contextBanner = page.getByTestId('composer-append-thread-context');
    await expect(contextBanner).toBeVisible();
    await expect(contextBanner).toContainText('当前已有 1 条');
    await expect(contextBanner).toContainText('接续前序尾帖');
    await expect(contextBanner).toContainText('继承主帖策略');

    const dialog = page.getByRole('dialog');
    // Editable publish settings button is hidden in append mode
    await expect(
      dialog.getByTestId('composer-publish-settings-button'),
    ).toHaveCount(0);

    // Enable auto-numbering and compose 2 continuation posts
    const autoNumberToggle = dialog.getByTestId(
      'composer-thread-auto-number-toggle',
    );
    await expect(autoNumberToggle).toBeVisible();
    await autoNumberToggle.click();
    await expect(autoNumberToggle).toHaveAttribute('aria-pressed', 'true');

    const appendText1 = `续写第二条 (${stamp})：补充详细排查过程`;
    const appendText2 = `续写第三条 (${stamp})：给出最终修复结论`;
    await dialog.locator('textarea').fill(appendText1);
    await dialog.getByTestId('composer-add-thread-post-button').click();
    await dialog.locator('textarea').fill(appendText2);

    await expect(
      dialog.getByTestId('composer-auto-number-preview'),
    ).toContainText('发布时自动附带 3/3');
    await expect(dialog.getByTestId('composer-char-count')).toContainText(
      '含编号',
    );
    await expect(dialog.locator('button[type="submit"]')).toContainText(
      '追加到串联（2 条）',
    );

    if (captureScreens) {
      await dialog.screenshot({ path: '/tmp/thread-append-dialog.png' });
    }

    // Submit continuation via POST /api/posts/:id/thread
    const appendRespPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/api/posts/${rootPostId}/thread`) &&
        res.request().method() === 'POST',
    );
    await dialog.locator('button[type="submit"]').click();
    const appendResp = await appendRespPromise;
    expect(appendResp.status()).toBe(201);

    // Verify in-place merge without full page reload
    const threadList = page.getByTestId('post-detail-thread-list');
    await expect(threadList).toBeVisible();
    await expect(threadList).toContainText('串联动态 · 共 3 条（当前第 1 条）');
    await expect(
      threadList.getByTestId('post-detail-thread-banner-append-btn'),
    ).toBeVisible();

    const siblingItems = threadList.getByTestId('thread-post-item');
    await expect(siblingItems).toHaveCount(2);
    await expect(siblingItems.nth(0)).toContainText(`${appendText1} 2/3`);
    await expect(siblingItems.nth(1)).toContainText(`${appendText2} 3/3`);

    if (captureScreens) {
      await threadList.screenshot({
        path: '/tmp/thread-append-detail-merged.png',
      });
    }

    // Reload page and confirm persisted thread order
    await page.reload();
    const reloadedList = page.getByTestId('post-detail-thread-list');
    await expect(reloadedList).toContainText(
      '串联动态 · 共 3 条（当前第 1 条）',
    );
    await expect(
      reloadedList.getByTestId('thread-post-item').nth(0),
    ).toContainText(`${appendText1} 2/3`);
    await expect(
      reloadedList.getByTestId('thread-post-item').nth(1),
    ).toContainText(`${appendText2} 3/3`);

    // Verify non-author cannot see continuation entry buttons
    const readerContext = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const readerPage = await readerContext.newPage();
    try {
      await loginViaApi(readerPage, readerEmail, `Reader${stamp % 1000}`);
      await readerPage.goto(`/posts/${rootPostId}`);
      await expect(
        readerPage.getByTestId('post-detail-thread-list'),
      ).toContainText('串联动态 · 共 3 条（当前第 1 条）');
      await expect(
        readerPage.getByTestId('post-detail-thread-append-btn'),
      ).toHaveCount(0);
      await expect(
        readerPage.getByTestId('post-detail-thread-banner-append-btn'),
      ).toHaveCount(0);
    } finally {
      await readerContext.close();
    }
  });

  test('mobile <640px composer displays char count & over-limit warning, disables submit, and jumps to collapsed over-limit item', async ({
    page,
  }) => {
    const captureScreens = process.env.CAPTURE_THREAD_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `thread-mobile-limit-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `MobileThread${stamp % 1000}`);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    const skipOnboarding = page.getByRole('button', { name: /跳过|稍后/ });
    if (await skipOnboarding.isVisible({ timeout: 2000 }).catch(() => false)) {
      await skipOnboarding.click();
    }

    await openInlineComposer(page);
    const composerForm = page.getByTestId('post-composer-form').first();
    await expect(composerForm).toBeVisible();

    // Switch to 2-post thread and enable auto-numbering
    await composerForm.locator('textarea').fill('第一条初始内容');
    await composerForm.getByTestId('composer-add-thread-post-button').click();
    await composerForm.locator('textarea').fill('第二条正常内容');

    const autoNumberToggle = composerForm.getByTestId(
      'composer-thread-auto-number-toggle',
    );
    await expect(autoNumberToggle).toBeVisible();
    await autoNumberToggle.click();
    await expect(autoNumberToggle).toHaveAttribute('aria-pressed', 'true');

    // Focus post #1 and fill 4998 chars -> with " 1/2" (4 chars) = 5002 > 5000
    await composerForm.getByTestId('composer-thread-item-0').click();
    const overLimitContent = '测'.repeat(4998);
    await composerForm.locator('textarea').fill(overLimitContent);

    const charCount = composerForm.getByTestId('composer-char-count');
    await expect(charCount).toBeVisible();
    await expect(charCount).toContainText('5002/5000');
    await expect(charCount).toContainText('含编号');
    await expect(charCount).toHaveClass(/text-danger-fg/);

    const submitBtn = composerForm.locator('button[type="submit"]');
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('内容超出字数上限');

    const overflowActive = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflowActive).toBeLessThanOrEqual(2);

    if (captureScreens) {
      await page.screenshot({
        path: '/tmp/mobile-thread-over-limit-active.png',
        fullPage: false,
      });
    }

    // Switch to post #2 so over-limit post #1 is collapsed
    await composerForm.getByTestId('composer-thread-item-1').click();
    await expect(composerForm.locator('textarea')).toHaveValue(
      '第二条正常内容',
    );
    await expect(charCount).toBeVisible();
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('内容超出字数上限');

    const jumpBtn = composerForm.getByTestId('composer-over-limit-jump-button');
    await expect(jumpBtn).toBeVisible();
    await expect(jumpBtn).toContainText('第 1 条超限，去修改');

    const overflowCollapsed = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflowCollapsed).toBeLessThanOrEqual(2);

    if (captureScreens) {
      await page.screenshot({
        path: '/tmp/mobile-thread-over-limit-collapsed.png',
        fullPage: false,
      });
    }

    // Click quick-jump button -> focuses post #1 immediately
    await jumpBtn.click();
    await expect(composerForm.locator('textarea')).toHaveValue(
      overLimitContent,
    );
    await expect(charCount).toContainText('5002/5000');

    // Trim post #1 within limit -> jump button gone, submit button enabled again
    await composerForm.locator('textarea').fill('第一条精简后的内容');
    await expect(jumpBtn).toHaveCount(0);
    await expect(charCount).not.toHaveClass(/text-danger-fg/);
    await expect(submitBtn).toBeEnabled();
    await expect(submitBtn).toContainText('发布串联（2 条）');
  });

  test('detail view inline edit guards bottom and banner append buttons and disables them while saving', async ({
    page,
  }) => {
    const captureScreens = process.env.CAPTURE_THREAD_SCREENSHOTS === '1';
    const stamp = Date.now();
    const authorEmail = `thread-edit-guard-${stamp}@example.com`;

    await loginViaApi(page, authorEmail, `EditGuard${stamp % 1000}`);
    await page.setViewportSize({ width: 1280, height: 900 });

    const initialContent = `单帖编辑守卫测试 (${stamp})`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: initialContent },
    });
    expect(createRes.status()).toBe(201);
    const { post } = (await createRes.json()) as { post: { id: string } };
    const rootPostId = post.id;

    await page.goto(`/posts/${rootPostId}`, { waitUntil: 'domcontentloaded' });
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 15000 });

    // Enter inline edit mode and type unsaved modification
    await detailView.getByTestId('edit-post-button').click();
    const contentInput = detailView.getByTestId('edit-post-content-input');
    const draftContent = `${initialContent} - 未保存修改`;
    await contentInput.fill(draftContent);

    // Clicking bottom "继续串联" triggers unsaved discard guard instead of opening append dialog
    const bottomAppendBtn = detailView.getByTestId(
      'post-detail-thread-append-btn',
    );
    await bottomAppendBtn.click();
    const discardDialog = page.getByTestId('inline-edit-discard-dialog');
    await expect(discardDialog).toBeVisible();
    await expect(
      page.getByTestId('composer-append-thread-context'),
    ).toHaveCount(0);

    // Choose "继续编辑" -> keeps draft intact
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentInput).toHaveValue(draftContent);

    // Click again and choose "放弃修改" -> exits edit mode and opens append dialog
    await bottomAppendBtn.click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '放弃修改' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(
      page.getByTestId('composer-append-thread-context'),
    ).toBeVisible();

    // Append 1 continuation post so both banner and bottom append buttons appear
    const appendDialog = page.getByRole('dialog');
    await appendDialog.locator('textarea').fill(`续写第二条 (${stamp})`);
    const appendRespPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/api/posts/${rootPostId}/thread`) &&
        res.request().method() === 'POST',
    );
    await appendDialog.locator('button[type="submit"]').click();
    expect((await appendRespPromise).status()).toBe(201);

    const bannerAppendBtn = detailView.getByTestId(
      'post-detail-thread-banner-append-btn',
    );
    await expect(bannerAppendBtn).toBeVisible();

    // Re-enter inline edit mode, modify content, and verify banner append button is also guarded
    await detailView.getByTestId('edit-post-button').click();
    const secondDraft = `${initialContent} - 第二次未保存修改`;
    await detailView.getByTestId('edit-post-content-input').fill(secondDraft);
    await bannerAppendBtn.click();
    await expect(discardDialog).toBeVisible();
    await expect(
      page.getByTestId('composer-append-thread-context'),
    ).toHaveCount(0);

    if (captureScreens) {
      await page.screenshot({
        path: '/tmp/detail-edit-guard-append-thread.png',
        fullPage: false,
      });
    }

    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();

    // Delay PATCH /api/posts/:id to verify both append buttons are disabled while editingBusy
    let releasePatch!: () => void;
    const patchGate = new Promise<void>((resolve) => {
      releasePatch = resolve;
    });
    await page.route(`**/api/posts/${rootPostId}`, async (route) => {
      if (route.request().method() === 'PATCH') {
        await patchGate;
      }
      await route.continue();
    });

    const saveRespPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith(`/api/posts/${rootPostId}`) &&
        res.request().method() === 'PATCH',
    );
    await detailView.getByTestId('save-post-edit-btn').click();
    await expect(bannerAppendBtn).toBeDisabled();
    await expect(bottomAppendBtn).toBeDisabled();

    releasePatch();
    expect((await saveRespPromise).status()).toBe(200);
    await expect(bannerAppendBtn).toBeEnabled();
    await expect(bottomAppendBtn).toBeEnabled();
  });
});
