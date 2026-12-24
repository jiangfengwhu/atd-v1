import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ConversationItem, DmPolicy } from '../client/src/lib/api';
import {
  applyPendingReadPeers,
  createConversationsFetchDeduper,
  executeUnblockAndRefreshThread,
  markConversationReadLocally,
  shouldFetchDmPrivacy,
  shouldMarkThreadRead,
  shouldRefreshConversationsAfterThreadLoad,
} from '../client/src/lib/dm-state';

function makeConversation(
  peerId: string,
  unreadCount: number,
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
      content: `hello from ${peerId}`,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    unreadCount,
  };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Lightweight harness exercising the exact deduper, local unread calculation,
 * and lazy privacy fetch helpers used by MessagesView.
 */
function createMessagesViewHarness(options: {
  currentUserId: string;
  initialDmPolicy?: DmPolicy;
  listConversations: () => Promise<{
    conversations: ConversationItem[];
    totalUnread: number;
  }>;
  getMessagesWith: (
    peerId: string,
  ) => Promise<{ messages: Array<{ id: string }> }>;
  getDmPrivacy: () => Promise<{ dmPolicy: DmPolicy }>;
}) {
  const deduper = createConversationsFetchDeduper<{
    conversations: ConversationItem[];
    totalUnread: number;
  }>();
  let currentUserId = options.currentUserId;
  let conversations: ConversationItem[] = [];
  let dmPolicy: DmPolicy = options.initialDmPolicy ?? 'everyone';
  let privacyOpen = false;
  let privacyFetchedForUser: string | null = null;
  const unreadUpdates: number[] = [];

  const loadConversations = async () => {
    const { seq, promise, isOwner } = deduper.acquire(() =>
      options.listConversations(),
    );
    try {
      const res = await promise;
      if (!deduper.isCurrentSeq(seq)) return;
      if (isOwner) {
        const pendingReadPeers = deduper.consumePendingReadPeers();
        const applied = applyPendingReadPeers(
          res.conversations,
          res.totalUnread,
          pendingReadPeers,
        );
        conversations = applied.conversations;
        unreadUpdates.push(applied.totalUnread);
      }
    } finally {
      if (isOwner) {
        deduper.release(seq);
      }
    }
  };

  const loadThread = async (peerId: string) => {
    const res = await options.getMessagesWith(peerId);
    deduper.markPeerReadWhileInFlight(peerId);
    const localRead = markConversationReadLocally(conversations, peerId);
    if (localRead.found) {
      if (localRead.unreadCleared) {
        conversations = localRead.conversations;
      }
      unreadUpdates.push(localRead.totalUnread);
    } else if (
      shouldRefreshConversationsAfterThreadLoad({
        foundInConversations: localRead.found,
        messagesCount: res.messages.length,
        hasInFlightConversations: deduper.isInFlight(),
      })
    ) {
      await loadConversations();
    }
  };

  const setPrivacyOpen = async (open: boolean) => {
    privacyOpen = open;
    if (
      shouldFetchDmPrivacy({
        privacyOpen,
        currentUserId,
        fetchedForUserId: privacyFetchedForUser,
      })
    ) {
      const res = await options.getDmPrivacy();
      dmPolicy = res.dmPolicy;
      privacyFetchedForUser = currentUserId;
    }
  };

  const switchUser = (nextUserId: string, nextInitialPolicy?: DmPolicy) => {
    currentUserId = nextUserId;
    dmPolicy = nextInitialPolicy ?? 'everyone';
    privacyFetchedForUser = null;
    privacyOpen = false;
  };

  return {
    loadConversations,
    loadThread,
    setPrivacyOpen,
    switchUser,
    getConversations: () => conversations,
    getDmPolicy: () => dmPolicy,
    getUnreadUpdates: () => unreadUpdates,
  };
}

describe('DM conversation fetch deduplication & lazy privacy loading', () => {
  it('scenario 1 & 2: switching to read or unread conversation updates unread locally without refetching listConversations or getDmPrivacy', async () => {
    let listCalls = 0;
    let privacyCalls = 0;
    let threadCalls = 0;

    const harness = createMessagesViewHarness({
      currentUserId: 'me',
      initialDmPolicy: 'everyone',
      listConversations: async () => {
        listCalls += 1;
        return {
          conversations: [
            makeConversation('peer-read', 0),
            makeConversation('peer-unread', 3),
            makeConversation('peer-other', 2),
          ],
          totalUnread: 5,
        };
      },
      getMessagesWith: async () => {
        threadCalls += 1;
        return { messages: [{ id: 'm1' }] };
      },
      getDmPrivacy: async () => {
        privacyCalls += 1;
        return { dmPolicy: 'following' };
      },
    });

    // Initial mount loads conversation list once, does not fetch privacy
    await harness.loadConversations();
    assert.equal(listCalls, 1);
    assert.equal(privacyCalls, 0);
    assert.deepEqual(harness.getUnreadUpdates(), [5]);

    // Scenario 1: switch to already-read conversation
    await harness.loadThread('peer-read');
    assert.equal(threadCalls, 1);
    assert.equal(listCalls, 1);
    assert.equal(privacyCalls, 0);
    assert.deepEqual(harness.getUnreadUpdates(), [5, 5]);

    // Scenario 2: switch to unread conversation -> locally decrements unread from 5 -> 2
    await harness.loadThread('peer-unread');
    assert.equal(threadCalls, 2);
    assert.equal(listCalls, 1);
    assert.equal(privacyCalls, 0);
    assert.deepEqual(harness.getUnreadUpdates(), [5, 5, 2]);
    assert.equal(
      harness.getConversations().find((c) => c.peer.id === 'peer-unread')
        ?.unreadCount,
      0,
    );
    assert.equal(
      harness.getConversations().find((c) => c.peer.id === 'peer-other')
        ?.unreadCount,
      2,
    );
  });

  it('scenario 3: mounting with initialPeerId only calls listConversations once regardless of response order', async () => {
    // Sub-case A: thread resolves BEFORE listConversations resolves (in-flight race)
    let listCalls = 0;
    let privacyCalls = 0;
    const listDeferred = createDeferred<{
      conversations: ConversationItem[];
      totalUnread: number;
    }>();

    const harness = createMessagesViewHarness({
      currentUserId: 'me',
      listConversations: async () => {
        listCalls += 1;
        return listDeferred.promise;
      },
      getMessagesWith: async () => ({ messages: [{ id: 'm1' }] }),
      getDmPrivacy: async () => {
        privacyCalls += 1;
        return { dmPolicy: 'everyone' };
      },
    });

    const listPromise = harness.loadConversations();
    const threadPromise = harness.loadThread('peer-initial');

    // Thread finishes while list is still in flight
    await threadPromise;
    assert.equal(listCalls, 1);
    assert.equal(privacyCalls, 0);
    assert.deepEqual(harness.getUnreadUpdates(), []);

    // List now resolves with stale unreadCount=2 for peer-initial
    listDeferred.resolve({
      conversations: [
        makeConversation('peer-initial', 2),
        makeConversation('peer-other', 1),
      ],
      totalUnread: 3,
    });
    await listPromise;

    // Pending read peer was applied -> totalUnread is 1, listConversations still called only once
    assert.equal(listCalls, 1);
    assert.equal(privacyCalls, 0);
    assert.deepEqual(harness.getUnreadUpdates(), [1]);
    assert.equal(
      harness.getConversations().find((c) => c.peer.id === 'peer-initial')
        ?.unreadCount,
      0,
    );

    // Sub-case B: opening a brand-new peer missing from loaded conversations with non-empty messages
    await harness.loadThread('peer-brand-new');
    assert.equal(listCalls, 2);
  });

  it('scenario 4: WebSocket reconnect triggers exactly one listConversations and one getMessagesWith', async () => {
    let listCalls = 0;
    let threadCalls = 0;
    let privacyCalls = 0;

    const harness = createMessagesViewHarness({
      currentUserId: 'me',
      listConversations: async () => {
        listCalls += 1;
        return {
          conversations: [
            makeConversation('peer-active', 1),
            makeConversation('peer-other', 2),
          ],
          totalUnread: 3,
        };
      },
      getMessagesWith: async () => {
        threadCalls += 1;
        return { messages: [{ id: 'm1' }, { id: 'm2' }] };
      },
      getDmPrivacy: async () => {
        privacyCalls += 1;
        return { dmPolicy: 'everyone' };
      },
    });

    // Simulate WS connected with reconnected=true
    await Promise.all([
      harness.loadConversations(),
      harness.loadThread('peer-active'),
    ]);

    assert.equal(listCalls, 1);
    assert.equal(threadCalls, 1);
    assert.equal(privacyCalls, 0);
    assert.equal(
      harness.getConversations().find((c) => c.peer.id === 'peer-active')
        ?.unreadCount,
      0,
    );
    assert.equal(harness.getUnreadUpdates().at(-1), 2);
  });

  it('scenario 5: getDmPrivacy is deferred until privacy menu opens, cached per user, and reset on account switch', async () => {
    let privacyCalls = 0;
    let serverPolicy: DmPolicy = 'following';

    const harness = createMessagesViewHarness({
      currentUserId: 'user-1',
      initialDmPolicy: undefined,
      listConversations: async () => ({ conversations: [], totalUnread: 0 }),
      getMessagesWith: async () => ({ messages: [] }),
      getDmPrivacy: async () => {
        privacyCalls += 1;
        return { dmPolicy: serverPolicy };
      },
    });

    // Mount: no privacy fetch, falls back to 'everyone'
    assert.equal(privacyCalls, 0);
    assert.equal(harness.getDmPolicy(), 'everyone');

    // First open: fetches server policy once
    await harness.setPrivacyOpen(true);
    assert.equal(privacyCalls, 1);
    assert.equal(harness.getDmPolicy(), 'following');

    // Close and reopen for same user: does not refetch
    await harness.setPrivacyOpen(false);
    await harness.setPrivacyOpen(true);
    assert.equal(privacyCalls, 1);

    // Switch user: resets local policy from prop and fetches on next open
    serverPolicy = 'none';
    harness.switchUser('user-2', 'everyone');
    assert.equal(harness.getDmPolicy(), 'everyone');
    assert.equal(privacyCalls, 1);

    await harness.setPrivacyOpen(true);
    assert.equal(privacyCalls, 2);
    assert.equal(harness.getDmPolicy(), 'none');
  });

  it('deduplicates concurrent listConversations during unblock safetySync + executeUnblockAndRefreshThread', async () => {
    let listCalls = 0;
    let threadCalls = 0;
    const listDeferred = createDeferred<{
      conversations: ConversationItem[];
      totalUnread: number;
    }>();

    const harness = createMessagesViewHarness({
      currentUserId: 'me',
      listConversations: async () => {
        listCalls += 1;
        return listDeferred.promise;
      },
      getMessagesWith: async () => {
        threadCalls += 1;
        return { messages: [{ id: 'm1' }] };
      },
      getDmPrivacy: async () => ({ dmPolicy: 'everyone' }),
    });

    const unblockPromise = executeUnblockAndRefreshThread({
      peerId: 'peer-blocked',
      unblockUser: async () => {
        // Simulates emitSafetySync -> useSafetySync calling loadConversations(true)
        void harness.loadConversations();
      },
      isStillViewingPeer: () => true,
      loadThread: async (peerId) => harness.loadThread(peerId),
      loadConversations: async () => harness.loadConversations(),
    });

    listDeferred.resolve({
      conversations: [makeConversation('peer-blocked', 0)],
      totalUnread: 0,
    });
    await unblockPromise;

    assert.equal(listCalls, 1);
    assert.equal(threadCalls, 1);
  });

  it('shouldMarkThreadRead only triggers POST /read when unread incoming messages exist and the user is actively viewing the thread', () => {
    const unreadIncoming = [{ receiverId: 'me', isRead: false }];
    const readIncoming = [{ receiverId: 'me', isRead: true }];
    const unreadOutgoing = [{ receiverId: 'peer-1', isRead: false }];

    // Active view with unread incoming message -> true
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'peer-1',
        activePeerId: 'peer-1',
        currentUserId: 'me',
        messages: unreadIncoming,
        conversations: [],
        silent: false,
        isDocumentVisible: true,
      }),
      true,
    );

    // Active view with unread count in conversations even if latest page has no unread -> true
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'peer-1',
        activePeerId: 'peer-1',
        currentUserId: 'me',
        messages: readIncoming,
        conversations: [makeConversation('peer-1', 2)],
        silent: false,
        isDocumentVisible: true,
      }),
      true,
    );

    // Already-read thread with no unread incoming -> false (avoids unnecessary POST /read)
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'peer-1',
        activePeerId: 'peer-1',
        currentUserId: 'me',
        messages: [...readIncoming, ...unreadOutgoing],
        conversations: [makeConversation('peer-1', 0)],
        silent: false,
        isDocumentVisible: true,
      }),
      false,
    );

    // Silent background refresh when document is hidden -> false
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'peer-1',
        activePeerId: 'peer-1',
        currentUserId: 'me',
        messages: unreadIncoming,
        conversations: [makeConversation('peer-1', 1)],
        silent: true,
        isDocumentVisible: false,
      }),
      false,
    );

    // Silent refresh while actively viewing visible tab -> true
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'peer-1',
        activePeerId: 'peer-1',
        currentUserId: 'me',
        messages: unreadIncoming,
        conversations: [makeConversation('peer-1', 1)],
        silent: true,
        isDocumentVisible: true,
      }),
      true,
    );

    // User switched to another peer -> false
    assert.equal(
      shouldMarkThreadRead({
        peerId: 'peer-1',
        activePeerId: 'peer-2',
        currentUserId: 'me',
        messages: unreadIncoming,
        conversations: [makeConversation('peer-1', 1)],
        silent: false,
        isDocumentVisible: true,
      }),
      false,
    );
  });
});
