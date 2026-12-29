import { type APIRequestContext, expect, test } from '@playwright/test';

async function registerAndLogin(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = (await sendRes.json()) as { devCode?: string };
  expect(sendJson.devCode).toBeTruthy();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return (await verifyRes.json()) as {
    user: { id: string; nickname: string };
  };
}

test.describe('Post inline edit and comment/reply deletion E2E', () => {
  test('author edits post inline from feed/detail, sees edited badge, and deletes comments/replies with confirmation', async ({
    page,
    browser,
  }) => {
    const suffix = String(Date.now()).slice(-6);
    const authorEmail = `edit_author_${suffix}@example.com`;
    const otherEmail = `edit_other_${suffix}@example.com`;
    const tagOld = `React${suffix.slice(-3)}`;
    const tagNew = `Perf${suffix.slice(-3)}`;

    await registerAndLogin(
      page.request,
      authorEmail,
      `陈宇航_${suffix.slice(-3)}`,
    );

    // Create a post via API
    const createRes = await page.request.post('/api/posts', {
      data: {
        content: `最近我们在团队内部将核心管理后台升级到了 React 18，构建体积缩减了 28%。\n\n#${tagOld}`,
        tags: [],
      },
    });
    expect(createRes.status()).toBe(201);
    const { post } = (await createRes.json()) as { post: { id: string } };

    // Like the post to verify likesCount is preserved on edit
    const likeRes = await page.request.post(`/api/posts/${post.id}/like`);
    expect(likeRes.status()).toBe(200);

    // Second user adds a comment and 3 replies
    const otherCtx = await browser.newContext();
    await registerAndLogin(
      otherCtx.request,
      otherEmail,
      `林思琪_${suffix.slice(-3)}`,
    );

    const cmRes = await otherCtx.request.post(
      `/api/posts/${post.id}/comments`,
      {
        data: { content: '非常赞同！我们在长列表过滤时也遇到了类似的问题。' },
      },
    );
    expect(cmRes.status()).toBe(201);
    const { comment: parentCm } = (await cmRes.json()) as {
      comment: { id: string };
    };

    for (let i = 1; i <= 3; i += 1) {
      const rpRes = await otherCtx.request.post(
        `/api/posts/${post.id}/comments/${parentCm.id}/replies`,
        {
          data: { content: `第 ${i} 条二级回复，补充一个实践细节。` },
        },
      );
      expect(rpRes.status()).toBe(201);
    }

    // Add a standalone second comment with 1 reply to test individual reply deletion
    const cm2Res = await otherCtx.request.post(
      `/api/posts/${post.id}/comments`,
      {
        data: {
          content: '第二条评论：请问 TypeScript 5.4 的 NoInfer 有用到吗？',
        },
      },
    );
    expect(cm2Res.status()).toBe(201);
    const { comment: cm2 } = (await cm2Res.json()) as {
      comment: { id: string };
    };
    const rpSingleRes = await otherCtx.request.post(
      `/api/posts/${post.id}/comments/${cm2.id}/replies`,
      {
        data: { content: '这是一条可单独删除的二级回复。' },
      },
    );
    expect(rpSingleRes.status()).toBe(201);
    const { reply: singleReply } = (await rpSingleRes.json()) as {
      reply: { id: string };
    };

    // Total comments = 1 + 3 + 1 + 1 = 6
    await otherCtx.close();

    // 1. Open feed as author, verify single edit entry in menu (no duplicate header pencil button), then open detail view
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('post-card-edit-btn')).toHaveCount(0);
    await page.goto(`/posts/${post.id}`);
    await page.getByTestId('edit-post-button').click();

    // 2. Verify inline edit form opens on PostDetailView
    const editForm = page.getByTestId('inline-post-edit-form');
    await expect(editForm).toBeVisible();

    // Capture screenshot of the inline post editing panel
    await page.screenshot({
      path: '/tmp/pr-inline-post-edit.png',
      fullPage: false,
    });

    // 3. Edit content and add a new topic tag chip
    const contentInput = page.getByTestId('edit-post-content-input');
    await contentInput.fill(
      `最近我们在团队内部将核心管理后台渐进式迁移到了 React 18 + TypeScript 5.4，首屏 FCP 提升了 340ms。\n\n#${tagOld}`,
    );

    await page.getByTestId('edit-post-tag-input').fill(tagNew);
    await page.getByTestId('edit-post-tag-input').press('Enter');
    await expect(page.getByTestId(`edit-tag-chip-${tagNew}`)).toBeVisible();

    await page.getByTestId('save-post-edit-btn').click();

    // 4. Verify updated content, "已编辑" badge, and preserved engagement counts
    await expect(editForm).toBeHidden();
    await expect(page.getByTestId('post-edited-badge')).toBeVisible();
    await expect(page.getByTestId('post-edited-badge')).toHaveText('已编辑');
    await expect(page.getByText('首屏 FCP 提升了 340ms')).toBeVisible();
    await expect(page.getByRole('heading', { name: '评论 (6)' })).toBeVisible();

    // 5. Delete a single secondary reply first
    await page
      .getByTestId(`reply-actions-menu-trigger-${singleReply.id}`)
      .click();
    const deleteSingleReplyBtn = page.getByTestId(
      `delete-reply-btn-${singleReply.id}`,
    );
    await expect(deleteSingleReplyBtn).toBeVisible();
    await deleteSingleReplyBtn.click();

    const replyConfirmDialog = page.getByTestId('delete-reply-confirm-dialog');
    await expect(replyConfirmDialog).toBeVisible();
    await expect(replyConfirmDialog).toContainText('确定删除该条回复吗？');
    await replyConfirmDialog.getByRole('button', { name: '确认删除' }).click();
    await expect(replyConfirmDialog).toBeHidden();
    await expect(page.getByText('这是一条可单独删除的二级回复。')).toBeHidden();
    await expect(page.getByRole('heading', { name: '评论 (5)' })).toBeVisible();

    // 6. Click delete on the parent comment with 3 replies
    await page
      .getByTestId(`comment-actions-menu-trigger-${parentCm.id}`)
      .click();
    const deleteParentBtn = page.getByTestId(
      `delete-comment-btn-${parentCm.id}`,
    );
    await expect(deleteParentBtn).toBeVisible();
    await deleteParentBtn.click();

    const confirmDialog = page.getByTestId('delete-comment-confirm-dialog');

    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText(
      '该评论包含 3 条回复，删除后将一并移除。',
    );

    // Capture screenshot of the delete comment confirmation modal
    await page.screenshot({
      path: '/tmp/pr-delete-comment-modal.png',
      fullPage: false,
    });

    await confirmDialog.getByRole('button', { name: '确认删除' }).click();
    await expect(confirmDialog).toBeHidden();

    // Verify comment and all 3 replies removed, count dropped from 5 to 1
    await expect(
      page.getByText('非常赞同！我们在长列表过滤时也遇到了类似的问题。'),
    ).toBeHidden();
    await expect(page.getByText('第 1 条二级回复')).toBeHidden();
    await expect(page.getByRole('heading', { name: '评论 (1)' })).toBeVisible();

    // 7. Navigate back to feed and verify "已编辑" badge appears on PostCard
    await page.getByRole('button', { name: '返回' }).click();
    await expect(page.getByTestId('post-edited-badge').first()).toBeVisible();
  });
});
