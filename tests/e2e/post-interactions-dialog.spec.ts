import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

function makeSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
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
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe
  .serial('帖子详情页互动统计行与三标签互动明细弹窗', () => {
    test('读者按需懒加载三标签、快捷关注持久化、关闭不丢失评论，原帖作者一键解除与恢复引用', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const ctxReader = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const ctxInteractor = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        await loginUser(
          ctxAuthor.request,
          makeEmail('pi-author'),
          `作者_${suffix}`,
        );
        await loginUser(
          ctxReader.request,
          makeEmail('pi-reader'),
          `读者_${suffix}`,
        );
        const interactor = await loginUser(
          ctxInteractor.request,
          makeEmail('pi-interactor'),
          `互动用户_${suffix}`,
        );

        // 1) Author creates original post
        const createPostRes = await ctxAuthor.request.post('/api/posts', {
          data: {
            content: `互动明细弹窗测试原帖：验证点赞、转发与引用三标签展示 #互动测试_${suffix}`,
          },
        });
        expect(createPostRes.status()).toBe(201);
        const originalPost = (await createPostRes.json()).post;
        const postId = originalPost.id as string;

        // 2) Reader adds a comment so we can verify dialog close preserves comments
        const commentContent = `这是一条用来验证关闭弹窗不丢失的评论_${suffix}`;
        const commentRes = await ctxReader.request.post(
          `/api/posts/${postId}/comments`,
          {
            data: { content: commentContent },
          },
        );
        expect(commentRes.status()).toBe(201);

        // 3) Interactor likes, reposts, and quotes the post
        const likeRes = await ctxInteractor.request.post(
          `/api/posts/${postId}/like`,
        );
        expect(likeRes.status()).toBe(200);

        const repostRes = await ctxInteractor.request.post(
          `/api/posts/${postId}/repost`,
        );
        expect(repostRes.status()).toBe(200);

        const quoteContent = `这是引用原帖的二次讨论内容_${suffix}`;
        const quoteRes = await ctxInteractor.request.post('/api/posts', {
          data: {
            content: quoteContent,
            quotedPostId: postId,
          },
        });
        expect(quoteRes.status()).toBe(201);
        const quotingPostId = (await quoteRes.json()).post.id as string;

        // 4) Reader opens post detail page and verifies lazy loading + follow toggle
        const readerPage = await ctxReader.newPage();
        const requestedEndpoints: string[] = [];
        readerPage.on('request', (req) => {
          const url = req.url();
          if (url.includes(`/api/posts/${postId}/likes`)) {
            requestedEndpoints.push('likes');
          } else if (url.includes(`/api/posts/${postId}/reposts`)) {
            requestedEndpoints.push('reposts');
          } else if (url.includes(`/api/posts/${postId}/quotes`)) {
            requestedEndpoints.push('quotes');
          }
        });

        await readerPage.goto(`/posts/${postId}`, { waitUntil: 'networkidle' });
        await expect(
          readerPage.getByTestId('post-detail-interaction-stats'),
        ).toBeVisible();
        await expect(readerPage.getByTestId('post-stat-likes')).toContainText(
          '1',
        );
        await expect(readerPage.getByTestId('post-stat-reposts')).toContainText(
          '1',
        );
        await expect(readerPage.getByTestId('post-stat-quotes')).toContainText(
          '1',
        );
        await expect(readerPage.getByText(commentContent)).toBeVisible();

        // Click likes stat -> only /likes should be fetched
        await readerPage.getByTestId('post-stat-likes').click();
        const dialog = readerPage.getByTestId('post-interactions-dialog');
        await expect(dialog).toBeVisible();
        const interactorRow = dialog.getByTestId(
          `interaction-user-row-${interactor.id}`,
        );
        await expect(interactorRow).toBeVisible();
        expect(requestedEndpoints).toEqual(['likes']);

        // Quick follow toggle in likes tab
        const followBtn = dialog.getByTestId(
          `interaction-follow-btn-${interactor.id}`,
        );
        await expect(followBtn).toContainText('关注');
        await followBtn.click();
        await expect(followBtn).toContainText('已关注');

        // Switch to reposts tab -> lazily fetches /reposts, follow state already synced
        await dialog.getByTestId('interactions-tab-reposts').click();
        await expect(
          dialog.getByTestId(`interaction-user-row-${interactor.id}`),
        ).toBeVisible();
        await expect(
          dialog.getByTestId(`interaction-follow-btn-${interactor.id}`),
        ).toContainText('已关注');
        expect(requestedEndpoints).toEqual(['likes', 'reposts']);

        // Switch to quotes tab -> lazily fetches /quotes; reader does NOT see detach button
        await dialog.getByTestId('interactions-tab-quotes').click();
        const quoteRow = dialog.getByTestId(
          `interaction-quote-row-${quotingPostId}`,
        );
        await expect(quoteRow).toBeVisible();
        await expect(quoteRow).toContainText(quoteContent);
        await expect(
          dialog.getByTestId(`interaction-detach-quote-${quotingPostId}`),
        ).toHaveCount(0);
        expect(requestedEndpoints).toEqual(['likes', 'reposts', 'quotes']);

        // Press Escape to close dialog -> comment list remains intact
        await readerPage.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(readerPage.getByText(commentContent)).toBeVisible();

        // Reload page and confirm follow state persisted
        await readerPage.reload({ waitUntil: 'networkidle' });
        await readerPage.getByTestId('post-stat-likes').click();
        await expect(
          readerPage
            .getByTestId('post-interactions-dialog')
            .getByTestId(`interaction-follow-btn-${interactor.id}`),
        ).toContainText('已关注');

        // 5) Original author opens post detail page and detaches & restores quote
        const authorPage = await ctxAuthor.newPage();
        await authorPage.goto(`/posts/${postId}`, { waitUntil: 'networkidle' });
        await expect(
          authorPage.getByTestId('post-detail-interaction-stats'),
        ).toBeVisible();

        if (shouldCapture) {
          await authorPage.screenshot({
            path: '/tmp/post-detail-stats-row.png',
          });
        }

        // Open likes tab for screenshot
        await authorPage.getByTestId('post-stat-likes').click();
        const authorDialog = authorPage.getByTestId('post-interactions-dialog');
        await expect(
          authorDialog.getByTestId(`interaction-user-row-${interactor.id}`),
        ).toBeVisible();

        if (shouldCapture) {
          await authorPage.screenshot({
            path: '/tmp/post-interactions-likes-tab.png',
          });
        }

        // Switch to quotes tab -> detach quote -> verify badge & restore button -> restore quote
        await authorDialog.getByTestId('interactions-tab-quotes').click();
        const detachBtn = authorDialog.getByTestId(
          `interaction-detach-quote-${quotingPostId}`,
        );
        await expect(detachBtn).toBeVisible();
        await detachBtn.click();

        await expect(
          authorDialog.getByTestId(
            `interaction-quote-detached-badge-${quotingPostId}`,
          ),
        ).toBeVisible();
        const restoreBtn = authorDialog.getByTestId(
          `interaction-restore-quote-${quotingPostId}`,
        );
        await expect(restoreBtn).toBeVisible();

        if (shouldCapture) {
          await authorPage.screenshot({
            path: '/tmp/post-interactions-quotes-tab.png',
          });
        }

        await restoreBtn.click();
        await expect(
          authorDialog.getByTestId(
            `interaction-quote-detached-badge-${quotingPostId}`,
          ),
        ).toHaveCount(0);
        await expect(
          authorDialog.getByTestId(`interaction-detach-quote-${quotingPostId}`),
        ).toBeVisible();
      } finally {
        await Promise.all([
          ctxAuthor.close(),
          ctxReader.close(),
          ctxInteractor.close(),
        ]);
      }
    });
  });
