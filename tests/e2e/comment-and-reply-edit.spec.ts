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
        await expect(commentTextarea).toHaveCount(0);
        await expect(
          commenterPage.getByText('这是一条包含错别字的初始顶层评论'),
        ).toBeVisible();
        await expect(
          commenterPage.getByTestId(`comment-edited-badge-${commentId}`),
        ).toHaveCount(0);

        // Open edit form again and save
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
  });
