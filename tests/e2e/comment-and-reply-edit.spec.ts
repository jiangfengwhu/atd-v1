import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginViaApi(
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

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test.describe
  .serial('评论与二级回复原地编辑与已编辑状态 E2E', () => {
    test('作者可原地编辑评论与二级回复、取消编辑、展示已编辑标识并刷新持久化，非作者与隐藏态不显示编辑入口', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      const postAuthorCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const commenterCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const replierCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });

      try {
        await loginViaApi(
          postAuthorCtx.request,
          makeEmail('ce-post-author'),
          '主帖作者',
        );
        await loginViaApi(
          commenterCtx.request,
          makeEmail('ce-commenter'),
          '评论作者',
        );
        await loginViaApi(
          replierCtx.request,
          makeEmail('ce-replier'),
          '回复作者',
        );

        // Post author publishes a post
        const postRes = await postAuthorCtx.request.post('/api/posts', {
          data: {
            content: '验证评论与二级回复原地编辑能力的测试主帖 #产品体验',
          },
        });
        expect(postRes.status()).toBe(201);
        const postId: string = (await postRes.json()).post.id;

        // Commenter posts a top-level comment
        const c1Res = await commenterCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments`,
          { data: { content: '这是一条包含错别字的初始顶层评论' } },
        );
        expect(c1Res.status()).toBe(201);
        const commentId: string = (await c1Res.json()).comment.id;

        // Replier posts a second-level reply under that comment
        const r1Res = await replierCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
          { data: { content: '这是一条需要修正的初始二级回复' } },
        );
        expect(r1Res.status()).toBe(201);
        const replyId: string = (await r1Res.json()).reply.id;

        // 1. Post author (non-author of comment/reply) should NOT see edit buttons
        const postAuthorPage = await postAuthorCtx.newPage();
        await postAuthorPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          postAuthorPage.getByText('这是一条包含错别字的初始顶层评论'),
        ).toBeVisible();
        await expect(
          postAuthorPage.getByTestId(`edit-comment-btn-${commentId}`),
        ).toHaveCount(0);
        await expect(
          postAuthorPage.getByTestId(`edit-reply-btn-${replyId}`),
        ).toHaveCount(0);

        // 2. Commenter edits top-level comment: cancel first, then save
        const commenterPage = await commenterCtx.newPage();
        await commenterPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          commenterPage.getByText('这是一条包含错别字的初始顶层评论'),
        ).toBeVisible();
        await expect(
          commenterPage.getByTestId(`comment-edited-badge-${commentId}`),
        ).toHaveCount(0);
        // Commenter should NOT see edit button on replier's reply
        await expect(
          commenterPage.getByTestId(`edit-reply-btn-${replyId}`),
        ).toHaveCount(0);

        // Open edit form and cancel
        await commenterPage
          .getByTestId(`comment-actions-menu-trigger-${commentId}`)
          .click();
        await commenterPage
          .getByTestId(`edit-comment-btn-${commentId}`)
          .click();
        const commentTextarea = commenterPage.getByTestId(
          `edit-comment-textarea-${commentId}`,
        );
        await expect(commentTextarea).toBeVisible();
        await commentTextarea.fill('临时草稿，准备取消');
        if (captureScreenshots) {
          await commenterPage.screenshot({
            path: '/tmp/comment-inline-edit-form.png',
            fullPage: false,
          });
        }
        await commenterPage
          .getByTestId(`cancel-edit-comment-btn-${commentId}`)
          .click();
        const discardDialog = commenterPage.getByTestId(
          'inline-edit-discard-dialog',
        );
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '继续编辑' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(commentTextarea).toHaveValue('临时草稿，准备取消');

        await commenterPage
          .getByTestId(`cancel-edit-comment-btn-${commentId}`)
          .click();
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '放弃修改' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(commentTextarea).toHaveCount(0);
        await expect(
          commenterPage.getByText('这是一条包含错别字的初始顶层评论'),
        ).toBeVisible();
        await expect(
          commenterPage.getByTestId(`comment-edited-badge-${commentId}`),
        ).toHaveCount(0);

        // Open edit form again and save
        await commenterPage
          .getByTestId(`comment-actions-menu-trigger-${commentId}`)
          .click();
        await commenterPage
          .getByTestId(`edit-comment-btn-${commentId}`)
          .click();
        await expect(commentTextarea).toBeVisible();
        await commentTextarea.fill(
          '这是修正后的顶层评论内容，保留了所有子回复',
        );
        await commenterPage
          .getByTestId(`save-edit-comment-btn-${commentId}`)
          .click();

        await expect(
          commenterPage.getByText('这是修正后的顶层评论内容，保留了所有子回复'),
        ).toBeVisible();
        const commentEditedBadge = commenterPage.getByTestId(
          `comment-edited-badge-${commentId}`,
        );
        await expect(commentEditedBadge).toBeVisible();
        await expect(commentEditedBadge).toHaveText('已编辑');
        await expect(commentEditedBadge).toHaveAttribute(
          'title',
          /最近编辑于 /,
        );
        // Child reply must remain intact
        await expect(
          commenterPage.getByText('这是一条需要修正的初始二级回复'),
        ).toBeVisible();

        // Reload and verify persistence
        await commenterPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          commenterPage.getByText('这是修正后的顶层评论内容，保留了所有子回复'),
        ).toBeVisible();
        await expect(
          commenterPage.getByTestId(`comment-edited-badge-${commentId}`),
        ).toBeVisible();

        // 3. Replier edits second-level reply
        const replierPage = await replierCtx.newPage();
        await replierPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          replierPage.getByText('这是一条需要修正的初始二级回复'),
        ).toBeVisible();
        await expect(
          replierPage.getByTestId(`reply-edited-badge-${replyId}`),
        ).toHaveCount(0);

        await replierPage
          .getByTestId(`reply-actions-menu-trigger-${replyId}`)
          .click();
        await replierPage.getByTestId(`edit-reply-btn-${replyId}`).click();
        const replyTextarea = replierPage.getByTestId(
          `edit-reply-textarea-${replyId}`,
        );
        await expect(replyTextarea).toBeVisible();
        await replyTextarea.fill('这是修正后的二级回复内容');
        await replierPage.getByTestId(`save-edit-reply-btn-${replyId}`).click();

        await expect(
          replierPage.getByText('这是修正后的二级回复内容'),
        ).toBeVisible();
        const replyEditedBadge = replierPage.getByTestId(
          `reply-edited-badge-${replyId}`,
        );
        await expect(replyEditedBadge).toBeVisible();
        await expect(replyEditedBadge).toHaveText('已编辑');
        await expect(replyEditedBadge).toHaveAttribute('title', /最近编辑于 /);

        if (captureScreenshots) {
          await replierPage.screenshot({
            path: '/tmp/comment-and-reply-edited-state.png',
            fullPage: false,
          });
        }

        // Reload and verify both edited comment & reply persist
        await replierPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          replierPage.getByText('这是修正后的顶层评论内容，保留了所有子回复'),
        ).toBeVisible();
        await expect(
          replierPage.getByTestId(`comment-edited-badge-${commentId}`),
        ).toBeVisible();
        await expect(
          replierPage.getByText('这是修正后的二级回复内容'),
        ).toBeVisible();
        await expect(
          replierPage.getByTestId(`reply-edited-badge-${replyId}`),
        ).toBeVisible();

        // 4. Hidden reply should NOT show edit button to its author
        const hideRes = await postAuthorCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/hide`,
        );
        expect(hideRes.status()).toBe(200);

        await replierPage.reload({ waitUntil: 'domcontentloaded' });
        const toggleHiddenReplies = replierPage.getByTestId(
          `toggle-hidden-replies-${commentId}`,
        );
        await expect(toggleHiddenReplies).toBeVisible();
        await toggleHiddenReplies.click();
        await expect(
          replierPage.getByTestId(`hidden-reply-item-${replyId}`),
        ).toBeVisible();
        await expect(
          replierPage.getByTestId(`edit-reply-btn-${replyId}`),
        ).toHaveCount(0);
      } finally {
        await Promise.all([
          postAuthorCtx.close(),
          commenterCtx.close(),
          replierCtx.close(),
        ]);
      }
    });

    test('行内编辑无变更禁用、Escape 优先级与切换目标/排序/导航脏状态保护', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });

      try {
        const user = await loginViaApi(
          ctx.request,
          makeEmail('ce-guard'),
          `评论防丢失_${Date.now().toString(36).slice(-4)}`,
        );

        const postRes = await ctx.request.post('/api/posts', {
          data: { content: '测试行内评论编辑保护机制主帖 #产品体验' },
        });
        expect(postRes.status()).toBe(201);
        const postId: string = (await postRes.json()).post.id;

        const c1Res = await ctx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments`,
          { data: { content: '第一条可编辑评论内容' } },
        );
        expect(c1Res.status()).toBe(201);
        const comment1Id: string = (await c1Res.json()).comment.id;

        const c2Res = await ctx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments`,
          { data: { content: '第二条可编辑评论内容' } },
        );
        expect(c2Res.status()).toBe(201);
        const comment2Id: string = (await c2Res.json()).comment.id;

        const page = await ctx.newPage();
        let patchRequests = 0;
        page.on('request', (req) => {
          if (
            req.method() === 'PATCH' &&
            req
              .url()
              .includes(`/api/posts/${encodeURIComponent(postId)}/comments/`)
          ) {
            patchRequests += 1;
          }
        });

        await page.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByText('第一条可编辑评论内容')).toBeVisible();
        await expect(page.getByText('第二条可编辑评论内容')).toBeVisible();

        // 1. 打开编辑框后未修改或仅修改首尾空白，保存按钮保持禁用且快捷键不触发 PATCH/Toast
        await page
          .getByTestId(`comment-actions-menu-trigger-${comment1Id}`)
          .click();
        await page.getByTestId(`edit-comment-btn-${comment1Id}`).click();
        const form1 = page.getByTestId(`edit-comment-form-${comment1Id}`);
        const textarea1 = page.getByTestId(
          `edit-comment-textarea-${comment1Id}`,
        );
        const saveBtn1 = page.getByTestId(
          `save-edit-comment-btn-${comment1Id}`,
        );
        await expect(form1).toBeVisible();
        await expect(form1).toContainText('Esc 取消');
        await expect(saveBtn1).toBeDisabled();

        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/inline-comment-editor-unchanged-disabled.png',
            fullPage: false,
          });
        }

        await textarea1.fill('  第一条可编辑评论内容  ');
        await expect(saveBtn1).toBeDisabled();
        await textarea1.press('ControlOrMeta+Enter');
        await page.waitForTimeout(150);
        expect(patchRequests).toBe(0);
        await expect(page.getByText('评论已更新')).toHaveCount(0);

        // 无实质修改时按 Escape 直接退出，不弹确认框
        await textarea1.press('Escape');
        await expect(form1).toHaveCount(0);
        await expect(
          page.getByTestId('inline-edit-discard-dialog'),
        ).toHaveCount(0);

        // 2. 补全浮层打开时按 Escape 仅关闭浮层，不退出评论编辑
        await page
          .getByTestId(`comment-actions-menu-trigger-${comment1Id}`)
          .click();
        await page.getByTestId(`edit-comment-btn-${comment1Id}`).click();
        await expect(textarea1).toBeVisible();
        await textarea1.click();
        await textarea1.type(` @${user.nickname.slice(0, 2)}`);
        const mentionPopover = page.getByTestId('mention-popover');
        await expect(mentionPopover).toBeVisible();

        await textarea1.press('Escape');
        await expect(mentionPopover).toHaveCount(0);
        await expect(form1).toBeVisible();
        await expect(
          page.getByTestId('inline-edit-discard-dialog'),
        ).toHaveCount(0);

        // 3. 浮层关闭且存在未保存修改时，按 Escape 弹出放弃确认弹窗
        const dirtyDraft = '第一条评论已修改但尚未保存的草稿';
        await textarea1.fill(dirtyDraft);
        await expect(saveBtn1).toBeEnabled();

        await textarea1.press('Escape');
        const discardDialog = page.getByTestId('inline-edit-discard-dialog');
        await expect(discardDialog).toBeVisible();
        if (captureScreenshots) {
          await page.screenshot({
            path: '/tmp/inline-comment-edit-discard-dialog.png',
            fullPage: false,
          });
        }
        await discardDialog.getByRole('button', { name: '继续编辑' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(textarea1).toHaveValue(dirtyDraft);

        // 4. 脏状态下点击另一条评论的「编辑」弹出确认，先取消保留草稿，再确认切换目标
        await page
          .getByTestId(`comment-actions-menu-trigger-${comment2Id}`)
          .click();
        await page.getByTestId(`edit-comment-btn-${comment2Id}`).click();
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '继续编辑' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(textarea1).toHaveValue(dirtyDraft);

        await page
          .getByTestId(`comment-actions-menu-trigger-${comment2Id}`)
          .click();
        await page.getByTestId(`edit-comment-btn-${comment2Id}`).click();
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '放弃修改' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(form1).toHaveCount(0);
        const textarea2 = page.getByTestId(
          `edit-comment-textarea-${comment2Id}`,
        );
        await expect(textarea2).toBeVisible();

        // 5. 脏状态下切换评论排序与点击返回均会被拦截
        const dirtyDraft2 = '第二条评论未保存草稿';
        await textarea2.fill(dirtyDraft2);

        await page.getByTestId('comment-sort-newest').click();
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '继续编辑' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(textarea2).toHaveValue(dirtyDraft2);

        await page
          .getByTestId('post-detail-view')
          .getByRole('button', { name: '返回' })
          .click();
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '继续编辑' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(textarea2).toHaveValue(dirtyDraft2);

        // 确认放弃后切换排序成功且编辑器关闭
        await page.getByTestId('comment-sort-newest').click();
        await expect(discardDialog).toBeVisible();
        await discardDialog.getByRole('button', { name: '放弃修改' }).click();
        await expect(discardDialog).toBeHidden();
        await expect(textarea2).toHaveCount(0);
        await expect(page.getByTestId('comment-sort-newest')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      } finally {
        await ctx.close();
      }
    });
  });
