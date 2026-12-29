import { type APIRequestContext, expect, test } from '@playwright/test';

const SAMPLE_PNG_BLUE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
  'base64',
);
const SAMPLE_PNG_GREEN = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe('时间线原地快速回复弹窗（QuickReplyDialog）', () => {
  test('点击卡片评论按钮原地回复、乐观更新评论数、保持滚动位置并支持跳转完整详情', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-4);
    const nickname = `快回用户${suffix}`;
    await loginUser(page.request, makeEmail('quick-reply-main'), nickname);

    const targetMarker = `原地快速回复目标动态-${Date.now()}`;
    const cwMarker = `带内容警告快速回复动态-${Date.now()}`;
    const cwWarning = '剧透预警测试摘要';

    // Seed enough posts so the timeline is scrollable and target post sits below initial fold
    const createdIds: string[] = [];
    const targetRes = await page.request.post('/api/posts', {
      data: { content: targetMarker },
    });
    expect(targetRes.status()).toBe(201);
    const targetPostId = (await targetRes.json()).post.id as string;
    createdIds.push(targetPostId);

    const cwRes = await page.request.post('/api/posts', {
      data: { content: cwMarker, contentWarning: cwWarning },
    });
    expect(cwRes.status()).toBe(201);
    const cwPostId = (await cwRes.json()).post.id as string;
    createdIds.push(cwPostId);

    for (let i = 0; i < 7; i += 1) {
      const res = await page.request.post('/api/posts', {
        data: {
          content: `时间线占位动态 #${i + 1} - ${Date.now()}\n用于验证滚动位置保持不变的多行正文内容。\n第三行占位文本。`,
        },
      });
      expect(res.status()).toBe(201);
      createdIds.push((await res.json()).post.id as string);
    }

    await page.goto('/');

    const targetCard = page.locator(`article[data-post-id="${targetPostId}"]`);
    await expect(targetCard).toBeVisible({ timeout: 15000 });

    // Scroll down to bring targetCard into view and verify non-zero scroll offset
    await targetCard.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => {
      const main = document.querySelector('main');
      return {
        mainTop: main ? main.scrollTop : 0,
        windowY: window.scrollY,
      };
    });
    expect(scrollBefore.mainTop + scrollBefore.windowY).toBeGreaterThan(100);

    const commentBtn = targetCard.locator('button[aria-label="评论"]');
    await expect(commentBtn).toContainText('0');

    // Intercept comment API briefly so we can verify optimistic count update before response completes
    let releaseRequest!: () => void;
    const requestBlocked = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    let intercepted = false;
    await page.route(
      `**/api/posts/${encodeURIComponent(targetPostId)}/comments`,
      async (route) => {
        if (route.request().method() === 'POST' && !intercepted) {
          intercepted = true;
          await requestBlocked;
        }
        await route.continue();
      },
    );

    // Click PostCard comment button -> opens QuickReplyDialog instead of navigating to detail
    await commentBtn.click();
    const dialog = page.getByTestId('quick-reply-dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(page).not.toHaveURL(/\/posts\//);
    await expect(dialog.getByTestId('quick-reply-post-preview')).toContainText(
      targetMarker,
    );

    const textarea = dialog.getByTestId('comment-mention-textarea');
    await expect(textarea).toBeFocused({ timeout: 5000 });

    const replyText = `这是原地快速回复内容-${Date.now()}`;
    await textarea.fill(replyText);

    const responsePromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/api/posts/${targetPostId}/comments`) &&
        res.status() === 201,
    );

    await dialog.getByRole('button', { name: '发送' }).click();

    // Optimistic increment should reflect immediately while request is still in-flight
    await expect(commentBtn).toContainText('1', { timeout: 5000 });

    releaseRequest();
    await responsePromise;

    await expect(dialog).toBeHidden({ timeout: 10000 });
    await expect(page).not.toHaveURL(/\/posts\//);
    await expect(commentBtn).toContainText('1');

    // Scroll position must remain preserved after closing dialog
    const scrollAfter = await page.evaluate(() => {
      const main = document.querySelector('main');
      return {
        mainTop: main ? main.scrollTop : 0,
        windowY: window.scrollY,
      };
    });
    expect(
      Math.abs(scrollAfter.mainTop - scrollBefore.mainTop),
    ).toBeLessThanOrEqual(2);
    expect(
      Math.abs(scrollAfter.windowY - scrollBefore.windowY),
    ).toBeLessThanOrEqual(2);

    // Verify contentWarning summary + "查看完整详情" navigation from QuickReplyDialog
    const cwCard = page.locator(`article[data-post-id="${cwPostId}"]`);
    await cwCard.scrollIntoViewIfNeeded();
    await cwCard.getByRole('button', { name: '评论' }).click();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByTestId('quick-reply-cw-summary')).toContainText(
      cwWarning,
    );

    await dialog.getByTestId('quick-reply-open-detail').click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/posts/${cwPostId}`), {
      timeout: 10000,
    });
    await expect(page.getByTestId('post-detail-view')).toBeVisible({
      timeout: 10000,
    });

    expect(pageErrors).toEqual([]);
  });

  test('评论接口报错时回滚 commentsCount、展示错误提示并保留用户草稿', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-4);
    await loginUser(
      page.request,
      makeEmail('quick-reply-rollback'),
      `回滚测试${suffix}`,
    );

    const postRes = await page.request.post('/api/posts', {
      data: { content: `快速回复失败回滚动态-${Date.now()}` },
    });
    expect(postRes.status()).toBe(201);
    const postId = (await postRes.json()).post.id as string;

    await page.goto('/');

    const card = page.locator(`article[data-post-id="${postId}"]`);
    await expect(card).toBeVisible({ timeout: 15000 });
    const commentBtn = card.locator('button[aria-label="评论"]');
    await expect(commentBtn).toContainText('0');

    // Mock POST /api/posts/:id/comments to fail with 500
    let shouldFail = true;
    await page.route(
      `**/api/posts/${encodeURIComponent(postId)}/comments`,
      async (route) => {
        if (route.request().method() === 'POST' && shouldFail) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '模拟评论提交失败' }),
          });
          return;
        }
        await route.continue();
      },
    );

    await commentBtn.click();
    const dialog = page.getByTestId('quick-reply-dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });

    const draftText = '这条草稿在接口失败后必须保留';
    const textarea = dialog.getByTestId('comment-mention-textarea');
    await textarea.fill(draftText);

    await dialog.getByRole('button', { name: '发送' }).click();

    // Error banner shown, dialog stays open, draft preserved, commentsCount rolled back to 0
    await expect(dialog.getByTestId('quick-reply-error')).toContainText(
      '模拟评论提交失败',
    );
    await expect(dialog).toBeVisible();
    await expect(textarea).toHaveValue(draftText);
    await expect(commentBtn).toContainText('0');

    // Retry after backend recovers -> succeeds with preserved draft
    shouldFail = false;
    await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          res.url().includes(`/api/posts/${postId}/comments`) &&
          res.status() === 201,
      ),
      dialog.getByRole('button', { name: '发送' }).click(),
    ]);

    await expect(dialog).toBeHidden({ timeout: 10000 });
    await expect(commentBtn).toContainText('1');
    expect(pageErrors).toEqual([]);
  });

  test('未登录用户点击评论按钮弹出登录提示弹窗且不离开时间线', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const seedCtx = await browser.newContext();
    let seededPostId: string;
    try {
      await loginUser(
        seedCtx.request,
        makeEmail('quick-reply-guest-seed'),
        `访客快回种子${Date.now().toString().slice(-4)}`,
      );
      const res = await seedCtx.request.post('/api/posts', {
        data: { content: `未登录点击评论按钮测试-${Date.now()}` },
      });
      expect(res.status()).toBe(201);
      seededPostId = (await res.json()).post.id as string;
    } finally {
      await seedCtx.close();
    }

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    const card = page.locator(`article[data-post-id="${seededPostId}"]`);
    await expect(card).toBeVisible({ timeout: 15000 });

    await card.getByRole('button', { name: '评论' }).click();
    const authDialog = page.locator('[role="dialog"][data-state="open"]');
    await expect(authDialog).toBeVisible({ timeout: 10000 });
    await expect(authDialog).toContainText('登录后继续发表评论');
    await expect(page).not.toHaveURL(/\/posts\//);
    await expect(page.getByTestId('quick-reply-dialog')).not.toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('支持图文与纯图快速回复、强制 Alt 校验及草稿关闭/提交保护', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    const suffix = Date.now().toString().slice(-4);
    await loginUser(
      page.request,
      makeEmail('quick-reply-media-guard'),
      `快回图文${suffix}`,
    );

    const postRes = await page.request.post('/api/posts', {
      data: { content: `快速回复图文与守卫测试动态-${Date.now()}` },
    });
    expect(postRes.status()).toBe(201);
    const postId = (await postRes.json()).post.id as string;

    await page.goto('/');
    const card = page.locator(`article[data-post-id="${postId}"]`);
    await expect(card).toBeVisible({ timeout: 15000 });
    const commentBtn = card.locator('button[aria-label="评论"]');
    await expect(commentBtn).toContainText('0');

    // 1. Clean dialog closes immediately on Esc without showing discard confirmation
    await commentBtn.click();
    const dialog = page.getByTestId('quick-reply-dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('quick-reply-discard-dialog')).toHaveCount(0);

    // 2. Text + Image quick reply sends images array in POST body
    await commentBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('comment-image-file-input').setInputFiles({
      name: 'quick-reply-1.png',
      mimeType: 'image/png',
      buffer: SAMPLE_PNG_BLUE,
    });
    await expect(dialog.getByTestId('comment-image-alt-btn-0')).toBeVisible();
    await dialog.getByTestId('comment-image-alt-btn-0').click();
    await dialog.getByTestId('comment-alt-textarea').fill('快速回复配图说明');
    await dialog.getByTestId('comment-alt-done-btn').click();
    await dialog
      .getByTestId('comment-mention-textarea')
      .fill('带图快速回复正文');

    const textAndImgReqPromise = page.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        req.url().includes(`/api/posts/${postId}/comments`),
    );
    const textAndImgResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/api/posts/${postId}/comments`) &&
        res.status() === 201,
    );
    await dialog.getByRole('button', { name: '发送' }).click();
    const textAndImgReq = await textAndImgReqPromise;
    await textAndImgResPromise;
    const textAndImgBody = textAndImgReq.postDataJSON() as {
      content: string;
      images?: Array<{ url: string; alt: string }>;
    };
    expect(textAndImgBody.content).toBe('带图快速回复正文');
    expect(textAndImgBody.images?.length).toBe(1);
    expect(textAndImgBody.images?.[0]?.alt).toBe('快速回复配图说明');
    await expect(dialog).toBeHidden();
    await expect(commentBtn).toContainText('1');

    // 3. Image-only quick reply (empty text) succeeds without 400 error
    await commentBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('comment-image-file-input').setInputFiles({
      name: 'quick-reply-only-img.png',
      mimeType: 'image/png',
      buffer: SAMPLE_PNG_GREEN,
    });
    await expect(dialog.getByTestId('comment-image-alt-btn-0')).toBeVisible();

    const imgOnlyResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/api/posts/${postId}/comments`),
    );
    await dialog.getByRole('button', { name: '发送' }).click();
    const imgOnlyRes = await imgOnlyResPromise;
    expect(imgOnlyRes.status()).toBe(201);
    await expect(dialog).toBeHidden();
    await expect(commentBtn).toContainText('2');

    // 4. Enable requireAltText -> frontend blocks submission without Alt, highlights & opens editor
    const prefRes = await page.request.put('/api/users/me/accessibility', {
      data: { requireAltText: true },
    });
    expect(prefRes.status()).toBe(200);
    await page.reload();
    await expect(card).toBeVisible({ timeout: 15000 });

    await commentBtn.click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('comment-image-file-input').setInputFiles({
      name: 'needs-alt.png',
      mimeType: 'image/png',
      buffer: SAMPLE_PNG_BLUE,
    });
    await expect(dialog.getByTestId('comment-image-alt-btn-0')).toBeVisible();

    let blockedCommentPostCount = 0;
    const onRequest = (req: { method: () => string; url: () => string }) => {
      if (
        req.method() === 'POST' &&
        req.url().includes(`/api/posts/${postId}/comments`)
      ) {
        blockedCommentPostCount += 1;
      }
    };
    page.on('request', onRequest);

    await dialog.getByRole('button', { name: '发送' }).click();
    await expect(dialog.getByTestId('comment-image-error')).toBeVisible();
    await expect(dialog.getByTestId('comment-alt-textarea')).toBeVisible();
    expect(blockedCommentPostCount).toBe(0);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/quick-reply-alt-validation.png',
        fullPage: false,
      });
    }
    page.off('request', onRequest);

    // 5. Draft close guard: Cancel, Esc (and nested Esc only dismisses ConfirmDialog), and open-detail
    await dialog.getByRole('button', { name: '取消' }).click();
    const discardDialog = page.getByTestId('quick-reply-discard-dialog');
    await expect(discardDialog).toBeVisible();

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/quick-reply-discard-confirm.png',
        fullPage: false,
      });
    }

    // Pressing Esc while ConfirmDialog is open must only close ConfirmDialog, keeping QuickReplyDialog
    await page.keyboard.press('Escape');
    await expect(discardDialog).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('comment-image-alt-btn-0')).toBeVisible();

    // Pressing Esc on dirty QuickReplyDialog opens ConfirmDialog; clicking "继续编辑" keeps draft
    await page.keyboard.press('Escape');
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(dialog).toBeVisible();

    // Clicking overlay on dirty QuickReplyDialog opens ConfirmDialog
    // Yield a macrotask so Radix DismissableLayer finishes re-attaching its
    // outside pointerdown listener after ConfirmDialog unmounts.
    await page.evaluate(
      () => new Promise((resolve) => setTimeout(resolve, 50)),
    );
    await page.mouse.click(10, 10);
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(dialog).toBeVisible();

    // 6. Submitting guard: in-flight submission blocks Esc & overlay close, preserves draft on error
    await dialog.getByTestId('comment-alt-textarea').fill('补充无障碍描述');
    await dialog.getByTestId('comment-alt-done-btn').click();
    await dialog
      .getByTestId('comment-mention-textarea')
      .fill('提交期间不可关闭测试');

    let releaseInFlight!: () => void;
    const inFlightBlocked = new Promise<void>((resolve) => {
      releaseInFlight = resolve;
    });
    await page.route(
      `**/api/posts/${encodeURIComponent(postId)}/comments`,
      async (route) => {
        if (route.request().method() === 'POST') {
          await inFlightBlocked;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '提交中模拟失败' }),
          });
          return;
        }
        await route.continue();
      },
    );

    await dialog.getByRole('button', { name: '发送' }).click();
    // Try Esc & outside click while submitting -> dialog must stay open and no confirm dialog appears
    await page.keyboard.press('Escape');
    await page.mouse.click(10, 10);
    await expect(dialog).toBeVisible();
    await expect(discardDialog).toBeHidden();

    releaseInFlight();
    await expect(dialog.getByTestId('quick-reply-error')).toContainText(
      '提交中模拟失败',
    );
    await expect(dialog.getByTestId('comment-mention-textarea')).toHaveValue(
      '提交期间不可关闭测试',
    );
    await page.unroute(`**/api/posts/${encodeURIComponent(postId)}/comments`);

    // 7. Clicking "查看完整详情" with dirty draft prompts confirmation and navigates upon confirm
    await dialog.getByTestId('quick-reply-open-detail').click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '放弃并查看详情' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/posts/${postId}`), {
      timeout: 10000,
    });
    await expect(page.getByTestId('post-detail-view')).toBeVisible({
      timeout: 10000,
    });
    // Both previously submitted image comments should be visible on post detail page
    await expect(page.locator('[data-testid^="comment-images-"]')).toHaveCount(
      2,
    );

    expect(pageErrors).toEqual([]);
  });
});
