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

test.describe('动态编辑脏状态退出拦截与编辑快照隔离', () => {
  test('EditPostDialog 无修改一步关闭，存在修改时拦截全部退出路径并保留草稿', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    await loginAs(
      page,
      `edit_dialog_guard_${suffix}@example.com`,
      `弹窗防丢失_${suffix}`,
    );

    const initialContent = `弹窗编辑防丢失测试正文_${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: initialContent },
    });
    expect(createRes.status()).toBe(201);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const card = page.locator('article').filter({ hasText: initialContent });
    await expect(card).toBeVisible({ timeout: 15000 });

    const openEditDialog = async () => {
      await card.getByTestId('post-card-more-menu').click();
      await card.getByTestId('post-card-edit-action').click();
      await expect(page.getByTestId('edit-post-dialog')).toBeVisible();
    };

    // 1. 无修改时点击取消直接关闭，不弹确认框
    await openEditDialog();
    await page.getByTestId('edit-post-cancel').click();
    await expect(page.getByTestId('edit-post-dialog')).toBeHidden();
    await expect(page.getByTestId('edit-post-discard-dialog')).toHaveCount(0);

    // 2. 修改正文后测试 4 条退出路径：取消、Escape、右上角关闭按钮、遮罩点击
    await openEditDialog();
    const contentBox = page.getByTestId('edit-post-content');
    const draftContent = `${initialContent} - 未保存草稿内容`;
    await contentBox.fill(draftContent);

    // 2a. 点击取消 -> 弹出确认框 -> 选择「继续编辑」保留内容
    await page.getByTestId('edit-post-cancel').click();
    const discardDialog = page.getByTestId('edit-post-discard-dialog');
    await expect(discardDialog).toBeVisible();
    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({
        path: '/tmp/edit-post-dialog-dirty-guard.png',
      });
    }
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentBox).toHaveValue(draftContent);

    // 2b. 按 Escape -> 弹出确认框 -> 继续编辑
    await page.waitForTimeout(60);
    await page.keyboard.press('Escape');
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentBox).toHaveValue(draftContent);

    // 2c. 点击右上角关闭按钮 -> 弹出确认框 -> 继续编辑
    await page.waitForTimeout(60);
    await page
      .getByTestId('edit-post-dialog')
      .getByRole('button', { name: '关闭弹窗' })
      .click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentBox).toHaveValue(draftContent);

    // 2d. 点击遮罩层 -> 弹出确认框 -> 确认「放弃修改」关闭弹窗
    await page.waitForTimeout(60);
    await page.mouse.click(12, 12);
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '放弃修改' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page.getByTestId('edit-post-dialog')).toBeHidden();
  });

  test('PostDetailView 内联编辑拦截退出/导航，且置顶与静音操作不重置编辑草稿', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    await loginAs(
      page,
      `inline_edit_guard_${suffix}@example.com`,
      `内联防丢失_${suffix}`,
    );

    const initialContent = `详情页内联编辑防丢失测试_${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: { content: initialContent },
    });
    expect(createRes.status()).toBe(201);
    const { post } = (await createRes.json()) as { post: { id: string } };

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/posts/${post.id}`, { waitUntil: 'domcontentloaded' });

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 15000 });

    // 1. 无修改时打开并直接退出，不弹确认框
    await detailView.getByTestId('edit-post-button').click();
    const inlineForm = detailView.getByTestId('inline-post-edit-form');
    await expect(inlineForm).toBeVisible();
    await detailView.getByTestId('edit-post-cancel').click();
    await expect(inlineForm).toBeHidden();
    await expect(page.getByTestId('inline-edit-discard-dialog')).toHaveCount(0);

    // 2. 重新进入编辑并输入草稿
    await detailView.getByTestId('edit-post-button').click();
    await expect(inlineForm).toBeVisible();
    const contentInput = detailView.getByTestId('edit-post-content-input');
    const draftContent = `${initialContent} - 正在编辑中的草稿`;
    await contentInput.fill(draftContent);

    // 3. 编辑期间点击「置顶到主页」与「静音此对话」，按钮生效且草稿不被清空
    await detailView.getByTestId('pin-post-button').click();
    await expect(
      detailView.getByTestId('post-detail-pinned-badge'),
    ).toBeVisible();
    await expect(contentInput).toHaveValue(draftContent);

    await detailView.getByTestId('post-detail-mute-thread-btn').click();
    await expect(
      detailView.getByTestId('post-detail-thread-muted-banner'),
    ).toBeVisible();
    await expect(contentInput).toHaveValue(draftContent);

    // 4. 点击顶部「编辑」切换按钮 -> 弹出确认框 -> 继续编辑保留草稿
    await detailView.getByTestId('edit-post-button').click();
    const discardDialog = page.getByTestId('inline-edit-discard-dialog');
    await expect(discardDialog).toBeVisible();
    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({
        path: '/tmp/post-detail-inline-dirty-guard.png',
      });
    }
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentInput).toHaveValue(draftContent);

    // 5. 点击表单底部「取消」按钮 -> 弹出确认框 -> 继续编辑
    await detailView.getByTestId('edit-post-cancel').click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentInput).toHaveValue(draftContent);

    // 6. 点击顶部「返回」按钮 -> 弹出确认框 -> 继续编辑保留页面与草稿
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: '继续编辑' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(contentInput).toHaveValue(draftContent);

    // 7. 保存修改成功后一步退出，不弹确认框
    await detailView.getByTestId('save-post-edit-btn').click();
    await expect(inlineForm).toBeHidden();
    await expect(page.getByTestId('inline-edit-discard-dialog')).toHaveCount(0);
    await expect(detailView).toContainText(draftContent);
  });
});
