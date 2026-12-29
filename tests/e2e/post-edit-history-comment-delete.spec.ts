import { expect, type Page, test } from '@playwright/test';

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

test.describe('Post edit, edit history, and comment/reply deletion', () => {
  test('author edits post from feed, visitor views edit history, and comment/reply deletion updates counts', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const authorEmail = `e2e_edit_${suffix}@example.com`;
    const authorNickname = `作者_${suffix}`;

    await loginAs(page, authorEmail, authorNickname);

    const initialContent = `这是一条用于测试原地编辑的动态 #编辑前${suffix}`;
    const updatedContent = `这是一条已经原地编辑更新的动态 #编辑后${suffix}`;

    const createRes = await page.request.post('/api/posts', {
      data: { content: initialContent },
    });
    expect(createRes.status()).toBe(201);
    const createJson = (await createRes.json()) as {
      ok: true;
      post: { id: string };
    };
    const postId = createJson.post.id;

    // Like and comment + reply to verify preservation & deletion
    const likeRes = await page.request.post(`/api/posts/${postId}/like`);
    expect(likeRes.ok()).toBeTruthy();

    const commentRes = await page.request.post(
      `/api/posts/${postId}/comments`,
      {
        data: { content: `测试一级评论 ${suffix}` },
      },
    );
    expect(commentRes.status()).toBe(201);
    const commentJson = (await commentRes.json()) as {
      ok: true;
      comment: { id: string };
    };
    const commentId = commentJson.comment.id;

    const replyRes = await page.request.post(
      `/api/posts/${postId}/comments/${commentId}/replies`,
      { data: { content: `测试二级回复 ${suffix}` } },
    );
    expect(replyRes.status()).toBe(201);
    const replyJson = (await replyRes.json()) as {
      ok: true;
      reply: { id: string };
    };
    const replyId = replyJson.reply.id;

    // 1. Open feed and edit post via PostCard author menu
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const card = page.locator('article').filter({ hasText: initialContent });
    await expect(card).toBeVisible({ timeout: 15000 });

    await card.getByTestId('post-card-more-menu').click();
    await expect(card.getByTestId('post-card-more-dropdown')).toBeVisible();
    await card.getByTestId('post-card-edit-action').click();

    const editDialog = page.getByTestId('edit-post-dialog');
    await expect(editDialog).toBeVisible();
    const textarea = editDialog.getByTestId('edit-post-content');
    await textarea.fill(updatedContent);

    await page.screenshot({ path: '/tmp/edit-post-dialog.png' });

    await editDialog.getByTestId('edit-post-submit').click();
    await expect(editDialog).toBeHidden({ timeout: 10000 });

    const updatedCard = page
      .locator('article')
      .filter({ hasText: updatedContent });
    await expect(updatedCard).toBeVisible();
    await expect(
      updatedCard.getByTestId('post-card-edited-badge'),
    ).toBeVisible();

    // 2. Click "已编辑" badge to open Edit History dialog
    await updatedCard.getByTestId('post-card-edited-badge').click();
    const historyDialog = page.getByTestId('post-edit-history-dialog');
    await expect(historyDialog).toBeVisible();
    await expect(
      historyDialog.getByTestId('post-edit-history-item').first(),
    ).toContainText(initialContent);

    await page.screenshot({ path: '/tmp/post-edit-history-dialog.png' });

    await page.keyboard.press('Escape');
    await expect(historyDialog).toBeHidden();

    // 3. Navigate to Post Detail View
    await page.goto(`/posts/${postId}`, { waitUntil: 'networkidle' });
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible();
    await expect(detailView.getByTestId('post-edited-badge')).toBeVisible();
    await expect(detailView.getByTestId('edit-post-button')).toBeVisible();
    await expect(detailView.getByText('评论 (2)')).toBeVisible();

    await page.screenshot({ path: '/tmp/post-detail-comment-delete.png' });

    // 4. Delete reply via UI confirm dialog
    await detailView
      .getByTestId(`reply-actions-menu-trigger-${replyId}`)
      .click();
    await detailView.getByTestId(`delete-reply-btn-${replyId}`).click();
    const replyConfirm = page.getByTestId('delete-reply-confirm-dialog');
    await expect(replyConfirm).toBeVisible();
    await replyConfirm.getByRole('button', { name: '确认删除' }).click();
    await expect(replyConfirm).toBeHidden({ timeout: 10000 });
    await expect(detailView.getByText(`测试二级回复 ${suffix}`)).toBeHidden();
    await expect(detailView.getByText('评论 (1)')).toBeVisible();

    // 5. Delete comment via UI confirm dialog
    await detailView
      .getByTestId(`comment-actions-menu-trigger-${commentId}`)
      .click();
    await detailView.getByTestId(`delete-comment-btn-${commentId}`).click();
    const commentConfirm = page.getByTestId('delete-comment-confirm-dialog');
    await expect(commentConfirm).toBeVisible();
    await commentConfirm.getByRole('button', { name: '确认删除' }).click();
    await expect(commentConfirm).toBeHidden({ timeout: 10000 });
    await expect(detailView.getByText(`测试一级评论 ${suffix}`)).toBeHidden();
    await expect(detailView.getByText('评论 (0)')).toBeVisible();
  });
});
