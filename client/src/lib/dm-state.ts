import {
  DM_RECALL_WINDOW_MS,
  type DmConversationBox,
  type DmReplyToSummary,
  type DmRequestStatus,
  truncateDmReplyPreview,
} from '@shared/dm';
import type {
  ConversationItem,
  DirectMessageItem,
  PublicUserProfile,
} from '@/lib/api';

export const NEAR_BOTTOM_THRESHOLD_PX = 120;
export const DEFAULT_DM_BLOCKED_REASON = '对方暂不接收私信';
export const CONVERSATIONS_PAGE_SIZE = 50;

export function shouldMarkThreadRead(params: {
  peerId: string;
  activePeerId: string | null;
  currentUserId: string;
  messages: readonly Pick<DirectMessageItem, 'receiverId' | 'isRead'>[];
  conversations: readonly Pick<
    ConversationItem,
    'peer' | 'unreadCount' | 'markedUnread'
  >[];
  silent: boolean;
  requestStatus?: DmRequestStatus;
  isDocumentVisible?: boolean;
  scrollMetrics?: ScrollMetrics | null;
  nearBottomThreshold?: number;
}): boolean {
  if (params.activePeerId !== params.peerId) {
    return false;
  }
  if (params.requestStatus && params.requestStatus !== 'accepted') {
    return false;
  }
  if (params.silent) {
    if (params.isDocumentVisible === false) {
      return false;
    }
    if (
      !isScrollNearBottom(
        params.scrollMetrics ?? null,
        params.nearBottomThreshold ?? NEAR_BOTTOM_THRESHOLD_PX,
      )
    ) {
      return false;
    }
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
  if ((conversation?.unreadCount ?? 0) > 0) {
    return true;
  }
  return !params.silent && Boolean(conversation?.markedUnread);
}

export function shouldMarkRealtimeDmRead(params: {
  isIncoming: boolean;
  isLoadedThread: boolean;
  requestStatus?: DmRequestStatus;
  isDocumentVisible?: boolean;
  scrollMetrics?: ScrollMetrics | null;
  threshold?: number;
}): boolean {
  if (!params.isIncoming || !params.isLoadedThread) {
    return false;
  }
  if (params.requestStatus && params.requestStatus !== 'accepted') {
    return false;
  }
  if (params.isDocumentVisible === false) {
    return false;
  }
  return isScrollNearBottom(
    params.scrollMetrics ?? null,
    params.threshold ?? NEAR_BOTTOM_THRESHOLD_PX,
  );
}

export function canReactToDmMessage(params: {
  recalledAt?: string | null;
  canMessagePeer: boolean;
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
  requestStatus: DmRequestStatus;
}): boolean {
  return (
    !params.recalledAt &&
    params.canMessagePeer &&
    !params.isBlockedByMe &&
    !params.hasBlockedMe &&
    params.requestStatus === 'accepted'
  );
}

export function getDmMuteFeedbackToast(muted: boolean): {
  message: string;
  variant: 'info' | 'success';
} {
  if (muted) {
    return {
      message: '已开启消息免打扰：新消息不再计入未读红点，也不再推送提醒',
      variant: 'info',
    };
  }
  return {
    message: '已取消消息免打扰：新消息将恢复未读红点与推送提醒',
    variant: 'success',
  };
}

export interface ApplyRealtimeDmToConversationsParams {
  conversations: readonly ConversationItem[];
  peerId: string;
  message: DirectMessageItem;
  sender?: ConversationItem['peer'] | null;
  isIncoming: boolean;
  shouldMarkRead: boolean;
  activeBox?: DmConversationBox;
  requestStatus?: DmRequestStatus;
  isMuted?: boolean;
}

export interface ApplyRealtimeDmToConversationsResult {
  conversations: ConversationItem[];
  foundPeer: boolean;
}

export function applyRealtimeDmToConversations(
  params: ApplyRealtimeDmToConversationsParams,
): ApplyRealtimeDmToConversationsResult {
  const {
    conversations,
    peerId,
    message,
    sender,
    isIncoming,
    shouldMarkRead,
    activeBox = 'inbox',
    requestStatus,
    isMuted,
  } = params;
  const resolvedStatus: DmRequestStatus = requestStatus ?? 'accepted';
  if (resolvedStatus === 'declined') {
    const filtered = conversations.filter((c) => c.peer.id !== peerId);
    return {
      conversations: filtered,
      foundPeer: filtered.length !== conversations.length,
    };
  }
  const belongsToActiveBox =
    activeBox === 'requests'
      ? resolvedStatus === 'request'
      : resolvedStatus === 'accepted';
  if (!belongsToActiveBox) {
    return {
      conversations: [...conversations],
      foundPeer: false,
    };
  }

  const lastMessage: ConversationItem['lastMessage'] = {
    id: message.id,
    senderId: message.senderId,
    content: message.content,
    imagesCount: message.images?.length ?? 0,
    sharedPostId: message.sharedPost?.id ?? null,
    recalledAt: message.recalledAt ?? null,
    createdAt: message.createdAt,
  };

  const idx = conversations.findIndex((c) => c.peer.id === peerId);
  if (idx === -1) {
    if (isIncoming && sender) {
      return {
        conversations: [
          {
            peer: sender,
            lastMessage,
            unreadCount: shouldMarkRead ? 0 : 1,
            requestStatus: resolvedStatus,
            muted: Boolean(isMuted),
          },
          ...conversations,
        ],
        foundPeer: true,
      };
    }
    return {
      conversations: [...conversations],
      foundPeer: false,
    };
  }

  const existing = conversations[idx];
  const isDuplicateMessage = existing.lastMessage.id === message.id;
  const shouldClearManualUnread = !isIncoming || shouldMarkRead;
  const updatedItem: ConversationItem = {
    ...existing,
    lastMessage,
    requestStatus: resolvedStatus,
    ...(isMuted !== undefined ? { muted: isMuted } : {}),
    ...(shouldClearManualUnread
      ? { markedUnread: false, markedUnreadAt: null }
      : {}),
    unreadCount: isIncoming
      ? shouldMarkRead
        ? 0
        : isDuplicateMessage
          ? existing.unreadCount
          : existing.unreadCount + 1
      : existing.unreadCount,
  };
  const rest = conversations.filter((c) => c.peer.id !== peerId);
  return {
    conversations: [updatedItem, ...rest],
    foundPeer: true,
  };
}

export interface LocalMessagesReadResult {
  messages: DirectMessageItem[];
  changed: boolean;
}

export function markPeerMessagesReadLocally(
  messages: DirectMessageItem[],
  peerId: string,
  currentUserId: string,
): LocalMessagesReadResult {
  let changed = false;
  const nextMessages = messages.map((msg) => {
    if (
      msg.senderId === peerId &&
      msg.receiverId === currentUserId &&
      !msg.isRead
    ) {
      changed = true;
      return { ...msg, isRead: true };
    }
    return msg;
  });

  return {
    messages: changed ? nextMessages : messages,
    changed,
  };
}

export interface LocalReadResult {
  conversations: ConversationItem[];
  found: boolean;
  unreadCleared: boolean;
  totalUnread: number;
}

export function computeTotalUnread(
  conversations: readonly Pick<
    ConversationItem,
    'unreadCount' | 'muted' | 'requestStatus' | 'markedUnread'
  >[],
): number {
  let total = 0;
  for (const conv of conversations) {
    if (conv.muted) continue;
    if (conv.requestStatus && conv.requestStatus !== 'accepted') continue;
    if (conv.unreadCount > 0) {
      total += conv.unreadCount;
    } else if (conv.markedUnread) {
      total += 1;
    }
  }
  return total;
}

export function markConversationReadLocally(
  conversations: ConversationItem[],
  peerId: string,
  options?: { removeIfUnreadOnly?: boolean },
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
  if (target.unreadCount === 0 && !target.markedUnread) {
    return {
      conversations,
      found: true,
      unreadCleared: false,
      totalUnread: computeTotalUnread(conversations),
    };
  }

  const nextConversations = options?.removeIfUnreadOnly
    ? conversations.filter((conv) => conv.peer.id !== peerId)
    : conversations.map((conv) =>
        conv.peer.id === peerId
          ? {
              ...conv,
              unreadCount: 0,
              markedUnread: false,
              markedUnreadAt: null,
            }
          : conv,
      );
  return {
    conversations: nextConversations,
    found: true,
    unreadCleared: true,
    totalUnread: computeTotalUnread(nextConversations),
  };
}

export function markConversationUnreadLocally(
  conversations: ConversationItem[],
  peerId: string,
  markedUnreadAt: string,
): {
  conversations: ConversationItem[];
  found: boolean;
  totalUnread: number;
} {
  const index = conversations.findIndex((conv) => conv.peer.id === peerId);
  if (index === -1) {
    return {
      conversations,
      found: false,
      totalUnread: computeTotalUnread(conversations),
    };
  }

  const nextConversations = conversations.map((conv) =>
    conv.peer.id === peerId
      ? { ...conv, markedUnread: true, markedUnreadAt }
      : conv,
  );
  return {
    conversations: nextConversations,
    found: true,
    totalUnread: computeTotalUnread(nextConversations),
  };
}

export function markAllConversationsReadLocally(
  conversations: ConversationItem[],
  options?: { unreadOnly?: boolean },
): ConversationItem[] {
  if (options?.unreadOnly) {
    return [];
  }
  let changed = false;
  const next = conversations.map((conv) => {
    if (conv.unreadCount > 0 || conv.markedUnread) {
      changed = true;
      return {
        ...conv,
        unreadCount: 0,
        markedUnread: false,
        markedUnreadAt: null,
      };
    }
    return conv;
  });
  return changed ? next : conversations;
}

export function applyPendingReadPeers(
  conversations: ConversationItem[],
  serverTotalUnread: number,
  readPeerIds: ReadonlySet<string>,
  options?: { unreadOnly?: boolean },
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
  const nextConversations: ConversationItem[] = [];
  for (const conv of conversations) {
    if (
      readPeerIds.has(conv.peer.id) &&
      (conv.unreadCount > 0 || conv.markedUnread)
    ) {
      if (
        !conv.muted &&
        (!conv.requestStatus || conv.requestStatus === 'accepted')
      ) {
        clearedUnread += conv.unreadCount > 0 ? conv.unreadCount : 1;
      }
      changed = true;
      if (!options?.unreadOnly) {
        nextConversations.push({
          ...conv,
          unreadCount: 0,
          markedUnread: false,
          markedUnreadAt: null,
        });
      }
    } else {
      nextConversations.push(conv);
    }
  }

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

export type DmPrivacyPopoverMode = 'loading' | 'error' | 'ready';

export function getDmPrivacyPopoverMode(params: {
  loading: boolean;
  loadError: string | null;
}): DmPrivacyPopoverMode {
  if (params.loading) return 'loading';
  if (params.loadError) return 'error';
  return 'ready';
}

export function canChangeConfirmDialogOpen(
  nextOpen: boolean,
  submitting: boolean,
): boolean {
  return nextOpen || !submitting;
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

export function mergeConversationsByPeerId(
  existing: readonly ConversationItem[],
  incoming: readonly ConversationItem[],
  mode: 'append' | 'refresh' = 'append',
): ConversationItem[] {
  if (mode === 'refresh') {
    const merged: ConversationItem[] = [];
    const seen = new Set<string>();
    for (const item of incoming) {
      if (seen.has(item.peer.id)) continue;
      seen.add(item.peer.id);
      merged.push(item);
    }
    for (const item of existing) {
      if (seen.has(item.peer.id)) continue;
      seen.add(item.peer.id);
      merged.push(item);
    }
    return merged;
  }

  const seen = new Set<string>();
  const merged: ConversationItem[] = [];
  for (const item of existing) {
    if (seen.has(item.peer.id)) continue;
    seen.add(item.peer.id);
    merged.push(item);
  }
  for (const item of incoming) {
    if (seen.has(item.peer.id)) continue;
    seen.add(item.peer.id);
    merged.push(item);
  }
  return merged;
}

export function resolveConversationsRefresh(params: {
  existing: readonly ConversationItem[];
  incoming: readonly ConversationItem[];
  serverHasMore: boolean;
  prevHasMore: boolean;
  silent: boolean;
}): {
  conversations: ConversationItem[];
  hasMore: boolean;
} {
  const serverHasMore = Boolean(
    params.serverHasMore && params.incoming.length > 0,
  );
  if (!params.silent || params.existing.length === 0 || !serverHasMore) {
    return {
      conversations: mergeConversationsByPeerId([], params.incoming, 'refresh'),
      hasMore: serverHasMore,
    };
  }

  const merged = mergeConversationsByPeerId(
    params.existing,
    params.incoming,
    'refresh',
  );
  const alreadyLoadedBeyondFirstPage =
    params.existing.length > params.incoming.length;
  return {
    conversations: merged,
    hasMore: alreadyLoadedBeyondFirstPage ? params.prevHasMore : true,
  };
}

export function formatMessageDeletePreview(
  msg: Pick<
    DirectMessageItem,
    'content' | 'images' | 'sharedPost' | 'recalledAt'
  >,
  maxLength = 120,
): string {
  if (msg.recalledAt) {
    return '已撤回的消息';
  }
  const trimmed = msg.content.trim();
  if (trimmed) {
    return trimmed.length > maxLength
      ? `${trimmed.slice(0, maxLength)}…`
      : trimmed;
  }
  if (Array.isArray(msg.images) && msg.images.length > 0) {
    return msg.images.length > 1 ? `[图片] ×${msg.images.length}` : '[图片]';
  }
  if (msg.sharedPost) {
    const preview = msg.sharedPost.contentPreview?.trim();
    if (preview) {
      const full = `[分享了动态] ${preview}`;
      return full.length > maxLength ? `${full.slice(0, maxLength)}…` : full;
    }
    return '[分享了动态]';
  }
  return '私信消息';
}

export function getNextDmRecallExpiryDelayMs(params: {
  messages: readonly Pick<
    DirectMessageItem,
    'senderId' | 'recalledAt' | 'createdAt'
  >[];
  currentUserId: string;
  nowMs?: number;
}): number | null {
  const nowMs = params.nowMs ?? Date.now();
  let minDelayMs: number | null = null;

  for (const msg of params.messages) {
    if (msg.senderId !== params.currentUserId || msg.recalledAt) {
      continue;
    }
    const createdMs = Date.parse(msg.createdAt);
    if (!Number.isFinite(createdMs)) {
      continue;
    }
    if (nowMs - createdMs > DM_RECALL_WINDOW_MS) {
      continue;
    }
    const expiresAtMs = createdMs + DM_RECALL_WINDOW_MS + 1;
    const delayMs = Math.max(1, expiresAtMs - nowMs);
    if (minDelayMs === null || delayMs < minDelayMs) {
      minDelayMs = delayMs;
    }
  }

  return minDelayMs;
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
  start: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitTextByKeywords(
  text: string,
  terms: readonly string[],
): HighlightSegment[] {
  if (!text) return [];
  const normalizedTerms = Array.from(
    new Set(
      terms
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => t.toLowerCase()),
    ),
  ).sort((a, b) => b.length - a.length);

  if (normalizedTerms.length === 0) {
    return [{ text, matched: false, start: 0 }];
  }

  const pattern = new RegExp(
    `(${normalizedTerms.map(escapeRegExp).join('|')})`,
    'gi',
  );
  const parts = text.split(pattern);
  const segments: HighlightSegment[] = [];
  let offset = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    segments.push({
      text: part,
      matched: i % 2 === 1,
      start: offset,
    });
    offset += part.length;
  }
  return segments;
}

export function buildSearchSnippet(
  content: string,
  terms: readonly string[],
  maxLength = 120,
): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  if (flat.length <= maxLength) return flat;

  const lower = flat.toLowerCase();
  let earliestIdx = -1;
  for (const rawTerm of terms) {
    const term = rawTerm.trim().toLowerCase();
    if (!term) continue;
    const idx = lower.indexOf(term);
    if (idx !== -1 && (earliestIdx === -1 || idx < earliestIdx)) {
      earliestIdx = idx;
    }
  }

  if (earliestIdx === -1 || earliestIdx < Math.floor(maxLength * 0.4)) {
    return `${flat.slice(0, maxLength)}…`;
  }

  const lead = Math.floor(maxLength * 0.35);
  const start = Math.max(0, earliestIdx - lead);
  const end = Math.min(flat.length, start + maxLength);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < flat.length ? '…' : '';
  return `${prefix}${flat.slice(start, end)}${suffix}`;
}

export function mergeUniqueById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  if (incoming.length === 0) return [...existing];
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}

export function resolveNextThreadSearchIndex(params: {
  currentIndex: number;
  total: number;
  direction: 'prev' | 'next';
}): number {
  const { currentIndex, total, direction } = params;
  if (total <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= total) {
    return direction === 'next' ? 0 : total - 1;
  }
  return direction === 'next'
    ? (currentIndex + 1) % total
    : (currentIndex - 1 + total) % total;
}

export type DmJumpAction =
  'scroll-local' | 'load-around-now' | 'switch-peer-and-queue';

export function resolveDmJumpAction(params: {
  activePeerId: string | null;
  activePeerLoadedId: string | null;
  targetPeerId: string;
  targetMessageLoaded: boolean;
}): DmJumpAction {
  const {
    activePeerId,
    activePeerLoadedId,
    targetPeerId,
    targetMessageLoaded,
  } = params;
  if (activePeerId !== targetPeerId) {
    return 'switch-peer-and-queue';
  }
  if (activePeerLoadedId === targetPeerId && targetMessageLoaded) {
    return 'scroll-local';
  }
  return 'load-around-now';
}

export type DmThreadRetryTarget =
  | {
      mode: 'latest';
      peerId: string;
    }
  | {
      mode: 'around';
      peerId: string;
      messageId: string;
      terms: string[];
    };

export type DmSidebarPanelMode =
  'loading' | 'error' | 'search' | 'empty' | 'list';

export function resolveSidebarPanelMode(params: {
  loadingList: boolean;
  listError: string | null;
  conversationSearch: string;
  conversationCount: number;
  hasMoreConversations?: boolean;
  loadingMoreConversations?: boolean;
}): DmSidebarPanelMode {
  if (params.loadingList) return 'loading';
  if (params.listError) return 'error';
  if (params.conversationSearch.trim().length > 0) return 'search';
  if (
    params.conversationCount === 0 &&
    !params.hasMoreConversations &&
    !params.loadingMoreConversations
  ) {
    return 'empty';
  }
  return 'list';
}

export function shouldAutoLoadMoreConversations(params: {
  activeBox: 'inbox' | 'requests';
  unreadOnly: boolean;
  conversationCount: number;
  hasMoreConversations: boolean;
  loadingList: boolean;
  loadingMoreConversations: boolean;
  expectedBox?: 'inbox' | 'requests';
  expectedUnreadOnly?: boolean;
}): boolean {
  if (
    params.expectedBox !== undefined &&
    params.activeBox !== params.expectedBox
  ) {
    return false;
  }
  if (
    params.expectedUnreadOnly !== undefined &&
    params.unreadOnly !== params.expectedUnreadOnly
  ) {
    return false;
  }
  return (
    params.activeBox === 'inbox' &&
    params.unreadOnly &&
    params.conversationCount === 0 &&
    params.hasMoreConversations &&
    !params.loadingList &&
    !params.loadingMoreConversations
  );
}

export function doesMessageMatchHighlightTerms(
  content: string | null | undefined,
  recalledAt: string | null | undefined,
  terms: readonly string[],
): boolean {
  if (recalledAt || !content || terms.length === 0) {
    return false;
  }
  const lower = content.toLowerCase();
  for (const rawTerm of terms) {
    const term = rawTerm.trim().toLowerCase();
    if (term.length > 0 && lower.includes(term)) {
      return true;
    }
  }
  return false;
}

export function areSearchTermsEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function removeConversationByPeerId(
  conversations: readonly ConversationItem[],
  peerId: string,
): ConversationItem[] {
  if (!conversations.some((conv) => conv.peer.id === peerId)) {
    return conversations as ConversationItem[];
  }
  return conversations.filter((conv) => conv.peer.id !== peerId);
}

export function canReplyToDmMessage(params: {
  recalledAt?: string | null;
  canMessagePeer: boolean;
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
  requestStatus: DmRequestStatus;
}): boolean {
  return canReactToDmMessage(params);
}

export function buildPendingDmReplySummary(params: {
  message: Pick<
    DirectMessageItem,
    'id' | 'senderId' | 'content' | 'images' | 'sharedPost'
  >;
  currentUserId: string;
  currentUserNickname: string;
  peerNickname: string;
}): DmReplyToSummary {
  const { message, currentUserId, currentUserNickname, peerNickname } = params;
  const isMine = message.senderId === currentUserId;
  return {
    id: message.id,
    senderId: message.senderId,
    senderNickname: isMine
      ? currentUserNickname || '我'
      : peerNickname || '对方',
    contentPreview: truncateDmReplyPreview(message.content ?? ''),
    imagesCount: Array.isArray(message.images) ? message.images.length : 0,
    hasSharedPost: Boolean(message.sharedPost),
    status: 'available',
  };
}

export function formatDmReplySnippet(replyTo: DmReplyToSummary): string {
  if (replyTo.status === 'recalled') {
    return '该消息已撤回';
  }
  if (replyTo.status === 'unavailable') {
    return '该消息不可用';
  }
  const text = replyTo.contentPreview.trim();
  const mediaLabel =
    replyTo.imagesCount > 1
      ? `[图片 ×${replyTo.imagesCount}]`
      : replyTo.imagesCount === 1
        ? '[图片]'
        : replyTo.hasSharedPost
          ? '[分享动态]'
          : '';
  if (text && mediaLabel) {
    return `${mediaLabel} ${text}`;
  }
  if (text) return text;
  if (mediaLabel) return mediaLabel;
  return '消息';
}

export function degradeDmReplyTargetsForMessage(
  messages: readonly DirectMessageItem[],
  targetMessageId: string,
  nextStatus: 'recalled' | 'unavailable',
): { messages: DirectMessageItem[]; changed: boolean } {
  let changed = false;
  const nextMessages = messages.map((msg) => {
    const matchesReply =
      msg.replyTo?.id === targetMessageId ||
      msg.replyToMessageId === targetMessageId;
    if (!matchesReply || !msg.replyTo) {
      return msg;
    }
    if (
      msg.replyTo.status === nextStatus &&
      msg.replyTo.contentPreview === '' &&
      msg.replyTo.senderId === null
    ) {
      return msg;
    }
    changed = true;
    return {
      ...msg,
      replyTo: {
        id: targetMessageId,
        senderId: null,
        senderNickname: null,
        contentPreview: '',
        imagesCount: 0,
        hasSharedPost: false,
        status: nextStatus,
      },
    };
  });
  return {
    messages: changed ? nextMessages : (messages as DirectMessageItem[]),
    changed,
  };
}

export function shouldShowReciprocalReadReceiptsDisabledNotice(params: {
  selfReadReceiptsEnabled: boolean;
  threadReadReceiptsEnabled: boolean;
  messages: readonly Pick<DirectMessageItem, 'senderId' | 'recalledAt'>[];
  currentUserId: string;
}): boolean {
  if (!params.selfReadReceiptsEnabled || params.threadReadReceiptsEnabled) {
    return false;
  }
  return params.messages.some(
    (msg) => msg.senderId === params.currentUserId && !msg.recalledAt,
  );
}
