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
  .serial('DM GET read-only CSRF protection and explicit POST read confirmation', () => {
    test('cross-site GET /api/messages/with/:peerId does not alter totalUnread, while POST /read clears it', async ({
      browser,
    }) => {
      const ctxA = await browser.newContext();
      const ctxB = await browser.newContext();
      try {
        const suffix = Date.now().toString().slice(-5);
        const userA = await loginUser(
          ctxA.request,
          makeEmail('dm-csrf-a'),
          `发送者甲${suffix}`,
        );
        const userB = await loginUser(
          ctxB.request,
          makeEmail('dm-csrf-b'),
          `接收者乙${suffix}`,
        );

        // User A sends 1 unread DM to User B
        const sendRes = await ctxA.request.post(
          `/api/messages/with/${userB.id}`,
          {
            data: { content: `跨站GET只读校验消息-${suffix}` },
          },
        );
        expect(sendRes.status()).toBe(201);

        // Confirm totalUnread == 1 before cross-site GET
        const convBeforeRes = await ctxB.request.get(
          '/api/messages/conversations',
        );
        expect(convBeforeRes.status()).toBe(200);
        const convBefore = await convBeforeRes.json();
        expect(convBefore.totalUnread).toBe(1);

        // Simulate cross-site top-level GET navigation with session cookie
        const crossSiteGetRes = await ctxB.request.get(
          `/api/messages/with/${userA.id}`,
          {
            headers: {
              'Sec-Fetch-Site': 'cross-site',
              'Sec-Fetch-Mode': 'navigate',
              Referer: 'https://example.invalid/',
            },
          },
        );
        expect(crossSiteGetRes.status()).toBe(200);
        const threadJson = await crossSiteGetRes.json();
        expect(threadJson.peer.id).toBe(userA.id);
        expect(threadJson.messages).toHaveLength(1);
        expect(threadJson.messages[0].isRead).toBe(false);

        // totalUnread MUST still be 1 after cross-site GET
        const convAfterGetRes = await ctxB.request.get(
          '/api/messages/conversations',
        );
        expect(convAfterGetRes.status()).toBe(200);
        const convAfterGet = await convAfterGetRes.json();
        expect(convAfterGet.totalUnread).toBe(1);

        // Explicit POST /api/messages/with/:peerId/read clears unread count to 0
        const postReadRes = await ctxB.request.post(
          `/api/messages/with/${userA.id}/read`,
        );
        expect(postReadRes.status()).toBe(200);
        const postReadJson = await postReadRes.json();
        expect(postReadJson).toEqual({ ok: true, totalUnread: 0 });

        const convAfterPostRes = await ctxB.request.get(
          '/api/messages/conversations',
        );
        expect(convAfterPostRes.status()).toBe(200);
        const convAfterPost = await convAfterPostRes.json();
        expect(convAfterPost.totalUnread).toBe(0);
      } finally {
        await ctxA.close();
        await ctxB.close();
      }
    });

    test('MessagesView explicitly calls POST /read on unread thread open and skips redundant POST /read on already-read thread', async ({
      browser,
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ctxSender = await browser.newContext();
      try {
        const suffix = Date.now().toString().slice(-5);
        const receiver = await loginUser(
          page.request,
          makeEmail('dm-ui-recv'),
          `UI接收者${suffix}`,
        );
        const sender = await loginUser(
          ctxSender.request,
          makeEmail('dm-ui-send'),
          `UI发送者${suffix}`,
        );

        const dmContent = `显式已读确认消息-${suffix}`;
        const sendRes = await ctxSender.request.post(
          `/api/messages/with/${receiver.id}`,
          {
            data: { content: dmContent },
          },
        );
        expect(sendRes.status()).toBe(201);

        let readPostCount = 0;
        page.on('request', (req) => {
          if (
            req.method() === 'POST' &&
            new URL(req.url()).pathname ===
              `/api/messages/with/${sender.id}/read`
          ) {
            readPostCount += 1;
          }
        });

        await page.goto('/messages');
        const listPane = page.getByTestId('messages-conversation-list');
        const senderRow = listPane.getByRole('button', {
          name: new RegExp(sender.nickname),
        });
        await expect(senderRow).toBeVisible({ timeout: 15_000 });
        await page.screenshot({ path: '/tmp/dm-unread-before-open.png' });

        // Clicking unread conversation triggers POST /api/messages/with/:peerId/read
        const readResponsePromise = page.waitForResponse(
          (res) =>
            res.request().method() === 'POST' &&
            new URL(res.url()).pathname ===
              `/api/messages/with/${sender.id}/read`,
        );
        await senderRow.click();

        const readRes = await readResponsePromise;
        expect(readRes.status()).toBe(200);
        expect(await readRes.json()).toEqual({ ok: true, totalUnread: 0 });
        await expect(
          page.getByTestId('messages-chat-pane').getByText(dmContent),
        ).toBeVisible({ timeout: 10_000 });
        expect(readPostCount).toBe(1);

        await page.screenshot({ path: '/tmp/dm-unread-after-open.png' });

        // Reload /messages and reopen the already-read conversation: should NOT call POST /read again
        await page.reload();
        const reloadedSenderRow = page
          .getByTestId('messages-conversation-list')
          .getByRole('button', { name: new RegExp(sender.nickname) });
        await expect(reloadedSenderRow).toBeVisible({ timeout: 15_000 });
        await reloadedSenderRow.click();
        await expect(
          page.getByTestId('messages-chat-pane').getByText(dmContent),
        ).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(500);
        expect(readPostCount).toBe(1);
      } finally {
        await ctxSender.close();
      }
    });
  });
