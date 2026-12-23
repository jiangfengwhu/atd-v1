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
  .serial('DM fetch deduplication and lazy privacy loading', () => {
    test('deduplicates conversation list fetches on thread switch, initialPeerId mount, WS reconnect, and lazy-loads DM privacy', async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const suffix = Date.now().toString().slice(-5);

      const userMain = await loginUser(
        page.request,
        makeEmail('dm-dedupe-main'),
        `去重主号${suffix}`,
      );

      const ctxA = await browser.newContext();
      const ctxB = await browser.newContext();
      try {
        const peerA = await loginUser(
          ctxA.request,
          makeEmail('dm-dedupe-a'),
          `好友甲${suffix}`,
        );
        const peerB = await loginUser(
          ctxB.request,
          makeEmail('dm-dedupe-b'),
          `好友乙${suffix}`,
        );

        // Seed unread messages from both peers
        const msgA = `甲的消息-${suffix}`;
        const msgB = `乙的消息-${suffix}`;
        expect(
          (
            await ctxA.request.post(`/api/messages/with/${userMain.id}`, {
              data: { content: msgA },
            })
          ).status(),
        ).toBe(201);
        expect(
          (
            await ctxB.request.post(`/api/messages/with/${userMain.id}`, {
              data: { content: msgB },
            })
          ).status(),
        ).toBe(201);

        // Track network calls
        let listCalls = 0;
        let privacyCalls = 0;
        page.on('request', (req) => {
          if (req.method() !== 'GET') return;
          const url = new URL(req.url());
          if (url.pathname === '/api/messages/conversations') {
            listCalls += 1;
          } else if (url.pathname === '/api/messages/privacy') {
            privacyCalls += 1;
          }
        });

        // Intercept WebSocket so we can deterministically trigger reconnect
        const wsRoutes: WebSocketRoute[] = [];
        await page.routeWebSocket('**/api/ws', (ws) => {
          wsRoutes.push(ws);
          ws.send(
            JSON.stringify({
              type: 'connected',
              userId: userMain.id,
              timestamp: new Date().toISOString(),
            }),
          );
        });

        // 1. Navigate to peerA profile and click "发私信" to mount MessagesView with initialPeerId
        await page.goto(`/users/${peerA.id}`);
        const dmButton = page.getByRole('button', { name: '发私信' });
        await expect(dmButton).toBeVisible({ timeout: 15_000 });
        await dmButton.click();

        const listPane = page.getByTestId('messages-conversation-list');
        const chatPane = page.getByTestId('messages-chat-pane');
        await expect(listPane.getByText(peerA.nickname)).toBeVisible({
          timeout: 15_000,
        });
        await expect(chatPane.getByText(msgA)).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(300);

        // Only 1 listConversations call on initialPeerId mount, and 0 privacy calls
        expect(listCalls).toBe(1);
        expect(privacyCalls).toBe(0);

        // 2. Switch to unread conversation (peerB) -> no extra listConversations or privacy calls
        await listPane
          .getByRole('button', { name: new RegExp(peerB.nickname) })
          .click();
        await expect(chatPane.getByText(msgB)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(300);
        expect(listCalls).toBe(1);
        expect(privacyCalls).toBe(0);

        // 3. Switch back to already-read conversation (peerA) -> no extra listConversations or privacy calls
        await listPane
          .getByRole('button', { name: new RegExp(peerA.nickname) })
          .click();
        await expect(chatPane.getByText(msgA)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(300);
        expect(listCalls).toBe(1);
        expect(privacyCalls).toBe(0);

        await page.screenshot({ path: '/tmp/dm-dedupe-thread-desktop.png' });

        // 4. Trigger WebSocket reconnect -> exactly 1 extra listConversations call (total 2)
        expect(wsRoutes.length).toBeGreaterThanOrEqual(1);
        const listBeforeReconnect = listCalls;
        wsRoutes[wsRoutes.length - 1].close({ code: 1006, reason: 'drop' });
        await expect
          .poll(() => wsRoutes.length, { timeout: 15_000 })
          .toBeGreaterThan(1);
        await page.waitForTimeout(500);
        expect(listCalls - listBeforeReconnect).toBe(1);
        expect(privacyCalls).toBe(0);

        // 5. Open privacy popover -> triggers exactly 1 GET /api/messages/privacy
        await page.getByTestId('messages-privacy-button').click();
        const popover = page.getByTestId('dm-privacy-popover');
        await expect(popover).toBeVisible();
        await expect(
          page.getByTestId('dm-privacy-option-everyone'),
        ).toBeVisible();
        expect(privacyCalls).toBe(1);

        await page.screenshot({ path: '/tmp/dm-lazy-privacy-popover.png' });

        // Close and reopen privacy popover -> no additional GET /api/messages/privacy
        await page.keyboard.press('Escape');
        await expect(popover).toBeHidden();
        await page.getByTestId('messages-privacy-button').click();
        await expect(popover).toBeVisible();
        await page.waitForTimeout(200);
        expect(privacyCalls).toBe(1);
      } finally {
        await ctxA.close();
        await ctxB.close();
      }
    });
  });
