import {
  AlertCircle,
  ArrowDown,
  Ban,
  BellOff,
  Check,
  ChevronLeft,
  Flag,
  Loader2,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { DmMessageList } from '@/components/DmMessageList';
import { EMPTY_HIGHLIGHT_TERMS } from '@/components/DmShared';
import {
  DmSidebarPane,
  type DmSidebarPaneHandle,
} from '@/components/DmSidebarPane';
import {
  DmThreadSearchBar,
  type DmThreadSearchBarHandle,
} from '@/components/DmThreadSearchBar';
import {
  getLazyMenuErrorMessage,
  LazyDialogBoundary,
  LazyMenuBoundary,
} from '@/components/LazyBoundaries';
import { MessageComposer } from '@/components/MessageComposer';
import { MessagesConnectionBanner } from '@/components/MessagesConnectionBanner';
import type { ReportTarget } from '@/components/ReportDialog';
import type { SafetyActionMenuProps } from '@/components/SafetyActionMenu';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast-context';
import { useDismissOnOutsideClickOrEscape } from '@/hooks/useDismissOnOutsideClickOrEscape';
import type {
  ConversationItem,
  DirectMessageItem,
  DmConversationBox,
  DmPolicy,
  DmReactionItem,
  DmReplyToSummary,
  DmRequestStatus,
  MessageBlockState,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  clearPendingImagesByPeer,
  type DmPendingImagesMap,
  revokePendingImageItems,
} from '@/lib/dm-image-queue';
import {
  applyPendingReadPeers,
  applyRealtimeDmToConversations,
  areSearchTermsEqual,
  buildPendingDmReplySummary,
  CONVERSATIONS_PAGE_SIZE,
  canChangeConfirmDialogOpen,
  canReactToDmMessage,
  createConversationsFetchDeduper,
  type DmThreadRetryTarget,
  degradeDmReplyTargetsForMessage,
  executeUnblockAndRefreshThread,
  formatMessageDeletePreview,
  getDmMuteFeedbackToast,
  getDmPrivacyPopoverMode,
  getNextDmRecallExpiryDelayMs,
  isScrollNearBottom,
  markAllConversationsReadLocally,
  markConversationReadLocally,
  markConversationUnreadLocally,
  markPeerMessagesReadLocally,
  mergeConversationsByPeerId,
  removeConversationByPeerId,
  resolveConversationsRefresh,
  resolveDmJumpAction,
  resolveIncomingMessagesScrollState,
  shouldAutoLoadMoreConversations,
  shouldFetchDmPrivacy,
  shouldInsertSyntheticConversation,
  shouldMarkRealtimeDmRead,
  shouldMarkThreadRead,
  shouldRefreshConversationsAfterThreadLoad,
} from '@/lib/dm-state';
import {
  acceptConversationRequest,
  addMessageReaction,
  declineConversationRequest,
  deleteMessageForSelf,
  getDmPrivacy,
  getMessagesWith,
  leaveConversation,
  listConversations,
  markAllConversationsRead,
  markConversationRead,
  markConversationUnread,
  muteConversation,
  recallMessage,
  removeMessageReaction,
  restoreConversationRequest,
  sendMessage,
  unmuteConversation,
  updateDmPrivacy,
} from '@/lib/dmApi';
import {
  broadcastDmPrivacyUpdated,
  DM_PRIVACY_OPTIONS,
  DM_READ_RECEIPTS_DESCRIPTION,
  executeDmReadReceiptsToggle,
  subscribeDmPrivacyUpdated,
} from '@/lib/dmPrivacy';
import { getPerfHook } from '@/lib/perfHook';
import { type RealtimeConnectionStatus, realtimeClient } from '@/lib/realtime';
import { blockUser, unblockUser } from '@/lib/safetyApi';
import {
  emitSafetySync,
  isBulkSafetyImportAction,
  useSafetySync,
} from '@/lib/safetySync';
import { cn } from '@/lib/utils';

const ImageLightboxDialog = React.lazy(() =>
  import('@/components/ImageLightboxDialog').then((m) => ({
    default: m.ImageLightboxDialog,
  })),
);

const loadConfirmDialog = () => import('@/components/ConfirmDialog');
const loadNewDmDialog = () => import('@/components/NewDmDialog');
const loadReportDialog = () => import('@/components/ReportDialog');
const loadSafetyActionMenu = () => import('@/components/SafetyActionMenu');

const LazyConfirmDialog = React.lazy(() =>
  loadConfirmDialog().then((m) => ({ default: m.ConfirmDialog })),
);

const LazyNewDmDialog = React.lazy(() =>
  loadNewDmDialog().then((m) => ({ default: m.NewDmDialog })),
);

const LazyReportDialog = React.lazy(() =>
  loadReportDialog().then((m) => ({ default: m.ReportDialog })),
);

const LazySafetyActionMenu = React.lazy(() =>
  loadSafetyActionMenu().then((m) => ({ default: m.SafetyActionMenu })),
);

function LazyDmSafetyActionMenu(
  props: SafetyActionMenuProps & {
    onErrorToast?: (message: string) => void;
  },
) {
  const [activated, setActivated] = React.useState(false);
  const { onErrorToast, ...menuProps } = props;
  const { ariaLabel = '更多操作', triggerTestId, triggerClassName } = menuProps;
  const buttonClassName = cn(
    'relative z-[1] inline-flex items-center justify-center rounded-full p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary',
    triggerClassName,
  );

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        data-testid={triggerTestId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        onPointerEnter={() => {
          void loadSafetyActionMenu().catch(() => {});
        }}
        onFocus={() => {
          void loadSafetyActionMenu().catch(() => {});
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className={buttonClassName}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
    </div>
  );

  const loadingButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        disabled
        aria-busy="true"
        data-testid={triggerTestId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={(e) => e.stopPropagation()}
        className={cn(buttonClassName, 'cursor-wait opacity-80')}
      >
        <Loader2 className="h-4 w-4 animate-spin" />
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <LazyMenuBoundary
      fallback={idleButton}
      onError={(_error, chunkError) => {
        setActivated(false);
        onErrorToast?.(getLazyMenuErrorMessage(chunkError));
      }}
    >
      <React.Suspense fallback={loadingButton}>
        <LazySafetyActionMenu {...menuProps} defaultOpen />
      </React.Suspense>
    </LazyMenuBoundary>
  );
}

interface PeerSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  isBot?: boolean;
}

interface MessagesViewProps {
  currentUser: UserProfile;
  initialPeerId?: string | null;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenSafetyLists?: (tab?: SafetyListsTab) => void;
  onUnreadUpdated: (totalUnread: number) => void;
  onActivePeerChange?: (hasActivePeer: boolean) => void;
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

export function MessagesView({
  currentUser,
  initialPeerId,
  onOpenPost,
  onOpenUserProfile,
  onOpenSafetyLists,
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
    readonly string[]
  >(EMPTY_HIGHLIGHT_TERMS);

  const draftsByPeerRef = React.useRef<Record<string, string>>({});
  const pendingImagesByPeerRef = React.useRef<DmPendingImagesMap>({});
  const [threadSearchOpen, setThreadSearchOpen] = React.useState(false);
  const sidebarPaneRef = React.useRef<DmSidebarPaneHandle | null>(null);
  const threadSearchBarRef = React.useRef<DmThreadSearchBarHandle | null>(null);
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
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [inboxTotalUnread, setInboxTotalUnread] = React.useState(0);
  const [markingAllRead, setMarkingAllRead] = React.useState(false);
  const [togglingUnreadPeerId, setTogglingUnreadPeerId] = React.useState<
    string | null
  >(null);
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
  const [dmReadReceipts, setDmReadReceipts] = React.useState<boolean>(
    currentUser.dmReadReceipts !== false,
  );
  const [threadReadReceiptsEnabled, setThreadReadReceiptsEnabled] =
    React.useState<boolean>(currentUser.dmReadReceipts !== false);
  const [replyTarget, setReplyTarget] = React.useState<DmReplyToSummary | null>(
    null,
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
  const [leaveTargetPeer, setLeaveTargetPeer] = React.useState<{
    id: string;
    nickname: string;
  } | null>(null);
  const [leavingConversation, setLeavingConversation] = React.useState(false);
  const [leaveConversationError, setLeaveConversationError] = React.useState<
    string | null
  >(null);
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
  const unreadOnlyRef = React.useRef(unreadOnly);
  unreadOnlyRef.current = unreadOnly;
  const activeRequestStatusRef =
    React.useRef<DmRequestStatus>(activeRequestStatus);
  activeRequestStatusRef.current = activeRequestStatus;
  const conversationsDeduperRef = React.useRef(
    createConversationsFetchDeduper<
      Awaited<ReturnType<typeof listConversations>>
    >(),
  );
  const privacyFetchedForUserRef = React.useRef<string | null>(null);
  const privacyFetchSeqRef = React.useRef(0);
  const initialDmPolicyRef = React.useRef(currentUser.dmPolicy);
  initialDmPolicyRef.current = currentUser.dmPolicy;
  const initialDmReadReceiptsRef = React.useRef(currentUser.dmReadReceipts);
  initialDmReadReceiptsRef.current = currentUser.dmReadReceipts;
  const threadReadReceiptsEnabledRef = React.useRef(threadReadReceiptsEnabled);
  threadReadReceiptsEnabledRef.current = threadReadReceiptsEnabled;
  const replyTargetByPeerRef = React.useRef<
    Record<string, DmReplyToSummary | undefined>
  >({});
  const threadSeqRef = React.useRef(0);
  const loadingOlderRef = React.useRef(false);
  const loadingNewerRef = React.useRef(false);
  const hasNewerMessagesRef = React.useRef(false);
  hasNewerMessagesRef.current = hasNewerMessages;
  const blockStateRef = React.useRef(blockState);
  blockStateRef.current = blockState;
  const canMessagePeerRef = React.useRef(canMessagePeer);
  canMessagePeerRef.current = canMessagePeer;
  const busyActionMsgIdRef = React.useRef<string | null>(busyActionMsgId);
  busyActionMsgIdRef.current = busyActionMsgId;
  const pendingJumpRef = React.useRef<{
    peerId: string;
    messageId: string;
    terms: string[];
  } | null>(null);
  const targetScrollMessageIdRef = React.useRef<string | null>(null);
  const highlightTimerRef = React.useRef<number | null>(null);
  const hasMoreConversationsRef = React.useRef(false);
  hasMoreConversationsRef.current = hasMoreConversations;
  const loadingListRef = React.useRef(loadingList);
  loadingListRef.current = loadingList;
  const loadingMoreConversationsRef = React.useRef(false);
  const togglingUnreadPeerIdRef = React.useRef<string | null>(null);
  const markingAllReadRef = React.useRef(false);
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
    togglingUnreadPeerIdRef.current = null;
    markingAllReadRef.current = false;
    draftsByPeerRef.current = {};
    clearPendingImagesByPeer(pendingImagesByPeerRef.current);
    setHasMoreConversations(false);
    setLoadingMoreConversations(false);
    setTogglingUnreadPeerId(null);
    setMarkingAllRead(false);
    setLoadMoreError(null);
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
    setThreadSearchOpen(false);
    setHasNewerMessages(false);
    hasNewerMessagesRef.current = false;
    setHighlightedMessageId(null);
    setActiveHighlightTerms(EMPTY_HIGHLIGHT_TERMS);
    replyTargetByPeerRef.current = {};
    setReplyTarget(null);
  }, [currentUser.id]);

  React.useEffect(() => {
    setReplyTarget(
      activePeerId
        ? (replyTargetByPeerRef.current[activePeerId] ?? null)
        : null,
    );
  }, [activePeerId]);

  React.useEffect(() => {
    return realtimeClient.subscribeStatus(setConnectionStatus);
  }, []);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearPendingImagesByPeer(pendingImagesByPeerRef.current);
      conversationsDeduperRef.current.invalidate();
      conversationsGenerationRef.current += 1;
      threadSeqRef.current += 1;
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
    const initialReadReceipts = initialDmReadReceiptsRef.current !== false;
    setDmReadReceipts(initialReadReceipts);
    setThreadReadReceiptsEnabled(initialReadReceipts);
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
      const res = await getDmPrivacy();
      if (
        !isMountedRef.current ||
        seq !== privacyFetchSeqRef.current ||
        currentUserIdRef.current !== requestUserId
      ) {
        return;
      }
      setDmPolicy(res.dmPolicy);
      setDmReadReceipts(res.dmReadReceipts);
      if (!res.dmReadReceipts) {
        setThreadReadReceiptsEnabled(false);
      }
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

  React.useEffect(() => {
    return subscribeDmPrivacyUpdated(currentUser.id, (detail) => {
      setDmPolicy(detail.dmPolicy);
      setDmReadReceipts(detail.dmReadReceipts);
      privacyFetchedForUserRef.current = currentUser.id;
      setPrivacyLoadError(null);
      if (!detail.dmReadReceipts) {
        setThreadReadReceiptsEnabled(false);
      }
    });
  }, [currentUser.id]);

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
      const res = await updateDmPrivacy({ dmPolicy: nextPolicy });
      setDmPolicy(res.dmPolicy);
      setDmReadReceipts(res.dmReadReceipts);
      privacyFetchedForUserRef.current = currentUser.id;
      setPrivacyStatus('已保存');
      broadcastDmPrivacyUpdated({
        userId: currentUser.id,
        dmPolicy: res.dmPolicy,
        dmReadReceipts: res.dmReadReceipts,
      });
    } catch (err) {
      setDmPolicy(previousPolicy);
      setPrivacyError(
        err instanceof ApiError ? err.message : '保存隐私设置失败，请重试',
      );
    } finally {
      setPrivacySaving(false);
    }
  };

  const handleToggleDmReadReceipts = async () => {
    if (privacySaving || privacyLoading || privacyLoadError) return;
    const previousThreadReadReceiptsEnabled =
      threadReadReceiptsEnabledRef.current;
    await executeDmReadReceiptsToggle({
      currentDmReadReceipts: dmReadReceipts,
      currentThreadReadReceiptsEnabled: previousThreadReadReceiptsEnabled,
      setDmReadReceipts: (value) => {
        if (isMountedRef.current) {
          setDmReadReceipts(value);
        }
      },
      setThreadReadReceiptsEnabled: (value) => {
        if (isMountedRef.current) {
          setThreadReadReceiptsEnabled(value);
        }
      },
      updatePrivacy: (nextValue) =>
        updateDmPrivacy({ dmReadReceipts: nextValue }),
      onBeforeRequest: () => {
        setPrivacySaving(true);
        setPrivacyError(null);
        setPrivacyStatus(null);
      },
      onSuccess: (res) => {
        if (!isMountedRef.current) return;
        setDmPolicy(res.dmPolicy);
        privacyFetchedForUserRef.current = currentUser.id;
        setPrivacyStatus('已保存');
        broadcastDmPrivacyUpdated({
          userId: currentUser.id,
          dmPolicy: res.dmPolicy,
          dmReadReceipts: res.dmReadReceipts,
        });
        if (res.dmReadReceipts && activePeerIdRef.current) {
          void loadThread(activePeerIdRef.current, true);
        }
      },
      onError: (err) => {
        if (!isMountedRef.current) return;
        setPrivacyError(
          err instanceof ApiError ? err.message : '保存隐私设置失败，请重试',
        );
      },
      onFinally: () => {
        if (isMountedRef.current) {
          setPrivacySaving(false);
        }
      },
    });
  };

  const loadConversations = React.useCallback(
    async (
      silent = false,
      boxOverride?: DmConversationBox,
      unreadOnlyOverride?: boolean,
    ) => {
      const targetBox = boxOverride ?? activeBoxRef.current;
      const targetUnreadOnly =
        targetBox === 'inbox'
          ? (unreadOnlyOverride ?? unreadOnlyRef.current)
          : false;
      if (!silent) {
        conversationsGenerationRef.current += 1;
        loadingMoreConversationsRef.current = false;
        setLoadingMoreConversations(false);
        setLoadMoreError(null);
        loadingListRef.current = true;
        setLoadingList(true);
        setListError(null);
      }
      const deduper = conversationsDeduperRef.current;
      const { seq, promise, isOwner } = deduper.acquire(() =>
        listConversations(undefined, undefined, targetBox, {
          unreadOnly: targetUnreadOnly,
        }),
      );
      try {
        const res = await promise;
        if (
          !isMountedRef.current ||
          !deduper.isCurrentSeq(seq) ||
          activeBoxRef.current !== targetBox ||
          (targetBox === 'inbox' && unreadOnlyRef.current !== targetUnreadOnly)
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
            { unreadOnly: targetUnreadOnly },
          );
          conversationsRef.current = applied.conversations;
          hasMoreConversationsRef.current = refreshed.hasMore;
          setConversations(applied.conversations);
          setHasMoreConversations(refreshed.hasMore);
          if (typeof res.requestCount === 'number') {
            setRequestCount(res.requestCount);
          }
          setListError(null);
          setInboxTotalUnread(applied.totalUnread);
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
          loadingListRef.current = false;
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
      if (nextBox !== 'inbox' && unreadOnlyRef.current) {
        unreadOnlyRef.current = false;
        setUnreadOnly(false);
      }
      conversationsRef.current = [];
      hasMoreConversationsRef.current = false;
      setActiveBox(nextBox);
      setConversations([]);
      setHasMoreConversations(false);
      setLoadingMoreConversations(false);
      setLoadMoreError(null);
      void loadConversations(
        false,
        nextBox,
        nextBox === 'inbox' ? unreadOnlyRef.current : false,
      );
    },
    [loadConversations],
  );

  const applyUnreadFilter = React.useCallback(
    (nextUnreadOnly: boolean) => {
      if (activeBoxRef.current !== 'inbox') return;
      if (nextUnreadOnly === unreadOnlyRef.current) return;
      conversationsDeduperRef.current.invalidate();
      conversationsGenerationRef.current += 1;
      loadingMoreConversationsRef.current = false;
      unreadOnlyRef.current = nextUnreadOnly;
      conversationsRef.current = [];
      hasMoreConversationsRef.current = false;
      setUnreadOnly(nextUnreadOnly);
      setConversations([]);
      setHasMoreConversations(false);
      setLoadingMoreConversations(false);
      setLoadMoreError(null);
      void loadConversations(false, 'inbox', nextUnreadOnly);
    },
    [loadConversations],
  );

  const handleToggleUnreadOnly = React.useCallback(() => {
    applyUnreadFilter(!unreadOnlyRef.current);
  }, [applyUnreadFilter]);

  const handleClearUnreadFilter = React.useCallback(() => {
    applyUnreadFilter(false);
  }, [applyUnreadFilter]);

  const handleLoadMoreConversations = React.useCallback(async () => {
    if (
      loadingListRef.current ||
      loadingMoreConversationsRef.current ||
      !hasMoreConversationsRef.current
    ) {
      return;
    }

    const generation = conversationsGenerationRef.current;
    const targetBox = activeBoxRef.current;
    const targetUnreadOnly =
      targetBox === 'inbox' ? unreadOnlyRef.current : false;
    const offset = conversationsRef.current.length;
    loadingMoreConversationsRef.current = true;
    setLoadingMoreConversations(true);
    setLoadMoreError(null);

    try {
      const res = await listConversations(
        CONVERSATIONS_PAGE_SIZE,
        offset,
        targetBox,
        { unreadOnly: targetUnreadOnly },
      );
      if (
        !isMountedRef.current ||
        generation !== conversationsGenerationRef.current ||
        activeBoxRef.current !== targetBox ||
        (targetBox === 'inbox' && unreadOnlyRef.current !== targetUnreadOnly)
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
      setInboxTotalUnread(res.totalUnread);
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
  }, []);

  const maybeAutoLoadMoreConversations = React.useCallback(
    (expected?: {
      generation: number;
      box: DmConversationBox;
      unreadOnly: boolean;
    }) => {
      if (!isMountedRef.current) return;
      if (
        expected &&
        expected.generation !== conversationsGenerationRef.current
      ) {
        return;
      }
      if (
        !shouldAutoLoadMoreConversations({
          activeBox: activeBoxRef.current,
          unreadOnly: unreadOnlyRef.current,
          conversationCount: conversationsRef.current.length,
          hasMoreConversations: hasMoreConversationsRef.current,
          loadingList: loadingListRef.current,
          loadingMoreConversations: loadingMoreConversationsRef.current,
          expectedBox: expected?.box,
          expectedUnreadOnly: expected?.unreadOnly,
        })
      ) {
        return;
      }
      void handleLoadMoreConversations();
    },
    [handleLoadMoreConversations],
  );

  const handleHighlightTermsChange = React.useCallback(
    (nextTerms: readonly string[]) => {
      setActiveHighlightTerms((prev) => {
        if (areSearchTermsEqual(prev, nextTerms)) return prev;
        return nextTerms.length === 0 ? EMPTY_HIGHLIGHT_TERMS : [...nextTerms];
      });
    },
    [],
  );

  const triggerMessageHighlight = React.useCallback(
    (messageId: string, terms: readonly string[]) => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      setHighlightedMessageId(messageId);
      handleHighlightTermsChange(terms);
      highlightTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) {
          setHighlightedMessageId((prev) => (prev === messageId ? null : prev));
        }
        highlightTimerRef.current = null;
      }, 3000);
    },
    [handleHighlightTermsChange],
  );

  const syncConversationReadReceipt = React.useCallback(
    (
      peerId: string,
      options?: {
        markLocalMessages?: boolean;
        markLocalConversation?: boolean;
        onConversationMissing?: () => void;
      },
    ) => {
      const markLocalMessages = options?.markLocalMessages ?? true;
      const markLocalConversation = options?.markLocalConversation ?? true;

      if (markLocalMessages) {
        setMessages((prev) => {
          const updated = markPeerMessagesReadLocally(
            prev,
            peerId,
            currentUser.id,
          );
          if (!updated.changed) return prev;
          messagesRef.current = updated.messages;
          return updated.messages;
        });
      }

      conversationsDeduperRef.current.markPeerReadWhileInFlight(peerId);

      if (markLocalConversation) {
        const localRead = markConversationReadLocally(
          conversationsRef.current,
          peerId,
          { removeIfUnreadOnly: unreadOnlyRef.current },
        );
        if (localRead.found) {
          if (localRead.unreadCleared) {
            conversationsRef.current = localRead.conversations;
            setConversations(localRead.conversations);
          }
          setInboxTotalUnread(localRead.totalUnread);
          onUnreadUpdated(localRead.totalUnread);
        } else {
          options?.onConversationMissing?.();
        }
      }

      const requestUserId = currentUser.id;
      const startContext = {
        generation: conversationsGenerationRef.current,
        box: activeBoxRef.current,
        unreadOnly: unreadOnlyRef.current,
      };
      void markConversationRead(peerId)
        .then((readRes) => {
          if (
            !isMountedRef.current ||
            currentUserIdRef.current !== requestUserId
          ) {
            return;
          }
          if (
            startContext.generation === conversationsGenerationRef.current &&
            activeBoxRef.current === startContext.box &&
            unreadOnlyRef.current === startContext.unreadOnly
          ) {
            const updated = markConversationReadLocally(
              conversationsRef.current,
              peerId,
              {
                removeIfUnreadOnly: unreadOnlyRef.current,
              },
            );
            if (updated.unreadCleared) {
              conversationsRef.current = updated.conversations;
              setConversations(updated.conversations);
            }
            if (updated.conversations.length === 0) {
              maybeAutoLoadMoreConversations(startContext);
            }
          }
          setInboxTotalUnread(readRes.totalUnread);
          onUnreadUpdated(readRes.totalUnread);
        })
        .catch(() => {});
    },
    [currentUser.id, maybeAutoLoadMoreConversations, onUnreadUpdated],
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
        const res = await getMessagesWith(peerId, 50, 0);
        if (!isMountedRef.current || seq !== threadSeqRef.current) return;
        setThreadRetryTarget(null);
        setActivePeer(res.peer);
        setBlockState(
          res.blockState ?? { isBlockedByMe: false, hasBlockedMe: false },
        );
        setCanMessagePeer(res.canMessage !== false);
        setDmBlockedReason(res.dmBlockedReason ?? null);
        setThreadReadReceiptsEnabled(res.readReceiptsEnabled !== false);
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
          syncConversationReadReceipt(peerId, {
            onConversationMissing: () => {
              if (
                shouldRefreshConversationsAfterThreadLoad({
                  foundInConversations: false,
                  messagesCount: res.messages.length,
                  hasInFlightConversations: deduper.isInFlight(),
                })
              ) {
                void loadConversations(true);
              }
            },
          });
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
    [currentUser.id, loadConversations, syncConversationReadReceipt],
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
        const res = await getMessagesWith(peerId, 50, 0, {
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
        setThreadReadReceiptsEnabled(res.readReceiptsEnabled !== false);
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
        ? await getMessagesWith(activePeerId, 50, 0, {
            beforeMessageId: oldestMsgId,
          })
        : await getMessagesWith(activePeerId, 50, offset);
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
      const res = await getMessagesWith(activePeerId, 50, 0, {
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
    handleHighlightTermsChange(EMPTY_HIGHLIGHT_TERMS);
    setHighlightedMessageId(null);
    void loadThread(activePeerId, false);
  }, [activePeerId, handleHighlightTermsChange, loadThread]);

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
    setThreadSearchOpen(false);
    setHighlightedMessageId(null);
    setActiveHighlightTerms(EMPTY_HIGHLIGHT_TERMS);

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

      syncConversationReadReceipt(peerId);
    },
    [currentUser.id, syncConversationReadReceipt],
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
            syncConversationReadReceipt(peerId, {
              markLocalMessages: true,
              markLocalConversation: false,
            });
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
          setInboxTotalUnread(event.totalUnread);
          onUnreadUpdated(event.totalUnread);
        }
      } else if (event.type === 'dm:state_updated') {
        setRequestCount(event.requestCount);
        setInboxTotalUnread(event.totalUnread);
        onUnreadUpdated(event.totalUnread);
        if (event.left) {
          const next = removeConversationByPeerId(
            conversationsRef.current,
            event.peerId,
          );
          if (next !== conversationsRef.current) {
            conversationsRef.current = next;
            setConversations(next);
            if (next.length === 0) {
              maybeAutoLoadMoreConversations();
            }
          }
          sidebarPaneRef.current?.removeConversationByPeerId(event.peerId);
          if (activePeerIdRef.current === event.peerId) {
            setActivePeerId(null);
          }
        } else {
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
              const next = removeConversationByPeerId(
                conversationsRef.current,
                event.peerId,
              );
              conversationsRef.current = next;
              setConversations(next);
              if (next.length === 0) {
                maybeAutoLoadMoreConversations();
              }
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
        }
      } else if (event.type === 'dm:read') {
        const updated = markConversationReadLocally(
          conversationsRef.current,
          event.peerId,
          {
            removeIfUnreadOnly: unreadOnlyRef.current,
          },
        );
        if (updated.unreadCleared) {
          conversationsRef.current = updated.conversations;
          setConversations(updated.conversations);
          if (updated.conversations.length === 0) {
            maybeAutoLoadMoreConversations();
          }
        }
        setInboxTotalUnread(event.totalUnread);
        onUnreadUpdated(event.totalUnread);
      } else if (event.type === 'dm:unread') {
        const foundInCurrent = conversationsRef.current.some(
          (conv) => conv.peer.id === event.peerId,
        );
        if (foundInCurrent) {
          setConversations((prev) => {
            const updated = markConversationUnreadLocally(
              prev,
              event.peerId,
              event.markedUnreadAt,
            );
            conversationsRef.current = updated.conversations;
            return updated.conversations;
          });
        } else if (activeBoxRef.current === 'inbox' && unreadOnlyRef.current) {
          void loadConversations(true, 'inbox', true);
        }
        setInboxTotalUnread(event.totalUnread);
        onUnreadUpdated(event.totalUnread);
      } else if (event.type === 'dm:read_all') {
        if (event.box === 'all' || event.box === activeBoxRef.current) {
          const next = markAllConversationsReadLocally(
            conversationsRef.current,
            {
              unreadOnly: unreadOnlyRef.current,
            },
          );
          conversationsRef.current = next;
          setConversations(next);
          if (unreadOnlyRef.current) {
            hasMoreConversationsRef.current = false;
            setHasMoreConversations(false);
            setLoadMoreError(null);
          }
          if (
            activePeerIdRef.current &&
            (event.box === 'all' ||
              (event.box === 'inbox' &&
                activeRequestStatusRef.current === 'accepted') ||
              (event.box === 'requests' &&
                activeRequestStatusRef.current === 'request'))
          ) {
            setMessages((prev) => {
              const updated = markPeerMessagesReadLocally(
                prev,
                activePeerIdRef.current ?? '',
                currentUser.id,
              );
              if (!updated.changed) return prev;
              messagesRef.current = updated.messages;
              return updated.messages;
            });
          }
        }
        setInboxTotalUnread(event.totalUnread);
        onUnreadUpdated(event.totalUnread);
      } else if (event.type === 'dm:peer_read') {
        if (
          activePeerId === event.peerId &&
          threadReadReceiptsEnabledRef.current
        ) {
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
        if (
          replyTargetByPeerRef.current[event.peerId]?.id === event.messageId
        ) {
          delete replyTargetByPeerRef.current[event.peerId];
          if (activePeerId === event.peerId) {
            setReplyTarget(null);
          }
        }
        if (activePeerId === event.peerId) {
          setMessages((prev) => {
            let changed = false;
            const recalledList = prev.map((m) => {
              if (m.id === event.messageId) {
                changed = true;
                return {
                  ...m,
                  content: '',
                  images: [],
                  sharedPost: null,
                  replyToMessageId: null,
                  replyTo: null,
                  reactions: [],
                  recalledAt: event.recalledAt,
                  isRead: true,
                };
              }
              return m;
            });
            const degraded = degradeDmReplyTargetsForMessage(
              recalledList,
              event.messageId,
              'recalled',
            );
            if (!changed && !degraded.changed) return prev;
            messagesRef.current = degraded.messages;
            return degraded.messages;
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
    maybeAutoLoadMoreConversations,
    onUnreadUpdated,
    syncConversationReadReceipt,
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
          const res = await unblockUser(id);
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
      const res = await acceptConversationRequest(peer.id);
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
      void markConversationRead(peer.id)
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
      const res = await declineConversationRequest(peerId);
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
              const restored = await restoreConversationRequest(peerId);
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
        ? await muteConversation(peer.id)
        : await unmuteConversation(peer.id);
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

  const handleRequestLeaveConversation = React.useCallback(
    (peer: { id: string; nickname: string }) => {
      setLeaveConversationError(null);
      setLeaveTargetPeer(peer);
    },
    [],
  );

  const handleLeaveConversationFromList = React.useCallback(
    (conversation: ConversationItem) => {
      handleRequestLeaveConversation({
        id: conversation.peer.id,
        nickname: conversation.peer.nickname,
      });
    },
    [handleRequestLeaveConversation],
  );

  const handleConfirmLeaveConversation = React.useCallback(async () => {
    if (!leaveTargetPeer || leavingConversation) return;
    const target = leaveTargetPeer;
    setLeavingConversation(true);
    setLeaveConversationError(null);
    try {
      const res = await leaveConversation(target.id);
      if (!isMountedRef.current) return;
      setLeaveTargetPeer(null);
      setLeaveConversationError(null);
      setRequestCount(res.requestCount);
      onUnreadUpdated(res.totalUnread);
      const next = removeConversationByPeerId(
        conversationsRef.current,
        target.id,
      );
      conversationsRef.current = next;
      setConversations(next);
      if (next.length === 0) {
        maybeAutoLoadMoreConversations();
      }
      sidebarPaneRef.current?.removeConversationByPeerId(target.id);
      if (activePeerIdRef.current === target.id) {
        setActivePeerId(null);
      }
      showToast(`已删除与 ${target.nickname} 的会话`, { variant: 'success' });
    } catch (err) {
      if (isMountedRef.current) {
        setLeaveConversationError(
          err instanceof ApiError ? err.message : '删除会话失败，请稍后重试',
        );
      }
    } finally {
      if (isMountedRef.current) {
        setLeavingConversation(false);
      }
    }
  }, [
    leaveTargetPeer,
    leavingConversation,
    maybeAutoLoadMoreConversations,
    onUnreadUpdated,
    showToast,
  ]);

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

  const handleToggleReaction = React.useCallback(
    async (msg: DirectMessageItem, emoji: string) => {
      if (
        !canReactToDmMessage({
          recalledAt: msg.recalledAt,
          canMessagePeer: canMessagePeerRef.current,
          isBlockedByMe: blockStateRef.current.isBlockedByMe,
          hasBlockedMe: blockStateRef.current.hasBlockedMe,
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
          ? await removeMessageReaction(msg.id, emoji)
          : await addMessageReaction(msg.id, emoji);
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
    },
    [],
  );

  const handleToggleReactionPicker = React.useCallback((msgId: string) => {
    setOpenReactionPickerMsgId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleOpenLightbox = React.useCallback(
    (images: Array<{ url: string; alt: string }>, initialIndex: number) => {
      setLightboxState({
        open: true,
        images,
        initialIndex,
      });
    },
    [],
  );

  const handleRequestDeleteMessage = React.useCallback(
    (msg: DirectMessageItem) => {
      setDeleteMsgError(null);
      setDeleteTargetMsg(msg);
    },
    [],
  );

  const handleReportMessage = React.useCallback((msg: DirectMessageItem) => {
    const peer = activePeerRef.current;
    if (!peer) return;
    const msgImages =
      !msg.recalledAt && Array.isArray(msg.images) ? msg.images : [];
    setReportTarget({
      targetType: 'message',
      targetId: msg.id,
      targetAuthorId: peer.id,
      targetAuthorNickname: peer.nickname,
      targetAuthorIsOfficial: peer.isOfficial,
      previewText:
        msg.content ||
        (msgImages.length > 0
          ? '[图片]'
          : msg.sharedPost?.contentPreview || '私信消息'),
    });
  }, []);

  const handleRecallMessage = React.useCallback(
    async (msg: DirectMessageItem) => {
      if (busyActionMsgIdRef.current === msg.id) return;
      setBusyActionMsgId(msg.id);
      setThreadError(null);
      try {
        const res = await recallMessage(msg.id);
        if (!isMountedRef.current) return;
        setMessages((prev) => {
          const recalledList = prev.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  content: '',
                  images: [],
                  sharedPost: null,
                  replyToMessageId: null,
                  replyTo: null,
                  reactions: [],
                  recalledAt: res.recalledAt,
                  isRead: true,
                }
              : m,
          );
          const { messages: next } = degradeDmReplyTargetsForMessage(
            recalledList,
            msg.id,
            'recalled',
          );
          messagesRef.current = next;
          return next;
        });
        const currentPeerId = activePeerIdRef.current;
        if (
          currentPeerId &&
          replyTargetByPeerRef.current[currentPeerId]?.id === msg.id
        ) {
          delete replyTargetByPeerRef.current[currentPeerId];
          setReplyTarget(null);
        }
        sidebarPaneRef.current?.removeMessageById(msg.id);
        threadSearchBarRef.current?.removeMessageById(msg.id);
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
    },
    [loadConversations],
  );

  const handleDeleteMessageForSelf = async (msg: DirectMessageItem) => {
    if (deletingMsg || busyActionMsgId === msg.id) return;
    setDeletingMsg(true);
    setBusyActionMsgId(msg.id);
    setDeleteMsgError(null);
    setThreadError(null);
    try {
      const res = await deleteMessageForSelf(msg.id);
      if (!isMountedRef.current) return;
      setMessages((prev) => {
        const filtered = prev.filter((m) => m.id !== msg.id);
        const { messages: next } = degradeDmReplyTargetsForMessage(
          filtered,
          msg.id,
          'unavailable',
        );
        messagesRef.current = next;
        return next;
      });
      const currentPeerId = activePeerIdRef.current;
      if (
        currentPeerId &&
        replyTargetByPeerRef.current[currentPeerId]?.id === msg.id
      ) {
        delete replyTargetByPeerRef.current[currentPeerId];
        setReplyTarget(null);
      }
      sidebarPaneRef.current?.removeMessageById(msg.id);
      threadSearchBarRef.current?.removeMessageById(msg.id);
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

  const handleSelectPeer = React.useCallback((peerId: string) => {
    setActivePeerId(peerId);
  }, []);

  const handleReloadList = React.useCallback(() => {
    void loadConversations(false);
  }, [loadConversations]);

  const handleReconnectNow = React.useCallback(() => {
    realtimeClient.reconnectNow();
  }, []);

  const handleRefreshMessages = React.useCallback(() => {
    handleReloadList();
    const currentPeerId = activePeerIdRef.current;
    if (currentPeerId) {
      void loadThread(currentPeerId, !hasNewerMessagesRef.current);
    }
  }, [handleReloadList, loadThread]);

  const handleToggleConversationUnread = React.useCallback(
    async (
      conversation: Pick<
        ConversationItem,
        'peer' | 'unreadCount' | 'markedUnread'
      >,
    ) => {
      const peerId = conversation.peer.id;
      if (togglingUnreadPeerIdRef.current) return;
      const isCurrentlyUnread =
        conversation.unreadCount > 0 || Boolean(conversation.markedUnread);
      const startContext = {
        generation: conversationsGenerationRef.current,
        box: activeBoxRef.current,
        unreadOnly: unreadOnlyRef.current,
      };
      togglingUnreadPeerIdRef.current = peerId;
      setTogglingUnreadPeerId(peerId);
      try {
        if (isCurrentlyUnread) {
          const res = await markConversationRead(peerId);
          if (!isMountedRef.current) return;
          if (
            startContext.generation === conversationsGenerationRef.current &&
            activeBoxRef.current === startContext.box &&
            unreadOnlyRef.current === startContext.unreadOnly
          ) {
            const updated = markConversationReadLocally(
              conversationsRef.current,
              peerId,
              {
                removeIfUnreadOnly: unreadOnlyRef.current,
              },
            );
            conversationsRef.current = updated.conversations;
            setConversations(updated.conversations);
            if (updated.conversations.length === 0) {
              maybeAutoLoadMoreConversations(startContext);
            }
          }
          if (activePeerIdRef.current === peerId) {
            setMessages((prev) => {
              const updated = markPeerMessagesReadLocally(
                prev,
                peerId,
                currentUser.id,
              );
              if (!updated.changed) return prev;
              messagesRef.current = updated.messages;
              return updated.messages;
            });
          }
          setInboxTotalUnread(res.totalUnread);
          onUnreadUpdated(res.totalUnread);
          showToast('已标为已读', { variant: 'info', duration: 2500 });
        } else {
          const res = await markConversationUnread(peerId);
          if (!isMountedRef.current) return;
          if (
            startContext.generation === conversationsGenerationRef.current &&
            activeBoxRef.current === startContext.box &&
            unreadOnlyRef.current === startContext.unreadOnly
          ) {
            const updated = markConversationUnreadLocally(
              conversationsRef.current,
              peerId,
              res.markedUnreadAt,
            );
            if (updated.found) {
              conversationsRef.current = updated.conversations;
              setConversations(updated.conversations);
            } else if (
              activeBoxRef.current === 'inbox' &&
              unreadOnlyRef.current
            ) {
              void loadConversations(true, 'inbox', true);
            }
          }
          if (activePeerIdRef.current === peerId) {
            activePeerIdRef.current = null;
            setActivePeerId(null);
          }
          setInboxTotalUnread(res.totalUnread);
          onUnreadUpdated(res.totalUnread);
          showToast('已标为未读', { variant: 'info', duration: 2500 });
        }
      } catch (err) {
        if (isMountedRef.current) {
          showToast(
            err instanceof ApiError
              ? err.message
              : isCurrentlyUnread
                ? '标为已读失败，请稍后重试'
                : '标为未读失败，请稍后重试',
            { variant: 'error' },
          );
        }
      } finally {
        togglingUnreadPeerIdRef.current = null;
        if (isMountedRef.current) {
          setTogglingUnreadPeerId(null);
        }
      }
    },
    [
      currentUser.id,
      loadConversations,
      maybeAutoLoadMoreConversations,
      onUnreadUpdated,
      showToast,
    ],
  );

  const handleMarkAllRead = React.useCallback(async () => {
    if (markingAllReadRef.current || activeBoxRef.current !== 'inbox') return;
    markingAllReadRef.current = true;
    setMarkingAllRead(true);
    try {
      const res = await markAllConversationsRead('inbox');
      if (!isMountedRef.current) return;
      const next = markAllConversationsReadLocally(conversationsRef.current, {
        unreadOnly: unreadOnlyRef.current,
      });
      conversationsRef.current = next;
      setConversations(next);
      if (unreadOnlyRef.current) {
        hasMoreConversationsRef.current = false;
        setHasMoreConversations(false);
        setLoadMoreError(null);
      }
      if (
        activePeerIdRef.current &&
        activeRequestStatusRef.current === 'accepted'
      ) {
        setMessages((prev) => {
          const updated = markPeerMessagesReadLocally(
            prev,
            activePeerIdRef.current ?? '',
            currentUser.id,
          );
          if (!updated.changed) return prev;
          messagesRef.current = updated.messages;
          return updated.messages;
        });
      }
      setInboxTotalUnread(res.totalUnread);
      onUnreadUpdated(res.totalUnread);
      showToast('已将全部私信标为已读', { variant: 'success', duration: 3000 });
    } catch (err) {
      if (isMountedRef.current) {
        showToast(
          err instanceof ApiError ? err.message : '全部已读失败，请稍后重试',
          { variant: 'error' },
        );
      }
    } finally {
      markingAllReadRef.current = false;
      if (isMountedRef.current) {
        setMarkingAllRead(false);
      }
    }
  }, [currentUser.id, onUnreadUpdated, showToast]);

  const handleOpenNewDm = React.useCallback(() => {
    setNewDmOpen(true);
  }, []);

  const handleCloseThreadSearch = React.useCallback(() => {
    setThreadSearchOpen(false);
    handleHighlightTermsChange(EMPTY_HIGHLIGHT_TERMS);
  }, [handleHighlightTermsChange]);

  const handleToggleThreadSearch = React.useCallback(() => {
    setThreadSearchOpen((prev) => {
      const next = !prev;
      if (!next) {
        handleHighlightTermsChange(EMPTY_HIGHLIGHT_TERMS);
      }
      return next;
    });
  }, [handleHighlightTermsChange]);

  const handleReplyMessage = React.useCallback(
    (msg: DirectMessageItem) => {
      const peerId = activePeerIdRef.current;
      if (!peerId || msg.recalledAt) return;
      const summary = buildPendingDmReplySummary({
        message: msg,
        currentUserId: currentUser.id,
        currentUserNickname: currentUser.nickname,
        peerNickname: activePeerRef.current?.nickname ?? '对方',
      });
      replyTargetByPeerRef.current[peerId] = summary;
      setReplyTarget(summary);
    },
    [currentUser.id, currentUser.nickname],
  );

  const handleCancelReply = React.useCallback(() => {
    const peerId = activePeerIdRef.current;
    if (peerId) {
      delete replyTargetByPeerRef.current[peerId];
    }
    setReplyTarget(null);
  }, []);

  const handleJumpToReplyTarget = React.useCallback(
    (messageId: string) => {
      const peerId = activePeerIdRef.current;
      if (!peerId) return;
      jumpToMessage(peerId, messageId, EMPTY_HIGHLIGHT_TERMS);
    },
    [jumpToMessage],
  );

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

      const replyToMessageId =
        replyTargetByPeerRef.current[targetPeerId]?.id ?? null;

      setSending(true);
      setThreadError(null);
      try {
        const res = await sendMessage(
          targetPeerId,
          text,
          imagesToSend,
          replyToMessageId,
        );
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
          setReplyTarget(null);
        }
        delete replyTargetByPeerRef.current[targetPeerId];
        delete draftsByPeerRef.current[targetPeerId];
        revokePendingImageItems(pendingImagesByPeerRef.current[targetPeerId]);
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
      !unreadOnly &&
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
    unreadOnly,
  ]);

  const canMarkAllRead = React.useMemo(
    () =>
      activeBox === 'inbox' &&
      (inboxTotalUnread > 0 ||
        conversations.some(
          (conv) => conv.unreadCount > 0 || Boolean(conv.markedUnread),
        )),
    [activeBox, conversations, inboxTotalUnread],
  );

  const activeConversation = React.useMemo(
    () =>
      activePeer
        ? (conversations.find((conv) => conv.peer.id === activePeer.id) ?? null)
        : null,
    [activePeer, conversations],
  );

  const canToggleActiveConversationUnread = Boolean(
    activePeer &&
      activeRequestStatus === 'accepted' &&
      (activeConversation || messages.length > 0),
  );

  const isActiveConversationUnread = Boolean(
    (activeConversation &&
      (activeConversation.unreadCount > 0 ||
        activeConversation.markedUnread)) ||
      messages.some((m) => m.receiverId === currentUser.id && !m.isRead),
  );

  const handleToggleActiveConversationUnread = React.useCallback(() => {
    if (!activePeer || !canToggleActiveConversationUnread) return;
    void handleToggleConversationUnread(
      activeConversation ?? {
        peer: activePeer,
        unreadCount: isActiveConversationUnread ? 1 : 0,
        markedUnread: false,
      },
    );
  }, [
    activeConversation,
    activePeer,
    canToggleActiveConversationUnread,
    handleToggleConversationUnread,
    isActiveConversationUnread,
  ]);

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

                    <div className="mt-2.5 border-t border-line-subtle pt-2.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={dmReadReceipts}
                        data-testid="dm-read-receipts-toggle"
                        disabled={privacySaving}
                        onClick={() => void handleToggleDmReadReceipts()}
                        className="flex w-full items-start justify-between gap-2.5 rounded-xl border border-line-subtle bg-surface-subtle/50 px-3 py-2 text-left transition hover:border-line-strong hover:bg-surface-muted/60 disabled:opacity-60"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink-primary">
                            发送已读回执
                          </p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                            {DM_READ_RECEIPTS_DESCRIPTION}
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
                            dmReadReceipts ? 'bg-accent' : 'bg-line-strong',
                          )}
                        >
                          <span
                            className={cn(
                              'h-4 w-4 rounded-full bg-surface shadow-sm transition-transform',
                              dmReadReceipts
                                ? 'translate-x-4'
                                : 'translate-x-0',
                            )}
                          />
                        </span>
                      </button>
                    </div>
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

      <MessagesConnectionBanner
        connectionStatus={connectionStatus}
        hasActivePeer={hasActivePeer}
        onReconnectNow={handleReconnectNow}
        onRefreshMessages={handleRefreshMessages}
      />

      <div
        className={cn(
          'grid grid-cols-1 overflow-hidden border-line-subtle bg-surface shadow-card md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] md:rounded-3xl md:border',
          hasActivePeer
            ? 'min-h-0 flex-1 grid-rows-[minmax(0,1fr)] rounded-none border-0'
            : 'min-h-[420px] rounded-2xl border',
        )}
      >
        {/* Conversation list pane */}
        <DmSidebarPane
          ref={sidebarPaneRef}
          currentUserId={currentUser.id}
          activeBox={activeBox}
          requestCount={requestCount}
          unreadOnly={unreadOnly}
          canMarkAllRead={canMarkAllRead}
          markingAllRead={markingAllRead}
          hasActivePeer={hasActivePeer}
          activePeerId={activePeerId}
          displayConversations={displayConversations}
          loadingList={loadingList}
          listError={listError}
          hasMoreConversations={hasMoreConversations}
          loadingMoreConversations={loadingMoreConversations}
          loadMoreError={loadMoreError}
          onSwitchBox={handleSwitchBox}
          onToggleUnreadOnly={handleToggleUnreadOnly}
          onClearUnreadFilter={handleClearUnreadFilter}
          onMarkAllRead={handleMarkAllRead}
          onSelectPeer={handleSelectPeer}
          onLeaveConversation={handleLeaveConversationFromList}
          onToggleConversationUnread={handleToggleConversationUnread}
          togglingUnreadPeerId={togglingUnreadPeerId}
          onJumpToMessage={jumpToMessage}
          onReloadList={handleReloadList}
          onLoadMoreConversations={handleLoadMoreConversations}
          onOpenNewDm={handleOpenNewDm}
        />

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
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="min-w-0 truncate text-sm font-bold text-ink-primary">
                            {activePeer.nickname}
                          </p>
                          <UserIdentityBadges
                            isOfficial={activePeer.isOfficial}
                            officialBadge={activePeer.officialBadge}
                            isBot={activePeer.isBot}
                            size="sm"
                          />
                        </div>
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
                      onClick={handleToggleThreadSearch}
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
                    <LazyDmSafetyActionMenu
                      ariaLabel="会话安全操作"
                      triggerTestId="dm-safety-menu"
                      threadUnreadTestId="dm-safety-menu-toggle-unread"
                      isThreadUnread={isActiveConversationUnread}
                      threadUnreadDisabled={
                        togglingUnreadPeerId === activePeer.id
                      }
                      threadMarkUnreadLabel="标为未读"
                      threadMarkReadLabel="标为已读"
                      onMarkThreadUnread={
                        canToggleActiveConversationUnread
                          ? handleToggleActiveConversationUnread
                          : undefined
                      }
                      onMarkThreadRead={
                        canToggleActiveConversationUnread
                          ? handleToggleActiveConversationUnread
                          : undefined
                      }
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
                      deleteLabel="删除会话"
                      deleteTestId="dm-safety-menu-leave"
                      onDelete={() => {
                        handleRequestLeaveConversation({
                          id: activePeer.id,
                          nickname: activePeer.nickname,
                        });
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
                      onErrorToast={(message) =>
                        showToast(message, { variant: 'error' })
                      }
                    />
                  </>
                )}
              </div>

              {threadSearchOpen && activePeer && (
                <DmThreadSearchBar
                  ref={threadSearchBarRef}
                  activePeerId={activePeer.id}
                  activePeerNickname={activePeer.nickname}
                  currentUserId={currentUser.id}
                  onHighlightTermsChange={handleHighlightTermsChange}
                  onJumpToMessage={jumpToMessage}
                  onClose={handleCloseThreadSearch}
                />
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
                      <DmMessageList
                        messages={messages}
                        currentUserId={currentUser.id}
                        hasActivePeer={Boolean(activePeer)}
                        canMessagePeer={canMessagePeer}
                        isBlockedByMe={blockState.isBlockedByMe}
                        hasBlockedMe={blockState.hasBlockedMe}
                        activeRequestStatus={activeRequestStatus}
                        readReceiptsEnabled={threadReadReceiptsEnabled}
                        selfReadReceiptsEnabled={dmReadReceipts}
                        recallClockNowMs={recallClockNowMs}
                        openReactionPickerMsgId={openReactionPickerMsgId}
                        busyActionMsgId={busyActionMsgId}
                        highlightedMessageId={highlightedMessageId}
                        activeHighlightTerms={activeHighlightTerms}
                        reactionPickerRef={reactionPickerRef}
                        onOpenPost={onOpenPost}
                        onOpenLightbox={handleOpenLightbox}
                        onReplyMessage={handleReplyMessage}
                        onJumpToReplyTarget={handleJumpToReplyTarget}
                        onToggleReaction={handleToggleReaction}
                        onToggleReactionPicker={handleToggleReactionPicker}
                        onRecallMessage={handleRecallMessage}
                        onRequestDeleteMessage={handleRequestDeleteMessage}
                        onReportMessage={handleReportMessage}
                      />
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
                  replyTarget={replyTarget}
                  onCancelReply={handleCancelReply}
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

      {newDmOpen && (
        <LazyDialogBoundary
          resetKeys={[newDmOpen]}
          onClose={() => setNewDmOpen(false)}
        >
          <LazyNewDmDialog
            open={newDmOpen}
            onOpenChange={setNewDmOpen}
            onSelectUser={(userId) => {
              setActivePeerId(userId);
            }}
          />
        </LazyDialogBoundary>
      )}

      {confirmDeclineOpen && (
        <LazyDialogBoundary
          resetKeys={['decline', activePeer?.id]}
          onClose={() => {
            if (
              !canChangeConfirmDialogOpen(
                false,
                requestActionBusy === 'decline',
              )
            ) {
              return;
            }
            setConfirmDeclineOpen(false);
            setDeclineError(null);
          }}
        >
          <LazyConfirmDialog
            open={confirmDeclineOpen}
            onOpenChange={(open) => {
              if (
                !canChangeConfirmDialogOpen(
                  open,
                  requestActionBusy === 'decline',
                )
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
        </LazyDialogBoundary>
      )}

      {confirmBlockOpen && (
        <LazyDialogBoundary
          resetKeys={['block', activePeer?.id]}
          onClose={() => {
            if (!canChangeConfirmDialogOpen(false, blocking)) return;
            setConfirmBlockOpen(false);
            setBlockError(null);
          }}
        >
          <LazyConfirmDialog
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
                await blockUser(activePeer.id);
                emitSafetySync({
                  userId: activePeer.id,
                  action: 'block',
                  nickname: activePeer.nickname,
                });
                setConfirmBlockOpen(false);
              } catch (err) {
                setBlockError(
                  err instanceof ApiError ? err.message : '拉黑失败',
                );
              } finally {
                setBlocking(false);
              }
            }}
          />
        </LazyDialogBoundary>
      )}

      {Boolean(deleteTargetMsg) && (
        <LazyDialogBoundary
          resetKeys={['delete-msg', deleteTargetMsg?.id]}
          onClose={() => {
            if (!deletingMsg) {
              setDeleteTargetMsg(null);
              setDeleteMsgError(null);
            }
          }}
        >
          <LazyConfirmDialog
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
          </LazyConfirmDialog>
        </LazyDialogBoundary>
      )}

      {Boolean(leaveTargetPeer) && (
        <LazyDialogBoundary
          resetKeys={['leave-conv', leaveTargetPeer?.id]}
          onClose={() => {
            if (!canChangeConfirmDialogOpen(false, leavingConversation)) {
              return;
            }
            setLeaveTargetPeer(null);
            setLeaveConversationError(null);
          }}
        >
          <LazyConfirmDialog
            open={Boolean(leaveTargetPeer)}
            onOpenChange={(open) => {
              if (!canChangeConfirmDialogOpen(open, leavingConversation)) {
                return;
              }
              if (!open) {
                setLeaveTargetPeer(null);
                setLeaveConversationError(null);
              }
            }}
            title={`确认删除与 ${leaveTargetPeer?.nickname || '该用户'} 的会话？`}
            description="删除后将清空当前账号中该会话的历史消息并将其移出收件箱，对方聊天记录不受影响。双方后续互发新消息时，会话会重新出现。"
            confirmLabel="确认删除"
            cancelLabel="取消"
            variant="destructive"
            loading={leavingConversation}
            error={leaveConversationError}
            testId="dm-leave-conversation-confirm-dialog"
            onConfirm={handleConfirmLeaveConversation}
          />
        </LazyDialogBoundary>
      )}

      {Boolean(reportTarget) && (
        <LazyDialogBoundary
          resetKeys={[reportTarget?.targetType, reportTarget?.targetId]}
          onClose={() => setReportTarget(null)}
        >
          <LazyReportDialog
            open={Boolean(reportTarget)}
            target={reportTarget}
            onOpenChange={(open) => {
              if (!open) setReportTarget(null);
            }}
            onViewReports={
              onOpenSafetyLists ? () => onOpenSafetyLists('reports') : undefined
            }
          />
        </LazyDialogBoundary>
      )}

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
