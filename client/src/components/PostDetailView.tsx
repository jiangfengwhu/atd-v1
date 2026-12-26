import {
  type CommentSortMode,
  DEFAULT_COMMENT_SORT,
  mergeCommentsBySort,
  normalizeCommentSort,
} from '@shared/comments';
import { extractHashtagsFromContent } from '@shared/hashtags';
import {
  formatLanguageLabel,
  formatLanguageShortLabel,
} from '@shared/languages';
import {
  formatPinActionLabel,
  formatPinnedQuotaFullMessage,
  isPinnedQuotaFull,
  MAX_PINNED_POSTS,
} from '@shared/pinned-posts';
import {
  ArrowLeft,
  AtSign,
  Ban,
  Bell,
  BellOff,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  FolderPlus,
  Globe,
  Hash,
  Heart,
  History,
  Home,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  RefreshCw,
  Repeat2,
  Share2,
  Trash2,
  UserCheck,
  Users,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { HashtagText } from '@/components/HashtagText';
import {
  getLazyMenuErrorMessage,
  LazyDialogBoundary,
  LazyMenuBoundary,
  LazySectionBoundary,
} from '@/components/LazyBoundaries';
import { LinkPreview } from '@/components/LinkPreview';
import type { MuteTarget } from '@/components/MuteOptionsDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import {
  normalizePostImages,
  PostImagesGrid,
} from '@/components/PostImagesGrid';
import {
  getPostSummaryTitle,
  RelatedPostsList,
} from '@/components/post-detail/RelatedPostsList';
import {
  QuotedPostCard,
  toQuotedPostSummary,
} from '@/components/QuotedPostCard';
import type { ReportTarget } from '@/components/ReportDialog';
import type { RepostMenuProps } from '@/components/RepostMenu';
import type { SafetyActionMenuProps } from '@/components/SafetyActionMenu';
import type { SharePostMenuProps } from '@/components/SharePostMenu';
import {
  TICKET_STATUS_META,
  TicketStatusBadge,
} from '@/components/TicketStatusBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  applyOptimisticToggleOnPost,
  applyPostSyncToList,
  type PostSyncState,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import { useThreadMuteToggle } from '@/hooks/useThreadMuteToggle';
import { adminMe } from '@/lib/adminApi';
import {
  ApiError,
  api,
  type CommentItem,
  type CommentPagination,
  type FeedbackTicketStatus,
  type PollSummary,
  type PostInteractionTab,
  type PostItem,
  type QuotedPostSummary,
  type ShareChannel,
  type TrendingTopicItem,
  type UserProfile,
} from '@/lib/api';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { getPerfHook } from '@/lib/perfHook';
import {
  loadRelatedPostsParallel,
  type PostDetailUpdateMeta,
} from '@/lib/postDetailOrchestration';
import { resolvePinnedPostIds } from '@/lib/postSync';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import { getReplyPolicyOption } from '@/lib/replyPolicy';
import {
  buildPostHref,
  buildTopicHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';
import {
  applyThreadMuteStateToPosts,
  emitSafetySync,
  isBulkSafetyImportAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import { getPrimaryPreviewUrl } from '@/lib/urlParser';
import { cn, formatRelativeTime, isPostEdited } from '@/lib/utils';

const COMMENT_PAGE_SIZE = 30;

const loadCommentComposer = () =>
  import('@/components/post-detail/CommentComposer');
const loadInlineReplyComposer = () =>
  import('@/components/post-detail/InlineReplyComposer');
const loadConfirmDialog = () => import('@/components/ConfirmDialog');
const loadMuteOptionsDialog = () => import('@/components/MuteOptionsDialog');
const loadPostEditHistoryDialog = () =>
  import('@/components/PostEditHistoryDialog');
const loadPostEditorForm = () => import('@/components/PostEditorForm');
const loadPostInteractionsDialog = () =>
  import('@/components/PostInteractionsDialog');
const loadPostPollCard = () => import('@/components/PostPollCard');
const loadReportDialog = () => import('@/components/ReportDialog');
const loadRepostMenu = () => import('@/components/RepostMenu');
const loadSafetyActionMenu = () => import('@/components/SafetyActionMenu');
const loadSharePostMenu = () => import('@/components/SharePostMenu');

const LazyCommentComposer = React.lazy(() =>
  loadCommentComposer().then((m) => ({ default: m.CommentComposer })),
);
const LazyInlineReplyComposer = React.lazy(() =>
  loadInlineReplyComposer().then((m) => ({ default: m.InlineReplyComposer })),
);
const LazyConfirmDialog = React.lazy(() =>
  loadConfirmDialog().then((m) => ({ default: m.ConfirmDialog })),
);
const LazyMuteOptionsDialog = React.lazy(() =>
  loadMuteOptionsDialog().then((m) => ({ default: m.MuteOptionsDialog })),
);
const LazyPostEditHistoryDialog = React.lazy(() =>
  loadPostEditHistoryDialog().then((m) => ({
    default: m.PostEditHistoryDialog,
  })),
);
const LazyPostEditorForm = React.lazy(() =>
  loadPostEditorForm().then((m) => ({ default: m.PostEditorForm })),
);
const LazyPostInteractionsDialog = React.lazy(() =>
  loadPostInteractionsDialog().then((m) => ({
    default: m.PostInteractionsDialog,
  })),
);
const LazyPostPollCard = React.lazy(() =>
  loadPostPollCard().then((m) => ({ default: m.PostPollCard })),
);
const LazyReportDialog = React.lazy(() =>
  loadReportDialog().then((m) => ({ default: m.ReportDialog })),
);
const LazyRepostMenu = React.lazy(() =>
  loadRepostMenu().then((m) => ({ default: m.RepostMenu })),
);
const LazySafetyActionMenu = React.lazy(() =>
  loadSafetyActionMenu().then((m) => ({ default: m.SafetyActionMenu })),
);
const LazySharePostMenu = React.lazy(() =>
  loadSharePostMenu().then((m) => ({ default: m.SharePostMenu })),
);

function LazyDetailRepostMenu(
  props: RepostMenuProps & { onToast?: ShowToastFn },
) {
  const [activated, setActivated] = React.useState(false);
  const { onToast, ...menuProps } = props;
  const { post, triggerVariant = 'card' } = menuProps;
  const reposted = Boolean(post.repostedByMe);
  const isFollowersOnly = post.visibility === 'followers';
  const totalCount = (post.repostsCount ?? 0) + (post.quotesCount ?? 0);
  const ariaLabel = isFollowersOnly
    ? '仅关注者动态（不可转发，仅限仅关注者引用）'
    : reposted
      ? '已转发，打开转发菜单'
      : '转发';
  const buttonTitle = isFollowersOnly
    ? '仅关注者动态不支持转发，且不可公开引用'
    : (post.quoteDisabledReason ?? undefined);
  const buttonClassName = cn(
    triggerVariant === 'detail'
      ? 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
      : 'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
    isFollowersOnly
      ? 'text-ink-muted hover:bg-surface-subtle hover:text-ink-secondary'
      : reposted
        ? triggerVariant === 'detail'
          ? 'border-success-border bg-success-bg font-semibold text-success-fg hover:bg-success-bg/80'
          : 'bg-success-bg font-semibold text-success-fg'
        : triggerVariant === 'detail'
          ? ''
          : 'hover:bg-success-bg hover:text-success-fg',
  );
  const iconClassName = triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        title={buttonTitle}
        data-testid={`repost-trigger-${post.id}`}
        onPointerEnter={() => {
          void loadRepostMenu().catch(() => {});
        }}
        onFocus={() => {
          void loadRepostMenu().catch(() => {});
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className={buttonClassName}
      >
        <Repeat2 className={iconClassName} />
        <span className="tabular-nums">{totalCount}</span>
      </button>
    </div>
  );

  const loadingButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        disabled
        aria-busy="true"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        title={buttonTitle}
        data-testid={`repost-trigger-${post.id}`}
        onClick={(e) => e.stopPropagation()}
        className={cn(buttonClassName, 'cursor-wait opacity-80')}
      >
        <Loader2 className={cn(iconClassName, 'animate-spin')} />
        <span className="tabular-nums">{totalCount}</span>
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <LazyMenuBoundary
      fallback={idleButton}
      resetKeys={[post.id]}
      onError={(_error, chunkError) => {
        setActivated(false);
        onToast?.(getLazyMenuErrorMessage(chunkError), 'error');
      }}
    >
      <React.Suspense fallback={loadingButton}>
        <LazyRepostMenu {...menuProps} defaultOpen />
      </React.Suspense>
    </LazyMenuBoundary>
  );
}

function LazyDetailSharePostMenu(props: SharePostMenuProps) {
  const [activated, setActivated] = React.useState(false);
  const { post, triggerVariant = 'card', onToast } = props;
  const buttonClassName = cn(
    triggerVariant === 'detail'
      ? 'inline-flex h-8 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
      : 'inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg',
  );
  const iconClassName = triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        aria-label="分享"
        aria-haspopup="menu"
        aria-expanded={false}
        onPointerEnter={() => {
          void loadSharePostMenu().catch(() => {});
        }}
        onFocus={() => {
          void loadSharePostMenu().catch(() => {});
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className={buttonClassName}
      >
        <Share2 className={iconClassName} />
        <span className="tabular-nums">{post.sharesCount ?? 0}</span>
      </button>
    </div>
  );

  const loadingButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        disabled
        aria-busy="true"
        aria-label="分享"
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={(e) => e.stopPropagation()}
        className={cn(buttonClassName, 'cursor-wait opacity-80')}
      >
        <Loader2 className={cn(iconClassName, 'animate-spin')} />
        <span className="tabular-nums">{post.sharesCount ?? 0}</span>
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <LazyMenuBoundary
      fallback={idleButton}
      resetKeys={[post.id]}
      onError={(_error, chunkError) => {
        setActivated(false);
        onToast?.(getLazyMenuErrorMessage(chunkError), 'error');
      }}
    >
      <React.Suspense fallback={loadingButton}>
        <LazySharePostMenu {...props} defaultOpen />
      </React.Suspense>
    </LazyMenuBoundary>
  );
}

function LazyDetailSafetyActionMenu(
  props: SafetyActionMenuProps & { onToast?: ShowToastFn },
) {
  const [activated, setActivated] = React.useState(false);
  const { onToast, ...menuProps } = props;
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
        onToast?.(getLazyMenuErrorMessage(chunkError), 'error');
      }}
    >
      <React.Suspense fallback={loadingButton}>
        <LazySafetyActionMenu {...menuProps} defaultOpen />
      </React.Suspense>
    </LazyMenuBoundary>
  );
}

const INITIAL_COMMENT_PAGINATION: CommentPagination = {
  totalTopLevel: 0,
  hiddenTopLevelCount: 0,
  sort: DEFAULT_COMMENT_SORT,
  hasMore: false,
  nextCursor: null,
};

const COMMENT_SORT_OPTIONS: Array<{
  value: CommentSortMode;
  label: string;
}> = [
  { value: 'oldest', label: '最早' },
  { value: 'newest', label: '最新' },
  { value: 'following_first', label: '关注优先' },
];

export { getPostSummaryTitle };

interface PostDetailViewProps {
  postId: string;
  targetCommentId?: string | null;
  currentUser: UserProfile | null;
  myPinnedCount?: number;
  authRevision?: number;
  isAdmin?: boolean;
  initialEditMode?: boolean;
  onEditModeConsumed?: () => void;
  initialFocusReply?: boolean;
  onFocusReplyConsumed?: () => void;
  initialOpenHistory?: boolean;
  onOpenHistoryConsumed?: () => void;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  topics?: TrendingTopicItem[];
  onBack: () => void;
  onGoFeed: () => void;
  onOpenPost: (postId: string) => void;
  onRequireAuth: RequireAuthHandler;
  onPostUpdated: (post: PostItem, meta?: PostDetailUpdateMeta) => void;
  onPostDeleted: (postId: string) => void;
  onQuotePost?: (post: PostItem) => void;
  onDetachQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRestoreQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onQuoteDetachedChange?: (
    quotingPostId: string,
    quotedPost: QuotedPostSummary,
  ) => void;
  onShareViaDm?: (post: PostItem) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onManageBookmarkCollections?: (post: PostItem, e?: React.MouseEvent) => void;
  onToast?: ShowToastFn;
  onOpenAuthor?: (userId: string) => void;
  onSelectTag?: (tag: string) => void;
  onPostLoaded?: (
    post: PostItem | null,
    error: string | null,
    meta?: { notFound?: boolean },
  ) => void;
}

export function PostDetailView({
  postId,
  targetCommentId,
  currentUser,
  myPinnedCount,
  authRevision = 0,
  isAdmin: controlledIsAdmin,
  initialEditMode = false,
  onEditModeConsumed,
  initialFocusReply = false,
  onFocusReplyConsumed,
  initialOpenHistory = false,
  onOpenHistoryConsumed,
  shareSync,
  postSync,
  topics: sharedTopics,
  onBack,
  onGoFeed,
  onOpenPost,
  onRequireAuth,
  onPostUpdated,
  onPostDeleted,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onQuoteDetachedChange,
  onShareViaDm,
  onPostShared,
  onManageBookmarkCollections,
  onToast,
  onOpenAuthor,
  onSelectTag,
  onPostLoaded,
}: PostDetailViewProps) {
  getPerfHook()?.onPostDetailRender?.(postId);
  const [post, setPost] = React.useState<PostItem | null>(null);
  const [threadPosts, setThreadPosts] = React.useState<PostItem[]>([]);
  const [expandedSiblingCwIds, setExpandedSiblingCwIds] = React.useState<
    Set<string>
  >(() => new Set());
  const [comments, setComments] = React.useState<CommentItem[]>([]);
  const [commentSort, setCommentSort] = React.useState<CommentSortMode>(() =>
    normalizeCommentSort(currentUser?.defaultCommentSort),
  );
  const [switchingCommentSort, setSwitchingCommentSort] = React.useState(false);
  const commentSortSeqRef = React.useRef(0);
  const [commentPagination, setCommentPagination] =
    React.useState<CommentPagination>(INITIAL_COMMENT_PAGINATION);
  const [loadingMoreComments, setLoadingMoreComments] = React.useState(false);
  const [loadMoreCommentsError, setLoadMoreCommentsError] = React.useState<
    string | null
  >(null);
  const [hiddenDrawerOpen, setHiddenDrawerOpen] = React.useState(false);
  const [hiddenComments, setHiddenComments] = React.useState<CommentItem[]>([]);
  const [hiddenPagination, setHiddenPagination] =
    React.useState<CommentPagination>(INITIAL_COMMENT_PAGINATION);
  const [loadingHiddenComments, setLoadingHiddenComments] =
    React.useState(false);
  const [hiddenCommentsLoaded, setHiddenCommentsLoaded] = React.useState(false);
  const [hiddenCommentsError, setHiddenCommentsError] = React.useState<
    string | null
  >(null);
  const [togglingHiddenCommentIds, setTogglingHiddenCommentIds] =
    React.useState<Set<string>>(() => new Set());
  const [togglingHiddenReplyIds, setTogglingHiddenReplyIds] = React.useState<
    Set<string>
  >(() => new Set());
  const [expandedHiddenReplyCommentIds, setExpandedHiddenReplyCommentIds] =
    React.useState<Set<string>>(() => new Set());
  const [loading, setLoading] = React.useState(true);
  const [submittingComment, setSubmittingComment] = React.useState(false);
  const [replyTarget, setReplyTarget] = React.useState<{
    commentId: string;
    replyToUserId?: string;
    replyToNickname: string;
  } | null>(null);
  const [submittingReply, setSubmittingReply] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [togglingPin, setTogglingPin] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [isEditingPost, setIsEditingPost] = React.useState(false);
  const [cwExpandedPostId, setCwExpandedPostId] = React.useState<string | null>(
    null,
  );
  const [mutedWordExpandedKey, setMutedWordExpandedKey] = React.useState<
    string | null
  >(null);
  const [editingBusy, setEditingBusy] = React.useState(false);
  const [editingDirty, setEditingDirty] = React.useState(false);
  const [pendingEditDiscard, setPendingEditDiscard] = React.useState<{
    run: () => void;
  } | null>(null);

  const closeEditModeImmediately = React.useCallback(() => {
    setIsEditingPost(false);
    setEditingDirty(false);
    setEditingBusy(false);
  }, []);

  const requestExitEditMode = React.useCallback(() => {
    if (editingBusy) return;
    if (isEditingPost && editingDirty) {
      setPendingEditDiscard({ run: closeEditModeImmediately });
      return;
    }
    closeEditModeImmediately();
  }, [editingBusy, isEditingPost, editingDirty, closeEditModeImmediately]);

  const guardEditNavigation = React.useCallback(
    (navigate: () => void) => {
      if (!isEditingPost) {
        navigate();
        return;
      }
      if (editingBusy) return;
      if (editingDirty) {
        setPendingEditDiscard({
          run: () => {
            closeEditModeImmediately();
            navigate();
          },
        });
        return;
      }
      closeEditModeImmediately();
      navigate();
    },
    [isEditingPost, editingBusy, editingDirty, closeEditModeImmediately],
  );

  React.useEffect(() => {
    if (!isEditingPost || (!editingDirty && !editingBusy)) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isEditingPost, editingDirty, editingBusy]);
  const commentTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [historyDialogOpen, setHistoryDialogOpen] = React.useState(false);
  const [interactionsDialogOpen, setInteractionsDialogOpen] =
    React.useState(false);
  const [interactionsDialogTab, setInteractionsDialogTab] =
    React.useState<PostInteractionTab>('likes');
  const openInteractionsDialog = React.useCallback(
    (tab: PostInteractionTab) => {
      setInteractionsDialogTab(tab);
      setInteractionsDialogOpen(true);
    },
    [],
  );
  const [deleteCommentTarget, setDeleteCommentTarget] = React.useState<{
    id: string;
    repliesCount: number;
  } | null>(null);
  const [deletingComment, setDeletingComment] = React.useState(false);
  const [deleteCommentError, setDeleteCommentError] = React.useState<
    string | null
  >(null);
  const [deleteReplyTarget, setDeleteReplyTarget] = React.useState<{
    commentId: string;
    replyId: string;
  } | null>(null);
  const [deletingReply, setDeletingReply] = React.useState(false);
  const [deleteReplyError, setDeleteReplyError] = React.useState<string | null>(
    null,
  );
  const [localIsAdmin, setLocalIsAdmin] = React.useState(false);
  const isAdminControlled = controlledIsAdmin !== undefined;
  const isAdmin = isAdminControlled ? controlledIsAdmin : localIsAdmin;
  const [selectedTicketStatus, setSelectedTicketStatus] = React.useState<
    '' | FeedbackTicketStatus
  >('');
  const [error, setError] = React.useState<string | null>(null);
  const [errorKind, setErrorKind] = React.useState<
    'not_found' | 'transient' | null
  >(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const [reportTarget, setReportTarget] = React.useState<ReportTarget | null>(
    null,
  );
  const [muteTarget, setMuteTarget] = React.useState<MuteTarget | null>(null);
  const [blockTarget, setBlockTarget] = React.useState<{
    userId: string;
    nickname: string;
  } | null>(null);
  const [blocking, setBlocking] = React.useState(false);
  const [blockError, setBlockError] = React.useState<string | null>(null);
  const [authorMuted, setAuthorMuted] = React.useState(false);
  const [authorBlocked, setAuthorBlocked] = React.useState(false);
  const [authorSafetyBusy, setAuthorSafetyBusy] = React.useState(false);

  const [relatedPosts, setRelatedPosts] = React.useState<PostItem[]>([]);
  const [relatedLabel, setRelatedLabel] = React.useState<string>('相关推荐');
  const [relatedTopics, setRelatedTopics] = React.useState<TrendingTopicItem[]>(
    [],
  );
  const [highlightedCommentId, setHighlightedCommentId] = React.useState<
    string | null
  >(null);

  const activePostIdRef = React.useRef(postId);
  activePostIdRef.current = postId;
  const onPostUpdatedRef = React.useRef(onPostUpdated);
  onPostUpdatedRef.current = onPostUpdated;
  const onPostLoadedRef = React.useRef(onPostLoaded);
  onPostLoadedRef.current = onPostLoaded;
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;
  const viewedPostIdRef = React.useRef<string | null>(null);
  const handledTargetCommentKeyRef = React.useRef<string | null>(null);
  const targetCommentAutoLoadCountRef = React.useRef(0);
  const highlightTimerRef = React.useRef<number | null>(null);

  const currentUserId = currentUser?.id ?? null;

  React.useEffect(() => {
    void authRevision;
    if (isAdminControlled) return;
    if (!currentUserId) {
      setLocalIsAdmin(false);
      return;
    }
    let cancelled = false;
    adminMe()
      .then((res) => {
        if (!cancelled) setLocalIsAdmin(Boolean(res.authenticated));
      })
      .catch(() => {
        if (!cancelled) setLocalIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdminControlled, currentUserId, authRevision]);

  React.useEffect(() => {
    void authRevision;
    void reloadKey;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setErrorKind(null);
    setActionError(null);
    setLoadMoreCommentsError(null);
    setLoadingMoreComments(false);
    setCommentPagination(INITIAL_COMMENT_PAGINATION);
    setConfirmDeleteOpen(false);
    setDeleteError(null);
    setIsEditingPost(false);
    setEditingBusy(false);
    setEditingDirty(false);
    setPendingEditDiscard(null);
    setHistoryDialogOpen(false);
    setDeleteCommentTarget(null);
    setDeleteCommentError(null);
    setDeleteReplyTarget(null);
    setDeleteReplyError(null);
    setReplyTarget(null);
    setSelectedTicketStatus('');
    setRelatedPosts([]);
    setThreadPosts([]);
    setExpandedSiblingCwIds(new Set());
    setSwitchingCommentSort(false);
    setHiddenDrawerOpen(false);
    setHiddenComments([]);
    setHiddenPagination(INITIAL_COMMENT_PAGINATION);
    setLoadingHiddenComments(false);
    setHiddenCommentsLoaded(false);
    setHiddenCommentsError(null);
    setTogglingHiddenCommentIds(new Set());
    setTogglingHiddenReplyIds(new Set());
    setExpandedHiddenReplyCommentIds(new Set());

    api
      .getPost(postId)
      .then((res) => {
        if (cancelled) return;
        const resolvedSort = normalizeCommentSort(res.commentPagination?.sort);
        setPost(res.post);
        setThreadPosts(res.threadPosts ?? []);
        setComments(res.comments);
        setCommentSort(resolvedSort);
        setCommentPagination(
          res.commentPagination ?? {
            totalTopLevel: res.comments.length,
            hiddenTopLevelCount: 0,
            sort: resolvedSort,
            hasMore: false,
            nextCursor: null,
          },
        );
        setError(null);
        setErrorKind(null);
        onPostLoadedRef.current?.(res.post, null, { notFound: false });

        if (viewedPostIdRef.current !== postId) {
          viewedPostIdRef.current = postId;
          api
            .recordPostView(postId)
            .then((viewRes) => {
              if (cancelled) return;
              const nextPost = { ...res.post, viewsCount: viewRes.viewsCount };
              setPost((prev) =>
                prev && prev.id === postId
                  ? { ...prev, viewsCount: viewRes.viewsCount }
                  : prev,
              );
              onPostUpdatedRef.current(nextPost, { kind: 'view' });
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPost(null);
        setThreadPosts([]);
        setComments([]);
        setCommentPagination(INITIAL_COMMENT_PAGINATION);
        const isNotFound = err instanceof ApiError && err.status === 404;
        const message =
          err instanceof ApiError
            ? err.message
            : isNotFound
              ? '该动态不存在或已被删除'
              : '网络异常或服务暂时不可用，请稍后重试';
        setError(message);
        setErrorKind(isNotFound ? 'not_found' : 'transient');
        onPostLoadedRef.current?.(null, message, { notFound: isNotFound });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [postId, authRevision, reloadKey]);

  React.useEffect(() => {
    void postId;
    void currentUserId;
    setAuthorMuted(false);
    setAuthorBlocked(false);
  }, [postId, currentUserId]);

  const silentRefreshSeqRef = React.useRef(0);

  useSafetySync((event) => {
    if (isThreadMuteSafetyAction(event.action) && event.rootPostId) {
      const nextMuted = event.action === 'thread_mute';
      const targetRootId = event.rootPostId;
      setPost((prev) => {
        if (!prev) return prev;
        const prevRootId = prev.threadRootId ?? prev.id;
        if (prevRootId !== targetRootId) return prev;
        return { ...prev, isThreadMuted: nextMuted };
      });
      setThreadPosts((prev) =>
        applyThreadMuteStateToPosts(prev, targetRootId, nextMuted),
      );
      return;
    }

    if (
      isMutedWordSafetyAction(event.action) ||
      isBulkSafetyImportAction(event.action)
    ) {
      const targetPostId = activePostIdRef.current;
      const seq = ++silentRefreshSeqRef.current;
      api
        .getPost(targetPostId)
        .then((res) => {
          if (
            silentRefreshSeqRef.current !== seq ||
            activePostIdRef.current !== targetPostId
          ) {
            return;
          }
          setPost(res.post);
          setThreadPosts(res.threadPosts ?? []);
          setComments(res.comments);
          const resolvedSort = normalizeCommentSort(
            res.commentPagination?.sort,
          );
          setCommentSort(resolvedSort);
          setCommentPagination(
            res.commentPagination ?? {
              totalTopLevel: res.comments.length,
              hiddenTopLevelCount: 0,
              sort: resolvedSort,
              hasMore: false,
              nextCursor: null,
            },
          );
          if (isBulkSafetyImportAction(event.action)) {
            setAuthorBlocked(false);
            setAuthorMuted(false);
          }
        })
        .catch(() => {
          if (
            !isBulkSafetyImportAction(event.action) ||
            silentRefreshSeqRef.current !== seq ||
            activePostIdRef.current !== targetPostId
          ) {
            return;
          }
          setReloadKey((k) => k + 1);
        });
      return;
    }

    if (event.action === 'block' || event.action === 'mute') {
      setComments((prev) =>
        prev
          .filter((cm) => cm.author.id !== event.userId)
          .map((cm) => ({
            ...cm,
            replies: (cm.replies ?? []).filter(
              (rp) => rp.author.id !== event.userId,
            ),
          })),
      );
      if (post && post.author.id === event.userId) {
        if (event.action === 'block') {
          setAuthorBlocked(true);
        } else {
          setAuthorMuted(true);
        }
      }
      return;
    }

    if (post && post.author.id === event.userId) {
      if (event.action === 'unblock') {
        setAuthorBlocked(false);
      } else if (event.action === 'unmute') {
        setAuthorMuted(false);
      }
      setReloadKey((k) => k + 1);
    }
  });

  const { toggleMuteThread, isToggling: isThreadMuteToggling } =
    useThreadMuteToggle({
      currentUser,
      onRequireAuth,
      onToast,
      onSuccess: (res, nextMuted) => {
        setPost((prev) =>
          prev ? { ...prev, isThreadMuted: nextMuted } : prev,
        );
        setThreadPosts((prev) =>
          applyThreadMuteStateToPosts(prev, res.rootPostId, nextMuted),
        );
      },
    });

  const togglingThreadMute = post ? isThreadMuteToggling(post) : false;

  const handleToggleThreadMute = React.useCallback(() => {
    if (!post) return;
    return toggleMuteThread(post);
  }, [post, toggleMuteThread]);

  const handleUnmuteAuthor = React.useCallback(async () => {
    if (!currentUser || !post || authorSafetyBusy) return;
    setAuthorSafetyBusy(true);
    try {
      await api.unmuteUser(post.author.id);
      emitSafetySync({
        userId: post.author.id,
        action: 'unmute',
        nickname: post.author.nickname,
      });
      onToastRef.current?.(`已取消屏蔽 ${post.author.nickname}`);
    } catch (err) {
      onToastRef.current?.(
        err instanceof ApiError ? err.message : '取消屏蔽失败',
      );
    } finally {
      setAuthorSafetyBusy(false);
    }
  }, [currentUser, post, authorSafetyBusy]);

  const handleUnblockAuthor = React.useCallback(async () => {
    if (!currentUser || !post || authorSafetyBusy) return;
    setAuthorSafetyBusy(true);
    try {
      await api.unblockUser(post.author.id);
      emitSafetySync({
        userId: post.author.id,
        action: 'unblock',
        nickname: post.author.nickname,
      });
      onToastRef.current?.(`已解除对 ${post.author.nickname} 的拉黑`);
    } catch (err) {
      onToastRef.current?.(
        err instanceof ApiError ? err.message : '解除拉黑失败',
      );
    } finally {
      setAuthorSafetyBusy(false);
    }
  }, [currentUser, post, authorSafetyBusy]);

  React.useEffect(() => {
    void postId;
    void targetCommentId;
    handledTargetCommentKeyRef.current = null;
    targetCommentAutoLoadCountRef.current = 0;
    setHighlightedCommentId(null);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, [postId, targetCommentId]);

  React.useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!targetCommentId || loading || !post || post.id !== postId) {
      return;
    }

    const targetKey = `${postId}:${targetCommentId}`;
    if (handledTargetCommentKeyRef.current === targetKey) {
      return;
    }

    const existsInComments = comments.some(
      (cm) =>
        cm.id === targetCommentId ||
        (cm.replies ?? []).some((rp) => rp.id === targetCommentId),
    );

    if (existsInComments) {
      handledTargetCommentKeyRef.current = targetKey;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      window.requestAnimationFrame(() => {
        const el = document.getElementById(`comment-${targetCommentId}`);
        if (el) {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center',
          });
        }
      });

      setHighlightedCommentId(targetCommentId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedCommentId((curr) =>
          curr === targetCommentId ? null : curr,
        );
        highlightTimerRef.current = null;
      }, 3600);
      return;
    }

    if (
      commentPagination.hasMore &&
      commentPagination.nextCursor &&
      !loadingMoreComments &&
      targetCommentAutoLoadCountRef.current < 5
    ) {
      targetCommentAutoLoadCountRef.current += 1;
      const requestPostId = post.id;
      const nextCursor = commentPagination.nextCursor;
      setLoadingMoreComments(true);
      setLoadMoreCommentsError(null);
      api
        .getPostComments(requestPostId, {
          cursor: nextCursor,
          limit: COMMENT_PAGE_SIZE,
          sort: commentSort,
        })
        .then((res) => {
          if (activePostIdRef.current !== requestPostId) return;
          setComments((prev) =>
            mergeCommentsBySort(prev, res.comments, commentSort),
          );
          setCommentPagination(res.commentPagination);
        })
        .catch(() => {
          if (activePostIdRef.current !== requestPostId) return;
          handledTargetCommentKeyRef.current = targetKey;
          onToastRef.current?.('目标评论可能已被删除');
        })
        .finally(() => {
          if (activePostIdRef.current === requestPostId) {
            setLoadingMoreComments(false);
          }
        });
      return;
    }

    if (!loadingMoreComments) {
      handledTargetCommentKeyRef.current = targetKey;
      onToastRef.current?.('目标评论可能已被删除');
    }
  }, [
    targetCommentId,
    loading,
    post,
    postId,
    comments,
    commentPagination.hasMore,
    commentPagination.nextCursor,
    commentSort,
    loadingMoreComments,
  ]);

  const loadedPostId = post?.id ?? null;
  const loadedAuthorId = post?.author.id ?? null;
  const loadedAuthorNickname = post?.author.nickname ?? '';
  const loadedPrimaryTag = post?.tags[0] ?? null;

  const hasSharedTopics = sharedTopics !== undefined;

  // Load lightweight related posts (same tag or same author) and hot topics
  React.useEffect(() => {
    if (!loadedPostId || !loadedAuthorId) return;
    let cancelled = false;

    const loadRelated = async () => {
      try {
        const merged = await loadRelatedPostsParallel({
          loadedPostId,
          loadedAuthorId,
          loadedAuthorNickname,
          loadedPrimaryTag,
          fetchTagPosts: async (tag) => {
            const res = await api.listPosts({ tag, limit: 5 });
            return res.posts;
          },
          fetchAuthorPosts: async (authorId) => {
            const res = await api.getUserActivity<PostItem>(
              authorId,
              'posts',
              5,
              0,
            );
            return res.items;
          },
        });

        if (!cancelled) {
          setRelatedPosts(merged.posts);
          setRelatedLabel(merged.label);
        }
      } catch {
        // Ignore non-critical recommendation failures
      }
    };

    const loadTopics = async () => {
      if (hasSharedTopics) return;
      try {
        const res = await api.getDiscoverTopics(6);
        if (!cancelled) {
          setRelatedTopics(res.topics);
        }
      } catch {
        // Ignore non-critical topic failures
      }
    };

    void loadRelated();
    void loadTopics();

    return () => {
      cancelled = true;
    };
  }, [
    loadedPostId,
    loadedAuthorId,
    loadedAuthorNickname,
    loadedPrimaryTag,
    hasSharedTopics,
  ]);

  const handleActionError = React.useCallback(
    (msg: string) => onToast?.(msg, 'error'),
    [onToast],
  );

  const {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared,
  } = usePostActions({
    currentUser,
    shareSync,
    postSync,
    onRequireAuth,
    onActionError: handleActionError,
    onLikeOptimistic: (targetPostId) =>
      applyOptimisticToggleOnPost(post, setPost, targetPostId, 'like')
        ?.rollback,
    onBookmarkOptimistic: (targetPostId) =>
      applyOptimisticToggleOnPost(post, setPost, targetPostId, 'bookmark')
        ?.rollback,
    onRepostOptimistic: (targetPostId, currentlyReposted) =>
      applyOptimisticToggleOnPost(
        post,
        setPost,
        targetPostId,
        'repost',
        currentlyReposted,
      )?.rollback,
    onLikeToggled: (targetPostId, res) => {
      setThreadPosts((prev) =>
        prev.map((item) =>
          item.id === targetPostId
            ? { ...item, likedByMe: res.liked, likesCount: res.likesCount }
            : item,
        ),
      );
      if (post && post.id === targetPostId) {
        const updated = {
          ...post,
          likedByMe: res.liked,
          likesCount: res.likesCount,
        };
        setPost(updated);
        onPostUpdated(updated, { kind: 'engagement' });
      } else {
        const sibling = threadPosts.find((item) => item.id === targetPostId);
        if (sibling) {
          onPostUpdated(
            { ...sibling, likedByMe: res.liked, likesCount: res.likesCount },
            { kind: 'engagement' },
          );
        }
      }
    },
    onBookmarkToggled: (targetPostId, res) => {
      setThreadPosts((prev) =>
        prev.map((item) =>
          item.id === targetPostId
            ? {
                ...item,
                bookmarkedByMe: res.bookmarked,
                bookmarksCount: res.bookmarksCount,
              }
            : item,
        ),
      );
      if (post && post.id === targetPostId) {
        const updated = {
          ...post,
          bookmarkedByMe: res.bookmarked,
          bookmarksCount: res.bookmarksCount,
        };
        setPost(updated);
        onPostUpdated(updated, { kind: 'engagement' });
      } else {
        const sibling = threadPosts.find((item) => item.id === targetPostId);
        if (sibling) {
          onPostUpdated(
            {
              ...sibling,
              bookmarkedByMe: res.bookmarked,
              bookmarksCount: res.bookmarksCount,
            },
            { kind: 'engagement' },
          );
        }
      }
    },
    onRepostToggled: (targetPostId, res) => {
      setThreadPosts((prev) =>
        prev.map((item) =>
          item.id === targetPostId
            ? {
                ...item,
                repostedByMe: res.reposted,
                repostsCount: res.repostsCount,
                quotesCount: res.quotesCount,
              }
            : item,
        ),
      );
      if (post && post.id === targetPostId) {
        const updated = {
          ...post,
          repostedByMe: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        };
        setPost(updated);
        onPostUpdated(updated, { kind: 'engagement' });
      } else {
        const sibling = threadPosts.find((item) => item.id === targetPostId);
        if (sibling) {
          onPostUpdated(
            {
              ...sibling,
              repostedByMe: res.reposted,
              repostsCount: res.repostsCount,
              quotesCount: res.quotesCount,
            },
            { kind: 'engagement' },
          );
        }
      }
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (sharedPostId, sharesCount) => {
      setPost((prev) =>
        prev && prev.id === sharedPostId ? { ...prev, sharesCount } : prev,
      );
      setThreadPosts((prev) =>
        prev.map((item) =>
          item.id === sharedPostId ? { ...item, sharesCount } : item,
        ),
      );
    },
    onPostSynced: (syncedPostId, patch, pinContext) => {
      setPost((prev) => {
        if (!prev) return prev;
        if (prev.id === syncedPostId) {
          return { ...prev, ...patch };
        }
        if (pinContext && prev.author.id === pinContext.authorId) {
          const pinnedIds = resolvePinnedPostIds(pinContext);
          const nextOrderIdx = pinnedIds.indexOf(prev.id);
          const shouldBePinned = nextOrderIdx >= 0;
          const nextPinOrder = shouldBePinned ? nextOrderIdx : null;
          if (
            Boolean(prev.isPinned) !== shouldBePinned ||
            (prev.pinOrder ?? null) !== nextPinOrder
          ) {
            return {
              ...prev,
              isPinned: shouldBePinned,
              pinOrder: nextPinOrder,
            };
          }
        }
        return prev;
      });
      setThreadPosts((prev) =>
        applyPostSyncToList(prev, syncedPostId, patch, pinContext),
      );
    },
    onPostShared: (sharedPostId, sharesCount, channel) => {
      if (post && post.id === sharedPostId) {
        onPostUpdated({ ...post, sharesCount }, { kind: 'engagement' });
      }
      setThreadPosts((prev) =>
        prev.map((item) =>
          item.id === sharedPostId ? { ...item, sharesCount } : item,
        ),
      );
      onPostShared?.(sharedPostId, sharesCount, channel);
    },
  });

  const fallbackTags = React.useMemo(() => {
    if (!post?.tags || post.tags.length === 0) return [];
    const inlineSet = new Set(extractHashtagsFromContent(post.content));
    return post.tags.filter((t) => !inlineSet.has(t));
  }, [post]);

  const postImages = React.useMemo(
    () => (post ? normalizePostImages(post) : []),
    [post],
  );

  const [failedImagesKey, setFailedImagesKey] = React.useState<string | null>(
    null,
  );
  const imagesKey = React.useMemo(
    () =>
      post && postImages.length > 0
        ? `${post.id}:${postImages.map((img) => img.url).join('|')}`
        : '',
    [post, postImages],
  );
  const allImagesFailed = Boolean(imagesKey && failedImagesKey === imagesKey);

  const primaryPreviewUrl = React.useMemo(() => {
    if (!post) return null;
    return getPrimaryPreviewUrl(post.content);
  }, [post]);

  const shouldFallbackToLinkPreview = Boolean(
    allImagesFailed && primaryPreviewUrl,
  );

  const headingTitle = React.useMemo(
    () => (post ? getPostSummaryTitle(post) : ''),
    [post],
  );

  const primaryTag = post?.tags[0] ?? null;

  const effectiveTopics = sharedTopics ?? relatedTopics;

  const displayTopics = React.useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const tag of post?.tags ?? []) {
      if (!seen.has(tag)) {
        seen.add(tag);
        merged.push(tag);
      }
    }
    for (const item of effectiveTopics) {
      if (!seen.has(item.tag)) {
        seen.add(item.tag);
        merged.push(item.tag);
      }
    }
    return merged.slice(0, 8);
  }, [post?.tags, effectiveTopics]);

  const handleTagLinkClick = React.useCallback(
    (tag: string, e?: React.MouseEvent) => {
      if (!onSelectTag) return;
      if (e) {
        handleClientNavigation(e, () =>
          guardEditNavigation(() => onSelectTag(tag)),
        );
        return;
      }
      guardEditNavigation(() => onSelectTag(tag));
    },
    [onSelectTag, guardEditNavigation],
  );

  const handleAuthorLinkClick = React.useCallback(
    (userId: string, e?: React.MouseEvent) => {
      if (!onOpenAuthor) return;
      if (e) {
        handleClientNavigation(e, () =>
          guardEditNavigation(() => onOpenAuthor(userId)),
        );
        return;
      }
      guardEditNavigation(() => onOpenAuthor(userId));
    },
    [onOpenAuthor, guardEditNavigation],
  );

  const handleSelectTag = React.useCallback(
    (tag: string) => {
      handleTagLinkClick(tag);
    },
    [handleTagLinkClick],
  );

  const handleSelectMention = React.useCallback(
    (mention: { userId: string }) => {
      handleAuthorLinkClick(mention.userId);
    },
    [handleAuthorLinkClick],
  );

  const handleHomeLinkClick = (e: React.MouseEvent) => {
    handleClientNavigation(e, () => guardEditNavigation(onGoFeed));
  };

  const handleOpenPost = React.useCallback(
    (targetPostId: string) => {
      guardEditNavigation(() => onOpenPost(targetPostId));
    },
    [guardEditNavigation, onOpenPost],
  );

  const handleRelatedPostClick = React.useCallback(
    (targetPostId: string, e: React.MouseEvent) => {
      handleClientNavigation(e, () => handleOpenPost(targetPostId));
    },
    [handleOpenPost],
  );

  const handlePollUpdated = React.useCallback(
    (_postId: string, updatedPoll: PollSummary) => {
      setPost((prev) => {
        if (!prev) return prev;
        const nextPost = { ...prev, poll: updatedPoll };
        onPostUpdatedRef.current(nextPost, { kind: 'engagement' });
        return nextPost;
      });
    },
    [],
  );

  const handleThreadSiblingPollUpdated = React.useCallback(
    (targetPostId: string, updatedPoll: PollSummary) => {
      setThreadPosts((prev) =>
        prev.map((tp) =>
          tp.id === targetPostId ? { ...tp, poll: updatedPoll } : tp,
        ),
      );
    },
    [],
  );

  const handleAllImagesError = React.useCallback(() => {
    setFailedImagesKey(imagesKey);
  }, [imagesKey]);

  const submitComment = React.useCallback(
    async (rawText: string): Promise<boolean> => {
      if (!post || submittingComment) return false;
      const canAdminUpdate = Boolean(
        isAdmin && post.feedbackTicket && selectedTicketStatus,
      );
      if (post.canReply === false && !canAdminUpdate) {
        return false;
      }
      if (!currentUser && !canAdminUpdate) {
        onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.comment);
        return false;
      }
      const text = rawText.trim();
      if (!text) return false;

      setSubmittingComment(true);
      setActionError(null);
      try {
        const res = await api.addComment(
          post.id,
          text,
          canAdminUpdate && selectedTicketStatus
            ? {
                ticketStatus: selectedTicketStatus,
                ...(post.canReply === false ? { asOfficial: true } : {}),
              }
            : undefined,
        );
        setComments((prev) =>
          mergeCommentsBySort(
            prev,
            [{ ...res.comment, replies: res.comment.replies ?? [] }],
            commentSort,
            { prependForCustomSort: true },
          ),
        );
        setCommentPagination((prev) => ({
          ...prev,
          totalTopLevel: prev.totalTopLevel + 1,
        }));
        const updated = {
          ...post,
          commentsCount: post.commentsCount + 1,
          ...(res.feedbackTicket ? { feedbackTicket: res.feedbackTicket } : {}),
        };
        setPost(updated);
        onPostUpdatedRef.current(updated, { kind: 'engagement' });
        setSelectedTicketStatus('');
        return true;
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : '发表评论失败');
        return false;
      } finally {
        setSubmittingComment(false);
      }
    },
    [
      commentSort,
      currentUser,
      isAdmin,
      onRequireAuth,
      post,
      selectedTicketStatus,
      submittingComment,
    ],
  );

  const handleChangeCommentSort = async (nextSort: CommentSortMode) => {
    if (!post || nextSort === commentSort) return;
    if (nextSort === 'following_first' && !currentUser) {
      onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.commentSortFollowing);
      return;
    }

    const requestPostId = post.id;
    const seq = ++commentSortSeqRef.current;
    setCommentSort(nextSort);
    setSwitchingCommentSort(true);
    setLoadMoreCommentsError(null);

    if (currentUser) {
      api
        .updateCommentPreferences({ defaultCommentSort: nextSort })
        .catch(() => {
          // Non-blocking preference sync
        });
    }

    try {
      const res = await api.getPostComments(requestPostId, {
        limit: COMMENT_PAGE_SIZE,
        sort: nextSort,
      });
      if (
        activePostIdRef.current !== requestPostId ||
        commentSortSeqRef.current !== seq
      ) {
        return;
      }
      setComments(res.comments);
      setCommentPagination(res.commentPagination);
    } catch (err) {
      if (
        activePostIdRef.current !== requestPostId ||
        commentSortSeqRef.current !== seq
      ) {
        return;
      }
      setLoadMoreCommentsError(
        err instanceof ApiError ? err.message : '切换评论排序失败，请重试',
      );
    } finally {
      if (
        activePostIdRef.current === requestPostId &&
        commentSortSeqRef.current === seq
      ) {
        setSwitchingCommentSort(false);
      }
    }
  };

  const handleLoadMoreComments = async () => {
    if (
      !post ||
      loadingMoreComments ||
      switchingCommentSort ||
      !commentPagination.hasMore ||
      !commentPagination.nextCursor
    ) {
      return;
    }

    const requestPostId = post.id;
    const activeSort = commentSort;
    setLoadingMoreComments(true);
    setLoadMoreCommentsError(null);
    try {
      const res = await api.getPostComments(requestPostId, {
        cursor: commentPagination.nextCursor,
        limit: COMMENT_PAGE_SIZE,
        sort: activeSort,
      });
      if (activePostIdRef.current !== requestPostId) return;
      setComments((prev) =>
        mergeCommentsBySort(prev, res.comments, activeSort),
      );
      setCommentPagination(res.commentPagination);
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setLoadMoreCommentsError(
        err instanceof ApiError ? err.message : '加载更多评论失败，请重试',
      );
    } finally {
      if (activePostIdRef.current === requestPostId) {
        setLoadingMoreComments(false);
      }
    }
  };

  const handleLoadHiddenComments = async (options?: { append?: boolean }) => {
    if (!post || loadingHiddenComments) return;
    const append = Boolean(options?.append);
    if (append && (!hiddenPagination.hasMore || !hiddenPagination.nextCursor)) {
      return;
    }

    const requestPostId = post.id;
    setLoadingHiddenComments(true);
    setHiddenCommentsError(null);
    try {
      const res = await api.getPostComments(requestPostId, {
        limit: COMMENT_PAGE_SIZE,
        sort: 'newest',
        hiddenOnly: true,
        ...(append && hiddenPagination.nextCursor
          ? { cursor: hiddenPagination.nextCursor }
          : {}),
      });
      if (activePostIdRef.current !== requestPostId) return;
      setHiddenComments((prev) =>
        append
          ? mergeCommentsBySort(prev, res.comments, 'newest')
          : res.comments,
      );
      setHiddenPagination(res.commentPagination);
      setHiddenCommentsLoaded(true);
      setCommentPagination((prev) => ({
        ...prev,
        hiddenTopLevelCount:
          res.commentPagination.hiddenTopLevelCount ??
          res.commentPagination.totalTopLevel,
      }));
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setHiddenCommentsError(
        err instanceof ApiError ? err.message : '加载已隐藏回复失败，请重试',
      );
    } finally {
      if (activePostIdRef.current === requestPostId) {
        setLoadingHiddenComments(false);
      }
    }
  };

  const handleToggleHiddenDrawer = () => {
    const nextOpen = !hiddenDrawerOpen;
    setHiddenDrawerOpen(nextOpen);
    if (nextOpen && !hiddenCommentsLoaded && !loadingHiddenComments) {
      void handleLoadHiddenComments();
    }
  };

  const handleHideComment = async (target: CommentItem) => {
    if (!post || togglingHiddenCommentIds.has(target.id)) return;
    const requestPostId = post.id;
    setTogglingHiddenCommentIds((prev) => new Set(prev).add(target.id));
    setActionError(null);
    try {
      const res = await api.hideComment(requestPostId, target.id);
      if (activePostIdRef.current !== requestPostId) return;
      const hiddenItem: CommentItem = {
        ...target,
        hiddenByAuthor: true,
        hiddenAt: res.hiddenAt,
      };
      setComments((prev) => prev.filter((item) => item.id !== target.id));
      setCommentPagination((prev) => ({
        ...prev,
        totalTopLevel: Math.max(0, prev.totalTopLevel - 1),
        hiddenTopLevelCount: (prev.hiddenTopLevelCount ?? 0) + 1,
      }));
      if (hiddenCommentsLoaded || hiddenDrawerOpen) {
        setHiddenComments((prev) =>
          mergeCommentsBySort(prev, [hiddenItem], 'newest'),
        );
      }
      onToastRef.current?.('已隐藏该评论，可随时在底部取消隐藏');
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setActionError(err instanceof ApiError ? err.message : '隐藏评论失败');
    } finally {
      setTogglingHiddenCommentIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  };

  const handleUnhideComment = async (target: CommentItem) => {
    if (!post || togglingHiddenCommentIds.has(target.id)) return;
    const requestPostId = post.id;
    setTogglingHiddenCommentIds((prev) => new Set(prev).add(target.id));
    setActionError(null);
    try {
      await api.unhideComment(requestPostId, target.id);
      if (activePostIdRef.current !== requestPostId) return;
      const restoredItem: CommentItem = {
        ...target,
        hiddenByAuthor: false,
        hiddenAt: null,
      };
      setHiddenComments((prev) => prev.filter((item) => item.id !== target.id));
      setComments((prev) =>
        mergeCommentsBySort(prev, [restoredItem], commentSort, {
          prependForCustomSort: true,
        }),
      );
      setCommentPagination((prev) => ({
        ...prev,
        totalTopLevel: prev.totalTopLevel + 1,
        hiddenTopLevelCount: Math.max(0, (prev.hiddenTopLevelCount ?? 1) - 1),
      }));
      onToastRef.current?.('已取消隐藏，评论已恢复显示');
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setActionError(
        err instanceof ApiError ? err.message : '取消隐藏评论失败',
      );
    } finally {
      setTogglingHiddenCommentIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  };

  const handleHideReply = async (commentId: string, replyId: string) => {
    if (!post || togglingHiddenReplyIds.has(replyId)) return;
    const requestPostId = post.id;
    setTogglingHiddenReplyIds((prev) => new Set(prev).add(replyId));
    setActionError(null);
    try {
      const res = await api.hideCommentReply(requestPostId, commentId, replyId);
      if (activePostIdRef.current !== requestPostId) return;
      const patchReplies = (list: CommentItem[]) =>
        list.map((cm) =>
          cm.id === commentId
            ? {
                ...cm,
                replies: (cm.replies ?? []).map((rp) =>
                  rp.id === replyId
                    ? { ...rp, hiddenByAuthor: true, hiddenAt: res.hiddenAt }
                    : rp,
                ),
              }
            : cm,
        );
      setComments(patchReplies);
      setHiddenComments(patchReplies);
      onToastRef.current?.('已隐藏该回复，可随时展开取消隐藏');
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setActionError(err instanceof ApiError ? err.message : '隐藏回复失败');
    } finally {
      setTogglingHiddenReplyIds((prev) => {
        const next = new Set(prev);
        next.delete(replyId);
        return next;
      });
    }
  };

  const handleUnhideReply = async (commentId: string, replyId: string) => {
    if (!post || togglingHiddenReplyIds.has(replyId)) return;
    const requestPostId = post.id;
    setTogglingHiddenReplyIds((prev) => new Set(prev).add(replyId));
    setActionError(null);
    try {
      await api.unhideCommentReply(requestPostId, commentId, replyId);
      if (activePostIdRef.current !== requestPostId) return;
      const patchReplies = (list: CommentItem[]) =>
        list.map((cm) =>
          cm.id === commentId
            ? {
                ...cm,
                replies: (cm.replies ?? []).map((rp) =>
                  rp.id === replyId
                    ? { ...rp, hiddenByAuthor: false, hiddenAt: null }
                    : rp,
                ),
              }
            : cm,
        );
      setComments(patchReplies);
      setHiddenComments(patchReplies);
      onToastRef.current?.('已取消隐藏，回复已恢复显示');
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      setActionError(
        err instanceof ApiError ? err.message : '取消隐藏回复失败',
      );
    } finally {
      setTogglingHiddenReplyIds((prev) => {
        const next = new Set(prev);
        next.delete(replyId);
        return next;
      });
    }
  };

  const toggleHiddenRepliesForComment = (commentId: string) => {
    setExpandedHiddenReplyCommentIds((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      return next;
    });
  };

  const handleOpenReply = (
    commentId: string,
    replyToNickname: string,
    replyToUserId?: string,
  ) => {
    if (post?.canReply === false) {
      return;
    }
    if (!currentUser) {
      onRequireAuth(() => {
        setReplyTarget({ commentId, replyToNickname, replyToUserId });
      }, AUTH_PROMPT_CONTEXTS.reply);
      return;
    }
    setReplyTarget({ commentId, replyToNickname, replyToUserId });
  };

  const handleCancelReply = React.useCallback(() => {
    setReplyTarget(null);
  }, []);

  const submitReply = React.useCallback(
    async (rawText: string): Promise<boolean> => {
      if (!post || !replyTarget || submittingReply) return false;
      if (!currentUser) {
        onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.reply);
        return false;
      }
      const text = rawText.trim();
      if (!text) return false;

      setSubmittingReply(true);
      setActionError(null);
      try {
        const res = await api.addReply(
          post.id,
          replyTarget.commentId,
          text,
          replyTarget.replyToUserId,
        );
        setComments((prev) =>
          prev.map((cm) =>
            cm.id === replyTarget.commentId
              ? { ...cm, replies: [...(cm.replies ?? []), res.reply] }
              : cm,
          ),
        );
        const updated = { ...post, commentsCount: post.commentsCount + 1 };
        setPost(updated);
        onPostUpdatedRef.current(updated, { kind: 'engagement' });
        setReplyTarget(null);
        return true;
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : '发表回复失败');
        return false;
      } finally {
        setSubmittingReply(false);
      }
    },
    [currentUser, onRequireAuth, post, replyTarget, submittingReply],
  );

  const openEditMode = React.useCallback(() => {
    setIsEditingPost(true);
  }, []);

  const onEditModeConsumedRef = React.useRef(onEditModeConsumed);
  onEditModeConsumedRef.current = onEditModeConsumed;

  React.useEffect(() => {
    if (
      initialEditMode &&
      post &&
      post.id === postId &&
      currentUser?.id === post.author.id &&
      !isEditingPost
    ) {
      openEditMode();
      onEditModeConsumedRef.current?.();
    }
  }, [
    initialEditMode,
    post,
    postId,
    currentUser?.id,
    isEditingPost,
    openEditMode,
  ]);

  const onFocusReplyConsumedRef = React.useRef(onFocusReplyConsumed);
  onFocusReplyConsumedRef.current = onFocusReplyConsumed;

  const [commentFocusRequestId, setCommentFocusRequestId] = React.useState(0);

  React.useEffect(() => {
    if (!initialFocusReply || loading || !post || post.id !== postId) {
      return;
    }

    const canReplyNow =
      post.canReply !== false ||
      Boolean(isAdmin && post.feedbackTicket && selectedTicketStatus);

    if (!canReplyNow) {
      onFocusReplyConsumedRef.current?.();
      return;
    }

    const canMountComposer = Boolean(
      currentUser || (isAdmin && post.feedbackTicket && selectedTicketStatus),
    );
    if (!canMountComposer) {
      onFocusReplyConsumedRef.current?.();
      onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.comment);
      return;
    }

    setCommentFocusRequestId((prev) => prev + 1);
  }, [
    initialFocusReply,
    loading,
    post,
    postId,
    currentUser,
    isAdmin,
    selectedTicketStatus,
    onRequireAuth,
  ]);

  const onOpenHistoryConsumedRef = React.useRef(onOpenHistoryConsumed);
  onOpenHistoryConsumedRef.current = onOpenHistoryConsumed;

  React.useEffect(() => {
    if (!initialOpenHistory || loading) {
      return;
    }

    const cleanHistoryQueryParam = () => {
      if (typeof window === 'undefined') return;
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('history')) {
          url.searchParams.delete('history');
          const nextSearch = url.searchParams.toString();
          const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
          window.history.replaceState(window.history.state, '', nextUrl);
        }
      } catch {
        // Ignore URL parsing errors in non-browser environments
      }
    };

    if (!post || post.id !== postId) {
      if (error) {
        cleanHistoryQueryParam();
        onOpenHistoryConsumedRef.current?.();
      }
      return;
    }

    const hasEditHistory = Boolean(post.editedAt) || isPostEdited(post);
    if (hasEditHistory) {
      setHistoryDialogOpen(true);
    }
    cleanHistoryQueryParam();
    onOpenHistoryConsumedRef.current?.();
  }, [initialOpenHistory, loading, post, postId, error]);

  const handleDelete = async () => {
    if (
      !post ||
      !currentUser ||
      currentUser.id !== post.author.id ||
      deleting
    ) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deletePost(post.id);
      setConfirmDeleteOpen(false);
      onPostDeleted(post.id);
      onBack();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '删除动态失败，请稍后重试',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteComment = async () => {
    if (!post || !deleteCommentTarget || deletingComment) return;
    setDeletingComment(true);
    setDeleteCommentError(null);
    try {
      const res = await api.deleteComment(post.id, deleteCommentTarget.id);
      setComments((prev) =>
        prev.filter((cm) => cm.id !== deleteCommentTarget.id),
      );
      setCommentPagination((prev) => ({
        ...prev,
        totalTopLevel: Math.max(0, prev.totalTopLevel - 1),
      }));
      if (replyTarget?.commentId === deleteCommentTarget.id) {
        setReplyTarget(null);
      }
      const updated = { ...post, commentsCount: res.commentsCount };
      setPost(updated);
      onPostUpdated(updated, { kind: 'engagement' });
      setDeleteCommentTarget(null);
      onToast?.('评论已删除');
    } catch (err) {
      setDeleteCommentError(
        err instanceof ApiError ? err.message : '删除评论失败，请稍后重试',
      );
    } finally {
      setDeletingComment(false);
    }
  };

  const handleConfirmDeleteReply = async () => {
    if (!post || !deleteReplyTarget || deletingReply) return;
    setDeletingReply(true);
    setDeleteReplyError(null);
    try {
      const res = await api.deleteReply(
        post.id,
        deleteReplyTarget.commentId,
        deleteReplyTarget.replyId,
      );
      setComments((prev) =>
        prev.map((cm) =>
          cm.id === deleteReplyTarget.commentId
            ? {
                ...cm,
                replies: (cm.replies ?? []).filter(
                  (rp) => rp.id !== deleteReplyTarget.replyId,
                ),
              }
            : cm,
        ),
      );
      const updated = { ...post, commentsCount: res.commentsCount };
      setPost(updated);
      onPostUpdated(updated, { kind: 'engagement' });
      setDeleteReplyTarget(null);
      onToast?.('回复已删除');
    } catch (err) {
      setDeleteReplyError(
        err instanceof ApiError ? err.message : '删除回复失败，请稍后重试',
      );
    } finally {
      setDeletingReply(false);
    }
  };

  return (
    <div data-testid="post-detail-view" className="pt-3 pb-6 md:pt-5 space-y-4">
      {/* Top Back Button + Semantic Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface px-3.5 py-2.5 shadow-card">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => guardEditNavigation(onBack)}
            aria-label="返回"
            className="h-8 shrink-0 gap-1 rounded-full px-2.5 text-xs font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回</span>
          </Button>

          <span
            aria-hidden="true"
            className="h-4 w-px shrink-0 bg-line-strong"
          />

          <nav
            aria-label="面包屑"
            className="flex min-w-0 items-center gap-1 text-xs text-ink-secondary"
          >
            <ol className="flex min-w-0 items-center gap-1">
              <li className="shrink-0">
                <a
                  href="/"
                  onClick={handleHomeLinkClick}
                  className="inline-flex items-center gap-1 font-medium text-ink-secondary transition-colors hover:text-accent-text"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>首页</span>
                </a>
              </li>
              {primaryTag && (
                <>
                  <li aria-hidden="true" className="shrink-0 text-ink-muted">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </li>
                  <li className="min-w-0 truncate max-w-[140px] sm:max-w-[200px]">
                    <a
                      href={buildTopicHref(primaryTag)}
                      onClick={(e) => handleTagLinkClick(primaryTag, e)}
                      className="font-medium text-accent-text transition-colors hover:underline"
                    >
                      #{primaryTag}
                    </a>
                  </li>
                </>
              )}
              <li aria-hidden="true" className="shrink-0 text-ink-muted">
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
              <li
                aria-current="page"
                className="truncate font-semibold text-ink-primary"
              >
                动态详情
              </li>
            </ol>
          </nav>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-line-subtle bg-surface p-10 shadow-card">
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
          <p className="text-xs text-ink-secondary">正在加载动态详情...</p>
        </div>
      ) : post ? (
        <>
          {(() => {
            const hasMultiPostThread = threadPosts.length > 1;
            const activeThreadIdx = hasMultiPostThread
              ? threadPosts.findIndex((item) => item.id === post.id)
              : -1;
            const precedingThreadPosts =
              hasMultiPostThread && activeThreadIdx > 0
                ? threadPosts.slice(0, activeThreadIdx)
                : [];
            const followingThreadPosts =
              hasMultiPostThread && activeThreadIdx >= 0
                ? threadPosts.slice(activeThreadIdx + 1)
                : [];

            const renderThreadSiblingCard = (
              item: PostItem,
              orderIdx: number,
              hasConnectorAbove: boolean,
              hasConnectorBelow: boolean,
            ) => {
              const itemCw = (item.contentWarning ?? '').trim();
              const itemCwExpanded = expandedSiblingCwIds.has(item.id);
              const itemImages = normalizePostImages({
                images: item.images,
                imageUrl: item.imageUrl,
              });
              const itemPreviewUrl = getPrimaryPreviewUrl(item.content);
              return (
                <div
                  key={item.id}
                  data-testid="thread-post-item"
                  data-thread-post-id={item.id}
                  className="relative flex gap-3"
                >
                  <div className="flex w-7 shrink-0 flex-col items-center">
                    {hasConnectorAbove && (
                      <div className="h-3 w-0.5 bg-line-strong" />
                    )}
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-[11px] font-bold text-ink-secondary">
                      {orderIdx + 1}
                    </span>
                    {hasConnectorBelow && (
                      <div className="w-0.5 flex-1 bg-line-strong" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-3">
                    <div className="rounded-2xl border border-line-subtle bg-surface shadow-card transition-colors hover:border-line-strong">
                      <div className="flex items-center justify-between gap-2 border-b border-line-subtle/70 px-4 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <a
                            href={buildUserHref(item.author.id)}
                            onClick={(e) =>
                              handleAuthorLinkClick(item.author.id, e)
                            }
                            className="shrink-0 transition-opacity hover:opacity-80"
                          >
                            <AvatarBadge
                              nickname={item.author.nickname}
                              seed={item.author.avatarSeed}
                              avatarUrl={item.author.avatarUrl}
                              size="sm"
                            />
                          </a>
                          <a
                            href={buildUserHref(item.author.id)}
                            onClick={(e) =>
                              handleAuthorLinkClick(item.author.id, e)
                            }
                            className="truncate text-xs font-bold text-ink-primary hover:text-accent-text"
                          >
                            {item.author.nickname}
                          </a>
                          {item.author.isOfficial && (
                            <OfficialBadge label={item.author.officialBadge} />
                          )}
                          <span className="text-xs text-ink-muted">·</span>
                          <a
                            href={buildPostHref(item.id)}
                            onClick={(e) =>
                              handleClientNavigation(e, () =>
                                handleOpenPost(item.id),
                              )
                            }
                            className="shrink-0 text-xs text-ink-muted hover:text-accent-text hover:underline"
                          >
                            <time dateTime={item.createdAt}>
                              {formatRelativeTime(item.createdAt)}
                            </time>
                          </a>
                        </div>
                        <a
                          href={buildPostHref(item.id)}
                          onClick={(e) =>
                            handleClientNavigation(e, () =>
                              handleOpenPost(item.id),
                            )
                          }
                          className="shrink-0 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:bg-accent-soft hover:text-accent-text"
                        >
                          {orderIdx + 1}/{threadPosts.length} · 查看详情
                        </a>
                      </div>

                      <div className="space-y-3 px-4 py-3.5">
                        {itemCw.length > 0 && (
                          <ContentWarningBanner
                            warning={itemCw}
                            expanded={itemCwExpanded}
                            onToggle={() =>
                              setExpandedSiblingCwIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.id)) {
                                  next.delete(item.id);
                                } else {
                                  next.add(item.id);
                                }
                                return next;
                              })
                            }
                          />
                        )}
                        {(itemCw.length === 0 || itemCwExpanded) && (
                          <>
                            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-primary">
                              <HashtagText
                                content={item.content}
                                mentions={item.mentions}
                                onSelectTag={handleSelectTag}
                                onSelectMention={handleSelectMention}
                              />
                            </p>
                            {item.poll ? (
                              <LazySectionBoundary
                                resetKeys={[item.id, item.poll.id]}
                                title="投票卡片加载失败"
                                description="该投票模块暂时无法加载，帖子正文与其他内容仍可正常浏览。"
                                fallback={
                                  <div
                                    aria-hidden="true"
                                    className="h-32 animate-pulse rounded-2xl border border-line-subtle bg-surface-subtle"
                                  />
                                }
                              >
                                <LazyPostPollCard
                                  postId={item.id}
                                  poll={item.poll}
                                  isAuthenticated={Boolean(currentUser)}
                                  onRequireAuth={onRequireAuth}
                                  onPollUpdated={handleThreadSiblingPollUpdated}
                                  onToast={onToast}
                                />
                              </LazySectionBoundary>
                            ) : itemImages.length > 0 ? (
                              <PostImagesGrid
                                images={itemImages}
                                fallbackAlt={
                                  item.content.slice(0, 40) || '动态配图'
                                }
                                variant="card"
                                isSensitive={Boolean(item.isSensitive)}
                              />
                            ) : itemPreviewUrl ? (
                              <LinkPreview url={itemPreviewUrl} compact />
                            ) : null}
                            {item.quotedPost && (
                              <QuotedPostCard
                                quotedPost={item.quotedPost}
                                onOpenPost={handleOpenPost}
                                quotingPostId={item.id}
                                quotingPostAuthorId={item.author.id}
                                currentUserId={currentUser?.id ?? null}
                                onDetachQuote={onDetachQuote}
                                onRestoreQuote={onRestoreQuote}
                              />
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle/70 px-4 py-2 text-xs text-ink-muted">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenPost(item.id)}
                            aria-label="查看评论"
                            className="inline-flex items-center gap-1 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span className="tabular-nums">
                              {item.commentsCount}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleLike(item.id)}
                            aria-pressed={item.likedByMe}
                            aria-label={item.likedByMe ? '取消点赞' : '点赞'}
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-1 transition-colors',
                              item.likedByMe
                                ? 'bg-danger-bg font-semibold text-danger-fg'
                                : 'hover:bg-danger-bg hover:text-danger-fg',
                            )}
                          >
                            <Heart
                              className={cn(
                                'h-3.5 w-3.5',
                                item.likedByMe && 'fill-current',
                              )}
                            />
                            <span className="tabular-nums">
                              {item.likesCount}
                            </span>
                          </button>
                          <LazyDetailRepostMenu
                            post={item}
                            placement="down"
                            align="left"
                            triggerVariant="card"
                            onToggleRepost={handleToggleRepost}
                            onQuotePost={onQuotePost}
                            onToast={onToast}
                          />
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(item.id)}
                            aria-label={
                              item.bookmarkedByMe ? '取消收藏' : '收藏'
                            }
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-1 transition-colors',
                              item.bookmarkedByMe
                                ? 'bg-warning-bg font-semibold text-warning-fg'
                                : 'hover:bg-warning-bg hover:text-warning-fg',
                            )}
                          >
                            <Bookmark
                              className={cn(
                                'h-3.5 w-3.5',
                                item.bookmarkedByMe && 'fill-current',
                              )}
                            />
                            <span className="tabular-nums">
                              {item.bookmarksCount ?? 0}
                            </span>
                          </button>
                          {currentUser && onManageBookmarkCollections && (
                            <button
                              type="button"
                              data-testid={`thread-post-bookmark-collections-${item.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onManageBookmarkCollections(item, e);
                              }}
                              aria-label="整理到收藏夹"
                              title="加入或移出收藏夹"
                              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-ink-secondary transition-colors hover:bg-accent-soft hover:text-accent-text"
                            >
                              <FolderPlus className="h-3.5 w-3.5" />
                              <span>收藏夹</span>
                            </button>
                          )}
                          <LazyDetailSharePostMenu
                            post={item}
                            placement="down"
                            align="left"
                            triggerVariant="card"
                            onShareViaDm={(targetPost) =>
                              onShareViaDm?.(targetPost)
                            }
                            onShareSuccess={handlePostShared}
                            onToast={onToast}
                          />
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                          <Eye className="h-3.5 w-3.5" />
                          <span className="tabular-nums">
                            {item.viewsCount ?? 0}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <div
                data-testid={
                  hasMultiPostThread ? 'post-detail-thread-list' : undefined
                }
                className="space-y-0"
              >
                {hasMultiPostThread && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-accent/25 bg-accent-soft/50 px-3.5 py-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-accent-text">
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        串联动态 · 共 {threadPosts.length} 条（当前第{' '}
                        {activeThreadIdx + 1} 条）
                      </span>
                    </div>
                  </div>
                )}

                {precedingThreadPosts.map((item, idx) =>
                  renderThreadSiblingCard(item, idx, idx > 0, true),
                )}

                <div
                  data-testid={
                    hasMultiPostThread ? 'thread-post-item-active' : undefined
                  }
                  className={cn(hasMultiPostThread && 'flex gap-3')}
                >
                  {hasMultiPostThread && (
                    <div className="flex w-7 shrink-0 flex-col items-center">
                      {activeThreadIdx > 0 && (
                        <div className="h-3 w-0.5 bg-line-strong" />
                      )}
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground shadow-sm">
                        {activeThreadIdx + 1}
                      </span>
                      {followingThreadPosts.length > 0 && (
                        <div className="w-0.5 flex-1 bg-line-strong" />
                      )}
                    </div>
                  )}
                  <div
                    className={cn(
                      'min-w-0 flex-1',
                      hasMultiPostThread &&
                        followingThreadPosts.length > 0 &&
                        'pb-3',
                    )}
                  >
                    {/* Main Semantic Article */}
                    <article
                      className={cn(
                        'rounded-2xl border bg-surface shadow-card',
                        hasMultiPostThread
                          ? 'border-accent/60 ring-2 ring-accent/20'
                          : 'border-line-subtle',
                      )}
                    >
                      {/* Author Header */}
                      <header className="flex items-center justify-between gap-3 border-b border-line-subtle px-5 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <a
                            href={buildUserHref(post.author.id)}
                            onClick={(e) =>
                              handleAuthorLinkClick(post.author.id, e)
                            }
                            aria-label={`查看 ${post.author.nickname} 的主页`}
                            className="shrink-0 transition-opacity hover:opacity-80"
                          >
                            <AvatarBadge
                              nickname={post.author.nickname}
                              seed={post.author.avatarSeed}
                              avatarUrl={post.author.avatarUrl}
                              size="md"
                            />
                          </a>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <a
                                href={buildUserHref(post.author.id)}
                                onClick={(e) =>
                                  handleAuthorLinkClick(post.author.id, e)
                                }
                                className="truncate text-sm font-bold text-ink-primary transition-colors hover:text-accent-text"
                              >
                                {post.author.nickname}
                              </a>
                              {post.author.isOfficial && (
                                <OfficialBadge
                                  label={post.author.officialBadge}
                                />
                              )}
                              {post.isPinned && (
                                <span
                                  data-testid="post-detail-pinned-badge"
                                  className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-text"
                                >
                                  <Pin className="h-2.5 w-2.5" />
                                  已置顶
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                              <time dateTime={post.createdAt}>
                                {formatRelativeTime(post.createdAt)}
                              </time>
                              {(Boolean(post.editedAt) ||
                                isPostEdited(post)) && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <button
                                    type="button"
                                    data-testid="post-edited-badge"
                                    onClick={() => setHistoryDialogOpen(true)}
                                    title={
                                      post.editedAt || post.updatedAt
                                        ? `最近编辑于 ${formatRelativeTime(post.editedAt || post.updatedAt || post.createdAt)}，点击查看编辑历史`
                                        : '已编辑，点击查看编辑历史'
                                    }
                                    className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text"
                                  >
                                    <History className="h-3 w-3" />
                                    <span>已编辑</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {currentUser?.id === post.author.id ? (
                          (() => {
                            const resolvedPinnedCount =
                              myPinnedCount ??
                              currentUser.pinnedPostIds?.length;
                            const pinQuotaFull =
                              !post.isPinned &&
                              isPinnedQuotaFull(
                                resolvedPinnedCount,
                                MAX_PINNED_POSTS,
                              );
                            const pinActionLabel = formatPinActionLabel({
                              isPinned: Boolean(post.isPinned),
                              pinnedCount: resolvedPinnedCount,
                              maxPinnedPosts: MAX_PINNED_POSTS,
                            });
                            const pinQuotaFullMessage =
                              formatPinnedQuotaFullMessage(MAX_PINNED_POSTS);
                            return (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  data-testid="pin-post-button"
                                  data-pin-quota-full={
                                    pinQuotaFull ? 'true' : undefined
                                  }
                                  aria-disabled={pinQuotaFull || undefined}
                                  title={
                                    pinQuotaFull
                                      ? pinQuotaFullMessage
                                      : undefined
                                  }
                                  onClick={async () => {
                                    if (togglingPin) return;
                                    const nextPinned = !post.isPinned;
                                    if (nextPinned && pinQuotaFull) {
                                      onToast?.(pinQuotaFullMessage, 'error');
                                      return;
                                    }
                                    setTogglingPin(true);
                                    try {
                                      const res = nextPinned
                                        ? await api.pinMyPost(post.id)
                                        : await api.unpinMyPost(post.id);
                                      const nextOrderIdx =
                                        res.pinnedPostIds.indexOf(post.id);
                                      const updatedPost: PostItem = {
                                        ...post,
                                        isPinned: nextPinned,
                                        pinOrder:
                                          nextOrderIdx >= 0
                                            ? nextOrderIdx
                                            : null,
                                      };
                                      setPost(updatedPost);
                                      onPostUpdated(updatedPost, {
                                        kind: 'engagement',
                                        pinChanged: true,
                                        pinnedPostIds: res.pinnedPostIds,
                                      });
                                      onToast?.(
                                        nextPinned
                                          ? '已置顶到个人主页'
                                          : '已取消置顶',
                                      );
                                    } catch (err) {
                                      onToast?.(
                                        err instanceof ApiError
                                          ? err.message
                                          : '置顶操作失败，请稍后重试',
                                        'error',
                                      );
                                    } finally {
                                      setTogglingPin(false);
                                    }
                                  }}
                                  disabled={
                                    deleting || editingBusy || togglingPin
                                  }
                                  className={cn(
                                    'shrink-0',
                                    post.isPinned
                                      ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                                      : pinQuotaFull
                                        ? 'cursor-not-allowed text-ink-muted hover:bg-surface-subtle hover:text-ink-muted'
                                        : 'text-ink-secondary hover:bg-accent-soft hover:text-accent-text',
                                  )}
                                >
                                  {togglingPin ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : post.isPinned ? (
                                    <PinOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pin className="h-3.5 w-3.5" />
                                  )}
                                  {pinActionLabel}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  data-testid="post-detail-mute-thread-btn"
                                  onClick={() => void handleToggleThreadMute()}
                                  disabled={
                                    deleting ||
                                    editingBusy ||
                                    togglingPin ||
                                    togglingThreadMute
                                  }
                                  className={cn(
                                    'shrink-0',
                                    post.isThreadMuted
                                      ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                                      : 'text-ink-secondary hover:bg-accent-soft hover:text-accent-text',
                                  )}
                                >
                                  {togglingThreadMute ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : post.isThreadMuted ? (
                                    <Bell className="h-3.5 w-3.5" />
                                  ) : (
                                    <BellOff className="h-3.5 w-3.5" />
                                  )}
                                  {post.isThreadMuted
                                    ? '取消静音对话'
                                    : '静音此对话'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  data-testid="edit-post-button"
                                  onClick={() => {
                                    if (isEditingPost) {
                                      requestExitEditMode();
                                    } else {
                                      openEditMode();
                                    }
                                  }}
                                  disabled={
                                    deleting || editingBusy || togglingPin
                                  }
                                  className={cn(
                                    'shrink-0',
                                    isEditingPost
                                      ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                                      : 'text-ink-secondary hover:bg-accent-soft hover:text-accent-text',
                                  )}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  编辑
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setConfirmDeleteOpen(true);
                                  }}
                                  disabled={
                                    deleting || editingBusy || togglingPin
                                  }
                                  className="shrink-0 text-danger-fg hover:bg-danger-bg hover:text-danger-fg"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  删除
                                </Button>
                              </div>
                            );
                          })()
                        ) : (
                          <LazyDetailSafetyActionMenu
                            ariaLabel="更多动态操作"
                            triggerTestId="post-detail-more-menu"
                            onToast={onToast}
                            isMuted={authorMuted}
                            isBlocked={authorBlocked}
                            isThreadMuted={Boolean(post.isThreadMuted)}
                            hideBlock={Boolean(post.author.isOfficial)}
                            reportLabel="举报动态"
                            onMuteThread={() => {
                              void handleToggleThreadMute();
                            }}
                            onUnmuteThread={() => {
                              void handleToggleThreadMute();
                            }}
                            onMute={() => {
                              const openMute = () =>
                                setMuteTarget({
                                  userId: post.author.id,
                                  nickname: post.author.nickname,
                                });
                              if (!currentUser) {
                                onRequireAuth(
                                  openMute,
                                  AUTH_PROMPT_CONTEXTS.safetyAction,
                                );
                                return;
                              }
                              openMute();
                            }}
                            onUnmute={() => {
                              void handleUnmuteAuthor();
                            }}
                            onBlock={() => {
                              const openBlock = () => {
                                setBlockError(null);
                                setBlockTarget({
                                  userId: post.author.id,
                                  nickname: post.author.nickname,
                                });
                              };
                              if (!currentUser) {
                                onRequireAuth(
                                  openBlock,
                                  AUTH_PROMPT_CONTEXTS.safetyAction,
                                );
                                return;
                              }
                              openBlock();
                            }}
                            onUnblock={() => {
                              void handleUnblockAuthor();
                            }}
                            onReport={() => {
                              const openReport = () =>
                                setReportTarget({
                                  targetType: 'post',
                                  targetId: post.id,
                                  targetAuthorId: post.author.id,
                                  targetAuthorNickname: post.author.nickname,
                                  targetAuthorIsOfficial:
                                    post.author.isOfficial,
                                  previewText: post.content,
                                });
                              if (!currentUser) {
                                onRequireAuth(
                                  openReport,
                                  AUTH_PROMPT_CONTEXTS.safetyAction,
                                );
                                return;
                              }
                              openReport();
                            }}
                          />
                        )}
                      </header>

                      {/* Article Body or Inline Edit Panel */}
                      <div className="px-5 py-5 space-y-4">
                        {currentUser && post.isThreadMuted && (
                          <div
                            role="status"
                            data-testid="post-detail-thread-muted-banner"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/25 bg-accent-soft/70 px-3.5 py-2.5 text-xs text-ink-primary"
                          >
                            <div className="flex items-center gap-2">
                              <BellOff className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                              <span>已静音此对话通知，新互动将不再提醒</span>
                            </div>
                            <button
                              type="button"
                              disabled={togglingThreadMute}
                              data-testid="post-detail-unmute-thread-btn"
                              onClick={() => void handleToggleThreadMute()}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-accent-text transition hover:bg-accent-soft hover:underline disabled:opacity-50"
                            >
                              {togglingThreadMute && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              取消静音
                            </button>
                          </div>
                        )}
                        {post.feedbackTicket && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
                            <TicketStatusBadge
                              status={post.feedbackTicket.status}
                            />
                            <span className="text-[11px] text-ink-muted">
                              工单编号 {post.feedbackTicket.id.slice(0, 12)}
                            </span>
                          </div>
                        )}

                        {isEditingPost ? (
                          <LazySectionBoundary
                            resetKeys={[post.id, isEditingPost]}
                            title="编辑表单加载失败"
                            description="动态编辑模块加载异常，你可以重试或刷新页面后再编辑。"
                            fallback={
                              <div
                                aria-hidden="true"
                                className="h-44 animate-pulse rounded-xl border border-line-strong bg-surface-subtle p-4 sm:p-5"
                              />
                            }
                          >
                            <LazyPostEditorForm
                              post={post}
                              currentUser={currentUser}
                              onBusyChange={setEditingBusy}
                              onDirtyChange={setEditingDirty}
                              onCancel={requestExitEditMode}
                              onSaved={(updated) => {
                                setPost(updated);
                                onPostUpdated(updated, { kind: 'content' });
                                setPendingEditDiscard(null);
                                closeEditModeImmediately();
                                onToast?.('动态已更新');
                              }}
                              formTestId="inline-post-edit-form"
                              contentTestId="edit-post-content-input"
                              submitTestId="save-post-edit-btn"
                              className="rounded-xl border border-line-strong bg-surface-subtle p-4 sm:p-5"
                              headerSlot={
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-ink-primary">
                                    编辑帖子内容
                                  </span>
                                  <span className="text-xs text-ink-muted">
                                    支持多图管理、Alt 描述、#话题与 @提及
                                  </span>
                                </div>
                              }
                            />
                          </LazySectionBoundary>
                        ) : authorBlocked || authorMuted ? (
                          <>
                            <h1 className="sr-only">{headingTitle}</h1>
                            <div
                              data-testid="post-detail-hidden-card"
                              className="rounded-xl border border-line-strong bg-surface-subtle p-5 text-center space-y-3"
                            >
                              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-sm ring-1 ring-line-subtle">
                                {authorBlocked ? (
                                  <Ban className="h-5 w-5 text-danger-fg" />
                                ) : (
                                  <VolumeX className="h-5 w-5 text-warning-fg" />
                                )}
                              </div>
                              <div className="space-y-1">
                                <p className="text-sm font-bold text-ink-primary">
                                  {authorBlocked
                                    ? '已拉黑该作者'
                                    : '已屏蔽该作者'}
                                </p>
                                <p className="text-xs leading-relaxed text-ink-secondary">
                                  {authorBlocked
                                    ? `你已拉黑 ${post.author.nickname}，该动态正文与对方评论已折叠隐藏，主信息流与收藏夹也已同步隐藏其内容。`
                                    : `你已屏蔽 ${post.author.nickname}，该动态正文与对方评论已折叠隐藏，主信息流与收藏夹也已同步隐藏其内容。`}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                {authorBlocked && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    data-testid="post-detail-unblock-btn"
                                    disabled={authorSafetyBusy}
                                    onClick={() => void handleUnblockAuthor()}
                                  >
                                    {authorSafetyBusy && (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    )}
                                    解除拉黑
                                  </Button>
                                )}
                                {authorMuted && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    data-testid="post-detail-unmute-btn"
                                    disabled={authorSafetyBusy}
                                    onClick={() => void handleUnmuteAuthor()}
                                  >
                                    {authorSafetyBusy && (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    )}
                                    取消屏蔽
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  data-testid="post-detail-back-feed-btn"
                                  onClick={onGoFeed}
                                >
                                  返回信息流
                                </Button>
                              </div>
                            </div>
                          </>
                        ) : (
                          (() => {
                            const filteredBy = post.filteredBy ?? [];
                            const hasMutedWordWarning = filteredBy.length > 0;
                            const mutedWordKeywords = Array.from(
                              new Set(filteredBy.map((item) => item.keyword)),
                            );
                            const mutedWordKey = `${post.id}:${filteredBy.map((item) => item.ruleId).join(',')}`;
                            const mutedWordExpanded =
                              mutedWordExpandedKey === mutedWordKey;
                            const mutedWordWarningText =
                              mutedWordKeywords.length > 0
                                ? `已命中屏蔽词「${mutedWordKeywords.join('、')}」`
                                : '已命中屏蔽词规则';
                            const contentWarning = (
                              post.contentWarning ?? ''
                            ).trim();
                            const hasContentWarning = contentWarning.length > 0;
                            const cwExpanded = cwExpandedPostId === post.id;

                            return (
                              <>
                                <h1 className="sr-only">
                                  {hasMutedWordWarning && !mutedWordExpanded
                                    ? `屏蔽词折叠：${mutedWordWarningText}`
                                    : hasContentWarning && !cwExpanded
                                      ? `内容警告：${contentWarning}`
                                      : headingTitle}
                                </h1>

                                {hasMutedWordWarning && (
                                  <ContentWarningBanner
                                    label="屏蔽词折叠："
                                    warning={mutedWordWarningText}
                                    expanded={mutedWordExpanded}
                                    onToggle={() =>
                                      setMutedWordExpandedKey((prev) =>
                                        prev === mutedWordKey
                                          ? null
                                          : mutedWordKey,
                                      )
                                    }
                                    bannerTestId="muted-word-warning-banner"
                                    textTestId="muted-word-warning-text"
                                    toggleTestId="muted-word-warning-toggle"
                                  />
                                )}

                                {(!hasMutedWordWarning || mutedWordExpanded) &&
                                  hasContentWarning && (
                                    <ContentWarningBanner
                                      warning={contentWarning}
                                      expanded={cwExpanded}
                                      onToggle={() =>
                                        setCwExpandedPostId((prev) =>
                                          prev === post.id ? null : post.id,
                                        )
                                      }
                                    />
                                  )}

                                {(!hasMutedWordWarning || mutedWordExpanded) &&
                                  (!hasContentWarning || cwExpanded) && (
                                    <>
                                      {post.content.trim().length > 0 && (
                                        <p className="whitespace-pre-wrap text-[15px] sm:text-base leading-relaxed text-ink-primary break-words">
                                          <HashtagText
                                            content={post.content}
                                            mentions={post.mentions}
                                            onSelectTag={handleSelectTag}
                                            onSelectMention={
                                              handleSelectMention
                                            }
                                          />
                                        </p>
                                      )}

                                      {post.poll ? (
                                        <LazySectionBoundary
                                          resetKeys={[post.id, post.poll.id]}
                                          title="投票卡片加载失败"
                                          description="该投票模块暂时无法加载，帖子正文与评论区仍可正常浏览。"
                                          fallback={
                                            <div
                                              aria-hidden="true"
                                              className="h-32 animate-pulse rounded-2xl border border-line-subtle bg-surface-subtle"
                                            />
                                          }
                                        >
                                          <LazyPostPollCard
                                            postId={post.id}
                                            poll={post.poll}
                                            isAuthenticated={Boolean(
                                              currentUser,
                                            )}
                                            onRequireAuth={onRequireAuth}
                                            onPollUpdated={handlePollUpdated}
                                            onToast={onToast}
                                          />
                                        </LazySectionBoundary>
                                      ) : postImages.length > 0 &&
                                        !shouldFallbackToLinkPreview ? (
                                        <PostImagesGrid
                                          key={imagesKey || post.id}
                                          images={postImages}
                                          fallbackAlt={
                                            headingTitle || '动态配图'
                                          }
                                          variant="detail"
                                          isSensitive={Boolean(
                                            post.isSensitive,
                                          )}
                                          onAllImagesError={
                                            handleAllImagesError
                                          }
                                        />
                                      ) : primaryPreviewUrl ? (
                                        <LinkPreview url={primaryPreviewUrl} />
                                      ) : null}

                                      {post.quotedPost && (
                                        <QuotedPostCard
                                          quotedPost={post.quotedPost}
                                          onOpenPost={handleOpenPost}
                                          quotingPostId={post.id}
                                          quotingPostAuthorId={post.author.id}
                                          currentUserId={
                                            currentUser?.id ?? null
                                          }
                                          onDetachQuote={onDetachQuote}
                                          onRestoreQuote={onRestoreQuote}
                                        />
                                      )}

                                      {(post.tags.length > 0 ||
                                        fallbackTags.length > 0) && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                          {post.tags.map((tag) => (
                                            <a
                                              key={tag}
                                              href={buildTopicHref(tag)}
                                              onClick={(e) =>
                                                handleTagLinkClick(tag, e)
                                              }
                                              className="inline-flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft"
                                            >
                                              <Hash className="h-3 w-3" />
                                              {tag}
                                            </a>
                                          ))}
                                        </div>
                                      )}
                                    </>
                                  )}
                              </>
                            );
                          })()
                        )}
                      </div>

                      {/* Clickable Interaction Stats Row: Likes, Reposts, Quotes */}
                      {(() => {
                        const isPostAuthor = Boolean(
                          currentUser && currentUser.id === post.author.id,
                        );
                        const likesCount = post.likesCount ?? 0;
                        const repostsCount = post.repostsCount ?? 0;
                        const quotesCount = post.quotesCount ?? 0;
                        const statItems: Array<{
                          key: PostInteractionTab;
                          label: string;
                          count: number;
                          canOpen: boolean;
                        }> = [
                          {
                            key: 'likes',
                            label: '点赞',
                            count: likesCount,
                            canOpen: likesCount > 0 || isPostAuthor,
                          },
                          {
                            key: 'reposts',
                            label: '转发',
                            count: repostsCount,
                            canOpen: repostsCount > 0 || isPostAuthor,
                          },
                          {
                            key: 'quotes',
                            label: '引用',
                            count: quotesCount,
                            canOpen: quotesCount > 0 || isPostAuthor,
                          },
                        ];
                        return (
                          <div
                            data-testid="post-detail-interaction-stats"
                            className="flex flex-wrap items-center gap-4 border-t border-line-subtle px-5 py-2.5 text-xs text-ink-secondary"
                          >
                            {statItems.map((stat) => (
                              <button
                                key={stat.key}
                                type="button"
                                disabled={!stat.canOpen}
                                data-testid={`post-stat-${stat.key}`}
                                onClick={() => openInteractionsDialog(stat.key)}
                                className={cn(
                                  'inline-flex items-baseline gap-1 transition-colors',
                                  stat.canOpen
                                    ? 'cursor-pointer hover:text-ink-primary hover:underline underline-offset-4'
                                    : 'cursor-default text-ink-muted',
                                )}
                              >
                                <span className="font-semibold tabular-nums text-ink-primary">
                                  {stat.count}
                                </span>
                                <span>{stat.label}</span>
                              </button>
                            ))}
                          </div>
                        );
                      })()}

                      {/* Action Bar: Like, Bookmark, Share, Views */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleLike(post.id)}
                            aria-pressed={post.likedByMe}
                            aria-label={post.likedByMe ? '取消点赞' : '点赞'}
                            className={cn(
                              'h-8 rounded-full gap-1.5 px-3 text-xs',
                              post.likedByMe &&
                                'border-danger-border bg-danger-bg text-danger-fg hover:bg-danger-bg/80',
                            )}
                          >
                            <Heart
                              className={cn(
                                'h-3.5 w-3.5',
                                post.likedByMe && 'fill-current',
                              )}
                            />
                            <span className="tabular-nums">
                              {post.likesCount}
                            </span>
                          </Button>
                          <LazyDetailRepostMenu
                            post={post}
                            placement="down"
                            align="left"
                            triggerVariant="detail"
                            onToggleRepost={handleToggleRepost}
                            onQuotePost={onQuotePost}
                            onToast={onToast}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleBookmark(post.id)}
                            aria-label={
                              post.bookmarkedByMe ? '取消收藏' : '收藏'
                            }
                            className={cn(
                              'h-8 rounded-full gap-1.5 px-3 text-xs',
                              post.bookmarkedByMe &&
                                'border-warning-border bg-warning-bg text-warning-fg hover:bg-warning-bg/80',
                            )}
                          >
                            <Bookmark
                              className={cn(
                                'h-3.5 w-3.5',
                                post.bookmarkedByMe && 'fill-current',
                              )}
                            />
                            <span className="tabular-nums">
                              {post.bookmarksCount ?? 0}
                            </span>
                          </Button>
                          {currentUser && onManageBookmarkCollections && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              data-testid={`post-detail-bookmark-collections-${post.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onManageBookmarkCollections(post, e);
                              }}
                              aria-label="整理到收藏夹"
                              title="加入或移出收藏夹"
                              className="h-8 rounded-full gap-1.5 px-3 text-xs"
                            >
                              <FolderPlus className="h-3.5 w-3.5" />
                              <span>收藏夹</span>
                            </Button>
                          )}
                          <LazyDetailSharePostMenu
                            post={post}
                            placement="down"
                            align="left"
                            triggerVariant="detail"
                            onShareViaDm={(targetPost) =>
                              onShareViaDm?.(targetPost)
                            }
                            onShareSuccess={handlePostShared}
                            onToast={onToast}
                          />
                        </div>

                        <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                          <Eye className="h-3.5 w-3.5" />
                          <span className="tabular-nums">
                            {post.viewsCount ?? 0}
                          </span>
                        </span>
                      </div>
                    </article>
                  </div>
                </div>

                {followingThreadPosts.map((item, relIdx) => {
                  const orderIdx = activeThreadIdx + 1 + relIdx;
                  return renderThreadSiblingCard(
                    item,
                    orderIdx,
                    true,
                    orderIdx < threadPosts.length - 1,
                  );
                })}
              </div>
            );
          })()}

          {/* Comments Section */}
          <section
            aria-label="评论区"
            className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-card space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 text-sm font-bold text-ink-primary">
                  <MessageCircle className="h-4 w-4 text-ink-secondary" />
                  <h2>评论 ({post.commentsCount})</h2>
                </div>
                <fieldset
                  aria-label="评论排序方式"
                  data-testid="comment-sort-selector"
                  className="inline-flex items-center rounded-full border border-line-subtle bg-surface-subtle p-0.5 text-xs"
                >
                  {COMMENT_SORT_OPTIONS.map((opt) => {
                    const isActive = commentSort === opt.value;
                    const isDisabled =
                      opt.value === 'following_first' && !currentUser;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`comment-sort-${opt.value}`}
                        aria-pressed={isActive}
                        disabled={isDisabled}
                        title={
                          isDisabled
                            ? '登录后可使用关注优先排序'
                            : `按${opt.label}排序`
                        }
                        onClick={() => {
                          void handleChangeCommentSort(opt.value);
                        }}
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                          isActive
                            ? 'bg-surface text-ink-primary shadow-sm'
                            : isDisabled
                              ? 'cursor-not-allowed text-ink-muted opacity-50'
                              : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                  {switchingCommentSort && (
                    <Loader2
                      aria-label="切换排序中"
                      className="mx-1.5 h-3 w-3 animate-spin text-ink-muted"
                    />
                  )}
                </fieldset>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {post.language && (
                  <span
                    data-testid="detail-language-badge"
                    title={`动态语言：${formatLanguageLabel(post.language)}`}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary"
                  >
                    <Globe className="h-3 w-3 shrink-0" />
                    <span>{formatLanguageShortLabel(post.language)}</span>
                  </span>
                )}
                {post.visibility && post.visibility !== 'public' && (
                  <span
                    data-testid="detail-visibility-badge"
                    title={getPostVisibilityOption(post.visibility).description}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                      post.visibility === 'followers'
                        ? 'bg-accent-soft text-accent-text'
                        : 'bg-surface-muted text-ink-secondary',
                    )}
                  >
                    {post.visibility === 'followers' ? (
                      <Users className="h-3 w-3 shrink-0" />
                    ) : (
                      <EyeOff className="h-3 w-3 shrink-0" />
                    )}
                    <span>
                      {getPostVisibilityOption(post.visibility).badgeLabel}
                    </span>
                  </span>
                )}
                {post.replyPolicy && post.replyPolicy !== 'everyone' && (
                  <span
                    data-testid="detail-reply-policy-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary"
                  >
                    {post.replyPolicy === 'following' ? (
                      <UserCheck className="h-3 w-3 shrink-0" />
                    ) : post.replyPolicy === 'mentioned' ? (
                      <AtSign className="h-3 w-3 shrink-0" />
                    ) : (
                      <Lock className="h-3 w-3 shrink-0" />
                    )}
                    <span>
                      {getReplyPolicyOption(post.replyPolicy).badgeLabel}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {actionError && (
              <Banner
                variant="danger"
                onDismiss={() => setActionError(null)}
                className="px-3 py-2"
              >
                {actionError}
              </Banner>
            )}

            {isAdmin && post.feedbackTicket && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-info-border bg-info-bg px-3 py-2">
                <span className="text-xs font-semibold text-info-fg">
                  管理员工单联动：
                </span>
                <select
                  aria-label="变更工单状态"
                  data-testid="admin-ticket-status-select"
                  value={selectedTicketStatus}
                  onChange={(e) =>
                    setSelectedTicketStatus(
                      e.target.value as '' | FeedbackTicketStatus,
                    )
                  }
                  className="rounded-lg border border-line-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <option value="">仅回复（不变更状态）</option>
                  {(
                    ['confirmed', 'in_progress', 'launched', 'closed'] as const
                  ).map((st) => (
                    <option key={st} value={st}>
                      更新为：{TICKET_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {post.canReply === false &&
            !(isAdmin && post.feedbackTicket && selectedTicketStatus) ? (
              <div
                role="status"
                data-testid="reply-disabled-notice"
                className="flex items-center gap-2.5 rounded-2xl border border-line-subtle bg-surface-subtle px-4 py-3 text-xs font-medium text-ink-secondary"
              >
                <Lock className="h-4 w-4 shrink-0 text-ink-muted" />
                <span>
                  {post.replyDisabledReason ||
                    getReplyPolicyOption(post.replyPolicy).disabledReason ||
                    '当前无法发表评论'}
                </span>
              </div>
            ) : currentUser ||
              (isAdmin && post.feedbackTicket && selectedTicketStatus) ? (
              <LazySectionBoundary
                resetKeys={[post.id]}
                title="评论输入框加载失败"
                fallback={
                  <div className="flex h-[116px] items-center justify-center rounded-2xl border border-line-strong bg-surface-subtle p-3">
                    <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
                  </div>
                }
              >
                <LazyCommentComposer
                  key={post.id}
                  textareaRef={commentTextareaRef}
                  focusRequestId={commentFocusRequestId}
                  onFocusRequestConsumed={() => {
                    onFocusReplyConsumedRef.current?.();
                  }}
                  submitting={submittingComment}
                  placeholder="写下你的评论或补充建议，支持换行与 @提及..."
                  onSubmitComment={submitComment}
                />
              </LazySectionBoundary>
            ) : (
              <div
                data-testid="guest-comment-prompt"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface-subtle px-4 py-3.5"
              >
                <span className="text-xs text-ink-muted">
                  登录后即可发表评论或参与讨论
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.comment)
                  }
                  className="h-8 shrink-0 rounded-full px-4 text-xs"
                >
                  登录后发表评论
                </Button>
              </div>
            )}

            {comments.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-muted">
                {post.canReply === false
                  ? '暂无评论'
                  : '还没有评论，来做第一个留言的人吧'}
              </p>
            ) : (
              <ul className="space-y-3">
                {comments.map((cm) => {
                  const replies = cm.replies ?? [];
                  const visibleReplies = replies.filter(
                    (rp) => !rp.hiddenByAuthor,
                  );
                  const hiddenReplies = replies.filter((rp) =>
                    Boolean(rp.hiddenByAuthor),
                  );
                  const hiddenRepliesExpanded =
                    expandedHiddenReplyCommentIds.has(cm.id);
                  const isReplyingHere = replyTarget?.commentId === cm.id;
                  const canModerateHidden =
                    isAdmin ||
                    Boolean(currentUser && currentUser.id === post.author.id);
                  const canHideComment =
                    canModerateHidden && (isAdmin || !cm.ticketEvent);
                  const canDeleteComment =
                    isAdmin ||
                    (Boolean(currentUser) &&
                      !cm.ticketEvent &&
                      (currentUser?.id === cm.author.id ||
                        currentUser?.id === post.author.id));
                  return (
                    <li
                      key={cm.id}
                      id={`comment-${cm.id}`}
                      data-highlighted={
                        highlightedCommentId === cm.id ? 'true' : undefined
                      }
                      className={cn(
                        'rounded-2xl bg-surface-subtle p-3.5 text-sm space-y-2 motion-safe:transition-colors duration-300',
                        highlightedCommentId === cm.id &&
                          'ring-2 ring-accent bg-accent-soft/50',
                      )}
                    >
                      <div className="flex gap-2.5">
                        <a
                          href={buildUserHref(cm.author.id)}
                          onClick={(e) =>
                            handleAuthorLinkClick(cm.author.id, e)
                          }
                          aria-label={`查看 ${cm.author.nickname} 的主页`}
                          className="shrink-0 mt-0.5"
                        >
                          <AvatarBadge
                            nickname={cm.author.nickname}
                            seed={cm.author.avatarSeed}
                            avatarUrl={cm.author.avatarUrl}
                            size="sm"
                          />
                        </a>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <a
                                href={buildUserHref(cm.author.id)}
                                onClick={(e) =>
                                  handleAuthorLinkClick(cm.author.id, e)
                                }
                                className="truncate font-semibold text-ink-primary transition-colors hover:text-accent-text"
                              >
                                {cm.author.nickname}
                              </a>
                              {cm.author.isOfficial && (
                                <OfficialBadge
                                  label={cm.author.officialBadge}
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <time
                                dateTime={cm.createdAt}
                                className="text-[11px] text-ink-muted"
                              >
                                {formatRelativeTime(cm.createdAt)}
                              </time>
                              <button
                                type="button"
                                disabled={post.canReply === false}
                                title={
                                  post.canReply === false
                                    ? post.replyDisabledReason ||
                                      getReplyPolicyOption(post.replyPolicy)
                                        .disabledReason ||
                                      '当前无法回复'
                                    : undefined
                                }
                                onClick={() =>
                                  handleOpenReply(
                                    cm.id,
                                    cm.author.nickname,
                                    cm.author.id,
                                  )
                                }
                                className={cn(
                                  'text-xs font-medium transition-colors',
                                  post.canReply === false
                                    ? 'cursor-not-allowed text-ink-muted opacity-50'
                                    : 'text-ink-secondary hover:text-accent-text',
                                )}
                              >
                                回复
                              </button>
                              {currentUser?.id !== cm.author.id && (
                                <button
                                  type="button"
                                  data-testid={`report-comment-btn-${cm.id}`}
                                  onClick={() => {
                                    const openReport = () =>
                                      setReportTarget({
                                        targetType: 'comment',
                                        targetId: cm.id,
                                        targetAuthorId: cm.author.id,
                                        targetAuthorNickname:
                                          cm.author.nickname,
                                        targetAuthorIsOfficial:
                                          cm.author.isOfficial,
                                        previewText: cm.content,
                                      });
                                    if (!currentUser) {
                                      onRequireAuth(
                                        openReport,
                                        AUTH_PROMPT_CONTEXTS.safetyAction,
                                      );
                                      return;
                                    }
                                    openReport();
                                  }}
                                  className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                  aria-label="举报评论"
                                >
                                  <Flag className="h-3 w-3" />
                                  <span>举报</span>
                                </button>
                              )}
                              {canHideComment && (
                                <button
                                  type="button"
                                  data-testid={`hide-comment-btn-${cm.id}`}
                                  disabled={togglingHiddenCommentIds.has(cm.id)}
                                  onClick={() => {
                                    void handleHideComment(cm);
                                  }}
                                  className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink-primary disabled:opacity-50"
                                  aria-label="隐藏评论"
                                >
                                  <EyeOff className="h-3 w-3" />
                                  <span>隐藏</span>
                                </button>
                              )}
                              {canDeleteComment && (
                                <button
                                  type="button"
                                  data-testid={`delete-comment-btn-${cm.id}`}
                                  onClick={() => {
                                    setDeleteCommentError(null);
                                    setDeleteCommentTarget({
                                      id: cm.id,
                                      repliesCount: replies.length,
                                    });
                                  }}
                                  className="text-xs font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                >
                                  删除
                                </button>
                              )}
                            </div>
                          </div>
                          {cm.ticketEvent && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <TicketStatusBadge
                                status={cm.ticketEvent.toStatus}
                                prefix="工单状态："
                                testId="comment-ticket-status"
                              />
                              <span className="text-[11px] text-ink-muted">
                                ({cm.ticketEvent.fromStatusLabel} →{' '}
                                {cm.ticketEvent.toStatusLabel})
                              </span>
                            </div>
                          )}
                          <p className="mt-1 whitespace-pre-wrap text-ink-secondary break-words">
                            <HashtagText
                              content={cm.content}
                              mentions={cm.mentions}
                              onSelectTag={handleSelectTag}
                              onSelectMention={handleSelectMention}
                            />
                          </p>
                        </div>
                      </div>

                      {(visibleReplies.length > 0 ||
                        hiddenReplies.length > 0) && (
                        <div className="ml-6 sm:ml-8 space-y-2 border-l-2 border-line-subtle pl-3">
                          {visibleReplies.length > 0 && (
                            <ul className="space-y-2">
                              {visibleReplies.map((rp) => (
                                <li
                                  key={rp.id}
                                  id={`comment-${rp.id}`}
                                  data-highlighted={
                                    highlightedCommentId === rp.id
                                      ? 'true'
                                      : undefined
                                  }
                                  className={cn(
                                    'flex gap-2 rounded-xl px-2 py-1.5 -mx-2 text-xs motion-safe:transition-colors duration-300',
                                    highlightedCommentId === rp.id &&
                                      'ring-2 ring-accent bg-accent-soft/50',
                                  )}
                                >
                                  <a
                                    href={buildUserHref(rp.author.id)}
                                    onClick={(e) =>
                                      handleAuthorLinkClick(rp.author.id, e)
                                    }
                                    aria-label={`查看 ${rp.author.nickname} 的主页`}
                                    className="shrink-0 mt-0.5"
                                  >
                                    <AvatarBadge
                                      nickname={rp.author.nickname}
                                      seed={rp.author.avatarSeed}
                                      avatarUrl={rp.author.avatarUrl}
                                      size="sm"
                                    />
                                  </a>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <a
                                          href={buildUserHref(rp.author.id)}
                                          onClick={(e) =>
                                            handleAuthorLinkClick(
                                              rp.author.id,
                                              e,
                                            )
                                          }
                                          className="font-semibold text-ink-primary hover:text-accent-text"
                                        >
                                          {rp.author.nickname}
                                        </a>
                                        {rp.replyToUser && (
                                          <span className="text-ink-muted">
                                            回复 @{rp.replyToUser.nickname}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <time
                                          dateTime={rp.createdAt}
                                          className="text-[11px] text-ink-muted"
                                        >
                                          {formatRelativeTime(rp.createdAt)}
                                        </time>
                                        <button
                                          type="button"
                                          disabled={post.canReply === false}
                                          title={
                                            post.canReply === false
                                              ? post.replyDisabledReason ||
                                                getReplyPolicyOption(
                                                  post.replyPolicy,
                                                ).disabledReason ||
                                                '当前无法回复'
                                              : undefined
                                          }
                                          onClick={() =>
                                            handleOpenReply(
                                              cm.id,
                                              rp.author.nickname,
                                              rp.author.id,
                                            )
                                          }
                                          className={cn(
                                            'text-[11px] font-medium',
                                            post.canReply === false
                                              ? 'cursor-not-allowed text-ink-muted opacity-50'
                                              : 'text-ink-secondary hover:text-accent-text',
                                          )}
                                        >
                                          回复
                                        </button>
                                        {currentUser?.id !== rp.author.id && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const openReport = () =>
                                                setReportTarget({
                                                  targetType: 'comment',
                                                  targetId: rp.id,
                                                  targetAuthorId: rp.author.id,
                                                  targetAuthorNickname:
                                                    rp.author.nickname,
                                                  targetAuthorIsOfficial:
                                                    rp.author.isOfficial,
                                                  previewText: rp.content,
                                                });
                                              if (!currentUser) {
                                                onRequireAuth(
                                                  openReport,
                                                  AUTH_PROMPT_CONTEXTS.safetyAction,
                                                );
                                                return;
                                              }
                                              openReport();
                                            }}
                                            className="text-[11px] font-medium text-ink-muted hover:text-danger-fg"
                                          >
                                            举报
                                          </button>
                                        )}
                                        {canModerateHidden && (
                                          <button
                                            type="button"
                                            data-testid={`hide-reply-btn-${rp.id}`}
                                            disabled={togglingHiddenReplyIds.has(
                                              rp.id,
                                            )}
                                            onClick={() => {
                                              void handleHideReply(
                                                cm.id,
                                                rp.id,
                                              );
                                            }}
                                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-ink-muted transition-colors hover:text-ink-primary disabled:opacity-50"
                                            aria-label="隐藏回复"
                                          >
                                            <EyeOff className="h-3 w-3" />
                                            <span>隐藏</span>
                                          </button>
                                        )}
                                        {(isAdmin ||
                                          (Boolean(currentUser) &&
                                            (currentUser?.id === rp.author.id ||
                                              currentUser?.id ===
                                                post.author.id))) && (
                                          <button
                                            type="button"
                                            data-testid={`delete-reply-btn-${rp.id}`}
                                            onClick={() => {
                                              setDeleteReplyError(null);
                                              setDeleteReplyTarget({
                                                commentId: cm.id,
                                                replyId: rp.id,
                                              });
                                            }}
                                            className="text-[11px] font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                          >
                                            删除
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    <p className="mt-0.5 whitespace-pre-wrap text-ink-secondary break-words">
                                      <HashtagText
                                        content={rp.content}
                                        mentions={rp.mentions}
                                        onSelectTag={handleSelectTag}
                                        onSelectMention={handleSelectMention}
                                      />
                                    </p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}

                          {hiddenReplies.length > 0 && (
                            <div className="pt-1 space-y-2">
                              <button
                                type="button"
                                data-testid={`toggle-hidden-replies-${cm.id}`}
                                aria-expanded={hiddenRepliesExpanded}
                                onClick={() =>
                                  toggleHiddenRepliesForComment(cm.id)
                                }
                                className="inline-flex items-center gap-1.5 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:text-ink-primary"
                              >
                                <EyeOff className="h-3 w-3" />
                                <span>
                                  {hiddenRepliesExpanded
                                    ? `收起已隐藏的 ${hiddenReplies.length} 条回复`
                                    : `已隐藏 ${hiddenReplies.length} 条回复 · 点击展开`}
                                </span>
                                {hiddenRepliesExpanded ? (
                                  <ChevronDown className="h-3 w-3" />
                                ) : (
                                  <ChevronRight className="h-3 w-3" />
                                )}
                              </button>

                              {hiddenRepliesExpanded && (
                                <ul className="space-y-2">
                                  {hiddenReplies.map((rp) => (
                                    <li
                                      key={rp.id}
                                      id={`comment-${rp.id}`}
                                      data-testid={`hidden-reply-item-${rp.id}`}
                                      className="flex gap-2 rounded-xl border border-dashed border-line-subtle bg-surface/70 px-2.5 py-2 text-xs"
                                    >
                                      <a
                                        href={buildUserHref(rp.author.id)}
                                        onClick={(e) =>
                                          handleAuthorLinkClick(rp.author.id, e)
                                        }
                                        aria-label={`查看 ${rp.author.nickname} 的主页`}
                                        className="shrink-0 mt-0.5 opacity-80"
                                      >
                                        <AvatarBadge
                                          nickname={rp.author.nickname}
                                          seed={rp.author.avatarSeed}
                                          avatarUrl={rp.author.avatarUrl}
                                          size="sm"
                                        />
                                      </a>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <a
                                              href={buildUserHref(rp.author.id)}
                                              onClick={(e) =>
                                                handleAuthorLinkClick(
                                                  rp.author.id,
                                                  e,
                                                )
                                              }
                                              className="font-semibold text-ink-secondary hover:text-accent-text"
                                            >
                                              {rp.author.nickname}
                                            </a>
                                            <span className="inline-flex items-center gap-0.5 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                                              <EyeOff className="h-2.5 w-2.5" />
                                              作者已隐藏
                                            </span>
                                            {rp.replyToUser && (
                                              <span className="text-ink-muted">
                                                回复 @{rp.replyToUser.nickname}
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0">
                                            <time
                                              dateTime={rp.createdAt}
                                              className="text-[11px] text-ink-muted"
                                            >
                                              {formatRelativeTime(rp.createdAt)}
                                            </time>
                                            {canModerateHidden && (
                                              <button
                                                type="button"
                                                data-testid={`unhide-reply-btn-${rp.id}`}
                                                disabled={togglingHiddenReplyIds.has(
                                                  rp.id,
                                                )}
                                                onClick={() => {
                                                  void handleUnhideReply(
                                                    cm.id,
                                                    rp.id,
                                                  );
                                                }}
                                                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-accent-text transition-colors hover:underline disabled:opacity-50"
                                              >
                                                <Eye className="h-3 w-3" />
                                                <span>取消隐藏</span>
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                        <p className="mt-0.5 whitespace-pre-wrap text-ink-muted break-words">
                                          <HashtagText
                                            content={rp.content}
                                            mentions={rp.mentions}
                                            onSelectTag={handleSelectTag}
                                            onSelectMention={
                                              handleSelectMention
                                            }
                                          />
                                        </p>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {isReplyingHere && (
                        <LazySectionBoundary
                          resetKeys={[
                            replyTarget.commentId,
                            replyTarget.replyToUserId ?? '',
                          ]}
                          title="回复输入框加载失败"
                          fallback={
                            <div className="ml-6 sm:ml-8 flex items-center justify-center rounded-xl border border-line-strong bg-surface py-6">
                              <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
                            </div>
                          }
                        >
                          <LazyInlineReplyComposer
                            key={`${replyTarget.commentId}:${replyTarget.replyToUserId ?? ''}`}
                            replyToNickname={replyTarget.replyToNickname}
                            submitting={submittingReply}
                            onCancel={handleCancelReply}
                            onSubmitReply={submitReply}
                          />
                        </LazySectionBoundary>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {(commentPagination.hasMore ||
              loadMoreCommentsError ||
              comments.length > 0) && (
              <div
                data-testid="comments-pagination-footer"
                className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3.5"
              >
                <span className="text-xs text-ink-muted tabular-nums">
                  已加载 {comments.length} /{' '}
                  {Math.max(commentPagination.totalTopLevel, comments.length)}{' '}
                  条评论
                </span>

                <div className="flex items-center gap-2">
                  {loadMoreCommentsError && (
                    <span className="text-xs text-danger-fg">
                      {loadMoreCommentsError}
                    </span>
                  )}
                  {commentPagination.hasMore && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="load-more-comments-button"
                      disabled={loadingMoreComments}
                      onClick={() => {
                        void handleLoadMoreComments();
                      }}
                      className="h-8 rounded-full px-4 text-xs font-medium"
                    >
                      {loadingMoreComments ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>加载中...</span>
                        </>
                      ) : (
                        <span>加载更多评论</span>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            )}
            {((commentPagination.hiddenTopLevelCount ?? 0) > 0 ||
              hiddenComments.length > 0) && (
              <div
                data-testid="hidden-comments-drawer"
                className="border-t border-line-subtle pt-3.5 space-y-3"
              >
                <button
                  type="button"
                  data-testid="hidden-comments-toggle"
                  aria-expanded={hiddenDrawerOpen}
                  onClick={handleToggleHiddenDrawer}
                  className="flex w-full items-center justify-between rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
                >
                  <span className="inline-flex items-center gap-2">
                    <EyeOff className="h-3.5 w-3.5 text-ink-muted" />
                    <span>
                      已隐藏的回复 (
                      {Math.max(
                        commentPagination.hiddenTopLevelCount ?? 0,
                        hiddenComments.length,
                      )}
                      )
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                    <span>{hiddenDrawerOpen ? '收起' : '点击查看'}</span>
                    {hiddenDrawerOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>

                {hiddenDrawerOpen && (
                  <div
                    data-testid="hidden-comments-list"
                    className="space-y-2.5"
                  >
                    {loadingHiddenComments && hiddenComments.length === 0 ? (
                      <div className="flex items-center justify-center gap-2 py-4 text-xs text-ink-muted">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>正在加载已隐藏的回复...</span>
                      </div>
                    ) : hiddenCommentsError ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg">
                        <span>{hiddenCommentsError}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void handleLoadHiddenComments();
                          }}
                          className="font-semibold underline"
                        >
                          重试
                        </button>
                      </div>
                    ) : hiddenComments.length === 0 ? (
                      <p className="py-3 text-center text-xs text-ink-muted">
                        暂无已隐藏的评论
                      </p>
                    ) : (
                      <>
                        <ul className="space-y-2.5">
                          {hiddenComments.map((cm) => {
                            const canModerateHidden =
                              isAdmin ||
                              Boolean(
                                currentUser &&
                                  currentUser.id === post.author.id,
                              );
                            return (
                              <li
                                key={cm.id}
                                data-testid={`hidden-comment-item-${cm.id}`}
                                className="rounded-2xl border border-dashed border-line-subtle bg-surface-subtle/70 p-3.5 text-sm space-y-2"
                              >
                                <div className="flex gap-2.5">
                                  <a
                                    href={buildUserHref(cm.author.id)}
                                    onClick={(e) =>
                                      handleAuthorLinkClick(cm.author.id, e)
                                    }
                                    aria-label={`查看 ${cm.author.nickname} 的主页`}
                                    className="shrink-0 mt-0.5 opacity-80"
                                  >
                                    <AvatarBadge
                                      nickname={cm.author.nickname}
                                      seed={cm.author.avatarSeed}
                                      avatarUrl={cm.author.avatarUrl}
                                      size="sm"
                                    />
                                  </a>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                        <a
                                          href={buildUserHref(cm.author.id)}
                                          onClick={(e) =>
                                            handleAuthorLinkClick(
                                              cm.author.id,
                                              e,
                                            )
                                          }
                                          className="truncate font-semibold text-ink-secondary hover:text-accent-text"
                                        >
                                          {cm.author.nickname}
                                        </a>
                                        <span
                                          data-testid={`hidden-comment-badge-${cm.id}`}
                                          className="inline-flex items-center gap-0.5 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-muted"
                                        >
                                          <EyeOff className="h-2.5 w-2.5" />
                                          作者已隐藏
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <time
                                          dateTime={cm.createdAt}
                                          className="text-[11px] text-ink-muted"
                                        >
                                          {formatRelativeTime(cm.createdAt)}
                                        </time>
                                        {canModerateHidden && (
                                          <button
                                            type="button"
                                            data-testid={`unhide-comment-btn-${cm.id}`}
                                            disabled={togglingHiddenCommentIds.has(
                                              cm.id,
                                            )}
                                            onClick={() => {
                                              void handleUnhideComment(cm);
                                            }}
                                            className="inline-flex items-center gap-0.5 text-xs font-medium text-accent-text transition-colors hover:underline disabled:opacity-50"
                                          >
                                            <Eye className="h-3 w-3" />
                                            <span>取消隐藏</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-ink-muted break-words">
                                      <HashtagText
                                        content={cm.content}
                                        mentions={cm.mentions}
                                        onSelectTag={handleSelectTag}
                                        onSelectMention={handleSelectMention}
                                      />
                                    </p>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ul>

                        {hiddenPagination.hasMore && (
                          <div className="flex justify-center pt-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={loadingHiddenComments}
                              onClick={() => {
                                void handleLoadHiddenComments({ append: true });
                              }}
                              className="h-8 rounded-full px-4 text-xs font-medium"
                            >
                              {loadingHiddenComments ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>加载中...</span>
                                </>
                              ) : (
                                <span>加载更多已隐藏评论</span>
                              )}
                            </Button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Related Topics & Recommended Posts for Internal Linking */}
          {(relatedPosts.length > 0 || displayTopics.length > 0) && (
            <aside
              aria-label="相关推荐"
              className="rounded-2xl border border-line-subtle bg-surface p-5 shadow-card space-y-5"
            >
              {displayTopics.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                    <Hash className="h-3.5 w-3.5 text-accent-text" />
                    <h2>相关话题</h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {displayTopics.map((tag) => (
                      <a
                        key={tag}
                        href={buildTopicHref(tag)}
                        onClick={(e) => handleTagLinkClick(tag, e)}
                        className="inline-flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface-subtle px-3 py-1 text-xs font-medium text-accent-text transition-colors hover:border-info-border hover:bg-accent-soft"
                      >
                        <Hash className="h-3 w-3" />
                        <span>{tag}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {relatedPosts.length > 0 && (
                <RelatedPostsList
                  label={relatedLabel}
                  posts={relatedPosts}
                  onSelectPost={handleRelatedPostClick}
                />
              )}
            </aside>
          )}
        </>
      ) : (
        /* Standalone 404 / Transient Error State */
        <div
          data-testid="post-detail-error"
          data-error-kind={errorKind ?? 'transient'}
          className="flex flex-col items-center justify-center rounded-2xl border border-line-subtle bg-surface px-6 py-16 text-center shadow-card space-y-4"
        >
          <h1 className="text-lg font-bold text-ink-primary">
            {errorKind === 'not_found' ? '无法访问该动态' : '动态加载失败'}
          </h1>
          <p className="max-w-sm text-sm text-ink-secondary">
            {error ||
              (errorKind === 'not_found'
                ? '该动态不存在或已被删除'
                : '网络异常或服务暂时不可用，请稍后重试')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {errorKind !== 'not_found' && (
              <Button
                type="button"
                size="sm"
                onClick={() => setReloadKey((k) => k + 1)}
                className="h-9 rounded-full px-5 text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载
              </Button>
            )}
            <a
              href="/"
              onClick={handleHomeLinkClick}
              className={cn(
                'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-semibold transition-colors',
                errorKind === 'not_found'
                  ? 'bg-accent text-accent-foreground hover:bg-accent-hover'
                  : 'border border-line-subtle bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
              )}
            >
              <Home className="h-3.5 w-3.5" />
              返回社区首页
            </a>
          </div>
        </div>
      )}

      {confirmDeleteOpen && (
        <LazyDialogBoundary
          resetKeys={[confirmDeleteOpen, post?.id]}
          onClose={() => {
            if (!deleting) {
              setConfirmDeleteOpen(false);
              setDeleteError(null);
            }
          }}
        >
          <LazyConfirmDialog
            open={confirmDeleteOpen}
            onOpenChange={(open) => {
              if (!deleting) {
                setConfirmDeleteOpen(open);
                if (!open) setDeleteError(null);
              }
            }}
            title="确认删除这条动态？"
            description="删除后将永久移除该动态及其全部评论与互动记录，此操作无法撤销。"
            confirmLabel="确认删除"
            cancelLabel="取消"
            variant="destructive"
            loading={deleting}
            error={deleteError}
            onConfirm={handleDelete}
            testId="delete-post-confirm-dialog"
          />
        </LazyDialogBoundary>
      )}

      {Boolean(blockTarget) && (
        <LazyDialogBoundary
          resetKeys={[blockTarget?.userId]}
          onClose={() => {
            if (!blocking) {
              setBlockTarget(null);
              setBlockError(null);
            }
          }}
        >
          <LazyConfirmDialog
            open={Boolean(blockTarget)}
            onOpenChange={(open) => {
              if (!open && !blocking) {
                setBlockTarget(null);
                setBlockError(null);
              }
            }}
            title={`确认拉黑 ${blockTarget?.nickname || '该用户'}？`}
            description="拉黑后将解除双方关注关系，阻断私信、评论与通知，并在动态流中隐藏对方内容。"
            confirmLabel="确认拉黑"
            loading={blocking}
            error={blockError}
            testId="block-user-confirm-dialog"
            onConfirm={async () => {
              if (!blockTarget || blocking) return;
              setBlocking(true);
              setBlockError(null);
              try {
                await api.blockUser(blockTarget.userId);
                const blockedId = blockTarget.userId;
                const nickname = blockTarget.nickname;
                emitSafetySync({
                  userId: blockedId,
                  action: 'block',
                  nickname,
                });
                setBlockTarget(null);
                onToast?.(`已拉黑 ${nickname}`);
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

      {Boolean(muteTarget) && (
        <LazyDialogBoundary
          resetKeys={[muteTarget?.userId]}
          onClose={() => setMuteTarget(null)}
        >
          <LazyMuteOptionsDialog
            open={Boolean(muteTarget)}
            target={muteTarget}
            onOpenChange={(open) => {
              if (!open) setMuteTarget(null);
            }}
            onMuted={({ nickname }) => {
              onToast?.(`已屏蔽 ${nickname}`);
            }}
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
            onSubmitted={(msg) => onToast?.(msg)}
            onQuickMuted={(_mutedId, nickname) => {
              onToast?.(`已屏蔽 ${nickname || '该用户'}`);
            }}
            onQuickBlocked={(_blockedId, nickname) => {
              onToast?.(`已拉黑 ${nickname || '该用户'}`);
            }}
          />
        </LazyDialogBoundary>
      )}

      {Boolean(deleteCommentTarget) && (
        <LazyDialogBoundary
          resetKeys={[deleteCommentTarget?.id]}
          onClose={() => {
            if (!deletingComment) {
              setDeleteCommentTarget(null);
              setDeleteCommentError(null);
            }
          }}
        >
          <LazyConfirmDialog
            open={Boolean(deleteCommentTarget)}
            onOpenChange={(open) => {
              if (!deletingComment && !open) {
                setDeleteCommentTarget(null);
                setDeleteCommentError(null);
              }
            }}
            title="确认删除这条评论？"
            description={
              deleteCommentTarget && deleteCommentTarget.repliesCount > 0
                ? `确定删除该评论吗？该评论包含 ${deleteCommentTarget.repliesCount} 条回复，删除后将一并移除。`
                : '确定删除该评论吗？删除后将无法恢复。'
            }
            confirmLabel="确认删除"
            cancelLabel="取消"
            variant="destructive"
            loading={deletingComment}
            error={deleteCommentError}
            onConfirm={handleConfirmDeleteComment}
            testId="delete-comment-confirm-dialog"
          />
        </LazyDialogBoundary>
      )}

      {Boolean(deleteReplyTarget) && (
        <LazyDialogBoundary
          resetKeys={[deleteReplyTarget?.replyId]}
          onClose={() => {
            if (!deletingReply) {
              setDeleteReplyTarget(null);
              setDeleteReplyError(null);
            }
          }}
        >
          <LazyConfirmDialog
            open={Boolean(deleteReplyTarget)}
            onOpenChange={(open) => {
              if (!deletingReply && !open) {
                setDeleteReplyTarget(null);
                setDeleteReplyError(null);
              }
            }}
            title="确认删除这条回复？"
            description="确定删除该条回复吗？删除后将无法恢复。"
            confirmLabel="确认删除"
            cancelLabel="取消"
            variant="destructive"
            loading={deletingReply}
            error={deleteReplyError}
            onConfirm={handleConfirmDeleteReply}
            testId="delete-reply-confirm-dialog"
          />
        </LazyDialogBoundary>
      )}

      {historyDialogOpen && (
        <LazyDialogBoundary
          resetKeys={[historyDialogOpen, post?.id]}
          onClose={() => setHistoryDialogOpen(false)}
        >
          <LazyPostEditHistoryDialog
            open={historyDialogOpen}
            postId={post?.id ?? null}
            onOpenChange={setHistoryDialogOpen}
          />
        </LazyDialogBoundary>
      )}

      {interactionsDialogOpen && (
        <LazyDialogBoundary
          resetKeys={[interactionsDialogOpen, post?.id, interactionsDialogTab]}
          onClose={() => setInteractionsDialogOpen(false)}
        >
          <LazyPostInteractionsDialog
            open={interactionsDialogOpen}
            onOpenChange={setInteractionsDialogOpen}
            post={post}
            initialTab={interactionsDialogTab}
            currentUser={currentUser}
            onRequireAuth={onRequireAuth}
            onOpenAuthor={
              onOpenAuthor
                ? (userId) => guardEditNavigation(() => onOpenAuthor(userId))
                : undefined
            }
            onOpenPost={handleOpenPost}
            onQuoteDetachedChange={(
              quotingPostId,
              detached,
              restoredQuotedPost,
            ) => {
              if (post) {
                const nextQuotedPost: QuotedPostSummary = detached
                  ? {
                      id: post.id,
                      unavailable: true,
                      detached: true,
                      canRestore: true,
                      content: '',
                      imageUrl: '',
                      images: [],
                      tags: [],
                      author: null,
                      createdAt: null,
                      editedAt: null,
                    }
                  : (restoredQuotedPost ?? toQuotedPostSummary(post));
                onQuoteDetachedChange?.(quotingPostId, nextQuotedPost);
                onPostUpdated(post, { kind: 'engagement' });
              }
            }}
            onToast={onToast}
          />
        </LazyDialogBoundary>
      )}

      {Boolean(pendingEditDiscard) && (
        <LazyDialogBoundary
          resetKeys={[Boolean(pendingEditDiscard)]}
          onClose={() => setPendingEditDiscard(null)}
        >
          <LazyConfirmDialog
            open={Boolean(pendingEditDiscard)}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setPendingEditDiscard(null);
              }
            }}
            testId="inline-edit-discard-dialog"
            title="放弃未保存的修改？"
            description="你对这条动态所做的修改尚未保存，离开或退出编辑将丢失当前未保存的内容与待上传配图。"
            cancelLabel="继续编辑"
            confirmLabel="放弃修改"
            variant="destructive"
            onConfirm={() => {
              const action = pendingEditDiscard;
              setPendingEditDiscard(null);
              action?.run();
            }}
          />
        </LazyDialogBoundary>
      )}
    </div>
  );
}
