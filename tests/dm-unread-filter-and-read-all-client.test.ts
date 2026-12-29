import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DmConversationList } from '../client/src/components/DmConversationList';
import { DmSidebarPane } from '../client/src/components/DmSidebarPane';
import { SafetyActionMenu } from '../client/src/components/SafetyActionMenu';
import type { ConversationItem } from '../client/src/lib/apiTypes';
import {
  applyPendingReadPeers,
  applyRealtimeDmToConversations,
  computeTotalUnread,
  markAllConversationsReadLocally,
  markConversationReadLocally,
  markConversationUnreadLocally,
  resolveSidebarPanelMode,
  shouldAutoLoadMoreConversations,
  shouldMarkThreadRead,
} from '../client/src/lib/dm-state';
import {
  listConversations,
  markAllConversationsRead,
  markConversationUnread,
} from '../client/src/lib/dmApi';

function makeConv(
  peerId: string,
  overrides: Partial<ConversationItem> = {},
): ConversationItem {
  return {
    peer: {
      id: peerId,
      nickname: `User_${peerId}`,
      avatarSeed: peerId,
      avatarUrl: '',
      bio: '',
    },
    lastMessage: {
      id: `msg_${peerId}`,
      senderId: peerId,
      content: 'hello',
      createdAt: new Date().toISOString(),
    },
    unreadCount: 0,
    requestStatus: 'accepted',
    muted: false,
    markedUnread: false,
    markedUnreadAt: null,
    ...overrides,
  };
}

describe('DM unread filter, mark-as-unread, and read-all client helpers & UI', () => {
  it('computes totalUnread accurately without double-counting and excluding muted/request conversations', () => {
    const convs = [
      makeConv('p1', { unreadCount: 3, markedUnread: true }), // counts 3, not 4
      makeConv('p2', { unreadCount: 0, markedUnread: true }), // counts 1
      makeConv('p3', { unreadCount: 0, markedUnread: true, muted: true }), // muted -> 0
      makeConv('p4', {
        unreadCount: 2,
        markedUnread: true,
        requestStatus: 'request',
      }), // request -> 0
      makeConv('p5', { unreadCount: 0, markedUnread: false }), // 0
    ];
    assert.equal(computeTotalUnread(convs), 4);
  });

  it('triggers shouldMarkThreadRead on explicit open for markedUnread, but never on silent refresh/visibility/scroll when no unread messages exist', () => {
    const convs = [makeConv('p1', { unreadCount: 0, markedUnread: true })];
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'p1',
        activePeerId: 'p1',
        currentUserId: 'me',
        messages: [{ receiverId: 'me', isRead: true }],
        conversations: convs,
        silent: false,
        requestStatus: 'accepted',
      }),
      true,
    );
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'p1',
        activePeerId: 'p1',
        currentUserId: 'me',
        messages: [{ receiverId: 'me', isRead: true }],
        conversations: convs,
        silent: true,
        requestStatus: 'accepted',
        isDocumentVisible: true,
        scrollMetrics: {
          scrollHeight: 1000,
          scrollTop: 500,
          clientHeight: 500,
        },
      }),
      false,
    );
    // Still returns true on silent refresh when actual unread messages exist
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'p1',
        activePeerId: 'p1',
        currentUserId: 'me',
        messages: [{ receiverId: 'me', isRead: false }],
        conversations: convs,
        silent: true,
        requestStatus: 'accepted',
        isDocumentVisible: true,
        scrollMetrics: {
          scrollHeight: 1000,
          scrollTop: 500,
          clientHeight: 500,
        },
      }),
      true,
    );
  });

  it('handles local read, manual unread, read-all, pending read peers, and realtime DM transitions', () => {
    const base = [
      makeConv('p1', { unreadCount: 0, markedUnread: false }),
      makeConv('p2', { unreadCount: 2, markedUnread: false }),
    ];

    const marked = markConversationUnreadLocally(
      base,
      'p1',
      '2026-12-28T10:00:00.000Z',
    );
    assert.equal(marked.found, true);
    assert.equal(marked.conversations[0].markedUnread, true);
    assert.equal(marked.totalUnread, 3);

    // Mark read in normal mode clears both unreadCount and markedUnread
    const readNormal = markConversationReadLocally(marked.conversations, 'p1');
    assert.equal(readNormal.unreadCleared, true);
    assert.equal(readNormal.conversations[0].markedUnread, false);
    assert.equal(readNormal.conversations[0].markedUnreadAt, null);
    assert.equal(readNormal.totalUnread, 2);

    // Mark read in unreadOnly mode removes the conversation from the filtered list
    const readFiltered = markConversationReadLocally(
      marked.conversations,
      'p1',
      { removeIfUnreadOnly: true },
    );
    assert.equal(readFiltered.conversations.length, 1);
    assert.equal(readFiltered.conversations[0].peer.id, 'p2');

    // Read-all in normal mode vs unreadOnly mode
    const allReadNormal = markAllConversationsReadLocally(marked.conversations);
    assert.equal(computeTotalUnread(allReadNormal), 0);
    assert.equal(allReadNormal.length, 2);

    const allReadFiltered = markAllConversationsReadLocally(
      marked.conversations,
      { unreadOnly: true },
    );
    assert.equal(allReadFiltered.length, 0);

    // Pending read peers in unreadOnly mode removes read peers and adjusts totalUnread
    const pendingApplied = applyPendingReadPeers(
      marked.conversations,
      3,
      new Set(['p1']),
      { unreadOnly: true },
    );
    assert.equal(pendingApplied.conversations.length, 1);
    assert.equal(pendingApplied.totalUnread, 2);

    // Outgoing realtime DM clears sender's manual unread marker
    const afterReply = applyRealtimeDmToConversations({
      conversations: marked.conversations,
      peerId: 'p1',
      message: {
        id: 'm_reply',
        senderId: 'me',
        receiverId: 'p1',
        content: 'reply',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      isIncoming: false,
      shouldMarkRead: false,
    });
    assert.equal(afterReply.conversations[0].markedUnread, false);
  });

  it('renders DmSidebarPane unread filter toggle, mark-all-read button, and unread empty state', () => {
    const activeHtml = renderToStaticMarkup(
      React.createElement(DmSidebarPane, {
        currentUserId: 'me',
        activeBox: 'inbox',
        requestCount: 0,
        unreadOnly: true,
        canMarkAllRead: false,
        markingAllRead: false,
        hasActivePeer: false,
        activePeerId: null,
        displayConversations: [],
        loadingList: false,
        listError: null,
        hasMoreConversations: false,
        loadingMoreConversations: false,
        loadMoreError: null,
        onSwitchBox: () => {},
        onToggleUnreadOnly: () => {},
        onClearUnreadFilter: () => {},
        onMarkAllRead: () => {},
        onSelectPeer: () => {},
        onJumpToMessage: () => {},
        onReloadList: () => {},
        onLoadMoreConversations: () => {},
        onOpenNewDm: () => {},
      }),
    );

    assert.match(activeHtml, /data-testid="messages-unread-filter-toggle"/);
    assert.match(activeHtml, /aria-pressed="true"/);
    assert.match(activeHtml, /仅看未读/);
    assert.match(activeHtml, /data-testid="messages-mark-all-read-button"/);
    assert.match(activeHtml, /disabled=""/);
    assert.match(activeHtml, /data-testid="messages-unread-empty-state"/);
    assert.match(activeHtml, /data-testid="messages-unread-empty-show-all"/);
    assert.match(activeHtml, /查看全部会话/);
  });

  it('keeps DmConversationList pagination loading & retry UI mounted when unreadOnly list is empty but hasMoreConversations is true', () => {
    const loadingMoreHtml = renderToStaticMarkup(
      React.createElement(DmSidebarPane, {
        currentUserId: 'me',
        activeBox: 'inbox',
        requestCount: 0,
        unreadOnly: true,
        canMarkAllRead: true,
        markingAllRead: false,
        hasActivePeer: false,
        activePeerId: null,
        displayConversations: [],
        loadingList: false,
        listError: null,
        hasMoreConversations: true,
        loadingMoreConversations: true,
        loadMoreError: null,
        onSwitchBox: () => {},
        onToggleUnreadOnly: () => {},
        onClearUnreadFilter: () => {},
        onMarkAllRead: () => {},
        onSelectPeer: () => {},
        onJumpToMessage: () => {},
        onReloadList: () => {},
        onLoadMoreConversations: () => {},
        onOpenNewDm: () => {},
      }),
    );

    assert.doesNotMatch(
      loadingMoreHtml,
      /data-testid="messages-unread-empty-state"/,
    );
    assert.match(
      loadingMoreHtml,
      /data-testid="messages-load-more-conversations"/,
    );
    assert.match(loadingMoreHtml, /加载中\.\.\./);

    const retryHtml = renderToStaticMarkup(
      React.createElement(DmSidebarPane, {
        currentUserId: 'me',
        activeBox: 'inbox',
        requestCount: 0,
        unreadOnly: true,
        canMarkAllRead: true,
        markingAllRead: false,
        hasActivePeer: false,
        activePeerId: null,
        displayConversations: [],
        loadingList: false,
        listError: null,
        hasMoreConversations: true,
        loadingMoreConversations: false,
        loadMoreError: '网络异常，请重试',
        onSwitchBox: () => {},
        onToggleUnreadOnly: () => {},
        onClearUnreadFilter: () => {},
        onMarkAllRead: () => {},
        onSelectPeer: () => {},
        onJumpToMessage: () => {},
        onReloadList: () => {},
        onLoadMoreConversations: () => {},
        onOpenNewDm: () => {},
      }),
    );

    assert.doesNotMatch(retryHtml, /data-testid="messages-unread-empty-state"/);
    assert.match(
      retryHtml,
      /data-testid="messages-load-more-conversations-error"/,
    );
    assert.match(
      retryHtml,
      /data-testid="messages-load-more-conversations-retry"/,
    );
    assert.match(retryHtml, /网络异常，请重试/);
    assert.match(retryHtml, /重试加载更多/);
  });

  it('guards DM auto-load-more on unreadOnly empty page against re-entrancy, context changes, and hasMore=false', () => {
    assert.equal(
      resolveSidebarPanelMode({
        loadingList: false,
        listError: null,
        conversationSearch: '',
        conversationCount: 0,
        hasMoreConversations: true,
        loadingMoreConversations: false,
      }),
      'list',
    );
    assert.equal(
      shouldAutoLoadMoreConversations({
        activeBox: 'inbox',
        unreadOnly: true,
        conversationCount: 0,
        hasMoreConversations: true,
        loadingList: false,
        loadingMoreConversations: false,
        expectedBox: 'inbox',
        expectedUnreadOnly: true,
      }),
      true,
    );
    // Re-entrancy guard when already loadingMore
    assert.equal(
      shouldAutoLoadMoreConversations({
        activeBox: 'inbox',
        unreadOnly: true,
        conversationCount: 0,
        hasMoreConversations: true,
        loadingList: false,
        loadingMoreConversations: true,
      }),
      false,
    );
    // Context mismatch: user switched box or turned off unreadOnly
    assert.equal(
      shouldAutoLoadMoreConversations({
        activeBox: 'requests',
        unreadOnly: true,
        conversationCount: 0,
        hasMoreConversations: true,
        loadingList: false,
        loadingMoreConversations: false,
        expectedBox: 'inbox',
        expectedUnreadOnly: true,
      }),
      false,
    );
    assert.equal(
      shouldAutoLoadMoreConversations({
        activeBox: 'inbox',
        unreadOnly: false,
        conversationCount: 0,
        hasMoreConversations: true,
        loadingList: false,
        loadingMoreConversations: false,
        expectedBox: 'inbox',
        expectedUnreadOnly: true,
      }),
      false,
    );
    // Terminates when hasMoreConversations is false
    assert.equal(
      shouldAutoLoadMoreConversations({
        activeBox: 'inbox',
        unreadOnly: true,
        conversationCount: 0,
        hasMoreConversations: false,
        loadingList: false,
        loadingMoreConversations: false,
      }),
      false,
    );
    // Does not trigger when items still remain locally
    assert.equal(
      shouldAutoLoadMoreConversations({
        activeBox: 'inbox',
        unreadOnly: true,
        conversationCount: 1,
        hasMoreConversations: true,
        loadingList: false,
        loadingMoreConversations: false,
      }),
      false,
    );
  });

  it('renders DmConversationList manual unread dot and accessible mark-unread/read toggle alongside delete button', () => {
    const html = renderToStaticMarkup(
      React.createElement(DmConversationList, {
        conversations: [
          makeConv('p_manual', { unreadCount: 0, markedUnread: true }),
          makeConv('p_read', { unreadCount: 0, markedUnread: false }),
          makeConv('p_num', { unreadCount: 3, markedUnread: false }),
        ],
        currentUserId: 'me',
        activePeerId: null,
        hasMoreConversations: false,
        loadingMoreConversations: false,
        loadMoreError: null,
        onSelectPeer: () => {},
        onLeaveConversation: () => {},
        onToggleConversationUnread: () => {},
        onLoadMoreConversations: () => {},
      }),
    );

    assert.match(html, /data-testid="dm-conversation-marked-unread-p_manual"/);
    assert.match(html, /data-testid="dm-conversation-unread-p_num"/);
    assert.match(html, /data-testid="dm-conversation-toggle-unread-p_manual"/);
    assert.match(html, /将与 User_p_manual 的会话标为已读/);
    assert.match(html, /將|将与 User_p_read 的会话标为未读/);
    assert.match(html, /data-testid="dm-conversation-leave-p_manual"/);
    assert.match(html, /dm-conv-quick-actions/);
    assert.match(html, /dm-conv-meta-fade/);
    assert.match(html, /md:group-hover:opacity-100/);
    assert.match(html, /group-focus-within:opacity-100/);
  });

  it('renders mark-unread / mark-read item in SafetyActionMenu only when handlers are provided', () => {
    const markUnreadHtml = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        triggerTestId: 'dm-safety-menu',
        threadUnreadTestId: 'dm-safety-menu-toggle-unread',
        isThreadUnread: false,
        onMarkThreadUnread: () => {},
        onMarkThreadRead: () => {},
      }),
    );
    assert.match(markUnreadHtml, /data-testid="dm-safety-menu-toggle-unread"/);
    assert.match(markUnreadHtml, /标为未读/);

    const markReadHtml = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        triggerTestId: 'dm-safety-menu',
        threadUnreadTestId: 'dm-safety-menu-toggle-unread',
        isThreadUnread: true,
        threadUnreadDisabled: true,
        onMarkThreadUnread: () => {},
        onMarkThreadRead: () => {},
      }),
    );
    assert.match(markReadHtml, /data-testid="dm-safety-menu-toggle-unread"/);
    assert.match(markReadHtml, /标为已读/);
    assert.match(markReadHtml, /disabled=""/);

    const omittedHtml = renderToStaticMarkup(
      React.createElement(SafetyActionMenu, {
        defaultOpen: true,
        triggerTestId: 'dm-safety-menu',
        threadUnreadTestId: 'dm-safety-menu-toggle-unread',
        onDelete: () => {},
      }),
    );
    assert.doesNotMatch(
      omittedHtml,
      /data-testid="dm-safety-menu-toggle-unread"/,
    );
  });

  it('enforces active-thread exit on mark-unread, header menu wiring, and touch CSS fallback', () => {
    const messagesViewSource = readFileSync(
      path.resolve(process.cwd(), 'client/src/components/MessagesView.tsx'),
      'utf8',
    );
    assert.equal(
      messagesViewSource.includes(
        'threadUnreadTestId="dm-safety-menu-toggle-unread"',
      ),
      true,
    );
    assert.equal(
      messagesViewSource.includes("activeRequestStatus === 'accepted'"),
      true,
    );
    assert.equal(
      messagesViewSource.includes(
        'activePeerIdRef.current = null;\n            setActivePeerId(null);',
      ),
      true,
    );

    const indexCssSource = readFileSync(
      path.resolve(process.cwd(), 'client/src/index.css'),
      'utf8',
    );
    assert.match(indexCssSource, /@media \(hover: none\), \(pointer: coarse\)/);
    assert.match(indexCssSource, /\.dm-conv-quick-actions/);
  });

  it('serializes dmApi unreadOnly, markConversationUnread, and markAllConversationsRead requests', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      calls.push({
        url: String(input),
        method: init?.method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
      return new Response(
        JSON.stringify({
          ok: true,
          conversations: [],
          totalUnread: 0,
          hasMore: false,
          peerId: 'p1',
          markedUnread: true,
          markedUnreadAt: '2026-12-28T10:00:00.000Z',
          box: 'inbox',
          updatedCount: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      await listConversations(20, 0, 'inbox', { unreadOnly: true });
      await markConversationUnread('p1');
      await markAllConversationsRead('inbox');

      assert.equal(
        calls[0].url,
        '/api/messages/conversations?limit=20&offset=0&unreadOnly=1',
      );
      assert.equal(calls[1].url, '/api/messages/with/p1/unread');
      assert.equal(calls[1].method, 'POST');
      assert.equal(calls[2].url, '/api/messages/read-all');
      assert.equal(calls[2].method, 'POST');
      assert.equal(calls[2].body, JSON.stringify({ box: 'inbox' }));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
