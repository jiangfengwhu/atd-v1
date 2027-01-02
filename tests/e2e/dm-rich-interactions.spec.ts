import { type APIRequestContext, expect, test } from '@playwright/test';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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
  .serial('DM rich interactions E2E', () => {
    test('supports image send & lightbox, real-time reactions, recall, delete-for-self, read receipts, and conversation search', async ({
      browser,
    }) => {
      test.setTimeout(90_000);
      const suffix = Date.now().toString().slice(-5);

      const ctxAlice = await browser.newContext({
        viewport: { width: 1280, height: 820 },
      });
      const ctxBob = await browser.newContext({
        viewport: { width: 1280, height: 820 },
      });
      const ctxCarol = await browser.newContext();

      try {
        const pageAlice = await ctxAlice.newPage();
        const pageBob = await ctxBob.newPage();

        const pageErrors: string[] = [];
        pageAlice.on('pageerror', (err) => pageErrors.push(err.message));
        pageBob.on('pageerror', (err) => pageErrors.push(err.message));

        const alice = await loginUser(
          ctxAlice.request,
          makeEmail('dmrich-alice'),
          `发图小艾${suffix}`,
        );
        const bob = await loginUser(
          ctxBob.request,
          makeEmail('dmrich-bob'),
          `互动小博${suffix}`,
        );
        const carol = await loginUser(
          ctxCarol.request,
          makeEmail('dmrich-carol'),
          `搜索测试卡罗尔${suffix}`,
        );

        // Establish follow relationships so seeded messages land in the primary inbox (not message requests)
        expect(
          (
            await ctxAlice.request.post(`/api/users/${carol.id}/follow`)
          ).status(),
        ).toBe(200);
        expect(
          (await ctxBob.request.post(`/api/users/${alice.id}/follow`)).status(),
        ).toBe(200);

        // Seed a conversation between Alice and Carol for conversation search filtering
        const seedCarol = await ctxCarol.request.post(
          `/api/messages/with/${alice.id}`,
          { data: { content: `关于摄影器材的讨论-${suffix}` } },
        );
        expect(seedCarol.status()).toBe(201);

        // Seed an initial unread message from Alice to Bob so both have the conversation in sidebar
        const seedBob = await ctxAlice.request.post(
          `/api/messages/with/${bob.id}`,
          { data: { content: `你好小博，稍后发你两张图-${suffix}` } },
        );
        expect(seedBob.status()).toBe(201);

        // Alice opens /messages and selects Bob's conversation
        await pageAlice.goto('/messages');
        await pageAlice
          .getByTestId('messages-conversation-list')
          .getByRole('button', { name: new RegExp(bob.nickname) })
          .click();
        await expect(pageAlice.getByTestId('messages-chat-pane')).toBeVisible();

        // 1. Alice's initial message shows 未读 before Bob opens the thread
        const composerInput = pageAlice.locator(
          'textarea[placeholder*="输入私信内容"]',
        );
        await expect(composerInput).toBeEnabled();

        const aliceChat = pageAlice.getByTestId('messages-chat-pane');
        const bobChat = pageBob.getByTestId('messages-chat-pane');

        const firstMsgText = aliceChat.getByText(
          `你好小博，稍后发你两张图-${suffix}`,
        );
        await expect(firstMsgText).toBeVisible();

        const firstMsgEl = aliceChat
          .locator('[data-testid^="dm-message-"]')
          .first();
        const firstMsgId = (
          await firstMsgEl.getAttribute('data-testid')
        )?.replace('dm-message-', '');
        expect(firstMsgId).toBeTruthy();

        await expect(
          pageAlice.getByTestId(`dm-read-status-${firstMsgId}`),
        ).toHaveText('未读');

        // 2. Bob opens /messages and selects Alice -> Alice's message updates to 已读 in real time without refresh!
        await pageBob.goto('/messages');
        await pageBob
          .getByTestId('messages-conversation-list')
          .getByRole('button', { name: new RegExp(alice.nickname) })
          .click();
        await expect(
          bobChat.getByText(`你好小博，稍后发你两张图-${suffix}`),
        ).toBeVisible();
        await expect(
          pageAlice.getByTestId(`dm-read-status-${firstMsgId}`),
        ).toContainText('已读', { timeout: 10_000 });

        // 3. Alice uploads 2 PNG images and sends a mixed image+text message
        await pageAlice.getByTestId('dm-image-file-input').setInputFiles([
          {
            name: 'photo1.png',
            mimeType: 'image/png',
            buffer: TINY_PNG_BUFFER,
          },
          {
            name: 'photo2.png',
            mimeType: 'image/png',
            buffer: TINY_PNG_BUFFER,
          },
        ]);
        await expect(
          pageAlice.getByTestId('dm-pending-images-preview'),
        ).toContainText('已选 2/4 张图片');

        await composerInput.fill(`看看这两张截图-${suffix}`);
        await pageAlice.getByRole('button', { name: '发送' }).click();

        await expect(
          aliceChat.getByText(`看看这两张截图-${suffix}`),
        ).toBeVisible();
        await expect(bobChat.getByText(`看看这两张截图-${suffix}`)).toBeVisible(
          { timeout: 10_000 },
        );

        const imgMsgEl = pageAlice
          .locator('[data-testid^="dm-message-"]')
          .nth(1);
        const imgMsgId = (await imgMsgEl.getAttribute('data-testid'))?.replace(
          'dm-message-',
          '',
        );
        expect(imgMsgId).toBeTruthy();

        // Verify both sides render the image grid and conversation preview shows [图片]
        await expect(
          pageAlice.getByTestId(`dm-msg-images-${imgMsgId}`).locator('img'),
        ).toHaveCount(2);
        await expect(
          pageBob.getByTestId(`dm-msg-images-${imgMsgId}`).locator('img'),
        ).toHaveCount(2);
        await expect(
          pageAlice.getByTestId('messages-conversation-list'),
        ).toContainText('[图片]');

        // 4. Bob clicks reaction trigger on the image message -> selects 👍 -> syncs to Alice in real time
        await pageBob.getByTestId(`dm-react-trigger-${imgMsgId}`).click();
        await expect(
          pageBob.getByTestId(`dm-react-picker-${imgMsgId}`),
        ).toBeVisible();
        await pageBob.getByTestId(`dm-react-option-${imgMsgId}-👍`).click();

        await expect(
          pageBob.getByTestId(`dm-reaction-pill-${imgMsgId}-👍`),
        ).toContainText('1');
        await expect(
          pageAlice.getByTestId(`dm-reaction-pill-${imgMsgId}-👍`),
        ).toContainText('1', { timeout: 10_000 });

        // Alice also clicks the 👍 pill -> count becomes 2 on both sides
        await pageAlice.getByTestId(`dm-reaction-pill-${imgMsgId}-👍`).click();
        await expect(
          pageAlice.getByTestId(`dm-reaction-pill-${imgMsgId}-👍`),
        ).toContainText('2');
        await expect(
          pageBob.getByTestId(`dm-reaction-pill-${imgMsgId}-👍`),
        ).toContainText('2', { timeout: 10_000 });

        if (shouldCapture) {
          await pageAlice.screenshot({
            path: '/tmp/dm-rich-interactions-thread.png',
            fullPage: false,
          });
        }

        // Click image thumbnail to open ImageLightboxDialog
        await pageAlice.getByTestId(`dm-msg-image-${imgMsgId}-0`).click();
        await expect(
          pageAlice.getByTestId('image-lightbox-dialog'),
        ).toBeVisible();
        await expect(pageAlice.getByTestId('lightbox-counter')).toHaveText(
          '1 / 2',
        );

        if (shouldCapture) {
          await pageAlice.screenshot({
            path: '/tmp/dm-rich-interactions-lightbox.png',
            fullPage: false,
          });
        }
        await pageAlice.getByTestId('lightbox-close-button').click();
        await expect(
          pageAlice.getByTestId('image-lightbox-dialog'),
        ).not.toBeVisible();

        // Reload Alice's page to confirm reactions & images persist
        await pageAlice.reload();
        await pageAlice
          .getByTestId('messages-conversation-list')
          .getByRole('button', { name: new RegExp(bob.nickname) })
          .click();
        await expect(
          pageAlice.getByTestId(`dm-reaction-pill-${imgMsgId}-👍`),
        ).toContainText('2');

        // 5. Alice sends a mistake message and recalls it -> both sides immediately show recall placeholder
        await composerInput.fill(`发错对象的消息-${suffix}`);
        await pageAlice.getByRole('button', { name: '发送' }).click();
        await expect(bobChat.getByText(`发错对象的消息-${suffix}`)).toBeVisible(
          { timeout: 10_000 },
        );

        const recallTargetEl = aliceChat
          .locator('[data-testid^="dm-message-"]')
          .nth(2);
        const recallMsgId = (
          await recallTargetEl.getAttribute('data-testid')
        )?.replace('dm-message-', '');
        expect(recallMsgId).toBeTruthy();

        await pageAlice.getByTestId(`dm-more-trigger-${recallMsgId}`).click();
        await pageAlice.getByTestId(`dm-recall-msg-${recallMsgId}`).click();
        await expect(
          pageAlice.getByTestId(`dm-recalled-msg-${recallMsgId}`),
        ).toHaveText('你撤回了一条消息');
        await expect(
          pageBob.getByTestId(`dm-recalled-msg-${recallMsgId}`),
        ).toHaveText('对方撤回了一条消息', { timeout: 10_000 });
        await expect(
          bobChat.getByText(`发错对象的消息-${suffix}`),
        ).not.toBeVisible();

        // 6. Delete-for-self: Bob clicks delete -> confirm dialog opens; cancel keeps message, confirm hides from Bob while still visible to Alice
        await pageBob.getByTestId(`dm-more-trigger-${firstMsgId}`).click();
        await pageBob.getByTestId(`dm-delete-msg-${firstMsgId}`).click();
        const deleteDialog = pageBob.getByTestId('dm-delete-confirm-dialog');
        await expect(deleteDialog).toBeVisible();
        await deleteDialog.getByRole('button', { name: '取消' }).click();
        await expect(deleteDialog).not.toBeVisible();
        await expect(
          pageBob.getByTestId(`dm-message-${firstMsgId}`),
        ).toBeVisible();

        await pageBob.getByTestId(`dm-more-trigger-${firstMsgId}`).click();
        await pageBob.getByTestId(`dm-delete-msg-${firstMsgId}`).click();
        await expect(deleteDialog).toBeVisible();
        await deleteDialog.getByRole('button', { name: '确认删除' }).click();
        await expect(deleteDialog).not.toBeVisible();
        await expect(
          pageBob.getByTestId(`dm-message-${firstMsgId}`),
        ).not.toBeVisible();
        await expect(
          pageAlice.getByTestId(`dm-message-${firstMsgId}`),
        ).toBeVisible();

        // 7. Conversation list search: filter by Carol's keyword, then clear to restore all
        const searchInput = pageAlice.getByTestId(
          'messages-conversation-search',
        );
        await searchInput.fill('摄影器材');
        const convList = pageAlice.getByTestId('messages-conversation-list');
        await expect(convList).toContainText(carol.nickname);
        await expect(convList).not.toContainText(bob.nickname);

        await pageAlice
          .getByTestId('messages-conversation-search-clear')
          .click();
        await expect(convList).toContainText(bob.nickname);
        await expect(convList).toContainText(carol.nickname);

        expect(pageErrors).toEqual([]);
      } finally {
        await ctxAlice.close();
        await ctxBob.close();
        await ctxCarol.close();
      }
    });
  });
