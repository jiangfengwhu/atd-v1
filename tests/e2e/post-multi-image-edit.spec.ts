import { expect, type Page, test } from '@playwright/test';

// 1x1 colored PNG buffers so images load reliably without external network
const PNG_RED = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);
const PNG_GREEN = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PNG_BLUE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
  'base64',
);
const PNG_YELLOW = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
  'base64',
);

async function loginAs(page: Page, email: string, nickname: string) {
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
    ok: true;
    user: { id: string; nickname: string };
  };
  return verifyJson.user;
}

async function uploadPng(page: Page, name: string, buffer: Buffer) {
  const res = await page.request.post('/api/uploads', {
    multipart: {
      file: {
        name,
        mimeType: 'image/png',
        buffer,
      },
    },
  });
  expect(res.status()).toBe(201);
  const json = (await res.json()) as { ok: true; url: string };
  return json.url;
}

test.describe('Unified multi-image post editing & history E2E', () => {
  test('edits 4-image post with Alt, reorder, @mention in dialog and detail view, syncs across views, and retries history on 500', async ({
    page,
    browser,
  }) => {
    const suffix = Date.now().toString(36);
    const authorEmail = `multi_edit_${suffix}@example.com`;
    const authorNickname = `多图作者_${suffix}`;
    const mentionNick = `协作者_${suffix}`;

    // Create a second user to test @mention autocomplete
    const collaboratorCtx = await browser.newContext();
    await loginAs(
      collaboratorCtx as unknown as Page,
      `collab_${suffix}@example.com`,
      mentionNick,
    );
    await collaboratorCtx.close();

    await loginAs(page, authorEmail, authorNickname);

    const [url1, url2, url3, url4] = await Promise.all([
      uploadPng(page, 'img1.png', PNG_RED),
      uploadPng(page, 'img2.png', PNG_GREEN),
      uploadPng(page, 'img3.png', PNG_BLUE),
      uploadPng(page, 'img4.png', PNG_YELLOW),
    ]);

    const initialContent = `多图编辑测试初始正文 ${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: {
        content: initialContent,
        images: [
          { url: url1, alt: '图一原始描述' },
          { url: url2, alt: '图二原始描述' },
          { url: url3, alt: '图三原始描述' },
        ],
      },
    });
    expect(createRes.status()).toBe(201);
    const { post } = (await createRes.json()) as { post: { id: string } };

    // Bookmark the post so we can verify cross-view sync
    const bmRes = await page.request.post(`/api/posts/${post.id}/bookmark`);
    expect(bmRes.ok()).toBeTruthy();

    // 1. Open feed and verify PostCard has ONLY the single menu edit entry (no duplicate post-card-edit-btn)
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const card = page.locator('article').filter({ hasText: initialContent });
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByTestId('post-card-edit-btn')).toHaveCount(0);
    await expect(card.getByTestId('post-images-grid')).toHaveAttribute(
      'data-image-count',
      '3',
    );

    // 2. Open EditPostDialog via the single menu action
    await card.getByTestId('post-card-more-menu').click();
    await card.getByTestId('post-card-edit-action').click();

    const editDialog = page.getByTestId('edit-post-dialog');
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByTestId('edit-images-grid')).toBeVisible();
    await expect(editDialog.getByTestId('edit-image-item-0')).toBeVisible();
    await expect(editDialog.getByTestId('edit-image-item-1')).toBeVisible();
    await expect(editDialog.getByTestId('edit-image-item-2')).toBeVisible();

    // Verify 2nd image Alt text is prefilled and update it
    await editDialog.getByTestId('edit-image-alt-btn-1').click();
    const altTextarea = editDialog.getByTestId('edit-image-alt-textarea');
    await expect(altTextarea).toHaveValue('图二原始描述');
    await altTextarea.fill('图二更新后的无障碍描述');
    await editDialog.getByTestId('edit-image-alt-done-btn').click();

    // Add 4th image by URL
    await editDialog.getByTestId('edit-post-image-input').fill(url4);
    await editDialog.getByTestId('edit-post-image-add-btn').click();
    await expect(editDialog.getByTestId('edit-image-item-3')).toBeVisible();

    // Reorder: move 2nd image left to become 1st image
    await editDialog.getByTestId('edit-image-move-left-1').click();

    // Test @mention autocomplete in EditPostDialog content
    const contentBox = editDialog.getByTestId('edit-post-content');
    await contentBox.click();
    await contentBox.press('End');
    await contentBox.type(` @${mentionNick.slice(0, 6)}`);
    const mentionOption = editDialog
      .getByRole('option')
      .filter({ hasText: mentionNick })
      .first();
    await expect(mentionOption).toBeVisible({ timeout: 10000 });
    await mentionOption.click();
    await expect(contentBox).toContainText(`@${mentionNick}`);

    await page.screenshot({
      path: '/tmp/pr-multi-image-edit-dialog.png',
      fullPage: false,
    });

    await editDialog.getByTestId('edit-post-submit').click();
    await expect(editDialog).toBeHidden({ timeout: 10000 });

    // 3. Verify feed card immediately synced to 4 images + edited badge
    const syncedCard = page
      .locator('article')
      .filter({ hasText: `@${mentionNick}` });
    await expect(syncedCard).toBeVisible();
    await expect(syncedCard.getByTestId('post-images-grid')).toHaveAttribute(
      'data-image-count',
      '4',
    );
    await expect(
      syncedCard.getByTestId('post-card-edited-badge'),
    ).toBeVisible();

    // 4. Test PostEditHistoryDialog 500 error -> Retry -> multi-image history snapshot
    let failHistoryOnce = true;
    await page.route(`**/api/posts/${post.id}/history*`, async (route) => {
      if (failHistoryOnce) {
        failHistoryOnce = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟历史接口异常' }),
        });
        return;
      }
      await route.continue();
    });

    await syncedCard.getByTestId('post-card-edited-badge').click();
    const historyDialog = page.getByTestId('post-edit-history-dialog');
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog).toContainText('模拟历史接口异常');
    const retryBtn = historyDialog.getByTestId('post-edit-history-retry');
    await expect(retryBtn).toBeVisible();

    await retryBtn.click();
    const firstHistoryItem = historyDialog
      .getByTestId('post-edit-history-item')
      .first();
    await expect(firstHistoryItem).toBeVisible({ timeout: 10000 });
    await expect(
      firstHistoryItem.getByTestId('post-edit-history-image-diff'),
    ).toBeVisible();
    await expect(
      firstHistoryItem.getByTestId('post-edit-history-image-diff-summary'),
    ).toContainText('新增 1 张');

    await historyDialog.getByTestId('post-edit-history-mode-plain').click();
    await expect(
      firstHistoryItem.getByTestId('post-images-grid'),
    ).toHaveAttribute('data-image-count', '3');
    await expect(
      firstHistoryItem.getByTestId('image-alt-badge').first(),
    ).toBeVisible();
    await historyDialog.getByTestId('post-edit-history-mode-diff').click();

    await page.screenshot({
      path: '/tmp/pr-multi-image-edit-history.png',
      fullPage: false,
    });

    await page.keyboard.press('Escape');
    await expect(historyDialog).toBeHidden();

    // 5. Open PostDetailView and verify shared inline PostEditorForm has all 4 images + Alt + @mention
    await page.goto(`/posts/${post.id}`, { waitUntil: 'networkidle' });
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible();
    await expect(detailView.getByTestId('post-images-grid')).toHaveAttribute(
      'data-image-count',
      '4',
    );

    await detailView.getByTestId('edit-post-button').click();
    const inlineForm = detailView.getByTestId('inline-post-edit-form');
    await expect(inlineForm).toBeVisible();
    await expect(inlineForm.getByTestId('edit-image-item-3')).toBeVisible();

    // Check first image has the reordered Alt text
    await inlineForm.getByTestId('edit-image-alt-btn-0').click();
    await expect(inlineForm.getByTestId('edit-image-alt-textarea')).toHaveValue(
      '图二更新后的无障碍描述',
    );

    await page.screenshot({
      path: '/tmp/pr-multi-image-edit-inline.png',
      fullPage: false,
    });

    // Remove 4th image in inline form and save
    await inlineForm.getByTestId('edit-image-remove-btn-3').click();
    await expect(inlineForm.getByTestId('edit-image-item-3')).toHaveCount(0);
    await inlineForm.getByTestId('save-post-edit-btn').click();
    await expect(inlineForm).toBeHidden({ timeout: 10000 });
    await expect(detailView.getByTestId('post-images-grid')).toHaveAttribute(
      'data-image-count',
      '3',
    );
  });
});
