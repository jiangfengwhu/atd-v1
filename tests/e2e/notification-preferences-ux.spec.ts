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

      // 打开桌面端账号菜单 -> 设置中心 -> 通知偏好
      await page.locator('button[aria-label^="个人资料"]').click();
      const desktopSettingsBtn = page.getByTestId(
        'desktop-account-settings-center-btn',
      );
      await expect(desktopSettingsBtn).toBeVisible();
      await desktopSettingsBtn.click();
      await expect(page.getByTestId('settings-page')).toBeVisible();
      await page.getByTestId('settings-nav-notifications').click();
      const dialog = page.getByTestId('settings-section-notifications');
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

      const mobileSettingsBtn = page.getByTestId(
        'mobile-account-settings-center-btn',
      );
      await expect(mobileSettingsBtn).toBeVisible();
      await page.screenshot({
        path: '/tmp/mobile-account-notification-entry.png',
      });

      await mobileSettingsBtn.click();
      await expect(page.getByTestId('settings-mobile-nav')).toBeVisible();
      await page.getByTestId('settings-mobile-nav-notifications').click();
      const dialog = page.getByTestId('settings-section-notifications');
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByTestId('pref-policy-group-forNotFollowing'),
      ).toBeVisible();
      await page.screenshot({
        path: '/tmp/mobile-notification-preferences-dialog.png',
      });
    });

    test('4. 已过滤隔离箱端到端流程：同动态多条过滤通知完整展示、清空二次确认弹窗与放行后恢复聚合', async ({
      browser,
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      const recipient = await loginPageUser(
        page,
        makeEmail('notif-box-owner'),
        '隔离箱测试宿主',
      );

      // 发布一条动态用于接收 3 个陌生人的同动态点赞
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

      // 创建 3 个未关注用户对同一篇动态点赞（验证同组多条过滤通知不被 groupKey 去重丢弃）
      for (let i = 1; i <= 3; i += 1) {
        const strangerCtx = await browser.newContext();
        const strangerPage = await strangerCtx.newPage();
        await loginPageUser(
          strangerPage,
          makeEmail(`notif-box-stranger${i}`),
          `陌生点赞者${i}`,
        );
        const likeRes = await strangerPage.request.post(
          `/api/posts/${post.id}/like`,
        );
        expect(likeRes.status()).toBe(200);
        await strangerCtx.close();
      }

      const clearFilteredRequests: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'DELETE' &&
          req.url().endsWith('/api/notifications/filtered')
        ) {
          clearFilteredRequests.push(req.url());
        }
      });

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
      const filteredBanner = page.getByTestId('notifications-filtered-banner');
      await expect(filteredBanner).toBeVisible();
      // “全部清空”按钮已移入已过滤横幅操作区，避免与“全部标为已读”误触
      const clearBtn = filteredBanner.getByTestId(
        'notifications-clear-filtered-btn',
      );
      await expect(clearBtn).toBeVisible();

      // 同一动态的 3 条被拦截点赞应全部渲染，各自拥有唯一 single:<id> key
      const reasonBadges = page.getByTestId(
        'notification-filtered-reason-badge',
      );
      await expect(reasonBadges).toHaveCount(3);
      await expect(reasonBadges.first()).toContainText('未关注的人');

      const cards = page.locator('article[data-group-key]');
      await expect(cards).toHaveCount(3);
      const renderedKeys = await cards.evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-group-key')),
      );
      expect(new Set(renderedKeys).size).toBe(3);
      for (const key of renderedKeys) {
        expect(key).toMatch(/^single:/);
      }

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
      await expect(cards).toHaveCount(2);

      // 点击“全部清空”：不应立即发送 DELETE 请求，而是弹出破坏性 ConfirmDialog 且默认聚焦“取消”
      await clearBtn.click();
      expect(clearFilteredRequests).toEqual([]);
      const confirmDialog = page.getByTestId('clear-filtered-confirm-dialog');
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText('2 条已过滤通知');
      await expect(confirmDialog).toContainText('无法恢复');
      const cancelBtn = confirmDialog.getByRole('button', { name: '取消' });
      await expect(cancelBtn).toBeFocused();

      await page.screenshot({
        path: '/tmp/notifications-filtered-clear-confirm.png',
        animations: 'disabled',
      });

      // 点击“取消”关闭弹窗且数据保持不变
      await cancelBtn.click();
      await expect(confirmDialog).toBeHidden();
      expect(clearFilteredRequests).toEqual([]);
      await expect(filteredBadge).toHaveText('2');
      await expect(cards).toHaveCount(2);

      // 忽略下一条已过滤通知，剩余 1 条
      const nextDismissBtn = page
        .locator('[data-testid^="notification-dismiss-filtered-"]')
        .first();
      await nextDismissBtn.click();
      await expect(filteredBadge).toHaveText('1');
      await expect(cards).toHaveCount(1);

      // 再次点击“全部清空”并点击“确认清空”，执行删除并清空列表
      await clearBtn.click();
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog).toContainText('1 条已过滤通知');
      const deleteRespPromise = page.waitForResponse(
        (res) =>
          res.url().endsWith('/api/notifications/filtered') &&
          res.request().method() === 'DELETE',
      );
      await confirmDialog.getByRole('button', { name: '确认清空' }).click();
      expect((await deleteRespPromise).status()).toBe(200);
      await expect(confirmDialog).toBeHidden();
      await expect(filteredBadge).toHaveCount(0);
      await expect(page.getByText('暂无已过滤通知')).toBeVisible();

      // 切回“全部”页签，确认放行的那条通知已出现在主列表并计入 1 条未读，且恢复正常 like:<postId> 聚合键
      await page.getByTestId('notifications-tab-all').click();
      await expect(page.getByText('1 条未读', { exact: true })).toBeVisible();
      await expect(
        page.locator(`article[data-group-key="like:${post.id}"]`),
      ).toHaveCount(1);
      expect(recipient.id).toBeTruthy();
    });

    test('5. 已删除动态的已过滤卡片隐藏“标为已读”且不发送已读请求，前端兜底单条键并支持清空报错提示', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await loginPageUser(
        page,
        makeEmail('notif-filtered-deleted'),
        '过滤卡片校验者',
      );

      const readRequests: string[] = [];
      page.on('request', (req) => {
        if (
          req.method() === 'POST' &&
          req.url().includes('/api/notifications/read')
        ) {
          readRequests.push(req.url());
        }
      });

      const emptyUnreadByType = {
        comment: 0,
        like: 0,
        follow: 0,
        follow_request: 0,
        mention: 0,
        repost: 0,
        quote: 0,
        new_post: 0,
      };

      await page.route('**/api/notifications?*', async (route) => {
        const url = new URL(route.request().url());
        if (url.searchParams.get('type') === 'filtered') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              notifications: [
                {
                  id: 'filtered-deleted-1',
                  groupKey: 'like:deleted-post-1',
                  type: 'like',
                  isRead: false,
                  contentPreview: '已删除动态摘要',
                  createdAt: '2026-12-24T10:00:00.000Z',
                  filteredReason: 'not_following',
                  actor: {
                    id: 'stranger-del-1',
                    nickname: '已删帖点赞者',
                    avatarSeed: 'seed-del-1',
                    avatarUrl: '',
                  },
                  post: null,
                  commentId: null,
                },
                {
                  id: 'filtered-deleted-2',
                  groupKey: 'like:deleted-post-1',
                  type: 'like',
                  isRead: false,
                  contentPreview: '已删除动态摘要',
                  createdAt: '2026-12-24T09:55:00.000Z',
                  filteredReason: 'new_account',
                  actor: {
                    id: 'stranger-del-2',
                    nickname: '同组新号点赞者',
                    avatarSeed: 'seed-del-2',
                    avatarUrl: '',
                  },
                  post: null,
                  commentId: null,
                },
              ],
              total: 2,
              unreadCount: 0,
              unreadByType: emptyUnreadByType,
              filteredCount: 2,
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            notifications: [],
            total: 0,
            unreadCount: 0,
            unreadByType: emptyUnreadByType,
            filteredCount: 2,
          }),
        });
      });

      await page.route('**/api/notifications/filtered', async (route) => {
        if (route.request().method() === 'DELETE') {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: '清空失败，请稍后重试' }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/notifications', { waitUntil: 'networkidle' });
      await page.getByTestId('notifications-tab-filtered').click();

      // 即使接口返回了相同的旧 groupKey，前端仍应以 single:<id> 完整渲染两条卡片
      const deletedCards = page.locator('article[data-deleted-post="true"]');
      await expect(deletedCards).toHaveCount(2);
      await expect(deletedCards.first()).toHaveAttribute(
        'data-group-key',
        'single:filtered-deleted-1',
      );
      await expect(deletedCards.nth(1)).toHaveAttribute(
        'data-group-key',
        'single:filtered-deleted-2',
      );

      // 不显示“标为已读”按钮，仅显示“原动态已被删除”及“放行 / 忽略”
      await expect(deletedCards.first()).toContainText('原动态已被删除');
      await expect(
        deletedCards.first().getByRole('button', { name: '标为已读' }),
      ).toHaveCount(0);
      await expect(
        deletedCards.first().getByRole('button', { name: '放行' }),
      ).toBeVisible();
      await expect(
        deletedCards.first().getByRole('button', { name: '忽略' }),
      ).toBeVisible();

      // 点击卡片不应发出 POST /api/notifications/read
      await deletedCards.first().click();
      expect(readRequests).toEqual([]);

      await page.screenshot({
        path: '/tmp/notifications-filtered-deleted-post.png',
        animations: 'disabled',
      });

      // 点击全部清空 -> 确认清空失败时弹窗保持打开并展示错误提示横幅
      await page.getByTestId('notifications-clear-filtered-btn').click();
      const confirmDialog = page.getByTestId('clear-filtered-confirm-dialog');
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: '确认清空' }).click();
      await expect(confirmDialog).toBeVisible();
      await expect(confirmDialog.getByRole('alert')).toContainText(
        '清空失败，请稍后重试',
      );
    });
  });
