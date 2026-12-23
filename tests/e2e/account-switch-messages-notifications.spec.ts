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

async function loginViaApi(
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

async function loginViaAuthDialog(
  page: Page,
  email: string,
  nickname?: string,
) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 10000 });
  await dialog.locator('#auth-email').fill(email);
  await dialog.getByRole('button', { name: '获取验证码' }).click();
  const fillCodeBtn = dialog.getByRole('button', { name: '一键填入' });
  await expect(fillCodeBtn).toBeVisible({ timeout: 10000 });
  await fillCodeBtn.click();
  if (nickname) {
    await dialog.locator('#auth-nickname').fill(nickname);
  }
  await dialog.getByRole('button', { name: '验证并登录' }).click();
  await expect(dialog).toBeHidden({ timeout: 10000 });
}

async function openAccountMenu(page: Page, currentNickname: string) {
  const trigger = page.getByRole('button', {
    name: `个人资料 ${currentNickname}`,
  });
  await expect(trigger).toBeVisible({ timeout: 10000 });
  await trigger.click();
  await expect(page.getByRole('menu', { name: '个人资料选项' })).toBeVisible();
}

test.describe
  .serial('多账号切换时私信与通知视图按用户键重建与隔离', () => {
    test('AC-1 & 护栏: 私信页切换账号立即清空草稿与旧会话，编辑资料不清空草稿', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const peerACtx = await browser.newContext();
      const peerBCtx = await browser.newContext();

      try {
        const peerA = await loginViaApi(
          peerACtx.request,
          makeEmail('ac1-peer-a'),
          '甲的联系人',
        );
        const peerB = await loginViaApi(
          peerBCtx.request,
          makeEmail('ac1-peer-b'),
          '乙的联系人',
        );

        const emailA = makeEmail('ac1-user-a');
        const emailB = makeEmail('ac1-user-b');
        const userA = await loginViaApi(page.request, emailA, '账号甲');
        const userB = await loginViaApi(page.request, emailB, '账号乙');

        // 切回账号甲并准备两条隔离的私信会话
        const switchToA = await page.request.post('/api/auth/switch', {
          data: { userId: userA.id },
        });
        expect(switchToA.status()).toBe(200);

        const msgForA = `账号甲专属私信-${Date.now()}`;
        const msgForB = `账号乙专属私信-${Date.now()}`;
        expect(
          (
            await peerACtx.request.post(`/api/messages/with/${userA.id}`, {
              data: { content: msgForA },
            })
          ).status(),
        ).toBe(201);
        expect(
          (
            await peerBCtx.request.post(`/api/messages/with/${userB.id}`, {
              data: { content: msgForB },
            })
          ).status(),
        ).toBe(201);

        await page.goto('/messages');
        await expect(page.getByText(peerA.nickname)).toBeVisible({
          timeout: 10000,
        });
        await page.getByText(peerA.nickname).first().click();
        await expect(page.getByText(msgForA).last()).toBeVisible({
          timeout: 10000,
        });

        const draftInput = page.getByPlaceholder('输入私信内容，按回车发送...');
        const draftText = '账号甲未发送草稿-绝对不能残留';
        await draftInput.fill(draftText);
        await expect(draftInput).toHaveValue(draftText);

        // 护栏验证：普通个人资料编辑不会重建 MessagesView，草稿应保留
        await openAccountMenu(page, userA.nickname);
        await page.getByRole('menuitem', { name: '编辑资料' }).click();
        const profileDialog = page.getByRole('dialog');
        await expect(profileDialog).toBeVisible({ timeout: 10000 });
        const bioInput = profileDialog.locator('textarea');
        await bioInput.fill('更新后的简介，不应清空私信草稿');
        await profileDialog.getByRole('button', { name: '保存资料' }).click();
        await expect(profileDialog).toBeHidden({ timeout: 10000 });
        await expect(draftInput).toHaveValue(draftText);

        // 切换至账号乙：旧草稿、旧聊天记录和旧会话列表应全部清空并加载账号乙会话
        await openAccountMenu(page, userA.nickname);
        await page
          .getByRole('menuitem', { name: new RegExp(userB.nickname) })
          .click();

        await expect(page.getByText(peerB.nickname)).toBeVisible({
          timeout: 10000,
        });
        await expect(page.getByText(msgForB)).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(peerA.nickname)).toHaveCount(0);
        await expect(page.getByText(msgForA)).toHaveCount(0);
        await expect(draftInput).toHaveCount(0);

        await page.screenshot({
          path: '/tmp/dm-after-account-switch.png',
          fullPage: false,
        });
      } finally {
        await peerACtx.close();
        await peerBCtx.close();
      }
    });

    test('AC-2: 在私信页新增登录账号 C 时清空原 messagePeerId 与旧会话并加载账号 C 会话', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const peerBCtx = await browser.newContext();
      const peerCCtx = await browser.newContext();

      try {
        const peerB = await loginViaApi(
          peerBCtx.request,
          makeEmail('ac2-peer-b'),
          '老联系人乙',
        );
        const peerC = await loginViaApi(
          peerCCtx.request,
          makeEmail('ac2-peer-c'),
          '新联系人丙',
        );

        const emailB = makeEmail('ac2-user-b');
        const emailC = makeEmail('ac2-user-c');
        const userB = await loginViaApi(page.request, emailB, '当前账号乙');

        // 从他人主页点击“发私信”进入私信页，使 CommunityPage 的 messagePeerId = peerB.id
        await page.goto(`/users/${peerB.id}`);
        const dmButton = page.getByRole('button', { name: '发私信' });
        await expect(dmButton).toBeVisible({ timeout: 10000 });
        await dmButton.click();

        const draftInput = page.getByPlaceholder('输入私信内容，按回车发送...');
        await expect(draftInput).toBeVisible({ timeout: 10000 });
        await draftInput.fill('给老联系人乙的未发草稿');

        // 点击添加其他账号并全新登录账号丙（避免同邮箱 60s 验证码冷却）
        await openAccountMenu(page, userB.nickname);
        await page.getByRole('menuitem', { name: '添加其他账号' }).click();
        await loginViaAuthDialog(page, emailC, '新增账号丙');

        // 应清空 messagePeerId 与旧会话
        await expect(
          page.getByRole('button', { name: '个人资料 新增账号丙' }),
        ).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(peerB.nickname)).toHaveCount(0);
        await expect(draftInput).toHaveCount(0);

        // 查询账号丙 ID，并由新联系人丙向账号丙发送私信，验证新账号实时接收且无旧会话混入
        const meRes = await page.request.get('/api/auth/me');
        expect(meRes.status()).toBe(200);
        const userC = (await meRes.json()).user as { id: string };

        const msgForC = `账号丙专属私信-${Date.now()}`;
        expect(
          (
            await peerCCtx.request.post(`/api/messages/with/${userC.id}`, {
              data: { content: msgForC },
            })
          ).status(),
        ).toBe(201);

        await expect(page.getByText(peerC.nickname)).toBeVisible({
          timeout: 10000,
        });
        await expect(page.getByText(msgForC)).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(peerB.nickname)).toHaveCount(0);
      } finally {
        await peerBCtx.close();
        await peerCCtx.close();
      }
    });

    test('AC-3: 通知页选中分类标签后部分登出回落剩余账号，重置筛选为全部并接收新账号实时通知', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const actorCtx = await browser.newContext();

      try {
        const actor = await loginViaApi(
          actorCtx.request,
          makeEmail('ac3-actor'),
          '互动好友丁',
        );
        const userB = await loginViaApi(
          page.request,
          makeEmail('ac3-user-b'),
          '剩余账号乙',
        );
        const userA = await loginViaApi(
          page.request,
          makeEmail('ac3-user-a'),
          '即将登出甲',
        );

        // 为账号甲和账号乙各自创建帖子与通知
        const postARes = await page.request.post('/api/posts', {
          data: { content: `账号甲帖子-${Date.now()}` },
        });
        expect(postARes.status()).toBe(201);
        const postAId = (await postARes.json()).post.id as string;

        const commentForA = `给账号甲的评论通知-${Date.now()}`;
        expect(
          (
            await actorCtx.request.post(`/api/posts/${postAId}/comments`, {
              data: { content: commentForA },
            })
          ).status(),
        ).toBe(201);

        // 临时切到账号乙发帖，再切回账号甲
        expect(
          (
            await page.request.post('/api/auth/switch', {
              data: { userId: userB.id },
            })
          ).status(),
        ).toBe(200);
        const postBRes = await page.request.post('/api/posts', {
          data: { content: `账号乙帖子-${Date.now()}` },
        });
        expect(postBRes.status()).toBe(201);
        const postBId = (await postBRes.json()).post.id as string;

        const commentForB = `给账号乙的历史评论-${Date.now()}`;
        expect(
          (
            await actorCtx.request.post(`/api/posts/${postBId}/comments`, {
              data: { content: commentForB },
            })
          ).status(),
        ).toBe(201);

        expect(
          (
            await page.request.post('/api/auth/switch', {
              data: { userId: userA.id },
            })
          ).status(),
        ).toBe(200);

        await page.goto('/notifications');
        await expect(page.getByText(commentForA)).toBeVisible({
          timeout: 10000,
        });

        // 选中特定分类标签“评论”
        const commentTab = page.getByRole('tab', { name: /^评论/ });
        await commentTab.click();
        await expect(commentTab).toHaveAttribute('aria-selected', 'true');

        // 退出当前账号（账号甲），自动回落至剩余账号（账号乙）
        await openAccountMenu(page, userA.nickname);
        await page.getByRole('menuitem', { name: '退出当前账号' }).click();

        // 筛选标签重置为“全部”，旧通知清空，展示账号乙通知
        const allTab = page.getByRole('tab', { name: /^全部/ });
        await expect(allTab).toHaveAttribute('aria-selected', 'true', {
          timeout: 10000,
        });
        await expect(page.getByText(commentForB)).toBeVisible({
          timeout: 10000,
        });
        await expect(page.getByText(commentForA)).toHaveCount(0);

        // 触发新通知（点赞账号乙的帖子），验证列表与未读状态正常更新
        expect(
          (await actorCtx.request.post(`/api/posts/${postBId}/like`)).status(),
        ).toBe(200);

        // 刷新按钮或实时推送均可看到新通知（在本地 Wrangler DO 不可用时手动刷新兜底，或等待推送）
        const likeBadge = page.getByText('赞了你的动态');
        try {
          await expect(likeBadge).toBeVisible({ timeout: 3000 });
        } catch {
          await page.getByRole('button', { name: '刷新' }).click();
          await expect(likeBadge).toBeVisible({ timeout: 10000 });
        }
        await expect(page.getByText(actor.nickname).first()).toBeVisible();
        await expect(page.getByText(commentForA)).toHaveCount(0);

        await page.screenshot({
          path: '/tmp/notifications-after-logout-fallback.png',
          fullPage: false,
        });
      } finally {
        await actorCtx.close();
      }
    });

    test('AC-4: 弱网延迟返回的前账号请求不会覆盖新账号的未读数徽章或列表数据', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const peerCtx = await browser.newContext();

      try {
        const peer = await loginViaApi(
          peerCtx.request,
          makeEmail('ac4-peer'),
          '弱网测试好友',
        );
        const userA = await loginViaApi(
          page.request,
          makeEmail('ac4-user-a'),
          '弱网账号甲',
        );
        const userB = await loginViaApi(
          page.request,
          makeEmail('ac4-user-b'),
          '弱网账号乙',
        );

        // 切回账号甲
        expect(
          (
            await page.request.post('/api/auth/switch', {
              data: { userId: userA.id },
            })
          ).status(),
        ).toBe(200);

        // 给账号乙发 1 条未读私信，确保账号乙真实未读数为 1（非 9）
        const msgForB = `弱网账号乙真实私信-${Date.now()}`;
        expect(
          (
            await peerCtx.request.post(`/api/messages/with/${userB.id}`, {
              data: { content: msgForB },
            })
          ).status(),
        ).toBe(201);

        // 拦截账号甲的私信列表请求，延后释放并伪造 totalUnread = 9
        let releaseSlowConversations: () => void = () => {};
        let slowConversationHit = false;
        await page.route('**/api/messages/conversations', async (route) => {
          if (!slowConversationHit) {
            slowConversationHit = true;
            await new Promise<void>((resolve) => {
              releaseSlowConversations = resolve;
            });
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                conversations: [
                  {
                    peer: {
                      id: 'stale-peer-a',
                      nickname: '迟到的账号甲联系人',
                      avatarSeed: 'stale',
                      avatarUrl: '',
                      bio: '',
                    },
                    lastMessage: {
                      id: 'stale-msg-a',
                      senderId: 'stale-peer-a',
                      content: '迟到的账号甲私信内容',
                      createdAt: new Date().toISOString(),
                    },
                    unreadCount: 9,
                  },
                ],
                totalUnread: 9,
              }),
            });
            return;
          }
          await route.continue();
        });

        await page.goto('/messages');
        await expect
          .poll(() => slowConversationHit, { timeout: 10000 })
          .toBe(true);

        // 账号甲请求仍在途中时立刻切换至账号乙
        await openAccountMenu(page, userA.nickname);
        await page
          .getByRole('menuitem', { name: new RegExp(userB.nickname) })
          .click();

        // 等待账号乙列表加载完成
        await expect(page.getByText(msgForB)).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(peer.nickname)).toBeVisible();

        // 现在释放账号甲迟到的响应
        releaseSlowConversations();
        await page.waitForTimeout(400);

        // 验证账号乙的列表与导航未读徽章未被账号甲的 9 覆盖
        await expect(page.getByText('迟到的账号甲联系人')).toHaveCount(0);
        await expect(page.getByText('迟到的账号甲私信内容')).toHaveCount(0);
        const dmNavLink = page.locator('aside a[href="/messages"]');
        await expect(dmNavLink).not.toContainText('9');
        await expect(dmNavLink).toContainText('1');

        await page.unroute('**/api/messages/conversations');

        // 同样验证通知页慢请求延迟返回不覆盖新账号未读数与列表
        // 切回账号甲后访问通知页
        await openAccountMenu(page, userB.nickname);
        await page
          .getByRole('menuitem', { name: new RegExp(userA.nickname) })
          .click();
        await expect(
          page.getByRole('button', { name: `个人资料 ${userA.nickname}` }),
        ).toBeVisible({ timeout: 10000 });

        let releaseSlowNotifications: () => void = () => {};
        let slowNotificationsHit = false;
        await page.route('**/api/notifications*', async (route) => {
          if (route.request().method() === 'GET' && !slowNotificationsHit) {
            slowNotificationsHit = true;
            await new Promise<void>((resolve) => {
              releaseSlowNotifications = resolve;
            });
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                notifications: [
                  {
                    id: 'stale-notif-a',
                    type: 'follow',
                    isRead: false,
                    createdAt: new Date().toISOString(),
                    actor: {
                      id: 'stale-actor-a',
                      nickname: '迟到的账号甲通知人',
                      avatarSeed: 'stale-n',
                      avatarUrl: '',
                    },
                  },
                ],
                total: 1,
                unreadCount: 8,
                unreadByType: {
                  comment: 0,
                  like: 0,
                  follow: 8,
                  mention: 0,
                  repost: 0,
                  quote: 0,
                },
              }),
            });
            return;
          }
          await route.continue();
        });

        await page.locator('aside a[href="/notifications"]').click();
        await expect
          .poll(() => slowNotificationsHit, { timeout: 10000 })
          .toBe(true);

        // 立刻切换至账号乙
        await openAccountMenu(page, userA.nickname);
        await page
          .getByRole('menuitem', { name: new RegExp(userB.nickname) })
          .click();
        await expect(
          page.getByRole('button', { name: `个人资料 ${userB.nickname}` }),
        ).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('暂无相关通知')).toBeVisible({
          timeout: 10000,
        });

        // 释放账号甲迟到的通知响应
        releaseSlowNotifications();
        await page.waitForTimeout(400);

        await expect(page.getByText('迟到的账号甲通知人')).toHaveCount(0);
        const notifNavLink = page.locator('aside a[href="/notifications"]');
        await expect(notifNavLink).not.toContainText('8');

        await page.unroute('**/api/notifications*');
      } finally {
        await peerCtx.close();
      }
    });

    test('AC-5: 未登录用户从他人主页点击发私信并登录后直接进入与该用户的聊天窗口', async ({
      page,
      browser,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const targetCtx = await browser.newContext();

      try {
        const targetUser = await loginViaApi(
          targetCtx.request,
          makeEmail('ac5-target'),
          '目标创作者戊',
        );

        await page.goto(`/users/${targetUser.id}`);
        const dmButton = page.getByRole('button', { name: '发私信' });
        await expect(dmButton).toBeVisible({ timeout: 10000 });
        await dmButton.click();

        // 弹出登录框并完成登录
        await loginViaAuthDialog(page, makeEmail('ac5-guest'), '刚登录访客己');

        // 登录后应直接打开与目标创作者戊的聊天窗口
        await expect(page).toHaveURL(/\/messages/);
        const draftInput = page.getByPlaceholder('输入私信内容，按回车发送...');
        await expect(draftInput).toBeVisible({ timeout: 10000 });
        await expect(page.getByText(targetUser.nickname).first()).toBeVisible();

        await page.screenshot({
          path: '/tmp/dm-after-guest-login.png',
          fullPage: false,
        });
      } finally {
        await targetCtx.close();
      }
    });
  });
