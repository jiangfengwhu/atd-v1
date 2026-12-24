import { expect, type Page, test } from '@playwright/test';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const MOCK_USER = {
  id: 'user-dm-perf-me',
  email: 'dm-perf-me@example.com',
  nickname: '私信性能测试者',
  bio: 'DM composer isolation tester',
  avatarSeed: 'dm-perf-me',
  avatarUrl: null,
  isAdmin: false,
  isOfficial: false,
  officialBadge: null,
  dmPolicy: 'everyone',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const PEER_A = {
  id: 'peer-long-thread-a',
  nickname: '长会话联系人A',
  avatarSeed: 'peer-a',
  avatarUrl: '',
  bio: '220条历史消息会话测试',
  isOfficial: false,
  officialBadge: '',
};

const PEER_B = {
  id: 'peer-draft-switch-b',
  nickname: '草稿切换联系人B',
  avatarSeed: 'peer-b',
  avatarUrl: '',
  bio: '切换会话保留草稿测试',
  isOfficial: false,
  officialBadge: '',
};

const PEER_C = {
  id: 'peer-policy-403-c',
  nickname: '权限拦截联系人C',
  avatarSeed: 'peer-c',
  avatarUrl: '',
  bio: '403 拦截保留草稿测试',
  isOfficial: false,
  officialBadge: '',
};

function buildLongMessages(peerId: string, count: number) {
  const baseTime = Date.now() - count * 60_000;
  return Array.from({ length: count }, (_, idx) => {
    const isMine = idx % 2 === 0;
    return {
      id: `msg-${peerId}-${idx + 1}`,
      senderId: isMine ? MOCK_USER.id : peerId,
      receiverId: isMine ? peerId : MOCK_USER.id,
      content: `长会话历史消息 #${idx + 1}：用于验证连续输入文字时不再触发 200+ 条消息气泡与会话列表重渲染。`,
      images: [],
      sharedPost: null,
      reactions: [],
      recalledAt: null,
      isRead: true,
      createdAt: new Date(baseTime + idx * 60_000).toISOString(),
    };
  });
}

interface DmPerfMetrics {
  messagesViewRenders: number;
  messageComposerRenders: number;
  textareaScrollHeightReads: number;
}

declare global {
  interface Window {
    __ATD_DM_METRICS__?: DmPerfMetrics;
    __ATD_RESET_DM_METRICS__?: () => void;
  }
}

async function setupDmPerfMocks(page: Page) {
  await page.addInitScript(() => {
    const metrics: DmPerfMetrics = {
      messagesViewRenders: 0,
      messageComposerRenders: 0,
      textareaScrollHeightReads: 0,
    };
    window.__ATD_DM_METRICS__ = metrics;
    window.__ATD_RESET_DM_METRICS__ = () => {
      metrics.messagesViewRenders = 0;
      metrics.messageComposerRenders = 0;
      metrics.textareaScrollHeightReads = 0;
    };
    window.__ATD_PERF_HOOK__ = {
      onMessagesViewRender: () => {
        metrics.messagesViewRenders += 1;
      },
      onMessageComposerRender: () => {
        metrics.messageComposerRenders += 1;
      },
    };

    const desc = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollHeight',
    );
    if (desc?.get) {
      const originalGetter = desc.get;
      Object.defineProperty(Element.prototype, 'scrollHeight', {
        configurable: true,
        get() {
          if (
            this instanceof HTMLTextAreaElement &&
            this.getAttribute('data-testid') === 'messages-composer-input'
          ) {
            metrics.textareaScrollHeightReads += 1;
          }
          return originalGetter.call(this);
        },
      });
    }
  });

  await page.routeWebSocket('**/api/ws', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'connected',
        userId: MOCK_USER.id,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: true, user: MOCK_USER }),
    }),
  );

  await page.route('**/api/auth/accounts', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeUserId: MOCK_USER.id,
        accounts: [
          {
            id: MOCK_USER.id,
            email: MOCK_USER.email,
            nickname: MOCK_USER.nickname,
            avatarSeed: MOCK_USER.avatarSeed,
            avatarUrl: null,
            isActive: true,
          },
        ],
      }),
    }),
  );

  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: false }),
    }),
  );

  await page.route('**/api/lists', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ lists: [] }),
    }),
  );

  await page.route('**/api/topics/following*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ tags: [] }),
    }),
  );

  await page.route('**/api/scheduled-posts*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ posts: [] }),
    }),
  );

  await page.route('**/api/notifications/unread-count', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ notificationsUnread: 0, messagesUnread: 0 }),
    }),
  );

  const messagesA = buildLongMessages(PEER_A.id, 220);
  const messagesB = buildLongMessages(PEER_B.id, 5);
  const messagesC = buildLongMessages(PEER_C.id, 3);

  await page.route('**/api/messages/conversations', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        totalUnread: 0,
        conversations: [
          {
            peer: PEER_A,
            lastMessage: {
              id: messagesA[messagesA.length - 1].id,
              senderId: messagesA[messagesA.length - 1].senderId,
              content: messagesA[messagesA.length - 1].content,
              imagesCount: 0,
              sharedPostId: null,
              recalledAt: null,
              createdAt: messagesA[messagesA.length - 1].createdAt,
            },
            unreadCount: 0,
          },
          {
            peer: PEER_B,
            lastMessage: {
              id: messagesB[messagesB.length - 1].id,
              senderId: messagesB[messagesB.length - 1].senderId,
              content: messagesB[messagesB.length - 1].content,
              imagesCount: 0,
              sharedPostId: null,
              recalledAt: null,
              createdAt: messagesB[messagesB.length - 1].createdAt,
            },
            unreadCount: 0,
          },
          {
            peer: PEER_C,
            lastMessage: {
              id: messagesC[messagesC.length - 1].id,
              senderId: messagesC[messagesC.length - 1].senderId,
              content: messagesC[messagesC.length - 1].content,
              imagesCount: 0,
              sharedPostId: null,
              recalledAt: null,
              createdAt: messagesC[messagesC.length - 1].createdAt,
            },
            unreadCount: 0,
          },
        ],
      }),
    }),
  );

  let uploadSeq = 0;
  await page.route('**/api/uploads', (route) => {
    uploadSeq += 1;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        url: `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==#${uploadSeq}`,
      }),
    });
  });

  let failFirstSendA = true;
  let sentSeq = 0;
  await page.route('**/api/messages/with/*', async (route) => {
    const url = new URL(route.request().url());
    const peerId = url.pathname.split('/').pop() ?? '';

    if (route.request().method() === 'GET') {
      const peer =
        peerId === PEER_A.id ? PEER_A : peerId === PEER_B.id ? PEER_B : PEER_C;
      const list =
        peerId === PEER_A.id
          ? messagesA
          : peerId === PEER_B.id
            ? messagesB
            : messagesC;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          peer,
          messages: list,
          total: list.length,
          hasMore: false,
          canMessage: true,
          dmBlockedReason: null,
          blockState: { isBlockedByMe: false, hasBlockedMe: false },
        }),
      });
      return;
    }

    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON() as {
        content?: string;
        images?: string[];
      };

      if (peerId === PEER_C.id) {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ error: '对方已设置仅允许关注的人发私信' }),
        });
        return;
      }

      if (peerId === PEER_A.id && failFirstSendA) {
        failFirstSendA = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: '模拟网络抖动发送失败' }),
        });
        return;
      }

      sentSeq += 1;
      const newMsg = {
        id: `msg-sent-${sentSeq}`,
        senderId: MOCK_USER.id,
        receiverId: peerId,
        content: payload.content ?? '',
        images: payload.images ?? [],
        sharedPost: null,
        reactions: [],
        recalledAt: null,
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ message: newMsg }),
      });
    }
  });
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('MessageComposer isolation & zero-reflow performance', () => {
  test('typing in a 220-message thread causes 0 MessagesView re-renders, 0 textarea scrollHeight reads, and preserves per-peer drafts & failure handling', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await setupDmPerfMocks(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/messages');

    const listPane = page.getByTestId('messages-conversation-list');
    const chatPane = page.getByTestId('messages-chat-pane');
    await expect(listPane).toBeVisible();

    // Open Peer A (220 messages)
    await listPane.getByRole('button', { name: /长会话联系人A/ }).click();
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      220,
    );

    const composer = page.getByTestId('messages-composer-input');
    await expect(composer).toBeEnabled();

    const initialHeight = await composer.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(initialHeight).toBeGreaterThanOrEqual(36);
    expect(initialHeight).toBeLessThanOrEqual(46);

    // Reset metrics and type 30+ chars including Shift+Enter newlines
    await page.evaluate(() => window.__ATD_RESET_DM_METRICS__?.());
    await composer.click();
    await composer.pressSequentially('第一行私信性能验证abcdefghij', {
      delay: 4,
    });
    await page.keyboard.press('Shift+Enter');
    await composer.pressSequentially('第二行多行换行验证1234567890', {
      delay: 4,
    });

    const metricsAfterTyping = await page.evaluate(() => ({
      ...window.__ATD_DM_METRICS__,
    }));
    console.log(
      `[PERF-DM] 220-msg typing: messagesViewRenders=${metricsAfterTyping.messagesViewRenders}, composerRenders=${metricsAfterTyping.messageComposerRenders}, scrollHeightReads=${metricsAfterTyping.textareaScrollHeightReads}`,
    );

    expect(metricsAfterTyping.messagesViewRenders).toBe(0);
    expect(metricsAfterTyping.messageComposerRenders).toBeGreaterThan(20);
    expect(metricsAfterTyping.textareaScrollHeightReads).toBe(0);

    const expandedHeight = await composer.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(expandedHeight).toBeGreaterThan(initialHeight + 10);
    expect(expandedHeight).toBeLessThanOrEqual(138);

    // Attach a pending image to Peer A
    await page.getByTestId('dm-image-file-input').setInputFiles({
      name: 'draft-a.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByTestId('dm-pending-images-preview')).toContainText(
      '已选 1/4 张图片',
    );

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/dm-composer-multiline-draft.png' });
    }

    // Switch to Peer B -> empty composer, single-line height, no pending images
    await listPane.getByRole('button', { name: /草稿切换联系人B/ }).click();
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      5,
    );
    await expect(composer).toHaveValue('');
    await expect(page.getByTestId('dm-pending-images-preview')).toHaveCount(0);

    // Fill >= 1800 chars in Peer B to show char counter
    const longDraftB = '乙'.repeat(1820);
    await composer.fill(longDraftB);
    await expect(page.getByTestId('messages-char-counter')).toContainText(
      '还可输入 180 字 · 1820 / 2000',
    );

    // Switch back to Peer A -> draft, height, and pending image all restored!
    await listPane.getByRole('button', { name: /长会话联系人A/ }).click();
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      220,
    );
    await expect(composer).toHaveValue(
      '第一行私信性能验证abcdefghij\n第二行多行换行验证1234567890',
    );
    await expect(page.getByTestId('dm-pending-images-preview')).toContainText(
      '已选 1/4 张图片',
    );
    const restoredHeightA = await composer.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(restoredHeightA).toBeGreaterThan(initialHeight + 10);

    // Switch back to Peer B -> long draft and char counter restored!
    await listPane.getByRole('button', { name: /草稿切换联系人B/ }).click();
    await expect(composer).toHaveValue(longDraftB);
    await expect(page.getByTestId('messages-char-counter')).toContainText(
      '1820 / 2000',
    );

    // Switch to Peer A: first submit fails (500) -> draft & pending image MUST be preserved
    await listPane.getByRole('button', { name: /长会话联系人A/ }).click();
    await expect(composer).toHaveValue(
      '第一行私信性能验证abcdefghij\n第二行多行换行验证1234567890',
    );
    await page.getByRole('button', { name: '发送' }).click();
    await expect(chatPane.getByText('模拟网络抖动发送失败')).toBeVisible();
    await expect(composer).toHaveValue(
      '第一行私信性能验证abcdefghij\n第二行多行换行验证1234567890',
    );
    await expect(page.getByTestId('dm-pending-images-preview')).toContainText(
      '已选 1/4 张图片',
    );

    // Retry submit succeeds (201) -> clears draft, clears pending image, resets height to single line
    await page.getByRole('button', { name: '发送' }).click();
    await expect(composer).toHaveValue('');
    await expect(page.getByTestId('dm-pending-images-preview')).toHaveCount(0);
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      221,
    );
    const resetHeight = await composer.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(resetHeight).toBeLessThanOrEqual(46);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/dm-composer-long-thread.png' });
    }

    // Switch to Peer C: 403 policy block -> MUST preserve draft and show policy banner
    await listPane.getByRole('button', { name: /权限拦截联系人C/ }).click();
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      3,
    );
    await composer.fill('这条消息将被 403 拦截但不能清空草稿');
    await page.getByRole('button', { name: '发送' }).click();
    await expect(page.getByTestId('dm-policy-blocked-banner')).toContainText(
      '对方已设置仅允许关注的人发私信',
    );
    await expect(composer).toHaveValue('这条消息将被 403 拦截但不能清空草稿');

    expect(pageErrors).toEqual([]);
  });
});
