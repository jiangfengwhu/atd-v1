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

test.describe
  .serial('Feed URL sync (q & sort=following) and scroll snapshot restoration', () => {
    test('1. Search keyword q syncs to URL, survives reload, clears cleanly, and stays out of SEO links/canonical', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);
      const keyword = `量子路由${suffix}`;
      const otherKeyword = `无关内容${suffix}`;

      await loginUser(
        page.request,
        makeEmail('search-url'),
        `搜索用户${suffix}`,
      );

      const res1 = await page.request.post('/api/posts', {
        data: {
          content: `验证搜索参数写入地址栏 ${keyword} 的完整链路`,
        },
      });
      expect(res1.status()).toBe(201);

      const res2 = await page.request.post('/api/posts', {
        data: {
          content: `这是一条不应该匹配搜索词的动态 ${otherKeyword}`,
        },
      });
      expect(res2.status()).toBe(201);

      await page.goto('/');
      await expect(
        page.getByText(`验证搜索参数写入地址栏 ${keyword} 的完整链路`),
      ).toBeVisible({ timeout: 15_000 });

      const searchInput = page
        .locator('aside[aria-label="发现导航"] input[placeholder*="搜索"]')
        .first();
      await searchInput.fill(keyword);
      await searchInput.press('Enter');

      const encodedKeyword = encodeURIComponent(keyword);
      await expect(page).toHaveURL(new RegExp(`\\?q=${encodedKeyword}$`));
      await expect(
        page.getByText(`验证搜索参数写入地址栏 ${keyword} 的完整链路`),
      ).toBeVisible();
      await expect(
        page.getByText(`这是一条不应该匹配搜索词的动态 ${otherKeyword}`),
      ).toHaveCount(0);

      // Canonical and <a> links must NOT leak q
      const canonicalHref = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonicalHref).not.toContain('q=');
      expect(await page.locator('a[href*="q="]').count()).toBe(0);

      await page.screenshot({ path: '/tmp/feed-search-url-sync.png' });

      // Reload page -> search input & filtered feed persist
      await page.reload();
      await expect(page).toHaveURL(new RegExp(`\\?q=${encodedKeyword}$`));
      await expect(searchInput).toHaveValue(keyword);
      await expect(
        page.getByText(`验证搜索参数写入地址栏 ${keyword} 的完整链路`),
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByText(`这是一条不应该匹配搜索词的动态 ${otherKeyword}`),
      ).toHaveCount(0);

      // Clear search -> removes q from URL and restores full feed
      await page
        .locator('aside[aria-label="发现导航"] button[aria-label="清除搜索"]')
        .click();
      await expect(page).toHaveURL(/\/$/);
      await expect(searchInput).toHaveValue('');
      await expect(
        page.getByText(`这是一条不应该匹配搜索词的动态 ${otherKeyword}`),
      ).toBeVisible({ timeout: 15_000 });

      expect(pageErrors).toEqual([]);
    });

    test('2. sort=following syncs to URL, survives post detail back & reload, without leaking into <a> or canonical', async ({
      page,
      browser,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);

      const authorCtx = await browser.newContext();
      let authorId = '';
      let followedPostId = '';
      const followedContent = `被关注作者的专属更新-${suffix}`;
      try {
        const author = await loginUser(
          authorCtx.request,
          makeEmail('followed-author'),
          `关注对象${suffix}`,
        );
        authorId = author.id;
        const postRes = await authorCtx.request.post('/api/posts', {
          data: { content: followedContent },
        });
        expect(postRes.status()).toBe(201);
        followedPostId = (await postRes.json()).post.id as string;
      } finally {
        await authorCtx.close();
      }

      await loginUser(
        page.request,
        makeEmail('follower-viewer'),
        `关注观众${suffix}`,
      );
      const followRes = await page.request.post(
        `/api/users/${encodeURIComponent(authorId)}/follow`,
      );
      expect(followRes.status()).toBe(200);

      await page.goto('/');
      const sortBar = page.getByTestId('feed-sort-bar');
      const followingBtn = sortBar.getByRole('button', { name: '我的关注' });
      await followingBtn.click();

      await expect(page).toHaveURL(/\/\?sort=following$/);
      await expect(followingBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(followedContent)).toBeVisible({
        timeout: 15_000,
      });

      // Guardrails: zero crawlable <a href> with sort=following and clean canonical
      expect(await page.locator('a[href*="sort=following"]').count()).toBe(0);
      const canonicalHref = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonicalHref).toMatch(/\/$/);
      expect(canonicalHref).not.toContain('sort=following');

      await page.screenshot({ path: '/tmp/feed-following-url-sync.png' });

      // Open post detail, then browser back -> stays on sort=following
      const card = page
        .locator('article')
        .filter({ hasText: followedContent })
        .first();
      await card
        .locator(`a[href="/posts/${encodeURIComponent(followedPostId)}"]`)
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/posts/${encodeURIComponent(followedPostId)}$`),
      );
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      await page.goBack();
      await expect(page).toHaveURL(/\/\?sort=following$/);
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);
      await expect(followingBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(followedContent)).toBeVisible();

      // Reload -> stays on sort=following
      await page.reload();
      await expect(page).toHaveURL(/\/\?sort=following$/);
      await expect(followingBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText(followedContent)).toBeVisible({
        timeout: 15_000,
      });
      expect(await page.locator('a[href*="sort=following"]').count()).toBe(0);

      expect(pageErrors).toEqual([]);
    });

    test('3. Desktop feed restores scroll position on in-app back & browser back without refetching feed, and resets on filter change', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);
      const tag = `滚动保活${suffix}`;

      await loginUser(
        page.request,
        makeEmail('scroll-desktop'),
        `桌面滚动${suffix}`,
      );

      const postIds: string[] = [];
      for (let i = 1; i <= 18; i += 1) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `桌面滚动测试帖子-${suffix}-${String(i).padStart(2, '0')} #${tag}\n\n这是一段用于撑开卡片高度的正文内容，确保列表高度远超一屏，从而验证主信息流保活与滚动快照恢复机制。`,
            tags: [tag],
          },
        });
        expect(res.status()).toBe(201);
        postIds.push((await res.json()).post.id as string);
      }

      await page.goto(`/topics/${encodeURIComponent(tag)}`);
      await expect(page.getByText(`桌面滚动测试帖子-${suffix}-18`)).toBeVisible(
        { timeout: 15_000 },
      );

      // Scroll to a mid-feed post well past one viewport height (> 800px)
      const targetPostId = postIds[7];
      const targetLink = page
        .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
        .first();
      await targetLink.scrollIntoViewIfNeeded();
      const beforeScrollTop = await page.evaluate(
        () => document.querySelector('main')?.scrollTop ?? 0,
      );
      expect(beforeScrollTop).toBeGreaterThan(800);

      // Track any unexpected main feed list requests (limit=36) during detail open/close
      let feedFetchCount = 0;
      const onRequest = (req: { url: () => string; method: () => string }) => {
        const url = new URL(req.url());
        if (
          req.method() === 'GET' &&
          url.pathname === '/api/posts' &&
          url.searchParams.get('limit') === '36'
        ) {
          feedFetchCount += 1;
        }
      };
      page.on('request', onRequest);

      await targetLink.click();
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      // Return via in-app back button -> restores scrollTop without refetching
      await page
        .getByTestId('post-detail-view')
        .getByRole('button', { name: '返回' })
        .click();
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      await expect
        .poll(
          () =>
            page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0),
          { timeout: 5_000 },
        )
        .toBeGreaterThan(beforeScrollTop - 30);

      const afterInAppBackTop = await page.evaluate(
        () => document.querySelector('main')?.scrollTop ?? 0,
      );
      expect(Math.abs(afterInAppBackTop - beforeScrollTop)).toBeLessThanOrEqual(
        30,
      );
      expect(feedFetchCount).toBe(0);

      // Open detail again, then return via browser back -> restores scrollTop without refetching
      await page
        .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
        .first()
        .click();
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      await page.goBack();
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      await expect
        .poll(
          () =>
            page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0),
          { timeout: 5_000 },
        )
        .toBeGreaterThan(beforeScrollTop - 30);

      const afterBrowserBackTop = await page.evaluate(
        () => document.querySelector('main')?.scrollTop ?? 0,
      );
      expect(
        Math.abs(afterBrowserBackTop - beforeScrollTop),
      ).toBeLessThanOrEqual(30);
      expect(feedFetchCount).toBe(0);

      await page.screenshot({ path: '/tmp/feed-scroll-restored-desktop.png' });

      page.off('request', onRequest);

      // Changing sort filter resets scroll to top
      const hotLink = page
        .getByTestId('feed-sort-bar')
        .locator('a[href*="sort=hot"]');
      await hotLink.click();
      await expect(page).toHaveURL(/sort=hot/);
      await expect
        .poll(
          () =>
            page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0),
          { timeout: 5_000 },
        )
        .toBe(0);

      expect(pageErrors).toEqual([]);
    });

    test('4. Mobile feed restores window.scrollY on in-app back and browser back without refetching', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 390, height: 844 });
      const suffix = Date.now().toString().slice(-5);
      const tag = `移动滚动${suffix}`;

      await loginUser(
        page.request,
        makeEmail('scroll-mobile'),
        `移动滚动${suffix}`,
      );

      const postIds: string[] = [];
      for (let i = 1; i <= 18; i += 1) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `移动滚动测试帖子-${suffix}-${String(i).padStart(2, '0')} #${tag}\n\n用于在移动端视口下产生足够长的滚动高度，验证 window.scrollY 快照恢复。`,
            tags: [tag],
          },
        });
        expect(res.status()).toBe(201);
        postIds.push((await res.json()).post.id as string);
      }

      await page.goto(`/topics/${encodeURIComponent(tag)}`);
      await expect(page.getByText(`移动滚动测试帖子-${suffix}-18`)).toBeVisible(
        { timeout: 15_000 },
      );

      const targetPostId = postIds[7];
      const targetLink = page
        .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
        .first();
      await targetLink.scrollIntoViewIfNeeded();
      const beforeScrollY = await page.evaluate(() => window.scrollY);
      expect(beforeScrollY).toBeGreaterThan(850);

      let feedFetchCount = 0;
      const onRequest = (req: { url: () => string; method: () => string }) => {
        const url = new URL(req.url());
        if (
          req.method() === 'GET' &&
          url.pathname === '/api/posts' &&
          url.searchParams.get('limit') === '36'
        ) {
          feedFetchCount += 1;
        }
      };
      page.on('request', onRequest);

      await targetLink.click();
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      // In-app back button
      await page
        .getByTestId('post-detail-view')
        .getByRole('button', { name: '返回' })
        .click();
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 })
        .toBeGreaterThan(beforeScrollY - 30);

      const afterInAppBackY = await page.evaluate(() => window.scrollY);
      expect(Math.abs(afterInAppBackY - beforeScrollY)).toBeLessThanOrEqual(30);
      expect(feedFetchCount).toBe(0);

      // Browser back
      await page
        .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
        .first()
        .click();
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      await page.goBack();
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      await expect
        .poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 })
        .toBeGreaterThan(beforeScrollY - 30);

      const afterBrowserBackY = await page.evaluate(() => window.scrollY);
      expect(Math.abs(afterBrowserBackY - beforeScrollY)).toBeLessThanOrEqual(
        30,
      );
      expect(feedFetchCount).toBe(0);

      await page.screenshot({ path: '/tmp/feed-scroll-restored-mobile.png' });

      page.off('request', onRequest);
      expect(pageErrors).toEqual([]);
    });

    test('5. Bookmarks and Profile views restore scroll position when returning from post detail', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);

      await loginUser(
        page.request,
        makeEmail('scroll-views'),
        `收藏主页滚动${suffix}`,
      );

      const postIds: string[] = [];
      for (let i = 1; i <= 16; i += 1) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `收藏与主页滚动测试-${suffix}-${String(i).padStart(2, '0')}\n\n这段内容用于确保收藏列表与个人主页动态列表有足够的滚动高度，验证返回详情后的滚动位置恢复。`,
          },
        });
        expect(res.status()).toBe(201);
        const postId = (await res.json()).post.id as string;
        postIds.push(postId);

        const bmRes = await page.request.post(
          `/api/posts/${encodeURIComponent(postId)}/bookmark`,
        );
        expect(bmRes.status()).toBe(200);
      }

      // 1) Bookmarks view scroll restore
      await page.goto('/bookmarks');
      await expect(
        page.getByText(`收藏与主页滚动测试-${suffix}-16`),
      ).toBeVisible({ timeout: 15_000 });

      const targetPostId = postIds[6];
      const bookmarkTargetLink = page
        .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
        .first();
      await bookmarkTargetLink.scrollIntoViewIfNeeded();
      const bookmarksScrollBefore = await page.evaluate(
        () => document.querySelector('main')?.scrollTop ?? 0,
      );
      expect(bookmarksScrollBefore).toBeGreaterThan(750);

      await bookmarkTargetLink.click();
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      await page.goBack();
      await expect(page).toHaveURL(/\/bookmarks$/);
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      await expect
        .poll(
          () =>
            page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0),
          { timeout: 5_000 },
        )
        .toBeGreaterThan(bookmarksScrollBefore - 30);

      // 2) Profile view scroll restore (testing /profile -> 'me' normalization on browser back)
      await page.goto('/profile');
      await expect(
        page.getByText(`收藏与主页滚动测试-${suffix}-16`),
      ).toBeVisible({ timeout: 15_000 });

      const profileTargetLink = page
        .locator(`a[href="/posts/${encodeURIComponent(targetPostId)}"]`)
        .first();
      await profileTargetLink.scrollIntoViewIfNeeded();
      const profileScrollBefore = await page.evaluate(
        () => document.querySelector('main')?.scrollTop ?? 0,
      );
      expect(profileScrollBefore).toBeGreaterThan(750);

      await profileTargetLink.click();
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      await page.goBack();
      await expect(page).toHaveURL(/\/profile$/);
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      await expect
        .poll(
          () =>
            page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0),
          { timeout: 5_000 },
        )
        .toBeGreaterThan(profileScrollBefore - 30);

      expect(pageErrors).toEqual([]);
    });
  });
