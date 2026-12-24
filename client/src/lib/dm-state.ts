import type {
  ConversationItem,
  DirectMessageItem,
  PublicUserProfile,
} from '@/lib/api';

export const NEAR_BOTTOM_THRESHOLD_PX = 120;
export const DEFAULT_DM_BLOCKED_REASON = '对方暂不接收私信';

export function shouldMarkThreadRead(params: {
  peerId: string;
  activePeerId: string | null;
  currentUserId: string;
  messages: readonly Pick<DirectMessageItem, 'receiverId' | 'isRead'>[];
  conversations: readonly Pick<ConversationItem, 'peer' | 'unreadCount'>[];
  silent: boolean;
  isDocumentVisible?: boolean;
}): boolean {
  if (params.activePeerId !== params.peerId) {
    return false;
  }
  if (params.silent && params.isDocumentVisible === false) {
    return false;
  }
  const hasUnreadMessage = params.messages.some(
    (m) => m.receiverId === params.currentUserId && !m.isRead,
  );
  if (hasUnreadMessage) {
    return true;
  }
  const conversation = params.conversations.find(
    (c) => c.peer.id === params.peerId,
  );
  return (conversation?.unreadCount ?? 0) > 0;
}

export interface LocalReadResult {
  conversations: ConversationItem[];
  found: boolean;
  unreadCleared: boolean;
  totalUnread: number;
}

export function computeTotalUnread(
  conversations: readonly Pick<ConversationItem, 'unreadCount'>[],
): number {
  let total = 0;
  for (const conv of conversations) {
    if (conv.unreadCount > 0) {
      total += conv.unreadCount;
    }
  }
  return total;
}

export function markConversationReadLocally(
  conversations: ConversationItem[],
  peerId: string,
): LocalReadResult {
  const index = conversations.findIndex((conv) => conv.peer.id === peerId);
  if (index === -1) {
    return {
      conversations,
      found: false,
      unreadCleared: false,
      totalUnread: computeTotalUnread(conversations),
    };
  }

  const target = conversations[index];
  if (target.unreadCount === 0) {
    return {
      conversations,
      found: true,
      unreadCleared: false,
      totalUnread: computeTotalUnread(conversations),
    };
  }

  const nextConversations = conversations.map((conv) =>
    conv.peer.id === peerId ? { ...conv, unreadCount: 0 } : conv,
  );
  return {
    conversations: nextConversations,
    found: true,
    unreadCleared: true,
    totalUnread: computeTotalUnread(nextConversations),
  };
}

export function applyPendingReadPeers(
  conversations: ConversationItem[],
  serverTotalUnread: number,
  readPeerIds: ReadonlySet<string>,
): {
  conversations: ConversationItem[];
  totalUnread: number;
} {
  if (readPeerIds.size === 0) {
    return {
      conversations,
      totalUnread: serverTotalUnread,
    };
  }

  let clearedUnread = 0;
  let changed = false;
  const nextConversations = conversations.map((conv) => {
    if (readPeerIds.has(conv.peer.id) && conv.unreadCount > 0) {
      clearedUnread += conv.unreadCount;
      changed = true;
      return { ...conv, unreadCount: 0 };
    }
    return conv;
  });

  return {
    conversations: changed ? nextConversations : conversations,
    totalUnread: Math.max(0, serverTotalUnread - clearedUnread),
  };
}

export function shouldRefreshConversationsAfterThreadLoad(params: {
  foundInConversations: boolean;
  messagesCount: number;
  hasInFlightConversations: boolean;
}): boolean {
  return (
    !params.foundInConversations &&
    params.messagesCount > 0 &&
    !params.hasInFlightConversations
  );
}

export function shouldFetchDmPrivacy(params: {
  privacyOpen: boolean;
  currentUserId: string;
  fetchedForUserId: string | null;
}): boolean {
  return params.privacyOpen && params.fetchedForUserId !== params.currentUserId;
}

export interface ConversationsFetchEntry<T> {
  seq: number;
  promise: Promise<T>;
  isOwner: boolean;
}

export interface ConversationsFetchDeduper<T> {
  acquire: (fetcher: () => Promise<T>) => ConversationsFetchEntry<T>;
  release: (seq: number) => void;
  isCurrentSeq: (seq: number) => boolean;
  isInFlight: () => boolean;
  markPeerReadWhileInFlight: (peerId: string) => void;
  consumePendingReadPeers: () => Set<string>;
  invalidate: () => void;
}

export function createConversationsFetchDeduper<
  T,
>(): ConversationsFetchDeduper<T> {
  let currentSeq = 0;
  let inFlight: { seq: number; promise: Promise<T> } | null = null;
  let pendingReadPeers = new Set<string>();

  return {
    acquire(fetcher) {
      if (inFlight) {
        return {
          seq: inFlight.seq,
          promise: inFlight.promise,
          isOwner: false,
        };
      }
      const seq = ++currentSeq;
      pendingReadPeers = new Set<string>();
      const promise = fetcher();
      inFlight = { seq, promise };
      return {
        seq,
        promise,
        isOwner: true,
      };
    },
    release(seq) {
      if (inFlight?.seq === seq) {
        inFlight = null;
      }
    },
    isCurrentSeq(seq) {
      return seq === currentSeq;
    },
    isInFlight() {
      return inFlight !== null;
    },
    markPeerReadWhileInFlight(peerId) {
      if (inFlight !== null) {
        pendingReadPeers.add(peerId);
      }
    },
    consumePendingReadPeers() {
      const snapshot = pendingReadPeers;
      pendingReadPeers = new Set<string>();
      return snapshot;
    },
    invalidate() {
      currentSeq += 1;
      inFlight = null;
      pendingReadPeers = new Set<string>();
    },
  };
}

export interface ScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

export function isScrollNearBottom(
  metrics: ScrollMetrics | null,
  threshold = NEAR_BOTTOM_THRESHOLD_PX,
): boolean {
  if (!metrics) return true;
  return (
    metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight < threshold
  );
}

export function resolveIncomingMessagesScrollState(params: {
  hasOwnNewMessage: boolean;
  incomingCount: number;
  metrics: ScrollMetrics | null;
  currentPendingCount: number;
  threshold?: number;
}): {
  scrollAction: 'bottom-smooth' | 'none';
  pendingNewMessagesCount: number;
} {
  const {
    hasOwnNewMessage,
    incomingCount,
    metrics,
    currentPendingCount,
    threshold = NEAR_BOTTOM_THRESHOLD_PX,
  } = params;

  if (hasOwnNewMessage || isScrollNearBottom(metrics, threshold)) {
    return {
      scrollAction: 'bottom-smooth',
      pendingNewMessagesCount: 0,
    };
  }

  return {
    scrollAction: 'none',
    pendingNewMessagesCount:
      incomingCount > 0
        ? currentPendingCount + incomingCount
        : currentPendingCount,
  };
}

export function shouldInsertSyntheticConversation(params: {
  hasActivePeer: boolean;
  existsInConversations: boolean;
  messagesCount: number;
  canMessagePeer: boolean;
}): boolean {
  return (
    params.hasActivePeer &&
    !params.existsInConversations &&
    (params.messagesCount > 0 || params.canMessagePeer)
  );
}

export function getProfileDmActionState(
  profile: Pick<
    PublicUserProfile,
    | 'isSelf'
    | 'isBlockedByMe'
    | 'hasBlockedMe'
    | 'canMessage'
    | 'dmBlockedReason'
  >,
): {
  disabled: boolean;
  showPolicyReason: boolean;
  policyReasonText: string;
} {
  const isBlocked =
    Boolean(profile.isBlockedByMe) || Boolean(profile.hasBlockedMe);
  const isPolicyBlocked =
    !profile.isSelf && !isBlocked && profile.canMessage === false;
  return {
    disabled: isBlocked || profile.canMessage === false,
    showPolicyReason: isPolicyBlocked,
    policyReasonText: profile.dmBlockedReason || DEFAULT_DM_BLOCKED_REASON,
  };
}

export async function executeUnblockAndRefreshThread(params: {
  peerId: string;
  unblockUser: (peerId: string) => Promise<unknown>;
  isStillViewingPeer: (peerId: string) => boolean;
  loadThread: (peerId: string, silent: boolean) => Promise<void>;
  loadConversations: (silent: boolean) => Promise<void>;
}): Promise<void> {
  await params.unblockUser(params.peerId);
  if (params.isStillViewingPeer(params.peerId)) {
    await Promise.all([
      params.loadThread(params.peerId, true),
      params.loadConversations(true),
    ]);
  } else {
    await params.loadConversations(true);
  }
}

export async function executeUnblockAndRefreshProfile(params: {
  userId: string;
  unblockUser: (userId: string) => Promise<unknown>;
  fetchUserProfile: (userId: string) => Promise<{ user: PublicUserProfile }>;
  isStillViewingUser: (userId: string) => boolean;
  onProfileRefreshed: (user: PublicUserProfile) => void;
}): Promise<void> {
  await params.unblockUser(params.userId);
  const refreshed = await params.fetchUserProfile(params.userId);
  if (params.isStillViewingUser(params.userId)) {
    params.onProfileRefreshed(refreshed.user);
  }
}
