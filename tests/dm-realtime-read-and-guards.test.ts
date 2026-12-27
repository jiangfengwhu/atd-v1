import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MessagesConnectionBanner } from '../client/src/components/MessagesConnectionBanner';
import type {
  ConversationItem,
  DirectMessageItem,
  DmPolicy,
} from '../client/src/lib/api';
import {
  applyRealtimeDmToConversations,
  canChangeConfirmDialogOpen,
  getDmPrivacyPopoverMode,
  markConversationReadLocally,
  markPeerMessagesReadLocally,
  type ScrollMetrics,
  shouldFetchDmPrivacy,
  shouldMarkRealtimeDmRead,
  shouldMarkThreadRead,
} from '../client/src/lib/dm-state';

function makeConversation(
  peerId: string,
  unreadCount = 0,
  lastMessageId = `msg-${peerId}`,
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
      id: lastMessageId,
      senderId: peerId,
      content: `hello from ${peerId}`,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    unreadCount,
  };
}

function makeMessage(
  overrides: Partial<DirectMessageItem> = {},
): DirectMessageItem {
  return {
    id: 'msg-new-1',
    senderId: 'peer-1',
    receiverId: 'me',
    content: 'new realtime message',
    images: [],
    sharedPost: null,
    reactions: [],
    recalledAt: null,
    isRead: false,
    createdAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

const NEAR_BOTTOM: ScrollMetrics = {
  scrollHeight: 1200,
  scrollTop: 760,
  clientHeight: 400,
};

const SCROLLED_UP: ScrollMetrics = {
  scrollHeight: 1200,
  scrollTop: 200,
  clientHeight: 400,
};

describe('DM realtime read gating & error/dialog state guards', () => {
  describe('shouldMarkRealtimeDmRead & shouldMarkThreadRead scroll/visibility gating', () => {
    it('marks realtime incoming DM read only when active, visible, and near bottom', () => {
      assert.equal(
        shouldMarkRealtimeDmRead({
          isIncoming: true,
          isLoadedThread: true,
          isDocumentVisible: true,
          scrollMetrics: NEAR_BOTTOM,
        }),
        true,
      );

      // Hidden tab -> must NOT mark read even if scrolled to bottom
      assert.equal(
        shouldMarkRealtimeDmRead({
          isIncoming: true,
          isLoadedThread: true,
          isDocumentVisible: false,
          scrollMetrics: NEAR_BOTTOM,
        }),
        false,
      );

      // Scrolled up reading history -> must NOT mark read even if tab is visible
      assert.equal(
        shouldMarkRealtimeDmRead({
          isIncoming: true,
          isLoadedThread: true,
          isDocumentVisible: true,
          scrollMetrics: SCROLLED_UP,
        }),
        false,
      );

      // Outgoing message or non-loaded thread -> false
      assert.equal(
        shouldMarkRealtimeDmRead({
          isIncoming: false,
          isLoadedThread: true,
          isDocumentVisible: true,
          scrollMetrics: NEAR_BOTTOM,
        }),
        false,
      );
      assert.equal(
        shouldMarkRealtimeDmRead({
          isIncoming: true,
          isLoadedThread: false,
          isDocumentVisible: true,
          scrollMetrics: NEAR_BOTTOM,
        }),
        false,
      );
    });

    it('gates silent shouldMarkThreadRead by both visibility and scroll position', () => {
      const unreadIncoming = [{ receiverId: 'me', isRead: false }];

      assert.equal(
        shouldMarkThreadRead({
          peerId: 'peer-1',
          activePeerId: 'peer-1',
          currentUserId: 'me',
          messages: unreadIncoming,
          conversations: [makeConversation('peer-1', 1)],
          silent: true,
          isDocumentVisible: true,
          scrollMetrics: SCROLLED_UP,
        }),
        false,
      );

      assert.equal(
        shouldMarkThreadRead({
          peerId: 'peer-1',
          activePeerId: 'peer-1',
          currentUserId: 'me',
          messages: unreadIncoming,
          conversations: [makeConversation('peer-1', 1)],
          silent: true,
          isDocumentVisible: true,
          scrollMetrics: NEAR_BOTTOM,
        }),
        true,
      );

      assert.equal(
        shouldMarkThreadRead({
          peerId: 'peer-1',
          activePeerId: 'peer-1',
          currentUserId: 'me',
          messages: unreadIncoming,
          conversations: [makeConversation('peer-1', 1)],
          silent: true,
          isDocumentVisible: false,
          scrollMetrics: NEAR_BOTTOM,
        }),
        false,
      );
    });
  });

  describe('applyRealtimeDmToConversations synchronous update', () => {
    it('returns foundPeer=true for outgoing DM in an existing conversation without triggering refetch', () => {
      const initial = [
        makeConversation('peer-2', 1),
        makeConversation('peer-1', 0),
      ];
      const msg = makeMessage({
        id: 'msg-out-1',
        senderId: 'me',
        receiverId: 'peer-1',
        content: 'reply from me',
      });

      const result = applyRealtimeDmToConversations({
        conversations: initial,
        peerId: 'peer-1',
        message: msg,
        isIncoming: false,
        shouldMarkRead: false,
      });

      assert.equal(result.foundPeer, true);
      assert.deepEqual(
        result.conversations.map((c) => c.peer.id),
        ['peer-1', 'peer-2'],
      );
      assert.equal(result.conversations[0].lastMessage.id, 'msg-out-1');
      assert.equal(
        result.conversations[0].lastMessage.content,
        'reply from me',
      );
      assert.equal(result.conversations[0].unreadCount, 0);
    });

    it('returns foundPeer=false for outgoing DM to a brand-new peer not in list', () => {
      const initial = [makeConversation('peer-2', 0)];
      const msg = makeMessage({
        id: 'msg-out-new',
        senderId: 'me',
        receiverId: 'peer-brand-new',
        content: 'first hello',
      });

      const result = applyRealtimeDmToConversations({
        conversations: initial,
        peerId: 'peer-brand-new',
        message: msg,
        isIncoming: false,
        shouldMarkRead: false,
      });

      assert.equal(result.foundPeer, false);
      assert.deepEqual(
        result.conversations.map((c) => c.peer.id),
        ['peer-2'],
      );
    });

    it('preserves/increments unreadCount when shouldMarkRead=false and clears when shouldMarkRead=true', () => {
      const initial = [makeConversation('peer-1', 1, 'msg-old')];
      const incoming = makeMessage({ id: 'msg-in-2', senderId: 'peer-1' });

      const unreadResult = applyRealtimeDmToConversations({
        conversations: initial,
        peerId: 'peer-1',
        message: incoming,
        isIncoming: true,
        shouldMarkRead: false,
      });
      assert.equal(unreadResult.foundPeer, true);
      assert.equal(unreadResult.conversations[0].unreadCount, 2);

      // Duplicate delivery of the same message ID does not double-increment unreadCount
      const duplicateResult = applyRealtimeDmToConversations({
        conversations: unreadResult.conversations,
        peerId: 'peer-1',
        message: incoming,
        isIncoming: true,
        shouldMarkRead: false,
      });
      assert.equal(duplicateResult.conversations[0].unreadCount, 2);

      // Foreground + near bottom -> clears unreadCount to 0
      const readResult = applyRealtimeDmToConversations({
        conversations: initial,
        peerId: 'peer-1',
        message: makeMessage({ id: 'msg-in-3', senderId: 'peer-1' }),
        isIncoming: true,
        shouldMarkRead: true,
      });
      assert.equal(readResult.foundPeer, true);
      assert.equal(readResult.conversations[0].unreadCount, 0);
    });

    it('prepends new incoming conversation with sender and respects shouldMarkRead', () => {
      const sender = {
        id: 'peer-new',
        nickname: 'NewPeer',
        avatarSeed: 'seed-new',
        avatarUrl: '',
        bio: '',
      };
      const incoming = makeMessage({ id: 'msg-first', senderId: 'peer-new' });

      const unreadNew = applyRealtimeDmToConversations({
        conversations: [],
        peerId: 'peer-new',
        message: incoming,
        sender,
        isIncoming: true,
        shouldMarkRead: false,
      });
      assert.equal(unreadNew.foundPeer, true);
      assert.equal(unreadNew.conversations.length, 1);
      assert.equal(unreadNew.conversations[0].unreadCount, 1);

      const readNew = applyRealtimeDmToConversations({
        conversations: [],
        peerId: 'peer-new',
        message: incoming,
        sender,
        isIncoming: true,
        shouldMarkRead: true,
      });
      assert.equal(readNew.foundPeer, true);
      assert.equal(readNew.conversations[0].unreadCount, 0);
    });
  });

  describe('markPeerMessagesReadLocally', () => {
    it('returns the original array reference when there are no unread messages from target peer', () => {
      const empty: DirectMessageItem[] = [];
      const emptyResult = markPeerMessagesReadLocally(empty, 'peer-1', 'me');
      assert.equal(emptyResult.changed, false);
      assert.equal(emptyResult.messages, empty);

      const alreadyRead = [
        makeMessage({
          id: 'm-read-1',
          senderId: 'peer-1',
          receiverId: 'me',
          isRead: true,
        }),
        makeMessage({
          id: 'm-own-unread',
          senderId: 'me',
          receiverId: 'peer-1',
          isRead: false,
        }),
        makeMessage({
          id: 'm-other-peer-unread',
          senderId: 'peer-2',
          receiverId: 'me',
          isRead: false,
        }),
      ];
      const noChangeResult = markPeerMessagesReadLocally(
        alreadyRead,
        'peer-1',
        'me',
      );
      assert.equal(noChangeResult.changed, false);
      assert.equal(noChangeResult.messages, alreadyRead);
    });

    it('marks only target peer unread incoming messages as read without mutating input or unrelated messages', () => {
      const targetUnread = makeMessage({
        id: 'm-target-unread',
        senderId: 'peer-1',
        receiverId: 'me',
        isRead: false,
      });
      const targetAlreadyRead = makeMessage({
        id: 'm-target-read',
        senderId: 'peer-1',
        receiverId: 'me',
        isRead: true,
      });
      const ownUnread = makeMessage({
        id: 'm-own-unread',
        senderId: 'me',
        receiverId: 'peer-1',
        isRead: false,
      });
      const otherPeerUnread = makeMessage({
        id: 'm-other-peer-unread',
        senderId: 'peer-2',
        receiverId: 'me',
        isRead: false,
      });
      const wrongReceiver = makeMessage({
        id: 'm-wrong-receiver',
        senderId: 'peer-1',
        receiverId: 'someone-else',
        isRead: false,
      });

      const original = [
        targetUnread,
        targetAlreadyRead,
        ownUnread,
        otherPeerUnread,
        wrongReceiver,
      ];

      const result = markPeerMessagesReadLocally(original, 'peer-1', 'me');

      assert.equal(result.changed, true);
      assert.notEqual(result.messages, original);
      // Original message object is not mutated
      assert.equal(targetUnread.isRead, false);
      // Only targetUnread is updated
      assert.equal(result.messages[0].isRead, true);
      assert.equal(result.messages[0].id, 'm-target-unread');
      // All other items keep their exact references and isRead flags
      assert.equal(result.messages[1], targetAlreadyRead);
      assert.equal(result.messages[2], ownUnread);
      assert.equal(result.messages[2].isRead, false);
      assert.equal(result.messages[3], otherPeerUnread);
      assert.equal(result.messages[3].isRead, false);
      assert.equal(result.messages[4], wrongReceiver);
      assert.equal(result.messages[4].isRead, false);
    });
  });

  describe('delayed read confirmation flow (visibilitychange, scroll-to-bottom, pill click)', () => {
    it('defers markConversationRead while hidden or scrolled up and fires once upon recovery', () => {
      let isDocumentVisible = false;
      let scrollMetrics: ScrollMetrics = NEAR_BOTTOM;
      let conversations = [makeConversation('peer-1', 0)];
      let messages: DirectMessageItem[] = [];
      const markReadCalls: string[] = [];
      const unreadUpdates: number[] = [];

      const onDmNew = (msg: DirectMessageItem, totalUnread: number) => {
        const shouldMarkRead = shouldMarkRealtimeDmRead({
          isIncoming: true,
          isLoadedThread: true,
          isDocumentVisible,
          scrollMetrics,
        });
        messages = [
          ...messages,
          shouldMarkRead ? { ...msg, isRead: true } : msg,
        ];
        if (shouldMarkRead) {
          markReadCalls.push('peer-1');
        }
        const convUpdate = applyRealtimeDmToConversations({
          conversations,
          peerId: 'peer-1',
          message: msg,
          isIncoming: true,
          shouldMarkRead,
        });
        conversations = convUpdate.conversations;
        if (!shouldMarkRead) {
          unreadUpdates.push(totalUnread);
        }
      };

      const confirmActiveThreadRead = (forceNearBottom = false) => {
        if (!isDocumentVisible) return;
        const ok = shouldMarkThreadRead({
          peerId: 'peer-1',
          activePeerId: 'peer-1',
          currentUserId: 'me',
          messages,
          conversations,
          silent: true,
          isDocumentVisible,
          scrollMetrics: forceNearBottom ? null : scrollMetrics,
        });
        if (!ok) return;
        messages = messages.map((m) =>
          m.senderId === 'peer-1' && m.receiverId === 'me' && !m.isRead
            ? { ...m, isRead: true }
            : m,
        );
        const localRead = markConversationReadLocally(conversations, 'peer-1');
        conversations = localRead.conversations;
        unreadUpdates.push(localRead.totalUnread);
        markReadCalls.push('peer-1');
      };

      // 1) Hidden tab receives dm:new -> no read receipt, unread incremented
      onDmNew(makeMessage({ id: 'm-hidden' }), 1);
      assert.deepEqual(markReadCalls, []);
      assert.equal(conversations[0].unreadCount, 1);
      assert.deepEqual(unreadUpdates, [1]);

      // 2) Tab returns to foreground while near bottom -> marks read once
      isDocumentVisible = true;
      confirmActiveThreadRead();
      assert.deepEqual(markReadCalls, ['peer-1']);
      assert.equal(conversations[0].unreadCount, 0);
      assert.deepEqual(unreadUpdates, [1, 0]);

      // Repeated visibility/scroll events do not re-fire
      confirmActiveThreadRead();
      assert.deepEqual(markReadCalls, ['peer-1']);

      // 3) Foreground but scrolled up receives dm:new -> stays unread
      scrollMetrics = SCROLLED_UP;
      onDmNew(makeMessage({ id: 'm-scrolled-up' }), 1);
      assert.deepEqual(markReadCalls, ['peer-1']);
      assert.equal(conversations[0].unreadCount, 1);
      assert.deepEqual(unreadUpdates, [1, 0, 1]);

      // Visibility change while still scrolled up does NOT mark read
      confirmActiveThreadRead();
      assert.deepEqual(markReadCalls, ['peer-1']);

      // Clicking scroll-to-bottom pill (forceNearBottom=true) marks read once
      confirmActiveThreadRead(true);
      assert.deepEqual(markReadCalls, ['peer-1', 'peer-1']);
      assert.equal(conversations[0].unreadCount, 0);
      assert.deepEqual(unreadUpdates, [1, 0, 1, 0]);
    });
  });

  describe('privacy popover load error & retry state guard', () => {
    it('shows error state instead of stale options on load failure and recovers on retry', async () => {
      let attempt = 0;
      let privacyLoading = false;
      let privacyLoadError: string | null = null;
      let dmPolicy: DmPolicy = 'everyone';
      let fetchedForUserId: string | null = null;

      const loadDmPrivacy = async () => {
        privacyLoading = true;
        privacyLoadError = null;
        try {
          attempt += 1;
          if (attempt === 1) {
            throw new Error('网络异常，加载隐私设置失败');
          }
          dmPolicy = 'following';
          fetchedForUserId = 'user-1';
        } catch (err) {
          privacyLoadError =
            err instanceof Error ? err.message : '加载隐私设置失败，请稍后重试';
        } finally {
          privacyLoading = false;
        }
      };

      assert.equal(
        shouldFetchDmPrivacy({
          privacyOpen: true,
          currentUserId: 'user-1',
          fetchedForUserId,
        }),
        true,
      );

      // First load fails -> error mode (options hidden), fetchedForUserId remains null
      await loadDmPrivacy();
      assert.equal(
        getDmPrivacyPopoverMode({
          loading: privacyLoading,
          loadError: privacyLoadError,
        }),
        'error',
      );
      assert.equal(privacyLoadError, '网络异常，加载隐私设置失败');
      assert.equal(fetchedForUserId, null);

      // Retry succeeds -> ready mode with server policy
      await loadDmPrivacy();
      assert.equal(
        getDmPrivacyPopoverMode({
          loading: privacyLoading,
          loadError: privacyLoadError,
        }),
        'ready',
      );
      assert.equal(dmPolicy, 'following');
      assert.equal(fetchedForUserId, 'user-1');
    });
  });

  describe('block confirm dialog submission close guard', () => {
    it('blocks closing while blocking=true so blockError remains visible on failure', async () => {
      let confirmBlockOpen = true;
      let blocking = false;
      let blockError: string | null = null;

      const onOpenChange = (open: boolean) => {
        if (!canChangeConfirmDialogOpen(open, blocking)) return;
        confirmBlockOpen = open;
        if (!open) blockError = null;
      };

      // Begin block request
      blocking = true;
      // Attempt to close via backdrop / cancel / Esc while submitting -> ignored
      onOpenChange(false);
      assert.equal(confirmBlockOpen, true);

      // Request fails -> error recorded, dialog stays open, blocking unlocked
      blockError = '拉黑请求失败，请重试';
      blocking = false;
      assert.equal(confirmBlockOpen, true);
      assert.equal(blockError, '拉黑请求失败，请重试');

      // Once not blocking, closing is allowed and clears error
      onOpenChange(false);
      assert.equal(confirmBlockOpen, false);
      assert.equal(blockError, null);
    });
  });

  describe('MessagesConnectionBanner offline, reconnecting, and disconnected states', () => {
    it('renders nothing when connected or connecting', () => {
      for (const status of ['connected', 'connecting'] as const) {
        const html = renderToStaticMarkup(
          React.createElement(MessagesConnectionBanner, {
            connectionStatus: status,
            hasActivePeer: true,
            onReconnectNow: () => {},
            onRefreshMessages: () => {},
          }),
        );
        assert.equal(html, '');
      }
    });

    it('renders offline notice without reconnect buttons when browser is offline', () => {
      const html = renderToStaticMarkup(
        React.createElement(MessagesConnectionBanner, {
          connectionStatus: 'offline',
          hasActivePeer: true,
          onReconnectNow: () => {},
          onRefreshMessages: () => {},
        }),
      );

      assert.match(html, /data-testid="messages-reconnecting-banner"/);
      assert.match(html, /data-connection-status="offline"/);
      assert.match(html, /当前网络已离线，等待网络恢复后将自动重连/);
      assert.doesNotMatch(html, /messages-reconnect-now-button/);
      assert.doesNotMatch(html, /messages-refresh-now-button/);
    });

    it('renders reconnect and refresh action buttons in reconnecting and disconnected states', () => {
      let reconnectClicks = 0;
      let refreshClicks = 0;
      const onReconnectNow = () => {
        reconnectClicks += 1;
      };
      const onRefreshMessages = () => {
        refreshClicks += 1;
      };

      const reconnectingHtml = renderToStaticMarkup(
        React.createElement(MessagesConnectionBanner, {
          connectionStatus: 'reconnecting',
          hasActivePeer: true,
          onReconnectNow,
          onRefreshMessages,
        }),
      );
      assert.match(
        reconnectingHtml,
        /data-testid="messages-reconnecting-banner"/,
      );
      assert.match(reconnectingHtml, /data-connection-status="reconnecting"/);
      assert.match(reconnectingHtml, /实时连接已断开，正在尝试重新连接\.\.\./);
      assert.match(
        reconnectingHtml,
        /data-testid="messages-reconnect-now-button"/,
      );
      assert.match(reconnectingHtml, /立即重连/);
      assert.match(
        reconnectingHtml,
        /data-testid="messages-refresh-now-button"/,
      );
      assert.match(reconnectingHtml, /刷新消息/);

      const disconnectedHtml = renderToStaticMarkup(
        React.createElement(MessagesConnectionBanner, {
          connectionStatus: 'disconnected',
          hasActivePeer: false,
          onReconnectNow,
          onRefreshMessages,
        }),
      );
      assert.match(
        disconnectedHtml,
        /data-testid="messages-reconnecting-banner"/,
      );
      assert.match(disconnectedHtml, /data-connection-status="disconnected"/);
      assert.match(disconnectedHtml, /实时连接已断开，新消息可能无法自动同步/);
      assert.match(
        disconnectedHtml,
        /data-testid="messages-reconnect-now-button"/,
      );
      assert.match(disconnectedHtml, /立即重连/);
      assert.match(
        disconnectedHtml,
        /data-testid="messages-refresh-now-button"/,
      );
      assert.match(disconnectedHtml, /刷新消息/);

      // Verify rendered element props wire callbacks directly to both buttons
      const element = MessagesConnectionBanner({
        connectionStatus: 'reconnecting',
        hasActivePeer: true,
        onReconnectNow,
        onRefreshMessages,
      });
      assert.ok(element);
      const findButtons = (
        node: React.ReactNode,
        acc: Array<{ testId?: string; onClick?: () => void }> = [],
      ) => {
        if (!node || typeof node !== 'object') return acc;
        if (Array.isArray(node)) {
          for (const child of node) findButtons(child, acc);
          return acc;
        }
        const el = node as React.ReactElement<{
          'data-testid'?: string;
          onClick?: () => void;
          children?: React.ReactNode;
        }>;
        if (el.props?.['data-testid']) {
          acc.push({
            testId: el.props['data-testid'],
            onClick: el.props.onClick,
          });
        }
        if (el.props?.children) {
          findButtons(el.props.children, acc);
        }
        return acc;
      };
      const buttons = findButtons(element);
      const reconnectBtn = buttons.find(
        (b) => b.testId === 'messages-reconnect-now-button',
      );
      const refreshBtn = buttons.find(
        (b) => b.testId === 'messages-refresh-now-button',
      );
      assert.ok(reconnectBtn?.onClick);
      assert.ok(refreshBtn?.onClick);
      reconnectBtn.onClick();
      refreshBtn.onClick();
      assert.equal(reconnectClicks, 1);
      assert.equal(refreshClicks, 1);
    });
  });
});
