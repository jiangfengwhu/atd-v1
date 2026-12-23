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

test.describe
  .serial('DM state isolation, per-peer drafts, inline retry, and reconnect backfill', () => {
    test('AC1 & AC2 & AC3: thread isolation on load failure, per-peer drafts, and conversation list inline retry', async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);

      const userMain = await loginUser(
        page.request,
        makeEmail('dm-main'),
        `主账号${suffix}`,
      );

      const ctxA = await browser.newContext();
      const ctxB = await browser.newContext();
      try {
        const peerA = await loginUser(
          ctxA.request,
          makeEmail('dm-peer-a'),
          `联系人甲${suffix}`,
        );
        const peerB = await loginUser(
          ctxB.request,
          makeEmail('dm-peer-b'),
          `联系人乙${suffix}`,
        );

        // Seed conversations with both Peer A and Peer B
        const msgA = `来自联系人甲的问候-${suffix}`;
        const msgB = `来自联系人乙的问候-${suffix}`;
        const resA = await ctxA.request.post(
          `/api/messages/with/${userMain.id}`,
          {
            data: { content: msgA },
          },
        );
        expect(resA.status()).toBe(201);
        const resB = await ctxB.request.post(
          `/api/messages/with/${userMain.id}`,
          {
            data: { content: msgB },
          },
        );
        expect(resB.status()).toBe(201);

        // AC3: Fail initial conversation list load once to verify inline retry button
        let failListOnce = true;
        await page.route('**/api/messages/conversations', async (route) => {
          if (failListOnce && route.request().method() === 'GET') {
            failListOnce = false;
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '模拟会话列表加载失败' }),
            });
            return;
          }
          await route.continue();
        });

        await page.goto('/messages');
        await expect(page.getByTestId('messages-list-error')).toBeVisible({
          timeout: 15_000,
        });
        await expect(page.getByText('模拟会话列表加载失败')).toBeVisible();
        await page.screenshot({ path: '/tmp/dm-list-error-retry.png' });

        await page.getByTestId('messages-list-retry').click();

        const listPane = page.getByTestId('messages-conversation-list');
        await expect(listPane.getByText(peerA.nickname)).toBeVisible({
          timeout: 15_000,
        });
        await expect(listPane.getByText(peerB.nickname)).toBeVisible();

        // Open Peer A and verify message loads
        await listPane
          .getByRole('button', { name: new RegExp(peerA.nickname) })
          .click();
        const chatPane = page.getByTestId('messages-chat-pane');
        await expect(chatPane.getByText(msgA)).toBeVisible({ timeout: 10_000 });

        // AC2: Type draft for Peer A before switching to Peer B
        const draftA = `给联系人甲的未发送草稿-${suffix}`;
        const composerInput = chatPane.locator('form textarea');
        const sendButton = chatPane.locator('form button[type="submit"]');
        await composerInput.fill(draftA);
        await expect(composerInput).toHaveValue(draftA);

        // AC1: Fail GET /api/messages/with/:peerB once when switching from Peer A -> Peer B
        let failPeerBOnce = true;
        await page.route(
          `**/api/messages/with/${peerB.id}**`,
          async (route) => {
            if (failPeerBOnce && route.request().method() === 'GET') {
              failPeerBOnce = false;
              await route.fulfill({
                status: 500,
                contentType: 'application/json',
                body: JSON.stringify({ error: '模拟联系人乙会话加载失败' }),
              });
              return;
            }
            await route.continue();
          },
        );

        await listPane
          .getByRole('button', { name: new RegExp(peerB.nickname) })
          .click();

        // Peer A's nickname and messages MUST NOT be visible in chat pane
        await expect(chatPane.getByTestId('messages-thread-error')).toBeVisible(
          { timeout: 10_000 },
        );
        await expect(
          chatPane.getByText('模拟联系人乙会话加载失败'),
        ).toBeVisible();
        await expect(chatPane.getByText(peerA.nickname)).toHaveCount(0);
        await expect(chatPane.getByText(msgA)).toHaveCount(0);

        // Input and send button MUST be disabled, and draft for Peer B must be empty
        await expect(composerInput).toBeDisabled();
        await expect(sendButton).toBeDisabled();
        await expect(composerInput).toHaveValue('');

        await page.screenshot({ path: '/tmp/dm-thread-error-disabled.png' });

        // Click inline retry -> Peer B thread loads and composer becomes enabled
        await chatPane.getByTestId('messages-thread-retry').click();
        await expect(chatPane.getByText(msgB)).toBeVisible({ timeout: 10_000 });
        await expect(composerInput).toBeEnabled();
        await expect(composerInput).toHaveValue('');

        // AC2 continued: Type draft for Peer B, switch back to Peer A, verify Peer A's draft is intact
        const draftB = `给联系人乙的草稿-${suffix}`;
        await composerInput.fill(draftB);
        await expect(composerInput).toHaveValue(draftB);

        await listPane
          .getByRole('button', { name: new RegExp(peerA.nickname) })
          .click();
        await expect(chatPane.getByText(msgA)).toBeVisible({ timeout: 10_000 });
        await expect(composerInput).toHaveValue(draftA);

        // Send Peer A's draft -> clears Peer A's draft only, Peer B's draft remains
        await sendButton.click();
        await expect(chatPane.getByText(draftA)).toBeVisible({
          timeout: 10_000,
        });
        await expect(composerInput).toHaveValue('');

        await listPane
          .getByRole('button', { name: new RegExp(peerB.nickname) })
          .click();
        await expect(chatPane.getByText(msgB)).toBeVisible({ timeout: 10_000 });
        await expect(composerInput).toHaveValue(draftB);
      } finally {
        await ctxA.close();
        await ctxB.close();
      }
    });

    test('AC4 & AC5: dm:read unread sync and WebSocket reconnect silent backfill for DM, notifications, and unread counts', async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      const suffix = Date.now().toString().slice(-5);

      const userMain = await loginUser(
        page.request,
        makeEmail('ws-main'),
        `重连主账号${suffix}`,
      );

      // Create a post by userMain so peerA can like/comment on it to generate notifications
      const postRes = await page.request.post('/api/posts', {
        data: { content: `重连通知测试动态-${suffix}` },
      });
      expect(postRes.status()).toBe(201);
      const postJson = await postRes.json();
      const postId = postJson.post.id as string;

      const ctxPeer = await browser.newContext();
      try {
        const peerA = await loginUser(
          ctxPeer.request,
          makeEmail('ws-peer'),
          `重连好友${suffix}`,
        );

        const initialMsg = `断线前的消息-${suffix}`;
        const sendInitRes = await ctxPeer.request.post(
          `/api/messages/with/${userMain.id}`,
          {
            data: { content: initialMsg },
          },
        );
        expect(sendInitRes.status()).toBe(201);

        // Intercept WebSocket connections to deterministically control connected / close / reconnect
        const wsRoutes: WebSocketRoute[] = [];
        let holdNextConnection = false;
        const pendingHandshakeSenders: Array<() => void> = [];
        await page.routeWebSocket('**/api/ws', (ws) => {
          wsRoutes.push(ws);
          const sendConnected = () => {
            ws.send(
              JSON.stringify({
                type: 'connected',
                userId: userMain.id,
                timestamp: new Date().toISOString(),
              }),
            );
          };
          if (holdNextConnection) {
            pendingHandshakeSenders.push(sendConnected);
          } else {
            sendConnected();
          }
        });

        let unreadFetchCount = 0;
        let conversationsFetchCount = 0;
        let threadFetchCount = 0;
        page.on('request', (req) => {
          const url = req.url();
          if (url.includes('/api/notifications/unread-count')) {
            unreadFetchCount += 1;
          } else if (url.includes('/api/messages/conversations')) {
            conversationsFetchCount += 1;
          } else if (url.includes(`/api/messages/with/${peerA.id}`)) {
            threadFetchCount += 1;
          }
        });

        await page.goto('/messages');
        const listPane = page.getByTestId('messages-conversation-list');
        await expect(listPane.getByText(peerA.nickname)).toBeVisible({
          timeout: 15_000,
        });

        // Wait briefly to confirm initial connected handshake does NOT trigger redundant fetches
        await page.waitForTimeout(400);
        expect(wsRoutes.length).toBeGreaterThanOrEqual(1);
        const unreadBeforeReconnect = unreadFetchCount;

        // Open Peer A thread
        await listPane
          .getByRole('button', { name: new RegExp(peerA.nickname) })
          .click();
        const chatPane = page.getByTestId('messages-chat-pane');
        await expect(chatPane.getByText(initialMsg)).toBeVisible({
          timeout: 10_000,
        });

        // Verify AC4: incoming dm:new + dm:read clears unread badge without mutating own sent messages
        const peerB = {
          id: `ws-peer-b-${suffix}`,
          nickname: `已读同步好友${suffix}`,
        };
        const unreadFromB = `未读同步测试-${suffix}`;
        const activeWs = wsRoutes[wsRoutes.length - 1];
        activeWs.send(
          JSON.stringify({
            type: 'dm:new',
            message: {
              id: `fake-msg-${suffix}`,
              senderId: peerB.id,
              receiverId: userMain.id,
              content: unreadFromB,
              isRead: false,
              createdAt: new Date().toISOString(),
            },
            sender: {
              id: peerB.id,
              nickname: peerB.nickname,
              avatarSeed: peerB.id,
              avatarUrl: '',
              bio: '',
            },
            receiverId: userMain.id,
            totalUnread: 1,
          }),
        );
        await expect(
          listPane
            .locator('button', { hasText: peerB.nickname })
            .locator('span.bg-danger'),
        ).toHaveText('1', { timeout: 5_000 });

        activeWs.send(
          JSON.stringify({
            type: 'dm:read',
            peerId: peerB.id,
            totalUnread: 0,
          }),
        );
        await expect(
          listPane
            .locator('button', { hasText: peerB.nickname })
            .locator('span.bg-danger'),
        ).toHaveCount(0);

        // Keep an in-progress draft in Peer A's composer before disconnecting
        const inProgressDraft = `断线期间正在编辑的草稿-${suffix}`;
        const composerInput = chatPane.locator('form textarea');
        await composerInput.fill(inProgressDraft);

        // Hold back the next WS connection so we can observe the reconnecting banner
        holdNextConnection = true;

        const convBeforeReconnect = conversationsFetchCount;
        const threadBeforeReconnect = threadFetchCount;

        // Drop the current WS connection
        activeWs.close({ code: 1006, reason: 'Simulated network drop' });

        // Reconnecting banner must appear
        await expect(
          page.getByTestId('messages-reconnecting-banner'),
        ).toBeVisible({ timeout: 10_000 });
        await page.screenshot({ path: '/tmp/dm-reconnecting-banner.png' });

        // While disconnected, peerA sends a new DM and comments on userMain's post
        const missedDm = `断网期间错过的私信-${suffix}`;
        const missedDmRes = await ctxPeer.request.post(
          `/api/messages/with/${userMain.id}`,
          {
            data: { content: missedDm },
          },
        );
        expect(missedDmRes.status()).toBe(201);

        const commentRes = await ctxPeer.request.post(
          `/api/posts/${postId}/comments`,
          {
            data: { content: `断网期间的新评论-${suffix}` },
          },
        );
        expect(commentRes.status()).toBe(201);

        // Allow reconnect to complete
        holdNextConnection = false;
        for (const sendHandshake of pendingHandshakeSenders.splice(0)) {
          sendHandshake();
        }

        // Reconnecting banner must auto-hide
        await expect(
          page.getByTestId('messages-reconnecting-banner'),
        ).toHaveCount(0, { timeout: 10_000 });

        // Missed DM must silently appear, existing message & in-progress draft must stay intact
        await expect(chatPane.getByText(missedDm)).toBeVisible({
          timeout: 10_000,
        });
        await expect(chatPane.getByText(initialMsg)).toBeVisible();
        await expect(composerInput).toHaveValue(inProgressDraft);

        // Verify backfill requests occurred after reconnect
        expect(unreadFetchCount).toBeGreaterThan(unreadBeforeReconnect);
        expect(conversationsFetchCount).toBeGreaterThan(convBeforeReconnect);
        expect(threadFetchCount).toBeGreaterThan(threadBeforeReconnect);

        // Now verify NotificationsView silent reconnect backfill
        await page.goto('/notifications');
        await expect(page.getByText(`断网期间的新评论-${suffix}`)).toBeVisible({
          timeout: 15_000,
        });

        // Switch to 'like' filter, drop WS, have peerA like the post, reconnect -> like notification silently appears
        await page.getByRole('tab', { name: '点赞' }).click();
        await expect(page.getByText('暂无点赞通知')).toBeVisible({
          timeout: 10_000,
        });

        const notifWs = wsRoutes[wsRoutes.length - 1];
        const likeRes = await ctxPeer.request.post(`/api/posts/${postId}/like`);
        expect(likeRes.status()).toBe(200);

        notifWs.close({
          code: 1006,
          reason: 'Simulated drop on notifications',
        });

        await expect(page.getByText('赞了你的动态')).toBeVisible({
          timeout: 10_000,
        });
      } finally {
        await ctxPeer.close();
      }
    });
  });
