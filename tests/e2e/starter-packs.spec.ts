import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginApiUser(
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

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const user = await loginApiUser(page.request, email, nickname);
  await page.goto('/', { waitUntil: 'networkidle' });
  return user;
}

test.describe('Independent User Starter Packs & Shareable Landing Page', () => {
  test('creator curates starter pack in ProfileView, guest previews SSR OG & landing page, logs in to follow all (public + private), and creator edits/deletes pack', async ({
    page,
    browser,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const pubCreatorCtx = await playwright.request.newContext({
      baseURL: origin,
    });
    const privCreatorCtx = await playwright.request.newContext({
      baseURL: origin,
    });

    try {
      const suffix = Date.now().toString().slice(-5);
      const pubCreator = await loginApiUser(
        pubCreatorCtx,
        makeEmail('sp-pub'),
        `公开大V_${suffix}`,
      );
      const privCreator = await loginApiUser(
        privCreatorCtx,
        makeEmail('sp-priv'),
        `私密大V_${suffix}`,
      );

      // Make privCreator a private account
      const privRes = await privCreatorCtx.put('/api/users/me/privacy', {
        data: { isPrivate: true },
      });
      expect(privRes.status()).toBe(200);

      // 1. Creator logs in and opens Profile -> "关注包" tab
      const curatorEmail = makeEmail('sp-curator');
      const curator = await loginPageUser(
        page,
        curatorEmail,
        `策展达人_${suffix}`,
      );

      await page.goto(`/users/${encodeURIComponent(curator.id)}`, {
        waitUntil: 'networkidle',
      });
      await page.getByTestId('profile-tab-starter-packs').click();
      await expect(
        page.getByTestId('profile-starter-packs-panel'),
      ).toBeVisible();

      // Create starter pack via dialog
      await page.getByTestId('create-starter-pack-btn').click();
      const packTitle = `全栈精选关注包_${suffix}`;
      const packDesc = '推荐给新朋友的优质全栈与独立开发创作者清单';
      await page.getByTestId('starter-pack-title-input').fill(packTitle);
      await page.getByTestId('starter-pack-desc-input').fill(packDesc);

      // Search & add public creator
      await page
        .getByTestId('starter-pack-member-search')
        .fill(pubCreator.nickname);
      await page
        .getByTestId(`starter-pack-add-member-${pubCreator.id}`)
        .click();
      await expect(
        page.getByTestId(`starter-pack-selected-member-${pubCreator.id}`),
      ).toBeVisible();

      // Search & add private creator
      await page
        .getByTestId('starter-pack-member-search')
        .fill(privCreator.nickname);
      await page
        .getByTestId(`starter-pack-add-member-${privCreator.id}`)
        .click();
      await expect(
        page.getByTestId(`starter-pack-selected-member-${privCreator.id}`),
      ).toBeVisible();

      // Submit
      await page.getByTestId('starter-pack-submit-btn').click();

      // Verify card appears in ProfileView
      const packLink = page.getByRole('link', { name: new RegExp(packTitle) });
      await expect(packLink).toBeVisible();
      const href = await packLink.getAttribute('href');
      expect(href).toMatch(/^\/starter-packs\/.+/);
      const packId = decodeURIComponent((href ?? '').split('/')[2] ?? '');
      expect(packId.length).toBeGreaterThan(0);

      // Capture screenshot of ProfileView "关注包" tab
      await page.screenshot({
        path: '/tmp/starter-packs-profile-tab.png',
        fullPage: false,
      });

      // 2. Verify Edge SEO HTML (200 + OG tags for existing pack, 404 for missing pack)
      const seoRes = await page.request.get(`/starter-packs/${packId}`, {
        headers: { 'User-Agent': 'Twitterbot/1.0' },
      });
      expect(seoRes.status()).toBe(200);
      const seoHtml = await seoRes.text();
      expect(seoHtml).toContain(packTitle);
      expect(seoHtml).toContain('property="og:title"');
      expect(seoHtml).toContain('property="og:description"');

      const seo404 = await page.request.get(
        '/starter-packs/does-not-exist-pack-999',
        { headers: { 'User-Agent': 'Twitterbot/1.0' } },
      );
      expect(seo404.status()).toBe(404);

      // 3. Guest opens /starter-packs/:id in a fresh browser context
      const guestBrowserCtx = await browser.newContext({
        baseURL: origin,
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      });
      const guestPage = await guestBrowserCtx.newPage();
      try {
        await guestPage.goto(`/starter-packs/${packId}`, {
          waitUntil: 'networkidle',
        });
        await expect(
          guestPage.getByTestId('starter-pack-detail-view'),
        ).toBeVisible();
        await expect(
          guestPage.getByRole('heading', { name: packTitle }),
        ).toBeVisible();
        await expect(
          guestPage.getByTestId(`starter-pack-member-${pubCreator.id}`),
        ).toBeVisible();
        await expect(
          guestPage.getByTestId(`starter-pack-member-${privCreator.id}`),
        ).toBeVisible();

        // Capture screenshot of standalone shareable landing page
        await guestPage.screenshot({
          path: '/tmp/starter-packs-landing-page.png',
          fullPage: false,
        });

        // Guest clicks "一键复制分享链接"
        await guestPage.getByTestId('starter-pack-copy-link-btn').click();
        await expect(guestPage.getByText(/已复制关注包分享链接/)).toBeVisible();

        // Guest clicks "全部关注" -> guided to login dialog
        await guestPage.getByTestId('starter-pack-follow-all-btn').click();
        const emailInput = guestPage.locator('#auth-email');
        await expect(emailInput).toBeVisible();

        // Complete login inside the auth dialog
        const guestEmail = makeEmail('sp-guest');
        await emailInput.fill(guestEmail);
        await guestPage.getByRole('button', { name: '获取验证码' }).click();
        await guestPage.getByRole('button', { name: '一键填入' }).click();
        await guestPage.locator('#auth-nickname').fill(`访客_${suffix}`);
        await guestPage.getByRole('button', { name: '验证并登录' }).click();

        // After login, guest stays on /starter-packs/:id and follow-all executes automatically
        await expect(guestPage).toHaveURL(
          new RegExp(`/starter-packs/${packId}`),
        );
        const summaryBanner = guestPage.getByTestId(
          'starter-pack-follow-summary',
        );
        await expect(summaryBanner).toBeVisible({ timeout: 10_000 });
        await expect(summaryBanner).toContainText('已关注 1 位创作者');
        await expect(summaryBanner).toContainText(
          '已发送 1 份私密账号关注申请',
        );

        // Button transitions to disabled "已全部关注" and does not send duplicate follow-all requests
        const followAllBtn = guestPage.getByTestId(
          'starter-pack-follow-all-btn',
        );
        await expect(followAllBtn).toContainText('已全部关注');
        await expect(followAllBtn).toBeDisabled();

        // Capture screenshot of completed follow-all state
        await guestPage.screenshot({
          path: '/tmp/starter-packs-all-followed.png',
          fullPage: false,
        });

        // Verify 500 error renders retryable error card (not 404) and recovers on retry
        let shouldFail500 = true;
        await guestPage.route(
          `**/api/starter-packs/${encodeURIComponent(packId)}`,
          async (route) => {
            if (shouldFail500 && route.request().method() === 'GET') {
              await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: '服务端暂时异常，请稍后重试' }),
              });
              return;
            }
            await route.continue();
          },
        );
        await guestPage.reload({ waitUntil: 'networkidle' });
        const errorCard = guestPage.getByTestId('starter-pack-load-error');
        await expect(errorCard).toBeVisible();
        await expect(errorCard).toContainText('服务端暂时异常，请稍后重试');
        await expect(
          guestPage.getByTestId('starter-pack-not-found'),
        ).toHaveCount(0);

        await guestPage.screenshot({
          path: '/tmp/starter-packs-load-error.png',
          fullPage: false,
        });

        shouldFail500 = false;
        await guestPage.getByTestId('starter-pack-retry-btn').click();
        await expect(
          guestPage.getByTestId('starter-pack-detail-view'),
        ).toBeVisible();
        await expect(
          guestPage.getByRole('heading', { name: packTitle }),
        ).toBeVisible();

        // Verify 404 renders starter-pack-not-found
        await guestPage.goto('/starter-packs/does-not-exist-pack-999', {
          waitUntil: 'networkidle',
        });
        await expect(
          guestPage.getByTestId('starter-pack-not-found'),
        ).toBeVisible();
      } finally {
        await guestBrowserCtx.close();
      }

      // 4. Creator edits and deletes the starter pack via ConfirmDialog from ProfileView
      await page.getByTestId(`profile-starter-pack-edit-${packId}`).click();
      const updatedTitle = `全栈精选关注包_已更新_${suffix}`;
      await page.getByTestId('starter-pack-title-input').fill(updatedTitle);
      await page.getByTestId('starter-pack-submit-btn').click();
      await expect(
        page.getByRole('link', { name: new RegExp(updatedTitle) }),
      ).toBeVisible();

      // Open ConfirmDialog, cancel first to verify no deletion happens
      await page.getByTestId(`profile-starter-pack-delete-${packId}`).click();
      const profileDeleteDialog = page.getByTestId(
        'profile-starter-pack-delete-confirm-dialog',
      );
      await expect(profileDeleteDialog).toBeVisible();
      await expect(profileDeleteDialog).toContainText('删除后分享链接将失效');
      await page.screenshot({
        path: '/tmp/starter-packs-delete-confirm-dialog.png',
        fullPage: false,
      });
      await profileDeleteDialog.getByRole('button', { name: '取消' }).click();
      await expect(profileDeleteDialog).toHaveCount(0);
      await expect(
        page.getByTestId(`starter-pack-card-${packId}`),
      ).toBeVisible();

      // Confirm delete via ConfirmDialog
      await page.getByTestId(`profile-starter-pack-delete-${packId}`).click();
      await expect(profileDeleteDialog).toBeVisible();
      await profileDeleteDialog
        .getByRole('button', { name: '确认删除' })
        .click();
      await expect(page.getByTestId(`starter-pack-card-${packId}`)).toHaveCount(
        0,
      );
    } finally {
      await pubCreatorCtx.dispose();
      await privCreatorCtx.dispose();
    }
  });

  test('guest navigates via DiscoverSidebar to /starter-packs directory, verifies sitemap shards, creator SSR cross-links, and SPA title & 404 canonical sync', async ({
    browser,
    playwright,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:8787';
    const curatorCtx = await playwright.request.newContext({ baseURL: origin });
    const privCuratorCtx = await playwright.request.newContext({
      baseURL: origin,
    });
    const memberCtx = await playwright.request.newContext({ baseURL: origin });

    try {
      const suffix = Date.now().toString().slice(-5);
      const curator = await loginApiUser(
        curatorCtx,
        makeEmail('sp-seo-curator'),
        `SEO策展人_${suffix}`,
      );
      await loginApiUser(
        privCuratorCtx,
        makeEmail('sp-seo-priv-curator'),
        `私密策展人_${suffix}`,
      );
      await privCuratorCtx.put('/api/users/me/privacy', {
        data: { isPrivate: true },
      });
      const member = await loginApiUser(
        memberCtx,
        makeEmail('sp-seo-member'),
        `优质成员_${suffix}`,
      );

      // Seed valid public pack, 0-member pack, and private-creator pack
      const packTitle = `前端工程化关注包_${suffix}`;
      const validRes = await curatorCtx.post('/api/starter-packs', {
        data: {
          title: packTitle,
          description: '收录社区前端与全栈工程师',
          memberUserIds: [member.id],
        },
      });
      expect(validRes.status()).toBe(201);
      const validPackId = ((await validRes.json()) as { pack: { id: string } })
        .pack.id;

      const emptyRes = await curatorCtx.post('/api/starter-packs', {
        data: {
          title: `空关注包_${suffix}`,
          description: '暂无成员',
          memberUserIds: [],
        },
      });
      expect(emptyRes.status()).toBe(201);
      const emptyPackId = ((await emptyRes.json()) as { pack: { id: string } })
        .pack.id;

      const privPackRes = await privCuratorCtx.post('/api/starter-packs', {
        data: {
          title: `私密作者关注包_${suffix}`,
          description: '不应进入 sitemap',
          memberUserIds: [member.id],
        },
      });
      expect(privPackRes.status()).toBe(201);
      const privPackId = (
        (await privPackRes.json()) as { pack: { id: string } }
      ).pack.id;

      // 1. Verify sitemap.xml, sitemap-static.xml, and sitemap-starter-packs-1.xml
      const indexRes = await curatorCtx.get('/sitemap.xml');
      expect(indexRes.status()).toBe(200);
      const indexXml = await indexRes.text();
      expect(indexXml).toContain('/sitemap-starter-packs-1.xml');

      const staticRes = await curatorCtx.get('/sitemap-static.xml');
      expect(staticRes.status()).toBe(200);
      expect(await staticRes.text()).toContain('/starter-packs</loc>');

      const shardRes = await curatorCtx.get('/sitemap-starter-packs-1.xml');
      expect(shardRes.status()).toBe(200);
      const shardXml = await shardRes.text();
      expect(shardXml).toContain(`/starter-packs/${validPackId}</loc>`);
      expect(shardXml).not.toContain(emptyPackId);
      expect(shardXml).not.toContain(privPackId);

      // 2. Verify crawler SSR on /starter-packs, /users/:id, and /starter-packs/:id
      const dirSeoRes = await curatorCtx.get('/starter-packs', {
        headers: { 'User-Agent': 'Googlebot/2.1' },
      });
      expect(dirSeoRes.status()).toBe(200);
      const dirSeoHtml = await dirSeoRes.text();
      expect(dirSeoHtml).toContain('推荐关注包目录');
      expect(dirSeoHtml).toContain(`/starter-packs/${validPackId}`);
      expect(dirSeoHtml).toContain('BreadcrumbList');

      const userSeoRes = await curatorCtx.get(`/users/${curator.id}`, {
        headers: { 'User-Agent': 'Googlebot/2.1' },
      });
      expect(userSeoRes.status()).toBe(200);
      const userSeoHtml = await userSeoRes.text();
      expect(userSeoHtml).toContain('推荐关注包');
      expect(userSeoHtml).toContain(`/starter-packs/${validPackId}`);

      const detailSeoRes = await curatorCtx.get(
        `/starter-packs/${validPackId}`,
        { headers: { 'User-Agent': 'Googlebot/2.1' } },
      );
      expect(detailSeoRes.status()).toBe(200);
      const detailSeoHtml = await detailSeoRes.text();
      expect(detailSeoHtml).toContain('BreadcrumbList');
      expect(detailSeoHtml).toContain('itemListElement');
      expect(detailSeoHtml).toContain('href="/starter-packs"');

      const emptySeoRes = await curatorCtx.get(
        `/starter-packs/${emptyPackId}`,
        {
          headers: { 'User-Agent': 'Googlebot/2.1' },
        },
      );
      expect(emptySeoRes.status()).toBe(200);
      expect(await emptySeoRes.text()).toContain('noindex, follow');

      // 3. Guest visits /, clicks DiscoverSidebar native <a href="/starter-packs">, browses directory, and opens detail
      const guestCtx = await browser.newContext({
        baseURL: origin,
        viewport: { width: 1440, height: 900 },
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      });
      const guestPage = await guestCtx.newPage();
      try {
        await guestPage.goto('/', { waitUntil: 'networkidle' });
        const sidebarEntry = guestPage.getByTestId(
          'discover-starter-packs-btn',
        );
        await expect(sidebarEntry).toBeVisible();
        await expect(sidebarEntry).toHaveAttribute('href', '/starter-packs');

        // Clicking as guest navigates directly to /starter-packs without login modal
        await sidebarEntry.click();
        await expect(guestPage).toHaveURL(/\/starter-packs$/);
        await expect(
          guestPage.getByTestId('starter-packs-directory-view'),
        ).toBeVisible();
        await expect(guestPage.locator('#auth-email')).toHaveCount(0);
        await expect(
          guestPage.getByTestId(`starter-pack-directory-card-${validPackId}`),
        ).toBeVisible();
        await expect(guestPage).toHaveTitle(/推荐关注包目录/);

        await guestPage.screenshot({
          path: '/tmp/starter-packs-directory.png',
          fullPage: false,
        });

        // Click into detail page and verify SPA title & canonical sync
        await guestPage
          .getByTestId(`starter-pack-directory-card-${validPackId}`)
          .getByRole('link', { name: new RegExp(packTitle) })
          .click();
        await expect(guestPage).toHaveURL(
          new RegExp(`/starter-packs/${validPackId}$`),
        );
        await expect(
          guestPage.getByTestId('starter-pack-detail-view'),
        ).toBeVisible();
        await expect(guestPage).toHaveTitle(
          new RegExp(`${packTitle} - ${curator.nickname}的关注包`),
        );
        const validCanonical = await guestPage
          .locator('head link[rel="canonical"]')
          .getAttribute('href');
        expect(validCanonical).toContain(`/starter-packs/${validPackId}`);

        await guestPage.screenshot({
          path: '/tmp/starter-packs-detail.png',
          fullPage: false,
        });

        // Navigate to 404 starter pack and verify title & canonical removal
        await guestPage.goto('/starter-packs/does-not-exist-pack-999', {
          waitUntil: 'networkidle',
        });
        await expect(
          guestPage.getByTestId('starter-pack-not-found'),
        ).toBeVisible();
        await expect(guestPage).toHaveTitle(/关注包不存在/);
        await expect(
          guestPage.locator('head link[rel="canonical"]'),
        ).toHaveCount(0);
      } finally {
        await guestCtx.close();
      }
    } finally {
      await curatorCtx.dispose();
      await privCuratorCtx.dispose();
      await memberCtx.dispose();
    }
  });
});
