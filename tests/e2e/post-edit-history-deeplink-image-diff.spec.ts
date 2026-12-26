import { expect, type Page, test } from '@playwright/test';

const PNG_RED = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mP8z8DwnwEIGBgYGAAAJgQB/f9n6bQAAAAASUVORK5CYII=',
  'base64',
);
const PNG_GREEN = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mNk+M/wHwEYGBgYGAAAJgQB/c3X6bQAAAAASUVORK5CYII=',
  'base64',
);
const PNG_BLUE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mNkYGD4z8DAwMgABQAAHgQB/V3Q4gAAAABJRU5ErkJggg==',
  'base64',
);

async function loginViaApi(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; nickname: string }> {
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
  const verifyJson = (await verifyRes.json()) as {
    user: { id: string; nickname: string };
  };
  return verifyJson.user;
}

async function uploadPng(
  page: Page,
  filename: string,
  buffer: Buffer,
): Promise<string> {
  const res = await page.request.post('/api/uploads', {
    multipart: {
      file: { name: filename, mimeType: 'image/png', buffer },
    },
  });
  expect(res.ok()).toBeTruthy();
  const json = (await res.json()) as { url: string };
  expect(json.url).toBeTruthy();
  return json.url;
}

test.describe('Post edit history deep-link & image diff view', () => {
  test('opens edit history diff from post_edit notification and /posts/:id?history=1 with image diff badges', async ({
    browser,
  }) => {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const authorCtx = await browser.newContext({
      viewport: { width: 1280, height: 860 },
    });
    const readerCtx = await browser.newContext({
      viewport: { width: 1280, height: 860 },
    });

    try {
      const authorPage = await authorCtx.newPage();
      const readerPage = await readerCtx.newPage();

      await loginViaApi(
        authorPage,
        `author_imgdiff_${suffix}@example.com`,
        `配图作者${suffix.slice(0, 5)}`,
      );
      await loginViaApi(
        readerPage,
        `reader_imgdiff_${suffix}@example.com`,
        `核查读者${suffix.slice(0, 5)}`,
      );

      const [url1, url2, url3] = await Promise.all([
        uploadPng(authorPage, 'img1.png', PNG_RED),
        uploadPng(authorPage, 'img2.png', PNG_GREEN),
        uploadPng(authorPage, 'img3.png', PNG_BLUE),
      ]);

      const postBody = `纯改图编辑历史对比验证 ${suffix}`;
      const createRes = await authorPage.request.post('/api/posts', {
        data: {
          content: postBody,
          images: [
            { url: url1, alt: '旧配图一（将被移除）' },
            { url: url2, alt: '原始配图二说明', focus: { x: 0, y: 0 } },
          ],
        },
      });
      expect(createRes.status()).toBe(201);
      const { post } = (await createRes.json()) as { post: { id: string } };

      // Reader bookmarks the post so they receive a post_edit notification
      const bmRes = await readerPage.request.post(
        `/api/posts/${post.id}/bookmark`,
      );
      expect(bmRes.ok()).toBeTruthy();

      // Author edits ONLY images (removes url1, updates url2 ALT & focus, adds url3)
      const editRes = await authorPage.request.patch(`/api/posts/${post.id}`, {
        data: {
          content: postBody,
          images: [
            {
              url: url2,
              alt: '更新后的配图二无障碍说明',
              focus: { x: -0.5, y: 0.4 },
            },
            { url: url3, alt: '新增配图三说明' },
          ],
        },
      });
      expect(editRes.ok()).toBeTruthy();

      // 1. Reader visits /notifications and sees post_edit card with 查看改动 button
      await readerPage.goto('/notifications', {
        waitUntil: 'domcontentloaded',
      });
      const viewDiffBtn = readerPage
        .getByTestId('notification-view-edit-diff-btn')
        .first();
      await expect(viewDiffBtn).toBeVisible({ timeout: 15000 });
      await expect(viewDiffBtn).toContainText('查看改动');

      await readerPage.screenshot({
        path: '/tmp/pr-post-edit-notification.png',
        fullPage: false,
      });

      // 2. Click 查看改动 -> navigates to /posts/:id and auto-opens PostEditHistoryDialog in diff mode
      await viewDiffBtn.click();
      const historyDialog = readerPage.getByTestId('post-edit-history-dialog');
      await expect(historyDialog).toBeVisible({ timeout: 15000 });

      // URL should have history=1 cleaned via replaceState
      await expect
        .poll(() => new URL(readerPage.url()).searchParams.get('history'))
        .toBeNull();

      // No-text-change notice should explicitly mention image edits
      await expect(
        historyDialog.getByTestId('post-edit-history-no-text-change'),
      ).toContainText('本次修订正文内容无变化，已修改配图');

      // Image diff section should display summary + added/removed/metadataChanged items
      const imageDiffBox = historyDialog.getByTestId(
        'post-edit-history-image-diff',
      );
      await expect(imageDiffBox).toBeVisible();
      await expect(
        imageDiffBox.getByTestId('post-edit-history-image-diff-summary'),
      ).toContainText('新增 1 张');
      await expect(
        imageDiffBox.getByTestId('post-edit-history-image-diff-summary'),
      ).toContainText('移除 1 张');
      await expect(
        imageDiffBox.locator('[data-diff-status="added"]'),
      ).toHaveCount(1);
      await expect(
        imageDiffBox.locator('[data-diff-status="removed"]'),
      ).toHaveCount(1);
      await expect(
        imageDiffBox.locator('[data-diff-status="metadataChanged"]'),
      ).toHaveCount(1);
      await expect(
        imageDiffBox.getByTestId('post-edit-history-image-alt-diff'),
      ).toContainText('更新后的配图二无障碍说明');
      await expect(
        imageDiffBox.getByTestId('post-edit-history-image-focus-diff'),
      ).toBeVisible();

      await readerPage.screenshot({
        path: '/tmp/pr-post-edit-history-image-diff.png',
        fullPage: false,
      });

      // 3. Switch to plain mode -> static snapshot of previous 2 images
      await historyDialog.getByTestId('post-edit-history-mode-plain').click();
      await expect(
        historyDialog.getByTestId('post-images-grid'),
      ).toHaveAttribute('data-image-count', '2');

      // 4. Close dialog & reload -> should NOT reopen automatically
      await readerPage.keyboard.press('Escape');
      await expect(historyDialog).toBeHidden();
      await readerPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(readerPage.getByTestId('post-detail-view')).toBeVisible({
        timeout: 15000,
      });
      await expect(historyDialog).toBeHidden();

      // 5. Direct deep-link /posts/:id?history=1 -> auto-opens dialog and strips history=1
      await readerPage.goto(`/posts/${post.id}?history=1`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(historyDialog).toBeVisible({ timeout: 15000 });
      await expect
        .poll(() => new URL(readerPage.url()).searchParams.get('history'))
        .toBeNull();
    } finally {
      await authorCtx.close();
      await readerCtx.close();
    }
  });
});
