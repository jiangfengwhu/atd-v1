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

const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

test.describe
  .serial('帖子详情页评论底部互动栏与更多溢出菜单（375px 移动端）', () => {
    test('375px 窄屏下头部不挤压、底部互动栏热区达标、溢出菜单防溢出且支持完整交互', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      const authorCtx = await browser.newContext({
        viewport: { width: 375, height: 812 },
        userAgent: MOBILE_UA,
      });
      const readerCtx = await browser.newContext({
        viewport: { width: 375, height: 812 },
        userAgent: MOBILE_UA,
      });

      try {
        // 1. 帖子作者使用较长昵称发表主帖、一级评论与二级回复
        const author = await loginViaApi(
          authorCtx.request,
          makeEmail('cab-author'),
          '超长测试作者昵称移动端验证',
        );
        await loginViaApi(
          readerCtx.request,
          makeEmail('cab-reader'),
          '普通读者移动端长昵称测试',
        );

        const postRes = await authorCtx.request.post('/api/posts', {
          data: {
            content: '测试 375px 移动端评论底部互动栏与溢出菜单布局重构。',
          },
        });
        expect(postRes.status()).toBe(201);
        const postId: string = (await postRes.json()).post.id;

        const commentRes = await authorCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments`,
          {
            data: {
              content:
                '这是一条一级评论，正文下方应呈现独立底部互动栏（赞与回复），头部右侧仅展示时间与更多菜单按钮。',
            },
          },
        );
        expect(commentRes.status()).toBe(201);
        const commentId: string = (await commentRes.json()).comment.id;

        const replyRes = await authorCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
          {
            data: {
              content:
                '这是一条二级回复，带回复目标且缩进后在 375px 窄屏下也不应挤压昵称或溢出右边界。',
              replyToUserId: author.id,
            },
          },
        );
        expect(replyRes.status()).toBe(201);
        const replyId: string = (await replyRes.json()).reply.id;

        // 2. 作者视角（含编辑/隐藏/删除全量管理权限）打开 375px 帖子详情页
        const authorPage = await authorCtx.newPage();
        await authorPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });

        const commentEl = authorPage.locator(`#comment-${commentId}`);
        const replyEl = authorPage.locator(`#comment-${replyId}`);
        await expect(commentEl).toBeVisible({ timeout: 15_000 });
        await expect(replyEl).toBeVisible();

        // 校验页面无水平溢出
        const hasHorizontalOverflow = await authorPage.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(hasHorizontalOverflow).toBe(false);

        // 校验一级评论与二级回复底部互动栏位于正文下方，且触控高度 >= 32px
        const commentActionBar = authorPage.getByTestId(
          `comment-action-bar-${commentId}`,
        );
        const replyActionBar = authorPage.getByTestId(
          `reply-action-bar-${replyId}`,
        );
        await expect(commentActionBar).toBeVisible();
        await expect(replyActionBar).toBeVisible();

        const commentLikeBtn = authorPage.getByTestId(
          `like-comment-btn-${commentId}`,
        );
        const commentReplyBtn = commentActionBar.getByRole('button', {
          name: '回复',
          exact: true,
        });
        const commentMenuTrigger = authorPage.getByTestId(
          `comment-actions-menu-trigger-${commentId}`,
        );

        const replyLikeBtn = authorPage.getByTestId(
          `like-reply-btn-${replyId}`,
        );
        const replyReplyBtn = replyActionBar.getByRole('button', {
          name: '回复',
          exact: true,
        });
        const replyMenuTrigger = authorPage.getByTestId(
          `reply-actions-menu-trigger-${replyId}`,
        );

        for (const locator of [
          commentLikeBtn,
          commentReplyBtn,
          commentMenuTrigger,
          replyLikeBtn,
          replyReplyBtn,
          replyMenuTrigger,
        ]) {
          const box = await locator.boundingBox();
          expect(box).not.toBeNull();
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(32);
        }

        const triggerBox = await replyMenuTrigger.boundingBox();
        expect(triggerBox?.width ?? 0).toBeGreaterThanOrEqual(32);

        // 校验作者昵称未被过度挤压（具备可读宽度）
        const commentAuthorLink = commentEl
          .getByRole('link', { name: author.nickname, exact: true })
          .first();
        const authorLinkBox = await commentAuthorLink.boundingBox();
        expect(authorLinkBox).not.toBeNull();
        expect(authorLinkBox?.width ?? 0).toBeGreaterThanOrEqual(80);

        // 校验底部互动栏在正文下方
        const commentBodyBox = await commentEl
          .getByText('这是一条一级评论，正文下方应呈现独立底部互动栏')
          .boundingBox();
        const commentBarBox = await commentActionBar.boundingBox();
        expect(commentBodyBox).not.toBeNull();
        expect(commentBarBox).not.toBeNull();
        if (commentBodyBox && commentBarBox) {
          expect(commentBarBox.y).toBeGreaterThanOrEqual(
            commentBodyBox.y + commentBodyBox.height - 2,
          );
        }

        // 点赞一级评论与二级回复
        await commentLikeBtn.click();
        await expect(commentLikeBtn).toHaveAttribute('aria-pressed', 'true');
        await expect(commentLikeBtn).toContainText('1');

        await replyLikeBtn.click();
        await expect(replyLikeBtn).toHaveAttribute('aria-pressed', 'true');
        await expect(replyLikeBtn).toContainText('1');

        if (captureScreenshots) {
          await commentEl.scrollIntoViewIfNeeded();
          await authorPage.screenshot({
            path: '/tmp/comment-action-bar-mobile-375.png',
            fullPage: false,
          });
        }

        // 关闭态不渲染弹出层 DOM
        await expect(
          authorPage.getByTestId(`reply-actions-menu-${replyId}`),
        ).toHaveCount(0);

        // 3. 打开二级回复溢出菜单，校验无障碍属性、分隔线、项高度 >= 36px 与右边界防溢出
        await expect(replyMenuTrigger).toHaveAttribute('aria-haspopup', 'menu');
        await expect(replyMenuTrigger).toHaveAttribute(
          'aria-expanded',
          'false',
        );
        await replyMenuTrigger.click();
        await expect(replyMenuTrigger).toHaveAttribute('aria-expanded', 'true');

        const replyMenu = authorPage.getByTestId(
          `reply-actions-menu-${replyId}`,
        );
        await expect(replyMenu).toBeVisible();
        await expect(replyMenu.getByRole('separator')).toHaveCount(1);

        const menuBox = await replyMenu.boundingBox();
        expect(menuBox).not.toBeNull();
        if (menuBox) {
          expect(menuBox.x).toBeGreaterThanOrEqual(0);
          expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(375);
        }

        for (const itemTestId of [
          `edit-reply-btn-${replyId}`,
          `hide-reply-btn-${replyId}`,
          `delete-reply-btn-${replyId}`,
        ]) {
          const itemBox = await authorPage
            .getByTestId(itemTestId)
            .boundingBox();
          expect(itemBox).not.toBeNull();
          expect(itemBox?.height ?? 0).toBeGreaterThanOrEqual(36);
        }

        if (captureScreenshots) {
          await authorPage.screenshot({
            path: '/tmp/comment-action-menu-open-mobile-375.png',
            fullPage: false,
          });
        }

        // Escape 关闭菜单并恢复焦点
        await authorPage.keyboard.press('Escape');
        await expect(replyMenu).toHaveCount(0);
        await expect(replyMenuTrigger).toHaveAttribute(
          'aria-expanded',
          'false',
        );

        // 再次打开后点击外部区域关闭菜单
        await replyMenuTrigger.click();
        await expect(replyMenu).toBeVisible();
        await commentEl
          .getByText('这是一条一级评论，正文下方应呈现独立底部互动栏')
          .click();
        await expect(replyMenu).toHaveCount(0);

        // 4. 菜单内触发隐藏与已隐藏态直接可见的「取消隐藏」按钮
        await commentMenuTrigger.click();
        await authorPage.getByTestId(`hide-comment-btn-${commentId}`).click();
        await expect(
          authorPage.getByTestId('hidden-comments-toggle'),
        ).toBeVisible();
        await authorPage.getByTestId('hidden-comments-toggle').click();
        const unhideBtn = authorPage.getByTestId(
          `unhide-comment-btn-${commentId}`,
        );
        await expect(unhideBtn).toBeVisible();
        await unhideBtn.click();
        await expect(commentEl).toBeVisible();

        // 5. 读者视角验证菜单内「举报」触发举报弹窗
        const readerPage = await readerCtx.newPage();
        await readerPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(readerPage.locator(`#comment-${commentId}`)).toBeVisible({
          timeout: 15_000,
        });
        await readerPage
          .getByTestId(`comment-actions-menu-trigger-${commentId}`)
          .click();
        await readerPage.getByTestId(`report-comment-btn-${commentId}`).click();
        await expect(
          readerPage.getByRole('dialog', { name: /举报/ }),
        ).toBeVisible();
      } finally {
        await Promise.all([authorCtx.close(), readerCtx.close()]);
      }
    });
  });
