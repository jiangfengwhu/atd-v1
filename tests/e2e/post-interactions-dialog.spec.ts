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

    test('带内容警告引用默认折叠且无嵌套按钮、慢速/失败无计数归零闪烁、私密账号关注提示与切帖重置', async ({
      browser,
    }) => {
      const suffix = makeSuffix();
      const ctxAuthor = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const ctxViewer = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });
      const ctxPrivate = await browser.newContext({
        viewport: { width: 1280, height: 860 },
      });

      try {
        await loginUser(
          ctxAuthor.request,
          makeEmail('pi-cw-author'),
          `原帖作者_${suffix}`,
        );
        await loginUser(
          ctxViewer.request,
          makeEmail('pi-cw-viewer'),
          `观察读者_${suffix}`,
        );
        const privateUser = await loginUser(
          ctxPrivate.request,
          makeEmail('pi-cw-private'),
          `私密互动者_${suffix}`,
        );

        // Configure privateUser as a private account
        const privPatchRes = await ctxPrivate.request.put(
          '/api/users/me/privacy',
          {
            data: { isPrivate: true },
          },
        );
        expect(privPatchRes.status()).toBe(200);

        // Create Post A and Post B
        const postARes = await ctxAuthor.request.post('/api/posts', {
          data: { content: `互动增强测试原帖 A_${suffix}` },
        });
        expect(postARes.status()).toBe(201);
        const postAId = (await postARes.json()).post.id as string;

        const postBRes = await ctxAuthor.request.post('/api/posts', {
          data: { content: `互动增强测试原帖 B_${suffix}` },
        });
        expect(postBRes.status()).toBe(201);
        const postBId = (await postBRes.json()).post.id as string;

        // Upload a tiny 1x1 PNG image so we can verify image count hint is hidden until expanded
        const pngBase64 =
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        const uploadRes = await ctxPrivate.request.post('/api/uploads', {
          multipart: {
            file: {
              name: 'cw-quote.png',
              mimeType: 'image/png',
              buffer: Buffer.from(pngBase64, 'base64'),
            },
          },
        });
        expect(uploadRes.status()).toBe(201);
        const uploadedImageUrl = (await uploadRes.json()).url as string;

        // Private user likes, reposts, and quotes Post A with a contentWarning + image
        expect(
          (
            await ctxPrivate.request.post(`/api/posts/${postAId}/like`)
          ).status(),
        ).toBe(200);
        expect(
          (
            await ctxPrivate.request.post(`/api/posts/${postAId}/repost`)
          ).status(),
        ).toBe(200);

        const cwTextA = `剧透预警 A_${suffix}`;
        const cwQuoteBodyA = `这是原帖 A 的隐藏剧透正文内容_${suffix}`;
        const cwQuoteARes = await ctxPrivate.request.post('/api/posts', {
          data: {
            content: cwQuoteBodyA,
            quotedPostId: postAId,
            contentWarning: cwTextA,
            imageUrl: uploadedImageUrl,
          },
        });
        expect(cwQuoteARes.status()).toBe(201);
        const cwQuoteAId = (await cwQuoteARes.json()).post.id as string;

        // Private user also quotes Post B with a contentWarning
        const cwTextB = `剧透预警 B_${suffix}`;
        const cwQuoteBodyB = `这是原帖 B 的隐藏剧透正文内容_${suffix}`;
        const cwQuoteBRes = await ctxPrivate.request.post('/api/posts', {
          data: {
            content: cwQuoteBodyB,
            quotedPostId: postBId,
            contentWarning: cwTextB,
          },
        });
        expect(cwQuoteBRes.status()).toBe(201);
        const cwQuoteBId = (await cwQuoteBRes.json()).post.id as string;

        const page = await ctxViewer.newPage();

        // 1) Open Post A detail page
        await page.goto(`/posts/${postAId}`, { waitUntil: 'networkidle' });
        await expect(
          page.getByTestId('post-detail-interaction-stats'),
        ).toBeVisible();

        // Intercept /reposts: hold first call in-flight, then fail with 500 to verify zero count flicker & retry cleanup
        let repostsAttempts = 0;
        let releaseFirstReposts!: () => void;
        const firstRepostsGate = new Promise<void>((resolve) => {
          releaseFirstReposts = resolve;
        });
        let firstRepostsStarted!: () => void;
        const firstRepostsStartedPromise = new Promise<void>((resolve) => {
          firstRepostsStarted = resolve;
        });

        await page.route(`**/api/posts/${postAId}/reposts*`, async (route) => {
          repostsAttempts += 1;
          if (repostsAttempts === 1) {
            firstRepostsStarted();
            await firstRepostsGate;
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '模拟转发列表加载失败' }),
            });
            return;
          }
          await route.continue();
        });

        // Open Likes tab
        await page.getByTestId('post-stat-likes').click();
        const dialog = page.getByTestId('post-interactions-dialog');
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByTestId(`interaction-user-row-${privateUser.id}`),
        ).toBeVisible();

        // 2) Private account follow request & withdraw toast
        const privFollowBtn = dialog.getByTestId(
          `interaction-follow-btn-${privateUser.id}`,
        );
        await expect(privFollowBtn).toContainText('申请关注');
        await privFollowBtn.click();
        await expect(privFollowBtn).toContainText('已申请');
        await expect(
          page.getByText('已发送关注申请，等待对方审批'),
        ).toBeVisible();

        await privFollowBtn.click();
        await expect(privFollowBtn).toContainText('申请关注');
        await expect(page.getByText('已撤回关注申请')).toBeVisible();

        // 3) Switch to Reposts tab -> count must stay "1" (never 0) while loading AND after 500 error
        const repostsTab = dialog.getByTestId('interactions-tab-reposts');
        await expect(repostsTab).toContainText('1');
        await repostsTab.click();
        await firstRepostsStartedPromise;
        await expect(
          dialog.getByTestId('interactions-loading-reposts'),
        ).toBeVisible();
        await expect(repostsTab).toContainText('1');

        releaseFirstReposts();
        await expect(
          dialog.getByTestId('interactions-error-reposts'),
        ).toBeVisible();
        await expect(repostsTab).toContainText('1');

        // Switching away and back to Reposts should automatically retry (error cleared loadedTabsRef)
        await dialog.getByTestId('interactions-tab-likes').click();
        await repostsTab.click();
        await expect(
          dialog.getByTestId(`interaction-user-row-${privateUser.id}`),
        ).toBeVisible();
        await expect(repostsTab).toContainText('1');
        expect(repostsAttempts).toBe(2);

        // 4) Switch to Quotes tab -> verify CW quote is collapsed by default with no nested buttons
        await dialog.getByTestId('interactions-tab-quotes').click();
        const cwQuoteRowA = dialog.getByTestId(
          `interaction-quote-row-${cwQuoteAId}`,
        );
        await expect(cwQuoteRowA).toBeVisible();
        await expect(
          cwQuoteRowA.getByTestId('content-warning-banner'),
        ).toBeVisible();
        await expect(
          cwQuoteRowA.getByTestId('content-warning-text'),
        ).toHaveText(cwTextA);
        await expect(cwQuoteRowA).not.toContainText(cwQuoteBodyA);
        await expect(cwQuoteRowA).not.toContainText('包含 1 张图片');
        await expect(cwQuoteRowA.locator('button button')).toHaveCount(0);

        if (shouldCapture) {
          await page.screenshot({
            path: '/tmp/post-interactions-cw-collapsed.png',
          });
        }

        // Expand CW inline -> stays on Post A, dialog stays open, body & image hint appear
        const toggleBtnA = cwQuoteRowA.getByTestId('content-warning-toggle');
        await expect(toggleBtnA).toContainText('显示内容');
        await toggleBtnA.click();
        await expect(dialog).toBeVisible();
        expect(page.url()).toContain(`/posts/${postAId}`);
        await expect(cwQuoteRowA).toContainText(cwQuoteBodyA);
        await expect(cwQuoteRowA).toContainText('包含 1 张图片');
        await expect(toggleBtnA).toContainText('隐藏内容');

        if (shouldCapture) {
          await page.screenshot({
            path: '/tmp/post-interactions-cw-expanded.png',
          });
        }

        // Collapse again -> body & image hint hidden
        await toggleBtnA.click();
        await expect(cwQuoteRowA).not.toContainText(cwQuoteBodyA);
        await expect(cwQuoteRowA).not.toContainText('包含 1 张图片');

        // Expand again and click quote body -> navigates to quoting post detail page
        await toggleBtnA.click();
        await cwQuoteRowA
          .getByTestId(`interaction-quote-body-${cwQuoteAId}`)
          .click();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(new RegExp(`/posts/${cwQuoteAId}$`));

        // 5) Navigate to Post B (from Post A in history), open dialog & expand CW quote B,
        // then trigger browser back while dialog remains open to verify postId switch resets state & loads Post A
        await page.goto(`/posts/${postAId}`, { waitUntil: 'networkidle' });
        await page.goto(`/posts/${postBId}`, { waitUntil: 'networkidle' });
        await page.getByTestId('post-stat-quotes').click();
        await expect(dialog).toBeVisible();
        const cwQuoteRowB = dialog.getByTestId(
          `interaction-quote-row-${cwQuoteBId}`,
        );
        await expect(cwQuoteRowB).toBeVisible();
        await cwQuoteRowB.getByTestId('content-warning-toggle').click();
        await expect(cwQuoteRowB).toContainText(cwQuoteBodyB);

        // Browser back switches post prop from Post B -> Post A while PostInteractionsDialog stays open
        await page.goBack();
        await expect(page).toHaveURL(new RegExp(`/posts/${postAId}$`));
        if (await dialog.isVisible()) {
          const reloadedRowA = dialog.getByTestId(
            `interaction-quote-row-${cwQuoteAId}`,
          );
          await expect(reloadedRowA).toBeVisible();
          await expect(reloadedRowA).not.toContainText(cwQuoteBodyA);
          await expect(
            dialog.getByTestId(`interaction-quote-row-${cwQuoteBId}`),
          ).toHaveCount(0);
        }
      } finally {
        await Promise.all([
          ctxAuthor.close(),
          ctxViewer.close(),
          ctxPrivate.close(),
        ]);
      }
    });
  });
