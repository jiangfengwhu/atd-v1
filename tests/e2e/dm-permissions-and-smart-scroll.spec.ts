import {
  type APIRequestContext,
  expect,
  test,
  type WebSocketRoute,
} from '@playwright/test';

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
  expect(sendJson.devCode).toMatch(/^\d{6}$/);

  const verifyRes = await request.post('/api/auth/verify-code', {
    data: { email, code: sendJson.devCode, nickname },
  });
  expect(verifyRes.status()).toBe(200);
  const verifyJson = await verifyRes.json();
  expect(verifyJson.ok).toBe(true);
  return verifyJson.user;
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe
  .serial('DM permission state machine & smart scroll E2E', () => {
    test('AC-1 & AC-2: unblocking in MessagesView refreshes permissions without flashing policy banner and respects server privacy policy', async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);

      const me = await loginUser(
        page.request,
        makeEmail('unblock-me'),
        `解封测试我${suffix}`,
      );

      const ctxOpen = await browser.newContext();
      const ctxClosed = await browser.newContext();
      try {
        const openPeer = await loginUser(
          ctxOpen.request,
          makeEmail('unblock-open'),
          `允许私信好友${suffix}`,
        );
        const closedPeer = await loginUser(
          ctxClosed.request,
          makeEmail('unblock-closed'),
          `关闭私信好友${suffix}`,
        );

        // Seed initial messages so both conversations exist in sidebar
        expect(
          (
            await ctxOpen.request.post(`/api/messages/with/${me.id}`, {
              data: { content: `你好，我是允许私信的好友-${suffix}` },
            })
          ).status(),
        ).toBe(201);
        expect(
          (
            await ctxClosed.request.post(`/api/messages/with/${me.id}`, {
              data: { content: `你好，我稍后会关闭私信-${suffix}` },
            })
          ).status(),
        ).toBe(201);

        // Closed peer sets dmPolicy = 'none'
        expect(
          (
            await ctxClosed.request.put('/api/messages/privacy', {
              data: { dmPolicy: 'none' },
            })
          ).status(),
        ).toBe(200);

        // 1. Open /messages, select openPeer, block via SafetyActionMenu, then unblock via bottom banner
        await page.goto('/messages');
        const convList = page.getByTestId('messages-conversation-list');
        const chatPane = page.getByTestId('messages-chat-pane');

        await convList
          .getByRole('button', { name: new RegExp(openPeer.nickname) })
          .click();
        await expect(
          chatPane.getByText(`你好，我是允许私信的好友-${suffix}`),
        ).toBeVisible({ timeout: 15_000 });

        await page.getByTestId('dm-safety-menu').click();
        await page.getByTestId('safety-menu-block').click();
        const confirmDialog = page.getByTestId('dm-block-confirm-dialog');
        await expect(confirmDialog).toBeVisible();
        await confirmDialog.getByRole('button', { name: '确认拉黑' }).click();

        const blockedBanner = chatPane.getByTestId('dm-blocked-by-me-banner');
        await expect(blockedBanner).toBeVisible({ timeout: 10_000 });

        const composer = chatPane.locator('form textarea');
        await expect(composer).toBeDisabled();

        // Install MutationObserver to assert dm-policy-blocked-banner NEVER flashes during unblock
        await page.evaluate(() => {
          (window as unknown as Record<string, boolean>).__policyBannerFlashed =
            false;
          const observer = new MutationObserver(() => {
            if (
              document.querySelector('[data-testid="dm-policy-blocked-banner"]')
            ) {
              (
                window as unknown as Record<string, boolean>
              ).__policyBannerFlashed = true;
            }
          });
          observer.observe(document.body, { childList: true, subtree: true });
          (
            window as unknown as Record<string, MutationObserver>
          ).__policyObserver = observer;
        });

        await blockedBanner.getByRole('button', { name: '解除拉黑' }).click();
        await expect(blockedBanner).toBeHidden({ timeout: 10_000 });
        await expect(
          chatPane.getByTestId('dm-policy-blocked-banner'),
        ).toHaveCount(0);
        await expect(composer).toBeEnabled({ timeout: 10_000 });

        const flashed = await page.evaluate(() => {
          const obs = (
            window as unknown as Record<string, MutationObserver | undefined>
          ).__policyObserver;
          obs?.disconnect();
          return Boolean(
            (window as unknown as Record<string, boolean>)
              .__policyBannerFlashed,
          );
        });
        expect(flashed).toBe(false);

        // Immediately send a message without switching threads
        const replyText = `解除拉黑后立刻发送成功-${suffix}`;
        await composer.fill(replyText);
        await chatPane.getByRole('button', { name: '发送' }).click();
        await expect(chatPane.getByText(replyText)).toBeVisible({
          timeout: 10_000,
        });

        if (shouldCapture) {
          await page.screenshot({ path: '/tmp/dm-unblock-restored.png' });
        }

        // 2. Select closedPeer, block, then unblock via top SafetyActionMenu -> must show policy banner & stay disabled
        await convList
          .getByRole('button', { name: new RegExp(closedPeer.nickname) })
          .click();
        await expect(
          chatPane.getByText(`你好，我稍后会关闭私信-${suffix}`),
        ).toBeVisible({ timeout: 15_000 });

        await page.getByTestId('dm-safety-menu').click();
        await page.getByTestId('safety-menu-block').click();
        await expect(confirmDialog).toBeVisible();
        await confirmDialog.getByRole('button', { name: '确认拉黑' }).click();
        await expect(blockedBanner).toBeVisible({ timeout: 10_000 });

        await page.getByTestId('dm-safety-menu').click();
        await page.getByTestId('safety-menu-unblock').click();

        await expect(blockedBanner).toBeHidden({ timeout: 10_000 });
        const policyBanner = chatPane.getByTestId('dm-policy-blocked-banner');
        await expect(policyBanner).toBeVisible({ timeout: 10_000 });
        await expect(policyBanner).toContainText('对方已关闭私信接收');
        await expect(composer).toBeDisabled();

        expect(pageErrors).toEqual([]);
      } finally {
        await ctxOpen.close();
        await ctxClosed.close();
      }
    });

    test('AC-3 & AC-4: ProfileView disables DM button with reason when canMessage is false, refreshes on unblock, and MessagesView skips empty blocked placeholder', async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);

      await loginUser(
        page.request,
        makeEmail('profile-me'),
        `主页查看者${suffix}`,
      );

      const ctxFollowingOnly = await browser.newContext();
      const ctxRaceUser = await browser.newContext();
      const ctxOpen = await browser.newContext();
      try {
        const restrictedUser = await loginUser(
          ctxFollowingOnly.request,
          makeEmail('profile-restricted'),
          `仅关注私信${suffix}`,
        );
        const raceUser = await loginUser(
          ctxRaceUser.request,
          makeEmail('profile-race'),
          `刚关闭私信${suffix}`,
        );
        const openUser = await loginUser(
          ctxOpen.request,
          makeEmail('profile-open'),
          `主页解封目标${suffix}`,
        );

        // restrictedUser sets dmPolicy = 'following' (does not follow me)
        expect(
          (
            await ctxFollowingOnly.request.put('/api/messages/privacy', {
              data: { dmPolicy: 'following' },
            })
          ).status(),
        ).toBe(200);

        // 1. Visit restrictedUser profile -> DM button disabled + reason banner visible
        await page.goto(`/users/${restrictedUser.id}`);
        const dmButton = page.getByTestId('profile-dm-button');
        await expect(dmButton).toBeVisible({ timeout: 15_000 });
        await expect(dmButton).toBeDisabled();

        const reasonBanner = page.getByTestId('profile-dm-blocked-reason');
        await expect(reasonBanner).toBeVisible();
        await expect(reasonBanner).toContainText('对方仅接收所关注用户的私信');

        if (shouldCapture) {
          await page.screenshot({ path: '/tmp/profile-dm-blocked-reason.png' });
        }

        // 2. Simulate opening an empty thread for a user who just turned off DMs -> no synthetic placeholder in sidebar
        await page.goto(`/users/${raceUser.id}`);
        await expect(page.getByTestId('profile-dm-button')).toBeEnabled({
          timeout: 15_000,
        });
        expect(
          (
            await ctxRaceUser.request.put('/api/messages/privacy', {
              data: { dmPolicy: 'none' },
            })
          ).status(),
        ).toBe(200);

        await page.getByTestId('profile-dm-button').click();
        const chatPane = page.getByTestId('messages-chat-pane');
        await expect(
          chatPane.getByTestId('dm-policy-blocked-banner'),
        ).toBeVisible({ timeout: 15_000 });

        const convList = page.getByTestId('messages-conversation-list');
        await expect(convList.getByText('开始新的私信对话...')).toHaveCount(0);
        await expect(convList.getByText(raceUser.nickname)).toHaveCount(0);

        // 3. Block openUser, visit profile, unblock on profile -> refetches profile and enables DM button
        expect(
          (await page.request.post(`/api/users/${openUser.id}/block`)).status(),
        ).toBe(200);

        await page.goto(`/users/${openUser.id}`);
        await expect(page.getByTestId('profile-dm-button')).toBeDisabled({
          timeout: 15_000,
        });

        await page.getByRole('button', { name: '解除拉黑' }).click();
        await expect(page.getByTestId('profile-dm-button')).toBeEnabled({
          timeout: 10_000,
        });
        await expect(page.getByTestId('profile-dm-blocked-reason')).toHaveCount(
          0,
        );

        expect(pageErrors).toEqual([]);
      } finally {
        await ctxFollowingOnly.close();
        await ctxRaceUser.close();
        await ctxOpen.close();
      }
    });

    test('AC-5: receiving dm:new while scrolled up keeps scroll position and shows clickable new-messages pill', async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);

      const me = await loginUser(
        page.request,
        makeEmail('scroll-me'),
        `滚底测试我${suffix}`,
      );

      const ctxPeer = await browser.newContext();
      try {
        const peer = await loginUser(
          ctxPeer.request,
          makeEmail('scroll-peer'),
          `滚底测试好友${suffix}`,
        );

        // Seed enough messages to create a scrollable chat container (> 400px height)
        for (let i = 1; i <= 18; i += 1) {
          const res = await ctxPeer.request.post(
            `/api/messages/with/${me.id}`,
            {
              data: {
                content: `历史聊天记录第 ${i} 条 - ${suffix} - 用于撑开滚动容器高度以便测试向上翻看历史记录`,
              },
            },
          );
          expect(res.status()).toBe(201);
        }

        const wsRoutes: WebSocketRoute[] = [];
        await page.routeWebSocket('**/api/ws', (ws) => {
          wsRoutes.push(ws);
          ws.send(
            JSON.stringify({
              type: 'connected',
              userId: me.id,
              timestamp: new Date().toISOString(),
            }),
          );
        });

        await page.goto('/messages');
        const convList = page.getByTestId('messages-conversation-list');
        await convList
          .getByRole('button', { name: new RegExp(peer.nickname) })
          .click();

        const chatPane = page.getByTestId('messages-chat-pane');
        await expect(
          chatPane.getByText(`历史聊天记录第 18 条 - ${suffix}`, {
            exact: false,
          }),
        ).toBeVisible({ timeout: 15_000 });

        const scrollContainer = page.getByTestId('messages-scroll-container');
        const metricsBefore = await scrollContainer.evaluate((el) => ({
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          scrollTop: el.scrollTop,
        }));
        expect(
          metricsBefore.scrollHeight - metricsBefore.clientHeight,
        ).toBeGreaterThan(200);

        // Scroll up near top (> 120px away from bottom)
        await scrollContainer.evaluate((el) => {
          el.scrollTop = 40;
          el.dispatchEvent(new Event('scroll', { bubbles: true }));
        });
        const scrolledTopBefore = await scrollContainer.evaluate(
          (el) => el.scrollTop,
        );
        expect(scrolledTopBefore).toBeLessThanOrEqual(60);

        // Push two realtime dm:new events from peer via WebSocket
        expect(wsRoutes.length).toBeGreaterThan(0);
        const activeWs = wsRoutes[wsRoutes.length - 1];

        activeWs.send(
          JSON.stringify({
            type: 'dm:new',
            receiverId: me.id,
            totalUnread: 1,
            sender: {
              id: peer.id,
              nickname: peer.nickname,
              avatarSeed: 'seed',
              avatarUrl: '',
              bio: '',
            },
            message: {
              id: `rt-msg-1-${suffix}`,
              senderId: peer.id,
              receiverId: me.id,
              content: `实时推送新消息 A - ${suffix}`,
              sharedPost: null,
              isRead: false,
              createdAt: new Date().toISOString(),
            },
          }),
        );

        const newPill = page.getByTestId('dm-new-messages-pill');
        await expect(newPill).toBeVisible({ timeout: 10_000 });
        await expect(newPill).toContainText('1 条新消息');

        // Scroll position MUST remain near 40 (not forced to bottom)
        const scrolledTopAfterFirst = await scrollContainer.evaluate(
          (el) => el.scrollTop,
        );
        expect(
          Math.abs(scrolledTopAfterFirst - scrolledTopBefore),
        ).toBeLessThan(20);

        // Push second realtime dm:new event -> count increments to 2
        activeWs.send(
          JSON.stringify({
            type: 'dm:new',
            receiverId: me.id,
            totalUnread: 2,
            sender: {
              id: peer.id,
              nickname: peer.nickname,
              avatarSeed: 'seed',
              avatarUrl: '',
              bio: '',
            },
            message: {
              id: `rt-msg-2-${suffix}`,
              senderId: peer.id,
              receiverId: me.id,
              content: `实时推送新消息 B - ${suffix}`,
              sharedPost: null,
              isRead: false,
              createdAt: new Date().toISOString(),
            },
          }),
        );
        await expect(newPill).toContainText('2 条新消息');

        if (shouldCapture) {
          await page.screenshot({ path: '/tmp/dm-smart-scroll-new-pill.png' });
        }

        // Click the floating pill -> smoothly scrolls to bottom and hides pill
        await newPill.click();
        await expect(newPill).toBeHidden({ timeout: 5_000 });

        await expect
          .poll(
            async () =>
              scrollContainer.evaluate(
                (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
              ),
            { timeout: 5_000 },
          )
          .toBeLessThan(120);

        await expect(
          chatPane.getByText(`实时推送新消息 B - ${suffix}`),
        ).toBeVisible();

        expect(pageErrors).toEqual([]);
      } finally {
        await ctxPeer.close();
      }
    });
  });
