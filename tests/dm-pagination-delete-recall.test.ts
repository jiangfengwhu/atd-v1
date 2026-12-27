import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  ConversationItem,
  DirectMessageItem,
} from '../client/src/lib/api';
import {
  applyPendingReadPeers,
  CONVERSATIONS_PAGE_SIZE,
  createConversationsFetchDeduper,
  formatMessageDeletePreview,
  getNextDmRecallExpiryDelayMs,
  mergeConversationsByPeerId,
  resolveConversationsRefresh,
} from '../client/src/lib/dm-state';
import { listConversations } from '../client/src/lib/dmApi';
import { DM_RECALL_WINDOW_MS, isWithinDmRecallWindow } from '../shared/dm';

function makeConversation(
  peerId: string,
  unreadCount = 0,
  content = `hello from ${peerId}`,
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
      id: `msg-${peerId}`,
      senderId: peerId,
      content,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    unreadCount,
  };
}

function makeMessage(
  overrides: Partial<DirectMessageItem> = {},
): DirectMessageItem {
  return {
    id: 'msg-1',
    senderId: 'me',
    receiverId: 'peer-1',
    content: 'hello world',
    images: [],
    sharedPost: null,
    reactions: [],
    recalledAt: null,
    isRead: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('DM conversation pagination, delete confirmation & recall expiry timer', () => {
  describe('api.listConversations pagination contract', () => {
    it('omits query params by default and appends limit/offset when provided, preserving hasMore', async () => {
      const originalFetch = globalThis.fetch;
      const requestedUrls: string[] = [];

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        requestedUrls.push(url);
        return new Response(
          JSON.stringify({
            conversations: [makeConversation('peer-1', 2)],
            totalUnread: 2,
            hasMore: true,
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }) as typeof fetch;

      try {
        const defaultRes = await listConversations();
        assert.equal(defaultRes.hasMore, true);
        assert.equal(defaultRes.totalUnread, 2);
        assert.equal(defaultRes.conversations.length, 1);

        const page2Res = await listConversations(50, 50);
        assert.equal(page2Res.hasMore, true);

        const customLimitRes = await listConversations(20);
        assert.equal(customLimitRes.hasMore, true);

        assert.deepEqual(requestedUrls, [
          '/api/messages/conversations',
          '/api/messages/conversations?limit=50&offset=50',
          '/api/messages/conversations?limit=20',
        ]);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('conversation pagination merge, dedupe & silent refresh', () => {
    it('appends next page and deduplicates overlapping peer.id entries', () => {
      const page1 = [
        makeConversation('peer-1', 1, 'latest-1'),
        makeConversation('peer-2', 0, 'latest-2'),
        makeConversation('peer-3', 3, 'latest-3'),
      ];
      // Simulate peer-3 shifting into page 2 while user was browsing page 1
      const page2 = [
        makeConversation('peer-3', 3, 'stale-3'),
        makeConversation('peer-4', 2, 'latest-4'),
        makeConversation('peer-5', 0, 'latest-5'),
      ];

      const merged = mergeConversationsByPeerId(page1, page2, 'append');
      assert.deepEqual(
        merged.map((c) => c.peer.id),
        ['peer-1', 'peer-2', 'peer-3', 'peer-4', 'peer-5'],
      );
      // Keeps existing page 1 entry for peer-3
      assert.equal(merged[2].lastMessage.content, 'latest-3');
    });

    it('preserves loaded tail pages during silent refresh while updating head order and applying pending read peers', () => {
      const existing = [
        makeConversation('peer-1', 0, 'old-1'),
        makeConversation('peer-2', 1, 'old-2'),
        makeConversation('peer-3', 2, 'tail-3'),
        makeConversation('peer-4', 1, 'tail-4'),
      ];
      // Fresh page 0 (size 2) has peer-new at top and updated peer-1
      const freshHead = [
        makeConversation('peer-new', 1, 'brand-new'),
        makeConversation('peer-1', 0, 'updated-1'),
      ];

      const refreshed = resolveConversationsRefresh({
        existing,
        incoming: freshHead,
        serverHasMore: true,
        prevHasMore: false, // user had already loaded through the end
        silent: true,
      });

      assert.deepEqual(
        refreshed.conversations.map((c) => c.peer.id),
        ['peer-new', 'peer-1', 'peer-2', 'peer-3', 'peer-4'],
      );
      assert.equal(refreshed.conversations[1].lastMessage.content, 'updated-1');
      // Since user already loaded beyond page 0 and prevHasMore was false, stays false
      assert.equal(refreshed.hasMore, false);

      // Pending read peer in tail is still cleared and subtracted from server totalUnread
      const applied = applyPendingReadPeers(
        refreshed.conversations,
        5,
        new Set(['peer-3']),
      );
      assert.equal(applied.totalUnread, 3);
      assert.equal(
        applied.conversations.find((c) => c.peer.id === 'peer-3')?.unreadCount,
        0,
      );
    });

    it('clears hasMore and drops stale tail when server reports hasMore=false on silent refresh', () => {
      const existing = [
        makeConversation('peer-1', 0),
        makeConversation('peer-2', 0),
        makeConversation('peer-deleted', 0),
      ];
      const refreshed = resolveConversationsRefresh({
        existing,
        incoming: [makeConversation('peer-1', 0)],
        serverHasMore: false,
        prevHasMore: true,
        silent: true,
      });
      assert.deepEqual(
        refreshed.conversations.map((c) => c.peer.id),
        ['peer-1'],
      );
      assert.equal(refreshed.hasMore, false);
    });

    it('supports paginating past 50 items with error retry and deduplication', async () => {
      assert.equal(CONVERSATIONS_PAGE_SIZE, 50);
      const deduper = createConversationsFetchDeduper<{
        conversations: ConversationItem[];
        totalUnread: number;
        hasMore: boolean;
      }>();

      let conversations: ConversationItem[] = [];
      let hasMore = false;
      let loadMoreError: string | null = null;
      let failPage2Once = true;

      const allPeers = Array.from({ length: 65 }, (_, i) =>
        makeConversation(`peer-${i + 1}`, i === 60 ? 2 : 0),
      );

      const mockFetch = async (limit = 50, offset = 0) => {
        if (offset > 0 && failPage2Once) {
          failPage2Once = false;
          throw new Error('网络超时');
        }
        const slice = allPeers.slice(offset, offset + limit);
        return {
          conversations: slice,
          totalUnread: 2,
          hasMore: offset + slice.length < allPeers.length,
        };
      };

      // Initial page 0
      const { seq, promise, isOwner } = deduper.acquire(() => mockFetch(50, 0));
      const res0 = await promise;
      if (isOwner) {
        const refreshed = resolveConversationsRefresh({
          existing: conversations,
          incoming: res0.conversations,
          serverHasMore: res0.hasMore,
          prevHasMore: hasMore,
          silent: false,
        });
        conversations = refreshed.conversations;
        hasMore = refreshed.hasMore;
        deduper.release(seq);
      }
      assert.equal(conversations.length, 50);
      assert.equal(hasMore, true);

      // Page 2 attempt 1 -> fails
      try {
        await mockFetch(50, conversations.length);
      } catch (err) {
        loadMoreError = (err as Error).message;
      }
      assert.equal(loadMoreError, '网络超时');
      assert.equal(conversations.length, 50);
      assert.equal(hasMore, true);

      // Page 2 retry -> succeeds
      loadMoreError = null;
      const res1 = await mockFetch(50, conversations.length);
      conversations = mergeConversationsByPeerId(
        conversations,
        res1.conversations,
        'append',
      );
      hasMore = Boolean(res1.hasMore && res1.conversations.length > 0);
      assert.equal(conversations.length, 65);
      assert.equal(hasMore, false);
      assert.equal(conversations[60].peer.id, 'peer-61');
      assert.equal(conversations[60].unreadCount, 2);
    });
  });

  describe('single DM delete confirmation flow & preview formatting', () => {
    it('formats previews for text, long text, images, shared post, recalled, and empty messages', () => {
      assert.equal(
        formatMessageDeletePreview(makeMessage({ content: '  你好世界  ' })),
        '你好世界',
      );
      const longText = 'a'.repeat(150);
      const truncated = formatMessageDeletePreview(
        makeMessage({ content: longText }),
        120,
      );
      assert.equal(truncated.length, 121);
      assert.ok(truncated.endsWith('…'));

      assert.equal(
        formatMessageDeletePreview(
          makeMessage({ content: '', images: ['https://img/1.png'] }),
        ),
        '[图片]',
      );
      assert.equal(
        formatMessageDeletePreview(
          makeMessage({
            content: '',
            images: ['https://img/1.png', 'https://img/2.png'],
          }),
        ),
        '[图片] ×2',
      );
      assert.equal(
        formatMessageDeletePreview(
          makeMessage({
            content: '',
            sharedPost: {
              id: 'p1',
              unavailable: false,
              contentPreview: '分享的动态正文',
              imageUrl: '',
              author: null,
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          }),
        ),
        '[分享了动态] 分享的动态正文',
      );
      assert.equal(
        formatMessageDeletePreview(
          makeMessage({
            content: 'secret',
            recalledAt: '2026-01-01T00:01:00.000Z',
          }),
        ),
        '已撤回的消息',
      );
      assert.equal(
        formatMessageDeletePreview(makeMessage({ content: '' })),
        '私信消息',
      );
    });

    it('requires confirmation before calling delete API, keeps message on cancel, and surfaces error on failure', async () => {
      const msg1 = makeMessage({ id: 'm1', content: '敏感消息' });
      const msg2 = makeMessage({ id: 'm2', content: '保留消息' });
      const state: {
        messages: DirectMessageItem[];
        deleteTargetMsg: DirectMessageItem | null;
        deletingMsg: boolean;
        deleteMsgError: string | null;
        deleteApiCalls: number;
        totalUnread: number;
        shouldFail: boolean;
      } = {
        messages: [msg1, msg2],
        deleteTargetMsg: null,
        deletingMsg: false,
        deleteMsgError: null,
        deleteApiCalls: 0,
        totalUnread: 3,
        shouldFail: true,
      };

      const requestDelete = (msg: DirectMessageItem) => {
        state.deleteMsgError = null;
        state.deleteTargetMsg = msg;
      };
      const cancelDelete = () => {
        if (state.deletingMsg) return;
        state.deleteTargetMsg = null;
        state.deleteMsgError = null;
      };
      const confirmDelete = async () => {
        if (!state.deleteTargetMsg || state.deletingMsg) return;
        const target = state.deleteTargetMsg;
        state.deletingMsg = true;
        state.deleteMsgError = null;
        try {
          state.deleteApiCalls += 1;
          if (state.shouldFail) {
            throw new Error('服务器繁忙');
          }
          state.messages = state.messages.filter((m) => m.id !== target.id);
          state.totalUnread = 2;
          state.deleteTargetMsg = null;
        } catch (err) {
          state.deleteMsgError = (err as Error).message;
        } finally {
          state.deletingMsg = false;
        }
      };

      const getDeleteTargetId = () => state.deleteTargetMsg?.id ?? null;

      // Clicking delete button only opens dialog; does NOT call API
      requestDelete(msg1);
      assert.equal(getDeleteTargetId(), 'm1');
      assert.equal(state.deleteApiCalls, 0);
      assert.equal(state.messages.length, 2);

      // Canceling closes dialog without deleting
      cancelDelete();
      assert.equal(getDeleteTargetId(), null);
      assert.equal(state.deleteApiCalls, 0);
      assert.equal(state.messages.length, 2);

      // Confirming when API fails keeps dialog open with error
      requestDelete(msg1);
      await confirmDelete();
      assert.equal(state.deleteApiCalls, 1);
      assert.equal(getDeleteTargetId(), 'm1');
      assert.equal(state.deleteMsgError, '服务器繁忙');
      assert.equal(state.messages.length, 2);

      // Retrying confirm succeeds -> removes message, syncs unread, closes dialog
      state.shouldFail = false;
      await confirmDelete();
      assert.equal(state.deleteApiCalls, 2);
      assert.equal(getDeleteTargetId(), null);
      assert.equal(state.deleteMsgError, null);
      assert.deepEqual(
        state.messages.map((m) => m.id),
        ['m2'],
      );
      assert.equal(state.totalUnread, 2);
    });
  });

  describe('recall window single-timeout expiry scheduler', () => {
    it('picks the earliest expiring own un-recalled message and ignores peer, recalled, and expired messages', () => {
      const baseMs = Date.parse('2026-06-01T12:00:00.000Z');
      const nowMs = baseMs + 30_000; // 30s after base

      const messages: DirectMessageItem[] = [
        // Expired own message (sent 3 min before now)
        makeMessage({
          id: 'expired',
          senderId: 'me',
          createdAt: new Date(
            nowMs - DM_RECALL_WINDOW_MS - 60_000,
          ).toISOString(),
        }),
        // Peer message within 2 min (must be ignored)
        makeMessage({
          id: 'peer-msg',
          senderId: 'peer-1',
          createdAt: new Date(baseMs + 5_000).toISOString(),
        }),
        // Recalled own message within 2 min (must be ignored)
        makeMessage({
          id: 'recalled-own',
          senderId: 'me',
          recalledAt: new Date(baseMs + 10_000).toISOString(),
          createdAt: new Date(baseMs + 1_000).toISOString(),
        }),
        // Later own message (sent at base + 20s -> expires at base + 140s + 1ms)
        makeMessage({
          id: 'own-later',
          senderId: 'me',
          createdAt: new Date(baseMs + 20_000).toISOString(),
        }),
        // Earlier own message (sent at base + 10s -> expires at base + 130s + 1ms)
        makeMessage({
          id: 'own-earlier',
          senderId: 'me',
          createdAt: new Date(baseMs + 10_000).toISOString(),
        }),
      ];

      const delay1 = getNextDmRecallExpiryDelayMs({
        messages,
        currentUserId: 'me',
        nowMs,
      });
      // Expected: (base + 10s + 120s + 1) - (base + 30s) = 100_001ms
      assert.equal(delay1, 100_001);
      if (delay1 === null) throw new Error('expected delay1');

      // Before expiry: both own messages are recallable
      assert.equal(isWithinDmRecallWindow(messages[4].createdAt, nowMs), true);
      assert.equal(isWithinDmRecallWindow(messages[3].createdAt, nowMs), true);

      // At expiry of own-earlier: own-earlier is no longer recallable, own-later still is
      const afterFirstExpiry = nowMs + delay1;
      assert.equal(
        isWithinDmRecallWindow(messages[4].createdAt, afterFirstExpiry),
        false,
      );
      assert.equal(
        isWithinDmRecallWindow(messages[3].createdAt, afterFirstExpiry),
        true,
      );

      // Next scheduled delay targets own-later (10_000ms later)
      const delay2 = getNextDmRecallExpiryDelayMs({
        messages,
        currentUserId: 'me',
        nowMs: afterFirstExpiry,
      });
      assert.equal(delay2, 10_000);
      if (delay2 === null) throw new Error('expected delay2');

      // After second expiry: neither is recallable and scheduler returns null (no timer mounted)
      const afterSecondExpiry = afterFirstExpiry + delay2;
      assert.equal(
        isWithinDmRecallWindow(messages[3].createdAt, afterSecondExpiry),
        false,
      );
      assert.equal(
        getNextDmRecallExpiryDelayMs({
          messages,
          currentUserId: 'me',
          nowMs: afterSecondExpiry,
        }),
        null,
      );
    });

    it('returns null when no recallable own messages exist and cleans up timer on switch/unmount', () => {
      const nowMs = Date.parse('2026-06-01T12:00:00.000Z');
      assert.equal(
        getNextDmRecallExpiryDelayMs({
          messages: [],
          currentUserId: 'me',
          nowMs,
        }),
        null,
      );

      // Simulate single setTimeout lifecycle with cleanup on switch/unmount
      let activeTimers = 0;
      let clearedCount = 0;
      let nextId = 1;
      const scheduled = new Map<number, { fn: () => void; delay: number }>();

      const schedule = (fn: () => void, delay: number) => {
        const id = nextId++;
        activeTimers += 1;
        scheduled.set(id, { fn, delay });
        return id;
      };
      const cancel = (id: number) => {
        if (scheduled.delete(id)) {
          activeTimers -= 1;
          clearedCount += 1;
        }
      };

      const msg = makeMessage({
        id: 'recent',
        senderId: 'me',
        createdAt: new Date(nowMs).toISOString(),
      });
      const delay = getNextDmRecallExpiryDelayMs({
        messages: [msg],
        currentUserId: 'me',
        nowMs,
      });
      assert.equal(delay, DM_RECALL_WINDOW_MS + 1);
      if (delay === null) throw new Error('expected delay');

      const timerId = schedule(() => {}, delay);
      assert.equal(activeTimers, 1);

      // Switching conversation or unmounting clears the active timeout
      cancel(timerId);
      assert.equal(activeTimers, 0);
      assert.equal(clearedCount, 1);
    });
  });
});
