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

test.describe('DM user search dialog & 3-tier DM privacy policy', () => {
  test('user can search and start a new DM from empty /messages state, configure privacy policy with reload persistence, and see restricted UI states', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    const ctxTarget = await browser.newContext();
    const ctxClosed = await browser.newContext();
    try {
      const tag = `DmTest${Date.now().toString().slice(-5)}`;
      const me = await loginUser(
        page.request,
        makeEmail('dm-sender'),
        `${tag}_Sender`,
      );
      const target = await loginUser(
        ctxTarget.request,
        makeEmail('dm-target'),
        `${tag}_Target`,
      );
      const closedUser = await loginUser(
        ctxClosed.request,
        makeEmail('dm-closed'),
        `${tag}_Closed`,
      );

      // Closed user sets policy to 'none'
      const setClosedRes = await ctxClosed.request.put(
        '/api/messages/privacy',
        {
          data: { dmPolicy: 'none' },
        },
      );
      expect(setClosedRes.status()).toBe(200);

      // 1. Visit /messages with empty conversation list
      await page.goto('/messages');
      await expect(page.getByText('还没有私信会话')).toBeVisible();
      await expect(page.getByTestId('messages-new-dm-button')).toBeVisible();
      await expect(page.getByTestId('messages-privacy-button')).toBeVisible();
      await expect(
        page.getByTestId('messages-empty-new-dm-button'),
      ).toBeVisible();
      await expect(
        page.getByTestId('messages-placeholder-new-dm-button'),
      ).toBeVisible();

      // 2. Open "发起私信" dialog from empty state CTA, search by tag
      await page.getByTestId('messages-empty-new-dm-button').click();
      const dialog = page.getByTestId('new-dm-dialog');
      await expect(dialog).toBeVisible();

      const searchInput = page.getByTestId('new-dm-search-input');
      await searchInput.fill(tag);

      const targetBtn = page.getByTestId(`new-dm-candidate-${target.id}`);
      const closedBtn = page.getByTestId(`new-dm-candidate-${closedUser.id}`);
      await expect(targetBtn).toBeVisible();
      await expect(closedBtn).toBeVisible();
      await expect(closedBtn).toBeDisabled();
      await expect(closedBtn).toContainText('暂不接收私信');

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/dm-search-dialog-desktop.png' });
      }

      // 3. Click messageable target user -> closes dialog and opens chat thread
      await targetBtn.click();
      await expect(dialog).toBeHidden();

      const chatPane = page.getByTestId('messages-chat-pane');
      await expect(chatPane.getByText(target.nickname)).toBeVisible();

      const composer = chatPane.getByPlaceholder('输入私信内容，按回车发送...');
      await expect(composer).toBeEnabled();
      await composer.fill('你好，这是通过私信页搜索发起的第一条消息！');
      await chatPane.getByRole('button', { name: '发送' }).click();
      await expect(
        chatPane.getByText('你好，这是通过私信页搜索发起的第一条消息！'),
      ).toBeVisible();

      // 4. Open inline privacy settings popover, switch to 'following', verify saved badge & reload persistence
      await page.getByTestId('messages-privacy-button').click();
      const popover = page.getByTestId('dm-privacy-popover');
      await expect(popover).toBeVisible();

      const followingOption = page.getByTestId('dm-privacy-option-following');
      await followingOption.click();
      await expect(page.getByTestId('dm-privacy-saved-status')).toContainText(
        '已保存',
      );
      await expect(followingOption).toHaveAttribute('aria-pressed', 'true');

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-privacy-popover-desktop.png',
        });
      }

      // Reload page and confirm 'following' persists
      await page.reload();
      await page.getByTestId('messages-privacy-button').click();
      await expect(
        page.getByTestId('dm-privacy-option-following'),
      ).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('dm-privacy-popover')).toBeHidden();

      // 5. Target changes policy to 'following' (target does not follow me)
      const setTargetPolicy = await ctxTarget.request.put(
        '/api/messages/privacy',
        { data: { dmPolicy: 'following' } },
      );
      expect(setTargetPolicy.status()).toBe(200);

      // Reload /messages and open conversation with target -> history readable, composer disabled with banner
      await page.reload();
      await page
        .getByTestId('messages-conversation-list')
        .getByRole('button', { name: new RegExp(target.nickname) })
        .click();

      await expect(
        chatPane.getByText('你好，这是通过私信页搜索发起的第一条消息！'),
      ).toBeVisible();
      const policyBanner = page.getByTestId('dm-policy-blocked-banner');
      await expect(policyBanner).toBeVisible();
      await expect(policyBanner).toContainText('对方仅接收所关注用户的私信');
      await expect(chatPane.locator('form textarea')).toBeDisabled();
      await expect(
        chatPane.getByRole('button', { name: '发送' }),
      ).toBeDisabled();

      if (shouldCapture) {
        await page.screenshot({
          path: '/tmp/dm-policy-blocked-thread-desktop.png',
        });
      }

      // Direct API bypass returns 403
      const bypassRes = await page.request.post(
        `/api/messages/with/${target.id}`,
        { data: { content: '绕过前端发送' } },
      );
      expect(bypassRes.status()).toBe(403);

      // 6. Target follows me -> I can message again
      const followRes = await ctxTarget.request.post(
        `/api/users/${me.id}/follow`,
      );
      expect(followRes.status()).toBe(200);
      const allowedRes = await page.request.post(
        `/api/messages/with/${target.id}`,
        { data: { content: '互相关注后可以发送' } },
      );
      expect(allowedRes.status()).toBe(201);

      // 7. Mobile 390x844 layout check: header buttons fit cleanly on single row without overflow
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/messages');
      const newDmBtn = page.getByTestId('messages-new-dm-button');
      const privacyBtn = page.getByTestId('messages-privacy-button');
      await expect(newDmBtn).toBeVisible();
      await expect(privacyBtn).toBeVisible();

      const newDmBox = await newDmBtn.boundingBox();
      const privacyBox = await privacyBtn.boundingBox();
      expect(newDmBox).not.toBeNull();
      expect(privacyBox).not.toBeNull();
      if (newDmBox && privacyBox) {
        // Same row check
        expect(Math.abs(newDmBox.y - privacyBox.y)).toBeLessThan(8);
        expect(privacyBox.x + privacyBox.width).toBeLessThanOrEqual(390);
      }

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/dm-header-mobile.png' });
      }

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxTarget.close();
      await ctxClosed.close();
    }
  });
});
