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

test.describe('通知中心仅看未读精准清空与卡片移除延迟撤销保护', () => {
  test('仅看未读清空保留已读历史；卡片移除按钮满足 44x44px 且支持 5 秒撤销与延迟提交', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    const actorCtx1 = await browser.newContext();
    const actorCtx2 = await browser.newContext();

    try {
      const recipient = await loginUser(
        page.request,
        makeEmail('notif-uo-recipient'),
        '通知测试接收者',
      );
      await loginUser(
        actorCtx1.request,
        makeEmail('notif-uo-actor1'),
        '互动好友甲',
      );
      await loginUser(
        actorCtx2.request,
        makeEmail('notif-uo-actor2'),
        '互动好友乙',
      );

      const postRes = await page.request.post('/api/posts', {
        data: { content: `仅看未读与撤销测试帖-${Date.now()}` },
      });
      expect(postRes.status()).toBe(201);
      const postId = (await postRes.json()).post.id as string;

      // 1) 创建一条历史评论并标为已读
      const readCommentText = `已读历史评论-${Date.now()}`;
      const readCommentRes = await actorCtx1.request.post(
        `/api/posts/${postId}/comments`,
        { data: { content: readCommentText } },
      );
      expect(readCommentRes.status()).toBe(201);

      // 标记现有通知为已读
      const markReadRes = await page.request.post('/api/notifications/read', {
        data: { all: true },
      });
      expect(markReadRes.status()).toBe(200);

      // 2) 创建新的未读通知：2人聚合点赞 + 1条未读评论 + 1条关注
      expect(
        (await actorCtx1.request.post(`/api/posts/${postId}/like`)).status(),
      ).toBe(200);
      expect(
        (await actorCtx2.request.post(`/api/posts/${postId}/like`)).status(),
      ).toBe(200);
      const unreadCommentText = `未读新评论-${Date.now()}`;
      expect(
        (
          await actorCtx2.request.post(`/api/posts/${postId}/comments`, {
            data: { content: unreadCommentText },
          })
        ).status(),
      ).toBe(201);
      expect(
        (
          await actorCtx1.request.post(`/api/users/${recipient.id}/follow`)
        ).status(),
      ).toBe(200);

      await page.goto('/notifications');
      await expect(page.getByText(unreadCommentText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(readCommentText)).toBeVisible();
      await expect(page.getByText('4 条未读', { exact: true })).toBeVisible();

      // 3) 校验聚合点赞卡片移除按钮热区 >= 44x44px，且点击不触发导航
      const groupedLikeCard = page
        .locator('article[data-grouped-notification="true"]')
        .first();
      await expect(groupedLikeCard).toBeVisible();
      const groupedDismissBtn = groupedLikeCard.locator(
        '[data-testid^="notification-dismiss-"]',
      );
      const box = await groupedDismissBtn.boundingBox();
      expect(box).not.toBeNull();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

      const dismissDeleteUrls: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'DELETE' &&
          /\/api\/notifications\/[^?]+/.test(new URL(req.url()).pathname)
        ) {
          dismissDeleteUrls.push(req.url());
        }
      });

      // 点击移除聚合点赞 -> 乐观隐藏、未读数同步下降、显示撤销横幅，且未立即发送 DELETE
      await groupedDismissBtn.click();
      await expect(page).toHaveURL(/\/notifications/);
      await expect(groupedLikeCard).toHaveCount(0);
      await expect(page.getByText('2 条未读', { exact: true })).toBeVisible();

      const undoBanner = page.getByTestId('notifications-dismiss-undo-banner');
      await expect(undoBanner).toBeVisible();
      await expect(undoBanner).toContainText('已移除这组 2 条通知');
      expect(dismissDeleteUrls).toEqual([]);

      await page.screenshot({
        path: '/tmp/notifications-dismiss-undo-banner.png',
        fullPage: false,
      });

      // 点击「撤销」 -> 无损恢复聚合通知与 4 条未读，不触发后端 DELETE
      await page.getByTestId('notifications-undo-dismiss-btn').click();
      await expect(undoBanner).toBeHidden();
      await expect(
        page.locator('article[data-grouped-notification="true"]').first(),
      ).toBeVisible();
      await expect(page.getByText('4 条未读', { exact: true })).toBeVisible();
      expect(dismissDeleteUrls).toEqual([]);

      // 4) 开启「仅看未读」-> 按钮文案变为「清空未读通知」，弹窗明确告知已读历史保留
      const clearBtn = page.getByTestId('notifications-clear-all-btn');
      await expect(clearBtn).toHaveText(/清空通知/);

      await page.getByTestId('notifications-unread-only-toggle').click();
      await expect(clearBtn).toHaveText(/清空未读通知/);
      await expect(page.getByText(readCommentText)).toHaveCount(0);
      await expect(page.getByText(unreadCommentText)).toBeVisible();

      await clearBtn.click();
      const confirmDialog = page.getByTestId(
        'clear-notifications-confirm-dialog',
      );
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText('确认清空未读通知？');
      await expect(confirmDialog).toContainText('已读历史通知将完整保留');

      await page.screenshot({
        path: '/tmp/notifications-unread-clear-dialog.png',
        fullPage: false,
      });

      // 确认清空未读 -> 请求携带 unreadOnly=true
      const clearUnreadRespPromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'DELETE' &&
          res.url().includes('/api/notifications?unreadOnly=true'),
      );
      await confirmDialog.getByRole('button', { name: '确认清空未读' }).click();
      expect((await clearUnreadRespPromise).status()).toBe(200);
      await expect(confirmDialog).toBeHidden();

      // 5) 关闭「仅看未读」切回全部视图 -> 已读历史评论完整保留，未读通知已清空
      await page.getByTestId('notifications-unread-only-toggle').click();
      await expect(page.getByText(readCommentText)).toBeVisible({
        timeout: 10000,
      });
      await expect(page.getByText(unreadCommentText)).toHaveCount(0);
      await expect(page.getByText(/^\d+ 条未读$/)).toHaveCount(0);
    } finally {
      await actorCtx1.close();
      await actorCtx2.close();
    }
  });
});
