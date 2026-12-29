import { expect, type Page, test } from '@playwright/test';

const MOCK_USER = {
  id: 'user-dm-search-perf-me',
  email: 'dm-search-perf@example.com',
  nickname: '私信搜索性能测试者',
  bio: 'DM search isolation tester',
  avatarSeed: 'dm-search-perf-me',
  avatarUrl: null,
  isAdmin: false,
  isOfficial: false,
  officialBadge: null,
  dmPolicy: 'everyone',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function buildPeers(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `peer-search-${idx + 1}`,
    nickname: idx === 0 ? '长会话联系人Alpha' : `社区联系人_${idx + 1}`,
    avatarSeed: `peer-search-${idx + 1}`,
    avatarUrl: '',
    bio: `第 ${idx + 1} 位私信联系人`,
    isOfficial: false,
    officialBadge: '',
  }));
}

function buildLongMessages(peerId: string, count: number) {
  const baseTime = Date.now() - count * 60_000;
  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    const isMine = idx % 2 === 0;
    let content = `常规历史消息 #${num}：用于验证搜索输入隔离与 React.memo 边界。`;
    if (num === 200) {
      content = `关键里程碑 #200：项目进度方案第一版已确认。`;
    } else if (num === 215) {
      content = `关键里程碑 #215：项目进度方案最终版已发布。`;
    }
    return {
      id: `msg-${peerId}-${num}`,
      senderId: isMine ? MOCK_USER.id : peerId,
      receiverId: isMine ? peerId : MOCK_USER.id,
      content,
      images: [],
      sharedPost: null,
      reactions: [],
      recalledAt: null,
      isRead: true,
      createdAt: new Date(baseTime + idx * 60_000).toISOString(),
    };
  });
}

interface DmSearchPerfMetrics {
  messagesViewRenders: number;
  sidebarSearchRenders: number;
  threadSearchRenders: number;
  conversationListRenders: number;
  conversationItemRenders: number;
  renderedConversationPeerIds: string[];
  messageListRenders: number;
  messageItemRenders: number;
  renderedMessageIds: string[];
}

declare global {
  interface Window {
    __ATD_DM_SEARCH_METRICS__?: DmSearchPerfMetrics;
    __ATD_RESET_DM_SEARCH_METRICS__?: () => void;
  }
}

async function setupDmSearchPerfMocks(page: Page) {
  const peers = buildPeers(50);
  const peerA = peers[0];
  const peerB = peers[1];
  const messagesA = buildLongMessages(peerA.id, 220);
  const messagesB = buildLongMessages(peerB.id, 8);

  const conversations = peers.map((peer, idx) => {
    const lastMsg =
      idx === 0
        ? messagesA[messagesA.length - 1]
        : idx === 1
          ? messagesB[messagesB.length - 1]
          : {
              id: `msg-${peer.id}-last`,
              senderId: peer.id,
              content: `来自 ${peer.nickname} 的最近消息`,
              createdAt: new Date(
                Date.now() - (idx + 2) * 60_000,
              ).toISOString(),
            };
    return {
      peer,
      lastMessage: {
        id: lastMsg.id,
        senderId: lastMsg.senderId,
        content: lastMsg.content,
        imagesCount: 0,
        sharedPostId: null,
        recalledAt: null,
        createdAt: lastMsg.createdAt,
      },
      unreadCount: 0,
      requestStatus: 'accepted',
      muted: false,
    };
  });

  await page.addInitScript(() => {
    const metrics: DmSearchPerfMetrics = {
      messagesViewRenders: 0,
      sidebarSearchRenders: 0,
      threadSearchRenders: 0,
      conversationListRenders: 0,
      conversationItemRenders: 0,
      renderedConversationPeerIds: [],
      messageListRenders: 0,
      messageItemRenders: 0,
      renderedMessageIds: [],
    };
    window.__ATD_DM_SEARCH_METRICS__ = metrics;
    window.__ATD_RESET_DM_SEARCH_METRICS__ = () => {
      metrics.messagesViewRenders = 0;
      metrics.sidebarSearchRenders = 0;
      metrics.threadSearchRenders = 0;
      metrics.conversationListRenders = 0;
      metrics.conversationItemRenders = 0;
      metrics.renderedConversationPeerIds = [];
      metrics.messageListRenders = 0;
      metrics.messageItemRenders = 0;
      metrics.renderedMessageIds = [];
    };
    window.__ATD_PERF_HOOK__ = {
      onMessagesViewRender: () => {
        metrics.messagesViewRenders += 1;
      },
      onDmSidebarSearchRender: () => {
        metrics.sidebarSearchRenders += 1;
      },
      onDmThreadSearchRender: () => {
        metrics.threadSearchRenders += 1;
      },
      onConversationListRender: () => {
        metrics.conversationListRenders += 1;
      },
      onConversationItemRender: (peerId: string) => {
        metrics.conversationItemRenders += 1;
        metrics.renderedConversationPeerIds.push(peerId);
      },
      onMessageListRender: () => {
        metrics.messageListRenders += 1;
      },
      onMessageItemRender: (messageId: string) => {
        metrics.messageItemRenders += 1;
        metrics.renderedMessageIds.push(messageId);
      },
    };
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

  await page.route('**/api/saved-searches', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ savedSearches: [], total: 0, maxLimit: 20 }),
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

  await page.route('**/api/messages/conversations*', (route) => {
    const url = new URL(route.request().url());
    const box = url.searchParams.get('box') ?? 'inbox';
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        totalUnread: 0,
        requestCount: 0,
        hasMore: false,
        conversations: box === 'requests' ? [] : conversations,
      }),
    });
  });

  await page.route('**/api/messages/with/*', (route) => {
    const url = new URL(route.request().url());
    const peerId = url.pathname.split('/').pop() ?? '';
    const peer = peers.find((p) => p.id === peerId) ?? peerA;
    const list =
      peerId === peerA.id ? messagesA : peerId === peerB.id ? messagesB : [];
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        peer,
        messages: list,
        total: list.length,
        hasMore: false,
        hasOlder: false,
        hasNewer: false,
        canMessage: true,
        dmBlockedReason: null,
        requestStatus: 'accepted',
        muted: false,
        blockState: { isBlockedByMe: false, hasBlockedMe: false },
      }),
    });
  });

  await page.route('**/api/messages/search*', (route) => {
    const url = new URL(route.request().url());
    const q = (url.searchParams.get('q') ?? '').trim();
    const peerId = url.searchParams.get('peerId');
    const box = url.searchParams.get('box') ?? 'inbox';
    const terms = q
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (peerId) {
      const source = peerId === peerA.id ? messagesA : messagesB;
      const peer = peers.find((p) => p.id === peerId) ?? peerA;
      const matched = source
        .filter((m) =>
          terms.every((t) => m.content.toLowerCase().includes(t.toLowerCase())),
        )
        .reverse()
        .map((m) => ({
          id: m.id,
          senderId: m.senderId,
          receiverId: m.receiverId,
          content: m.content,
          createdAt: m.createdAt,
          peer,
        }));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          query: q,
          terms,
          box: null,
          peerId,
          conversations: [],
          messages: matched,
          hasMore: false,
          nextCursor: null,
        }),
      });
    }

    const matchedConversations =
      box === 'requests'
        ? []
        : conversations.filter((c) =>
            terms.every((t) =>
              c.peer.nickname.toLowerCase().includes(t.toLowerCase()),
            ),
          );
    const matchedMessages =
      box === 'requests'
        ? []
        : messagesA
            .filter((m) =>
              terms.every((t) =>
                m.content.toLowerCase().includes(t.toLowerCase()),
              ),
            )
            .reverse()
            .map((m) => ({
              id: m.id,
              senderId: m.senderId,
              receiverId: m.receiverId,
              content: m.content,
              createdAt: m.createdAt,
              peer: peerA,
            }));

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        query: q,
        terms,
        box,
        peerId: null,
        conversations: matchedConversations,
        messages: matchedMessages,
        hasMore: false,
        nextCursor: null,
      }),
    });
  });

  let unreadToggleGate: Promise<void> | null = null;
  let releaseUnreadToggle: (() => void) | null = null;
  const pauseNextUnreadToggle = () => {
    unreadToggleGate = new Promise<void>((resolve) => {
      releaseUnreadToggle = resolve;
    });
    return () => {
      releaseUnreadToggle?.();
      releaseUnreadToggle = null;
      unreadToggleGate = null;
    };
  };

  await page.route('**/api/messages/with/*/unread', async (route) => {
    const url = new URL(route.request().url());
    const parts = url.pathname.split('/');
    const peerId = parts[parts.length - 2] ?? '';
    if (unreadToggleGate) {
      await unreadToggleGate;
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        peerId,
        markedUnread: true,
        markedUnreadAt: new Date().toISOString(),
        totalUnread: 1,
      }),
    });
  });

  await page.route('**/api/messages/with/*/read', async (route) => {
    if (unreadToggleGate) {
      await unreadToggleGate;
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        totalUnread: 0,
      }),
    });
  });

  await page.route('**/api/messages/read-all', async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        box: 'inbox',
        updatedCount: 1,
        totalUnread: 0,
      }),
    });
  });

  return {
    peerA,
    peerB,
    hitMsgEarlyId: `msg-${peerA.id}-200`,
    hitMsgLatestId: `msg-${peerA.id}-215`,
    pauseNextUnreadToggle,
  };
}

const shouldCapture = process.env.CAPTURE_SCREENSHOTS === '1';

test.describe('DM search isolation & React.memo boundaries', () => {
  test('sidebar and in-thread search typing cause 0 MessagesView/message-item re-renders and highlight updates only affected bubbles', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const { peerA, peerB, hitMsgEarlyId, hitMsgLatestId } =
      await setupDmSearchPerfMocks(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/messages');

    const listPane = page.getByTestId('messages-conversation-list');
    const chatPane = page.getByTestId('messages-chat-pane');
    await expect(listPane).toBeVisible();

    // Open Peer A (220 messages) with 50 conversations in sidebar
    await listPane
      .getByRole('button', { name: new RegExp(`^${peerA.nickname}\\s`) })
      .click();
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      220,
    );

    // 1. Sidebar search: type 20 chars sequentially -> 0 MessagesView renders, 0 message item renders
    const sidebarSearch = page.getByTestId('messages-conversation-search');
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await sidebarSearch.click();
    await sidebarSearch.pressSequentially('项目进度方案测试输入1234567890', {
      delay: 4,
    });

    const afterSidebarTyping = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    console.log(
      `[PERF-DM-SEARCH] sidebar 20-char typing: messagesViewRenders=${afterSidebarTyping.messagesViewRenders}, sidebarSearchRenders=${afterSidebarTyping.sidebarSearchRenders}, messageItemRenders=${afterSidebarTyping.messageItemRenders}`,
    );
    expect(afterSidebarTyping.messagesViewRenders).toBe(0);
    expect(afterSidebarTyping.messageListRenders).toBe(0);
    expect(afterSidebarTyping.messageItemRenders).toBe(0);
    expect(afterSidebarTyping.sidebarSearchRenders).toBeGreaterThanOrEqual(20);

    // Search for actual matching keyword in sidebar; even after debounced response arrives, MessagesView & message bubbles stay at 0 renders
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await sidebarSearch.fill('项目进度方案');
    await expect(page.getByTestId('dm-search-group-messages')).toBeVisible();
    await expect(
      page.getByTestId(`dm-search-hit-${hitMsgLatestId}`),
    ).toBeVisible();

    const afterSidebarResults = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    expect(afterSidebarResults.messagesViewRenders).toBe(0);
    expect(afterSidebarResults.messageItemRenders).toBe(0);

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/dm-sidebar-search-isolation.png' });
    }

    // Clear sidebar search
    await page.getByTestId('messages-conversation-search-clear').click();
    await expect(sidebarSearch).toHaveValue('');

    // 2. Open in-thread search bar -> 0 message bubble renders & 0 conversation row renders
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await page.getByTestId('dm-header-search-button').click();
    const threadSearchInput = page.getByTestId('dm-thread-search-input');
    await expect(threadSearchInput).toBeVisible();
    await expect(threadSearchInput).toBeFocused();

    const afterOpenThreadSearch = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    expect(afterOpenThreadSearch.messagesViewRenders).toBeGreaterThanOrEqual(1);
    expect(afterOpenThreadSearch.sidebarSearchRenders).toBe(0);
    expect(afterOpenThreadSearch.conversationListRenders).toBe(0);
    expect(afterOpenThreadSearch.conversationItemRenders).toBe(0);
    expect(afterOpenThreadSearch.messageListRenders).toBe(0);
    expect(afterOpenThreadSearch.messageItemRenders).toBe(0);

    // Type 20 chars sequentially in thread search -> 0 MessagesView renders, 0 message item renders
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await threadSearchInput.pressSequentially('项目进度方案ABCDEFGHIJKLMN', {
      delay: 4,
    });

    const afterThreadTyping = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    console.log(
      `[PERF-DM-SEARCH] thread 20-char typing: messagesViewRenders=${afterThreadTyping.messagesViewRenders}, threadSearchRenders=${afterThreadTyping.threadSearchRenders}, messageItemRenders=${afterThreadTyping.messageItemRenders}, conversationItemRenders=${afterThreadTyping.conversationItemRenders}`,
    );
    expect(afterThreadTyping.messagesViewRenders).toBe(0);
    expect(afterThreadTyping.messageListRenders).toBe(0);
    expect(afterThreadTyping.messageItemRenders).toBe(0);
    expect(afterThreadTyping.conversationItemRenders).toBe(0);
    expect(afterThreadTyping.threadSearchRenders).toBeGreaterThanOrEqual(20);

    // Clear and search for matching keyword -> after debounce, ONLY the 2 matching bubbles re-render (not 220!)
    await page.getByTestId('dm-thread-search-clear').click();
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await threadSearchInput.fill('项目进度方案');
    await expect(page.getByTestId('dm-thread-search-results')).toBeVisible();
    await expect(page.getByTestId('dm-thread-search-count')).toContainText(
      '2 条',
    );

    const afterThreadHighlight = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    console.log(
      `[PERF-DM-SEARCH] thread highlight update (220 msgs): messagesViewRenders=${afterThreadHighlight.messagesViewRenders}, messageItemRenders=${afterThreadHighlight.messageItemRenders}, renderedIds=${afterThreadHighlight.renderedMessageIds?.join(',')}`,
    );
    expect(afterThreadHighlight.messagesViewRenders).toBe(1);
    expect(afterThreadHighlight.messageItemRenders).toBe(2);
    expect(afterThreadHighlight.renderedMessageIds).toEqual(
      expect.arrayContaining([hitMsgEarlyId, hitMsgLatestId]),
    );
    expect(afterThreadHighlight.sidebarSearchRenders).toBe(0);
    expect(afterThreadHighlight.conversationListRenders).toBe(0);
    expect(afterThreadHighlight.conversationItemRenders).toBe(0);

    await expect(
      page.getByTestId(`dm-message-${hitMsgLatestId}`).locator('mark'),
    ).toHaveText('项目进度方案');

    if (shouldCapture) {
      await page.screenshot({ path: '/tmp/dm-thread-search-isolation.png' });
    }

    // 3. Enter / Shift+Enter keyboard navigation highlights target message with minimal re-renders
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await threadSearchInput.press('Enter');
    await expect(page.getByTestId('dm-thread-search-count')).toContainText(
      '1 / 2',
    );
    await expect(
      page.getByTestId(`dm-message-${hitMsgLatestId}`),
    ).toHaveAttribute('data-highlighted', 'true');

    const afterJumpFirst = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    expect(afterJumpFirst.messageItemRenders).toBe(1);
    expect(afterJumpFirst.renderedMessageIds).toEqual([hitMsgLatestId]);
    expect(afterJumpFirst.sidebarSearchRenders).toBe(0);
    expect(afterJumpFirst.conversationListRenders).toBe(0);
    expect(afterJumpFirst.conversationItemRenders).toBe(0);

    await threadSearchInput.press('Shift+Enter');
    await expect(page.getByTestId('dm-thread-search-count')).toContainText(
      '2 / 2',
    );
    await expect(
      page.getByTestId(`dm-message-${hitMsgEarlyId}`),
    ).toHaveAttribute('data-highlighted', 'true');

    // Escape closes thread search bar and clears highlights while touching only the 2 highlighted bubbles
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    await threadSearchInput.press('Escape');
    await expect(page.getByTestId('dm-thread-search-bar')).toBeHidden();
    await expect(
      page.getByTestId(`dm-message-${hitMsgLatestId}`).locator('mark'),
    ).toHaveCount(0);

    const afterEscape = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    expect(afterEscape.messageItemRenders).toBe(2);
    expect(afterEscape.sidebarSearchRenders).toBe(0);
    expect(afterEscape.conversationListRenders).toBe(0);
    expect(afterEscape.conversationItemRenders).toBe(0);

    // 4. Switching activePeerId closes thread search; switching inbox/requests resets sidebar search
    await page.getByTestId('dm-header-search-button').click();
    await page.getByTestId('dm-thread-search-input').fill('项目进度方案');
    await listPane
      .getByRole('button', { name: new RegExp(`^${peerB.nickname}\\s`) })
      .click();
    await expect(page.getByTestId('dm-thread-search-bar')).toBeHidden();
    await expect(chatPane.locator('[data-testid^="dm-message-"]')).toHaveCount(
      8,
    );

    await sidebarSearch.fill('Alpha');
    await expect(sidebarSearch).toHaveValue('Alpha');
    await page.getByTestId('messages-tab-requests').click();
    await expect(sidebarSearch).toHaveValue('');
    await page.getByTestId('messages-tab-inbox').click();
    await expect(
      listPane.getByRole('button', {
        name: new RegExp(`^${peerA.nickname}\\s`),
      }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('toggling single conversation unread/read re-renders only the target DmConversationItem while preserving loading state', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const { peerB, pauseNextUnreadToggle } = await setupDmSearchPerfMocks(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/messages');

    const listPane = page.getByTestId('messages-conversation-list');
    await expect(listPane).toBeVisible();

    const peerBRowBtn = listPane.getByRole('button', {
      name: new RegExp(`^${peerB.nickname}\\s`),
    });
    await expect(peerBRowBtn).toBeVisible();

    const toggleUnreadBtn = page.getByTestId(
      `dm-conversation-toggle-unread-${peerB.id}`,
    );

    // 1. Mark peerB as unread: verify loading/disabled state and that ONLY peerB re-renders (0 renders for the other 49 rows)
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    const releaseMarkUnread = pauseNextUnreadToggle();
    await peerBRowBtn.hover();
    await toggleUnreadBtn.click();

    await expect(toggleUnreadBtn).toBeDisabled();
    await expect(toggleUnreadBtn.locator('svg.animate-spin')).toBeVisible();

    releaseMarkUnread();

    await expect(toggleUnreadBtn).toBeEnabled();
    await expect(
      page.getByTestId(`dm-conversation-marked-unread-${peerB.id}`),
    ).toBeVisible();

    const afterMarkUnread = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    const uniquePeerIdsAfterUnread = Array.from(
      new Set(afterMarkUnread.renderedConversationPeerIds ?? []),
    );
    console.log(
      `[PERF-DM-UNREAD] mark unread (50 convs): conversationItemRenders=${afterMarkUnread.conversationItemRenders}, uniquePeers=${uniquePeerIdsAfterUnread.join(',')}`,
    );
    expect(uniquePeerIdsAfterUnread).toEqual([peerB.id]);

    if (shouldCapture) {
      await page.screenshot({
        path: '/tmp/dm-sidebar-unread-toggle-isolation.png',
      });
    }

    // 2. Mark peerB back to read: verify loading/disabled state and that ONLY peerB re-renders (0 renders for the other 49 rows)
    await page.evaluate(() => window.__ATD_RESET_DM_SEARCH_METRICS__?.());
    const releaseMarkRead = pauseNextUnreadToggle();
    await peerBRowBtn.hover();
    await toggleUnreadBtn.click();

    await expect(toggleUnreadBtn).toBeDisabled();
    await expect(toggleUnreadBtn.locator('svg.animate-spin')).toBeVisible();

    releaseMarkRead();

    await expect(toggleUnreadBtn).toBeEnabled();
    await expect(
      page.getByTestId(`dm-conversation-marked-unread-${peerB.id}`),
    ).toBeHidden();

    const afterMarkRead = await page.evaluate(() => ({
      ...window.__ATD_DM_SEARCH_METRICS__,
    }));
    const uniquePeerIdsAfterRead = Array.from(
      new Set(afterMarkRead.renderedConversationPeerIds ?? []),
    );
    console.log(
      `[PERF-DM-UNREAD] mark read (50 convs): conversationItemRenders=${afterMarkRead.conversationItemRenders}, uniquePeers=${uniquePeerIdsAfterRead.join(',')}`,
    );
    expect(uniquePeerIdsAfterRead).toEqual([peerB.id]);

    expect(pageErrors).toEqual([]);
  });
});
