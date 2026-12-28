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
  .serial('Standalone topic header, empty topic RSS, and mobile discover resilience', () => {
    test('1. Active and empty topic pages render TopicContextBanner, valid 200 RSS, quick compose, and non-duplicated filter bar', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const suffix = Date.now().toString(36).slice(-5);
      const activeTag = `话题头部${suffix}`;
      const emptyTag = `空话题测试${suffix}`;

      await loginUser(
        page.request,
        makeEmail('topic-header'),
        `话题用户${suffix}`,
      );

      const postRes = await page.request.post('/api/posts', {
        data: {
          content: `验证独立话题上下文头部与搜索叠加筛选 关键词alpha #${activeTag}`,
          tags: [activeTag],
        },
      });
      expect(postRes.status()).toBe(201);

      // 1) Active topic on desktop: standalone TopicContextBanner, no duplicate active-filter-bar
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`/topics/${encodeURIComponent(activeTag)}`);

      const banner = page.getByTestId('topic-context-banner');
      await expect(banner).toBeVisible({ timeout: 15_000 });
      await expect(banner).toContainText(`#${activeTag}`);
      await expect(banner.getByTestId('topic-post-count')).toContainText(
        '共 1 条动态',
      );
      await expect(page.getByTestId('active-filter-bar')).toHaveCount(0);

      const rssLink = banner.getByTestId('topic-rss-link');
      await expect(rssLink).toBeVisible();
      const expectedActiveRssHref = `/topics/${encodeURIComponent(activeTag)}/rss.xml`;
      await expect(rssLink).toHaveAttribute('href', expectedActiveRssHref);

      const alternateRss = page.locator(
        'link[rel="alternate"][type="application/rss+xml"][data-rss-feed="topic"]',
      );
      await expect(alternateRss).toHaveCount(1);
      expect(await alternateRss.getAttribute('href')).toContain(
        expectedActiveRssHref,
      );

      await page.screenshot({ path: '/tmp/desktop-topic-context-banner.png' });

      // Quick compose button opens dialog with topic prefilled
      const composeBtn = banner.getByTestId('topic-compose-btn');
      await expect(composeBtn).toBeVisible();
      await composeBtn.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(activeTag);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      // Combining with search shows active-filter-bar for search only, without duplicating tag or RSS link
      const searchInput = page
        .locator('aside[aria-label="发现导航"]')
        .getByLabel('全局搜索动态、用户、话题与列表');
      await searchInput.fill('关键词alpha');
      await searchInput.press('Enter');

      const filterBar = page.getByTestId('active-filter-bar');
      await expect(filterBar).toBeVisible();
      await expect(filterBar).toContainText('关键词alpha');
      await expect(filterBar).not.toContainText(activeTag);
      await expect(page.getByTestId('topic-rss-link')).toHaveCount(1);

      // 2) Empty (0-post) topic on mobile: banner & RSS link stay visible, XML returns 200, no horizontal overflow
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/topics/${encodeURIComponent(emptyTag)}`);

      await expect(banner).toBeVisible({ timeout: 15_000 });
      await expect(banner).toContainText(`#${emptyTag}`);
      await expect(banner.getByTestId('topic-post-count')).toContainText(
        '暂无动态',
      );
      await expect(page.getByTestId('active-filter-bar')).toHaveCount(0);

      const emptyRssHref = `/topics/${encodeURIComponent(emptyTag)}/rss.xml`;
      await expect(banner.getByTestId('topic-rss-link')).toBeVisible();
      await expect(banner.getByTestId('topic-rss-link')).toHaveAttribute(
        'href',
        emptyRssHref,
      );
      await expect(alternateRss).toHaveCount(1);
      expect(await alternateRss.getAttribute('href')).toContain(emptyRssHref);

      // Verify backend returns HTTP 200 valid empty RSS 2.0 XML with no-cache
      const emptyRssRes = await page.request.get(emptyRssHref);
      expect(emptyRssRes.status()).toBe(200);
      expect(emptyRssRes.headers()['content-type']).toContain(
        'application/rss+xml',
      );
      expect(emptyRssRes.headers()['cache-control']).toBe('no-cache');
      const emptyRssXml = await emptyRssRes.text();
      expect(emptyRssXml).toContain('<rss version="2.0"');
      expect(emptyRssXml).toContain(`<title>#${emptyTag} - `);
      expect(emptyRssXml).not.toContain('<item>');

      // Verify zero horizontal overflow on 390px mobile viewport
      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);

      await page.screenshot({ path: '/tmp/mobile-empty-topic-banner.png' });

      // Clicking "返回全部" clears activeTag and returns to /
      await banner.getByTestId('topic-back-btn').click();
      await expect(banner).toHaveCount(0);
      await expect(page).toHaveURL(/\/$/);
      expect(pageErrors).toEqual([]);
    });

    test('2. MobileDiscoverDrawer exposes /rss.xml and MobileTopicsBar shows error + retry on topics API failure', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const suffix = Date.now().toString(36).slice(-5);
      const retryTag = `重试话题${suffix}`;

      await loginUser(
        page.request,
        makeEmail('mob-retry'),
        `移动重试${suffix}`,
      );
      const seedRes = await page.request.post('/api/posts', {
        data: {
          content: `用于验证移动端热门话题重试恢复 #${retryTag}`,
          tags: [retryTag],
        },
      });
      expect(seedRes.status()).toBe(201);

      await page.setViewportSize({ width: 390, height: 844 });

      let topicsCallCount = 0;
      await page.route('**/api/discover/topics*', async (route) => {
        topicsCallCount += 1;
        if (topicsCallCount === 1) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '热门话题服务暂不可用' }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/');

      const topicsBar = page.getByTestId('mobile-topics-bar');
      await expect(topicsBar).toBeVisible({ timeout: 15_000 });

      // Error state and retry button replace default placeholder text, while /topics link remains visible
      const errorText = topicsBar.getByTestId('mobile-topics-error');
      const retryBtn = topicsBar.getByTestId('mobile-topics-retry');
      const errorTopicsDirLink = topicsBar.getByTestId(
        'mobile-topics-directory-link',
      );
      await expect(errorText).toBeVisible({ timeout: 10_000 });
      await expect(errorText).toContainText('热门话题服务暂不可用');
      await expect(retryBtn).toBeVisible();
      await expect(errorTopicsDirLink).toBeVisible();
      await expect(errorTopicsDirLink).toHaveAttribute('href', '/topics');
      await expect(topicsBar.getByText('探索热门话题与推荐创作者')).toHaveCount(
        0,
      );

      await page.screenshot({ path: '/tmp/mobile-topics-bar-error.png' });

      // Clicking retry triggers reload and restores trending topics
      await retryBtn.click();
      await expect(
        topicsBar.locator('a[href^="/topics/"]').first(),
      ).toBeVisible({ timeout: 10_000 });
      await expect(errorText).toHaveCount(0);
      expect(topicsCallCount).toBeGreaterThanOrEqual(2);

      // Open MobileDiscoverDrawer and verify site-wide /rss.xml link at bottom
      await page.getByTestId('mobile-discover-trigger').click();
      const drawer = page.getByTestId('mobile-discover-drawer');
      await expect(drawer).toBeVisible();
      const siteRssLink = drawer.getByTestId('site-rss-link');
      await siteRssLink.scrollIntoViewIfNeeded();
      await expect(siteRssLink).toBeVisible();
      await expect(siteRssLink).toHaveAttribute('href', '/rss.xml');
      await expect(siteRssLink).toContainText('全站 RSS');

      await page.screenshot({ path: '/tmp/mobile-discover-drawer-rss.png' });
      expect(pageErrors).toEqual([]);
    });

    test('3. Mobile 375px viewport renders clickable /topics directory link without overflow or button wrapping', async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto('/');

      const topicsBar = page.getByTestId('mobile-topics-bar');
      await expect(topicsBar).toBeVisible({ timeout: 15_000 });

      const directoryLink = topicsBar.getByTestId(
        'mobile-topics-directory-link',
      );
      const discoverTrigger = topicsBar.getByTestId('mobile-discover-trigger');
      await expect(directoryLink).toBeVisible();
      await expect(directoryLink).toHaveAttribute('href', '/topics');
      await expect(directoryLink).toContainText('全部话题');
      await expect(discoverTrigger).toBeVisible();

      // Verify neither control wraps onto two lines and page has zero horizontal overflow at 375px
      const dirBox = await directoryLink.boundingBox();
      const triggerBox = await discoverTrigger.boundingBox();
      expect(dirBox).not.toBeNull();
      expect(triggerBox).not.toBeNull();
      expect(dirBox?.height ?? 999).toBeLessThanOrEqual(36);
      expect(triggerBox?.height ?? 999).toBeLessThanOrEqual(36);

      const hasOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);

      await page.screenshot({ path: '/tmp/mobile-topics-bar-375.png' });

      // Clicking "全部话题" performs client-side navigation to /topics
      await directoryLink.click();
      await expect(page).toHaveURL(/\/topics$/);
      expect(pageErrors).toEqual([]);
    });
  });
