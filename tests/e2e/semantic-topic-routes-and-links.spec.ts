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
  .serial('Semantic topic routes, internal <a href> links, and mobile topics bar', () => {
    test('1. Direct /topics/:tag visit, reload, SEO metadata, and malformed encoding fallback', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);
      const chineseTag = `架构设计${suffix}`;
      const otherTag = `前端工程${suffix}`;

      await loginUser(
        page.request,
        makeEmail('topic-seo'),
        `话题作者${suffix}`,
      );

      const res1 = await page.request.post('/api/posts', {
        data: {
          content: `深入解析语义化路由与站内链接图 #${chineseTag}`,
          tags: [chineseTag],
        },
      });
      expect(res1.status()).toBe(201);

      const res2 = await page.request.post('/api/posts', {
        data: {
          content: `另一条不相关话题的动态 #${otherTag}`,
          tags: [otherTag],
        },
      });
      expect(res2.status()).toBe(201);

      const encodedTag = encodeURIComponent(chineseTag);
      await page.goto(`/topics/${encodedTag}`);

      await expect(
        page.getByText(`深入解析语义化路由与站内链接图 #${chineseTag}`),
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByText(`另一条不相关话题的动态 #${otherTag}`),
      ).toHaveCount(0);

      // Verify document.title and canonical link
      await expect(page).toHaveTitle(new RegExp(`#${chineseTag}`));
      const canonicalHref = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonicalHref).toContain(`/topics/${encodedTag}`);

      // Reload page and confirm state persists
      await page.reload();
      await expect(page.getByText('共 1 条动态')).toBeVisible({
        timeout: 15_000,
      });
      await expect(
        page.getByText(`深入解析语义化路由与站内链接图 #${chineseTag}`),
      ).toBeVisible({ timeout: 15_000 });
      await expect(page).toHaveTitle(new RegExp(`#${chineseTag}`));

      await page.screenshot({ path: '/tmp/desktop-topic-route.png' });

      // Malformed URI encoding falls back safely to home feed
      await page.evaluate(() => {
        window.history.pushState(null, '', '/topics/%E0%A4%A');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await expect(
        page.getByText(`另一条不相关话题的动态 #${otherTag}`),
      ).toBeVisible({ timeout: 15_000 });
      expect(pageErrors).toEqual([]);
    });

    test('2. DOM audit: semantic <a href> links across feed, sidebar, and nav with zero nested <a> tags', async ({
      page,
      browser,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);
      const inlineTag = `内链话题${suffix}`;
      const fallbackTag = `兜底话题${suffix}`;

      const author = await loginUser(
        page.request,
        makeEmail('dom-author'),
        `内链作者${suffix}`,
      );

      // Seed another user so DiscoverSidebar recommended users has entries
      const otherCtx = await browser.newContext();
      try {
        await loginUser(
          otherCtx.request,
          makeEmail('dom-rec'),
          `推荐作者${suffix}`,
        );
      } finally {
        await otherCtx.close();
      }

      const postRes = await page.request.post('/api/posts', {
        data: {
          content: `测试站内语义化链接 #${inlineTag}`,
          tags: [inlineTag, fallbackTag],
        },
      });
      expect(postRes.status()).toBe(201);
      const postId = (await postRes.json()).post.id as string;

      await page.goto('/');
      const card = page
        .locator('article')
        .filter({ hasText: `测试站内语义化链接 #${inlineTag}` })
        .first();
      await expect(card).toBeVisible({ timeout: 15_000 });

      // Verify post detail link, author links, inline hashtag link, and fallback tag link
      await expect(
        card.locator(`a[href="/posts/${encodeURIComponent(postId)}"]`),
      ).toHaveCount(1);
      expect(
        await card
          .locator(`a[href="/users/${encodeURIComponent(author.id)}"]`)
          .count(),
      ).toBeGreaterThanOrEqual(2);
      await expect(
        card.locator(`a[href="/topics/${encodeURIComponent(inlineTag)}"]`),
      ).toBeVisible();
      await expect(
        card.locator(`a[href="/topics/${encodeURIComponent(fallbackTag)}"]`),
      ).toBeVisible();

      // Verify primary nav links
      const primaryNav = page.getByRole('navigation', { name: '主导航' });
      await expect(primaryNav.locator('a[href="/"]')).toBeVisible();
      await expect(primaryNav.locator('a[href="/bookmarks"]')).toBeVisible();
      await expect(
        primaryNav.locator('a[href="/notifications"]'),
      ).toBeVisible();
      await expect(primaryNav.locator('a[href="/messages"]')).toBeVisible();
      await expect(primaryNav.locator('a[href="/profile"]')).toBeVisible();

      // Verify DiscoverSidebar trending topics and recommended users use <a href>
      const discoverAside = page.locator('aside[aria-label="发现导航"]');
      expect(
        await discoverAside.locator('a[href^="/topics/"]').count(),
      ).toBeGreaterThan(0);
      expect(
        await discoverAside.locator('a[href^="/users/"]').count(),
      ).toBeGreaterThan(0);

      // Verify feed sort bar uses semantic <a href> links for 最新 / 最热 and <button> for 我的关注
      const sortBar = page.getByTestId('feed-sort-bar');
      const latestLink = sortBar.locator('a[href="/"]');
      const hotLink = sortBar.locator('a[href="/?sort=hot"]');
      await expect(latestLink).toBeVisible();
      await expect(latestLink).toHaveAttribute('aria-current', 'page');
      await expect(hotLink).toBeVisible();
      await expect(
        sortBar.getByRole('button', { name: '我的关注' }),
      ).toBeVisible();

      // Click 最热 -> SPA switch updates URL, aria-current, title, and canonical without reload
      await hotLink.click();
      await expect(page).toHaveURL(/\/\?sort=hot$/);
      await expect(hotLink).toHaveAttribute('aria-current', 'page');
      await expect(page).toHaveTitle(/最热动态/);
      const hotCanonical = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(hotCanonical).toMatch(/\/\?sort=hot$/);

      // Click 最新 -> returns to / and updates canonical back to root
      await latestLink.click();
      await expect(page).toHaveURL(/\/$/);
      await expect(latestLink).toHaveAttribute('aria-current', 'page');
      const latestCanonical = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(latestCanonical).toMatch(/\/$/);

      // Verify ZERO nested <a> tags anywhere in DOM
      expect(await page.locator('a a').count()).toBe(0);

      await page.screenshot({ path: '/tmp/desktop-home-links.png' });
      expect(pageErrors).toEqual([]);
    });

    test('3. Mobile viewport shows horizontal scrollable trending topics bar and highlights active topic', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');

      const topicsBar = page.getByTestId('mobile-topics-bar');
      await expect(topicsBar).toBeVisible({ timeout: 15_000 });

      const firstTopicLink = topicsBar.locator('a[href^="/topics/"]').first();
      await expect(firstTopicLink).toBeVisible();

      // Ensure it is visible in the first screen
      const barBox = await topicsBar.boundingBox();
      expect(barBox).not.toBeNull();
      expect(barBox?.y).toBeLessThan(320);

      // Verify mobile bottom nav uses <a href> links and zero nested <a> tags
      const mobileNav = page.getByRole('navigation', { name: '移动端导航' });
      await expect(mobileNav.locator('a[href="/"]')).toBeVisible();
      await expect(mobileNav.locator('a[href="/bookmarks"]')).toBeVisible();
      await expect(mobileNav.locator('a[href="/notifications"]')).toBeVisible();
      await expect(mobileNav.locator('a[href="/messages"]')).toBeVisible();
      await expect(mobileNav.locator('a[href="/profile"]')).toBeVisible();
      expect(await page.locator('a a').count()).toBe(0);

      // Click first topic link -> updates URL and highlights active state
      const targetHref = await firstTopicLink.getAttribute('href');
      expect(targetHref).toMatch(/^\/topics\/.+/);
      await firstTopicLink.click();

      await expect(page).toHaveURL(new RegExp(`${targetHref}$`));
      await expect(topicsBar.locator('a[aria-current="page"]')).toHaveCount(1);
      await page.waitForTimeout(250);

      await page.screenshot({ path: '/tmp/mobile-topics-bar.png' });
      expect(pageErrors).toEqual([]);
    });

    test('4. Crawlable ?page=2 pagination link works incrementally on click and loads page 2 on direct visit', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);
      const pgTag = `分页话题${suffix}`;

      await loginUser(page.request, makeEmail('seo-page'), `分页作者${suffix}`);

      for (let i = 1; i <= 40; i += 1) {
        const res = await page.request.post('/api/posts', {
          data: {
            content: `SEO分页动态-${suffix}-item-${String(i).padStart(2, '0')} #${pgTag}`,
            tags: [pgTag],
          },
        });
        expect(res.status()).toBe(201);
      }

      const encodedTag = encodeURIComponent(pgTag);
      await page.goto(`/topics/${encodedTag}`);
      await expect(page.getByText('已加载 36 / 40')).toBeVisible({
        timeout: 15_000,
      });

      const nextLink = page.getByRole('link', { name: '加载更多' });
      await expect(nextLink).toBeVisible();
      await expect(nextLink).toHaveAttribute(
        'href',
        `/topics/${encodedTag}?page=2`,
      );

      // Normal left-click appends page 2 incrementally without full reload
      await nextLink.click();
      await expect(page.getByText(`SEO分页动态-${suffix}-item-01`)).toBeVisible(
        { timeout: 10_000 },
      );
      await expect(page.getByText('已显示全部内容')).toBeVisible();
      expect(
        await page
          .locator('article')
          .filter({ hasText: `SEO分页动态-${suffix}-item-` })
          .count(),
      ).toBe(40);

      // Direct visit to ?page=2 loads only page 2 (items 01..04) via offset=36
      await page.goto(`/topics/${encodedTag}?page=2`);
      await expect(page.getByText(`SEO分页动态-${suffix}-item-01`)).toBeVisible(
        { timeout: 15_000 },
      );
      await expect(page.getByText(`SEO分页动态-${suffix}-item-40`)).toHaveCount(
        0,
      );
      await expect(
        page
          .locator('article')
          .filter({ hasText: `SEO分页动态-${suffix}-item-` }),
      ).toHaveCount(4);

      const canonicalHref = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonicalHref).toContain(`/topics/${encodedTag}?page=2`);

      // Private view (sort=following) must NOT emit crawlable pagination links with sort=following
      await page.getByRole('button', { name: '我的关注' }).click();
      expect(await page.locator('a[href*="sort=following"]').count()).toBe(0);
    });

    test('5. Browser back/forward keeps home, topic, post detail, and user profile in sync', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);
      const navTag = `历史话题${suffix}`;

      const author = await loginUser(
        page.request,
        makeEmail('hist-user'),
        `历史作者${suffix}`,
      );
      const res = await page.request.post('/api/posts', {
        data: {
          content: `浏览器前进后退测试动态 #${navTag}`,
          tags: [navTag],
        },
      });
      expect(res.status()).toBe(201);
      const postId = (await res.json()).post.id as string;

      // 1. Start at /
      await page.goto('/');
      const card = page
        .locator('article')
        .filter({ hasText: `浏览器前进后退测试动态 #${navTag}` })
        .first();
      await expect(card).toBeVisible({ timeout: 15_000 });

      // 2. Click inline #tag -> /topics/:tag
      await card
        .locator(`a[href="/topics/${encodeURIComponent(navTag)}"]`)
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/topics/${encodeURIComponent(navTag)}$`),
      );
      await expect(page).toHaveTitle(new RegExp(`#${navTag}`));

      // 3. Click post link -> /posts/:id (standalone detail view opens)
      const topicCard = page
        .locator('article')
        .filter({ hasText: `浏览器前进后退测试动态 #${navTag}` })
        .first();
      await topicCard
        .locator(`a[href="/posts/${encodeURIComponent(postId)}"]`)
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/posts/${encodeURIComponent(postId)}$`),
      );
      await expect(page.getByTestId('post-detail-view')).toBeVisible({
        timeout: 10_000,
      });

      // 4. Back -> /topics/:tag (detail view closes, topic stays active)
      await page.goBack();
      await expect(page).toHaveURL(
        new RegExp(`/topics/${encodeURIComponent(navTag)}$`),
      );
      await expect(page.getByTestId('post-detail-view')).toHaveCount(0);

      // 5. Click author link -> /profile (or /users/:id)
      await topicCard
        .locator(`a[href="/users/${encodeURIComponent(author.id)}"]`)
        .first()
        .click();
      await expect(page).toHaveURL(/\/(profile|users\/)/);

      // 6. Back -> /topics/:tag
      await page.goBack();
      await expect(page).toHaveURL(
        new RegExp(`/topics/${encodeURIComponent(navTag)}$`),
      );

      // 7. Back -> /
      await page.goBack();
      await expect(page).toHaveURL(/\/$/);

      // 8. Forward -> /topics/:tag
      await page.goForward();
      await expect(page).toHaveURL(
        new RegExp(`/topics/${encodeURIComponent(navTag)}$`),
      );
    });
  });
