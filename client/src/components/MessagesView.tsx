import {
  DM_REACTION_EMOJIS,
  DM_SEARCH_MAX_QUERY_LENGTH,
  isWithinDmRecallWindow,
  parseDmSearchTerms,
} from '@shared/dm';
import {
  AlertCircle,
  ArrowDown,
  Ban,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  ExternalLink,
  Flag,
  Loader2,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Shield,
  SmilePlus,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  ProtectedSummaryText,
  ProtectedThumbnail,
} from '@/components/ContentProtectionPrimitives';
import { MessageComposer } from '@/components/MessageComposer';
import { NewDmDialog } from '@/components/NewDmDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import { ReportDialog, type ReportTarget } from '@/components/ReportDialog';
import { SafetyActionMenu } from '@/components/SafetyActionMenu';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast-context';
import { useDismissOnOutsideClickOrEscape } from '@/hooks/useDismissOnOutsideClickOrEscape';
import {
  ApiError,
  api,
  type ConversationItem,
  type DirectMessageItem,
  type DmConversationBox,
  type DmPolicy,
  type DmReactionItem,
  type DmRequestStatus,
  type DmSearchMessageItem,
  type MessageBlockState,
  type UserProfile,
} from '@/lib/api';
import {
  applyPendingReadPeers,
  applyRealtimeDmToConversations,
  buildSearchSnippet,
  CONVERSATIONS_PAGE_SIZE,
  canChangeConfirmDialogOpen,
  canReactToDmMessage,
  createConversationsFetchDeduper,
  type DmThreadRetryTarget,
  executeUnblockAndRefreshThread,
  formatMessageDeletePreview,
  getDmMuteFeedbackToast,
  getDmPrivacyPopoverMode,
  getNextDmRecallExpiryDelayMs,
  isScrollNearBottom,
  markConversationReadLocally,
  mergeConversationsByPeerId,
  mergeUniqueById,
  resolveConversationsRefresh,
  resolveDmJumpAction,
  resolveIncomingMessagesScrollState,
  resolveNextThreadSearchIndex,
  resolveSidebarPanelMode,
  shouldFetchDmPrivacy,
  shouldInsertSyntheticConversation,
  shouldMarkRealtimeDmRead,
  shouldMarkThreadRead,
  shouldRefreshConversationsAfterThreadLoad,
  splitTextByKeywords,
} from '@/lib/dm-state';
import { getPerfHook } from '@/lib/perfHook';
import { type RealtimeConnectionStatus, realtimeClient } from '@/lib/realtime';
import {
  emitSafetySync,
  isBulkSafetyImportAction,
  useSafetySync,
} from '@/lib/safetySync';
import { cn, formatRelativeTime } from '@/lib/utils';

const ImageLightboxDialog = React.lazy(() =>
  import('@/components/ImageLightboxDialog').then((m) => ({
    default: m.ImageLightboxDialog,
  })),
);

interface PeerSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

interface MessagesViewProps {
  currentUser: UserProfile;
  initialPeerId?: string | null;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onUnreadUpdated: (totalUnread: number) => void;
  onActivePeerChange?: (hasActivePeer: boolean) => void;
}

const DM_PRIVACY_OPTIONS: Array<{
  value: DmPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'everyone',
    label: '所有人',
    description: '允许所有社区成员向你发起私信或分享动态',
  },
  {
    value: 'following',
    label: '仅我关注的人',
    description: '仅允许你已关注的用户向你发送私信或分享动态',
  },
  {
    value: 'none',
    label: '不允许任何人',
    description: '暂停接收所有新的私信与动态分享，历史记录保留可读',
  },
];

function formatConversationPreview(
  lastMessage: ConversationItem['lastMessage'],
  currentUserId: string,
): string {
  if (lastMessage.recalledAt) {
    return lastMessage.senderId === currentUserId
      ? '你撤回了一条消息'
      : '对方撤回了一条消息';
  }
  if (lastMessage.sharedPostId) {
    const trimmed = lastMessage.content.trim();
    return trimmed ? `[分享了动态] ${trimmed}` : '[分享了动态]';
  }
  if ((lastMessage.imagesCount ?? 0) > 0) {
    const trimmed = lastMessage.content.trim();
    return trimmed ? `[图片] ${trimmed}` : '[图片]';
  }
  return lastMessage.content;
}

function applyOptimisticReaction(
  reactions: readonly DmReactionItem[] | undefined,
  emoji: string,
  removing: boolean,
): DmReactionItem[] {
  const list = (reactions ?? []).map((r) => ({ ...r }));
  const idx = list.findIndex((r) => r.emoji === emoji);
  if (removing) {
    if (idx === -1) return list;
    const target = list[idx];
    if (target.count <= 1) {
      list.splice(idx, 1);
    } else {
      list[idx] = { ...target, count: target.count - 1, reactedByMe: false };
    }
    return list;
  }
  if (idx === -1) {
    list.push({ emoji, count: 1, reactedByMe: true });
  } else if (!list[idx].reactedByMe) {
    list[idx] = {
      ...list[idx],
      count: list[idx].count + 1,
      reactedByMe: true,
    };
  }
  return list;
}

function HighlightedText({
  text,
  terms,
  markClassName,
}: {
  text: string;
  terms: readonly string[];
  markClassName?: string;
}) {
  if (!terms.length || !text) {
    return <>{text}</>;
  }
  const segments = splitTextByKeywords(text, terms);
  return (
    <>
      {segments.map((seg) =>
        seg.matched ? (
          <mark
            key={seg.start}
            className={cn(
              'rounded bg-warning-bg px-0.5 font-semibold text-ink-primary',
              markClassName,
            )}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={seg.start}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
}

export function MessagesView({
  currentUser,
  initialPeerId,
  onOpenPost,
  onOpenUserProfile,
  onUnreadUpdated,
  onActivePeerChange,
}: MessagesViewProps) {
  getPerfHook()?.onMessagesViewRender?.();

  const [conversations, setConversations] = React.useState<ConversationItem[]>(
    [],
  );
  const [loadingList, setLoadingList] = React.useState(true);
  const [listError, setListError] = React.useState<string | null>(null);
  const [hasMoreConversations, setHasMoreConversations] = React.useState(false);
  const [loadingMoreConversations, setLoadingMoreConversations] =
    React.useState(false);
  const [loadMoreError, setLoadMoreError] = React.useState<string | null>(null);

  const [activePeerId, setActivePeerId] = React.useState<string | null>(
    initialPeerId ?? null,
  );
  const [activePeer, setActivePeer] = React.useState<PeerSummary | null>(null);
  const [messages, setMessages] = React.useState<DirectMessageItem[]>([]);
  const [totalMessages, setTotalMessages] = React.useState(0);
  const [hasMoreMessages, setHasMoreMessages] = React.useState(false);
  const [hasNewerMessages, setHasNewerMessages] = React.useState(false);
  const [loadingThread, setLoadingThread] = React.useState(false);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [loadingNewer, setLoadingNewer] = React.useState(false);
  const [threadError, setThreadError] = React.useState<string | null>(null);
  const [threadRetryTarget, setThreadRetryTarget] =
    React.useState<DmThreadRetryTarget | null>(null);
  const [loadOlderError, setLoadOlderError] = React.useState<string | null>(
    null,
  );
  const [loadNewerError, setLoadNewerError] = React.useState<string | null>(
    null,
  );
  const [highlightedMessageId, setHighlightedMessageId] = React.useState<
    string | null
  >(null);
  const [activeHighlightTerms, setActiveHighlightTerms] = React.useState<
    string[]
  >([]);

  const draftsByPeerRef = React.useRef<Record<string, string>>({});
  const pendingImagesByPeerRef = React.useRef<Record<string, string[]>>({});
  const [conversationSearch, setConversationSearch] = React.useState('');
  const [sidebarSearchLoading, setSidebarSearchLoading] = React.useState(false);
  const [sidebarSearchLoadingMore, setSidebarSearchLoadingMore] =
    React.useState(false);
  const [sidebarSearchError, setSidebarSearchError] = React.useState<
    string | null
  >(null);
  const [sidebarSearchTerms, setSidebarSearchTerms] = React.useState<string[]>(
    [],
  );
  const [sidebarSearchConversations, setSidebarSearchConversations] =
    React.useState<ConversationItem[]>([]);
  const [sidebarSearchMessages, setSidebarSearchMessages] = React.useState<
    DmSearchMessageItem[]
  >([]);
  const [sidebarSearchHasMore, setSidebarSearchHasMore] = React.useState(false);
  const [sidebarSearchNextCursor, setSidebarSearchNextCursor] = React.useState<
    string | null
  >(null);
  const [sidebarSearchReloadTick, setSidebarSearchReloadTick] =
    React.useState(0);

  const [threadSearchOpen, setThreadSearchOpen] = React.useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = React.useState('');
  const [threadSearchLoading, setThreadSearchLoading] = React.useState(false);
  const [threadSearchLoadingMore, setThreadSearchLoadingMore] =
    React.useState(false);
  const [threadSearchError, setThreadSearchError] = React.useState<
    string | null
  >(null);
  const [threadSearchTerms, setThreadSearchTerms] = React.useState<string[]>(
    [],
  );
  const [threadSearchResults, setThreadSearchResults] = React.useState<
    DmSearchMessageItem[]
  >([]);
  const [threadSearchHasMore, setThreadSearchHasMore] = React.useState(false);
  const [threadSearchNextCursor, setThreadSearchNextCursor] = React.useState<
    string | null
  >(null);
  const [threadSearchActiveIndex, setThreadSearchActiveIndex] =
    React.useState(-1);
  const [threadSearchReloadTick, setThreadSearchReloadTick] = React.useState(0);
  const [openReactionPickerMsgId, setOpenReactionPickerMsgId] = React.useState<
    string | null
  >(null);
  const [busyActionMsgId, setBusyActionMsgId] = React.useState<string | null>(
    null,
  );
  const [lightboxState, setLightboxState] = React.useState<{
    open: boolean;
    images: Array<{ url: string; alt: string }>;
    initialIndex: number;
  }>({
    open: false,
    images: [],
    initialIndex: 0,
  });
  const reactionPickerRef = React.useRef<HTMLDivElement | null>(null);
  const [sending, setSending] = React.useState(false);
  const [connectionStatus, setConnectionStatus] =
    React.useState<RealtimeConnectionStatus>(() => realtimeClient.getStatus());
  const [blockState, setBlockState] = React.useState<MessageBlockState>({
    isBlockedByMe: false,
    hasBlockedMe: false,
  });
  const [canMessagePeer, setCanMessagePeer] = React.useState(true);
  const [dmBlockedReason, setDmBlockedReason] = React.useState<string | null>(
    null,
  );
  const [activeBox, setActiveBox] = React.useState<DmConversationBox>('inbox');
  const [requestCount, setRequestCount] = React.useState(0);
  const [activeRequestStatus, setActiveRequestStatus] =
    React.useState<DmRequestStatus>('accepted');
  const [activeConversationMuted, setActiveConversationMuted] =
    React.useState(false);
  const [requestActionBusy, setRequestActionBusy] = React.useState<
    'accept' | 'decline' | null
  >(null);
  const [muteSaving, setMuteSaving] = React.useState(false);
  const [newDmOpen, setNewDmOpen] = React.useState(false);
  const [privacyOpen, setPrivacyOpen] = React.useState(false);
  const [dmPolicy, setDmPolicy] = React.useState<DmPolicy>(
    currentUser.dmPolicy ?? 'everyone',
  );
  const [privacyLoading, setPrivacyLoading] = React.useState(false);
  const [privacyLoadError, setPrivacyLoadError] = React.useState<string | null>(
    null,
  );
  const [privacySaving, setPrivacySaving] = React.useState(false);
  const [privacyStatus, setPrivacyStatus] = React.useState<string | null>(null);
  const [privacyError, setPrivacyError] = React.useState<string | null>(null);
  const privacyMenuRef = React.useRef<HTMLDivElement | null>(null);
  const privacyTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const { showToast } = useToast();
  const [confirmDeclineOpen, setConfirmDeclineOpen] = React.useState(false);
  const [declineError, setDeclineError] = React.useState<string | null>(null);
  const [confirmBlockOpen, setConfirmBlockOpen] = React.useState(false);
  const [blocking, setBlocking] = React.useState(false);
  const [blockError, setBlockError] = React.useState<string | null>(null);
  const [deleteTargetMsg, setDeleteTargetMsg] =
    React.useState<DirectMessageItem | null>(null);
  const [deletingMsg, setDeletingMsg] = React.useState(false);
  const [deleteMsgError, setDeleteMsgError] = React.useState<string | null>(
    null,
  );
  const [recallClockNowMs, setRecallClockNowMs] = React.useState(() =>
    Date.now(),
  );
  const [pendingNewMessagesCount, setPendingNewMessagesCount] =
    React.useState(0);
  const [reportTarget, setReportTarget] = React.useState<ReportTarget | null>(
    null,
  );
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const conversationsRef = React.useRef<ConversationItem[]>([]);
  conversationsRef.current = conversations;
  const messagesRef = React.useRef<DirectMessageItem[]>([]);
  messagesRef.current = messages;
  const isMountedRef = React.useRef(true);
  const currentUserIdRef = React.useRef(currentUser.id);
  currentUserIdRef.current = currentUser.id;
  const activePeerIdRef = React.useRef<string | null>(activePeerId);
  activePeerIdRef.current = activePeerId;
  const activePeerRef = React.useRef<PeerSummary | null>(activePeer);
  activePeerRef.current = activePeer;
  const activeBoxRef = React.useRef<DmConversationBox>(activeBox);
  activeBoxRef.current = activeBox;
  const activeRequestStatusRef =
    React.useRef<DmRequestStatus>(activeRequestStatus);
  activeRequestStatusRef.current = activeRequestStatus;
  const conversationsDeduperRef = React.useRef(
    createConversationsFetchDeduper<
      Awaited<ReturnType<typeof api.listConversations>>
    >(),
  );
  const privacyFetchedForUserRef = React.useRef<string | null>(null);
  const privacyFetchSeqRef = React.useRef(0);
  const initialDmPolicyRef = React.useRef(currentUser.dmPolicy);
  initialDmPolicyRef.current = currentUser.dmPolicy;
  const threadSeqRef = React.useRef(0);
  const loadingOlderRef = React.useRef(false);
  const loadingNewerRef = React.useRef(false);
  const hasNewerMessagesRef = React.useRef(false);
  hasNewerMessagesRef.current = hasNewerMessages;
  const sidebarSearchSeqRef = React.useRef(0);
  const threadSearchSeqRef = React.useRef(0);
  const threadSearchInputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingJumpRef = React.useRef<{
    peerId: string;
    messageId: string;
    terms: string[];
  } | null>(null);
  const targetScrollMessageIdRef = React.useRef<string | null>(null);
  const highlightTimerRef = React.useRef<number | null>(null);
  const hasMoreConversationsRef = React.useRef(false);
  hasMoreConversationsRef.current = hasMoreConversations;
  const loadingMoreConversationsRef = React.useRef(false);
  const conversationsGenerationRef = React.useRef(0);
  const scrollActionRef = React.useRef<
    | 'bottom-instant'
    | 'bottom-smooth'
    | 'preserve'
    | 'scroll-to-message'
    | 'none'
  >('none');
  const prevScrollHeightRef = React.useRef(0);
  const prevScrollTopRef = React.useRef(0);

  React.useEffect(() => {
    void currentUser.id;
    conversationsGenerationRef.current += 1;
    loadingMoreConversationsRef.current = false;
    hasMoreConversationsRef.current = false;
    draftsByPeerRef.current = {};
    pendingImagesByPeerRef.current = {};
    setHasMoreConversations(false);
    setLoadingMoreConversations(false);
    setLoadMoreError(null);
    setConversationSearch('');
    setActiveBox('inbox');
    activeBoxRef.current = 'inbox';
    setRequestCount(0);
    setActiveRequestStatus('accepted');
    activeRequestStatusRef.current = 'accepted';
    setActiveConversationMuted(false);
    setRequestActionBusy(null);
    setMuteSaving(false);
    setOpenReactionPickerMsgId(null);
    setDeleteTargetMsg(null);
    setDeletingMsg(false);
    setDeleteMsgError(null);
    setRecallClockNowMs(Date.now());
    sidebarSearchSeqRef.current += 1;
    threadSearchSeqRef.current += 1;
    setSidebarSearchLoading(false);
    setSidebarSearchLoadingMore(false);
    setSidebarSearchError(null);
    setSidebarSearchTerms([]);
    setSidebarSearchConversations([]);
    setSidebarSearchMessages([]);
    setSidebarSearchHasMore(false);
    setSidebarSearchNextCursor(null);
    setThreadSearchOpen(false);
    setThreadSearchQuery('');
    setThreadSearchResults([]);
    setThreadSearchTerms([]);
    setThreadSearchHasMore(false);
    setThreadSearchNextCursor(null);
    setThreadSearchActiveIndex(-1);
    setThreadSearchError(null);
    setHasNewerMessages(false);
    hasNewerMessagesRef.current = false;
    setHighlightedMessageId(null);
    setActiveHighlightTerms([]);
  }, [currentUser.id]);

  React.useEffect(() => {
    return realtimeClient.subscribeStatus(setConnectionStatus);
  }, []);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      conversationsDeduperRef.current.invalidate();
      conversationsGenerationRef.current += 1;
      threadSeqRef.current += 1;
      sidebarSearchSeqRef.current += 1;
      threadSearchSeqRef.current += 1;
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (initialPeerId) {
      setActivePeerId(initialPeerId);
    }
  }, [initialPeerId]);

  React.useEffect(() => {
    void currentUser.id;
    privacyFetchSeqRef.current += 1;
    setDmPolicy(initialDmPolicyRef.current ?? 'everyone');
    privacyFetchedForUserRef.current = null;
    setPrivacyOpen(false);
    setPrivacyLoading(false);
    setPrivacyLoadError(null);
    setPrivacyError(null);
    setPrivacyStatus(null);
  }, [currentUser.id]);

  const loadDmPrivacy = React.useCallback(async () => {
    const seq = ++privacyFetchSeqRef.current;
    const requestUserId = currentUser.id;
    setPrivacyLoading(true);
    setPrivacyLoadError(null);
    setPrivacyError(null);
    try {
      const res = await api.getDmPrivacy();
      if (
        !isMountedRef.current ||
        seq !== privacyFetchSeqRef.current ||
        currentUserIdRef.current !== requestUserId
      ) {
        return;
      }
      setDmPolicy(res.dmPolicy);
      privacyFetchedForUserRef.current = requestUserId;
      setPrivacyLoadError(null);
    } catch (err) {
      if (
        !isMountedRef.current ||
        seq !== privacyFetchSeqRef.current ||
        currentUserIdRef.current !== requestUserId
      ) {
        return;
      }
      setPrivacyLoadError(
        err instanceof ApiError ? err.message : '加载隐私设置失败，请稍后重试',
      );
    } finally {
      if (
        isMountedRef.current &&
        seq === privacyFetchSeqRef.current &&
        currentUserIdRef.current === requestUserId
      ) {
        setPrivacyLoading(false);
      }
    }
  }, [currentUser.id]);

  React.useEffect(() => {
    if (
      !shouldFetchDmPrivacy({
        privacyOpen,
        currentUserId: currentUser.id,
        fetchedForUserId: privacyFetchedForUserRef.current,
      })
    ) {
      return;
    }
    void loadDmPrivacy();
    return () => {
      privacyFetchSeqRef.current += 1;
      setPrivacyLoading(false);
    };
  }, [privacyOpen, currentUser.id, loadDmPrivacy]);

  const closePrivacyPopover = React.useCallback(() => {
    setPrivacyOpen(false);
  }, []);

  useDismissOnOutsideClickOrEscape({
    open: privacyOpen,
    onClose: closePrivacyPopover,
    containerRef: privacyMenuRef,
    triggerRef: privacyTriggerRef,
  });

  const closeReactionPicker = React.useCallback(() => {
    setOpenReactionPickerMsgId(null);
  }, []);

  useDismissOnOutsideClickOrEscape({
    open: openReactionPickerMsgId !== null,
    onClose: closeReactionPicker,
    containerRef: reactionPickerRef,
  });

  const handleSelectDmPolicy = async (nextPolicy: DmPolicy) => {
    if (
      privacySaving ||
      privacyLoading ||
      privacyLoadError ||
      nextPolicy === dmPolicy
    )
      return;
    const previousPolicy = dmPolicy;
    setDmPolicy(nextPolicy);
    setPrivacySaving(true);
    setPrivacyError(null);
    setPrivacyStatus(null);
    try {
      const res = await api.updateDmPrivacy(nextPolicy);
      setDmPolicy(res.dmPolicy);
      privacyFetchedForUserRef.current = currentUser.id;
      setPrivacyStatus('已保存');
    } catch (err) {
      setDmPolicy(previousPolicy);
      setPrivacyError(
        err instanceof ApiError ? err.message : '保存隐私设置失败，请重试',
      );
    } finally {
      setPrivacySaving(false);
    }
  };

  const loadConversations = React.useCallback(
    async (silent = false, boxOverride?: DmConversationBox) => {
      const targetBox = boxOverride ?? activeBoxRef.current;
      if (!silent) {
        conversationsGenerationRef.current += 1;
        loadingMoreConversationsRef.current = false;
        setLoadingMoreConversations(false);
        setLoadMoreError(null);
        setLoadingList(true);
        setListError(null);
      }
      const deduper = conversationsDeduperRef.current;
      const { seq, promise, isOwner } = deduper.acquire(() =>
        api.listConversations(undefined, undefined, targetBox),
      );
      try {
        const res = await promise;
        if (
          !isMountedRef.current ||
          !deduper.isCurrentSeq(seq) ||
          activeBoxRef.current !== targetBox
        ) {
          return;
        }
        if (isOwner) {
          const pendingReadPeers = deduper.consumePendingReadPeers();
          const refreshed = resolveConversationsRefresh({
            existing: conversationsRef.current,
            incoming: res.conversations,
            serverHasMore: Boolean(res.hasMore),
            prevHasMore: hasMoreConversationsRef.current,
            silent,
          });
          const applied = applyPendingReadPeers(
            refreshed.conversations,
            res.totalUnread,
            pendingReadPeers,
          );
          conversationsRef.current = applied.conversations;
          hasMoreConversationsRef.current = refreshed.hasMore;
          setConversations(applied.conversations);
          setHasMoreConversations(refreshed.hasMore);
          if (typeof res.requestCount === 'number') {
            setRequestCount(res.requestCount);
          }
          setListError(null);
          onUnreadUpdated(applied.totalUnread);
        }
      } catch (err) {
        if (!isMountedRef.current || !deduper.isCurrentSeq(seq)) {
          return;
        }
        if (!silent) {
          setListError(
            err instanceof ApiError ? err.message : '加载私信列表失败',
          );
        }
      } finally {
        if (isOwner) {
          deduper.release(seq);
        }
        if (!silent && isMountedRef.current && deduper.isCurrentSeq(seq)) {
          setLoadingList(false);
        }
      }
    },
    [onUnreadUpdated],
  );

  const handleSwitchBox = React.useCallback(
    (nextBox: DmConversationBox) => {
      if (nextBox === activeBoxRef.current) return;
      conversationsDeduperRef.current.invalidate();
      conversationsGenerationRef.current += 1;
      loadingMoreConversationsRef.current = false;
      activeBoxRef.current = nextBox;
      conversationsRef.current = [];
      hasMoreConversationsRef.current = false;
      setActiveBox(nextBox);
      setConversations([]);
      setHasMoreConversations(false);
      setLoadingMoreConversations(false);
      setLoadMoreError(null);
      setConversationSearch('');
      void loadConversations(false, nextBox);
    },
    [loadConversations],
  );

  const handleLoadMoreConversations = React.useCallback(async () => {
    if (
      loadingList ||
      loadingMoreConversationsRef.current ||
      !hasMoreConversationsRef.current
    ) {
      return;
    }

    const generation = conversationsGenerationRef.current;
    const targetBox = activeBoxRef.current;
    const offset = conversationsRef.current.length;
    loadingMoreConversationsRef.current = true;
    setLoadingMoreConversations(true);
    setLoadMoreError(null);

    try {
      const res = await api.listConversations(
        CONVERSATIONS_PAGE_SIZE,
        offset,
        targetBox,
      );
      if (
        !isMountedRef.current ||
        generation !== conversationsGenerationRef.current ||
        activeBoxRef.current !== targetBox
      ) {
        return;
      }
      const merged = mergeConversationsByPeerId(
        conversationsRef.current,
        res.conversations,
        'append',
      );
      const nextHasMore = Boolean(res.hasMore && res.conversations.length > 0);
      conversationsRef.current = merged;
      hasMoreConversationsRef.current = nextHasMore;
      setConversations(merged);
      setHasMoreConversations(nextHasMore);
      if (typeof res.requestCount === 'number') {
        setRequestCount(res.requestCount);
      }
    } catch (err) {
      if (
        !isMountedRef.current ||
        generation !== conversationsGenerationRef.current
      ) {
        return;
      }
      setLoadMoreError(
        err instanceof ApiError ? err.message : '加载更多会话失败，请稍后重试',
      );
    } finally {
      if (
        isMountedRef.current &&
        generation === conversationsGenerationRef.current
      ) {
        loadingMoreConversationsRef.current = false;
        setLoadingMoreConversations(false);
      }
    }
  }, [loadingList]);

  const triggerMessageHighlight = React.useCallback(
    (messageId: string, terms: readonly string[]) => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      setHighlightedMessageId(messageId);
      setActiveHighlightTerms([...terms]);
      highlightTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) {
          setHighlightedMessageId((prev) => (prev === messageId ? null : prev));
        }
        highlightTimerRef.current = null;
      }, 3000);
    },
    [],
  );

  const loadThread = React.useCallback(
    async (peerId: string, silent = false) => {
      if (silent && hasNewerMessagesRef.current) {
        return;
      }
      const seq = ++threadSeqRef.current;
      if (!silent) {
        loadingOlderRef.current = false;
        loadingNewerRef.current = false;
        hasNewerMessagesRef.current = false;
        setLoadingOlder(false);
        setLoadingNewer(false);
        setLoadOlderError(null);
        setLoadNewerError(null);
        setLoadingThread(true);
        setThreadError(null);
        setThreadRetryTarget(null);
        setHasMoreMessages(false);
        setHasNewerMessages(false);
        setTotalMessages(0);
        setPendingNewMessagesCount(0);
      }
      try {
        const res = await api.getMessagesWith(peerId, 50, 0);
        if (!isMountedRef.current || seq !== threadSeqRef.current) return;
        setThreadRetryTarget(null);
        setActivePeer(res.peer);
        setBlockState(
          res.blockState ?? { isBlockedByMe: false, hasBlockedMe: false },
        );
        setCanMessagePeer(res.canMessage !== false);
        setDmBlockedReason(res.dmBlockedReason ?? null);
        const resolvedRequestStatus: DmRequestStatus =
          res.requestStatus ?? 'accepted';
        activeRequestStatusRef.current = resolvedRequestStatus;
        setActiveRequestStatus(resolvedRequestStatus);
        setActiveConversationMuted(Boolean(res.muted));
        if (silent) {
          const prevMessages = messagesRef.current;
          const prevIds = new Set(prevMessages.map((m) => m.id));
          const newMessages = res.messages.filter((m) => !prevIds.has(m.id));
          if (newMessages.length > 0) {
            const hasOwnNewMessage = newMessages.some(
              (m) => m.senderId === currentUser.id,
            );
            const incomingCount = newMessages.filter(
              (m) => m.senderId !== currentUser.id,
            ).length;
            setPendingNewMessagesCount((prevPending) => {
              const resolved = resolveIncomingMessagesScrollState({
                hasOwnNewMessage,
                incomingCount,
                metrics: scrollContainerRef.current,
                currentPendingCount: prevPending,
              });
              scrollActionRef.current = resolved.scrollAction;
              return resolved.pendingNewMessagesCount;
            });
          }
          setMessages((prev) => {
            if (prev.length === 0) {
              messagesRef.current = res.messages;
              return res.messages;
            }
            const freshIds = new Set(res.messages.map((m) => m.id));
            const preserved = prev.filter((m) => !freshIds.has(m.id));
            const firstFreshTime = res.messages[0]?.createdAt ?? '';
            const olderOnly = preserved.filter(
              (m) => !firstFreshTime || m.createdAt <= firstFreshTime,
            );
            const newerOnly = preserved.filter(
              (m) => Boolean(firstFreshTime) && m.createdAt > firstFreshTime,
            );
            const next = [...olderOnly, ...res.messages, ...newerOnly];
            messagesRef.current = next;
            return next;
          });
          setThreadError(null);
        } else {
          scrollActionRef.current = 'bottom-instant';
          messagesRef.current = res.messages;
          setMessages(res.messages);
        }
        setTotalMessages(res.total);
        const nextHasOlder = Boolean(
          (res.hasOlder ?? res.hasMore) &&
            res.messages.length > 0 &&
            messagesRef.current.length < res.total,
        );
        setHasMoreMessages(nextHasOlder);
        hasNewerMessagesRef.current = false;
        setHasNewerMessages(false);
        // Explicitly confirm read status via POST /api/messages/with/:peerId/read
        // only when unread incoming messages exist and the user is actively viewing this thread.
        const deduper = conversationsDeduperRef.current;
        const foundInConversations = conversationsRef.current.some(
          (c) => c.peer.id === peerId,
        );
        const isDocumentVisible =
          typeof document === 'undefined'
            ? true
            : document.visibilityState !== 'hidden';
        const shouldMarkRead = shouldMarkThreadRead({
          peerId,
          activePeerId: activePeerIdRef.current,
          currentUserId: currentUser.id,
          messages: res.messages,
          conversations: conversationsRef.current,
          silent,
          requestStatus: resolvedRequestStatus,
          isDocumentVisible,
          scrollMetrics: silent ? scrollContainerRef.current : null,
        });

        if (shouldMarkRead) {
          setMessages((prev) => {
            let changed = false;
            const next = prev.map((m) => {
              if (
                m.senderId === peerId &&
                m.receiverId === currentUser.id &&
                !m.isRead
              ) {
                changed = true;
                return { ...m, isRead: true };
              }
              return m;
            });
            if (!changed) return prev;
            messagesRef.current = next;
            return next;
          });
          deduper.markPeerReadWhileInFlight(peerId);
          const localRead = markConversationReadLocally(
            conversationsRef.current,
            peerId,
          );
          if (localRead.found) {
            if (localRead.unreadCleared) {
              conversationsRef.current = localRead.conversations;
              setConversations(localRead.conversations);
            }
            onUnreadUpdated(localRead.totalUnread);
          } else if (
            shouldRefreshConversationsAfterThreadLoad({
              foundInConversations: localRead.found,
              messagesCount: res.messages.length,
              hasInFlightConversations: deduper.isInFlight(),
            })
          ) {
            void loadConversations(true);
          }

          const requestUserId = currentUser.id;
          void api
            .markConversationRead(peerId)
            .then((readRes) => {
              if (
                !isMountedRef.current ||
                currentUserIdRef.current !== requestUserId
              ) {
                return;
              }
              setConversations((prev) => {
                const updated = markConversationReadLocally(prev, peerId);
                if (!updated.unreadCleared) return prev;
                conversationsRef.current = updated.conversations;
                return updated.conversations;
              });
              onUnreadUpdated(readRes.totalUnread);
            })
            .catch(() => {});
        } else if (
          shouldRefreshConversationsAfterThreadLoad({
            foundInConversations,
            messagesCount: res.messages.length,
            hasInFlightConversations: deduper.isInFlight(),
          })
        ) {
          void loadConversations(true);
        }
      } catch (err) {
        if (!isMountedRef.current || seq !== threadSeqRef.current) return;
        if (!silent) {
          setThreadError(
            err instanceof ApiError ? err.message : '加载聊天记录失败',
          );
          setThreadRetryTarget({ mode: 'latest', peerId });
        }
      } finally {
        if (!silent && isMountedRef.current && seq === threadSeqRef.current) {
          setLoadingThread(false);
        }
      }
    },
    [currentUser.id, loadConversations, onUnreadUpdated],
  );

  useSafetySync((event) => {
    if (isBulkSafetyImportAction(event.action)) {
      void loadConversations(true);
      const currentPeerId = activePeerId ?? activePeer?.id;
      if (currentPeerId) {
        void loadThread(currentPeerId, true);
      }
      return;
    }

    if (event.action === 'block') {
      setConversations((prev) => {
        const next = prev.filter((c) => c.peer.id !== event.userId);
        conversationsRef.current = next;
        return next;
      });
      if (activePeerId === event.userId || activePeer?.id === event.userId) {
        setBlockState((prev) => ({ ...prev, isBlockedByMe: true }));
      }
      void loadConversations(true);
      return;
    }

    if (event.action === 'unblock') {
      if (activePeerId === event.userId || activePeer?.id === event.userId) {
        setBlockState((prev) => ({ ...prev, isBlockedByMe: false }));
      }
      void loadConversations(true);
    }
  });

  const loadThreadAround = React.useCallback(
    async (peerId: string, messageId: string, terms: readonly string[]) => {
      const seq = ++threadSeqRef.current;
      loadingOlderRef.current = false;
      loadingNewerRef.current = false;
      setLoadingOlder(false);
      setLoadingNewer(false);
      setLoadOlderError(null);
      setLoadNewerError(null);
      setLoadingThread(true);
      setThreadError(null);
      setThreadRetryTarget(null);
      setPendingNewMessagesCount(0);

      try {
        const res = await api.getMessagesWith(peerId, 50, 0, {
          aroundMessageId: messageId,
        });
        if (!isMountedRef.current || seq !== threadSeqRef.current) return;
        setThreadRetryTarget(null);
        setActivePeer(res.peer);
        setBlockState(
          res.blockState ?? { isBlockedByMe: false, hasBlockedMe: false },
        );
        setCanMessagePeer(res.canMessage !== false);
        setDmBlockedReason(res.dmBlockedReason ?? null);
        const resolvedRequestStatus: DmRequestStatus =
          res.requestStatus ?? 'accepted';
        activeRequestStatusRef.current = resolvedRequestStatus;
        setActiveRequestStatus(resolvedRequestStatus);
        setActiveConversationMuted(Boolean(res.muted));
        targetScrollMessageIdRef.current = messageId;
        scrollActionRef.current = 'scroll-to-message';
        messagesRef.current = res.messages;
        setMessages(res.messages);
        setTotalMessages(res.total);
        setHasMoreMessages(Boolean(res.hasOlder ?? res.hasMore));
        const nextHasNewer = Boolean(res.hasNewer);
        hasNewerMessagesRef.current = nextHasNewer;
        setHasNewerMessages(nextHasNewer);
        triggerMessageHighlight(messageId, terms);
      } catch (err) {
        if (!isMountedRef.current || seq !== threadSeqRef.current) return;
        setThreadError(
          err instanceof ApiError ? err.message : '定位历史消息失败',
        );
        setThreadRetryTarget({
          mode: 'around',
          peerId,
          messageId,
          terms: [...terms],
        });
      } finally {
        if (isMountedRef.current && seq === threadSeqRef.current) {
          setLoadingThread(false);
        }
      }
    },
    [triggerMessageHighlight],
  );

  const jumpToMessage = React.useCallback(
    (peerId: string, messageId: string, terms: readonly string[]) => {
      const targetMessageLoaded = messagesRef.current.some(
        (m) => m.id === messageId,
      );
      const action = resolveDmJumpAction({
        activePeerId: activePeerIdRef.current,
        activePeerLoadedId: activePeerRef.current?.id ?? null,
        targetPeerId: peerId,
        targetMessageLoaded,
      });

      if (action === 'scroll-local') {
        const el = scrollContainerRef.current?.querySelector<HTMLElement>(
          `[data-testid="dm-message-${CSS.escape(messageId)}"]`,
        );
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        triggerMessageHighlight(messageId, terms);
        return;
      }

      if (action === 'load-around-now') {
        pendingJumpRef.current = null;
        void loadThreadAround(peerId, messageId, terms);
        return;
      }

      pendingJumpRef.current = {
        peerId,
        messageId,
        terms: [...terms],
      };
      setActivePeerId(peerId);
    },
    [loadThreadAround, triggerMessageHighlight],
  );

  const handleLoadOlder = React.useCallback(async () => {
    if (
      !activePeerId ||
      loadingThread ||
      loadingOlderRef.current ||
      !hasMoreMessages
    ) {
      return;
    }

    const seq = threadSeqRef.current;
    const oldestMsgId = messagesRef.current[0]?.id;
    const useBeforeAnchor = Boolean(hasNewerMessagesRef.current && oldestMsgId);
    const offset = messagesRef.current.length;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    setLoadOlderError(null);

    try {
      const res = useBeforeAnchor
        ? await api.getMessagesWith(activePeerId, 50, 0, {
            beforeMessageId: oldestMsgId,
          })
        : await api.getMessagesWith(activePeerId, 50, offset);
      if (!isMountedRef.current || seq !== threadSeqRef.current) return;

      const existingIds = new Set(messagesRef.current.map((m) => m.id));
      const uniqueOlder = res.messages.filter((m) => !existingIds.has(m.id));

      if (uniqueOlder.length > 0) {
        const container = scrollContainerRef.current;
        if (container) {
          prevScrollHeightRef.current = container.scrollHeight;
          prevScrollTopRef.current = container.scrollTop;
          scrollActionRef.current = 'preserve';
        }

        setMessages((prev) => {
          const prevIds = new Set(prev.map((m) => m.id));
          const toPrepend = uniqueOlder.filter((m) => !prevIds.has(m.id));
          if (toPrepend.length === 0) return prev;
          const next = [...toPrepend, ...prev];
          messagesRef.current = next;
          return next;
        });
      }
      setTotalMessages(res.total);
      setHasMoreMessages(
        Boolean((res.hasOlder ?? res.hasMore) && res.messages.length > 0),
      );
    } catch (err) {
      if (!isMountedRef.current || seq !== threadSeqRef.current) return;
      setLoadOlderError(
        err instanceof ApiError ? err.message : '加载更早消息失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current && seq === threadSeqRef.current) {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      }
    }
  }, [activePeerId, hasMoreMessages, loadingThread]);

  const handleLoadNewer = React.useCallback(async () => {
    if (
      !activePeerId ||
      loadingThread ||
      loadingNewerRef.current ||
      !hasNewerMessagesRef.current
    ) {
      return;
    }

    const newestMsgId = messagesRef.current[messagesRef.current.length - 1]?.id;
    if (!newestMsgId) return;

    const seq = threadSeqRef.current;
    loadingNewerRef.current = true;
    setLoadingNewer(true);
    setLoadNewerError(null);

    try {
      const res = await api.getMessagesWith(activePeerId, 50, 0, {
        afterMessageId: newestMsgId,
      });
      if (!isMountedRef.current || seq !== threadSeqRef.current) return;

      const existingIds = new Set(messagesRef.current.map((m) => m.id));
      const uniqueNewer = res.messages.filter((m) => !existingIds.has(m.id));
      if (uniqueNewer.length > 0) {
        setMessages((prev) => {
          const prevIds = new Set(prev.map((m) => m.id));
          const toAppend = uniqueNewer.filter((m) => !prevIds.has(m.id));
          if (toAppend.length === 0) return prev;
          const next = [...prev, ...toAppend];
          messagesRef.current = next;
          return next;
        });
      }
      setTotalMessages(res.total);
      const nextHasNewer = Boolean(res.hasNewer && res.messages.length > 0);
      hasNewerMessagesRef.current = nextHasNewer;
      setHasNewerMessages(nextHasNewer);
      if (!nextHasNewer) {
        setPendingNewMessagesCount(0);
      }
    } catch (err) {
      if (!isMountedRef.current || seq !== threadSeqRef.current) return;
      setLoadNewerError(
        err instanceof ApiError ? err.message : '加载更新消息失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current && seq === threadSeqRef.current) {
        loadingNewerRef.current = false;
        setLoadingNewer(false);
      }
    }
  }, [activePeerId, loadingThread]);

  const handleReturnToLatest = React.useCallback(() => {
    if (!activePeerId) return;
    setActiveHighlightTerms([]);
    setHighlightedMessageId(null);
    void loadThread(activePeerId, false);
  }, [activePeerId, loadThread]);

  const handleRetryThread = React.useCallback(() => {
    if (threadRetryTarget?.mode === 'around') {
      void loadThreadAround(
        threadRetryTarget.peerId,
        threadRetryTarget.messageId,
        threadRetryTarget.terms,
      );
      return;
    }
    const targetPeerId = threadRetryTarget?.peerId ?? activePeerId;
    if (!targetPeerId) return;
    void loadThread(targetPeerId, false);
  }, [activePeerId, loadThread, loadThreadAround, threadRetryTarget]);

  React.useEffect(() => {
    loadConversations(false);
  }, [loadConversations]);

  React.useEffect(() => {
    threadSeqRef.current += 1;
    loadingOlderRef.current = false;
    loadingNewerRef.current = false;
    hasNewerMessagesRef.current = false;
    messagesRef.current = [];
    setActivePeer(null);
    setMessages([]);
    setTotalMessages(0);
    setHasMoreMessages(false);
    setHasNewerMessages(false);
    setLoadingOlder(false);
    setLoadingNewer(false);
    setLoadOlderError(null);
    setLoadNewerError(null);
    setThreadError(null);
    setThreadRetryTarget(null);
    setBlockState({ isBlockedByMe: false, hasBlockedMe: false });
    setCanMessagePeer(true);
    setDmBlockedReason(null);
    activeRequestStatusRef.current = 'accepted';
    setActiveRequestStatus('accepted');
    setActiveConversationMuted(false);
    setRequestActionBusy(null);
    setMuteSaving(false);
    setConfirmDeclineOpen(false);
    setDeclineError(null);
    setConfirmBlockOpen(false);
    setBlockError(null);
    setDeleteTargetMsg(null);
    setDeletingMsg(false);
    setDeleteMsgError(null);
    setRecallClockNowMs(Date.now());
    setPendingNewMessagesCount(0);
    setReportTarget(null);
    setOpenReactionPickerMsgId(null);
    threadSearchSeqRef.current += 1;
    setThreadSearchOpen(false);
    setThreadSearchQuery('');
    setThreadSearchLoading(false);
    setThreadSearchLoadingMore(false);
    setThreadSearchError(null);
    setThreadSearchTerms([]);
    setThreadSearchResults([]);
    setThreadSearchHasMore(false);
    setThreadSearchNextCursor(null);
    setThreadSearchActiveIndex(-1);
    setHighlightedMessageId(null);
    setActiveHighlightTerms([]);

    if (!activePeerId) {
      setLoadingThread(false);
      return;
    }
    const pendingJump = pendingJumpRef.current;
    if (pendingJump && pendingJump.peerId === activePeerId) {
      pendingJumpRef.current = null;
      void loadThreadAround(
        activePeerId,
        pendingJump.messageId,
        pendingJump.terms,
      );
      return;
    }
    loadThread(activePeerId, false);
  }, [activePeerId, loadThread, loadThreadAround]);

  React.useEffect(() => {
    void sidebarSearchReloadTick;
    const trimmed = conversationSearch.trim();
    if (!trimmed) {
      sidebarSearchSeqRef.current += 1;
      setSidebarSearchLoading(false);
      setSidebarSearchLoadingMore(false);
      setSidebarSearchError(null);
      setSidebarSearchTerms([]);
      setSidebarSearchConversations([]);
      setSidebarSearchMessages([]);
      setSidebarSearchHasMore(false);
      setSidebarSearchNextCursor(null);
      return;
    }

    if (trimmed.length > DM_SEARCH_MAX_QUERY_LENGTH) {
      sidebarSearchSeqRef.current += 1;
      setSidebarSearchLoading(false);
      setSidebarSearchError(
        `搜索关键词不能超过 ${DM_SEARCH_MAX_QUERY_LENGTH} 个字符`,
      );
      setSidebarSearchConversations([]);
      setSidebarSearchMessages([]);
      setSidebarSearchHasMore(false);
      setSidebarSearchNextCursor(null);
      return;
    }

    const seq = ++sidebarSearchSeqRef.current;
    const targetBox = activeBox;
    setSidebarSearchLoading(true);
    setSidebarSearchError(null);

    const timerId = window.setTimeout(() => {
      void api
        .searchMessages({ q: trimmed, box: targetBox, limit: 20 })
        .then((res) => {
          if (!isMountedRef.current || seq !== sidebarSearchSeqRef.current) {
            return;
          }
          setSidebarSearchTerms(
            res.terms.length > 0 ? res.terms : parseDmSearchTerms(trimmed),
          );
          setSidebarSearchConversations(res.conversations);
          setSidebarSearchMessages(res.messages);
          setSidebarSearchHasMore(res.hasMore);
          setSidebarSearchNextCursor(res.nextCursor);
          setSidebarSearchError(null);
        })
        .catch((err) => {
          if (!isMountedRef.current || seq !== sidebarSearchSeqRef.current) {
            return;
          }
          setSidebarSearchError(
            err instanceof ApiError ? err.message : '搜索历史私信失败，请重试',
          );
        })
        .finally(() => {
          if (isMountedRef.current && seq === sidebarSearchSeqRef.current) {
            setSidebarSearchLoading(false);
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [activeBox, conversationSearch, sidebarSearchReloadTick]);

  const handleLoadMoreSidebarSearch = React.useCallback(async () => {
    const trimmed = conversationSearch.trim();
    if (
      !trimmed ||
      !sidebarSearchNextCursor ||
      sidebarSearchLoading ||
      sidebarSearchLoadingMore
    ) {
      return;
    }
    const seq = sidebarSearchSeqRef.current;
    setSidebarSearchLoadingMore(true);
    setSidebarSearchError(null);
    try {
      const res = await api.searchMessages({
        q: trimmed,
        box: activeBoxRef.current,
        limit: 20,
        cursor: sidebarSearchNextCursor,
      });
      if (!isMountedRef.current || seq !== sidebarSearchSeqRef.current) return;
      setSidebarSearchMessages((prev) => mergeUniqueById(prev, res.messages));
      setSidebarSearchHasMore(res.hasMore);
      setSidebarSearchNextCursor(res.nextCursor);
    } catch (err) {
      if (!isMountedRef.current || seq !== sidebarSearchSeqRef.current) return;
      setSidebarSearchError(
        err instanceof ApiError ? err.message : '加载更多搜索结果失败',
      );
    } finally {
      if (isMountedRef.current && seq === sidebarSearchSeqRef.current) {
        setSidebarSearchLoadingMore(false);
      }
    }
  }, [
    conversationSearch,
    sidebarSearchLoading,
    sidebarSearchLoadingMore,
    sidebarSearchNextCursor,
  ]);

  React.useEffect(() => {
    void threadSearchReloadTick;
    if (!threadSearchOpen || !activePeerId) {
      threadSearchSeqRef.current += 1;
      setThreadSearchLoading(false);
      setThreadSearchLoadingMore(false);
      setThreadSearchError(null);
      return;
    }

    const trimmed = threadSearchQuery.trim();
    if (!trimmed) {
      threadSearchSeqRef.current += 1;
      setThreadSearchLoading(false);
      setThreadSearchLoadingMore(false);
      setThreadSearchError(null);
      setThreadSearchTerms([]);
      setThreadSearchResults([]);
      setThreadSearchHasMore(false);
      setThreadSearchNextCursor(null);
      setThreadSearchActiveIndex(-1);
      setActiveHighlightTerms([]);
      return;
    }

    if (trimmed.length > DM_SEARCH_MAX_QUERY_LENGTH) {
      threadSearchSeqRef.current += 1;
      setThreadSearchLoading(false);
      setThreadSearchError(
        `搜索关键词不能超过 ${DM_SEARCH_MAX_QUERY_LENGTH} 个字符`,
      );
      setThreadSearchResults([]);
      setThreadSearchHasMore(false);
      setThreadSearchNextCursor(null);
      setThreadSearchActiveIndex(-1);
      return;
    }

    const seq = ++threadSearchSeqRef.current;
    const peerId = activePeerId;
    setThreadSearchLoading(true);
    setThreadSearchError(null);

    const timerId = window.setTimeout(() => {
      void api
        .searchMessages({ q: trimmed, peerId, limit: 20 })
        .then((res) => {
          if (!isMountedRef.current || seq !== threadSearchSeqRef.current) {
            return;
          }
          const terms =
            res.terms.length > 0 ? res.terms : parseDmSearchTerms(trimmed);
          setThreadSearchTerms(terms);
          setActiveHighlightTerms(terms);
          setThreadSearchResults(res.messages);
          setThreadSearchHasMore(res.hasMore);
          setThreadSearchNextCursor(res.nextCursor);
          setThreadSearchActiveIndex(-1);
          setThreadSearchError(null);
        })
        .catch((err) => {
          if (!isMountedRef.current || seq !== threadSearchSeqRef.current) {
            return;
          }
          setThreadSearchError(
            err instanceof ApiError ? err.message : '搜索当前会话失败，请重试',
          );
        })
        .finally(() => {
          if (isMountedRef.current && seq === threadSearchSeqRef.current) {
            setThreadSearchLoading(false);
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    activePeerId,
    threadSearchOpen,
    threadSearchQuery,
    threadSearchReloadTick,
  ]);

  const handleLoadMoreThreadSearch = React.useCallback(async () => {
    const trimmed = threadSearchQuery.trim();
    if (
      !activePeerId ||
      !trimmed ||
      !threadSearchNextCursor ||
      threadSearchLoading ||
      threadSearchLoadingMore
    ) {
      return;
    }
    const seq = threadSearchSeqRef.current;
    setThreadSearchLoadingMore(true);
    setThreadSearchError(null);
    try {
      const res = await api.searchMessages({
        q: trimmed,
        peerId: activePeerId,
        limit: 20,
        cursor: threadSearchNextCursor,
      });
      if (!isMountedRef.current || seq !== threadSearchSeqRef.current) return;
      setThreadSearchResults((prev) => mergeUniqueById(prev, res.messages));
      setThreadSearchHasMore(res.hasMore);
      setThreadSearchNextCursor(res.nextCursor);
    } catch (err) {
      if (!isMountedRef.current || seq !== threadSearchSeqRef.current) return;
      setThreadSearchError(
        err instanceof ApiError ? err.message : '加载更多命中消息失败',
      );
    } finally {
      if (isMountedRef.current && seq === threadSearchSeqRef.current) {
        setThreadSearchLoadingMore(false);
      }
    }
  }, [
    activePeerId,
    threadSearchLoading,
    threadSearchLoadingMore,
    threadSearchNextCursor,
    threadSearchQuery,
  ]);

  const handleNavigateThreadSearch = React.useCallback(
    (direction: 'prev' | 'next') => {
      if (!activePeerId || threadSearchResults.length === 0) return;
      const nextIndex = resolveNextThreadSearchIndex({
        currentIndex: threadSearchActiveIndex,
        total: threadSearchResults.length,
        direction,
      });
      if (nextIndex < 0) return;
      setThreadSearchActiveIndex(nextIndex);
      const target = threadSearchResults[nextIndex];
      if (target) {
        jumpToMessage(activePeerId, target.id, threadSearchTerms);
      }
    },
    [
      activePeerId,
      jumpToMessage,
      threadSearchActiveIndex,
      threadSearchResults,
      threadSearchTerms,
    ],
  );

  React.useEffect(() => {
    if (!activePeerId) return;
    const now = Date.now();
    const delayMs = getNextDmRecallExpiryDelayMs({
      messages,
      currentUserId: currentUser.id,
      nowMs: now,
    });
    if (delayMs === null) {
      const staleDelay = getNextDmRecallExpiryDelayMs({
        messages,
        currentUserId: currentUser.id,
        nowMs: recallClockNowMs,
      });
      if (staleDelay !== null) {
        setRecallClockNowMs(now);
      }
      return;
    }
    const timerId = window.setTimeout(() => {
      setRecallClockNowMs(Date.now());
    }, delayMs);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [activePeerId, currentUser.id, messages, recallClockNowMs]);

  const confirmActiveThreadRead = React.useCallback(
    (options?: { forceNearBottom?: boolean }) => {
      const peerId = activePeerIdRef.current;
      if (
        !peerId ||
        activePeerRef.current?.id !== peerId ||
        hasNewerMessagesRef.current
      ) {
        return;
      }
      const isDocumentVisible =
        typeof document === 'undefined'
          ? true
          : document.visibilityState !== 'hidden';
      if (!isDocumentVisible) {
        return;
      }
      const forceNearBottom = Boolean(options?.forceNearBottom);
      const scrollMetrics = forceNearBottom ? null : scrollContainerRef.current;
      const shouldMarkRead = shouldMarkThreadRead({
        peerId,
        activePeerId: peerId,
        currentUserId: currentUser.id,
        messages: messagesRef.current,
        conversations: conversationsRef.current,
        silent: true,
        requestStatus: activeRequestStatusRef.current,
        isDocumentVisible,
        scrollMetrics,
      });
      if (!shouldMarkRead) {
        return;
      }

      setMessages((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (
            m.senderId === peerId &&
            m.receiverId === currentUser.id &&
            !m.isRead
          ) {
            changed = true;
            return { ...m, isRead: true };
          }
          return m;
        });
        if (!changed) return prev;
        messagesRef.current = next;
        return next;
      });

      const deduper = conversationsDeduperRef.current;
      deduper.markPeerReadWhileInFlight(peerId);
      const localRead = markConversationReadLocally(
        conversationsRef.current,
        peerId,
      );
      if (localRead.found) {
        if (localRead.unreadCleared) {
          conversationsRef.current = localRead.conversations;
          setConversations(localRead.conversations);
        }
        onUnreadUpdated(localRead.totalUnread);
      }

      const requestUserId = currentUser.id;
      void api
        .markConversationRead(peerId)
        .then((readRes) => {
          if (
            !isMountedRef.current ||
            currentUserIdRef.current !== requestUserId
          ) {
            return;
          }
          setConversations((prev) => {
            const updated = markConversationReadLocally(prev, peerId);
            if (!updated.unreadCleared) return prev;
            conversationsRef.current = updated.conversations;
            return updated.conversations;
          });
          onUnreadUpdated(readRes.totalUnread);
        })
        .catch(() => {});
    },
    [currentUser.id, onUnreadUpdated],
  );

  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') {
        confirmActiveThreadRead();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [confirmActiveThreadRead]);

  React.useEffect(() => {
    return realtimeClient.subscribe((event) => {
      if (event.type === 'connected') {
        if (event.reconnected) {
          void loadConversations(true);
          if (activePeerId) {
            void loadThread(activePeerId, true);
          }
        }
      } else if (event.type === 'dm:new') {
        if (typeof event.requestCount === 'number') {
          setRequestCount(event.requestCount);
        }
        if (event.requestStatus === 'declined') {
          onUnreadUpdated(event.totalUnread);
          return;
        }
        const msg = event.message;
        const peerId =
          msg.senderId === currentUser.id ? event.receiverId : msg.senderId;
        const isIncoming = msg.senderId === peerId;
        const isViewingThread = activePeerId === peerId;
        const isLoadedThread =
          isViewingThread && activePeerRef.current?.id === peerId;
        const resolvedEventStatus: DmRequestStatus =
          event.requestStatus ??
          (isLoadedThread ? activeRequestStatusRef.current : 'accepted');
        const isDocumentVisible =
          typeof document === 'undefined'
            ? true
            : document.visibilityState !== 'hidden';
        const isViewingHistory = hasNewerMessagesRef.current;
        const shouldMarkRead =
          !isViewingHistory &&
          shouldMarkRealtimeDmRead({
            isIncoming,
            isLoadedThread,
            requestStatus: resolvedEventStatus,
            isDocumentVisible,
            scrollMetrics: scrollContainerRef.current,
          });

        if (isLoadedThread) {
          if (isViewingHistory) {
            if (isIncoming) {
              setPendingNewMessagesCount((prev) => prev + 1);
            }
            setTotalMessages((t) => t + 1);
          } else {
            const alreadyExists = messagesRef.current.some(
              (m) => m.id === msg.id,
            );
            if (!alreadyExists) {
              setPendingNewMessagesCount((prevPending) => {
                const resolved = resolveIncomingMessagesScrollState({
                  hasOwnNewMessage: !isIncoming,
                  incomingCount: isIncoming ? 1 : 0,
                  metrics: scrollContainerRef.current,
                  currentPendingCount: prevPending,
                });
                scrollActionRef.current = resolved.scrollAction;
                return resolved.pendingNewMessagesCount;
              });
              const messageToAppend = shouldMarkRead
                ? { ...msg, isRead: true }
                : msg;
              setMessages((prev) => {
                if (prev.some((m) => m.id === msg.id)) return prev;
                const next = [...prev, messageToAppend];
                messagesRef.current = next;
                return next;
              });
              setTotalMessages((t) => t + 1);
            }
          }
          if (shouldMarkRead) {
            conversationsDeduperRef.current.markPeerReadWhileInFlight(peerId);
            const requestUserId = currentUser.id;
            void api
              .markConversationRead(peerId)
              .then((readRes) => {
                if (
                  !isMountedRef.current ||
                  currentUserIdRef.current !== requestUserId
                ) {
                  return;
                }
                setConversations((prev) => {
                  const updated = markConversationReadLocally(prev, peerId);
                  if (!updated.unreadCleared) return prev;
                  conversationsRef.current = updated.conversations;
                  return updated.conversations;
                });
                onUnreadUpdated(readRes.totalUnread);
              })
              .catch(() => {});
          }
        }

        const convUpdate = applyRealtimeDmToConversations({
          conversations: conversationsRef.current,
          peerId,
          message: msg,
          sender: event.sender,
          isIncoming,
          shouldMarkRead,
          activeBox: activeBoxRef.current,
          requestStatus: resolvedEventStatus,
          isMuted: event.isMuted,
        });
        if (convUpdate.foundPeer) {
          conversationsRef.current = convUpdate.conversations;
          setConversations(convUpdate.conversations);
        } else if (
          !isIncoming &&
          activeBoxRef.current === 'inbox' &&
          resolvedEventStatus === 'accepted'
        ) {
          void loadConversations(true);
        }

        if (!shouldMarkRead) {
          onUnreadUpdated(event.totalUnread);
        }
      } else if (event.type === 'dm:state_updated') {
        setRequestCount(event.requestCount);
        onUnreadUpdated(event.totalUnread);
        if (activePeerIdRef.current === event.peerId) {
          activeRequestStatusRef.current = event.requestStatus;
          setActiveRequestStatus(event.requestStatus);
          setActiveConversationMuted(event.muted);
          if (event.requestStatus === 'declined') {
            setActivePeerId(null);
          }
        }
        const belongsToCurrentBox =
          activeBoxRef.current === 'requests'
            ? event.requestStatus === 'request'
            : event.requestStatus === 'accepted';
        const existingInList = conversationsRef.current.some(
          (c) => c.peer.id === event.peerId,
        );
        if (!belongsToCurrentBox) {
          if (existingInList) {
            setConversations((prev) => {
              const next = prev.filter((c) => c.peer.id !== event.peerId);
              conversationsRef.current = next;
              return next;
            });
          }
        } else if (existingInList) {
          setConversations((prev) => {
            const next = prev.map((c) =>
              c.peer.id === event.peerId
                ? {
                    ...c,
                    requestStatus: event.requestStatus,
                    muted: event.muted,
                  }
                : c,
            );
            conversationsRef.current = next;
            return next;
          });
        } else {
          void loadConversations(true);
        }
      } else if (event.type === 'dm:read') {
        setConversations((prev) => {
          const next = prev.map((conv) =>
            conv.peer.id === event.peerId ? { ...conv, unreadCount: 0 } : conv,
          );
          conversationsRef.current = next;
          return next;
        });
        onUnreadUpdated(event.totalUnread);
      } else if (event.type === 'dm:peer_read') {
        if (activePeerId === event.peerId) {
          setMessages((prev) => {
            let changed = false;
            const next = prev.map((m) => {
              if (m.senderId === currentUser.id && !m.isRead) {
                changed = true;
                return { ...m, isRead: true };
              }
              return m;
            });
            if (!changed) return prev;
            messagesRef.current = next;
            return next;
          });
        }
      } else if (event.type === 'dm:reaction') {
        if (activePeerId === event.peerId) {
          setMessages((prev) => {
            let changed = false;
            const next = prev.map((m) => {
              if (m.id === event.messageId) {
                changed = true;
                return { ...m, reactions: event.reactions };
              }
              return m;
            });
            if (!changed) return prev;
            messagesRef.current = next;
            return next;
          });
        }
      } else if (event.type === 'dm:recalled') {
        if (activePeerId === event.peerId) {
          setMessages((prev) => {
            let changed = false;
            const next = prev.map((m) => {
              if (m.id === event.messageId) {
                changed = true;
                return {
                  ...m,
                  content: '',
                  images: [],
                  sharedPost: null,
                  reactions: [],
                  recalledAt: event.recalledAt,
                  isRead: true,
                };
              }
              return m;
            });
            if (!changed) return prev;
            messagesRef.current = next;
            return next;
          });
        }
        setConversations((prev) => {
          let changed = false;
          const next = prev.map((conv) => {
            if (
              conv.peer.id === event.peerId &&
              conv.lastMessage.id === event.messageId
            ) {
              changed = true;
              return {
                ...conv,
                lastMessage: {
                  ...conv.lastMessage,
                  content: '',
                  imagesCount: 0,
                  sharedPostId: null,
                  recalledAt: event.recalledAt,
                },
              };
            }
            return conv;
          });
          if (!changed) return prev;
          conversationsRef.current = next;
          return next;
        });
        if (activePeerId !== event.peerId) {
          void loadConversations(true);
        }
        onUnreadUpdated(event.totalUnread);
      }
    });
  }, [
    activePeerId,
    currentUser.id,
    loadConversations,
    loadThread,
    onUnreadUpdated,
  ]);

  React.useLayoutEffect(() => {
    void messages;
    const container = scrollContainerRef.current;
    const action = scrollActionRef.current;
    if (!container || action === 'none') return;
    scrollActionRef.current = 'none';

    if (action === 'preserve') {
      const delta = container.scrollHeight - prevScrollHeightRef.current;
      container.scrollTop = prevScrollTopRef.current + delta;
    } else if (action === 'scroll-to-message') {
      const targetId = targetScrollMessageIdRef.current;
      targetScrollMessageIdRef.current = null;
      if (targetId) {
        const el = container.querySelector<HTMLElement>(
          `[data-testid="dm-message-${CSS.escape(targetId)}"]`,
        );
        if (el) {
          if (typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ block: 'center', behavior: 'auto' });
          } else {
            container.scrollTop = Math.max(
              0,
              el.offsetTop - container.clientHeight / 2,
            );
          }
        }
      }
    } else if (action === 'bottom-instant') {
      container.scrollTop = container.scrollHeight;
    } else if (action === 'bottom-smooth') {
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      } else {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messages]);

  const handleMessagesScroll = React.useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (isScrollNearBottom(e.currentTarget)) {
        setPendingNewMessagesCount(0);
        confirmActiveThreadRead();
      }
    },
    [confirmActiveThreadRead],
  );

  const handleScrollToBottom = React.useCallback(() => {
    const container = scrollContainerRef.current;
    if (container) {
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        container.scrollTop = container.scrollHeight;
      }
    }
    setPendingNewMessagesCount(0);
    confirmActiveThreadRead({ forceNearBottom: true });
  }, [confirmActiveThreadRead]);

  const handleUnblockActivePeer = React.useCallback(async () => {
    const peer = activePeerRef.current;
    if (!peer || blocking) return;
    setBlocking(true);
    setThreadError(null);
    try {
      await executeUnblockAndRefreshThread({
        peerId: peer.id,
        unblockUser: async (id) => {
          const res = await api.unblockUser(id);
          emitSafetySync({
            userId: id,
            action: 'unblock',
            nickname: peer.nickname,
          });
          return res;
        },
        isStillViewingPeer: (id) =>
          isMountedRef.current && activePeerIdRef.current === id,
        loadThread,
        loadConversations,
      });
    } catch (err) {
      if (isMountedRef.current && activePeerIdRef.current === peer.id) {
        setThreadError(err instanceof ApiError ? err.message : '解除拉黑失败');
      }
    } finally {
      if (isMountedRef.current) {
        setBlocking(false);
      }
    }
  }, [blocking, loadConversations, loadThread]);

  const handleAcceptRequest = React.useCallback(async () => {
    const peer = activePeerRef.current;
    if (!peer || requestActionBusy) return;
    setRequestActionBusy('accept');
    setThreadError(null);
    try {
      const res = await api.acceptConversationRequest(peer.id);
      if (!isMountedRef.current) return;
      activeRequestStatusRef.current = 'accepted';
      setActiveRequestStatus('accepted');
      setActiveConversationMuted(res.muted);
      setRequestCount(res.requestCount);
      onUnreadUpdated(res.totalUnread);
      if (activeBoxRef.current === 'requests') {
        handleSwitchBox('inbox');
      } else {
        void loadConversations(true, 'inbox');
      }
      void api
        .markConversationRead(peer.id)
        .then((readRes) => {
          if (!isMountedRef.current) return;
          onUnreadUpdated(readRes.totalUnread);
          setConversations((prev) => {
            const updated = markConversationReadLocally(prev, peer.id);
            if (!updated.unreadCleared) return prev;
            conversationsRef.current = updated.conversations;
            return updated.conversations;
          });
        })
        .catch(() => {});
    } catch (err) {
      if (isMountedRef.current) {
        setThreadError(
          err instanceof ApiError
            ? err.message
            : '接受消息请求失败，请稍后重试',
        );
      }
    } finally {
      if (isMountedRef.current) {
        setRequestActionBusy(null);
      }
    }
  }, [handleSwitchBox, loadConversations, onUnreadUpdated, requestActionBusy]);

  const handleDeclineRequest = React.useCallback(async () => {
    const peer = activePeerRef.current;
    if (!peer || requestActionBusy) return;
    const peerId = peer.id;
    const peerNickname = peer.nickname;
    setRequestActionBusy('decline');
    setDeclineError(null);
    setThreadError(null);
    try {
      const res = await api.declineConversationRequest(peerId);
      if (!isMountedRef.current) return;
      setConfirmDeclineOpen(false);
      setDeclineError(null);
      activeRequestStatusRef.current = 'declined';
      setActiveRequestStatus('declined');
      setRequestCount(res.requestCount);
      onUnreadUpdated(res.totalUnread);
      setConversations((prev) => {
        const next = prev.filter((c) => c.peer.id !== peerId);
        conversationsRef.current = next;
        return next;
      });
      setActivePeerId(null);
      showToast(`已拒绝 ${peerNickname} 的私信请求`, {
        variant: 'info',
        duration: 5000,
        action: {
          label: '撤销',
          onClick: async () => {
            try {
              const restored = await api.restoreConversationRequest(peerId);
              if (isMountedRef.current) {
                setRequestCount(restored.requestCount);
                onUnreadUpdated(restored.totalUnread);
                if (activeBoxRef.current === 'requests') {
                  void loadConversations(true, 'requests');
                } else {
                  handleSwitchBox('requests');
                }
                setActivePeerId(peerId);
              }
              showToast(`已恢复 ${peerNickname} 的私信请求`, {
                variant: 'success',
              });
            } catch (restoreErr) {
              showToast(
                restoreErr instanceof ApiError
                  ? restoreErr.message
                  : '恢复私信请求失败，请稍后重试',
                { variant: 'error' },
              );
            }
          },
        },
      });
    } catch (err) {
      if (isMountedRef.current) {
        const message =
          err instanceof ApiError
            ? err.message
            : '拒绝消息请求失败，请稍后重试';
        setDeclineError(message);
        setThreadError(message);
      }
    } finally {
      if (isMountedRef.current) {
        setRequestActionBusy(null);
      }
    }
  }, [
    handleSwitchBox,
    loadConversations,
    onUnreadUpdated,
    requestActionBusy,
    showToast,
  ]);

  const handleToggleMuteConversation = React.useCallback(async () => {
    const peer = activePeerRef.current;
    if (!peer || muteSaving) return;
    const nextMuted = !activeConversationMuted;
    setMuteSaving(true);
    setThreadError(null);
    try {
      const res = nextMuted
        ? await api.muteConversation(peer.id)
        : await api.unmuteConversation(peer.id);
      if (!isMountedRef.current) return;
      setActiveConversationMuted(res.muted);
      setRequestCount(res.requestCount);
      onUnreadUpdated(res.totalUnread);
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.peer.id === peer.id ? { ...c, muted: res.muted } : c,
        );
        conversationsRef.current = next;
        return next;
      });
      const feedback = getDmMuteFeedbackToast(res.muted);
      showToast(feedback.message, { variant: feedback.variant });
    } catch (err) {
      if (isMountedRef.current) {
        setThreadError(
          err instanceof ApiError
            ? err.message
            : nextMuted
              ? '开启免打扰失败，请稍后重试'
              : '取消免打扰失败，请稍后重试',
        );
      }
    } finally {
      if (isMountedRef.current) {
        setMuteSaving(false);
      }
    }
  }, [activeConversationMuted, muteSaving, onUnreadUpdated, showToast]);

  const isThreadReady = Boolean(
    activePeerId &&
      activePeer &&
      activePeer.id === activePeerId &&
      !loadingThread,
  );
  const isComposerDisabled =
    !isThreadReady ||
    sending ||
    blockState.isBlockedByMe ||
    blockState.hasBlockedMe ||
    !canMessagePeer;

  const handleToggleReaction = async (
    msg: DirectMessageItem,
    emoji: string,
  ) => {
    if (
      !canReactToDmMessage({
        recalledAt: msg.recalledAt,
        canMessagePeer,
        isBlockedByMe: blockState.isBlockedByMe,
        hasBlockedMe: blockState.hasBlockedMe,
        requestStatus: activeRequestStatusRef.current,
      })
    ) {
      return;
    }
    setOpenReactionPickerMsgId(null);
    const alreadyReacted = Boolean(
      msg.reactions?.some((r) => r.emoji === emoji && r.reactedByMe),
    );
    const prevReactions = msg.reactions ?? [];
    const optimistic = applyOptimisticReaction(
      prevReactions,
      emoji,
      alreadyReacted,
    );
    setMessages((prev) => {
      const next = prev.map((m) =>
        m.id === msg.id ? { ...m, reactions: optimistic } : m,
      );
      messagesRef.current = next;
      return next;
    });
    setThreadError(null);
    try {
      const res = alreadyReacted
        ? await api.removeMessageReaction(msg.id, emoji)
        : await api.addMessageReaction(msg.id, emoji);
      if (!isMountedRef.current) return;
      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === msg.id ? { ...m, reactions: res.reactions } : m,
        );
        messagesRef.current = next;
        return next;
      });
    } catch (err) {
      if (!isMountedRef.current) return;
      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === msg.id ? { ...m, reactions: prevReactions } : m,
        );
        messagesRef.current = next;
        return next;
      });
      setThreadError(
        err instanceof ApiError ? err.message : '操作表情回应失败，请重试',
      );
    }
  };

  const handleRecallMessage = async (msg: DirectMessageItem) => {
    if (busyActionMsgId === msg.id) return;
    setBusyActionMsgId(msg.id);
    setThreadError(null);
    try {
      const res = await api.recallMessage(msg.id);
      if (!isMountedRef.current) return;
      setMessages((prev) => {
        const next = prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                content: '',
                images: [],
                sharedPost: null,
                reactions: [],
                recalledAt: res.recalledAt,
                isRead: true,
              }
            : m,
        );
        messagesRef.current = next;
        return next;
      });
      setSidebarSearchMessages((prev) => prev.filter((m) => m.id !== msg.id));
      setThreadSearchResults((prev) => prev.filter((m) => m.id !== msg.id));
      void loadConversations(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      setThreadError(
        err instanceof ApiError ? err.message : '撤回消息失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setBusyActionMsgId(null);
      }
    }
  };

  const handleDeleteMessageForSelf = async (msg: DirectMessageItem) => {
    if (deletingMsg || busyActionMsgId === msg.id) return;
    setDeletingMsg(true);
    setBusyActionMsgId(msg.id);
    setDeleteMsgError(null);
    setThreadError(null);
    try {
      const res = await api.deleteMessageForSelf(msg.id);
      if (!isMountedRef.current) return;
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== msg.id);
        messagesRef.current = next;
        return next;
      });
      setSidebarSearchMessages((prev) => prev.filter((m) => m.id !== msg.id));
      setThreadSearchResults((prev) => prev.filter((m) => m.id !== msg.id));
      setTotalMessages((t) => Math.max(0, t - 1));
      setDeleteTargetMsg(null);
      onUnreadUpdated(res.totalUnread);
      void loadConversations(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      setDeleteMsgError(
        err instanceof ApiError ? err.message : '删除消息失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setDeletingMsg(false);
        setBusyActionMsgId(null);
      }
    }
  };

  const submitMessage = React.useCallback(
    async (
      targetPeerId: string,
      text: string,
      imagesToSend: string[],
    ): Promise<boolean> => {
      if (
        !isThreadReady ||
        !activePeerId ||
        activePeerId !== targetPeerId ||
        !canMessagePeer ||
        sending
      ) {
        return false;
      }
      if (!text && imagesToSend.length === 0) return false;

      setSending(true);
      setThreadError(null);
      try {
        const res = await api.sendMessage(targetPeerId, text, imagesToSend);
        if (!isMountedRef.current) return false;
        if (activePeerIdRef.current === targetPeerId) {
          if (hasNewerMessagesRef.current) {
            void loadThread(targetPeerId, false);
          } else {
            const alreadyExists = messagesRef.current.some(
              (m) => m.id === res.message.id,
            );
            if (!alreadyExists) {
              scrollActionRef.current = 'bottom-smooth';
              setPendingNewMessagesCount(0);
              setMessages((prev) => {
                if (prev.some((m) => m.id === res.message.id)) return prev;
                const next = [...prev, res.message];
                messagesRef.current = next;
                return next;
              });
              setTotalMessages((t) => t + 1);
            }
          }
        }
        delete draftsByPeerRef.current[targetPeerId];
        delete pendingImagesByPeerRef.current[targetPeerId];
        loadConversations(true);
        return true;
      } catch (err) {
        if (!isMountedRef.current) return false;
        if (activePeerIdRef.current === targetPeerId) {
          if (err instanceof ApiError && err.status === 403) {
            setCanMessagePeer(false);
            setDmBlockedReason(err.message);
            setThreadError(null);
          } else {
            setThreadError(err instanceof ApiError ? err.message : '发送失败');
          }
        }
        return false;
      } finally {
        if (isMountedRef.current) {
          setSending(false);
        }
      }
    },
    [
      activePeerId,
      canMessagePeer,
      isThreadReady,
      loadConversations,
      loadThread,
      sending,
    ],
  );

  // Ensure a newly initiated peer conversation is shown in the sidebar list even before first message,
  // unless there is no history and the peer cannot be messaged.
  const displayConversations = React.useMemo(() => {
    if (
      activeBox === 'inbox' &&
      activeRequestStatus === 'accepted' &&
      activePeer &&
      shouldInsertSyntheticConversation({
        hasActivePeer: true,
        existsInConversations: conversations.some(
          (c) => c.peer.id === activePeer.id,
        ),
        messagesCount: messages.length,
        canMessagePeer,
      })
    ) {
      const synthetic: ConversationItem = {
        peer: activePeer,
        lastMessage: {
          id: 'new',
          senderId: currentUser.id,
          content: '开始新的私信对话...',
          createdAt: new Date().toISOString(),
        },
        unreadCount: 0,
        requestStatus: 'accepted',
        muted: activeConversationMuted,
      };
      return [synthetic, ...conversations];
    }
    return conversations;
  }, [
    activeBox,
    activeConversationMuted,
    activePeer,
    activeRequestStatus,
    canMessagePeer,
    conversations,
    currentUser.id,
    messages.length,
  ]);

  const sidebarPanelMode = resolveSidebarPanelMode({
    loadingList,
    listError,
    conversationSearch,
    conversationCount: displayConversations.length,
  });

  const hasActivePeer = Boolean(activePeerId);

  React.useEffect(() => {
    onActivePeerChange?.(hasActivePeer);
  }, [hasActivePeer, onActivePeerChange]);

  React.useEffect(() => {
    return () => {
      onActivePeerChange?.(false);
    };
  }, [onActivePeerChange]);

  const composerPlaceholder = !isThreadReady
    ? threadError
      ? '会话加载失败，请重试后再发送'
      : '会话加载中...'
    : blockState.isBlockedByMe
      ? '已拉黑对方，无法发送私信'
      : blockState.hasBlockedMe
        ? '暂时无法向该用户发送私信'
        : !canMessagePeer
          ? dmBlockedReason || '对方暂不接收私信'
          : '输入私信内容或粘贴图片，按回车发送...';

  return (
    <div
      className={cn(
        'flex flex-col md:min-h-0 md:flex-1 md:gap-4',
        hasActivePeer
          ? 'h-[calc(100dvh-var(--mobile-top-bar-height))] md:h-auto'
          : 'gap-4',
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2',
          hasActivePeer && 'hidden md:flex',
        )}
      >
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold tracking-tight text-ink-primary sm:text-2xl">
            站内私信
          </h1>
          <p className="hidden text-xs text-ink-secondary sm:block">
            与社区创作者一对一交流灵感与故事
          </p>
        </div>
        <div
          ref={privacyMenuRef}
          className="relative flex shrink-0 items-center gap-1.5 sm:gap-2"
        >
          <Button
            type="button"
            variant="gradient"
            size="sm"
            data-testid="messages-new-dm-button"
            onClick={() => setNewDmOpen(true)}
            className="h-8 gap-1 px-2.5 text-xs sm:px-3"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" />
            <span>发起私信</span>
          </Button>
          <Button
            ref={privacyTriggerRef}
            type="button"
            variant="outline"
            size="sm"
            data-testid="messages-privacy-button"
            aria-expanded={privacyOpen}
            aria-haspopup="dialog"
            onClick={() => {
              setPrivacyOpen((prev) => !prev);
              setPrivacyLoadError(null);
              setPrivacyError(null);
              setPrivacyStatus(null);
            }}
            className={cn(
              'h-8 gap-1 px-2.5 text-xs sm:px-3',
              privacyOpen && 'border-accent bg-accent-soft/60 text-accent-text',
            )}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>隐私设置</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="刷新私信列表"
            onClick={() => loadConversations(false)}
            className="h-8 gap-1 px-2 text-xs sm:px-3"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">刷新</span>
          </Button>

          {privacyOpen && (
            <div
              role="dialog"
              aria-label="私信隐私设置"
              data-testid="dm-privacy-popover"
              className="absolute right-0 top-full z-40 mt-2 w-[min(320px,calc(100vw-2rem))] rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 pb-2">
                <div>
                  <p className="text-xs font-bold text-ink-primary">
                    谁可以给我发私信
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    同时适用于新私信与动态私信分享
                  </p>
                </div>
                {privacySaving ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    保存中
                  </span>
                ) : privacyStatus ? (
                  <span
                    data-testid="dm-privacy-saved-status"
                    className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text"
                  >
                    <Check className="h-3 w-3" />
                    {privacyStatus}
                  </span>
                ) : null}
              </div>

              {(() => {
                const privacyMode = getDmPrivacyPopoverMode({
                  loading: privacyLoading,
                  loadError: privacyLoadError,
                });
                if (privacyMode === 'loading') {
                  return (
                    <div className="flex h-28 items-center justify-center">
                      <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
                    </div>
                  );
                }
                if (privacyMode === 'error') {
                  return (
                    <Banner
                      variant="danger"
                      role="alert"
                      data-testid="dm-privacy-load-error"
                      className="flex flex-col items-center gap-2 px-3 py-4 text-center"
                    >
                      <AlertCircle className="h-4 w-4 text-danger-fg" />
                      <p className="text-xs font-medium text-danger-fg">
                        {privacyLoadError}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={privacyLoading}
                        data-testid="dm-privacy-retry"
                        onClick={() => void loadDmPrivacy()}
                        className="h-7 gap-1 px-3 text-xs"
                      >
                        <RefreshCw className="h-3 w-3" />
                        重试
                      </Button>
                    </Banner>
                  );
                }
                return (
                  <div className="space-y-1.5">
                    {DM_PRIVACY_OPTIONS.map((option) => {
                      const selected = dmPolicy === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          data-testid={`dm-privacy-option-${option.value}`}
                          aria-pressed={selected}
                          disabled={privacySaving}
                          onClick={() =>
                            void handleSelectDmPolicy(option.value)
                          }
                          className={cn(
                            'flex w-full items-start justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition',
                            selected
                              ? 'border-accent bg-accent-soft/60'
                              : 'border-line-subtle bg-surface-subtle/50 hover:border-line-strong hover:bg-surface-muted/60',
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink-primary">
                              {option.label}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                              {option.description}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition',
                              selected
                                ? 'border-accent bg-accent text-accent-foreground'
                                : 'border-line-strong bg-surface',
                            )}
                          >
                            {selected && <Check className="h-2.5 w-2.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {privacyError && (
                <p className="mt-2 rounded-lg bg-danger-bg px-2.5 py-1.5 text-[11px] text-danger-fg">
                  {privacyError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {connectionStatus === 'reconnecting' && (
        <div
          role="status"
          aria-live="polite"
          data-testid="messages-reconnecting-banner"
          className={cn(
            'flex shrink-0 items-center gap-2 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2 text-xs font-medium text-warning-fg',
            hasActivePeer && 'mx-3 mt-2 md:mx-0 md:mt-0',
          )}
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>实时连接已断开，正在尝试重新连接...</span>
        </div>
      )}

      <div
        className={cn(
          'grid grid-cols-1 overflow-hidden border-line-subtle bg-surface shadow-card md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] md:rounded-3xl md:border',
          hasActivePeer
            ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)] rounded-none border-0'
            : 'min-h-[420px] rounded-2xl border',
        )}
      >
        {/* Conversation list pane */}
        <div
          data-testid="messages-conversation-list"
          className={cn(
            'border-b border-line-subtle md:col-span-4 md:flex md:min-h-0 md:flex-col md:border-b-0 md:border-r',
            hasActivePeer && 'hidden',
          )}
        >
          <div className="shrink-0 space-y-2 border-b border-line-subtle px-4 py-3">
            <div
              role="tablist"
              aria-label="私信收件箱分类"
              className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeBox === 'inbox'}
                data-testid="messages-tab-inbox"
                onClick={() => handleSwitchBox('inbox')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  activeBox === 'inbox'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                <span>收件箱</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeBox === 'requests'}
                data-testid="messages-tab-requests"
                onClick={() => handleSwitchBox('requests')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  activeBox === 'requests'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                <span>消息请求</span>
                {requestCount > 0 && (
                  <span
                    data-testid="messages-requests-badge"
                    className={cn(
                      'inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold',
                      activeBox === 'requests'
                        ? 'bg-accent text-accent-foreground'
                        : 'bg-accent-soft text-accent-text',
                    )}
                  >
                    {requestCount > 99 ? '99+' : requestCount}
                  </span>
                )}
              </button>
            </div>
            <div
              data-testid="messages-conversation-count"
              className="text-xs font-semibold text-ink-secondary"
            >
              {activeBox === 'requests' ? '消息请求' : '会话列表'} (
              {displayConversations.length}
              {hasMoreConversations ? '+' : ''})
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={conversationSearch}
                onChange={(e) => setConversationSearch(e.target.value)}
                placeholder="搜索联系人或历史私信..."
                aria-label="搜索私信会话与历史消息"
                data-testid="messages-conversation-search"
                className="h-8 w-full rounded-xl border border-line-subtle bg-surface-subtle pl-8 pr-7 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
              />
              {conversationSearch && (
                <button
                  type="button"
                  aria-label="清空会话搜索"
                  data-testid="messages-conversation-search-clear"
                  onClick={() => setConversationSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {sidebarPanelMode === 'loading' ? (
            <div className="flex h-60 flex-1 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : sidebarPanelMode === 'error' ? (
            <div className="flex-1 p-4">
              <Banner
                variant="danger"
                data-testid="messages-list-error"
                className="flex flex-col items-center gap-2 px-4 py-4 text-center"
              >
                <p className="text-xs font-medium text-danger-fg">
                  {listError}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingList}
                  onClick={() => loadConversations(false)}
                  data-testid="messages-list-retry"
                  className="h-7 px-3 text-xs"
                >
                  <RefreshCw className="h-3 w-3" />
                  重新加载
                </Button>
              </Banner>
            </div>
          ) : sidebarPanelMode === 'search' ? (
            sidebarSearchLoading ? (
              <div
                data-testid="messages-conversation-search-loading"
                className="flex flex-1 items-center justify-center gap-2 px-6 py-14 text-xs text-ink-muted"
              >
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                <span>正在搜索历史私信...</span>
              </div>
            ) : sidebarSearchError ? (
              <div className="flex-1 p-4">
                <Banner
                  variant="danger"
                  data-testid="messages-conversation-search-error"
                  className="flex flex-col items-center gap-2 px-4 py-4 text-center"
                >
                  <p className="text-xs font-medium text-danger-fg">
                    {sidebarSearchError}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSidebarSearchReloadTick((n) => n + 1)}
                    className="h-7 px-3 text-xs"
                  >
                    <RefreshCw className="h-3 w-3" />
                    重试
                  </Button>
                </Banner>
              </div>
            ) : sidebarSearchConversations.length === 0 &&
              sidebarSearchMessages.length === 0 ? (
              <div
                data-testid="messages-conversation-search-empty"
                className="flex flex-col items-center justify-center px-6 py-14 text-center"
              >
                <Search className="h-7 w-7 text-ink-muted/70" />
                <p className="mt-2.5 text-xs font-medium text-ink-secondary">
                  未找到匹配的联系人或历史私信
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConversationSearch('')}
                  className="mt-3 h-7 px-3 text-xs"
                >
                  清空搜索
                </Button>
              </div>
            ) : (
              <div
                data-testid="messages-search-results"
                className="min-h-0 flex-1 max-h-[calc(100dvh-17.5rem-var(--safe-area-bottom))] overflow-y-auto md:max-h-none"
              >
                {sidebarSearchConversations.length > 0 && (
                  <div data-testid="dm-search-group-conversations">
                    <div className="sticky top-0 z-10 border-b border-line-subtle bg-surface-subtle/95 px-4 py-1.5 text-[11px] font-semibold text-ink-secondary backdrop-blur-sm">
                      联系人会话 ({sidebarSearchConversations.length})
                    </div>
                    <ul className="divide-y divide-line-subtle">
                      {sidebarSearchConversations.map((conv) => {
                        const selected = conv.peer.id === activePeerId;
                        return (
                          <li key={conv.peer.id}>
                            <button
                              type="button"
                              data-testid={`dm-search-conv-${conv.peer.id}`}
                              onClick={() => setActivePeerId(conv.peer.id)}
                              className={cn(
                                'flex w-full items-center gap-3 px-4 py-3 text-left transition',
                                selected
                                  ? 'bg-accent-soft'
                                  : 'hover:bg-surface-subtle',
                              )}
                            >
                              <AvatarBadge
                                nickname={conv.peer.nickname}
                                seed={conv.peer.avatarSeed}
                                avatarUrl={conv.peer.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-xs font-semibold text-ink-primary">
                                    <HighlightedText
                                      text={conv.peer.nickname}
                                      terms={sidebarSearchTerms}
                                    />
                                  </span>
                                  <span className="shrink-0 text-[10px] text-ink-muted">
                                    {formatRelativeTime(
                                      conv.lastMessage.createdAt,
                                    )}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                                  {formatConversationPreview(
                                    conv.lastMessage,
                                    currentUser.id,
                                  )}
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {sidebarSearchMessages.length > 0 && (
                  <div data-testid="dm-search-group-messages">
                    <div className="sticky top-0 z-10 border-b border-line-subtle bg-surface-subtle/95 px-4 py-1.5 text-[11px] font-semibold text-ink-secondary backdrop-blur-sm">
                      历史消息 ({sidebarSearchMessages.length}
                      {sidebarSearchHasMore ? '+' : ''})
                    </div>
                    <ul className="divide-y divide-line-subtle">
                      {sidebarSearchMessages.map((item) => {
                        const isMine = item.senderId === currentUser.id;
                        const snippet = buildSearchSnippet(
                          item.content,
                          sidebarSearchTerms,
                          96,
                        );
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              data-testid={`dm-search-hit-${item.id}`}
                              onClick={() =>
                                jumpToMessage(
                                  item.peer.id,
                                  item.id,
                                  sidebarSearchTerms,
                                )
                              }
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-surface-subtle"
                            >
                              <AvatarBadge
                                nickname={item.peer.nickname}
                                seed={item.peer.avatarSeed}
                                avatarUrl={item.peer.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-xs font-semibold text-ink-primary">
                                    {item.peer.nickname}
                                  </span>
                                  <span className="shrink-0 text-[10px] text-ink-muted">
                                    {formatRelativeTime(item.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                                  {isMine && (
                                    <span className="mr-1 text-ink-muted">
                                      我:
                                    </span>
                                  )}
                                  <HighlightedText
                                    text={snippet}
                                    terms={sidebarSearchTerms}
                                  />
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {sidebarSearchHasMore && (
                      <div className="px-4 py-3 text-center">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={sidebarSearchLoadingMore}
                          data-testid="dm-search-load-more"
                          onClick={() => void handleLoadMoreSidebarSearch()}
                          className="h-8 w-full gap-1.5 text-xs"
                        >
                          {sidebarSearchLoadingMore && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          {sidebarSearchLoadingMore
                            ? '加载中...'
                            : '加载更多历史消息'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : sidebarPanelMode === 'empty' ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <MessageSquare className="h-8 w-8 text-ink-muted" />
              <p className="mt-3 text-sm font-medium text-ink-secondary">
                {activeBox === 'requests' ? '暂无消息请求' : '还没有私信会话'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {activeBox === 'requests'
                  ? '来自未关注用户的私信请求会隔离显示在这里，接受前不会发送已读回执'
                  : '搜索社区成员昵称，直接发起第一条私信对话'}
              </p>
              {activeBox === 'inbox' && (
                <Button
                  type="button"
                  variant="gradient"
                  size="sm"
                  data-testid="messages-empty-new-dm-button"
                  onClick={() => setNewDmOpen(true)}
                  className="mt-4 h-8 gap-1.5 px-3.5 text-xs"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  发起私信
                </Button>
              )}
            </div>
          ) : (
            <ul className="min-h-0 flex-1 max-h-[calc(100dvh-17.5rem-var(--safe-area-bottom))] divide-y divide-line-subtle overflow-y-auto md:max-h-none">
              {displayConversations.map((conv) => {
                const selected = conv.peer.id === activePeerId;
                return (
                  <li key={conv.peer.id}>
                    <button
                      type="button"
                      onClick={() => setActivePeerId(conv.peer.id)}
                      className={cn(
                        'flex w-full items-center gap-3 px-4 py-3.5 text-left transition',
                        selected ? 'bg-accent-soft' : 'hover:bg-surface-subtle',
                      )}
                    >
                      <AvatarBadge
                        nickname={conv.peer.nickname}
                        seed={conv.peer.avatarSeed}
                        avatarUrl={conv.peer.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-ink-primary">
                              {conv.peer.nickname}
                            </span>
                            {conv.muted && (
                              <BellOff
                                data-testid={`dm-conversation-muted-icon-${conv.peer.id}`}
                                aria-label="已开启免打扰"
                                className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                              />
                            )}
                          </span>
                          <span className="shrink-0 text-[10px] text-ink-muted">
                            {formatRelativeTime(conv.lastMessage.createdAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-xs text-ink-secondary">
                            {formatConversationPreview(
                              conv.lastMessage,
                              currentUser.id,
                            )}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span
                              data-testid={`dm-conversation-unread-${conv.peer.id}`}
                              className={cn(
                                'inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold',
                                conv.muted || conv.requestStatus === 'request'
                                  ? 'bg-surface-muted text-ink-secondary'
                                  : 'bg-danger text-white',
                              )}
                            >
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
              {hasMoreConversations && (
                <li className="px-4 py-3 text-center">
                  {loadMoreError ? (
                    <div
                      data-testid="messages-load-more-conversations-error"
                      className="flex flex-col items-center gap-2"
                    >
                      <p
                        role="alert"
                        className="text-[11px] font-medium text-danger-fg"
                      >
                        {loadMoreError}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loadingMoreConversations}
                        data-testid="messages-load-more-conversations-retry"
                        onClick={() => void handleLoadMoreConversations()}
                        className="h-7 gap-1 px-3 text-xs"
                      >
                        {loadingMoreConversations ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        {loadingMoreConversations
                          ? '加载中...'
                          : '重试加载更多'}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loadingMoreConversations}
                      data-testid="messages-load-more-conversations"
                      onClick={() => void handleLoadMoreConversations()}
                      className="h-8 w-full gap-1.5 text-xs"
                    >
                      {loadingMoreConversations && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      {loadingMoreConversations ? '加载中...' : '加载更多会话'}
                    </Button>
                  )}
                </li>
              )}
            </ul>
          )}
        </div>

        {/* Chat thread pane */}
        <div
          data-testid="messages-chat-pane"
          className={cn(
            'min-h-0 flex-col md:col-span-8 md:flex',
            hasActivePeer ? 'flex h-full' : 'hidden',
          )}
        >
          {!activePeerId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-ink-muted">
              <MessageSquare className="h-10 w-10 text-ink-muted/50" />
              <p className="mt-3 text-sm font-medium text-ink-secondary">
                选择一个会话开始聊天
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                或者直接搜索站内成员，开启新的私信对话
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="messages-placeholder-new-dm-button"
                onClick={() => setNewDmOpen(true)}
                className="mt-4 h-8 gap-1.5 px-3.5 text-xs"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                发起私信
              </Button>
            </div>
          ) : loadingThread && !activePeer ? (
            <div className="flex flex-1 flex-col">
              <div className="flex items-center border-b border-line-subtle px-3.5 py-3 md:hidden">
                <button
                  type="button"
                  onClick={() => setActivePeerId(null)}
                  aria-label="返回会话列表"
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>返回</span>
                </button>
              </div>
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-accent" />
              </div>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-line-subtle px-3.5 py-3 md:px-5 md:py-3.5">
                <button
                  type="button"
                  data-testid="messages-back-button"
                  onClick={() => setActivePeerId(null)}
                  aria-label="返回会话列表"
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary md:hidden"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>返回</span>
                </button>
                {activePeer && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(activePeer.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-80 md:gap-3"
                    >
                      <AvatarBadge
                        nickname={activePeer.nickname}
                        seed={activePeer.avatarSeed}
                        avatarUrl={activePeer.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink-primary">
                          {activePeer.nickname}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted md:max-w-[260px]">
                          {activePeer.bio || '点击查看个人主页'}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      data-testid="dm-header-search-button"
                      aria-label="搜索聊天记录"
                      aria-expanded={threadSearchOpen}
                      title="搜索聊天记录"
                      onClick={() => {
                        setThreadSearchOpen((prev) => {
                          const next = !prev;
                          if (next) {
                            window.setTimeout(() => {
                              threadSearchInputRef.current?.focus();
                            }, 0);
                          } else {
                            setActiveHighlightTerms([]);
                          }
                          return next;
                        });
                      }}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1.5 text-xs font-medium transition-colors',
                        threadSearchOpen
                          ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                          : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
                      )}
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">搜索</span>
                    </button>
                    {activeConversationMuted && (
                      <span
                        data-testid="dm-header-muted-indicator"
                        title="已开启消息免打扰"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-1 text-[11px] font-medium text-ink-muted"
                      >
                        <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">已免打扰</span>
                      </span>
                    )}
                    <SafetyActionMenu
                      ariaLabel="会话安全操作"
                      triggerTestId="dm-safety-menu"
                      threadMuteTestId="dm-safety-menu-mute"
                      isThreadMuted={activeConversationMuted}
                      threadMuteLabel="消息免打扰"
                      threadUnmuteLabel="取消免打扰"
                      onMuteThread={() => {
                        void handleToggleMuteConversation();
                      }}
                      onUnmuteThread={() => {
                        void handleToggleMuteConversation();
                      }}
                      isBlocked={blockState.isBlockedByMe}
                      hideBlock={Boolean(activePeer.isOfficial)}
                      reportLabel="举报用户"
                      onBlock={() => {
                        setBlockError(null);
                        setConfirmBlockOpen(true);
                      }}
                      onUnblock={() => {
                        void handleUnblockActivePeer();
                      }}
                      onReport={() => {
                        setReportTarget({
                          targetType: 'user',
                          targetId: activePeer.id,
                          targetAuthorId: activePeer.id,
                          targetAuthorNickname: activePeer.nickname,
                          targetAuthorIsOfficial: activePeer.isOfficial,
                          previewText: activePeer.bio || activePeer.nickname,
                        });
                      }}
                    />
                  </>
                )}
              </div>

              {threadSearchOpen && activePeer && (
                <div
                  data-testid="dm-thread-search-bar"
                  className="shrink-0 border-b border-line-subtle bg-surface-subtle/80 px-3.5 py-2.5 md:px-5"
                >
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                      <input
                        ref={threadSearchInputRef}
                        type="text"
                        value={threadSearchQuery}
                        onChange={(e) => setThreadSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.key === 'Enter' &&
                            threadSearchResults.length > 0
                          ) {
                            e.preventDefault();
                            handleNavigateThreadSearch(
                              e.shiftKey ? 'prev' : 'next',
                            );
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setThreadSearchOpen(false);
                            setActiveHighlightTerms([]);
                          }
                        }}
                        placeholder="搜索当前会话历史消息..."
                        aria-label="搜索当前会话历史消息"
                        data-testid="dm-thread-search-input"
                        className="h-8 w-full rounded-xl border border-line-subtle bg-surface pl-8 pr-7 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
                      />
                      {threadSearchQuery && (
                        <button
                          type="button"
                          aria-label="清空会话内搜索"
                          data-testid="dm-thread-search-clear"
                          onClick={() => setThreadSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {threadSearchResults.length > 0 && (
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          data-testid="dm-thread-search-count"
                          className="px-1.5 text-[11px] font-medium text-ink-secondary tabular-nums"
                        >
                          {threadSearchActiveIndex >= 0
                            ? `${threadSearchActiveIndex + 1} / ${threadSearchResults.length}${threadSearchHasMore ? '+' : ''}`
                            : `${threadSearchResults.length}${threadSearchHasMore ? '+' : ''} 条`}
                        </span>
                        <button
                          type="button"
                          aria-label="上一条匹配消息"
                          data-testid="dm-thread-search-prev"
                          onClick={() => handleNavigateThreadSearch('prev')}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="下一条匹配消息"
                          data-testid="dm-thread-search-next"
                          onClick={() => handleNavigateThreadSearch('next')}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label="关闭会话内搜索"
                      data-testid="dm-thread-search-close"
                      onClick={() => {
                        setThreadSearchOpen(false);
                        setActiveHighlightTerms([]);
                      }}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {threadSearchQuery.trim().length > 0 && (
                    <div className="mt-2">
                      {threadSearchLoading ? (
                        <div className="flex items-center gap-1.5 py-1 text-[11px] text-ink-muted">
                          <Loader2 className="h-3 w-3 animate-spin text-accent" />
                          <span>搜索中...</span>
                        </div>
                      ) : threadSearchError ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-danger-bg px-2.5 py-1.5 text-[11px] text-danger-fg">
                          <span>{threadSearchError}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setThreadSearchReloadTick((n) => n + 1)
                            }
                            className="font-semibold underline"
                          >
                            重试
                          </button>
                        </div>
                      ) : threadSearchResults.length === 0 ? (
                        <p
                          data-testid="dm-thread-search-empty"
                          className="py-1 text-[11px] text-ink-muted"
                        >
                          当前会话中未找到匹配的历史消息
                        </p>
                      ) : (
                        <div
                          data-testid="dm-thread-search-results"
                          className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-line-subtle bg-surface p-1.5"
                        >
                          {threadSearchResults.map((hit, idx) => {
                            const isSelected = idx === threadSearchActiveIndex;
                            const isMine = hit.senderId === currentUser.id;
                            const snippet = buildSearchSnippet(
                              hit.content,
                              threadSearchTerms,
                              90,
                            );
                            return (
                              <button
                                key={hit.id}
                                type="button"
                                data-testid={`dm-thread-search-hit-${hit.id}`}
                                onClick={() => {
                                  setThreadSearchActiveIndex(idx);
                                  jumpToMessage(
                                    activePeer.id,
                                    hit.id,
                                    threadSearchTerms,
                                  );
                                }}
                                className={cn(
                                  'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition',
                                  isSelected
                                    ? 'bg-accent-soft text-ink-primary'
                                    : 'hover:bg-surface-subtle text-ink-secondary',
                                )}
                              >
                                <span className="min-w-0 flex-1 truncate">
                                  <span className="mr-1 text-[11px] text-ink-muted">
                                    {isMine ? '我:' : `${activePeer.nickname}:`}
                                  </span>
                                  <HighlightedText
                                    text={snippet}
                                    terms={threadSearchTerms}
                                  />
                                </span>
                                <span className="shrink-0 text-[10px] text-ink-muted">
                                  {formatRelativeTime(hit.createdAt)}
                                </span>
                              </button>
                            );
                          })}
                          {threadSearchHasMore && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={threadSearchLoadingMore}
                              data-testid="dm-thread-search-load-more"
                              onClick={() => void handleLoadMoreThreadSearch()}
                              className="h-7 w-full gap-1 text-[11px]"
                            >
                              {threadSearchLoadingMore && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              {threadSearchLoadingMore
                                ? '加载中...'
                                : '加载更多命中消息'}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="relative flex min-h-0 flex-1 flex-col">
                <div
                  ref={scrollContainerRef}
                  data-testid="messages-scroll-container"
                  onScroll={handleMessagesScroll}
                  className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-surface-subtle p-4 sm:p-5"
                >
                  {!activePeer && threadError ? (
                    <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 py-10">
                      <Banner
                        variant="danger"
                        data-testid="messages-thread-error"
                        className="flex max-w-xs flex-col items-center gap-2 px-5 py-4 text-center"
                      >
                        <AlertCircle className="h-5 w-5 text-danger-fg" />
                        <p className="text-xs font-medium text-danger-fg">
                          {threadError}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={loadingThread}
                            onClick={handleRetryThread}
                            data-testid="messages-thread-retry"
                            className="h-7 px-3 text-xs"
                          >
                            <RefreshCw className="h-3 w-3" />
                            重新加载
                          </Button>
                          {threadRetryTarget?.mode === 'around' &&
                            activePeerId && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={loadingThread}
                                onClick={() =>
                                  void loadThread(activePeerId, false)
                                }
                                data-testid="messages-thread-fallback-latest"
                                className="h-7 px-3 text-xs"
                              >
                                查看最新消息
                              </Button>
                            )}
                        </div>
                      </Banner>
                    </div>
                  ) : (
                    <>
                      {messages.length > 0 && (
                        <div className="flex flex-col items-center justify-center pb-1">
                          {loadOlderError ? (
                            <Banner
                              variant="danger"
                              className="flex flex-col items-center gap-1.5 px-3 py-2 text-center"
                            >
                              <p className="text-xs font-medium text-danger-fg">
                                {loadOlderError}
                              </p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={loadingOlder}
                                onClick={handleLoadOlder}
                                className="h-7 px-3 text-xs"
                              >
                                {loadingOlder ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    加载中...
                                  </>
                                ) : (
                                  <>
                                    <RefreshCw className="h-3 w-3" />
                                    重新加载
                                  </>
                                )}
                              </Button>
                            </Banner>
                          ) : hasMoreMessages ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={loadingOlder}
                              onClick={handleLoadOlder}
                              className="h-8 rounded-full px-4 text-xs font-semibold"
                            >
                              {loadingOlder ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  加载中...
                                </>
                              ) : (
                                '加载更早消息'
                              )}
                            </Button>
                          ) : (
                            <span className="text-[11px] text-ink-muted">
                              已显示全部内容
                            </span>
                          )}
                          {totalMessages > 0 && hasMoreMessages && (
                            <span className="mt-1 text-[11px] text-ink-muted tabular-nums">
                              已加载 {messages.length} /{' '}
                              {Math.max(totalMessages, messages.length)}
                            </span>
                          )}
                        </div>
                      )}
                      {messages.length === 0 ? (
                        <p className="py-12 text-center text-xs text-ink-muted">
                          还没有消息记录，发送第一句问候吧 👋
                        </p>
                      ) : (
                        messages.map((msg) => {
                          const isMine = msg.senderId === currentUser.id;
                          const isRecalled = Boolean(msg.recalledAt);
                          const hasText = Boolean(
                            !isRecalled &&
                              msg.content &&
                              msg.content.trim().length > 0,
                          );
                          const msgImages =
                            !isRecalled && Array.isArray(msg.images)
                              ? msg.images
                              : [];
                          const msgReactions =
                            !isRecalled && Array.isArray(msg.reactions)
                              ? msg.reactions
                              : [];
                          const canReact = canReactToDmMessage({
                            recalledAt: msg.recalledAt,
                            canMessagePeer,
                            isBlockedByMe: blockState.isBlockedByMe,
                            hasBlockedMe: blockState.hasBlockedMe,
                            requestStatus: activeRequestStatus,
                          });
                          const canRecall =
                            isMine &&
                            !isRecalled &&
                            isWithinDmRecallWindow(
                              msg.createdAt,
                              recallClockNowMs,
                            );
                          const isPickerOpen =
                            openReactionPickerMsgId === msg.id;

                          const isHighlighted = highlightedMessageId === msg.id;

                          return (
                            <div
                              key={msg.id}
                              data-testid={`dm-message-${msg.id}`}
                              data-highlighted={
                                isHighlighted ? 'true' : undefined
                              }
                              className={cn(
                                'group/msg flex flex-col gap-1.5 rounded-2xl transition-all duration-300',
                                isMine ? 'items-end' : 'items-start',
                                isHighlighted &&
                                  'bg-accent-soft/70 p-2 -mx-2 ring-2 ring-accent/70',
                              )}
                            >
                              {isRecalled ? (
                                <div
                                  data-testid={`dm-recalled-msg-${msg.id}`}
                                  className="rounded-xl border border-dashed border-line-strong bg-surface-muted/70 px-3.5 py-2 text-xs italic text-ink-muted"
                                >
                                  {isMine
                                    ? '你撤回了一条消息'
                                    : '对方撤回了一条消息'}
                                </div>
                              ) : (
                                <>
                                  {hasText && (
                                    <div
                                      className={cn(
                                        'max-w-[78%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow-sm',
                                        isMine
                                          ? 'bg-accent text-accent-foreground'
                                          : 'border border-line-subtle bg-surface-elevated text-ink-primary',
                                      )}
                                    >
                                      {activeHighlightTerms.length > 0 ? (
                                        <HighlightedText
                                          text={msg.content}
                                          terms={activeHighlightTerms}
                                          markClassName={
                                            isMine
                                              ? 'bg-surface/90 text-ink-primary'
                                              : undefined
                                          }
                                        />
                                      ) : (
                                        msg.content
                                      )}
                                    </div>
                                  )}

                                  {msgImages.length > 0 && (
                                    <div
                                      data-testid={`dm-msg-images-${msg.id}`}
                                      className={cn(
                                        'grid gap-1.5 overflow-hidden',
                                        msgImages.length === 1
                                          ? 'max-w-[260px] grid-cols-1'
                                          : 'max-w-[300px] grid-cols-2',
                                      )}
                                    >
                                      {msgImages.map((imgUrl, idx) => (
                                        <button
                                          key={`${msg.id}-${imgUrl}`}
                                          type="button"
                                          aria-label={`查看私信图片 ${idx + 1}`}
                                          data-testid={`dm-msg-image-${msg.id}-${idx}`}
                                          onClick={() =>
                                            setLightboxState({
                                              open: true,
                                              images: msgImages.map(
                                                (url, i) => ({
                                                  url,
                                                  alt: `私信图片 ${i + 1}`,
                                                }),
                                              ),
                                              initialIndex: idx,
                                            })
                                          }
                                          className="overflow-hidden rounded-xl border border-line-subtle bg-surface-muted transition hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent"
                                        >
                                          <img
                                            src={imgUrl}
                                            alt={`私信图片 ${idx + 1}`}
                                            loading="lazy"
                                            className={cn(
                                              'block w-full object-cover',
                                              msgImages.length === 1
                                                ? 'max-h-[260px]'
                                                : 'h-32',
                                            )}
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  {msg.sharedPost &&
                                    (msg.sharedPost.unavailable ? (
                                      <div
                                        data-testid={`dm-shared-post-unavailable-${msg.id}`}
                                        aria-disabled="true"
                                        className="flex max-w-[320px] select-none items-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-muted/80 px-3.5 py-2.5 text-xs text-ink-secondary"
                                      >
                                        <AlertCircle className="h-4 w-4 shrink-0 text-ink-muted" />
                                        <span>该动态已被删除或不可查看</span>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        data-testid={`dm-shared-post-card-${msg.id}`}
                                        onClick={() => {
                                          if (
                                            !msg.sharedPost ||
                                            msg.sharedPost.unavailable
                                          ) {
                                            return;
                                          }
                                          onOpenPost(msg.sharedPost.id);
                                        }}
                                        className="group w-full max-w-[300px] sm:max-w-[340px] rounded-2xl border border-line-subtle bg-surface-elevated p-3 text-left shadow-sm transition hover:border-accent/50 hover:shadow-md"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex min-w-0 items-center gap-2">
                                            {msg.sharedPost.author && (
                                              <AvatarBadge
                                                nickname={
                                                  msg.sharedPost.author.nickname
                                                }
                                                seed={
                                                  msg.sharedPost.author
                                                    .avatarSeed
                                                }
                                                avatarUrl={
                                                  msg.sharedPost.author
                                                    .avatarUrl
                                                }
                                                size="sm"
                                              />
                                            )}
                                            <span className="truncate text-xs font-bold text-ink-primary">
                                              {msg.sharedPost.author
                                                ?.nickname || '社区用户'}
                                            </span>
                                            {msg.sharedPost.author
                                              ?.isOfficial && (
                                              <OfficialBadge
                                                label={
                                                  msg.sharedPost.author
                                                    .officialBadge
                                                }
                                              />
                                            )}
                                          </div>
                                          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent-text opacity-80 group-hover:opacity-100">
                                            查看动态
                                            <ExternalLink className="h-3 w-3" />
                                          </span>
                                        </div>
                                        {(msg.sharedPost.contentWarning?.trim() ||
                                          msg.sharedPost.contentPreview) && (
                                          <div className="mt-2">
                                            <ProtectedSummaryText
                                              variant={
                                                msg.sharedPost.contentWarning?.trim()
                                                  ? 'box'
                                                  : 'inline'
                                              }
                                              text={
                                                msg.sharedPost.contentPreview
                                              }
                                              contentWarning={
                                                msg.sharedPost.contentWarning
                                              }
                                              className={
                                                msg.sharedPost.contentWarning?.trim()
                                                  ? undefined
                                                  : 'block line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary'
                                              }
                                            />
                                          </div>
                                        )}
                                        {msg.sharedPost.imageUrl && (
                                          <div className="mt-2">
                                            <ProtectedThumbnail
                                              src={msg.sharedPost.imageUrl}
                                              alt="分享动态配图"
                                              isSensitive={Boolean(
                                                msg.sharedPost.isSensitive,
                                              )}
                                              hasContentWarning={Boolean(
                                                msg.sharedPost.contentWarning?.trim(),
                                              )}
                                              className="h-36 w-full"
                                            />
                                          </div>
                                        )}
                                      </button>
                                    ))}

                                  {msgReactions.length > 0 && (
                                    <div
                                      data-testid={`dm-reactions-${msg.id}`}
                                      className="flex flex-wrap items-center gap-1 px-0.5"
                                    >
                                      {msgReactions.map((r) => (
                                        <button
                                          key={r.emoji}
                                          type="button"
                                          disabled={!canReact}
                                          data-testid={`dm-reaction-pill-${msg.id}-${r.emoji}`}
                                          aria-pressed={r.reactedByMe}
                                          onClick={() =>
                                            void handleToggleReaction(
                                              msg,
                                              r.emoji,
                                            )
                                          }
                                          className={cn(
                                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition',
                                            r.reactedByMe
                                              ? 'border-accent bg-accent-soft text-accent-text font-semibold'
                                              : 'border-line-subtle bg-surface text-ink-secondary hover:border-line-strong',
                                            !canReact &&
                                              'cursor-default opacity-75',
                                          )}
                                        >
                                          <span>{r.emoji}</span>
                                          <span className="text-[11px] tabular-nums">
                                            {r.count}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}

                              <div className="relative flex flex-wrap items-center gap-2 px-1">
                                <span className="text-[10px] text-ink-muted">
                                  {formatRelativeTime(msg.createdAt)}
                                </span>

                                {isMine && !isRecalled && (
                                  <span
                                    data-testid={`dm-read-status-${msg.id}`}
                                    className={cn(
                                      'inline-flex items-center gap-0.5 text-[10px]',
                                      msg.isRead
                                        ? 'font-medium text-accent-text'
                                        : 'text-ink-muted',
                                    )}
                                  >
                                    {msg.isRead ? (
                                      <>
                                        <CheckCheck className="h-3 w-3" />
                                        <span>已读</span>
                                      </>
                                    ) : (
                                      <span>未读</span>
                                    )}
                                  </span>
                                )}

                                {canReact && (
                                  <div
                                    ref={
                                      isPickerOpen
                                        ? reactionPickerRef
                                        : undefined
                                    }
                                    className="relative"
                                  >
                                    <button
                                      type="button"
                                      data-testid={`dm-react-trigger-${msg.id}`}
                                      aria-label="添加表情回应"
                                      aria-expanded={isPickerOpen}
                                      onClick={() =>
                                        setOpenReactionPickerMsgId((prev) =>
                                          prev === msg.id ? null : msg.id,
                                        )
                                      }
                                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-ink-muted transition-colors hover:text-accent-text"
                                    >
                                      <SmilePlus className="h-3 w-3" />
                                      <span>回应</span>
                                    </button>

                                    {isPickerOpen && (
                                      <div
                                        role="dialog"
                                        aria-label="选择表情回应"
                                        data-testid={`dm-react-picker-${msg.id}`}
                                        className={cn(
                                          'absolute bottom-full z-30 mb-1.5 flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface px-2 py-1 shadow-lg',
                                          isMine ? 'right-0' : 'left-0',
                                        )}
                                      >
                                        {DM_REACTION_EMOJIS.map((emoji) => (
                                          <button
                                            key={emoji}
                                            type="button"
                                            data-testid={`dm-react-option-${msg.id}-${emoji}`}
                                            onClick={() =>
                                              void handleToggleReaction(
                                                msg,
                                                emoji,
                                              )
                                            }
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-base transition hover:scale-110 hover:bg-surface-muted"
                                          >
                                            {emoji}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {canRecall && (
                                  <button
                                    type="button"
                                    disabled={busyActionMsgId === msg.id}
                                    data-testid={`dm-recall-msg-${msg.id}`}
                                    onClick={() =>
                                      void handleRecallMessage(msg)
                                    }
                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-ink-muted transition-colors hover:text-ink-primary disabled:opacity-50"
                                  >
                                    <Undo2 className="h-2.5 w-2.5" />
                                    <span>撤回</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={busyActionMsgId === msg.id}
                                  data-testid={`dm-delete-msg-${msg.id}`}
                                  aria-label="仅自己删除"
                                  title="仅自己删除"
                                  onClick={() => {
                                    setDeleteMsgError(null);
                                    setDeleteTargetMsg(msg);
                                  }}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-ink-muted transition-colors hover:text-danger-fg disabled:opacity-50"
                                >
                                  <Trash2 className="h-2.5 w-2.5" />
                                  <span>删除</span>
                                </button>

                                {!isMine && !isRecalled && activePeer && (
                                  <button
                                    type="button"
                                    data-testid={`dm-report-msg-${msg.id}`}
                                    onClick={() =>
                                      setReportTarget({
                                        targetType: 'message',
                                        targetId: msg.id,
                                        targetAuthorId: activePeer.id,
                                        targetAuthorNickname:
                                          activePeer.nickname,
                                        targetAuthorIsOfficial:
                                          activePeer.isOfficial,
                                        previewText:
                                          msg.content ||
                                          (msgImages.length > 0
                                            ? '[图片]'
                                            : msg.sharedPost?.contentPreview ||
                                              '私信消息'),
                                      })
                                    }
                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                    aria-label="举报该私信"
                                  >
                                    <Flag className="h-2.5 w-2.5" />
                                    <span>举报</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                      {hasNewerMessages && (
                        <div className="flex flex-col items-center justify-center pt-2">
                          {loadNewerError ? (
                            <Banner
                              variant="danger"
                              className="flex flex-col items-center gap-1.5 px-3 py-2 text-center"
                            >
                              <p className="text-xs font-medium text-danger-fg">
                                {loadNewerError}
                              </p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={loadingNewer}
                                onClick={() => void handleLoadNewer()}
                                className="h-7 px-3 text-xs"
                              >
                                <RefreshCw className="h-3 w-3" />
                                重新加载
                              </Button>
                            </Banner>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={loadingNewer}
                              data-testid="dm-load-newer-button"
                              onClick={() => void handleLoadNewer()}
                              className="h-8 rounded-full px-4 text-xs font-semibold"
                            >
                              {loadingNewer ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  加载中...
                                </>
                              ) : (
                                '加载更新消息'
                              )}
                            </Button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {hasNewerMessages ? (
                  <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-4">
                    <button
                      type="button"
                      data-testid="dm-return-latest-button"
                      onClick={handleReturnToLatest}
                      className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground shadow-lg transition hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent/50"
                    >
                      <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {pendingNewMessagesCount > 0
                          ? `返回最新消息 (${pendingNewMessagesCount} 条新消息)`
                          : '返回最新消息'}
                      </span>
                    </button>
                  </div>
                ) : (
                  pendingNewMessagesCount > 0 && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-4">
                      <button
                        type="button"
                        data-testid="dm-new-messages-pill"
                        onClick={handleScrollToBottom}
                        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground shadow-lg transition hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-accent/50"
                      >
                        <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                        <span>{pendingNewMessagesCount} 条新消息</span>
                      </button>
                    </div>
                  )
                )}
              </div>

              {threadError && activePeer && (
                <Banner
                  variant="danger"
                  data-testid="messages-thread-error-banner"
                  onDismiss={() => {
                    setThreadError(null);
                    setThreadRetryTarget(null);
                  }}
                  action={
                    threadRetryTarget && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loadingThread}
                        onClick={handleRetryThread}
                        data-testid="messages-thread-banner-retry"
                        className="h-7 gap-1 px-2.5 text-xs"
                      >
                        <RefreshCw className="h-3 w-3" />
                        重试
                      </Button>
                    )
                  }
                  className="rounded-none border-x-0 border-b-0 px-4 py-2"
                >
                  {threadError}
                </Banner>
              )}

              {blockState.isBlockedByMe && activePeer && (
                <Banner
                  variant="danger"
                  data-testid="dm-blocked-by-me-banner"
                  className="flex-wrap items-center rounded-none border-x-0 border-b-0 px-4 py-2.5"
                  action={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={blocking}
                      onClick={() => {
                        void handleUnblockActivePeer();
                      }}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      {blocking && <Loader2 className="h-3 w-3 animate-spin" />}
                      解除拉黑
                    </Button>
                  }
                >
                  你已拉黑对方，解除拉黑后可继续发送私信。
                </Banner>
              )}

              {!blockState.isBlockedByMe && blockState.hasBlockedMe && (
                <div
                  data-testid="dm-blocked-me-banner"
                  className="border-t border-warning-border bg-warning-bg px-4 py-2.5 text-xs text-warning-fg"
                >
                  由于隐私或安全限制，暂时无法向该用户发送私信。
                </div>
              )}

              {!blockState.isBlockedByMe &&
                !blockState.hasBlockedMe &&
                !canMessagePeer && (
                  <div
                    data-testid="dm-policy-blocked-banner"
                    className="flex items-center gap-2 border-t border-warning-border bg-warning-bg px-4 py-2.5 text-xs text-warning-fg"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {dmBlockedReason ||
                        '对方暂不接收私信，无法继续发送消息。'}
                    </span>
                  </div>
                )}

              {activeRequestStatus === 'request' &&
              !blockState.isBlockedByMe &&
              !blockState.hasBlockedMe &&
              activePeer ? (
                <div
                  data-testid="dm-request-action-banner"
                  className="shrink-0 border-t border-line-subtle bg-surface px-4 py-3.5 sm:px-5"
                >
                  <p className="text-xs font-semibold text-ink-primary">
                    来自 {activePeer.nickname} 的私信请求
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                    你尚未关注对方。接受请求前，对方不会收到你的已读回执，也不会打扰主收件箱未读提醒。
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="gradient"
                      size="sm"
                      disabled={requestActionBusy !== null}
                      data-testid="dm-request-accept-button"
                      onClick={() => void handleAcceptRequest()}
                      className="h-8 gap-1.5 px-3.5 text-xs"
                    >
                      {requestActionBusy === 'accept' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      接受
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={requestActionBusy !== null}
                      data-testid="dm-request-decline-button"
                      onClick={() => {
                        setDeclineError(null);
                        setConfirmDeclineOpen(true);
                      }}
                      className="h-8 gap-1.5 px-3.5 text-xs"
                    >
                      {requestActionBusy === 'decline' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      拒绝
                    </Button>
                    {!activePeer.isOfficial && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={requestActionBusy !== null || blocking}
                        data-testid="dm-request-block-button"
                        onClick={() => {
                          setBlockError(null);
                          setConfirmBlockOpen(true);
                        }}
                        className="h-8 gap-1.5 px-3 text-xs text-danger-fg hover:bg-danger-bg"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        拉黑
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={requestActionBusy !== null}
                      data-testid="dm-request-report-button"
                      onClick={() => {
                        setReportTarget({
                          targetType: 'user',
                          targetId: activePeer.id,
                          targetAuthorId: activePeer.id,
                          targetAuthorNickname: activePeer.nickname,
                          targetAuthorIsOfficial: activePeer.isOfficial,
                          previewText: activePeer.bio || activePeer.nickname,
                        });
                      }}
                      className="h-8 gap-1 px-2.5 text-xs text-ink-muted hover:text-danger-fg"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      举报
                    </Button>
                  </div>
                </div>
              ) : (
                <MessageComposer
                  activePeerId={activePeerId}
                  currentUserId={currentUser.id}
                  isThreadReady={isThreadReady}
                  isComposerDisabled={isComposerDisabled}
                  sending={sending}
                  placeholder={composerPlaceholder}
                  draftsByPeerRef={draftsByPeerRef}
                  pendingImagesByPeerRef={pendingImagesByPeerRef}
                  onSubmitMessage={submitMessage}
                  onError={setThreadError}
                />
              )}
            </>
          )}
        </div>
      </div>

      <NewDmDialog
        open={newDmOpen}
        onOpenChange={setNewDmOpen}
        onSelectUser={(userId) => {
          setActivePeerId(userId);
        }}
      />

      <ConfirmDialog
        open={confirmDeclineOpen}
        onOpenChange={(open) => {
          if (
            !canChangeConfirmDialogOpen(open, requestActionBusy === 'decline')
          ) {
            return;
          }
          setConfirmDeclineOpen(open);
          if (!open) setDeclineError(null);
        }}
        title={`确认拒绝 ${activePeer?.nickname || '该用户'} 的私信请求？`}
        description="拒绝后，对方后续发送的私信将被隐藏且不再提醒你。确认后可在提示中撤销本次操作。"
        confirmLabel="确认拒绝"
        cancelLabel="取消"
        variant="destructive"
        loading={requestActionBusy === 'decline'}
        error={declineError}
        testId="dm-decline-request-confirm-dialog"
        onConfirm={handleDeclineRequest}
      />

      <ConfirmDialog
        open={confirmBlockOpen}
        onOpenChange={(open) => {
          if (!canChangeConfirmDialogOpen(open, blocking)) return;
          setConfirmBlockOpen(open);
          if (!open) setBlockError(null);
        }}
        title={`确认拉黑 ${activePeer?.nickname || '该用户'}？`}
        description="拉黑后将解除双方关注关系，阻断后续私信与互动，并从私信列表中隐藏对方。"
        confirmLabel="确认拉黑"
        loading={blocking}
        error={blockError}
        testId="dm-block-confirm-dialog"
        onConfirm={async () => {
          if (!activePeer || blocking) return;
          setBlocking(true);
          setBlockError(null);
          try {
            await api.blockUser(activePeer.id);
            emitSafetySync({
              userId: activePeer.id,
              action: 'block',
              nickname: activePeer.nickname,
            });
            setConfirmBlockOpen(false);
          } catch (err) {
            setBlockError(err instanceof ApiError ? err.message : '拉黑失败');
          } finally {
            setBlocking(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTargetMsg)}
        onOpenChange={(open) => {
          if (!open && !deletingMsg) {
            setDeleteTargetMsg(null);
            setDeleteMsgError(null);
          }
        }}
        title="确认删除这条私信？"
        description="删除后该消息仅对你自己隐藏且无法恢复，对方聊天记录不受影响。"
        confirmLabel="确认删除"
        cancelLabel="取消"
        variant="destructive"
        loading={deletingMsg}
        error={deleteMsgError}
        testId="dm-delete-confirm-dialog"
        onConfirm={async () => {
          if (!deleteTargetMsg || deletingMsg) return;
          await handleDeleteMessageForSelf(deleteTargetMsg);
        }}
      >
        {deleteTargetMsg && (
          <div
            data-testid="dm-delete-confirm-preview"
            className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary break-words"
          >
            {formatMessageDeletePreview(deleteTargetMsg)}
          </div>
        )}
      </ConfirmDialog>

      <ReportDialog
        open={Boolean(reportTarget)}
        target={reportTarget}
        onOpenChange={(open) => {
          if (!open) setReportTarget(null);
        }}
      />

      {lightboxState.open && (
        <React.Suspense fallback={null}>
          <ImageLightboxDialog
            open={lightboxState.open}
            onOpenChange={(open) =>
              setLightboxState((prev) => ({ ...prev, open }))
            }
            images={lightboxState.images}
            initialIndex={lightboxState.initialIndex}
            fallbackAlt="私信图片"
          />
        </React.Suspense>
      )}
    </div>
  );
}
