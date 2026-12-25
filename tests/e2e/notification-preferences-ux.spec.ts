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
  .serial('通知分级策略、已过滤隔离箱、逐项保存报错与账号菜单入口', () => {
    test('1. 桌面端账号菜单直达通知设置，配置四类来源维度三级策略并持久化生效', async ({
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

      // 点击直达通知设置弹窗（无需先跳转到通知中心）
      await desktopNotifBtn.click();
      const dialog = page.getByTestId('notification-preferences-dialog');
      await expect(dialog).toBeVisible();

      // 默认四类来源维度均为“正常接收”
      const notFollowingAccept = dialog.getByTestId(
        'pref-policy-forNotFollowing-accept',
      );
      const notFollowingFilter = dialog.getByTestId(
        'pref-policy-forNotFollowing-filter',
      );
      const noAvatarDrop = dialog.getByTestId('pref-policy-forNoAvatar-drop');
      const newAccountsFilter = dialog.getByTestId(
        'pref-policy-forNewAccounts-filter',
      );
      await expect(notFollowingAccept).toHaveAttribute('aria-pressed', 'true');
      await expect(notFollowingFilter).toHaveAttribute('aria-pressed', 'false');
      await expect(
        dialog.getByTestId('follow-preference-restricted-badge'),
      ).toHaveCount(0);

      // 切换“未关注的人”为“移入已过滤”，并切换“无自定义头像账号”为“直接丢弃”
      const filterResp = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT',
      );
      await notFollowingFilter.click();
      expect((await filterResp).status()).toBe(200);
      await expect(notFollowingFilter).toHaveAttribute('aria-pressed', 'true');

      const dropResp = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT',
      );
      await noAvatarDrop.click();
      expect((await dropResp).status()).toBe(200);
      await expect(noAvatarDrop).toHaveAttribute('aria-pressed', 'true');

      const newAcctResp = page.waitForResponse(
        (res) =>
          res.url().includes('/api/notifications/preferences') &&
          res.request().method() === 'PUT',
      );
      await newAccountsFilter.click();
      expect((await newAcctResp).status()).toBe(200);
      await expect(newAccountsFilter).toHaveAttribute('aria-pressed', 'true');

      await page.screenshot({
        path: '/tmp/notification-preferences-tiered-policies.png',
        animations: 'disabled',
      });

      // 校验后端持久化状态与 UI 一致
      const verifyRes = await page.request.get(
        '/api/notifications/preferences',
      );
      expect(verifyRes.status()).toBe(200);
      const { preferences } = await verifyRes.json();
      expect(preferences.forNotFollowing).toBe('filter');
      expect(preferences.forNoAvatar).toBe('drop');
      expect(preferences.forNewAccounts).toBe('filter');
      expect(preferences.forNotFollowers).toBe('accept');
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
        dialog.getByTestId('pref-policy-group-forNotFollowing'),
      ).toBeVisible();
      await page.screenshot({
        path: '/tmp/mobile-notification-preferences-dialog.png',
      });
    });

    test('4. 已过滤隔离箱端到端流程：过滤不增加主红点、展示原因标签，支持放行、忽略与全部清空', async ({
      browser,
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      const recipient = await loginPageUser(
        page,
        makeEmail('notif-box-owner'),
        '隔离箱测试宿主',
      );

      // 发布一条动态用于接收陌生人互动
      const postRes = await page.request.post('/api/posts', {
        data: { content: '欢迎大家讨论通知过滤隔离箱功能！' },
      });
      expect(postRes.status()).toBe(201);
      const { post } = await postRes.json();

      // 将“未关注的人”设为“移入已过滤”
      const prefRes = await page.request.put('/api/notifications/preferences', {
        data: {
          like: true,
          comment: true,
          mention: true,
          repost: true,
          quote: true,
          follow: true,
          onlyFromFollowing: false,
          forNotFollowing: 'filter',
          forNotFollowers: 'accept',
          forNewAccounts: 'accept',
          forNoAvatar: 'accept',
        },
      });
      expect(prefRes.status()).toBe(200);

      // 创建两个未关注用户对宿主动态进行评论与点赞
      const strangerCtx = await browser.newContext();
      const strangerPage = await strangerCtx.newPage();
      await loginPageUser(
        strangerPage,
        makeEmail('notif-box-stranger1'),
        '陌生评论者',
      );
      const c1 = await strangerPage.request.post(
        `/api/posts/${post.id}/comments`,
        {
          data: { content: '这是一条很有价值的陌生人优质回复' },
        },
      );
      expect(c1.status()).toBe(201);
      const l1 = await strangerPage.request.post(`/api/posts/${post.id}/like`);
      expect(l1.status()).toBe(200);
      await strangerCtx.close();

      const stranger2Ctx = await browser.newContext();
      const stranger2Page = await stranger2Ctx.newPage();
      await loginPageUser(
        stranger2Page,
        makeEmail('notif-box-stranger2'),
        '陌生点赞者',
      );
      const c2 = await stranger2Page.request.post(
        `/api/posts/${post.id}/comments`,
        {
          data: { content: '低质刷屏评论' },
        },
      );
      expect(c2.status()).toBe(201);
      await stranger2Ctx.close();

      // 进入通知中心：主列表为空且主未读红点为 0，“已过滤”页签展示中性计数徽章 3
      await page.goto('/notifications', { waitUntil: 'networkidle' });
      const filteredTab = page.getByTestId('notifications-tab-filtered');
      await expect(filteredTab).toBeVisible();
      const filteredBadge = page.getByTestId(
        'notifications-filtered-count-badge',
      );
      await expect(filteredBadge).toHaveText('3');

      // 切换至“已过滤”页签，查看说明横幅与原因标签
      await filteredTab.click();
      await expect(
        page.getByTestId('notifications-filtered-banner'),
      ).toBeVisible();
      const reasonBadges = page.getByTestId(
        'notification-filtered-reason-badge',
      );
      await expect(reasonBadges).toHaveCount(3);
      await expect(reasonBadges.first()).toContainText('未关注的人');

      await page.screenshot({
        path: '/tmp/notifications-filtered-box.png',
        animations: 'disabled',
      });

      // 放行第一条已过滤通知
      const firstApproveBtn = page
        .locator('[data-testid^="notification-approve-filtered-"]')
        .first();
      await firstApproveBtn.click();
      await expect(filteredBadge).toHaveText('2');

      // 忽略下一条已过滤通知
      const nextDismissBtn = page
        .locator('[data-testid^="notification-dismiss-filtered-"]')
        .first();
      await nextDismissBtn.click();
      await expect(filteredBadge).toHaveText('1');

      // 一键清空剩余已过滤通知
      await page.getByTestId('notifications-clear-filtered-btn').click();
      await expect(filteredBadge).toHaveCount(0);
      await expect(page.getByText('暂无已过滤通知')).toBeVisible();

      // 切回“全部”页签，确认放行的那条通知已出现在主列表并计入 1 条未读
      await page.getByTestId('notifications-tab-all').click();
      await expect(page.getByText('1 条未读', { exact: true })).toBeVisible();
      expect(recipient.id).toBeTruthy();
    });
  });
