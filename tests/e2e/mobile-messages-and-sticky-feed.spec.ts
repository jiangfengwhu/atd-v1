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

test.describe('Mobile master-detail MessagesView & sticky feed offset', () => {
  test('mobile 390x844 MessagesView toggles single-pane list/chat with back button and container-scoped scrolling', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });

    const ctxPeer = await browser.newContext();
    try {
      const me = await loginUser(page.request, makeEmail('mob-me'), 'Alex陈');
      const peer = await loginUser(
        ctxPeer.request,
        makeEmail('mob-peer'),
        'Bob林',
      );

      // Peer creates a post and shares it in DM along with text messages
      const postRes = await ctxPeer.request.post('/api/posts', {
        data: {
          content:
            '最近在做团队 Design System 的暗黑模式改造，总结了三个容易踩坑的地方：1. 不要在组件里硬编码 bg-white 或 text-slate-900 而忘记配 dark: 变体...',
        },
      });
      expect(postRes.status()).toBe(201);
      const postJson = await postRes.json();
      const sharedPostId = postJson.post.id as string;

      await ctxPeer.request.post(`/api/messages/with/${me.id}`, {
        data: { content: 'Hi Alex，看到你提的深色模式反馈了，很有共鸣！' },
      });
      await page.request.post(`/api/messages/with/${peer.id}`, {
        data: {
          content: '哈喽 Bob！你那篇 Design System 暗黑模式总结写得太实用了。',
        },
      });
      const shareRes = await ctxPeer.request.post(
        `/api/posts/${sharedPostId}/share-dm`,
        {
          data: { recipientIds: [me.id], note: '把这篇整理发你备忘一下～' },
        },
      );
      expect(shareRes.status()).toBe(201);

      await page.goto('/messages');

      const listPane = page.getByTestId('messages-conversation-list');
      const chatPane = page.getByTestId('messages-chat-pane');

      // 1. Initially on mobile, only the conversation list is visible, bottom nav is visible, and empty chat placeholder is hidden
      const bottomNav = page.getByRole('navigation', { name: '移动端导航' });
      await expect(listPane).toBeVisible();
      await expect(listPane.getByText('Bob林')).toBeVisible();
      await expect(bottomNav).toBeVisible();
      await expect(chatPane).toBeHidden();
      await expect(page.getByText('选择一个会话开始聊天')).toBeHidden();

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/mobile-messages-list-light.png' });
      }

      // 2. Tap conversation -> hides list & mobile bottom nav, shows immersive chat pane with back button, unclipped bubbles, input inside viewport
      await listPane.getByRole('button', { name: /Bob林/ }).click();

      await expect(listPane).toBeHidden();
      await expect(chatPane).toBeVisible();
      await expect(bottomNav).toBeHidden();

      const backButton = page.getByTestId('messages-back-button');
      await expect(backButton).toBeVisible();
      await expect(backButton).toContainText('返回');

      const firstBubble = chatPane.getByText(
        'Hi Alex，看到你提的深色模式反馈了，很有共鸣！',
      );
      await expect(firstBubble).toBeVisible();
      await expect(chatPane.getByText('查看动态')).toBeVisible();

      // Verify outer window did not scroll and has no excess bottom padding scroll gap
      const scrollMetrics = await page.evaluate(() => ({
        scrollY: window.scrollY,
        docScrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
      }));
      expect(scrollMetrics.scrollY).toBe(0);
      expect(scrollMetrics.docScrollHeight).toBeLessThanOrEqual(
        scrollMetrics.innerHeight + 2,
      );

      // Verify top message bubble is fully below the peer header / inside scroll container (unclipped)
      const scrollContainer = page.getByTestId('messages-scroll-container');
      const containerBox = await scrollContainer.boundingBox();
      const firstBubbleBox = await firstBubble.boundingBox();
      expect(containerBox).not.toBeNull();
      expect(firstBubbleBox).not.toBeNull();
      expect(firstBubbleBox!.y).toBeGreaterThanOrEqual(containerBox!.y - 1);

      // Verify message composer sits cleanly at the bottom of the mobile viewport
      const input = chatPane.getByPlaceholder('输入私信内容，按回车发送...');
      const inputBox = await input.boundingBox();
      expect(inputBox).not.toBeNull();
      expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(844 + 1);

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/mobile-messages-chat-light.png' });
        // Also capture dark mode mobile chat
        await page.getByTestId('mobile-theme-toggle').click();
        await page.getByTestId('mobile-theme-toggle-dark').click();
        await page.waitForTimeout(200);
        await page.screenshot({ path: '/tmp/mobile-messages-chat-dark.png' });
        await page.getByTestId('mobile-theme-toggle').click();
        await page.getByTestId('mobile-theme-toggle-light').click();
        await page.waitForTimeout(200);
      }

      // 3. Send a message and confirm outer page still does not scroll
      await input.fill('收到，马上看看！');
      await chatPane.getByRole('button', { name: '发送' }).click();
      await expect(chatPane.getByText('收到，马上看看！')).toBeVisible();
      const scrollYAfterSend = await page.evaluate(() => window.scrollY);
      expect(scrollYAfterSend).toBe(0);

      // 4. Tap back button -> clears active peer, restores conversation list & mobile bottom nav
      await backButton.click();
      await expect(listPane).toBeVisible();
      await expect(chatPane).toBeHidden();
      await expect(bottomNav).toBeVisible();

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxPeer.close();
    }
  });

  test('mobile 390x844 CommunityPage sticky feed sort bar stays directly beneath mobile top bar with zero overlap', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });

    const author = await loginUser(
      page.request,
      makeEmail('mob-feed'),
      'Feed作者',
    );
    // Ensure enough posts exist to scroll smoothly
    for (let i = 1; i <= 6; i += 1) {
      await page.request.post('/api/posts', {
        data: {
          content: `移动端吸顶测试动态 #${i} - 验证滚动时顶部导航栏与排序标签栏无重叠。${'内容填充 '.repeat(12)}`,
        },
      });
    }
    expect(author.id).toBeTruthy();

    await page.goto('/');

    const mobileHeader = page.getByTestId('mobile-top-bar');
    const feedSortBar = page.getByTestId('feed-sort-bar');
    await expect(mobileHeader).toBeVisible();
    await expect(feedSortBar).toBeVisible();

    // Verify deterministic h-14 (56px) mobile top bar height
    const initialHeaderBox = await mobileHeader.boundingBox();
    expect(initialHeaderBox).not.toBeNull();
    expect(Math.round(initialHeaderBox!.height)).toBe(56);

    // Scroll down the mobile feed
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(150);

    const scrolledY = await page.evaluate(() => window.scrollY);
    expect(scrolledY).toBeGreaterThan(200);

    const headerBox = await mobileHeader.boundingBox();
    const sortBarBox = await feedSortBar.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(sortBarBox).not.toBeNull();

    // Mobile top bar stays pinned at top: 0
    expect(Math.abs(headerBox!.y)).toBeLessThanOrEqual(1);
    // Feed sort tab bar sticks directly beneath mobile top bar with zero overlap
    expect(sortBarBox!.y).toBeGreaterThanOrEqual(
      headerBox!.y + headerBox!.height - 1,
    );
    expect(sortBarBox!.y).toBeLessThanOrEqual(
      headerBox!.y + headerBox!.height + 2,
    );

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/mobile-feed-sticky-light.png' });
    }

    expect(pageErrors).toEqual([]);
  });

  test('desktop 1280x800 retains side-by-side MessagesView panes and top-0 sticky feed tabs', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });

    const ctxPeer = await browser.newContext();
    try {
      const me = await loginUser(
        page.request,
        makeEmail('desk-me'),
        '桌面用户A',
      );
      await loginUser(ctxPeer.request, makeEmail('desk-peer'), '桌面用户B');
      await ctxPeer.request.post(`/api/messages/with/${me.id}`, {
        data: { content: '桌面双栏布局验证消息' },
      });

      // Check desktop sticky feed tabs sit at top: 0
      await page.goto('/');
      const mobileHeader = page.getByTestId('mobile-top-bar');
      const feedSortBar = page.getByTestId('feed-sort-bar');
      await expect(mobileHeader).toBeHidden();
      await expect(feedSortBar).toBeVisible();
      const topStyle = await feedSortBar.evaluate(
        (el) => getComputedStyle(el).top,
      );
      expect(topStyle).toBe('0px');

      // Check desktop MessagesView shows both panes side by side and hides mobile back button
      await page.goto('/messages');
      const listPane = page.getByTestId('messages-conversation-list');
      const chatPane = page.getByTestId('messages-chat-pane');
      await expect(listPane).toBeVisible();
      await expect(chatPane).toBeVisible();
      await expect(page.getByText('选择一个会话开始聊天')).toBeVisible();

      const listBox = await listPane.boundingBox();
      const chatBox = await chatPane.boundingBox();
      expect(listBox).not.toBeNull();
      expect(chatBox).not.toBeNull();
      expect(chatBox!.x).toBeGreaterThanOrEqual(
        listBox!.x + listBox!.width - 2,
      );

      // Select conversation on desktop: both panes remain visible and mobile back button stays hidden
      await listPane.getByRole('button', { name: /桌面用户B/ }).click();
      await expect(listPane).toBeVisible();
      await expect(chatPane).toBeVisible();
      await expect(page.getByTestId('messages-back-button')).toBeHidden();
      await expect(chatPane.getByText('桌面双栏布局验证消息')).toBeVisible();

      if (shouldCapture) {
        await page.screenshot({ path: '/tmp/desktop-messages-light.png' });
      }

      expect(pageErrors).toEqual([]);
    } finally {
      await ctxPeer.close();
    }
  });
});
