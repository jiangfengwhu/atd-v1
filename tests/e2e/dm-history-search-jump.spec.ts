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
        '2 条',
      );

      // First Enter lands on index 0 (first hit: latestMeetingId) without skipping it
      await threadSearchInput.press('Enter');
      await expect(page.getByTestId('dm-thread-search-count')).toContainText(
        '1 / 2',
      );
      await expect(
        page.getByTestId(`dm-message-${latestMeetingId}`),
      ).toHaveAttribute('data-highlighted', 'true');

      // Navigate next -> jumps to earlier hit (earlyMeetingId)
      await page.getByTestId('dm-thread-search-next').click();
      await expect(page.getByTestId('dm-thread-search-count')).toContainText(
        '2 / 2',
      );
      await expect(
        page.getByTestId(`dm-message-${earlyMeetingId}`),
      ).toBeVisible();
      await expect(
        page.getByTestId(`dm-message-${earlyMeetingId}`),
      ).toHaveAttribute('data-highlighted', 'true');
      await expect(page.getByTestId('dm-return-latest-button')).toBeVisible();

      // Re-search and click prev from unpositioned state -> jumps to last hit (2 / 2)
      await page.getByTestId('dm-thread-search-clear').click();
      await threadSearchInput.fill(`${tag} 会议链接方案`);
      await expect(page.getByTestId('dm-thread-search-count')).toContainText(
        '2 条',
      );
      await page.getByTestId('dm-thread-search-prev').click();
      await expect(page.getByTestId('dm-thread-search-count')).toContainText(
        '2 / 2',
      );
      await expect(
        page.getByTestId(`dm-message-${earlyMeetingId}`),
      ).toBeVisible();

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

  test('handles mid-load cross-thread jump race, targeted around-retry in empty & loaded views, and search in empty inbox/requests', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    const ctxBob = await browser.newContext();
    const ctxEmptyInbox = await browser.newContext();
    try {
      const tag = `DmRace${Date.now().toString().slice(-5)}`;
      const alice = await loginUser(
        page.request,
        makeEmail('dm-race-alice'),
        `${tag}_Alice`,
      );
      const bob = await loginUser(
        ctxBob.request,
        makeEmail('dm-race-bob'),
        `${tag}_Bob`,
      );

      const followRes = await page.request.post(`/api/users/${bob.id}/follow`);
      expect(followRes.status()).toBe(200);

      let earlyTargetId = '';
      for (let i = 1; i <= 54; i += 1) {
        const content =
          i === 3
            ? `${tag} 历史锚点目标OMEGA`
            : `${tag} 普通历史消息第 ${i} 条`;
        const senderReq = i % 2 === 1 ? page.request : ctxBob.request;
        const receiverId = i % 2 === 1 ? bob.id : alice.id;
        const sendRes = await senderReq.post(
          `/api/messages/with/${receiverId}`,
          { data: { content } },
        );
        expect(sendRes.status()).toBe(201);
        const sendJson = await sendRes.json();
        if (i === 3) {
          earlyTargetId = sendJson.message.id as string;
        }
      }

      // 1. Mid-load cross-thread jump race: delay initial loadThread(bob) while clicking sidebar search hit for Bob
      let releaseDelayedThread!: () => void;
      const delayedThreadGate = new Promise<void>((resolve) => {
        releaseDelayedThread = resolve;
      });
      let sawDelayedLatestReq = false;

      const raceRouteHandler = async (
        route: Parameters<Parameters<typeof page.route>[1]>[0],
      ) => {
        const url = new URL(route.request().url());
        if (
          route.request().method() === 'GET' &&
          !url.searchParams.has('aroundMessageId') &&
          !sawDelayedLatestReq
        ) {
          sawDelayedLatestReq = true;
          await delayedThreadGate;
        }
        await route.continue();
      };
      await page.route(`**/api/messages/with/${bob.id}*`, raceRouteHandler);

      await page.goto('/messages', { waitUntil: 'domcontentloaded' });
      const bobConvBtn = page
        .locator('button', { hasText: `${tag}_Bob` })
        .first();
      await expect(bobConvBtn).toBeVisible();
      // Click Bob's conversation -> activePeerId becomes bob.id, loadThread is now pending
      await bobConvBtn.click();
      await expect
        .poll(() => sawDelayedLatestReq, { timeout: 5000 })
        .toBe(true);

      // While Bob's loadThread is still in-flight, search and click Bob's early message
      const sidebarSearch = page.getByTestId('messages-conversation-search');
      await sidebarSearch.fill(`${tag} 历史锚点目标OMEGA`);
      const hitBtn = page.getByTestId(`dm-search-hit-${earlyTargetId}`);
      await expect(hitBtn).toBeVisible();
      await hitBtn.click();

      const targetMsg = page.getByTestId(`dm-message-${earlyTargetId}`);
      await expect(targetMsg).toBeVisible();
      await expect(targetMsg).toHaveAttribute('data-highlighted', 'true');

      // Now release the stale loadThread response and ensure it does NOT clobber the jumped history view
      releaseDelayedThread();
      await page.waitForTimeout(200);
      await expect(targetMsg).toBeVisible();
      await expect(page.getByTestId('dm-return-latest-button')).toBeVisible();
      await page.unroute(`**/api/messages/with/${bob.id}*`, raceRouteHandler);

      // 2. Empty-thread error view targeted around retry + fallback-to-latest button
      await page.goto('/messages', { waitUntil: 'domcontentloaded' });
      let failAroundOnce = true;
      const aroundRequests: string[] = [];
      const retryRouteHandler = async (
        route: Parameters<Parameters<typeof page.route>[1]>[0],
      ) => {
        const url = new URL(route.request().url());
        const aroundId = url.searchParams.get('aroundMessageId');
        if (route.request().method() === 'GET' && aroundId) {
          aroundRequests.push(aroundId);
          if (failAroundOnce) {
            failAroundOnce = false;
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: '模拟定位历史消息服务异常' }),
            });
            return;
          }
        }
        await route.continue();
      };
      await page.route(`**/api/messages/with/${bob.id}*`, retryRouteHandler);

      await sidebarSearch.fill(`${tag} 历史锚点目标OMEGA`);
      await expect(hitBtn).toBeVisible();
      await hitBtn.click();

      await expect(page.getByTestId('messages-thread-error')).toBeVisible();
      await expect(
        page.getByTestId('messages-thread-fallback-latest'),
      ).toBeVisible();
      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-thread-around-error-empty.png',
        });
      }

      // Click retry -> should re-request with the same aroundMessageId and land on earlyTargetId
      await page.getByTestId('messages-thread-retry').click();
      await expect(targetMsg).toBeVisible();
      await expect(targetMsg).toHaveAttribute('data-highlighted', 'true');
      expect(aroundRequests).toEqual([earlyTargetId, earlyTargetId]);

      // 3. Loaded-thread bottom Banner targeted around retry
      await page.getByTestId('dm-return-latest-button').click();
      await expect(page.getByTestId('dm-return-latest-button')).toBeHidden();

      failAroundOnce = true;
      aroundRequests.length = 0;

      // Trigger around jump from sidebar search while Bob's thread is already loaded at latest
      await expect(hitBtn).toBeVisible();
      await hitBtn.click();

      await expect(
        page.getByTestId('messages-thread-error-banner'),
      ).toBeVisible();
      await expect(
        page.getByTestId('messages-thread-banner-retry'),
      ).toBeVisible();
      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-thread-around-error-banner.png',
        });
      }

      await page.getByTestId('messages-thread-banner-retry').click();
      await expect(
        page.getByTestId('messages-thread-error-banner'),
      ).toBeHidden();
      await expect(targetMsg).toBeVisible();
      await expect(targetMsg).toHaveAttribute('data-highlighted', 'true');
      expect(aroundRequests).toEqual([earlyTargetId, earlyTargetId]);
      await page.unroute(`**/api/messages/with/${bob.id}*`, retryRouteHandler);

      // 4. Empty requests tab search visibility (must not be masked by empty-box placeholder)
      await page.getByTestId('messages-conversation-search-clear').click();
      await page.getByTestId('messages-tab-requests').click();
      await expect(page.getByText('暂无消息请求')).toBeVisible();

      await sidebarSearch.fill(`${tag}_不存在关键词`);
      await expect(
        page.getByTestId('messages-conversation-search-empty'),
      ).toBeVisible();
      await expect(page.getByText('暂无消息请求')).toBeHidden();

      // Verify search error state is also visible in empty requests tab
      const searchErrHandler = async (
        route: Parameters<Parameters<typeof page.route>[1]>[0],
      ) => {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟搜索接口异常' }),
        });
      };
      await page.route('**/api/messages/search*', searchErrHandler);
      await sidebarSearch.fill(`${tag}_触发错误`);
      await expect(
        page.getByTestId('messages-conversation-search-error'),
      ).toBeVisible();
      await page.unroute('**/api/messages/search*', searchErrHandler);

      // 5. Empty inbox search visibility for a user with 0 conversations
      const emptyPage = await ctxEmptyInbox.newPage();
      try {
        await emptyPage.setViewportSize({ width: 1280, height: 800 });
        await loginUser(
          emptyPage.request,
          makeEmail('dm-empty-inbox'),
          `${tag}_Empty`,
        );
        await emptyPage.goto('/messages', { waitUntil: 'domcontentloaded' });
        await expect(emptyPage.getByText('还没有私信会话')).toBeVisible();

        const emptySearch = emptyPage.getByTestId(
          'messages-conversation-search',
        );
        await emptySearch.fill('测试空收件箱搜索');
        await expect(
          emptyPage.getByTestId('messages-conversation-search-empty'),
        ).toBeVisible();
        await expect(emptyPage.getByText('还没有私信会话')).toBeHidden();

        if (shouldCapture) {
          await emptyPage.screenshot({
            path: '/tmp/dm-empty-inbox-search.png',
          });
        }
      } finally {
        await emptyPage.close();
      }

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxBob.close();
      await ctxEmptyInbox.close();
    }
  });
});
