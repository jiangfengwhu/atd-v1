import { type APIRequestContext, expect, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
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

test.describe('Standalone Semantic Post Detail Page (/posts/:id)', () => {
  test('AC-1/2/3: direct visit skips full feed fetch, renders semantic <article>/<h1>/breadcrumbs/links, and updates document.title', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Date.now().toString(36);
    const topicTag = `独立路由${suffix}`;
    const authorNick = `路由作者${suffix}`;
    const mainPostTitle = `独立帖子语义化落地页验证 ${suffix}`;
    const relatedPostTitle = `同话题推荐关联帖子 ${suffix}`;

    let mainPostId = '';
    let relatedPostId = '';
    let authorId = '';

    const seedCtx = await browser.newContext();
    try {
      const author = await loginUser(
        seedCtx.request,
        makeEmail('standalone-author'),
        authorNick,
      );
      authorId = author.id;

      const relRes = await seedCtx.request.post('/api/posts', {
        data: {
          content: `${relatedPostTitle}\n用于验证详情页底部相关推荐内链 #${topicTag}`,
        },
      });
      expect(relRes.status()).toBe(201);
      relatedPostId = (await relRes.json()).post.id;

      const mainRes = await seedCtx.request.post('/api/posts', {
        data: {
          content: `${mainPostTitle}\n这是正文第二行，用于验证独立语义化页面、面包屑和动态标题 #${topicTag}`,
        },
      });
      expect(mainRes.status()).toBe(201);
      mainPostId = (await mainRes.json()).post.id;
    } finally {
      await seedCtx.close();
    }

    // Track all /api/posts list requests during direct visit to /posts/:id
    const unfilteredFeedRequests: string[] = [];
    page.on('request', (req) => {
      if (req.method() !== 'GET') return;
      const url = new URL(req.url());
      if (url.pathname === '/api/posts' && !url.searchParams.get('tag')) {
        unfilteredFeedRequests.push(url.toString());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/posts/${mainPostId}`);

    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });

    // No modal dialog backdrop
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Semantic <main> > <article> + unique <h1> + <time datetime>
    const main = page.locator('main');
    const article = main.locator('article').first();
    await expect(article).toBeVisible();
    await expect(main.locator('h1')).toHaveCount(1);
    await expect(article.locator('h1')).toContainText(mainPostTitle);
    const timeEl = article.locator('time[datetime]').first();
    await expect(timeEl).toBeVisible();

    // Dynamic document.title
    await expect
      .poll(() => page.title(), { timeout: 10000 })
      .toContain(`${mainPostTitle} - ${authorNick}`);

    // Breadcrumb nav with standard <a href>
    const breadcrumb = detailView.getByRole('navigation', { name: '面包屑' });
    await expect(breadcrumb).toBeVisible();
    await expect(breadcrumb.locator('a[href="/"]')).toBeVisible();
    await expect(
      breadcrumb.locator(`a[href="/topics/${encodeURIComponent(topicTag)}"]`),
    ).toBeVisible();

    // Author profile link & related post link use standard <a href>
    await expect(
      article
        .locator(`a[href="/users/${encodeURIComponent(authorId)}"]`)
        .first(),
    ).toBeVisible();
    const relatedLink = detailView.locator(
      `a[href="/posts/${encodeURIComponent(relatedPostId)}"]`,
    );
    await expect(relatedLink).toBeVisible({ timeout: 10000 });

    // Reload and verify still zero unfiltered homepage GET /api/posts requests
    await page.reload();
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await expect(article.locator('h1')).toContainText(mainPostTitle);
    expect(
      unfilteredFeedRequests,
      '直接访问或刷新 /posts/:id 不应触发首页全量 GET /api/posts 请求',
    ).toEqual([]);

    // Clicking related post navigates to related post and updates title
    await detailView
      .locator(`a[href="/posts/${encodeURIComponent(relatedPostId)}"]`)
      .click();
    await expect(page).toHaveURL(new RegExp(`/posts/${relatedPostId}$`));
    await expect(page.locator('main article h1')).toContainText(
      relatedPostTitle,
      { timeout: 10000 },
    );

    // Navigating back to feed restores site title
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('post-detail-view')).toHaveCount(0);
    await expect
      .poll(() => page.title(), { timeout: 10000 })
      .not.toContain(relatedPostTitle);

    expect(pageErrors).toEqual([]);
  });

  test('AC-4/5: feed filter preservation, mobile 375px interactions, browser back/forward, and 404 state', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = Date.now().toString(36);
    const filterTag = `筛选保持${suffix}`;
    const user = await loginUser(
      page.request,
      makeEmail('standalone-mobile'),
      `移动验证${suffix}`,
    );

    const postTitle = `移动端单层滚动与筛选保持 ${suffix}`;
    const createRes = await page.request.post('/api/posts', {
      data: {
        content: `${postTitle}\n验证 375px 视口下无弹窗遮罩与双层滚动 #${filterTag}`,
      },
    });
    expect(createRes.status()).toBe(201);
    const postId: string = (await createRes.json()).post.id;

    // 1) Desktop: filter feed by tag & sort=hot, open post, then return preserving filters
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/?tag=${encodeURIComponent(filterTag)}`);
    await expect(page.getByText(postTitle).first()).toBeVisible({
      timeout: 10000,
    });

    // Verify PostCard has semantic <a href="/posts/:id"> and <a href="/users/:id">
    const card = page.locator('main article', { hasText: postTitle }).first();
    await expect(
      card.locator(`a[href="/posts/${encodeURIComponent(postId)}"]`),
    ).toBeVisible();
    await expect(
      card.locator(`a[href="/users/${encodeURIComponent(user.id)}"]`).first(),
    ).toBeVisible();

    const hotFeedPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/posts') &&
        res.url().includes('sort=hot') &&
        res.request().method() === 'GET',
    );
    await page.getByRole('link', { name: '最热' }).click();
    expect((await hotFeedPromise).status()).toBe(200);
    await expect(page.getByRole('link', { name: '最热' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(card).toBeVisible({ timeout: 10000 });

    await card
      .locator(`a[href="/posts/${encodeURIComponent(postId)}"]`)
      .click();
    await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));
    const detailView = page.getByTestId('post-detail-view');
    await expect(detailView).toBeVisible({ timeout: 10000 });

    // Return via back button -> filters preserved
    await detailView.getByRole('button', { name: '返回' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/topics/${encodeURIComponent(filterTag)}\\?sort=hot$`),
    );
    await expect(page.getByRole('link', { name: '最热' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByText('当前筛选：')).toBeVisible();
    await expect(page.getByRole('button', { name: filterTag })).toBeVisible();

    // Browser back/forward: goBack returns to /posts/:id, goBack again returns to feed, goForward returns to /posts/:id
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));
    await expect(detailView).toBeVisible({ timeout: 10000 });
    await page.goBack();
    await expect(page.getByTestId('post-detail-view')).toHaveCount(0);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`/posts/${postId}$`));
    await expect(detailView).toBeVisible({ timeout: 10000 });

    // 2) Mobile 375px: like, bookmark, comment, reply without modal overlay or horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    await detailView.getByRole('button', { name: '点赞' }).click();
    await expect(
      detailView.getByRole('button', { name: '点赞' }),
    ).toContainText('1');

    await detailView.getByRole('button', { name: '收藏' }).click();
    await expect(
      detailView.getByRole('button', { name: '取消收藏' }),
    ).toContainText('1');

    const commentText = `移动端评论测试 ${suffix}`;
    await detailView.getByPlaceholder(/写下你的评论/).fill(commentText);
    await detailView.getByRole('button', { name: '发送' }).click();
    await expect(detailView.getByText(commentText)).toBeVisible({
      timeout: 10000,
    });

    // Nested reply
    await detailView.getByRole('button', { name: '回复' }).first().click();
    const replyText = `移动端嵌套回复 ${suffix}`;
    await detailView.getByPlaceholder(/回复 @/).fill(replyText);
    await detailView.getByRole('button', { name: '发送' }).last().click();
    await expect(detailView.getByText(replyText)).toBeVisible({
      timeout: 10000,
    });

    // Delete post (with confirmation dialog) returns to feed
    await detailView.getByRole('button', { name: '删除' }).click();
    const confirmDeleteDialog = page.getByTestId('delete-post-confirm-dialog');
    await expect(confirmDeleteDialog).toBeVisible();
    await confirmDeleteDialog.getByRole('button', { name: '确认删除' }).click();
    await expect(confirmDeleteDialog).toBeHidden();
    await expect(page).toHaveURL(
      new RegExp(`/topics/${encodeURIComponent(filterTag)}\\?sort=hot$`),
    );
    await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

    // 3) Non-existent post shows standalone error state with <a href="/">
    await page.goto(`/posts/non-existent-${suffix}`);
    const errorBox = page.getByTestId('post-detail-error');
    await expect(errorBox).toBeVisible({ timeout: 10000 });
    await expect(errorBox.locator('a[href="/"]')).toBeVisible();
    await errorBox.locator('a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);

    expect(pageErrors).toEqual([]);
  });
});
