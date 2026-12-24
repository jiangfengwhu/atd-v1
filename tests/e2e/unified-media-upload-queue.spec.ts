import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

function createOversizedValidGif(targetBytes: number): Buffer {
  const header = Buffer.from('GIF89a', 'ascii');
  const body = Buffer.alloc(Math.max(16, targetBytes - header.length), 0x00);
  body[body.length - 1] = 0x3b;
  return Buffer.concat([header, body]);
}

function makeEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
}

test.describe('选图即传统一多图上传队列（PostComposer & PostEditorForm）', () => {
  test('PostComposer：选图即传进度展示、单张取消、单张失败重试且发布不二次上传', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 860 });

    await loginUser(page.request, makeEmail('upload-queue-comp'), '队列测试员');
    await page.goto('/');
    await openInlineComposer(page);

    const inlineForm = page
      .locator('main form[data-testid="post-composer-form"]')
      .first();
    await expect(inlineForm).toBeVisible({ timeout: 10000 });

    const postText = `选图即传队列验证-${Date.now()} #工程效率`;
    await inlineForm.locator('textarea').fill(postText);

    let uploadAttemptCount = 0;
    let releaseFirstTwo: () => void = () => {};
    const holdPromise = new Promise<void>((resolve) => {
      releaseFirstTwo = resolve;
    });
    let failSecondOnce = true;

    await page.route('**/api/uploads', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      uploadAttemptCount += 1;
      const attempt = uploadAttemptCount;

      if (attempt === 1) {
        // Hold first request so user can see uploading state and cancel it
        await holdPromise;
        try {
          await route.continue();
        } catch {
          // Request may already be aborted by client
        }
        return;
      }

      if (attempt === 2 && failSecondOnce) {
        failSecondOnce = false;
        await holdPromise;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟单图网络超时' }),
        });
        return;
      }

      await route.continue();
    });

    const fileInput = inlineForm.locator('input[type="file"]');
    await fileInput.setInputFiles([
      { name: 'img-1.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'img-2.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'img-3.png', mimeType: 'image/png', buffer: TINY_PNG },
    ]);

    // 1. Verify immediate upload state, progress bar, cancel button, and blocked submit button
    await expect(
      inlineForm.getByTestId('composer-image-uploading-overlay-0'),
    ).toBeVisible({ timeout: 5000 });
    await expect(
      inlineForm.getByTestId('composer-image-progress-0'),
    ).toBeVisible();
    await expect(
      inlineForm.getByTestId('composer-image-cancel-btn-0'),
    ).toBeVisible();
    await expect(
      inlineForm.getByTestId('composer-upload-status-hint'),
    ).toContainText(/正在上传图片/);
    await expect(inlineForm.locator('button[type="submit"]')).toBeDisabled();
    await expect(inlineForm.locator('button[type="submit"]')).toContainText(
      '图片上传中...',
    );

    await page.screenshot({
      path: '/tmp/pr-composer-uploading-progress.png',
      fullPage: false,
    });

    // 2. Cancel first image while uploading -> removed immediately, remaining 2 continue
    await inlineForm.getByTestId('composer-image-cancel-btn-0').click();
    await expect(
      inlineForm.locator('[data-testid^="composer-image-item-"]'),
    ).toHaveCount(2);

    // Release held requests so image 2 fails with 500 and image 3 succeeds
    releaseFirstTwo?.();

    // 3. Verify partial failure isolation: failed card shows error + retry, succeeded card stays uploaded
    await expect(
      inlineForm.getByTestId('composer-image-error-overlay-0'),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      inlineForm.getByTestId('composer-image-error-0'),
    ).toContainText('模拟单图网络超时');
    await expect(
      inlineForm.getByTestId('composer-image-item-1'),
    ).toHaveAttribute('data-upload-status', 'uploaded', { timeout: 10000 });

    // Submit button must be blocked while a failed image exists
    await expect(inlineForm.locator('button[type="submit"]')).toBeDisabled();
    await expect(inlineForm.locator('button[type="submit"]')).toContainText(
      '请先处理失败图片',
    );

    await page.screenshot({
      path: '/tmp/pr-composer-partial-failure.png',
      fullPage: false,
    });

    // 4. Retry ONLY the failed image -> succeeds without re-uploading already uploaded image
    const uploadsBeforeRetry = uploadAttemptCount;
    await inlineForm.getByTestId('composer-image-retry-btn-0').click();
    await expect(
      inlineForm.getByTestId('composer-image-item-0'),
    ).toHaveAttribute('data-upload-status', 'uploaded', { timeout: 10000 });
    expect(uploadAttemptCount).toBe(uploadsBeforeRetry + 1);

    // 5. Submit post -> must NOT trigger any extra /api/uploads requests
    const uploadsBeforeSubmit = uploadAttemptCount;
    await expect(inlineForm.locator('button[type="submit"]')).toBeEnabled();

    const postPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/posts') && res.request().method() === 'POST',
    );
    await inlineForm.locator('button[type="submit"]').click();
    const postRes = await postPromise;
    expect(postRes.status()).toBe(201);
    const createdPost = (await postRes.json()).post;
    expect(createdPost.images).toHaveLength(2);
    expect(uploadAttemptCount).toBe(uploadsBeforeSubmit);

    await page.unroute('**/api/uploads');
    expect(pageErrors).toEqual([]);
  });

  test('PostEditorForm：同时选择 2 张合法图片与 1 张超限 GIF 时保留已成功图片并阻断不完整保存', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 860 });

    await loginUser(page.request, makeEmail('upload-queue-edit'), '编辑测试员');

    const initialContent = `编辑表单多图容错测试-${Date.now()}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: initialContent },
    });
    expect(createRes.status()).toBe(201);

    await page.goto('/');
    const card = page
      .locator('article')
      .filter({ hasText: initialContent })
      .first();
    await expect(card).toBeVisible({ timeout: 10000 });

    await card.getByTestId('post-card-more-menu').click();
    await card.getByTestId('post-card-edit-action').click();

    const editDialog = page.getByTestId('edit-post-dialog');
    await expect(editDialog).toBeVisible();

    const oversizedGif = createOversizedValidGif(2.3 * 1024 * 1024);
    const fileInput = editDialog.locator('input[type="file"]');
    await fileInput.setInputFiles([
      { name: 'valid-1.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'valid-2.png', mimeType: 'image/png', buffer: TINY_PNG },
      { name: 'too-big.gif', mimeType: 'image/gif', buffer: oversizedGif },
    ]);

    // The 2 valid PNGs complete and remain intact; oversized GIF shows isolated error card
    await expect(editDialog.getByTestId('edit-image-item-0')).toHaveAttribute(
      'data-upload-status',
      'uploaded',
      { timeout: 10000 },
    );
    await expect(editDialog.getByTestId('edit-image-item-1')).toHaveAttribute(
      'data-upload-status',
      'uploaded',
      { timeout: 10000 },
    );
    await expect(editDialog.getByTestId('edit-image-item-2')).toHaveAttribute(
      'data-upload-status',
      'error',
    );
    await expect(editDialog.getByTestId('edit-image-error-2')).toContainText(
      /GIF 动图超过 2MB/,
    );

    // Save button is blocked until failed item is removed
    await expect(editDialog.getByTestId('edit-post-submit')).toBeDisabled();
    await expect(editDialog.getByTestId('edit-post-submit')).toContainText(
      '请先处理失败图片',
    );

    await page.screenshot({
      path: '/tmp/pr-editor-partial-failure-gif.png',
      fullPage: false,
    });

    // Remove the oversized GIF -> 2 valid PNGs remain and save succeeds
    await editDialog.getByTestId('edit-image-remove-btn-2').click();
    await expect(
      editDialog.locator('[data-testid^="edit-image-item-"]'),
    ).toHaveCount(2);
    await expect(editDialog.getByTestId('edit-post-submit')).toBeEnabled();

    await editDialog.getByTestId('edit-post-submit').click();
    await expect(editDialog).toBeHidden({ timeout: 10000 });

    await expect(card.getByTestId('post-images-grid')).toHaveAttribute(
      'data-image-count',
      '2',
      { timeout: 10000 },
    );
    expect(pageErrors).toEqual([]);
  });
});
