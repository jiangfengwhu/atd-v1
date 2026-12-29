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
          data: {
            password:
              process.env.ADMIN_INITIAL_PASSWORD ||
              'e2e-test-admin-password-2026',
          },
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

        await page.goto('/admin?tab=posts');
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

    test('4. 通知中心展示转发与引用正文预览，单条已读失败回滚且已删除动态成功后才提示', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const actorCtx = await browser.newContext();
      try {
        await loginUser(
          page.request,
          makeEmail('notif-preview-author'),
          '动态作者',
        );
        const actor = await loginUser(
          actorCtx.request,
          makeEmail('notif-preview-actor'),
          '转发引用好友',
        );

        const origContent = `被转发和引用的原创动态内容-${Date.now()}`;
        const origRes = await page.request.post('/api/posts', {
          data: { content: origContent },
        });
        expect(origRes.status()).toBe(201);
        const origPostId = (await origRes.json()).post.id as string;

        // 1) 好友转发原动态
        expect(
          (
            await actorCtx.request.post(`/api/posts/${origPostId}/repost`)
          ).status(),
        ).toBe(200);

        // 2) 好友引用转发原动态并附上评语
        const quoteComment = `非常有启发性的观点，强烈推荐阅读-${Date.now()}`;
        expect(
          (
            await actorCtx.request.post('/api/posts', {
              data: {
                content: quoteComment,
                quotedPostId: origPostId,
              },
            })
          ).status(),
        ).toBe(201);

        // 3) 注入一条原动态已删除（post: null）的未读通知，模拟跨会话/历史删帖通知
        const deletedNotifId = `notif-deleted-rollback-${Date.now()}`;
        const deletedCommentPreview = `已删动态上的评论-${Date.now()}`;
        await page.route('**/api/notifications?*', async (route) => {
          const response = await route.fetch();
          const url = new URL(route.request().url());
          const typeParam = url.searchParams.get('type');
          if (!typeParam || typeParam === 'all') {
            const json = await response.json();
            const deletedItem = {
              id: deletedNotifId,
              type: 'comment',
              isRead: false,
              contentPreview: deletedCommentPreview,
              createdAt: new Date().toISOString(),
              actor: {
                id: actor.id,
                nickname: actor.nickname,
                avatarSeed: 'deleted-actor',
                avatarUrl: '',
              },
              post: null,
              commentId: 'deleted-comment-id',
            };
            json.notifications = [deletedItem, ...(json.notifications ?? [])];
            json.total = (json.total ?? 0) + 1;
            json.unreadCount = (json.unreadCount ?? 0) + 1;
            await route.fulfill({
              response,
              contentType: 'application/json',
              body: JSON.stringify(json),
            });
            return;
          }
          await route.fulfill({ response });
        });

        await page.goto('/notifications');

        // 验证引用通知展示引用评语气泡
        const quoteCard = page
          .locator('article')
          .filter({
            has: page.getByText('引用转发了你的动态', { exact: true }),
          })
          .first();
        await expect(quoteCard).toBeVisible({ timeout: 10000 });
        await expect(quoteCard).toContainText(quoteComment);

        // 验证转发通知展示被转发原动态摘要
        const repostCard = page
          .locator('article')
          .filter({ has: page.getByText('转发了你的动态', { exact: true }) })
          .first();
        await expect(repostCard).toBeVisible();
        await expect(repostCard).toContainText(origContent);

        // 切换到「转发」与「引用」标签也能正确展示对应预览
        await page.getByRole('tab', { name: /转发/ }).click();
        await expect(
          page
            .locator('article')
            .filter({ has: page.getByText('转发了你的动态', { exact: true }) })
            .first(),
        ).toContainText(origContent);

        await page.getByRole('tab', { name: /引用/ }).click();
        await expect(
          page
            .locator('article')
            .filter({
              has: page.getByText('引用转发了你的动态', { exact: true }),
            })
            .first(),
        ).toContainText(quoteComment);

        // 切回「全部」测试已删除动态的单条已读失败回滚与成功提示时机
        await page.getByRole('tab', { name: /全部/ }).click();
        const deletedCard = page
          .locator('article[data-deleted-post="true"]')
          .first();
        await expect(deletedCard).toBeVisible({ timeout: 10000 });
        await expect(
          deletedCard.getByRole('img', { name: '未读' }),
        ).toBeVisible();
        await expect(
          deletedCard.getByRole('button', { name: '标为已读' }),
        ).toBeVisible();

        // 拦截 POST /api/notifications/read 返回 500
        await page.route('**/api/notifications/read', async (route) => {
          if (route.request().method() === 'POST') {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '通知服务暂时不可用' }),
            });
            return;
          }
          await route.continue();
        });

        await deletedCard.getByRole('button', { name: '标为已读' }).click();

        // 失败后应展示错误横幅、回滚未读状态与「标为已读」按钮，且不弹出已读成功提示
        await expect(page.getByText('通知服务暂时不可用')).toBeVisible();
        await expect(
          deletedCard.getByRole('img', { name: '未读' }),
        ).toBeVisible();
        await expect(
          deletedCard.getByRole('button', { name: '标为已读' }),
        ).toBeVisible();
        await expect(page.getByText('原动态已被删除，已标为已读')).toHaveCount(
          0,
        );

        await page.screenshot({
          path: '/tmp/notifications-preview-and-rollback.png',
          fullPage: false,
        });

        // 取消 500 拦截，改为可控延迟以验证请求返回前不弹出成功提示
        await page.unroute('**/api/notifications/read');
        let releaseRead!: () => void;
        const readGate = new Promise<void>((resolve) => {
          releaseRead = resolve;
        });
        let readRequested = false;

        await page.route('**/api/notifications/read', async (route) => {
          if (route.request().method() === 'POST') {
            readRequested = true;
            await readGate;
          }
          await route.continue();
        });

        await deletedCard.getByRole('button', { name: '标为已读' }).click();
        await expect.poll(() => readRequested).toBe(true);
        // 请求尚未返回，不应提前弹出成功提示
        await expect(page.getByText('原动态已被删除，已标为已读')).toHaveCount(
          0,
        );

        // 放行请求，成功后应弹出提示并清除未读状态与错误横幅
        const readRespPromise = page.waitForResponse(
          (res) =>
            res.url().includes('/api/notifications/read') &&
            res.request().method() === 'POST',
        );
        releaseRead();
        expect((await readRespPromise).status()).toBe(200);
        await page.unroute('**/api/notifications/read');

        await expect(
          page.getByText('原动态已被删除，已标为已读'),
        ).toBeVisible();
        await expect(page.getByText('通知服务暂时不可用')).toHaveCount(0);
        await expect(
          deletedCard.getByRole('img', { name: '未读' }),
        ).toHaveCount(0);
        await expect(
          deletedCard.getByRole('button', { name: '标为已读' }),
        ).toHaveCount(0);
      } finally {
        await actorCtx.close();
      }
    });

    test('5. 通知中心按筛选标签动态渲染空状态文案并覆盖全部六类互动', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await loginUser(
        page.request,
        makeEmail('notif-empty-state'),
        '空状态测试用户',
      );

      await page.goto('/notifications');

      // 「全部」标签应覆盖点赞、评论、转发、引用、@提及与关注六类互动
      await expect(page.getByText('暂无相关通知')).toBeVisible({
        timeout: 10000,
      });
      await expect(
        page.getByText(
          '当有朋友点赞、评论、转发、引用、@提及你或关注你时，这里会第一时间收到提醒',
        ),
      ).toBeVisible();

      const tabExpectations: Array<{
        tabName: string;
        title: string;
        description: string;
      }> = [
        {
          tabName: '@提及',
          title: '暂无 @提及通知',
          description:
            '当有朋友在动态或评论中 @提及你时，这里会第一时间收到提醒',
        },
        {
          tabName: '评论',
          title: '暂无评论通知',
          description: '当有朋友评论你的动态时，这里会第一时间收到提醒',
        },
        {
          tabName: '点赞',
          title: '暂无点赞通知',
          description: '当有朋友赞了你的动态时，这里会第一时间收到提醒',
        },
        {
          tabName: '转发',
          title: '暂无转发通知',
          description: '当有朋友转发你的动态时，这里会第一时间收到提醒',
        },
        {
          tabName: '引用',
          title: '暂无引用通知',
          description: '当有朋友引用转发你的动态时，这里会第一时间收到提醒',
        },
        {
          tabName: '关注',
          title: '暂无关注通知',
          description: '当有朋友关注你时，这里会第一时间收到提醒',
        },
      ];

      for (const item of tabExpectations) {
        await page
          .getByRole('tab', { name: item.tabName, exact: true })
          .click();
        await expect(page.getByText(item.title)).toBeVisible();
        await expect(page.getByText(item.description)).toBeVisible();
        if (item.tabName === '引用') {
          await page.screenshot({
            path: '/tmp/notifications-empty-state-quote.png',
            fullPage: false,
          });
        }
      }
    });

    test('6. 主通知流支持单条卡片移除、清空通知二次确认弹窗取消与确认及未读角标同步', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const actorCtx = await browser.newContext();
      try {
        const userA = await loginUser(
          page.request,
          makeEmail('notif-dismiss-a'),
          '通知清理接收者',
        );
        await loginUser(
          actorCtx.request,
          makeEmail('notif-dismiss-b'),
          '通知清理互动者',
        );

        const postRes = await page.request.post('/api/posts', {
          data: { content: `通知移除与清空测试帖-${Date.now()}` },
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
        const commentText = `待移除单条评论-${Date.now()}`;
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
        await expect(page.getByText('3 条未读', { exact: true })).toBeVisible();

        const clearBtn = page.getByTestId('notifications-clear-all-btn');
        await expect(clearBtn).toBeEnabled();

        await page.screenshot({
          path: '/tmp/notifications-before-dismiss.png',
          fullPage: false,
        });

        // 1) 点击单条评论通知卡片上的移除按钮：不触发跳转、卡片消失、未读数同步减 1
        const commentCard = page
          .locator('article')
          .filter({ hasText: commentText })
          .first();
        const dismissRespPromise = page.waitForResponse(
          (res) =>
            res.url().includes('/api/notifications/') &&
            res.request().method() === 'DELETE',
        );
        await commentCard
          .locator('[data-testid^="notification-dismiss-"]')
          .click();
        expect((await dismissRespPromise).status()).toBe(200);

        await expect(page).toHaveURL(/\/notifications/);
        await expect(page.getByText(commentText)).toHaveCount(0);
        await expect(page.getByText('2 条未读', { exact: true })).toBeVisible();

        // 2) 点击顶部「清空通知」弹出破坏性二次确认框，点击取消不发送 DELETE
        const deleteRequests: string[] = [];
        const trackDelete = (req: {
          method: () => string;
          url: () => string;
        }) => {
          if (
            req.method() === 'DELETE' &&
            req.url().includes('/api/notifications')
          ) {
            deleteRequests.push(req.url());
          }
        };
        page.on('request', trackDelete);

        await clearBtn.click();
        const confirmDialog = page.getByTestId(
          'clear-notifications-confirm-dialog',
        );
        await expect(confirmDialog).toBeVisible();
        await expect(confirmDialog).toContainText('确认清空全部通知？');
        await expect(confirmDialog).toContainText('清空后无法恢复');
        expect(deleteRequests).toEqual([]);

        await page.screenshot({
          path: '/tmp/notifications-clear-confirm-dialog.png',
          fullPage: false,
        });

        await confirmDialog.getByRole('button', { name: '取消' }).click();
        await expect(confirmDialog).toBeHidden();
        expect(deleteRequests).toEqual([]);
        page.off('request', trackDelete);

        // 3) 切换到「点赞」分类并清空本分类：仅清空点赞，保留关注通知
        await page.getByTestId('notifications-tab-like').click();
        await expect(
          page.locator('article').filter({ hasText: '赞了你的动态' }).first(),
        ).toBeVisible();

        await clearBtn.click();
        await expect(confirmDialog).toBeVisible();
        await expect(confirmDialog).toContainText('确认清空全部「点赞」通知？');

        const clearLikePromise = page.waitForResponse(
          (res) =>
            res.url().includes('/api/notifications?type=like') &&
            res.request().method() === 'DELETE',
        );
        await confirmDialog.getByRole('button', { name: '确认清空' }).click();
        expect((await clearLikePromise).status()).toBe(200);
        await expect(confirmDialog).toBeHidden();
        await expect(page.getByText('暂无点赞通知')).toBeVisible();
        await expect(page.getByText('1 条未读', { exact: true })).toBeVisible();
        await expect(clearBtn).toBeDisabled();

        // 4) 切回「全部」确认关注通知仍在，再执行全部清空
        await page.getByTestId('notifications-tab-all').click();
        await expect(
          page.locator('article').filter({ hasText: '关注了你' }).first(),
        ).toBeVisible();
        await expect(clearBtn).toBeEnabled();

        await clearBtn.click();
        await expect(confirmDialog).toBeVisible();
        const clearAllPromise = page.waitForResponse(
          (res) =>
            /\/api\/notifications$/.test(new URL(res.url()).pathname) &&
            res.request().method() === 'DELETE',
        );
        await confirmDialog.getByRole('button', { name: '确认清空' }).click();
        expect((await clearAllPromise).status()).toBe(200);
        await expect(confirmDialog).toBeHidden();

        await expect(page.getByText('暂无相关通知')).toBeVisible();
        await expect(clearBtn).toBeDisabled();
        await expect(page.getByText(/^\d+ 条未读$/)).toHaveCount(0);

        const unreadAfterClear = await (
          await page.request.get('/api/notifications/unread-count')
        ).json();
        expect(unreadAfterClear.notificationsUnread).toBe(0);
      } finally {
        await actorCtx.close();
      }
    });
  });
