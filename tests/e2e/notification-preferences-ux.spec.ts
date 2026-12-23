import { expect, type Page, test } from '@playwright/test';

function makeEmail(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now()}-${rand}@example.com`;
}

async function loginPageUser(
  page: Page,
  email: string,
  nickname: string,
): Promise<{ id: string; email: string; nickname: string }> {
  const sendRes = await page.request.post('/api/auth/send-code', {
    data: { email },
  });
  expect(sendRes.status()).toBe(200);
  const sendJson = await sendRes.json();

  const verifyRes = await page.request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();

  await page.goto('/', { waitUntil: 'networkidle' });
  return verifyJson.user;
}

test.describe
  .serial('通知设置语义提示、逐项保存报错与账号菜单入口', () => {
    test('1. 桌面端账号菜单直达通知设置，开启 onlyFromFollowing 后明确标示关注受限语义', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await loginPageUser(page, makeEmail('notif-desktop'), '通知桌面测试');

      // 打开桌面端账号菜单
      await page.locator('button[aria-label^="个人资料"]').click();
      const desktopNotifBtn = page.getByTestId(
        'desktop-account-notification-settings-btn',
      );
      await expect(desktopNotifBtn).toBeVisible();
      await page.screenshot({
        path: '/tmp/desktop-account-notification-menu.png',
      });

      // 点击直达通知设置弹窗（无需先跳转到通知中心）
      await desktopNotifBtn.click();
      const dialog = page.getByTestId('notification-preferences-dialog');
      await expect(dialog).toBeVisible();

      const onlyFollowingSwitch = dialog.getByTestId(
        'pref-switch-onlyFromFollowing',
      );
      const followSwitch = dialog.getByTestId('pref-switch-follow');
      await expect(onlyFollowingSwitch).toHaveAttribute(
        'aria-checked',
        'false',
      );
      await expect(followSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(
        dialog.getByTestId('follow-preference-restricted-badge'),
      ).toHaveCount(0);

      // 开启 onlyFromFollowing 后，“关注”条目应立即展示受限标识与清晰说明
      const saveResp = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT',
      );
      await onlyFollowingSwitch.click();
      expect((await saveResp).status()).toBe(200);

      await expect(onlyFollowingSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(
        dialog.getByTestId('follow-preference-restricted-badge'),
      ).toContainText('仅已关注用户生效');
      await expect(
        dialog.getByTestId('follow-preference-restricted-note'),
      ).toContainText('未关注新粉丝的关注提醒将被拦截');
      await page.screenshot({
        path: '/tmp/notification-preferences-restricted.png',
        animations: 'disabled',
      });

      // 关闭 onlyFromFollowing 后恢复默认描述
      const disableResp = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT',
      );
      await onlyFollowingSwitch.click();
      expect((await disableResp).status()).toBe(200);

      await expect(onlyFollowingSwitch).toHaveAttribute(
        'aria-checked',
        'false',
      );
      await expect(
        dialog.getByTestId('follow-preference-restricted-badge'),
      ).toHaveCount(0);
    });

    test('2. 连续切换多项开关仅锁定单项且顺序提交，失败项单独回滚并展示弹窗内联 Banner', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await loginPageUser(page, makeEmail('notif-queue'), '通知并发测试');

      // 从通知中心页头打开通知设置，验证复用同一弹窗
      await page.locator('aside nav a[href="/notifications"]').click();
      await page.getByRole('button', { name: '通知设置' }).click();
      const dialog = page.getByTestId('notification-preferences-dialog');
      await expect(dialog).toBeVisible();

      const likeSwitch = dialog.getByTestId('pref-switch-like');
      const commentSwitch = dialog.getByTestId('pref-switch-comment');
      const repostSwitch = dialog.getByTestId('pref-switch-repost');
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(commentSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(repostSwitch).toHaveAttribute('aria-checked', 'true');

      // 拦截 PUT：第一次请求延迟以验证单项锁定与串行提交
      const firstPutGate = {
        release: () => {},
      };
      const putPayloads: Array<Record<string, boolean>> = [];
      let putCount = 0;

      await page.route('**/api/notifications/preferences', async (route) => {
        if (route.request().method() !== 'PUT') {
          await route.continue();
          return;
        }
        putCount += 1;
        const body = route.request().postDataJSON() as Record<string, boolean>;
        putPayloads.push(body);

        if (putCount === 1) {
          await new Promise<void>((resolve) => {
            firstPutGate.release = resolve;
          });
          await route.continue();
          return;
        }

        if (putCount === 3) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '服务繁忙，保存转发偏好失败' }),
          });
          return;
        }

        await route.continue();
      });

      // 点击“点赞”开关：仅点赞开关禁用，评论与转发开关仍可操作
      await likeSwitch.click();
      await expect(likeSwitch).toBeDisabled();
      await expect(commentSwitch).toBeEnabled();
      await expect(repostSwitch).toBeEnabled();

      // 在第一条请求尚未返回时继续点击“评论与回复”开关
      await commentSwitch.click();
      await expect(commentSwitch).toBeDisabled();
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(commentSwitch).toHaveAttribute('aria-checked', 'false');

      // 放行第一条请求并等待两条顺序提交都完成
      const secondPutDone = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT' &&
          putCount >= 2,
      );
      firstPutGate.release();
      expect((await secondPutDone).status()).toBe(200);

      await expect(likeSwitch).toBeEnabled();
      await expect(commentSwitch).toBeEnabled();
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(commentSwitch).toHaveAttribute('aria-checked', 'false');

      // 验证第二次提交已合并第一次的结果，没有旧响应覆盖
      expect(putPayloads.length).toBe(2);
      expect(putPayloads[0].like).toBe(false);
      expect(putPayloads[0].comment).toBe(true);
      expect(putPayloads[1].like).toBe(false);
      expect(putPayloads[1].comment).toBe(false);

      // 第三次点击“转发”开关触发 500 失败：仅回滚转发，保留点赞与评论状态，并在弹窗内展示 Banner
      await repostSwitch.click();
      const errorBanner = dialog.getByTestId(
        'notification-preferences-save-error',
      );
      await expect(errorBanner).toBeVisible();
      await expect(errorBanner).toContainText('服务繁忙，保存转发偏好失败');
      await expect(repostSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(likeSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(commentSwitch).toHaveAttribute('aria-checked', 'false');
      await page.screenshot({
        path: '/tmp/notification-preferences-inline-error.png',
      });

      // 恢复路由，重新点击转发开关后旧内联报错立即清除并保存成功
      await page.unroute('**/api/notifications/preferences');
      const retryResp = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT',
      );
      await repostSwitch.click();
      await expect(errorBanner).toHaveCount(0);
      expect((await retryResp).status()).toBe(200);
      await expect(repostSwitch).toHaveAttribute('aria-checked', 'false');

      // 验证服务端持久化状态与界面一致
      const verifyRes = await page.request.get(
        '/api/notifications/preferences',
      );
      expect(verifyRes.status()).toBe(200);
      const { preferences } = await verifyRes.json();
      expect(preferences.like).toBe(false);
      expect(preferences.comment).toBe(false);
      expect(preferences.repost).toBe(false);
    });

    test('3. 移动端账号抽屉提供通知设置入口并可直接打开弹窗', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await loginPageUser(page, makeEmail('notif-mobile'), '通知移动端测试');

      await page.getByTestId('mobile-account-trigger').click();
      const mobileAccountDialog = page.getByTestId('mobile-account-dialog');
      await expect(mobileAccountDialog).toBeVisible();

      const mobileNotifBtn = page.getByTestId(
        'mobile-account-notification-settings-btn',
      );
      await expect(mobileNotifBtn).toBeVisible();
      await page.screenshot({
        path: '/tmp/mobile-account-notification-entry.png',
      });

      await mobileNotifBtn.click();
      const dialog = page.getByTestId('notification-preferences-dialog');
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByTestId('pref-switch-onlyFromFollowing'),
      ).toBeVisible();
      await page.screenshot({
        path: '/tmp/mobile-notification-preferences-dialog.png',
      });
    });
  });
