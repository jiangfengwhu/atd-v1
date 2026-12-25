import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, test } from '@playwright/test';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (
    filename: string,
  ) => {
    prepare: (sql: string) => {
      run: (...params: unknown[]) => unknown;
    };
    close: () => void;
  };
};
const fs = require('node:fs') as typeof import('node:fs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_TEST_PASSWORD =
  process.env.ADMIN_INITIAL_PASSWORD || 'e2e-test-admin-password-2026';

function findLocalD1SqlitePath(): string {
  const dir = path.resolve(
    __dirname,
    '../../.wrangler/state/v3/d1/miniflare-D1DatabaseObject',
  );
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((f) => path.join(dir, f));
  if (files.length === 0) {
    throw new Error(`No local D1 sqlite file found under ${dir}`);
  }
  return files[0];
}

function makeEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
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
  const { devCode } = (await sendRes.json()) as { devCode?: string };
  expect(devCode).toBeTruthy();

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const data = (await verifyRes.json()) as {
    user: { id: string; email: string; nickname: string };
  };
  return data.user;
}

test.describe('Admin settings load guard, template publish dialog error & report feedback', () => {
  test.describe.configure({ mode: 'serial' });

  test('1. 站点配置加载失败时锁定表单并阻止空值提交，点击重新加载后恢复解锁', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    let failSettingsOnce = true;
    const putSettingsRequests: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes('/api/admin/settings')) {
        putSettingsRequests.push(req.url());
      }
    });

    await page.route('**/api/admin/settings', async (route) => {
      if (failSettingsOnce && route.request().method() === 'GET') {
        failSettingsOnce = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '配置服务暂时不可用' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/admin?tab=settings');

    const guardBanner = page.getByTestId('admin-settings-load-guard');
    const reloadBtn = page.getByTestId('admin-settings-reload-btn');
    const saveBtn = page.getByTestId('admin-save-settings-btn');
    const apiKeyInput = page.locator('#resend-api-key');
    const fromEmailInput = page.locator('#resend-from-email');
    const siteNameInput = page.locator('#site-name');

    await expect(guardBanner).toBeVisible({ timeout: 10000 });
    await expect(guardBanner).toContainText('配置服务暂时不可用');
    await expect(reloadBtn).toBeVisible();
    await expect(apiKeyInput).toBeDisabled();
    await expect(fromEmailInput).toBeDisabled();
    await expect(siteNameInput).toBeDisabled();
    await expect(saveBtn).toBeDisabled();

    await page.screenshot({
      path: '/tmp/admin-settings-load-guard.png',
      animations: 'disabled',
    });

    // 关闭顶部横幅后，只要 settings 仍为 null，配置表单依然保持锁定
    const topBanner = page.getByTestId('admin-dashboard-error-banner');
    if (await topBanner.isVisible()) {
      await topBanner.getByRole('button', { name: '关闭提示' }).click();
      await expect(topBanner).toBeHidden();
    }
    await expect(guardBanner).toBeVisible();
    await expect(saveBtn).toBeDisabled();

    // 即使程序化触发表单 submit，前置校验也会拦截，不会发出 PUT /api/admin/settings
    await page.evaluate(() => {
      const form = document.querySelector(
        '[data-testid="admin-settings-section"] form',
      );
      if (form instanceof HTMLFormElement) {
        form.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
      }
    });
    expect(putSettingsRequests).toEqual([]);

    // 点击「重新加载配置」后恢复真实配置并解锁表单
    await reloadBtn.click();
    await expect(guardBanner).toBeHidden({ timeout: 10000 });
    await expect(apiKeyInput).toBeEnabled();
    await expect(fromEmailInput).toBeEnabled();
    await expect(siteNameInput).toBeEnabled();
    await expect(saveBtn).toBeEnabled();
    await expect(siteNameInput).not.toHaveValue('');
    expect(putSettingsRequests).toEqual([]);
  });

  test('2. 手动模板发帖失败时弹窗内直接展示错误，关闭重开后旧错误自动清空', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const loginRes = await page.request.post('/api/admin/login', {
      data: { password: ADMIN_TEST_PASSWORD },
    });
    expect(loginRes.status()).toBe(200);

    await page.route('**/api/admin/trends/sync', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Google Trends 上游接口超时' }),
      });
    });

    await page.goto('/admin?tab=trends');
    const triggerBtn = page.getByTestId('trends-manual-publish-templates-btn');
    await expect(triggerBtn).toBeVisible({ timeout: 10000 });

    await triggerBtn.click();
    const dialog = page.getByTestId(
      'admin-trends-publish-templates-confirm-dialog',
    );
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: '确认发布模板贴' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toContainText(
      'Google Trends 上游接口超时',
    );

    await page.screenshot({
      path: '/tmp/admin-template-publish-dialog-error.png',
      animations: 'disabled',
    });

    // 关闭弹窗后重新打开，旧错误必须已清空
    await dialog.getByRole('button', { name: '取消' }).click();
    await expect(dialog).toBeHidden();

    await triggerBtn.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await dialog.getByRole('button', { name: '取消' }).click();
  });

  test('3. 举报中心删帖/删评结案后同步递减统计卡片与帖子列表计数', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const authorCtx = await browser.newContext();
    const reporterCtx = await browser.newContext();
    const tag = `rep_sync_${Date.now()}`;
    const seededReportIds: string[] = [];

    try {
      await loginUser(
        authorCtx.request,
        makeEmail('rep-sync-author'),
        `同步作者_${tag.slice(-4)}`,
      );
      await loginUser(
        reporterCtx.request,
        makeEmail('rep-sync-reporter'),
        `同步举报人_${tag.slice(-4)}`,
      );

      const postRes = await authorCtx.request.post('/api/posts', {
        data: { content: `${tag} 举报删帖统计同步测试帖子` },
      });
      expect(postRes.status()).toBe(201);
      const postId = (await postRes.json()).post.id as string;

      const commentRes = await authorCtx.request.post(
        `/api/posts/${postId}/comments`,
        {
          data: { content: `${tag} 举报删评统计同步测试评论` },
        },
      );
      expect(commentRes.status()).toBe(201);
      const commentId = (await commentRes.json()).comment.id as string;

      const repCommentRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'comment',
          targetId: commentId,
          reasonCategory: 'harassment',
          details: '违规评论同步测试',
        },
      });
      expect(repCommentRes.status()).toBe(201);
      const commentReportId = (await repCommentRes.json()).report.id as string;
      seededReportIds.push(commentReportId);

      const repPostRes = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: postId,
          reasonCategory: 'spam',
          details: '违规帖子同步测试',
        },
      });
      expect(repPostRes.status()).toBe(201);
      const postReportId = (await repPostRes.json()).report.id as string;
      seededReportIds.push(postReportId);

      const loginRes = await page.request.post('/api/admin/login', {
        data: { password: ADMIN_TEST_PASSWORD },
      });
      expect(loginRes.status()).toBe(200);

      await page.goto('/admin?tab=reports');
      const postsStat = page.getByTestId('admin-stats-posts-count');
      const commentsStat = page.getByTestId('admin-stats-comments-count');
      const postsTabBadge = page.getByTestId('admin-tab-badge-posts');

      await expect(postsStat).toBeVisible({ timeout: 10000 });
      const initialPostsCount = Number.parseInt(
        (await postsStat.textContent()) ?? '0',
        10,
      );
      const initialCommentsCount = Number.parseInt(
        (await commentsStat.textContent()) ?? '0',
        10,
      );
      const initialPostsTotal = Number.parseInt(
        (await postsTabBadge.textContent()) ?? '0',
        10,
      );

      // 先执行删评并结案：commentsCount 减 1，postsCount 与 postsTotal 不变
      const commentCard = page.getByTestId(
        `admin-report-card-${commentReportId}`,
      );
      await expect(commentCard).toBeVisible({ timeout: 10000 });
      await commentCard
        .getByTestId(`report-delete-resolve-btn-${commentReportId}`)
        .click();
      const deleteDialog = page.getByTestId(
        'admin-delete-report-target-confirm-dialog',
      );
      await expect(deleteDialog).toBeVisible();
      await deleteDialog
        .getByRole('button', { name: '确认删除并结案' })
        .click();
      await expect(deleteDialog).toBeHidden({ timeout: 10000 });
      await expect(commentCard).toBeHidden({ timeout: 10000 });

      await expect(commentsStat).toHaveText(String(initialCommentsCount - 1));
      await expect(postsStat).toHaveText(String(initialPostsCount));
      await expect(postsTabBadge).toHaveText(String(initialPostsTotal));

      // 再执行删帖并结案：postsCount 与 postsTotal 同步减 1
      const postCard = page.getByTestId(`admin-report-card-${postReportId}`);
      await expect(postCard).toBeVisible({ timeout: 10000 });
      await postCard
        .getByTestId(`report-delete-resolve-btn-${postReportId}`)
        .click();
      await expect(deleteDialog).toBeVisible();
      await deleteDialog
        .getByRole('button', { name: '确认删除并结案' })
        .click();
      await expect(deleteDialog).toBeHidden({ timeout: 10000 });
      await expect(postCard).toBeHidden({ timeout: 10000 });

      await expect(postsStat).toHaveText(String(initialPostsCount - 1));
      await expect(postsTabBadge).toHaveText(String(initialPostsTotal - 1));

      // 切到内容管理标签页确认已删帖子已被移除
      await page.getByTestId('admin-tab-posts').click();
      await expect(page.getByTestId('admin-posts-section')).toBeVisible();
      await expect(
        page.getByText(`${tag} 举报删帖统计同步测试帖子`),
      ).toHaveCount(0);
    } finally {
      if (seededReportIds.length > 0) {
        const sqliteDb = new DatabaseSync(findLocalD1SqlitePath());
        try {
          const stmt = sqliteDb.prepare(
            'DELETE FROM content_reports WHERE id = ?',
          );
          for (const id of seededReportIds) {
            stmt.run(id);
          }
        } finally {
          sqliteDb.close();
        }
      }
      await authorCtx.close();
      await reporterCtx.close();
    }
  });

  test('4. 单条举报操作失败在卡片内展示行内错误，重试直接重发原操作，切换筛选自动清理', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const authorCtx = await browser.newContext();
    const reporterCtx = await browser.newContext();
    const tag = `rep_inline_${Date.now()}`;
    const seededReportIds: string[] = [];

    try {
      await loginUser(
        authorCtx.request,
        makeEmail('rep-inline-author'),
        `行内作者_${tag.slice(-4)}`,
      );
      await loginUser(
        reporterCtx.request,
        makeEmail('rep-inline-reporter'),
        `行内举报人_${tag.slice(-4)}`,
      );

      const post1Res = await authorCtx.request.post('/api/posts', {
        data: { content: `${tag} 行内重试测试帖子一` },
      });
      expect(post1Res.status()).toBe(201);
      const post1Id = (await post1Res.json()).post.id as string;

      const post2Res = await authorCtx.request.post('/api/posts', {
        data: { content: `${tag} 筛选清理测试帖子二` },
      });
      expect(post2Res.status()).toBe(201);
      const post2Id = (await post2Res.json()).post.id as string;

      const rep1Res = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: post1Id,
          reasonCategory: 'spam',
          details: '测试卡片内重试',
        },
      });
      expect(rep1Res.status()).toBe(201);
      const report1Id = (await rep1Res.json()).report.id as string;
      seededReportIds.push(report1Id);

      const rep2Res = await reporterCtx.request.post('/api/reports', {
        data: {
          targetType: 'post',
          targetId: post2Id,
          reasonCategory: 'other',
          details: '测试切换筛选清理行内报错',
        },
      });
      expect(rep2Res.status()).toBe(201);
      const report2Id = (await rep2Res.json()).report.id as string;
      seededReportIds.push(report2Id);

      const loginRes = await page.request.post('/api/admin/login', {
        data: { password: ADMIN_TEST_PASSWORD },
      });
      expect(loginRes.status()).toBe(200);

      let failReport1Once = true;
      const patchBodiesReport1: Array<Record<string, unknown>> = [];
      let listReportsGetCount = 0;

      page.on('request', (req) => {
        const url = new URL(req.url());
        if (req.method() === 'GET' && url.pathname === '/api/admin/reports') {
          listReportsGetCount += 1;
        }
      });

      await page.route(`**/api/admin/reports/${report1Id}`, async (route) => {
        if (route.request().method() === 'PATCH') {
          patchBodiesReport1.push(
            (route.request().postDataJSON() ?? {}) as Record<string, unknown>,
          );
          if (failReport1Once) {
            failReport1Once = false;
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '审核服务短暂波动，请重试' }),
            });
            return;
          }
        }
        await route.continue();
      });

      await page.route(`**/api/admin/reports/${report2Id}`, async (route) => {
        if (route.request().method() === 'PATCH') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '模拟二次审核失败' }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/admin?tab=reports');
      const card1 = page.getByTestId(`admin-report-card-${report1Id}`);
      const card2 = page.getByTestId(`admin-report-card-${report2Id}`);
      await expect(card1).toBeVisible({ timeout: 10000 });
      await expect(card2).toBeVisible({ timeout: 10000 });

      // 触发 report1 驳回忽略失败：顶部列表错误横幅不出现，卡片内出现行内错误与重试按钮
      await card1.getByTestId(`report-dismiss-btn-${report1Id}`).click();

      const inlineErr1 = card1.getByTestId(
        `admin-report-action-error-${report1Id}`,
      );
      const inlineRetry1 = card1.getByTestId(
        `admin-report-action-retry-btn-${report1Id}`,
      );
      await expect(inlineErr1).toBeVisible();
      await expect(inlineErr1).toContainText('审核服务短暂波动，请重试');
      await expect(inlineRetry1).toBeVisible();
      await expect(page.getByTestId('admin-reports-error-banner')).toHaveCount(
        0,
      );

      await card1.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: '/tmp/admin-report-inline-error.png',
        animations: 'disabled',
      });

      // 点击卡片内重试：重新发起 PATCH /api/admin/reports/${report1Id}（status: dismissed）而非仅刷新列表
      const getCountBeforeRetry = listReportsGetCount;
      expect(patchBodiesReport1.length).toBe(1);
      await inlineRetry1.click();

      await expect(card1).toBeHidden({ timeout: 10000 });
      expect(patchBodiesReport1.length).toBe(2);
      expect(patchBodiesReport1[1]).toMatchObject({
        status: 'dismissed',
        deleteTarget: false,
      });
      // 成功后才会调用 reloadReports 刷新列表
      expect(listReportsGetCount).toBe(getCountBeforeRetry + 1);

      // 触发 report2 驳回失败，然后切换筛选条件，验证行内错误自动清理
      await card2.getByTestId(`report-dismiss-btn-${report2Id}`).click();
      const inlineErr2 = card2.getByTestId(
        `admin-report-action-error-${report2Id}`,
      );
      await expect(inlineErr2).toBeVisible();
      await expect(inlineErr2).toContainText('模拟二次审核失败');

      await page.getByTestId('report-type-filter-post').click();
      await expect(card2).toBeVisible({ timeout: 10000 });
      await expect(inlineErr2).toHaveCount(0);
    } finally {
      if (seededReportIds.length > 0) {
        const sqliteDb = new DatabaseSync(findLocalD1SqlitePath());
        try {
          const stmt = sqliteDb.prepare(
            'DELETE FROM content_reports WHERE id = ?',
          );
          for (const id of seededReportIds) {
            stmt.run(id);
          }
        } finally {
          sqliteDb.close();
        }
      }
      await authorCtx.close();
      await reporterCtx.close();
    }
  });
});
