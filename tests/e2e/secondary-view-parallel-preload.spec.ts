import { expect, test } from '@playwright/test';

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

function extractAssetFilename(url: string): string | null {
  const match = url.match(/\/assets\/([^/?#]+\.js)(?:$|[?#])/);
  return match ? match[1] : null;
}

async function registerAndSignIn(
  page: import('@playwright/test').Page,
  email: string,
  nickname: string,
) {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const payload = (await verifyRes.json()) as {
    user: { id: string; nickname: string };
  };
  return payload.user;
}

test.describe('Secondary View Entry-Level Parallel Preload & Flattened Lazy Shell', () => {
  test('Cold-start deep links (/posts/:id, /users/:id, /messages, /notifications) download target chunk in parallel with CommunityPage and skip legacy CommunitySecondaryViews shell', async ({
    browser,
  }) => {
    const setupContext = await browser.newContext();
    const setupPage = await setupContext.newPage();
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const author = await registerAndSignIn(
      setupPage,
      `preload-author-${suffix}@example.com`,
      `预加载作者_${suffix.slice(-4)}`,
    );

    const postRes = await setupPage.request.post('/api/posts', {
      data: {
        content: `并行预加载深链测试正文 ${suffix}`,
      },
    });
    expect(postRes.status()).toBe(201);
    const { post } = (await postRes.json()) as { post: { id: string } };
    await setupContext.close();

    // Helper: delay CommunityPage-*.js response by 350ms so any serial waterfall
    // would be forced to wait until AFTER CommunityPage finishes, whereas parallel
    // entry preloading dispatches the target chunk BEFORE CommunityPage fulfills.
    async function verifyParallelColdStart(options: {
      path: string;
      expectedChunkPrefix: string;
      authenticated?: boolean;
      expectedApiPath?: string;
      forbiddenApiPaths?: string[];
      assertVisible: (page: import('@playwright/test').Page) => Promise<void>;
      screenshotPath?: string;
    }) {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
      });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      if (options.authenticated) {
        await registerAndSignIn(
          page,
          `preload-user-${suffix}-${Math.floor(Math.random() * 10000)}@example.com`,
          `预加载用户_${suffix.slice(-4)}`,
        );
      }

      const events: Array<{ type: string; file: string; ts: number }> = [];
      const apiRequests: string[] = [];
      let communityFulfilledAt: number | null = null;

      await page.route('**/assets/CommunityPage-*.js', async (route) => {
        const file = extractAssetFilename(route.request().url()) ?? '';
        events.push({ type: 'req', file, ts: Date.now() });
        await new Promise((r) => setTimeout(r, 350));
        await route.continue();
        communityFulfilledAt = Date.now();
        events.push({ type: 'res', file, ts: communityFulfilledAt });
      });

      page.on('request', (req) => {
        const url = req.url();
        const file = extractAssetFilename(url);
        if (file) {
          events.push({ type: 'req', file, ts: Date.now() });
        }
        const pathname = new URL(url).pathname;
        if (pathname.startsWith('/api/')) {
          apiRequests.push(pathname);
        }
      });

      await page.goto(options.path, { waitUntil: 'domcontentloaded' });
      await options.assertVisible(page);

      const targetReq = events.find(
        (e) =>
          e.type === 'req' && e.file.startsWith(options.expectedChunkPrefix),
      );
      const communityReq = events.find(
        (e) => e.type === 'req' && e.file.startsWith('CommunityPage-'),
      );
      const legacyShellReqs = events.filter(
        (e) =>
          e.type === 'req' && e.file.startsWith('CommunitySecondaryViews-'),
      );

      expect(
        communityReq,
        `${options.path} should request CommunityPage`,
      ).toBeTruthy();
      expect(
        targetReq,
        `${options.path} should request ${options.expectedChunkPrefix}`,
      ).toBeTruthy();
      expect(
        legacyShellReqs,
        `${options.path} must not request legacy CommunitySecondaryViews shell`,
      ).toEqual([]);

      // Target view chunk must be dispatched BEFORE CommunityPage finishes downloading
      expect(communityFulfilledAt).not.toBeNull();
      if (!targetReq || communityFulfilledAt === null) {
        throw new Error(
          `Expected both ${options.expectedChunkPrefix} request and CommunityPage fulfillment`,
        );
      }
      expect(
        targetReq.ts,
        `${options.expectedChunkPrefix} should start in parallel before CommunityPage finishes`,
      ).toBeLessThanOrEqual(communityFulfilledAt);

      // Target view chunk should only be requested once (reusing cached Promise)
      const targetReqCount = events.filter(
        (e) =>
          e.type === 'req' && e.file.startsWith(options.expectedChunkPrefix),
      ).length;
      expect(targetReqCount).toBe(1);

      if (options.expectedApiPath) {
        const matchingApiCount = apiRequests.filter(
          (p) => p === options.expectedApiPath,
        ).length;
        expect(
          matchingApiCount,
          `${options.path} should consume prefetched ${options.expectedApiPath} without duplicate fetch`,
        ).toBe(1);
      }

      if (options.forbiddenApiPaths) {
        for (const forbidden of options.forbiddenApiPaths) {
          expect(
            apiRequests.some((p) => p.startsWith(forbidden)),
            `${options.path} must not prefetch auth-gated ${forbidden}`,
          ).toBe(false);
        }
      }

      if (shouldCapture && options.screenshotPath) {
        await page.screenshot({ path: options.screenshotPath });
      }

      expect(pageErrors).toEqual([]);
      await context.close();
    }

    // 1. Public post detail deep link (/posts/:id)
    await verifyParallelColdStart({
      path: `/posts/${post.id}`,
      expectedChunkPrefix: 'PostDetailView-',
      expectedApiPath: `/api/posts/${post.id}`,
      assertVisible: async (page) => {
        await expect(
          page
            .locator('p')
            .filter({ hasText: `并行预加载深链测试正文 ${suffix}` })
            .first(),
        ).toBeVisible({ timeout: 15000 });
      },
      screenshotPath: '/tmp/preload-post-detail.png',
    });

    // 2. Public user profile deep link (/users/:id)
    await verifyParallelColdStart({
      path: `/users/${author.id}`,
      expectedChunkPrefix: 'ProfileView-',
      expectedApiPath: `/api/users/${author.id}`,
      assertVisible: async (page) => {
        await expect(
          page.getByRole('heading', { name: author.nickname }),
        ).toBeVisible({ timeout: 15000 });
      },
      screenshotPath: '/tmp/preload-user-profile.png',
    });

    // 3. Unauthenticated /messages: parallel MessagesView preload + AuthGateCard, no 401 /api/messages prefetch
    await verifyParallelColdStart({
      path: '/messages',
      expectedChunkPrefix: 'MessagesView-',
      forbiddenApiPaths: ['/api/messages'],
      assertVisible: async (page) => {
        await expect(page.getByText('登录后查看站内私信')).toBeVisible({
          timeout: 15000,
        });
      },
      screenshotPath: '/tmp/preload-messages-auth-gate.png',
    });

    // 4. Unauthenticated /notifications: parallel NotificationsView preload + AuthGateCard, no 401 /api/notifications prefetch
    await verifyParallelColdStart({
      path: '/notifications',
      expectedChunkPrefix: 'NotificationsView-',
      forbiddenApiPaths: ['/api/notifications'],
      assertVisible: async (page) => {
        await expect(page.getByText('登录后查看通知中心')).toBeVisible({
          timeout: 15000,
        });
      },
    });
  });

  test('SPA navigation from deep link back to feed and across secondary views works cleanly with popstate', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await registerAndSignIn(
      page,
      `spa-nav-${suffix}@example.com`,
      `导航测试_${suffix.slice(-4)}`,
    );
    const postRes = await page.request.post('/api/posts', {
      data: { content: `SPA导航回归动态 ${suffix}` },
    });
    expect(postRes.status()).toBe(201);
    const { post } = (await postRes.json()) as { post: { id: string } };

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/posts/${post.id}`, { waitUntil: 'domcontentloaded' });
    await expect(
      page
        .locator('p')
        .filter({ hasText: `SPA导航回归动态 ${suffix}` })
        .first(),
    ).toBeVisible({
      timeout: 15000,
    });

    // Navigate to notifications via left nav link
    await page.getByRole('link', { name: /通知/ }).first().click();
    await expect(page).toHaveURL(/\/notifications$/);

    // Navigate to bookmarks via left nav link
    await page.getByRole('link', { name: /收藏/ }).first().click();
    await expect(page).toHaveURL(/\/bookmarks$/);

    // Navigate back to feed via left nav link
    await page
      .getByRole('link', { name: /首页|社区/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/$/);

    // Browser Back (popstate) returns to /bookmarks
    await page.goBack();
    await expect(page).toHaveURL(/\/bookmarks$/);

    expect(pageErrors).toEqual([]);
  });
});
