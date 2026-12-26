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

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('DM history search & jump-to-message context loading', () => {
  test('supports cross-conversation grouped search, jump with highlight & return to latest, in-thread search navigation, and privacy filters', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    const ctxBob = await browser.newContext();
    const ctxCarol = await browser.newContext();
    const ctxBlocked = await browser.newContext();
    try {
      const tag = `DmHist${Date.now().toString().slice(-5)}`;
      const alice = await loginUser(
        page.request,
        makeEmail('dm-hist-alice'),
        `${tag}_Alice`,
      );
      const bob = await loginUser(
        ctxBob.request,
        makeEmail('dm-hist-bob'),
        `${tag}_Bob`,
      );
      const carol = await loginUser(
        ctxCarol.request,
        makeEmail('dm-hist-carol'),
        `${tag}_Carol`,
      );
      const blocked = await loginUser(
        ctxBlocked.request,
        makeEmail('dm-hist-blocked'),
        `${tag}_Blocked`,
      );

      // Mutual follow so all conversations land in inbox
      for (const peer of [bob, carol, blocked]) {
        const fRes = await page.request.post(`/api/users/${peer.id}/follow`);
        expect(fRes.status()).toBe(200);
      }

      // Send 56 messages between Alice and Bob so early messages are outside the first 50-message page
      let earlyAlphaId = '';
      let earlyMeetingId = '';
      let latestMeetingId = '';
      let recalledId = '';
      let deletedId = '';

      for (let i = 1; i <= 56; i += 1) {
        let content = `${tag} 日常沟通第 ${i} 条消息`;
        if (i === 3) {
          content = `${tag} 早期暗号项目ALPHA https://example.com/alpha`;
        } else if (i === 4) {
          content = `${tag} 会议链接方案第一版`;
        } else if (i === 10) {
          content = `${tag} 已撤回测试词`;
        } else if (i === 11) {
          content = `${tag} 单边删除测试词`;
        } else if (i === 54) {
          content = `${tag} 会议链接方案最终版`;
        }

        const senderReq = i % 2 === 1 ? page.request : ctxBob.request;
        const receiverId = i % 2 === 1 ? bob.id : alice.id;
        const sendRes = await senderReq.post(
          `/api/messages/with/${receiverId}`,
          {
            data: { content },
          },
        );
        expect(sendRes.status()).toBe(201);
        const sendJson = await sendRes.json();
        const msgId = sendJson.message.id as string;
        if (i === 3) earlyAlphaId = msgId;
        if (i === 4) earlyMeetingId = msgId;
        if (i === 10) recalledId = msgId;
        if (i === 11) deletedId = msgId;
        if (i === 54) latestMeetingId = msgId;
      }

      // Recall message #10 (sent by Bob) and one-sided delete message #11 (by Alice)
      const recallRes = await ctxBob.request.post(
        `/api/messages/${recalledId}/recall`,
      );
      expect(recallRes.status()).toBe(200);

      const deleteRes = await page.request.delete(`/api/messages/${deletedId}`);
      expect(deleteRes.status()).toBe(200);

      // Carol message & Blocked user message
      const carolSend = await ctxCarol.request.post(
        `/api/messages/with/${alice.id}`,
        { data: { content: `${tag} 摄影器材清单已整理` } },
      );
      expect(carolSend.status()).toBe(201);

      const blockedSend = await ctxBlocked.request.post(
        `/api/messages/with/${alice.id}`,
        { data: { content: `${tag} 拉黑关键词测试内容` } },
      );
      expect(blockedSend.status()).toBe(201);

      // Alice blocks blocked user
      const blockRes = await page.request.post(
        `/api/users/${blocked.id}/block`,
      );
      expect(blockRes.status()).toBe(200);

      // 1. Open /messages and search in left sidebar for early message outside the latest 50-message page
      await page.goto('/messages', { waitUntil: 'domcontentloaded' });
      const sidebarSearch = page.getByTestId('messages-conversation-search');
      await expect(sidebarSearch).toBeVisible();

      await sidebarSearch.fill(`${tag} 早期暗号项目ALPHA`);
      const hitBtn = page.getByTestId(`dm-search-hit-${earlyAlphaId}`);
      await expect(page.getByTestId('dm-search-group-messages')).toBeVisible();
      await expect(hitBtn).toBeVisible();
      await expect(hitBtn.locator('mark').first()).toBeVisible();

      // Click hit -> jumps to Bob's thread centered around earlyAlphaId
      await hitBtn.click();
      const targetMsg = page.getByTestId(`dm-message-${earlyAlphaId}`);
      await expect(targetMsg).toBeVisible();
      await expect(targetMsg).toHaveAttribute('data-highlighted', 'true');
      await expect(page.getByTestId('dm-return-latest-button')).toBeVisible();
      await expect(page.getByTestId('dm-load-newer-button')).toBeVisible();

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-history-search-jump-desktop.png',
        });
      }

      // Verify recalled, one-sided deleted, and blocked keywords return empty results
      for (const hiddenKw of [
        `${tag} 已撤回测试词`,
        `${tag} 单边删除测试词`,
        `${tag} 拉黑关键词测试内容`,
      ]) {
        await sidebarSearch.fill(hiddenKw);
        await expect(
          page.getByTestId('messages-conversation-search-empty'),
        ).toBeVisible();
      }
      await page.getByTestId('messages-conversation-search-clear').click();

      // 2. Return to latest messages
      await page.getByTestId('dm-return-latest-button').click();
      await expect(
        page.getByTestId(`dm-message-${latestMeetingId}`),
      ).toBeVisible();
      await expect(page.getByTestId('dm-return-latest-button')).toBeHidden();

      // 3. In-thread search bar in chat header
      await page.getByTestId('dm-header-search-button').click();
      const threadSearchBar = page.getByTestId('dm-thread-search-bar');
      await expect(threadSearchBar).toBeVisible();

      const threadSearchInput = page.getByTestId('dm-thread-search-input');
      await threadSearchInput.fill(`${tag} 会议链接方案`);
      await expect(page.getByTestId('dm-thread-search-results')).toBeVisible();
      await expect(page.getByTestId('dm-thread-search-count')).toContainText(
        '1 / 2',
      );

      // Navigate next -> jumps to earlier hit (earlyMeetingId)
      await page.getByTestId('dm-thread-search-next').click();
      await expect(page.getByTestId('dm-thread-search-count')).toContainText(
        '2 / 2',
      );
      await expect(
        page.getByTestId(`dm-message-${earlyMeetingId}`),
      ).toBeVisible();
      await expect(page.getByTestId('dm-return-latest-button')).toBeVisible();

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-thread-search-desktop.png',
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({
          path: '/tmp/dm-thread-search-mobile.png',
        });
      }

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxBob.close();
      await ctxCarol.close();
      await ctxBlocked.close();
    }
  });
});
