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

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  return verifyJson.user;
}

test.describe
  .serial('删除二次确认与通知切换标签不自动已读', () => {
    test('1. PostDetailDialog 删除前强制弹出 ConfirmDialog，支持取消、Escape、错误提示与确认删除', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await loginUser(
        page.request,
        makeEmail('del-confirm-author'),
        '作者小明',
      );

      const postContent = `删除确认弹窗测试动态-${Date.now()}`;
      const createRes = await page.request.post('/api/posts', {
        data: { content: postContent },
      });
      expect(createRes.status()).toBe(201);
      const postId = (await createRes.json()).post.id as string;

      const deleteRequests: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'DELETE' &&
          req.url().includes(`/api/posts/${postId}`)
        ) {
          deleteRequests.push(req.url());
        }
      });

      await page.goto(`/posts/${postId}`);
      const deleteBtn = page.getByRole('button', { name: '删除', exact: true });
      await expect(deleteBtn).toBeVisible({ timeout: 10000 });

      // 点击删除应打开确认弹窗且不发送 DELETE 请求
      await deleteBtn.click();
      const confirmDialog = page.getByTestId('delete-post-confirm-dialog');
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText('确认删除这条动态？');
      expect(deleteRequests).toEqual([]);

      // 点击取消关闭弹窗，动态完好无损
      await confirmDialog.getByRole('button', { name: '取消' }).click();
      await expect(confirmDialog).toBeHidden();
      expect(deleteRequests).toEqual([]);
      expect((await page.request.get(`/api/posts/${postId}`)).status()).toBe(
        200,
      );

      // 再次打开并按 Escape，仅关闭确认弹窗且不删除动态
      await deleteBtn.click();
      await expect(confirmDialog).toBeVisible();
      await expect(
        confirmDialog.getByRole('button', { name: '取消' }),
      ).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(confirmDialog).toBeHidden();
      await expect(deleteBtn).toBeVisible();
      expect(deleteRequests).toEqual([]);
      expect((await page.request.get(`/api/posts/${postId}`)).status()).toBe(
        200,
      );

      // 模拟删除失败：保持弹窗打开并展示内联错误提示
      await page.route(`**/api/posts/${postId}`, async (route) => {
        if (route.request().method() === 'DELETE') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '服务器临时错误，请重试' }),
          });
          return;
        }
        await route.continue();
      });

      await deleteBtn.click();
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog.getByRole('alert')).toContainText(
        '服务器临时错误，请重试',
      );

      // 恢复路由后再次点击确认删除，执行真实删除
      await page.unroute(`**/api/posts/${postId}`);
      const deleteRespPromise = page.waitForResponse(
        (res) =>
          res.url().includes(`/api/posts/${postId}`) &&
          res.request().method() === 'DELETE',
      );
      await confirmDialog.getByRole('button', { name: '确认删除' }).click();
      expect((await deleteRespPromise).status()).toBe(200);
      await expect(confirmDialog).toBeHidden();

      // 验证后端已永久删除
      expect((await page.request.get(`/api/posts/${postId}`)).status()).toBe(
        404,
      );
    });

    test('2. AdminPage 下架删除前弹出含动态预览与作者昵称的 ConfirmDialog', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const authorCtx = await browser.newContext();
      try {
        const authorNickname = `审核测试作者${Date.now().toString().slice(-4)}`;
        await loginUser(
          authorCtx.request,
          makeEmail('admin-del-author'),
          authorNickname,
        );
        const postContent = `管理员下架二次确认测试内容-${Date.now()}`;
        const createRes = await authorCtx.request.post('/api/posts', {
          data: { content: postContent },
        });
        expect(createRes.status()).toBe(201);
        const postId = (await createRes.json()).post.id as string;

        // 管理员登录
        const loginRes = await page.request.post('/api/admin/login', {
          data: { password: 'admin' },
        });
        expect(loginRes.status()).toBe(200);

        const adminDeleteRequests: string[] = [];
        page.on('request', (req) => {
          if (
            req.method() === 'DELETE' &&
            req.url().includes(`/api/admin/posts/${postId}`)
          ) {
            adminDeleteRequests.push(req.url());
          }
        });

        await page.goto('/admin');
        const postRow = page
          .locator('div', { hasText: postContent })
          .filter({
            has: page.getByRole('button', { name: '下架删除' }),
          })
          .last();
        await expect(postRow).toBeVisible({ timeout: 10000 });

        // 点击下架删除打开确认弹窗，展示预览与作者昵称，且不发请求
        await postRow.getByRole('button', { name: '下架删除' }).click();
        const confirmDialog = page.getByTestId(
          'admin-delete-post-confirm-dialog',
        );
        await expect(confirmDialog).toBeVisible();
        await expect(confirmDialog).toContainText(authorNickname);
        await expect(confirmDialog).toContainText(postContent);
        expect(adminDeleteRequests).toEqual([]);

        // 点击取消关闭弹窗，动态仍在列表中
        await confirmDialog.getByRole('button', { name: '取消' }).click();
        await expect(confirmDialog).toBeHidden();
        await expect(postRow).toBeVisible();
        expect(adminDeleteRequests).toEqual([]);

        // 再次点击下架删除并确认，完成下架
        await postRow.getByRole('button', { name: '下架删除' }).click();
        await expect(confirmDialog).toBeVisible();
        const deleteRespPromise = page.waitForResponse(
          (res) =>
            res.url().includes(`/api/admin/posts/${postId}`) &&
            res.request().method() === 'DELETE',
        );
        await confirmDialog
          .getByRole('button', { name: '确认下架删除' })
          .click();
        expect((await deleteRespPromise).status()).toBe(200);
        await expect(confirmDialog).toBeHidden();
        await expect(page.getByText(postContent)).toHaveCount(0);
      } finally {
        await authorCtx.close();
      }
    });

    test('3. NotificationsView 切换标签不触发已读，单条打开与全部标为已读正常工作', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const actorCtx = await browser.newContext();
      try {
        const userA = await loginUser(
          page.request,
          makeEmail('notif-no-autoread-a'),
          '通知接收者',
        );
        await loginUser(
          actorCtx.request,
          makeEmail('notif-no-autoread-b'),
          '互动好友',
        );

        const postRes = await page.request.post('/api/posts', {
          data: { content: `通知不自动已读测试帖-${Date.now()}` },
        });
        expect(postRes.status()).toBe(201);
        const postId = (await postRes.json()).post.id as string;

        expect(
          (
            await actorCtx.request.post(`/api/users/${userA.id}/follow`)
          ).status(),
        ).toBe(200);
        expect(
          (await actorCtx.request.post(`/api/posts/${postId}/like`)).status(),
        ).toBe(200);
        const commentText = `验证未读保持评论-${Date.now()}`;
        expect(
          (
            await actorCtx.request.post(`/api/posts/${postId}/comments`, {
              data: { content: commentText },
            })
          ).status(),
        ).toBe(201);

        await page.goto('/notifications');
        await expect(page.getByText(commentText)).toBeVisible({
          timeout: 10000,
        });
        await expect(
          page.getByText('点击对应分类即可一键标为已读'),
        ).toHaveCount(0);

        const readCalls: string[] = [];
        const onReq = (req: { url: () => string; method: () => string }) => {
          if (
            req.method() === 'POST' &&
            req.url().includes('/api/notifications/read')
          ) {
            readCalls.push(req.url());
          }
        };
        page.on('request', onReq);

        // 依次切换 评论 / 点赞 / 关注 / 全部 标签
        await page.getByRole('tab', { name: /评论/ }).click();
        await expect(page.getByText(commentText)).toBeVisible();
        await expect(
          page.getByRole('img', { name: '未读' }).first(),
        ).toBeVisible();

        await page.getByRole('tab', { name: /点赞/ }).click();
        await expect(
          page.getByRole('img', { name: '未读' }).first(),
        ).toBeVisible();

        await page.getByRole('tab', { name: /关注/ }).click();
        await expect(
          page.getByRole('img', { name: '未读' }).first(),
        ).toBeVisible();

        await page.getByRole('tab', { name: /全部/ }).click();
        await expect(page.getByText(commentText)).toBeVisible();

        page.off('request', onReq);
        expect(readCalls).toEqual([]);

        // 未读总数仍为 3
        const beforeOpen = await (
          await page.request.get('/api/notifications/unread-count')
        ).json();
        expect(beforeOpen.notificationsUnread).toBe(3);

        // 打开单条未读评论通知 -> 仅该条标为已读，剩余 2 条未读
        const singleReadPromise = page.waitForResponse(
          (res) =>
            res.url().includes('/api/notifications/read') &&
            res.request().method() === 'POST',
        );
        await page.getByText(commentText).click();
        expect((await singleReadPromise).status()).toBe(200);

        await expect
          .poll(
            async () =>
              (
                await (
                  await page.request.get('/api/notifications/unread-count')
                ).json()
              ).notificationsUnread,
          )
          .toBe(2);

        // 返回通知列表后点击「全部标为已读」 -> 清除全部未读
        await page
          .getByTestId('post-detail-view')
          .getByRole('button', { name: '返回' })
          .click();
        const markAllBtn = page.getByRole('button', { name: '全部标为已读' });
        await expect(markAllBtn).toBeEnabled();
        await markAllBtn.click();

        await expect
          .poll(
            async () =>
              (
                await (
                  await page.request.get('/api/notifications/unread-count')
                ).json()
              ).notificationsUnread,
          )
          .toBe(0);
      } finally {
        await actorCtx.close();
      }
    });
  });
