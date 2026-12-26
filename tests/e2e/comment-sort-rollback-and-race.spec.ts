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
  .serial('评论排序失败回滚、分页一致性、竞态防护与游客引导 E2E', () => {
    test('排序失败回滚与顶部重试、原排序继续加载更多返回 200、并发切换丢弃旧分页、游客点击关注优先弹出登录引导', async ({
      browser,
    }) => {
      const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

      const userCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });
      const guestCtx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        userAgent: DESKTOP_CHROME_UA,
      });

      try {
        await loginViaApi(
          userCtx.request,
          makeEmail('csr-author'),
          '排序测试用户',
        );

        // Publish a post with 31 comments (COMMENT_PAGE_SIZE = 30 -> 2 pages)
        const postRes = await userCtx.request.post('/api/posts', {
          data: {
            content: '评论排序失败回滚与并发分页测试主帖 #测试',
          },
        });
        expect(postRes.status()).toBe(201);
        const postId: string = (await postRes.json()).post.id;

        const commentIds: string[] = [];
        for (let i = 1; i <= 31; i += 1) {
          const res = await userCtx.request.post(
            `/api/posts/${encodeURIComponent(postId)}/comments`,
            {
              data: { content: `第 ${String(i).padStart(2, '0')} 条测试评论` },
            },
          );
          expect(res.status()).toBe(201);
          commentIds.push((await res.json()).comment.id);
        }
        const firstCommentId = commentIds[0];
        const lastCommentId = commentIds[commentIds.length - 1];

        // -------------------------------------------------------------------
        // 1. Sort switch failure -> rollback, no preference sync, top error
        //    banner with retry & dismiss, and load-more still works with 200
        // -------------------------------------------------------------------
        const page = await userCtx.newPage();
        let preferenceUpdateCount = 0;
        let failNewestCount = 2; // Fail first 2 newest switches (test direct re-click + retry button)
        const loadMoreRequests: Array<{ sort: string | null; status: number }> =
          [];

        await page.route(
          '**/api/users/me/comment-preferences',
          async (route) => {
            preferenceUpdateCount += 1;
            await route.continue();
          },
        );

        await page.route(
          `**/api/posts/${encodeURIComponent(postId)}/comments*`,
          async (route) => {
            const url = new URL(route.request().url());
            const sort = url.searchParams.get('sort');
            const cursor = url.searchParams.get('cursor');

            if (!cursor && sort === 'newest' && failNewestCount > 0) {
              failNewestCount -= 1;
              await route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: JSON.stringify({ error: '模拟评论排序服务暂不可用' }),
              });
              return;
            }

            const response = await route.fetch();
            if (cursor) {
              loadMoreRequests.push({ sort, status: response.status() });
            }
            await route.fulfill({ response });
          },
        );

        await page.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });

        await expect(page.getByTestId('comment-sort-oldest')).toHaveAttribute(
          'aria-pressed',
          'true',
          { timeout: 15_000 },
        );
        await expect(page.locator(`#comment-${firstCommentId}`)).toBeVisible();
        await expect(page.locator(`#comment-${lastCommentId}`)).toHaveCount(0);
        await expect(
          page.getByTestId('load-more-comments-button'),
        ).toBeVisible();

        // Click 'newest' -> simulated 503 failure
        await page.getByTestId('comment-sort-newest').click();

        // Highlight stays on 'oldest', top error banner with retry appears, preferences not updated
        await expect(page.getByTestId('comment-sort-error')).toBeVisible();
        await expect(page.getByTestId('comment-sort-error')).toContainText(
          '模拟评论排序服务暂不可用',
        );
        await expect(
          page.getByTestId('comment-sort-retry-button'),
        ).toBeVisible();
        await expect(page.getByTestId('comment-sort-oldest')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(page.getByTestId('comment-sort-newest')).toHaveAttribute(
          'aria-pressed',
          'false',
        );
        expect(preferenceUpdateCount).toBe(0);

        if (captureScreenshots) {
          await page
            .getByTestId('comment-sort-selector')
            .scrollIntoViewIfNeeded();
          await page.screenshot({
            path: '/tmp/comment-sort-error-banner.png',
            fullPage: false,
          });
        }

        // Load more comments after failed sort switch -> uses committed 'oldest' + old cursor -> HTTP 200
        await page.getByTestId('load-more-comments-button').click();
        await expect(page.locator(`#comment-${lastCommentId}`)).toBeVisible();
        expect(loadMoreRequests.length).toBe(1);
        expect(loadMoreRequests[0]).toEqual({ sort: 'oldest', status: 200 });

        // Dismiss error banner -> disappears
        await page.getByRole('button', { name: '关闭排序错误提示' }).click();
        await expect(page.getByTestId('comment-sort-error')).toHaveCount(0);

        // Clicking 'newest' capsule directly again is NOT deadlocked (2nd attempt also fails)
        await page.getByTestId('comment-sort-newest').click();
        await expect(page.getByTestId('comment-sort-error')).toBeVisible();
        expect(preferenceUpdateCount).toBe(0);

        // Click top '重试' button -> 3rd attempt succeeds, updates sort, clears error, syncs preference
        await page.getByTestId('comment-sort-retry-button').click();
        await expect(page.getByTestId('comment-sort-newest')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(page.getByTestId('comment-sort-error')).toHaveCount(0);
        await expect.poll(() => preferenceUpdateCount).toBe(1);

        // -------------------------------------------------------------------
        // 2. Concurrent load-more + sort switch: stale pagination response
        //    must be discarded and load-more button disabled while switching
        // -------------------------------------------------------------------
        // Reset back to oldest first
        await page.getByTestId('comment-sort-oldest').click();
        await expect(page.getByTestId('comment-sort-oldest')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(page.locator(`#comment-${lastCommentId}`)).toHaveCount(0);
        await expect(
          page.getByTestId('load-more-comments-button'),
        ).toBeVisible();

        await page.unroute(
          `**/api/posts/${encodeURIComponent(postId)}/comments*`,
        );

        let releaseStaleLoadMore!: () => void;
        let staleLoadMoreStarted!: () => void;
        const staleLoadMoreGate = new Promise<void>((resolve) => {
          releaseStaleLoadMore = resolve;
        });
        const staleLoadMoreSeen = new Promise<void>((resolve) => {
          staleLoadMoreStarted = resolve;
        });

        let releaseNewestSort!: () => void;
        let newestSortStarted!: () => void;
        const newestSortGate = new Promise<void>((resolve) => {
          releaseNewestSort = resolve;
        });
        const newestSortSeen = new Promise<void>((resolve) => {
          newestSortStarted = resolve;
        });

        await page.route(
          `**/api/posts/${encodeURIComponent(postId)}/comments*`,
          async (route) => {
            const url = new URL(route.request().url());
            const sort = url.searchParams.get('sort');
            const cursor = url.searchParams.get('cursor');

            if (cursor && sort === 'oldest') {
              const response = await route.fetch();
              staleLoadMoreStarted();
              await staleLoadMoreGate;
              await route.fulfill({ response });
              return;
            }

            if (!cursor && sort === 'newest') {
              const response = await route.fetch();
              newestSortStarted();
              await newestSortGate;
              await route.fulfill({ response });
              return;
            }

            await route.continue();
          },
        );

        // Start load-more for 'oldest' and wait until request is in-flight
        await page.getByTestId('load-more-comments-button').click();
        await staleLoadMoreSeen;

        // Immediately switch sort to 'newest' while load-more is in-flight
        await page.getByTestId('comment-sort-newest').click();
        await newestSortSeen;

        // While sort switch is in-flight, load-more button must be disabled
        await expect(
          page.getByTestId('load-more-comments-button'),
        ).toBeDisabled();

        // Let newest sort finish first
        releaseNewestSort();
        await expect(page.getByTestId('comment-sort-newest')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        // Under 'newest', the 31st comment is first and the 1st comment is on page 2 (not rendered yet)
        await expect(page.locator(`#comment-${lastCommentId}`)).toBeVisible();
        await expect(page.locator(`#comment-${firstCommentId}`)).toHaveCount(0);

        // Now release the stale 'oldest' pagination response -> must be ignored!
        releaseStaleLoadMore();
        await page.waitForTimeout(300);
        await expect(page.getByTestId('comment-sort-newest')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        // Stale oldest page 2 must NOT overwrite newest list or break load-more
        await expect(page.locator(`#comment-${firstCommentId}`)).toHaveCount(0);
        await expect(
          page.getByTestId('load-more-comments-button'),
        ).toBeEnabled();

        // -------------------------------------------------------------------
        // 3. Guest clicking '关注优先' triggers login prompt (not disabled)
        // -------------------------------------------------------------------
        const guestPage = await guestCtx.newPage();
        await guestPage.goto(`/posts/${encodeURIComponent(postId)}`, {
          waitUntil: 'domcontentloaded',
        });

        const followingSortBtn = guestPage.getByTestId(
          'comment-sort-following_first',
        );
        await expect(followingSortBtn).toBeVisible({ timeout: 15_000 });
        await expect(followingSortBtn).toBeEnabled();
        await expect(followingSortBtn).toHaveAttribute(
          'title',
          '登录后可使用关注优先排序',
        );

        await followingSortBtn.click();
        await expect(
          guestPage.getByRole('heading', { name: '登录后按关注优先查看评论' }),
        ).toBeVisible();

        if (captureScreenshots) {
          await guestPage.screenshot({
            path: '/tmp/comment-sort-guest-auth-prompt.png',
            fullPage: false,
          });
        }
      } finally {
        await userCtx.close();
        await guestCtx.close();
      }
    });
  });
