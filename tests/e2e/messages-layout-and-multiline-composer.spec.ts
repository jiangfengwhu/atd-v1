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

test.describe('MessagesView elastic full-height layout, multi-line composer & mobile immersive chat', () => {
  test('desktop 1280x800 and 1920x1080 fill viewport height without hardcoded 400px/490px truncation or outer main scroll', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const ctxPeer = await browser.newContext();
    try {
      const me = await loginUser(
        page.request,
        makeEmail('layout-me'),
        '布局测试用户A',
      );
      const peer = await loginUser(
        ctxPeer.request,
        makeEmail('layout-peer'),
        '布局测试用户B',
      );

      // Seed enough messages to verify internal scrolling and full-height expansion
      for (let i = 1; i <= 14; i += 1) {
        const senderReq = i % 2 === 0 ? page.request : ctxPeer.request;
        const targetId = i % 2 === 0 ? peer.id : me.id;
        const res = await senderReq.post(`/api/messages/with/${targetId}`, {
          data: {
            content: `全高弹性布局测试消息 #${i}：检查大屏视口下消息滚动区与会话列表是否自适应伸展，不再被 400px / 490px 硬编码截断。`,
          },
        });
        expect(res.status()).toBe(201);
      }

      // 1. Check 1280x800 viewport
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/messages');

      const listPane = page.getByTestId('messages-conversation-list');
      const chatPane = page.getByTestId('messages-chat-pane');
      await expect(listPane).toBeVisible();
      await listPane.getByRole('button', { name: /布局测试用户B/ }).click();
      const scrollContainer = page.getByTestId('messages-scroll-container');
      await expect(scrollContainer).toBeVisible();
      await expect(
        chatPane.getByText(/全高弹性布局测试消息 #14/),
      ).toBeVisible();

      const metrics1280 = await page.evaluate(() => {
        const main = document.querySelector('main');
        const scrollEl = document.querySelector(
          '[data-testid="messages-scroll-container"]',
        );
        const listEl = document.querySelector(
          '[data-testid="messages-conversation-list"]',
        );
        return {
          mainScrollHeight: main?.scrollHeight ?? 0,
          mainClientHeight: main?.clientHeight ?? 0,
          scrollHeight: scrollEl?.getBoundingClientRect().height ?? 0,
          listHeight: listEl?.getBoundingClientRect().height ?? 0,
          listBottom: listEl?.getBoundingClientRect().bottom ?? 0,
        };
      });

      // No double scrollbar on outer <main>
      expect(metrics1280.mainScrollHeight).toBeLessThanOrEqual(
        metrics1280.mainClientHeight + 2,
      );
      // Both panes stretch to near the bottom of the 800px viewport (accounting for pb-5 = 20px)
      expect(metrics1280.scrollHeight).toBeGreaterThan(450);
      expect(metrics1280.listHeight).toBeGreaterThan(600);
      expect(metrics1280.listBottom).toBeGreaterThan(760);

      // 2. Check 1440x900 viewport (capture screenshot)
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(150);
      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/desktop-messages-1440.png' });
      }

      // 3. Check 1920x1080 viewport
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.waitForTimeout(150);

      const metrics1920 = await page.evaluate(() => {
        const main = document.querySelector('main');
        const scrollEl = document.querySelector(
          '[data-testid="messages-scroll-container"]',
        );
        const listEl = document.querySelector(
          '[data-testid="messages-conversation-list"]',
        );
        return {
          mainScrollHeight: main?.scrollHeight ?? 0,
          mainClientHeight: main?.clientHeight ?? 0,
          scrollHeight: scrollEl?.getBoundingClientRect().height ?? 0,
          listHeight: listEl?.getBoundingClientRect().height ?? 0,
          listBottom: listEl?.getBoundingClientRect().bottom ?? 0,
        };
      });

      expect(metrics1920.mainScrollHeight).toBeLessThanOrEqual(
        metrics1920.mainClientHeight + 2,
      );
      expect(metrics1920.scrollHeight).toBeGreaterThan(750);
      expect(metrics1920.listHeight).toBeGreaterThan(900);
      expect(metrics1920.listBottom).toBeGreaterThan(1040);

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxPeer.close();
    }
  });

  test('multi-line composer supports Shift+Enter newline, auto-resize cap, IME guard, Enter send, and 1800/2000 char counter', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    const ctxPeer = await browser.newContext();
    try {
      const me = await loginUser(
        page.request,
        makeEmail('composer-me'),
        '输入测试A',
      );
      await loginUser(ctxPeer.request, makeEmail('composer-peer'), '输入测试B');
      await ctxPeer.request.post(`/api/messages/with/${me.id}`, {
        data: { content: '欢迎测试多行私信输入框！' },
      });

      await page.goto('/messages');
      const listPane = page.getByTestId('messages-conversation-list');
      const chatPane = page.getByTestId('messages-chat-pane');
      await listPane.getByRole('button', { name: /输入测试B/ }).click();
      await expect(
        chatPane.getByText('欢迎测试多行私信输入框！'),
      ).toBeVisible();

      const composer = page.getByTestId('messages-composer-input');
      await expect(composer).toBeVisible();

      const initialHeight = await composer.evaluate(
        (el) => el.getBoundingClientRect().height,
      );
      expect(initialHeight).toBeGreaterThanOrEqual(36);
      expect(initialHeight).toBeLessThanOrEqual(46);

      // 1. Shift+Enter inserts newline without sending and grows textarea height
      await composer.click();
      await page.keyboard.type('第一行代码：const a = 1;');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.type('第二行代码：const b = 2;');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.type('第三行代码：console.log(a + b);');

      await expect(composer).toHaveValue(
        '第一行代码：const a = 1;\n第二行代码：const b = 2;\n第三行代码：console.log(a + b);',
      );
      const multiLineHeight = await composer.evaluate(
        (el) => el.getBoundingClientRect().height,
      );
      expect(multiLineHeight).toBeGreaterThan(initialHeight + 20);
      expect(multiLineHeight).toBeLessThanOrEqual(138);

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/desktop-messages-multiline.png' });
      }

      // 2. IME composing Enter must NOT trigger submit
      await composer.evaluate((el) => {
        el.dispatchEvent(new CompositionEvent('compositionstart'));
        const ev = new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
          isComposing: true,
        });
        el.dispatchEvent(ev);
        el.dispatchEvent(new CompositionEvent('compositionend'));
      });
      await expect(composer).toHaveValue(
        '第一行代码：const a = 1;\n第二行代码：const b = 2;\n第三行代码：console.log(a + b);',
      );

      // 3. Plain Enter sends the multi-line message, preserves newlines in bubble, and resets composer height
      await page.keyboard.press('Enter');
      await expect(composer).toHaveValue('');
      const sentBubble = chatPane.getByText('第一行代码：const a = 1;');
      await expect(sentBubble).toBeVisible({ timeout: 10_000 });
      await expect(sentBubble).toContainText('第三行代码：console.log(a + b);');

      const resetHeight = await composer.evaluate(
        (el) => el.getBoundingClientRect().height,
      );
      expect(resetHeight).toBeLessThanOrEqual(46);

      // 4. Pasting long multi-line text (>= 1800 chars) caps height and displays char counter
      const charCounter = page.getByTestId('messages-char-counter');
      await expect(charCounter).toHaveCount(0);

      const longMultilineText = `${'长文本测试行\n'.repeat(20)}${'a'.repeat(1720)}`;
      await composer.fill(longMultilineText);
      const cappedMetrics = await composer.evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        overflowY: getComputedStyle(el).overflowY,
      }));
      expect(cappedMetrics.height).toBeLessThanOrEqual(138);
      expect(cappedMetrics.overflowY).toBe('auto');

      await expect(charCounter).toBeVisible();
      await expect(charCounter).toContainText(
        `${longMultilineText.length} / 2000`,
      );

      // At exact 2000-character limit
      await composer.fill('x'.repeat(2000));
      await expect(charCounter).toContainText('已达字数上限 · 2000 / 2000');

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxPeer.close();
    }
  });
});
