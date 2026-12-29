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
  .serial('评论可逆隐藏与多维持久化排序 E2E', () => {
    test('帖子作者可隐藏/取消隐藏顶层评论与二级回复，读者可切换并持久化排序且按需展开已隐藏抽屉', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      // Create Author, FollowedUser, OtherUser, and Reader contexts
      const authorCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const followedCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const otherCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const readerCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });

      try {
        await loginViaApi(
          authorCtx.request,
          makeEmail('chs-author'),
          '发帖作者',
        );
        const followedUser = await loginViaApi(
          followedCtx.request,
          makeEmail('chs-followed'),
          '已关注评论者',
        );
        await loginViaApi(
          otherCtx.request,
          makeEmail('chs-other'),
          '普通评论者',
        );
        await loginViaApi(
          readerCtx.request,
          makeEmail('chs-reader'),
          '普通读者',
        );

        // Reader follows followedUser
        const followRes = await readerCtx.request.post(
          `/api/users/${encodeURIComponent(followedUser.id)}/follow`,
        );
        expect(followRes.status()).toBe(200);

        // Author publishes a post
        const postRes = await authorCtx.request.post('/api/posts', {
          data: {
            content: '测试评论隐藏与排序的讨论主贴 #测试讨论',
          },
        });
        expect(postRes.status()).toBe(201);
        const postJson = await postRes.json();
        const postId: string = postJson.post.id;

        // Comment 1 by followedUser
        const c1Res = await followedCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments`,
          { data: { content: '第一条评论：来自关注用户的深度观点' } },
        );
        expect(c1Res.status()).toBe(201);
        const c1Id: string = (await c1Res.json()).comment.id;

        // Reply under Comment 1 by otherUser
        const r1Res = await otherCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(c1Id)}/replies`,
          { data: { content: '这是一条跑题的二级回复，待作者隐藏' } },
        );
        expect(r1Res.status()).toBe(201);
        const r1Id: string = (await r1Res.json()).reply.id;

        // Comment 2 by otherUser (newer than Comment 1)
        const c2Res = await otherCtx.request.post(
          `/api/posts/${encodeURIComponent(postId)}/comments`,
          { data: { content: '第二条评论：跑题歪楼内容，待作者无损隐藏' } },
        );
        expect(c2Res.status()).toBe(201);
        const c2Id: string = (await c2Res.json()).comment.id;

        // 1. Author visits PostDetailView
        const authorPage = await authorCtx.newPage();
        await authorPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });

        await expect(
          authorPage.getByTestId('comment-sort-selector'),
        ).toBeVisible({ timeout: 15_000 });
        await expect(authorPage.locator(`#comment-${c1Id}`)).toBeVisible();
        await expect(authorPage.locator(`#comment-${c2Id}`)).toBeVisible();

        // Switch sort to 'newest' and verify persistence across reload
        await authorPage.getByTestId('comment-sort-newest').click();
        await expect(
          authorPage.getByTestId('comment-sort-newest'),
        ).toHaveAttribute('aria-pressed', 'true');

        await authorPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          authorPage.getByTestId('comment-sort-newest'),
        ).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });

        // Hide top-level comment c2
        await authorPage
          .getByTestId(`comment-actions-menu-trigger-${c2Id}`)
          .click();
        await authorPage.getByTestId(`hide-comment-btn-${c2Id}`).click();
        await expect(authorPage.locator(`#comment-${c2Id}`)).toHaveCount(0);
        await expect(
          authorPage.getByTestId('hidden-comments-drawer'),
        ).toBeVisible();
        await expect(
          authorPage.getByTestId('hidden-comments-toggle'),
        ).toContainText('已隐藏的回复 (1)');

        // Hide secondary reply r1 under c1
        await authorPage
          .getByTestId(`reply-actions-menu-trigger-${r1Id}`)
          .click();
        await authorPage.getByTestId(`hide-reply-btn-${r1Id}`).click();
        await expect(
          authorPage.getByTestId(`toggle-hidden-replies-${c1Id}`),
        ).toBeVisible();

        // Expand hidden reply toggle and bottom hidden comments drawer
        await authorPage.getByTestId(`toggle-hidden-replies-${c1Id}`).click();
        await expect(
          authorPage.getByTestId(`hidden-reply-item-${r1Id}`),
        ).toBeVisible();

        await authorPage.getByTestId('hidden-comments-toggle').click();
        await expect(
          authorPage.getByTestId(`hidden-comment-item-${c2Id}`),
        ).toBeVisible();
        await expect(
          authorPage.getByTestId(`hidden-comment-badge-${c2Id}`),
        ).toContainText('作者已隐藏');

        if (captureScreenshots) {
          await authorPage
            .getByTestId('comment-sort-selector')
            .scrollIntoViewIfNeeded();
          await authorPage.screenshot({
            path: '/tmp/comment-hide-and-sort-author.png',
            fullPage: false,
          });
        }

        // Unhide c2 from drawer -> returns to main list and drawer disappears
        await authorPage.getByTestId(`unhide-comment-btn-${c2Id}`).click();
        await expect(authorPage.locator(`#comment-${c2Id}`)).toBeVisible();
        await expect(
          authorPage.getByTestId('hidden-comments-drawer'),
        ).toHaveCount(0);

        // 2. Reader visits PostDetailView, switches to 'following_first', and verifies persistence
        const readerPage = await readerCtx.newPage();
        await readerPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          readerPage.getByTestId('comment-sort-following_first'),
        ).toBeVisible({ timeout: 15_000 });
        // Reader should NOT see hide button even when opening overflow menu
        await readerPage
          .getByTestId(`comment-actions-menu-trigger-${c1Id}`)
          .click();
        await expect(
          readerPage.getByTestId(`hide-comment-btn-${c1Id}`),
        ).toHaveCount(0);
        await readerPage.keyboard.press('Escape');

        await readerPage.getByTestId('comment-sort-following_first').click();
        await expect(
          readerPage.getByTestId('comment-sort-following_first'),
        ).toHaveAttribute('aria-pressed', 'true');

        await readerPage.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          readerPage.getByTestId('comment-sort-following_first'),
        ).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
      } finally {
        await authorCtx.close();
        await followedCtx.close();
        await otherCtx.close();
        await readerCtx.close();
      }
    });
  });
