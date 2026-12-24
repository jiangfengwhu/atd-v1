import { type APIRequestContext, expect, test } from '@playwright/test';

const ADMIN_TEST_PASSWORD =
  process.env.ADMIN_INITIAL_PASSWORD || 'e2e-test-admin-password-2026';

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
  .serial('Admin security hardening and offset-paginated posts moderation', () => {
    test('1. 清空 Resend API Key 需要二次确认弹窗并在失败时于弹窗内提示错误', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const loginRes = await page.request.post('/api/admin/login', {
        data: { password: ADMIN_TEST_PASSWORD },
      });
      expect(loginRes.status()).toBe(200);

      // 先设置一个测试用 Resend API Key
      const seedKeyRes = await page.request.put('/api/admin/settings', {
        data: { resendApiKey: 're_test_confirm_dialog_123456' },
      });
      expect(seedKeyRes.status()).toBe(200);

      try {
        const putRequests: string[] = [];
        page.on('request', (req) => {
          if (
            req.method() === 'PUT' &&
            req.url().includes('/api/admin/settings')
          ) {
            putRequests.push(req.url());
          }
        });

        await page.goto('/admin?tab=settings');
        const clearBtn = page.getByTestId('admin-clear-resend-key-btn');
        await expect(clearBtn).toBeVisible({ timeout: 10000 });

        // 点击清空密钥仅弹出 ConfirmDialog，不直接发请求
        await clearBtn.click();
        const dialog = page.getByTestId(
          'admin-clear-resend-key-confirm-dialog',
        );
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText('503');
        expect(putRequests).toEqual([]);

        await page.screenshot({
          path: '/tmp/admin-clear-key-confirm-dialog.png',
        });

        // 点击取消关闭弹窗且不发请求
        await dialog.getByRole('button', { name: '取消' }).click();
        await expect(dialog).toBeHidden();
        expect(putRequests).toEqual([]);

        // 模拟清空失败时在弹窗内展示错误信息
        await page.route('**/api/admin/settings', async (route) => {
          if (route.request().method() === 'PUT') {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '模拟保存服务异常' }),
            });
            return;
          }
          await route.continue();
        });

        await clearBtn.click();
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: '确认清空密钥' }).click();
        await expect(dialog).toContainText('模拟保存服务异常');
        await expect(dialog).toBeVisible();

        // 恢复接口后再次确认清空成功
        await page.unroute('**/api/admin/settings');
        const clearRespPromise = page.waitForResponse(
          (res) =>
            res.url().includes('/api/admin/settings') &&
            res.request().method() === 'PUT',
        );
        await dialog.getByRole('button', { name: '确认清空密钥' }).click();
        expect((await clearRespPromise).status()).toBe(200);
        await expect(dialog).toBeHidden();
        await expect(page.getByText('已清空 Resend API Key')).toBeVisible();
        await expect(clearBtn).toHaveCount(0);
      } finally {
        await page.request.put('/api/admin/settings', {
          data: { resendApiKey: '' },
        });
      }
    });

    test('2. 改密表单强制校验确认密码非空与一致，且后端拒绝改回默认密码 admin', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const loginRes = await page.request.post('/api/admin/login', {
        data: { password: ADMIN_TEST_PASSWORD },
      });
      expect(loginRes.status()).toBe(200);

      // 验证硬编码默认密码 'admin' 无法登录
      const hardcodedAdminLoginRes = await page.request.post(
        '/api/admin/login',
        {
          data: { password: 'admin' },
        },
      );
      expect(hardcodedAdminLoginRes.status()).not.toBe(200);

      const pwdRequests: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'POST' &&
          req.url().includes('/api/admin/password')
        ) {
          pwdRequests.push(req.url());
        }
      });

      await page.goto('/admin?tab=settings');
      await expect(page.locator('#confirm-pwd')).toBeVisible({
        timeout: 10000,
      });
      await expect(page.locator('#confirm-pwd')).toHaveAttribute(
        'required',
        '',
      );

      // 确认密码留空 -> 阻止提交并显示明确中文提示
      await page.fill('#cur-pwd', ADMIN_TEST_PASSWORD);
      await page.fill('#new-pwd', 'StrongPass123!');
      await page.fill('#confirm-pwd', '');
      await page.getByRole('button', { name: '更新管理员密码' }).click();
      await expect(page.getByText('请再次输入确认新密码')).toBeVisible();
      expect(pwdRequests).toEqual([]);

      // 确认密码不一致 -> 阻止提交并显示明确中文提示
      await page.fill('#confirm-pwd', 'DifferentPass123!');
      await page.getByRole('button', { name: '更新管理员密码' }).click();
      await expect(page.getByText('两次输入的新密码不一致')).toBeVisible();
      expect(pwdRequests).toEqual([]);

      // 短于 12 位 -> 前端拦截
      await page.fill('#new-pwd', 'Short12345!');
      await page.fill('#confirm-pwd', 'Short12345!');
      await page.getByRole('button', { name: '更新管理员密码' }).click();
      await expect(
        page.getByText('新密码长度需在 12 到 128 个字符之间'),
      ).toBeVisible();
      expect(pwdRequests).toEqual([]);

      // 尝试将新密码设为 admin -> 前端拦截
      await page.fill('#new-pwd', 'admin');
      await page.fill('#confirm-pwd', 'admin');
      await page.getByRole('button', { name: '更新管理员密码' }).click();
      await expect(
        page.getByText('新密码不能设置为默认密码 admin'),
      ).toBeVisible();
      expect(pwdRequests).toEqual([]);

      // 后端直连 POST /api/admin/password 提交 newPassword: "admin" 返回 400
      const apiRes = await page.request.post('/api/admin/password', {
        data: { currentPassword: ADMIN_TEST_PASSWORD, newPassword: 'admin' },
      });
      expect(apiRes.status()).toBe(400);
    });

    test('3. 仪表盘初始化接口失败时展示错误横幅和重新加载按钮并支持恢复', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const loginRes = await page.request.post('/api/admin/login', {
        data: { password: ADMIN_TEST_PASSWORD },
      });
      expect(loginRes.status()).toBe(200);

      let failOnce = true;
      await page.route('**/api/admin/settings', async (route) => {
        if (failOnce && route.request().method() === 'GET') {
          failOnce = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '后端配置接口临时不可用' }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/admin');
      const errorBanner = page.getByTestId('admin-dashboard-error-banner');
      const retryBtn = page.getByTestId('admin-dashboard-retry-btn');
      await expect(errorBanner).toBeVisible({ timeout: 10000 });
      await expect(errorBanner).toContainText('后端配置接口临时不可用');
      await expect(retryBtn).toBeVisible();

      await page.screenshot({
        path: '/tmp/admin-dashboard-error-banner.png',
      });

      // 点击重新加载，接口恢复后错误横幅消失并正常渲染统计数据
      await retryBtn.click();
      await expect(errorBanner).toBeHidden({ timeout: 10000 });
      await expect(page.getByText('注册用户')).toBeVisible();
    });

    test('4. 超过 50 条帖子支持关键词搜索、分页浏览、查看原帖链接及末页删帖自动回退', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      const authorCtx = await browser.newContext();
      const createdPostIds: string[] = [];
      const tag = `adm_pg_${Date.now()}`;
      const oldestMarker = `${tag}_OLDEST_ITEM`;

      try {
        await loginUser(
          authorCtx.request,
          makeEmail('admin-posts-author'),
          `分页作者_${tag.slice(-4)}`,
        );

        // 先创建最旧的 1 条目标帖子
        const oldestRes = await authorCtx.request.post('/api/posts', {
          data: { content: `${oldestMarker} 这是超过50条之前的历史帖子` },
        });
        expect(oldestRes.status()).toBe(201);
        const oldestId = (await oldestRes.json()).post.id as string;
        createdPostIds.push(oldestId);

        // 再创建 51 条更新的帖子（总计 52 条属于该批次，超过 50 条上限）
        for (let batchStart = 1; batchStart <= 51; batchStart += 10) {
          const batchEnd = Math.min(51, batchStart + 9);
          const promises = [];
          for (let i = batchStart; i <= batchEnd; i += 1) {
            promises.push(
              authorCtx.request.post('/api/posts', {
                data: { content: `${tag} 批量审核测试帖子 #${i}` },
              }),
            );
          }
          const responses = await Promise.all(promises);
          for (const res of responses) {
            expect(res.status()).toBe(201);
            const json = (await res.json()) as { post: { id: string } };
            createdPostIds.push(json.post.id);
          }
        }

        const loginRes = await page.request.post('/api/admin/login', {
          data: { password: ADMIN_TEST_PASSWORD },
        });
        expect(loginRes.status()).toBe(200);

        await page.goto('/admin?tab=posts');
        const postsSection = page.getByTestId('admin-posts-section');
        await expect(postsSection).toBeVisible({ timeout: 10000 });
        await postsSection.scrollIntoViewIfNeeded();

        // 搜索该批次前缀（共 52 条 -> 3 页：20 + 20 + 12）
        const searchInput = page.getByTestId('admin-posts-search-input');
        const searchSubmit = page.getByTestId('admin-posts-search-submit');
        await searchInput.fill(tag);
        await searchSubmit.click();

        await expect(page.getByTestId('admin-posts-total-badge')).toContainText(
          '共 52 条',
          { timeout: 10000 },
        );
        await expect(
          page.getByTestId('admin-posts-pagination-info'),
        ).toContainText('第 1 / 3 页 · 共 52 条');

        await page.screenshot({
          path: '/tmp/admin-posts-pagination.png',
        });

        // 翻到第 2 页和第 3 页（浏览超过 50 条的历史帖子）
        await page.getByTestId('admin-posts-next-btn').click();
        await expect(
          page.getByTestId('admin-posts-pagination-info'),
        ).toContainText('第 2 / 3 页 · 共 52 条');

        await page.getByTestId('admin-posts-next-btn').click();
        await expect(
          page.getByTestId('admin-posts-pagination-info'),
        ).toContainText('第 3 / 3 页 · 共 52 条');
        await expect(page.getByTestId('admin-posts-next-btn')).toBeDisabled();

        // 在第 3 页找到最旧的帖子并验证“查看原帖”链接指向 /posts/<id>
        const oldestRow = page.getByTestId(`admin-post-row-${oldestId}`);
        await expect(oldestRow).toBeVisible();
        const viewLink = page.getByTestId(`admin-post-view-link-${oldestId}`);
        await expect(viewLink).toHaveAttribute('href', `/posts/${oldestId}`);
        await expect(viewLink).toContainText('查看原帖');

        // 精确搜索最旧帖子关键词可直接命中
        await searchInput.fill(oldestMarker);
        await searchSubmit.click();
        await expect(page.getByTestId('admin-posts-total-badge')).toContainText(
          '共 1 条',
        );
        await expect(oldestRow).toBeVisible();

        // 测试末页最后一条删帖后自动回退到上一页：先构造 21 条同前缀帖子（20 + 1）
        const fallbackTag = `adm_fb_${Date.now()}`;
        const fallbackIds: string[] = [];
        for (let batchStart = 1; batchStart <= 21; batchStart += 10) {
          const batchEnd = Math.min(21, batchStart + 9);
          const promises = [];
          for (let i = batchStart; i <= batchEnd; i += 1) {
            promises.push(
              authorCtx.request.post('/api/posts', {
                data: { content: `${fallbackTag} 末页回退测试 #${i}` },
              }),
            );
          }
          const responses = await Promise.all(promises);
          for (const res of responses) {
            expect(res.status()).toBe(201);
            const json = (await res.json()) as { post: { id: string } };
            fallbackIds.push(json.post.id);
            createdPostIds.push(json.post.id);
          }
        }

        await searchInput.fill(fallbackTag);
        await searchSubmit.click();
        await expect(
          page.getByTestId('admin-posts-pagination-info'),
        ).toContainText('第 1 / 2 页 · 共 21 条');

        await page.getByTestId('admin-posts-next-btn').click();
        await expect(
          page.getByTestId('admin-posts-pagination-info'),
        ).toContainText('第 2 / 2 页 · 共 21 条');

        // 删除第 2 页唯一一条帖子，验证自动回退到第 1 页且总数扣减为 20
        const lastPageDeleteBtn = postsSection
          .getByRole('button', { name: '下架删除' })
          .first();
        await lastPageDeleteBtn.click();
        const delDialog = page.getByTestId('admin-delete-post-confirm-dialog');
        await expect(delDialog).toBeVisible();
        await delDialog.getByRole('button', { name: '确认下架删除' }).click();
        await expect(delDialog).toBeHidden();

        await expect(
          page.getByTestId('admin-posts-pagination-info'),
        ).toContainText('第 1 / 1 页 · 共 20 条', { timeout: 10000 });
      } finally {
        // 清理所有测试帖子
        for (const id of createdPostIds) {
          await page.request.delete(`/api/admin/posts/${id}`).catch(() => {});
        }
        await authorCtx.close();
      }
    });
  });
