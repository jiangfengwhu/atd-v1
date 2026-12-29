import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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
  expect(sendRes.status(), 'send-code 应返回 200').toBe(200);
  const sendJson = await sendRes.json();
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status(), 'verify-code 应返回 200').toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

test.describe
  .serial('链接预览视口懒加载与客户端并发控制', () => {
    test('30 条含链接帖子首屏仅请求可见区卡片、峰值并发不超过 4、滚动触发补拉且详情页复用缓存', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      await loginUser(
        page.request,
        makeEmail('link-preview-lazy'),
        '预览并发测试员',
      );

      const runId = `lp-${Date.now().toString(36)}`;
      const totalLinkPosts = 30;
      const seededUrls: string[] = [];

      // Seed 30 image-free link posts so they appear consecutively at the top of the feed
      for (let i = 0; i < totalLinkPosts; i++) {
        const slug = `${runId}-item-${String(i).padStart(2, '0')}`;
        const url = `https://preview-bench.example.com/articles/${slug}`;
        seededUrls.push(url);
        const res = await page.request.post('/api/posts', {
          data: {
            content: `链接预览基准测试帖子 第 ${i + 1} 条 ${url}`,
          },
        });
        expect(res.status()).toBe(201);
      }

      // Also seed 1 direct image URL post at the very top to confirm summary.isImage skips /api/link-preview
      const directImageUrl = `https://preview-bench.example.com/assets/${runId}-photo.png`;
      const imgPostRes = await page.request.post('/api/posts', {
        data: {
          content: `直链图片预览测试 ${directImageUrl}`,
        },
      });
      expect(imgPostRes.status()).toBe(201);

      let inFlight = 0;
      let peakConcurrency = 0;
      const requestedUrls: string[] = [];
      const requestCountsByUrl = new Map<string, number>();

      await page.route(directImageUrl, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: TINY_PNG,
        });
      });

      await page.route('**/api/link-preview*', async (route) => {
        const reqUrl = new URL(route.request().url());
        const targetUrl = reqUrl.searchParams.get('url') ?? '';

        inFlight += 1;
        if (inFlight > peakConcurrency) {
          peakConcurrency = inFlight;
        }
        requestedUrls.push(targetUrl);
        requestCountsByUrl.set(
          targetUrl,
          (requestCountsByUrl.get(targetUrl) ?? 0) + 1,
        );

        await new Promise((resolve) => setTimeout(resolve, 180));
        inFlight -= 1;

        const slug = targetUrl.split('/').pop() ?? 'unknown';
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            resolved: true,
            title: `远端标题 ${slug}`,
            description: `远端摘要 ${slug}`,
            imageUrl: '',
            siteName: 'PreviewBench',
            host: 'preview-bench.example.com',
          }),
        });
      });

      await page.goto('/');

      // Wait until all 30 seeded link preview cards are mounted in the feed
      const seededCards = page.locator(
        `[data-testid="link-preview-card"][data-preview-url^="https://preview-bench.example.com/articles/${runId}-"]`,
      );
      await expect(seededCards).toHaveCount(totalLinkPosts, {
        timeout: 15_000,
      });

      // Wait 2 seconds for initial load window to settle
      await page.waitForTimeout(2000);

      const initialSeededRequests = requestedUrls.filter((u) =>
        u.includes(`/articles/${runId}-`),
      );
      const initialUniqueUrls = new Set(initialSeededRequests);
      const initialPeakConcurrency = peakConcurrency;

      console.log(
        `[link-preview-bench] initialRequests=${initialUniqueUrls.size}/${totalLinkPosts}, initialPeakConcurrency=${initialPeakConcurrency}`,
      );

      // Direct image URL card should render with lazy <img> and never call /api/link-preview
      const directImageCard = page.locator(
        `[data-testid="link-preview-card"][data-preview-url="${directImageUrl}"]`,
      );
      await expect(directImageCard).toBeVisible();
      await expect(directImageCard.locator('img')).toHaveAttribute(
        'loading',
        'lazy',
      );
      expect(
        requestCountsByUrl.get(directImageUrl) ?? 0,
        '直链图片 URL 不应触发 /api/link-preview',
      ).toBe(0);

      // Offscreen bottom card should still show synchronous local summary without triggering a request
      const bottomCard = seededCards.last();
      const bottomCardUrl =
        (await bottomCard.getAttribute('data-preview-url')) ?? '';
      expect(bottomCardUrl).toContain(`/articles/${runId}-`);
      await expect(bottomCard).toContainText('preview-bench.example.com');

      // 1) Initial load must NOT eagerly fetch all 30 mounted cards
      expect(
        initialUniqueUrls.size,
        '首屏可见卡片应触发预览请求',
      ).toBeGreaterThan(0);
      expect(
        initialUniqueUrls.size,
        '首屏不应为全部 30 条已挂载卡片发起 /api/link-preview 请求',
      ).toBeLessThan(15);
      expect(
        initialUniqueUrls.has(bottomCardUrl),
        '首屏位于屏幕底部的屏外卡片不应在初始加载时请求元数据',
      ).toBe(false);

      // 2) Peak concurrent in-flight requests must never exceed 4
      expect(
        initialPeakConcurrency,
        '首屏并发在途 /api/link-preview 请求数不应超过 4',
      ).toBeLessThanOrEqual(4);

      // 3) Scrolling down to the offscreen bottom card should trigger metadata fetch
      await bottomCard.scrollIntoViewIfNeeded();
      const bottomSlug = bottomCardUrl.split('/').pop() ?? '';
      await expect(bottomCard).toContainText(`远端标题 ${bottomSlug}`, {
        timeout: 10_000,
      });
      expect(
        requestCountsByUrl.get(bottomCardUrl) ?? 0,
        '滚动入视口后应为该卡片触发一次 /api/link-preview 请求',
      ).toBe(1);
      expect(
        peakConcurrency,
        '滚动加载期间峰值并发请求数仍不应超过 4',
      ).toBeLessThanOrEqual(4);

      // 4) Opening PostDetailView for an already-cached post should reuse clientPreviewCache without re-fetching
      const topCard = seededCards.first();
      const topCardUrl = (await topCard.getAttribute('data-preview-url')) ?? '';
      const topSlug = topCardUrl.split('/').pop() ?? '';
      await topCard.scrollIntoViewIfNeeded();
      await expect(topCard).toContainText(`远端标题 ${topSlug}`, {
        timeout: 10_000,
      });

      const countBeforeDetail = requestCountsByUrl.get(topCardUrl) ?? 0;
      expect(countBeforeDetail).toBe(1);

      const topArticle = page
        .locator('article')
        .filter({ has: topCard })
        .first();
      await topArticle.locator('a[href^="/posts/"]').first().click();
      await expect(page).toHaveURL(/\/posts\//, { timeout: 10_000 });

      const detailPreview = page
        .locator(
          `[data-testid="link-preview-card"][data-preview-url="${topCardUrl}"]`,
        )
        .first();
      await expect(detailPreview).toBeVisible({ timeout: 10_000 });
      await expect(detailPreview).toContainText(`远端标题 ${topSlug}`);

      await page.waitForTimeout(400);
      expect(
        requestCountsByUrl.get(topCardUrl) ?? 0,
        '详情页展示已缓存预览时不应重复发起 /api/link-preview 请求',
      ).toBe(countBeforeDetail);

      expect(pageErrors, '不应产生前端未捕获异常').toEqual([]);
    });

    test('无 IntersectionObserver 环境回退至同一有界队列，峰值并发仍不超过 4', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      await loginUser(
        page.request,
        makeEmail('link-preview-no-io'),
        '无IO回退测试员',
      );

      const runId = `noio-${Date.now().toString(36)}`;
      const totalPosts = 10;
      for (let i = 0; i < totalPosts; i++) {
        const slug = `${runId}-item-${String(i).padStart(2, '0')}`;
        const url = `https://preview-fallback.example.com/docs/${slug}`;
        const res = await page.request.post('/api/posts', {
          data: {
            content: `无 IntersectionObserver 回退测试 第 ${i + 1} 条 ${url}`,
          },
        });
        expect(res.status()).toBe(201);
      }

      // Simulate an environment without IntersectionObserver
      await page.addInitScript(() => {
        Object.defineProperty(window, 'IntersectionObserver', {
          value: undefined,
          configurable: true,
          writable: true,
        });
      });

      let inFlight = 0;
      let peakConcurrency = 0;
      let completedFallbackRequests = 0;

      await page.route('**/api/link-preview*', async (route) => {
        const reqUrl = new URL(route.request().url());
        const targetUrl = reqUrl.searchParams.get('url') ?? '';

        inFlight += 1;
        if (inFlight > peakConcurrency) {
          peakConcurrency = inFlight;
        }

        await new Promise((resolve) => setTimeout(resolve, 150));
        inFlight -= 1;

        if (targetUrl.includes(`/docs/${runId}-`)) {
          completedFallbackRequests += 1;
        }

        const slug = targetUrl.split('/').pop() ?? 'unknown';
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            resolved: true,
            title: `回退标题 ${slug}`,
            description: `回退摘要 ${slug}`,
            imageUrl: '',
            siteName: 'FallbackBench',
            host: 'preview-fallback.example.com',
          }),
        });
      });

      await page.goto('/');

      const fallbackCards = page.locator(
        `[data-testid="link-preview-card"][data-preview-url^="https://preview-fallback.example.com/docs/${runId}-"]`,
      );
      await expect(fallbackCards).toHaveCount(totalPosts, { timeout: 15_000 });

      // Wait until the last fallback card resolves via the bounded queue
      const lastFallbackCard = fallbackCards.last();
      const lastUrl =
        (await lastFallbackCard.getAttribute('data-preview-url')) ?? '';
      const lastSlug = lastUrl.split('/').pop() ?? '';
      await expect(lastFallbackCard).toContainText(`回退标题 ${lastSlug}`, {
        timeout: 15_000,
      });

      console.log(
        `[link-preview-no-io] completed=${completedFallbackRequests}/${totalPosts}, peakConcurrency=${peakConcurrency}`,
      );

      expect(completedFallbackRequests).toBe(totalPosts);
      expect(
        peakConcurrency,
        '回退模式下并发队列应生效且峰值并发严格不超过 4',
      ).toBeLessThanOrEqual(4);
      expect(
        peakConcurrency,
        '并发队列应允许多个请求并行而非完全串行',
      ).toBeGreaterThanOrEqual(2);
      expect(
        pageErrors,
        '无 IntersectionObserver 回退不应产生前端异常',
      ).toEqual([]);
    });
  });
