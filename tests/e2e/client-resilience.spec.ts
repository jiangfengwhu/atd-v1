import { type APIRequestContext, expect, test } from '@playwright/test';
import { openInlineComposer } from './helpers/composer';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginUser(
  request: APIRequestContext,
  email: string,
  nickname: string,
) {
  const sendRes = await request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const { devCode } = (await sendRes.json()) as { devCode: string };
  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  return (await verifyRes.json()) as {
    user: { id: string; nickname: string; email: string };
  };
}

test.describe
  .serial('Client resilience, session recovery & fallbacks', () => {
    test('1. 社区写操作返回 401 时自动清理假登录态、提示一次并拉起登录弹窗', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const email = makeEmail('resilience-401');
      await loginUser(page.request, email, '韧性测试用户');

      await page.goto('/');
      const inlineTextarea = await openInlineComposer(page);

      // Intercept POST /api/posts to simulate expired session 401
      let intercepted401 = false;
      await page.route('**/api/posts', async (route) => {
        if (route.request().method() === 'POST' && !intercepted401) {
          intercepted401 = true;
          await route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ error: '登录状态已过期' }),
          });
          return;
        }
        await route.continue();
      });

      const draftText = `会话过期恢复测试草稿 ${Date.now()}`;
      await inlineTextarea.fill(draftText);
      await page.getByRole('button', { name: '发布', exact: true }).click();

      // Global 401 handler should toast once and open AuthDialog
      await expect(page.getByText('登录状态已过期，请重新登录')).toBeVisible({
        timeout: 5000,
      });
      await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 });
      expect(intercepted401).toBe(true);
    });

    test('2. 管理后台任意接口返回 401 时自动退回管理员登录界面并提示会话过期', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const loginRes = await page.request.post('/api/admin/login', {
        data: {
          password:
            process.env.ADMIN_INITIAL_PASSWORD ||
            'e2e-test-admin-password-2026',
        },
      });
      expect(loginRes.status()).toBe(200);

      await page.goto('/admin?tab=settings');
      await expect(page.getByText('社区管理后台')).toBeVisible({
        timeout: 10000,
      });

      // Simulate expired admin session on settings save
      await page.route('**/api/admin/settings', async (route) => {
        if (route.request().method() === 'PUT') {
          await route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ error: '管理员登录已过期' }),
          });
          return;
        }
        await route.continue();
      });

      await page.getByRole('button', { name: '保存配置' }).click();

      // AdminPage should automatically return to login view with expiration message
      await expect(page.getByLabel('管理员密码')).toBeVisible({
        timeout: 5000,
      });
      await expect(
        page.getByText('管理员会话已过期，请重新登录'),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/resilience-admin-401-recovery.png',
      });
    });

    test('3. 离线切换展示顶部非阻塞横幅，恢复联网后提示已恢复并自动收起', async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/');
      await expect(page.getByTestId('feed-sort-bar')).toBeVisible({
        timeout: 10000,
      });

      // Switch browser offline
      await context.setOffline(true);
      const banner = page.getByTestId('network-status-banner');
      await expect(banner).toBeVisible({ timeout: 5000 });
      await expect(banner).toHaveAttribute('role', 'status');
      await expect(banner).toHaveAttribute('data-network-state', 'offline');
      await expect(banner).toContainText('当前处于离线状态');

      await page.screenshot({
        path: '/tmp/resilience-offline-banner.png',
      });

      // Switch back online
      await context.setOffline(false);
      await expect(banner).toHaveAttribute(
        'data-network-state',
        'reconnected',
        {
          timeout: 5000,
        },
      );
      await expect(banner).toContainText('网络已恢复连接');

      // Auto-dismisses after ~3.5s
      await expect(banner).toBeHidden({ timeout: 6000 });
    });

    test('4. 慢网直达需登录路由展示结构化骨架而非白屏，点击懒加载弹窗展示加载遮罩', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });

      // Delay /api/auth/me to observe pre-auth skeleton on /bookmarks
      let releaseMe: () => void = () => {};
      const meHold = new Promise<void>((resolve) => {
        releaseMe = resolve;
      });

      await page.route('**/api/auth/me', async (route) => {
        await meHold;
        await route.continue();
      });

      await page.goto('/bookmarks');
      const skeleton = page.getByTestId('view-loading-skeleton');
      await expect(skeleton).toBeVisible({ timeout: 5000 });
      await expect(skeleton).toHaveAttribute('aria-busy', 'true');
      await expect(skeleton).toHaveAttribute('role', 'status');

      await page.screenshot({
        path: '/tmp/resilience-auth-route-skeleton.png',
      });

      releaseMe();
      await expect(page.getByText('登录后查看个人收藏')).toBeVisible({
        timeout: 8000,
      });

      // Delay AuthDialog chunk to observe DialogLoadingFallback
      let releaseChunk: () => void = () => {};
      const chunkHold = new Promise<void>((resolve) => {
        releaseChunk = resolve;
      });
      await page.route('**/assets/AuthDialog-*.js', async (route) => {
        await chunkHold;
        await route.continue();
      });

      await page.getByRole('button', { name: '立即登录' }).click();
      const dialogFallback = page.getByTestId('dialog-loading-fallback');
      await expect(dialogFallback).toBeVisible({ timeout: 5000 });
      await expect(dialogFallback).toHaveAttribute('aria-busy', 'true');

      releaseChunk();
      await expect(page.getByRole('dialog')).toBeVisible({ timeout: 8000 });
    });

    test('5. 弹窗分包加载失败时由局部 ErrorBoundary 隔离并支持安全关闭，主页面不受影响', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/');
      await expect(page.getByTestId('feed-sort-bar')).toBeVisible({
        timeout: 10000,
      });

      // Abort AuthDialog chunk load to simulate stale deployment hash
      await page.route('**/assets/AuthDialog-*.js', async (route) => {
        await route.abort('failed');
      });

      await page.getByRole('button', { name: '登录' }).first().click();

      const dialogError = page.getByTestId('error-boundary-dialog');
      await expect(dialogError).toBeVisible({ timeout: 5000 });
      await expect(dialogError).toContainText('检测到页面资源更新');
      await expect(
        dialogError.getByRole('button', { name: '刷新页面' }),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/resilience-dialog-error-boundary.png',
      });

      // Safely close dialog boundary; feed & navigation stay completely usable
      await dialogError
        .getByRole('button', { name: '关闭', exact: true })
        .click();
      await expect(dialogError).toBeHidden();
      await expect(page.getByTestId('feed-sort-bar')).toBeVisible();
    });

    test('6. 懒加载兜底分包同时失效时仍通过内联零依赖兜底安全恢复，不白屏不二次崩溃', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/');
      await expect(page.getByTestId('feed-sort-bar')).toBeVisible({
        timeout: 10000,
      });

      // Abort both AuthDialog and ErrorBoundaryFallback chunks to simulate full offline/stale deploy
      await page.route('**/assets/AuthDialog-*.js', async (route) => {
        await route.abort('failed');
      });
      await page.route(
        '**/assets/ErrorBoundaryFallback-*.js',
        async (route) => {
          await route.abort('failed');
        },
      );

      await page.getByRole('button', { name: '登录' }).first().click();

      const dialogError = page.getByTestId('error-boundary-dialog');
      await expect(dialogError).toBeVisible({ timeout: 5000 });
      await expect(dialogError).toHaveAttribute('role', 'alertdialog');
      await expect(dialogError).toContainText('检测到页面资源更新');
      await expect(
        dialogError.getByRole('button', { name: '刷新页面' }),
      ).toBeVisible();

      await page.screenshot({
        path: '/tmp/resilience-inline-fallback-recovery.png',
      });

      await dialogError
        .getByRole('button', { name: '关闭', exact: true })
        .click();
      await expect(dialogError).toBeHidden();
      await expect(page.getByTestId('feed-sort-bar')).toBeVisible();
    });

    test('7. 信息流配图灯箱与投票卡片分片失败时局部隔离降级，不中断列表浏览', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const email = makeEmail('resilience-feed-lazy');
      await loginUser(page.request, email, '信息流容错测试');

      const pollText = `信息流投票容错测试 ${Date.now()}`;
      const createPollRes = await page.request.post('/api/posts', {
        data: {
          content: pollText,
          visibility: 'public',
          poll: {
            options: ['选项甲', '选项乙'],
            multiple: false,
            durationSeconds: 86400,
          },
        },
      });
      expect(createPollRes.status()).toBe(201);

      await page.route('**/assets/PostPollCard-*.js', async (route) => {
        await route.abort('failed');
      });
      await page.route('**/assets/ImageLightboxDialog-*.js', async (route) => {
        await route.abort('failed');
      });

      await page.goto('/');
      await expect(page.getByText(pollText)).toBeVisible({ timeout: 10000 });

      const sectionError = page.getByTestId('error-boundary-section').first();
      await expect(sectionError).toBeVisible({ timeout: 5000 });
      await expect(sectionError).toContainText('投票卡片加载失败');

      await page.screenshot({
        path: '/tmp/resilience-feed-poll-section-boundary.png',
      });

      const firstImageTrigger = page
        .getByTestId('post-image-lightbox-trigger')
        .first();
      await expect(firstImageTrigger).toBeVisible({ timeout: 5000 });
      await firstImageTrigger.click();
      const dialogError = page.getByTestId('error-boundary-dialog');
      await expect(dialogError).toBeVisible({ timeout: 5000 });
      await expect(dialogError).toContainText('图片预览加载失败');

      await page.screenshot({
        path: '/tmp/resilience-lightbox-dialog-boundary.png',
      });

      await dialogError
        .getByRole('button', { name: '关闭', exact: true })
        .click();
      await expect(dialogError).toBeHidden();
      await expect(page.getByText(pollText)).toBeVisible();
    });
  });
