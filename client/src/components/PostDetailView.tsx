import {
  type CommentSortMode,
  DEFAULT_COMMENT_SORT,
  mergeCommentsBySort,
  normalizeCommentSort,
} from '@shared/comments';
import {
  formatPostSelfLabelsText,
  resolvePostLabelDisplay,
} from '@shared/display-preferences';
import { extractHashtagsFromContent } from '@shared/hashtags';
import {
  formatLanguageLabel,
  formatLanguageShortLabel,
  type PostLanguageCode,
} from '@shared/languages';
import {
  formatPinActionLabel,
  formatPinnedQuotaFullMessage,
  isPinnedQuotaFull,
  MAX_PINNED_POSTS,
} from '@shared/pinned-posts';
import { MAX_TOTAL_THREAD_POSTS } from '@shared/post-drafts';
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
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
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { HashtagText } from '@/components/HashtagText';
import {
  LazyRepostMenu,
  LazySafetyActionMenu,
  LazySharePostMenu,
} from '@/components/LazyActionMenu';
import {
  LazyDialogBoundary,
  LazySectionBoundary,
} from '@/components/LazyBoundaries';
import { LinkPreview } from '@/components/LinkPreview';
import { LoggedOutRestrictedCard } from '@/components/LoggedOutRestrictedCard';
import type { MuteTarget } from '@/components/MuteOptionsDialog';
import type {
  AppendToThreadContext,
  ThreadAppendResult,
} from '@/components/PostComposer';
import {
  normalizePostImages,
  PostImagesGrid,
} from '@/components/PostImagesGrid';
import {
  PostContentWarningGate,
  PostPollSection,
  PostReplyPolicyBadge,
  PostTranslateButton,
  PostVisibilityBadge,
} from '@/components/PostMetaPrimitives';
import { CommentActionMenu } from '@/components/post-detail/CommentActionMenu';
import {
  getPostSummaryTitle,
  RelatedPostsList,
} from '@/components/post-detail/RelatedPostsList';
import {
  QuotedPostCard,
  toQuotedPostSummary,
} from '@/components/QuotedPostCard';
import type { ReportTarget } from '@/components/ReportDialog';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import {
  TICKET_STATUS_META,
  TicketStatusBadge,
} from '@/components/TicketStatusBadge';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { PostDetailSkeleton } from '@/components/ui/skeletons';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  applyOptimisticToggleOnPost,
  applyPostSyncToList,
  type PostSyncState,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import { useThreadMuteToggle } from '@/hooks/useThreadMuteToggle';
import {
  isReduceMotionEnabled,
  useRequireAltTextPreference,
} from '@/lib/accessibilityPreferences';
import { adminMe } from '@/lib/adminApi';
import type {
  CommentItem,
  CommentPagination,
  CommentReplyItem,
  FeedbackTicketStatus,
  PollSummary,
  PostAuthor,
  PostImageItem,
  PostInteractionTab,
  PostItem,
  PostMentionItem,
  QuotedPostSummary,
  ShareChannel,
  TrendingTopicItem,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import {
  applyCommentContextResult,
  findTargetCommentInLists,
  HIDDEN_REPLY_AUTO_EXPAND_TOAST,
  HIDDEN_TOP_LEVEL_AUTO_EXPAND_TOAST,
  TARGET_COMMENT_LOCATE_ERROR_MESSAGE,
} from '@/lib/commentDeepLink';
import {
  isCommentSortRequestActive,
  resolveCommentSortAction,
} from '@/lib/commentSortState';
import { useDisplayPreferences } from '@/lib/displayPreferences';
import {
  addComment,
  addReply,
  deleteComment,
  deletePost,
  deleteReply,
  getDiscoverTopics,
  getPost,
  getPostCommentContext,
  getPostComments,
  hideComment,
  hideCommentReply,
  listPosts,
  pinMyPost,
  recordPostView,
  toggleCommentLike,
  toggleReplyLike,
  unhideComment,
  unhideCommentReply,
  unpinMyPost,
  updateComment,
  updateReply,
} from '@/lib/feedApi';
import {
  type EditingCommentTarget,
  getCommentEditDiscardDescription,
  resolveCommentEditGuardAction,
  resolveInlineReplyGuardAction,
  resolvePostDetailNavigationGuard,
  shouldWarnBeforeUnload,
} from '@/lib/inlineCommentEditGuard';
import { getPerfHook } from '@/lib/perfHook';
import {
  applyAppendedThreadToPost,
  loadRelatedPostsParallel,
  mergeAppendedThreadPosts,
  type PostDetailUpdateMeta,
} from '@/lib/postDetailOrchestration';
import { resolvePinnedPostIds } from '@/lib/postSync';
import {
  type TranslatePostFn,
  usePostTranslation,
} from '@/lib/postTranslation';
import {
  getReplyRulesSummary,
  isReplyPolicyRestricted,
} from '@/lib/replyPolicy';
import {
  getLoggedOutRestrictedMessage,
  isLoggedOutRestrictedError,
} from '@/lib/restrictedAuth';
import { consumePrefetchedPost } from '@/lib/routeDataPrefetch';
import {
  buildPostHref,
  buildTopicHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';
import {
  blockUser,
  hidePost,
  unblockUser,
  unhidePost,
  unmuteUser,
} from '@/lib/safetyApi';
import {
  applyThreadMuteStateToPosts,
  emitSafetySync,
  isBulkSafetyImportAction,
  isMutedWordSafetyAction,
  isPostHideSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import { getPrimaryPreviewUrl } from '@/lib/urlParser';
import { getUserActivity, updateCommentPreferences } from '@/lib/userApi';
import { cn, formatRelativeTime, isPostEdited } from '@/lib/utils';

const COMMENT_PAGE_SIZE = 30;

const loadCommentComposer = () =>
  import('@/components/post-detail/CommentComposer');
const loadInlineCommentEditor = () =>
  import('@/components/post-detail/InlineCommentEditor');
const loadInlineReplyComposer = () =>
  import('@/components/post-detail/InlineReplyComposer');
const loadConfirmDialog = () => import('@/components/ConfirmDialog');
const loadComposeDialog = () => import('@/components/ComposeDialog');
const loadMuteOptionsDialog = () => import('@/components/MuteOptionsDialog');
const loadPostEditHistoryDialog = () =>
  import('@/components/PostEditHistoryDialog');
const loadPostEditorForm = () => import('@/components/PostEditorForm');
const loadPostInteractionsDialog = () =>
  import('@/components/PostInteractionsDialog');
const loadReportDialog = () => import('@/components/ReportDialog');

const LazyCommentComposer = React.lazy(() =>
  loadCommentComposer().then((m) => ({ default: m.CommentComposer })),
);
const LazyInlineCommentEditor = React.lazy(() =>
  loadInlineCommentEditor().then((m) => ({ default: m.InlineCommentEditor })),
);
const LazyInlineReplyComposer = React.lazy(() =>
  loadInlineReplyComposer().then((m) => ({ default: m.InlineReplyComposer })),
);
const LazyConfirmDialog = React.lazy(() =>
  loadConfirmDialog().then((m) => ({ default: m.ConfirmDialog })),
);
const LazyComposeDialog = React.lazy(() =>
  loadComposeDialog().then((m) => ({ default: m.ComposeDialog })),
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
const LazyReportDialog = React.lazy(() =>
  loadReportDialog().then((m) => ({ default: m.ReportDialog })),
);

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
  { value: 'most_liked', label: '最热' },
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
  onDeleteAndRedraftPost?: (post: PostItem) => void;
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
  onOpenSafetyLists?: (tab?: SafetyListsTab) => void;
  onSelectTag?: (tag: string) => void;
  onPostLoaded?: (
    post: PostItem | null,
    error: string | null,
    meta?: { notFound?: boolean },
  ) => void;
}

interface CommentReplyTarget {
  commentId: string;
  replyToNickname: string;
  replyToUserId?: string;
}

interface ReportableCommentItem {
  id: string;
  author: PostAuthor;
  content: string;
}

const EMPTY_STRING_SET: ReadonlySet<string> = new Set();
const EMPTY_REPLIES: CommentReplyItem[] = [];

interface CommentMetaHeaderProps {
  author: PostAuthor;
  createdAt: string;
  editedAt?: string | null;
  editedBadgeTestId?: string;
  isHidden: boolean;
  showOfficialBadge?: boolean;
  hiddenBadgeTestId?: string;
  replyToUser?: { id: string; nickname: string } | null;
  compact?: boolean;
  onAuthorLinkClick: (userId: string, e?: React.MouseEvent) => void;
  actions?: React.ReactNode;
}

const CommentMetaHeader = React.memo(function CommentMetaHeader({
  author,
  createdAt,
  editedAt,
  editedBadgeTestId,
  isHidden,
  showOfficialBadge = false,
  hiddenBadgeTestId,
  replyToUser,
  compact = false,
  onAuthorLinkClick,
  actions,
}: CommentMetaHeaderProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2',
        isHidden && 'flex-wrap',
      )}
    >
      <div
        className={
          compact
            ? cn(
                'flex min-w-0 flex-1 flex-wrap items-center',
                isHidden ? 'gap-1.5' : 'gap-x-1 gap-y-0.5',
              )
            : cn(
                'flex min-w-0 flex-1 items-center gap-1.5',
                isHidden && 'flex-wrap',
              )
        }
      >
        <a
          href={buildUserHref(author.id)}
          onClick={(e) => onAuthorLinkClick(author.id, e)}
          className={
            compact
              ? cn(
                  'max-w-full truncate font-semibold hover:text-accent-text',
                  isHidden ? 'text-ink-secondary' : 'text-ink-primary',
                )
              : cn(
                  'truncate font-semibold hover:text-accent-text',
                  isHidden
                    ? 'text-ink-secondary'
                    : 'text-ink-primary transition-colors',
                )
          }
        >
          {author.nickname}
        </a>
        <UserIdentityBadges
          isOfficial={showOfficialBadge && author.isOfficial}
          officialBadge={author.officialBadge}
          isBot={author.isBot}
          size="sm"
        />
        {isHidden && (
          <span
            data-testid={hiddenBadgeTestId}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-muted"
          >
            <EyeOff className="h-2.5 w-2.5" />
            作者已隐藏
          </span>
        )}
        {replyToUser && (
          <span className="max-w-full truncate text-ink-muted">
            回复 @{replyToUser.nickname}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <time dateTime={createdAt} className="text-[11px] text-ink-muted">
          {formatRelativeTime(createdAt)}
        </time>
        {editedAt && (
          <span
            data-testid={editedBadgeTestId}
            title={`最近编辑于 ${formatRelativeTime(editedAt)}`}
            className="inline-flex items-center rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
          >
            已编辑
          </span>
        )}
        {actions}
      </div>
    </div>
  );
});

interface ReplyItemRowProps {
  commentId: string;
  reply: CommentReplyItem;
  isHidden: boolean;
  isHighlighted: boolean;
  isEditing?: boolean;
  savingEdit?: boolean;
  editError?: string | null;
  currentUserId?: string;
  canReply: boolean;
  replyDisabledTitle?: string;
  canModerateHidden: boolean;
  canDelete: boolean;
  isTogglingHidden: boolean;
  isLiking?: boolean;
  onAuthorLinkClick: (userId: string, e?: React.MouseEvent) => void;
  onSelectTag: (tag: string) => void;
  onSelectMention: (mention: { userId: string }) => void;
  onOpenReply?: (
    commentId: string,
    replyToNickname: string,
    replyToUserId?: string,
  ) => void;
  onToggleLikeReply?: (
    commentId: string,
    reply: CommentReplyItem,
  ) => void | Promise<void>;
  onReport?: (item: ReportableCommentItem) => void;
  onHideReply?: (commentId: string, replyId: string) => void | Promise<void>;
  onUnhideReply?: (commentId: string, replyId: string) => void | Promise<void>;
  onRequestDeleteReply?: (commentId: string, replyId: string) => void;
  onStartEditReply?: (commentId: string, replyId: string) => void;
  onClearEditError?: () => void;
  onEditDirtyChange?: (dirty: boolean) => void;
  onCancelEdit?: () => void;
  onSaveEdit?: (nextContent: string) => Promise<boolean>;
}

const ReplyItemRow = React.memo(function ReplyItemRow({
  commentId,
  reply,
  isHidden,
  isHighlighted,
  isEditing = false,
  savingEdit = false,
  editError = null,
  currentUserId,
  canReply,
  replyDisabledTitle,
  canModerateHidden,
  canDelete,
  isTogglingHidden,
  isLiking = false,
  onAuthorLinkClick,
  onSelectTag,
  onSelectMention,
  onOpenReply,
  onToggleLikeReply,
  onReport,
  onHideReply,
  onUnhideReply,
  onRequestDeleteReply,
  onStartEditReply,
  onClearEditError,
  onEditDirtyChange,
  onCancelEdit,
  onSaveEdit,
}: ReplyItemRowProps) {
  getPerfHook()?.onReplyItemRender?.(reply.id, commentId);
  const canEditReply =
    !isHidden && Boolean(currentUserId) && currentUserId === reply.author.id;
  const actions = isHidden ? (
    canModerateHidden ? (
      <button
        type="button"
        data-testid={`unhide-reply-btn-${reply.id}`}
        disabled={isTogglingHidden}
        onClick={() => {
          void onUnhideReply?.(commentId, reply.id);
        }}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-accent-text transition-colors hover:bg-accent-soft/70 disabled:opacity-50"
      >
        <Eye className="h-3 w-3" aria-hidden="true" />
        <span>取消隐藏</span>
      </button>
    ) : null
  ) : (
    <CommentActionMenu
      targetKind="reply"
      targetId={reply.id}
      isTogglingHidden={isTogglingHidden}
      onEdit={
        canEditReply && !isEditing && onStartEditReply
          ? () => onStartEditReply(commentId, reply.id)
          : undefined
      }
      onReport={
        currentUserId !== reply.author.id && onReport
          ? () => onReport(reply)
          : undefined
      }
      onHide={
        canModerateHidden && onHideReply
          ? () => {
              void onHideReply(commentId, reply.id);
            }
          : undefined
      }
      onDelete={
        canDelete && onRequestDeleteReply
          ? () => onRequestDeleteReply(commentId, reply.id)
          : undefined
      }
    />
  );

  return (
    <li
      id={`comment-${reply.id}`}
      data-highlighted={isHighlighted ? 'true' : undefined}
      data-testid={isHidden ? `hidden-reply-item-${reply.id}` : undefined}
      className={cn(
        isHidden
          ? 'flex gap-2 rounded-xl border border-dashed border-line-subtle bg-surface/70 px-2.5 py-2 text-xs motion-safe:transition-colors duration-300'
          : 'flex gap-2 rounded-xl px-2 py-1.5 -mx-2 text-xs motion-safe:transition-colors duration-300',
        isHighlighted && 'ring-2 ring-accent bg-accent-soft/50',
      )}
    >
      <a
        href={buildUserHref(reply.author.id)}
        onClick={(e) => onAuthorLinkClick(reply.author.id, e)}
        aria-label={`查看 ${reply.author.nickname} 的主页`}
        className={cn('shrink-0 mt-0.5', isHidden && 'opacity-80')}
      >
        <AvatarBadge
          nickname={reply.author.nickname}
          seed={reply.author.avatarSeed}
          avatarUrl={reply.author.avatarUrl}
          size="sm"
        />
      </a>
      <div className="min-w-0 flex-1">
        <CommentMetaHeader
          author={reply.author}
          createdAt={reply.createdAt}
          editedAt={reply.editedAt}
          editedBadgeTestId={`reply-edited-badge-${reply.id}`}
          isHidden={isHidden}
          replyToUser={reply.replyToUser}
          compact
          onAuthorLinkClick={onAuthorLinkClick}
          actions={actions}
        />
        {isEditing && onCancelEdit && onSaveEdit ? (
          <LazySectionBoundary
            resetKeys={[reply.id]}
            title="回复编辑器加载失败"
            fallback={
              <div className="mt-1.5 flex items-center justify-center rounded-xl border border-line-strong bg-surface py-5">
                <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
              </div>
            }
          >
            <LazyInlineCommentEditor
              key={`edit-reply-${reply.id}`}
              initialContent={reply.content}
              targetKind="reply"
              targetId={reply.id}
              hasImages={Boolean(reply.images && reply.images.length > 0)}
              submitting={savingEdit}
              error={editError}
              onClearError={onClearEditError}
              onDirtyChange={onEditDirtyChange}
              onCancel={onCancelEdit}
              onSave={onSaveEdit}
            />
          </LazySectionBoundary>
        ) : reply.content.trim().length > 0 ? (
          <p
            className={cn(
              'mt-0.5 whitespace-pre-wrap break-words',
              isHidden ? 'text-ink-muted' : 'text-ink-secondary',
            )}
          >
            <HashtagText
              content={reply.content}
              mentions={reply.mentions}
              onSelectTag={onSelectTag}
              onSelectMention={onSelectMention}
            />
          </p>
        ) : null}
        {reply.images && reply.images.length > 0 && (
          <div
            data-testid={`reply-images-${reply.id}`}
            className={cn(
              'mt-1.5 w-full max-w-[300px] sm:max-w-[360px]',
              isHidden && 'opacity-75',
            )}
          >
            <PostImagesGrid
              images={reply.images}
              fallbackAlt={`${reply.author.nickname} 的回复配图`}
              variant="compact"
            />
          </div>
        )}
        {!isHidden && (
          <div
            data-testid={`reply-action-bar-${reply.id}`}
            className="mt-1 -ml-2 flex items-center gap-1 text-xs text-ink-muted"
          >
            {onToggleLikeReply && (
              <button
                type="button"
                data-testid={`like-reply-btn-${reply.id}`}
                disabled={isLiking}
                aria-pressed={Boolean(reply.likedByMe)}
                aria-label={reply.likedByMe ? '取消点赞回复' : '点赞回复'}
                onClick={() => {
                  void onToggleLikeReply(commentId, reply);
                }}
                className={cn(
                  'inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                  reply.likedByMe
                    ? 'bg-danger-bg font-semibold text-danger-fg'
                    : 'text-ink-muted hover:bg-danger-bg hover:text-danger-fg',
                )}
              >
                <Heart
                  className={cn(
                    'h-3.5 w-3.5',
                    reply.likedByMe && 'fill-current',
                  )}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {(reply.likesCount ?? 0) > 0 ? reply.likesCount : '赞'}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={!canReply}
              title={replyDisabledTitle}
              onClick={() =>
                onOpenReply?.(commentId, reply.author.nickname, reply.author.id)
              }
              className={cn(
                'inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                !canReply
                  ? 'cursor-not-allowed text-ink-muted opacity-50'
                  : 'text-ink-secondary hover:bg-info-bg hover:text-info-fg',
              )}
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>回复</span>
            </button>
          </div>
        )}
      </div>
    </li>
  );
});

interface CommentItemRowProps {
  comment: CommentItem;
  isHidden: boolean;
  isHighlighted: boolean;
  highlightedReplyId?: string | null;
  currentUserId?: string;
  postAuthorId: string;
  isAdmin: boolean;
  canReply?: boolean;
  replyDisabledTitle?: string;
  canModerateHidden: boolean;
  isTogglingHidden: boolean;
  togglingHiddenReplyIds?: ReadonlySet<string>;
  isLikingComment?: boolean;
  likingReplyIds?: ReadonlySet<string>;
  hiddenRepliesExpanded?: boolean;
  activeReplyTarget?: CommentReplyTarget | null;
  submittingReply?: boolean;
  replyError?: string | null;
  requireAltText?: boolean;
  isEditingComment?: boolean;
  editingReplyId?: string | null;
  savingEdit?: boolean;
  editError?: string | null;
  onAuthorLinkClick: (userId: string, e?: React.MouseEvent) => void;
  onSelectTag: (tag: string) => void;
  onSelectMention: (mention: { userId: string }) => void;
  onOpenReply?: (
    commentId: string,
    replyToNickname: string,
    replyToUserId?: string,
  ) => void;
  onToggleLikeComment?: (comment: CommentItem) => void | Promise<void>;
  onToggleLikeReply?: (
    commentId: string,
    reply: CommentReplyItem,
  ) => void | Promise<void>;
  onReport?: (item: ReportableCommentItem) => void;
  onHideComment?: (comment: CommentItem) => void | Promise<void>;
  onUnhideComment?: (comment: CommentItem) => void | Promise<void>;
  onRequestDeleteComment?: (commentId: string, repliesCount: number) => void;
  onToggleHiddenReplies?: (commentId: string) => void;
  onHideReply?: (commentId: string, replyId: string) => void | Promise<void>;
  onUnhideReply?: (commentId: string, replyId: string) => void | Promise<void>;
  onRequestDeleteReply?: (commentId: string, replyId: string) => void;
  onCancelReply?: () => void;
  onClearReplyError?: () => void;
  onReplyDirtyChange?: (dirty: boolean) => void;
  onSubmitReply?: (
    rawText: string,
    images?: PostImageItem[],
  ) => Promise<boolean>;
  onStartEditComment?: (commentId: string) => void;
  onStartEditReply?: (commentId: string, replyId: string) => void;
  onClearEditError?: () => void;
  onEditDirtyChange?: (dirty: boolean) => void;
  onCancelEdit?: () => void;
  onSaveEdit?: (nextContent: string) => Promise<boolean>;
}

const CommentItemRow = React.memo(function CommentItemRow({
  comment,
  isHidden,
  isHighlighted,
  highlightedReplyId = null,
  currentUserId,
  postAuthorId,
  isAdmin,
  canReply = true,
  replyDisabledTitle,
  canModerateHidden,
  isTogglingHidden,
  togglingHiddenReplyIds = EMPTY_STRING_SET,
  isLikingComment = false,
  likingReplyIds = EMPTY_STRING_SET,
  hiddenRepliesExpanded = false,
  activeReplyTarget = null,
  submittingReply = false,
  replyError = null,
  requireAltText = false,
  isEditingComment = false,
  editingReplyId = null,
  savingEdit = false,
  editError = null,
  onAuthorLinkClick,
  onSelectTag,
  onSelectMention,
  onOpenReply,
  onToggleLikeComment,
  onToggleLikeReply,
  onReport,
  onHideComment,
  onUnhideComment,
  onRequestDeleteComment,
  onToggleHiddenReplies,
  onHideReply,
  onUnhideReply,
  onRequestDeleteReply,
  onCancelReply,
  onClearReplyError,
  onReplyDirtyChange,
  onSubmitReply,
  onStartEditComment,
  onStartEditReply,
  onClearEditError,
  onEditDirtyChange,
  onCancelEdit,
  onSaveEdit,
}: CommentItemRowProps) {
  getPerfHook()?.onCommentItemRender?.(comment.id);
  const { visibleReplies, hiddenReplies, totalRepliesCount } =
    React.useMemo(() => {
      if (isHidden || !comment.replies || comment.replies.length === 0) {
        return {
          visibleReplies: EMPTY_REPLIES,
          hiddenReplies: EMPTY_REPLIES,
          totalRepliesCount: 0,
        };
      }
      const visible: CommentReplyItem[] = [];
      const hidden: CommentReplyItem[] = [];
      for (const rp of comment.replies) {
        if (rp.hiddenByAuthor) {
          hidden.push(rp);
        } else {
          visible.push(rp);
        }
      }
      return {
        visibleReplies: visible,
        hiddenReplies: hidden,
        totalRepliesCount: comment.replies.length,
      };
    }, [isHidden, comment.replies]);
  const isReplyingHere =
    !isHidden && activeReplyTarget?.commentId === comment.id;
  const canHideComment = canModerateHidden && (isAdmin || !comment.ticketEvent);
  const canEditComment =
    !isHidden &&
    Boolean(currentUserId) &&
    !comment.ticketEvent &&
    currentUserId === comment.author.id;
  const canDeleteComment =
    isAdmin ||
    (Boolean(currentUserId) &&
      !comment.ticketEvent &&
      (currentUserId === comment.author.id || currentUserId === postAuthorId));

  const actions = isHidden ? (
    canModerateHidden && onUnhideComment ? (
      <button
        type="button"
        data-testid={`unhide-comment-btn-${comment.id}`}
        disabled={isTogglingHidden}
        onClick={() => {
          void onUnhideComment(comment);
        }}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-accent-text transition-colors hover:bg-accent-soft/70 disabled:opacity-50"
      >
        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        <span>取消隐藏</span>
      </button>
    ) : null
  ) : (
    <CommentActionMenu
      targetKind="comment"
      targetId={comment.id}
      isTogglingHidden={isTogglingHidden}
      onEdit={
        canEditComment && !isEditingComment && onStartEditComment
          ? () => onStartEditComment(comment.id)
          : undefined
      }
      onReport={
        currentUserId !== comment.author.id && onReport
          ? () => onReport(comment)
          : undefined
      }
      onHide={
        canHideComment && onHideComment
          ? () => {
              void onHideComment(comment);
            }
          : undefined
      }
      onDelete={
        canDeleteComment && onRequestDeleteComment
          ? () => onRequestDeleteComment(comment.id, totalRepliesCount)
          : undefined
      }
    />
  );

  return (
    <li
      id={`comment-${comment.id}`}
      data-highlighted={isHighlighted ? 'true' : undefined}
      data-testid={isHidden ? `hidden-comment-item-${comment.id}` : undefined}
      className={cn(
        isHidden
          ? 'rounded-2xl border border-dashed border-line-subtle bg-surface-subtle/70 p-3.5 text-sm space-y-2 motion-safe:transition-colors duration-300'
          : 'rounded-2xl bg-surface-subtle p-3.5 text-sm space-y-2 motion-safe:transition-colors duration-300',
        isHighlighted && 'ring-2 ring-accent bg-accent-soft/50',
      )}
    >
      <div className="flex gap-2.5">
        <a
          href={buildUserHref(comment.author.id)}
          onClick={(e) => onAuthorLinkClick(comment.author.id, e)}
          aria-label={`查看 ${comment.author.nickname} 的主页`}
          className={cn('shrink-0 mt-0.5', isHidden && 'opacity-80')}
        >
          <AvatarBadge
            nickname={comment.author.nickname}
            seed={comment.author.avatarSeed}
            avatarUrl={comment.author.avatarUrl}
            size="sm"
          />
        </a>
        <div className="min-w-0 flex-1">
          <CommentMetaHeader
            author={comment.author}
            createdAt={comment.createdAt}
            editedAt={comment.editedAt}
            editedBadgeTestId={`comment-edited-badge-${comment.id}`}
            isHidden={isHidden}
            showOfficialBadge
            hiddenBadgeTestId={
              isHidden ? `hidden-comment-badge-${comment.id}` : undefined
            }
            onAuthorLinkClick={onAuthorLinkClick}
            actions={actions}
          />
          {!isHidden && comment.ticketEvent && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <TicketStatusBadge
                status={comment.ticketEvent.toStatus}
                prefix="工单状态："
                testId="comment-ticket-status"
              />
              <span className="text-[11px] text-ink-muted">
                ({comment.ticketEvent.fromStatusLabel} →{' '}
                {comment.ticketEvent.toStatusLabel})
              </span>
            </div>
          )}
          {isEditingComment && onCancelEdit && onSaveEdit ? (
            <LazySectionBoundary
              resetKeys={[comment.id]}
              title="评论编辑器加载失败"
              fallback={
                <div className="mt-1.5 flex items-center justify-center rounded-xl border border-line-strong bg-surface py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
                </div>
              }
            >
              <LazyInlineCommentEditor
                key={`edit-comment-${comment.id}`}
                initialContent={comment.content}
                targetKind="comment"
                targetId={comment.id}
                hasImages={Boolean(comment.images && comment.images.length > 0)}
                submitting={savingEdit}
                error={editError}
                onClearError={onClearEditError}
                onDirtyChange={onEditDirtyChange}
                onCancel={onCancelEdit}
                onSave={onSaveEdit}
              />
            </LazySectionBoundary>
          ) : comment.content.trim().length > 0 ? (
            <p
              className={cn(
                'mt-1 whitespace-pre-wrap break-words',
                isHidden ? 'text-ink-muted' : 'text-ink-secondary',
              )}
            >
              <HashtagText
                content={comment.content}
                mentions={comment.mentions}
                onSelectTag={onSelectTag}
                onSelectMention={onSelectMention}
              />
            </p>
          ) : null}
          {comment.images && comment.images.length > 0 && (
            <div
              data-testid={`comment-images-${comment.id}`}
              className={cn(
                'mt-2 w-full max-w-[420px]',
                isHidden && 'opacity-75',
              )}
            >
              <PostImagesGrid
                images={comment.images}
                fallbackAlt={`${comment.author.nickname} 的评论配图`}
                variant="compact"
              />
            </div>
          )}
          {!isHidden && (
            <div
              data-testid={`comment-action-bar-${comment.id}`}
              className="mt-1.5 -ml-2 flex items-center gap-1 text-xs text-ink-muted"
            >
              {onToggleLikeComment && (
                <button
                  type="button"
                  data-testid={`like-comment-btn-${comment.id}`}
                  disabled={isLikingComment}
                  aria-pressed={Boolean(comment.likedByMe)}
                  aria-label={comment.likedByMe ? '取消点赞评论' : '点赞评论'}
                  onClick={() => {
                    void onToggleLikeComment(comment);
                  }}
                  className={cn(
                    'inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                    comment.likedByMe
                      ? 'bg-danger-bg font-semibold text-danger-fg'
                      : 'text-ink-muted hover:bg-danger-bg hover:text-danger-fg',
                  )}
                >
                  <Heart
                    className={cn(
                      'h-3.5 w-3.5',
                      comment.likedByMe && 'fill-current',
                    )}
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    {(comment.likesCount ?? 0) > 0 ? comment.likesCount : '赞'}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={!canReply}
                title={replyDisabledTitle}
                onClick={() =>
                  onOpenReply?.(
                    comment.id,
                    comment.author.nickname,
                    comment.author.id,
                  )
                }
                className={cn(
                  'inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                  !canReply
                    ? 'cursor-not-allowed text-ink-muted opacity-50'
                    : 'text-ink-secondary hover:bg-info-bg hover:text-info-fg',
                )}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>回复</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {!isHidden && (visibleReplies.length > 0 || hiddenReplies.length > 0) && (
        <div className="ml-6 sm:ml-8 space-y-2 border-l-2 border-line-subtle pl-3">
          {visibleReplies.length > 0 && (
            <ul className="space-y-2">
              {visibleReplies.map((rp) => {
                const canDeleteReply =
                  isAdmin ||
                  (Boolean(currentUserId) &&
                    (currentUserId === rp.author.id ||
                      currentUserId === postAuthorId));
                return (
                  <ReplyItemRow
                    key={rp.id}
                    commentId={comment.id}
                    reply={rp}
                    isHidden={false}
                    isHighlighted={highlightedReplyId === rp.id}
                    isEditing={editingReplyId === rp.id}
                    savingEdit={editingReplyId === rp.id ? savingEdit : false}
                    editError={editingReplyId === rp.id ? editError : null}
                    currentUserId={currentUserId}
                    canReply={canReply}
                    replyDisabledTitle={replyDisabledTitle}
                    canModerateHidden={canModerateHidden}
                    canDelete={canDeleteReply}
                    isTogglingHidden={togglingHiddenReplyIds.has(rp.id)}
                    isLiking={likingReplyIds.has(rp.id)}
                    onAuthorLinkClick={onAuthorLinkClick}
                    onSelectTag={onSelectTag}
                    onSelectMention={onSelectMention}
                    onOpenReply={onOpenReply}
                    onToggleLikeReply={onToggleLikeReply}
                    onReport={onReport}
                    onHideReply={onHideReply}
                    onUnhideReply={onUnhideReply}
                    onRequestDeleteReply={onRequestDeleteReply}
                    onStartEditReply={onStartEditReply}
                    onClearEditError={onClearEditError}
                    onEditDirtyChange={onEditDirtyChange}
                    onCancelEdit={onCancelEdit}
                    onSaveEdit={onSaveEdit}
                  />
                );
              })}
            </ul>
          )}

          {hiddenReplies.length > 0 && (
            <div className="pt-1 space-y-2">
              <button
                type="button"
                data-testid={`toggle-hidden-replies-${comment.id}`}
                aria-expanded={hiddenRepliesExpanded}
                onClick={() => onToggleHiddenReplies?.(comment.id)}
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
                    <ReplyItemRow
                      key={rp.id}
                      commentId={comment.id}
                      reply={rp}
                      isHidden
                      isHighlighted={highlightedReplyId === rp.id}
                      currentUserId={currentUserId}
                      canReply={canReply}
                      replyDisabledTitle={replyDisabledTitle}
                      canModerateHidden={canModerateHidden}
                      canDelete={false}
                      isTogglingHidden={togglingHiddenReplyIds.has(rp.id)}
                      onAuthorLinkClick={onAuthorLinkClick}
                      onSelectTag={onSelectTag}
                      onSelectMention={onSelectMention}
                      onOpenReply={onOpenReply}
                      onReport={onReport}
                      onHideReply={onHideReply}
                      onUnhideReply={onUnhideReply}
                      onRequestDeleteReply={onRequestDeleteReply}
                    />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {isReplyingHere &&
        activeReplyTarget &&
        onCancelReply &&
        onSubmitReply && (
          <LazySectionBoundary
            resetKeys={[
              activeReplyTarget.commentId,
              activeReplyTarget.replyToUserId ?? '',
            ]}
            title="回复输入框加载失败"
            fallback={
              <div className="ml-6 sm:ml-8 flex items-center justify-center rounded-xl border border-line-strong bg-surface py-6">
                <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />
              </div>
            }
          >
            <LazyInlineReplyComposer
              key={`${activeReplyTarget.commentId}:${activeReplyTarget.replyToUserId ?? ''}`}
              replyToNickname={activeReplyTarget.replyToNickname}
              submitting={submittingReply}
              error={replyError}
              requireAltText={requireAltText}
              onClearError={onClearReplyError}
              onDirtyChange={onReplyDirtyChange}
              onCancel={onCancelReply}
              onSubmitReply={onSubmitReply}
            />
          </LazySectionBoundary>
        )}
    </li>
  );
});

export interface ThreadSiblingPostBodyProps {
  item: PostItem;
  preferredLanguages?: readonly PostLanguageCode[] | null;
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
  onSelectMention?: (mention: PostMentionItem) => void;
  translatePostFn?: TranslatePostFn;
}

export const ThreadSiblingPostBody = React.memo(function ThreadSiblingPostBody({
  item,
  preferredLanguages,
  onSelectTag,
  onSelectMention,
  translatePostFn,
}: ThreadSiblingPostBodyProps) {
  getPerfHook()?.onThreadSiblingPostBodyRender?.(item.id);
  const postTranslation = usePostTranslation({
    postId: item.id,
    content: item.content,
    language: item.language ?? null,
    preferredLanguages,
    translateFn: translatePostFn,
  });

  const showControls = Boolean(item.language) || postTranslation.canTranslate;

  return (
    <div className="space-y-2">
      <p
        lang={postTranslation.translatedLangAttr}
        data-testid={
          postTranslation.isShowingTranslation
            ? 'thread-sibling-translated-content'
            : undefined
        }
        className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-primary"
      >
        <HashtagText
          content={
            postTranslation.isShowingTranslation && postTranslation.translation
              ? postTranslation.translation.translatedContent
              : item.content
          }
          mentions={item.mentions}
          onSelectTag={onSelectTag}
          onSelectMention={onSelectMention}
        />
      </p>

      {postTranslation.isShowingTranslation &&
        postTranslation.attributionText && (
          <p
            data-testid="thread-sibling-translation-meta"
            className="text-[11px] text-ink-muted"
          >
            {postTranslation.attributionText}
          </p>
        )}

      {postTranslation.errorMessage && (
        <div
          role="status"
          data-testid="thread-sibling-translation-error"
          className="flex flex-wrap items-center gap-2 text-[11px] text-danger-fg"
        >
          <span>{postTranslation.errorMessage}</span>
          <button
            type="button"
            data-testid="thread-sibling-translation-retry-btn"
            disabled={postTranslation.isLoading}
            onClick={(e) => {
              e.stopPropagation();
              void postTranslation.toggleTranslation(e);
            }}
            className="inline-flex shrink-0 items-center font-medium underline underline-offset-2 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            重试
          </button>
        </div>
      )}

      {showControls && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {item.language && (
            <span
              data-testid="thread-sibling-language-badge"
              title={`动态语言：${formatLanguageLabel(item.language)}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
            >
              <Globe className="h-3 w-3 shrink-0" />
              <span>{formatLanguageShortLabel(item.language)}</span>
            </span>
          )}
          {postTranslation.canTranslate && (
            <PostTranslateButton
              translation={postTranslation}
              testId="thread-sibling-translate-btn"
            />
          )}
        </div>
      )}
    </div>
  );
});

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
  onDeleteAndRedraftPost,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onQuoteDetachedChange,
  onShareViaDm,
  onPostShared,
  onManageBookmarkCollections,
  onToast,
  onOpenAuthor,
  onOpenSafetyLists,
  onSelectTag,
  onPostLoaded,
}: PostDetailViewProps) {
  getPerfHook()?.onPostDetailRender?.(postId);
  const [post, setPost] = React.useState<PostItem | null>(null);
  const postTranslation = usePostTranslation({
    postId: post?.id ?? postId,
    content: post?.content ?? '',
    language: post?.language ?? null,
    preferredLanguages: currentUser?.preferredLanguages,
  });
  const [threadPosts, setThreadPosts] = React.useState<PostItem[]>([]);
  const [appendThreadDialogOpen, setAppendThreadDialogOpen] =
    React.useState(false);
  const { alwaysExpandCw, mediaDisplayMode, labelPreferences } =
    useDisplayPreferences(currentUser);
  const requireAltText = useRequireAltTextPreference(currentUser);
  const [siblingCwOverrides, setSiblingCwOverrides] = React.useState<
    Record<string, boolean>
  >({});
  const [comments, setComments] = React.useState<CommentItem[]>([]);
  const [commentSort, setCommentSort] = React.useState<CommentSortMode>(() =>
    normalizeCommentSort(currentUser?.defaultCommentSort),
  );
  const [pendingCommentSort, setPendingCommentSort] =
    React.useState<CommentSortMode | null>(null);
  const switchingCommentSort = pendingCommentSort !== null;
  const [commentSortError, setCommentSortError] = React.useState<{
    targetSort: CommentSortMode;
    message: string;
  } | null>(null);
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
  const [likingCommentIds, setLikingCommentIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [likingReplyIds, setLikingReplyIds] = React.useState<Set<string>>(
    () => new Set(),
  );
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
  const [replyDirty, setReplyDirty] = React.useState(false);
  const [replyError, setReplyError] = React.useState<string | null>(null);
  const replyDirtyRef = React.useRef(replyDirty);
  replyDirtyRef.current = replyDirty;
  const [deleting, setDeleting] = React.useState(false);
  const [togglingPin, setTogglingPin] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [isEditingPost, setIsEditingPost] = React.useState(false);
  const [cwOverride, setCwOverride] = React.useState<{
    postId: string;
    expanded: boolean;
  } | null>(null);

  React.useEffect(() => {
    void alwaysExpandCw;
    void labelPreferences;
    setCwOverride(null);
    setSiblingCwOverrides({});
  }, [alwaysExpandCw, labelPreferences]);
  const [mutedWordExpandedKey, setMutedWordExpandedKey] = React.useState<
    string | null
  >(null);
  const [editingBusy, setEditingBusy] = React.useState(false);
  const [editingDirty, setEditingDirty] = React.useState(false);
  const [editingCommentTarget, setEditingCommentTarget] =
    React.useState<EditingCommentTarget | null>(null);
  const [savingCommentEdit, setSavingCommentEdit] = React.useState(false);
  const [commentEditDirty, setCommentEditDirty] = React.useState(false);
  const [commentEditError, setCommentEditError] = React.useState<string | null>(
    null,
  );
  const editingCommentTargetRef = React.useRef(editingCommentTarget);
  editingCommentTargetRef.current = editingCommentTarget;
  const savingCommentEditRef = React.useRef(savingCommentEdit);
  savingCommentEditRef.current = savingCommentEdit;
  const commentEditDirtyRef = React.useRef(commentEditDirty);
  commentEditDirtyRef.current = commentEditDirty;
  const commentsRef = React.useRef(comments);
  commentsRef.current = comments;
  const [pendingEditDiscard, setPendingEditDiscard] = React.useState<{
    run: () => void;
    title?: string;
    description?: string;
    cancelLabel?: string;
    confirmLabel?: string;
  } | null>(null);

  const closeReplyImmediately = React.useCallback(() => {
    setReplyError(null);
    setReplyDirty(false);
    setReplyTarget(null);
  }, []);

  const closeEditModeImmediately = React.useCallback(() => {
    setIsEditingPost(false);
    setEditingDirty(false);
    setEditingBusy(false);
  }, []);

  const closeCommentEditImmediately = React.useCallback(() => {
    setEditingCommentTarget(null);
    setCommentEditDirty(false);
    setCommentEditError(null);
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
      const hasEditingComment = Boolean(editingCommentTarget);
      const guardAction = resolvePostDetailNavigationGuard({
        isEditingPost,
        postEditDirty: editingDirty,
        postEditBusy: editingBusy,
        hasEditingComment,
        commentEditDirty,
        savingCommentEdit,
      });
      if (guardAction === 'block') return;
      if (guardAction === 'confirm') {
        const hasDirtyPost = isEditingPost && editingDirty;
        const hasDirtyComment = hasEditingComment && commentEditDirty;
        setPendingEditDiscard({
          description: hasDirtyComment
            ? getCommentEditDiscardDescription(
                editingCommentTarget,
                'navigate',
                hasDirtyPost,
              )
            : undefined,
          run: () => {
            if (isEditingPost) closeEditModeImmediately();
            if (hasEditingComment) closeCommentEditImmediately();
            navigate();
          },
        });
        return;
      }
      if (isEditingPost) closeEditModeImmediately();
      if (hasEditingComment) closeCommentEditImmediately();
      navigate();
    },
    [
      isEditingPost,
      editingBusy,
      editingDirty,
      editingCommentTarget,
      commentEditDirty,
      savingCommentEdit,
      closeEditModeImmediately,
      closeCommentEditImmediately,
    ],
  );

  React.useEffect(() => {
    if (
      !shouldWarnBeforeUnload({
        isEditingPost,
        postEditDirty: editingDirty,
        postEditBusy: editingBusy,
        hasEditingComment: Boolean(editingCommentTarget),
        commentEditDirty,
        savingCommentEdit,
      })
    ) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [
    isEditingPost,
    editingDirty,
    editingBusy,
    editingCommentTarget,
    commentEditDirty,
    savingCommentEdit,
  ]);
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
    'not_found' | 'auth_required' | 'transient' | null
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
  const [locatingTargetComment, setLocatingTargetComment] =
    React.useState(false);
  const [targetCommentError, setTargetCommentError] = React.useState<
    string | null
  >(null);
  const [targetCommentRetryNonce, setTargetCommentRetryNonce] =
    React.useState(0);

  const activePostIdRef = React.useRef(postId);
  activePostIdRef.current = postId;
  const activeTargetCommentIdRef = React.useRef(targetCommentId);
  activeTargetCommentIdRef.current = targetCommentId;
  const onPostUpdatedRef = React.useRef(onPostUpdated);
  onPostUpdatedRef.current = onPostUpdated;
  const onPostLoadedRef = React.useRef(onPostLoaded);
  onPostLoadedRef.current = onPostLoaded;
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;
  const viewedPostIdRef = React.useRef<string | null>(null);
  const handledTargetCommentKeyRef = React.useRef<string | null>(null);
  const notifiedHiddenTargetKeyRef = React.useRef<string | null>(null);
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
    setEditingCommentTarget(null);
    setSavingCommentEdit(false);
    setCommentEditDirty(false);
    setCommentEditError(null);
    setReplyTarget(null);
    setReplyError(null);
    setSelectedTicketStatus('');
    setRelatedPosts([]);
    setThreadPosts([]);
    setSiblingCwOverrides({});
    commentSortSeqRef.current += 1;
    setPendingCommentSort(null);
    setCommentSortError(null);
    setHiddenDrawerOpen(false);
    setHiddenComments([]);
    setHiddenPagination(INITIAL_COMMENT_PAGINATION);
    setLoadingHiddenComments(false);
    setHiddenCommentsLoaded(false);
    setHiddenCommentsError(null);
    setTogglingHiddenCommentIds(new Set());
    setTogglingHiddenReplyIds(new Set());
    setExpandedHiddenReplyCommentIds(new Set());

    const prefetchedPromise =
      reloadKey === 0 ? consumePrefetchedPost(postId) : null;
    const loadPostPromise = prefetchedPromise
      ? prefetchedPromise.then((prefetched) => prefetched ?? getPost(postId))
      : getPost(postId);

    loadPostPromise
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
          recordPostView(postId)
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
        const isAuthRequired = isLoggedOutRestrictedError(err);
        const isNotFound = err instanceof ApiError && err.status === 404;
        const message = isAuthRequired
          ? getLoggedOutRestrictedMessage(
              err,
              '该动态仅对登录用户可见，请登录后查看',
            )
          : err instanceof ApiError
            ? err.message
            : isNotFound
              ? '该动态不存在或已被删除'
              : '网络异常或服务暂时不可用，请稍后重试';
        setError(message);
        setErrorKind(
          isAuthRequired
            ? 'auth_required'
            : isNotFound
              ? 'not_found'
              : 'transient',
        );
        onPostLoadedRef.current?.(null, message, {
          notFound: isNotFound || isAuthRequired,
        });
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
    if (isPostHideSafetyAction(event.action) && event.postId) {
      const nextHidden = event.action === 'post_hide';
      const targetPostId = event.postId;
      setPost((prev) =>
        prev && prev.id === targetPostId
          ? { ...prev, isHiddenByMe: nextHidden }
          : prev,
      );
      return;
    }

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
      getPost(targetPostId)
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
          commentSortSeqRef.current += 1;
          setPendingCommentSort(null);
          setCommentSortError(null);
          setLoadingMoreComments(false);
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

  const [togglingHidePost, setTogglingHidePost] = React.useState(false);

  const handleToggleHidePost = React.useCallback(async () => {
    if (!post || togglingHidePost) return;
    const execute = async () => {
      if (!post || togglingHidePost) return;
      const nextHidden = !post.isHiddenByMe;
      setTogglingHidePost(true);
      try {
        if (nextHidden) {
          await hidePost(post.id);
        } else {
          await unhidePost(post.id);
        }
        setPost((prev) =>
          prev && prev.id === post.id
            ? { ...prev, isHiddenByMe: nextHidden }
            : prev,
        );
        emitSafetySync({
          userId: '',
          action: nextHidden ? 'post_hide' : 'post_unhide',
          postId: post.id,
        });
        onToastRef.current?.(
          nextHidden
            ? '已隐藏此动态，它不会再出现在信息流中'
            : '已恢复显示该动态',
        );
      } catch (err) {
        onToastRef.current?.(
          err instanceof ApiError
            ? err.message
            : nextHidden
              ? '隐藏动态失败，请稍后重试'
              : '恢复显示失败，请稍后重试',
          'error',
        );
      } finally {
        setTogglingHidePost(false);
      }
    };
    if (!currentUser) {
      onRequireAuth(() => {
        void execute();
      }, AUTH_PROMPT_CONTEXTS.safetyAction);
      return;
    }
    await execute();
  }, [currentUser, onRequireAuth, post, togglingHidePost]);

  const handleUnmuteAuthor = React.useCallback(async () => {
    if (!currentUser || !post || authorSafetyBusy) return;
    setAuthorSafetyBusy(true);
    try {
      await unmuteUser(post.author.id);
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
      await unblockUser(post.author.id);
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
    notifiedHiddenTargetKeyRef.current = null;
    setLocatingTargetComment(false);
    setTargetCommentError(null);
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

  const handleRetryTargetComment = React.useCallback(() => {
    handledTargetCommentKeyRef.current = null;
    setTargetCommentError(null);
    setTargetCommentRetryNonce((prev) => prev + 1);
  }, []);

  React.useEffect(() => {
    void targetCommentRetryNonce;
    if (!targetCommentId || loading || !post || post.id !== postId) {
      return;
    }

    const targetKey = `${postId}:${targetCommentId}`;
    if (handledTargetCommentKeyRef.current === targetKey) {
      return;
    }

    const localMatch = findTargetCommentInLists(
      comments,
      hiddenComments,
      targetCommentId,
    );

    if (localMatch) {
      if (
        localMatch.location === 'comments_reply' &&
        localMatch.isHiddenReply &&
        localMatch.parentCommentId &&
        !expandedHiddenReplyCommentIds.has(localMatch.parentCommentId)
      ) {
        const parentId = localMatch.parentCommentId;
        setExpandedHiddenReplyCommentIds((prev) => {
          if (prev.has(parentId)) return prev;
          const next = new Set(prev);
          next.add(parentId);
          return next;
        });
        if (notifiedHiddenTargetKeyRef.current !== targetKey) {
          notifiedHiddenTargetKeyRef.current = targetKey;
          onToastRef.current?.(HIDDEN_REPLY_AUTO_EXPAND_TOAST);
        }
        return;
      }

      if (localMatch.location === 'hidden_top_level' && !hiddenDrawerOpen) {
        setHiddenDrawerOpen(true);
        if (notifiedHiddenTargetKeyRef.current !== targetKey) {
          notifiedHiddenTargetKeyRef.current = targetKey;
          onToastRef.current?.(HIDDEN_TOP_LEVEL_AUTO_EXPAND_TOAST);
        }
        return;
      }

      const highlightId = localMatch.highlightCommentId;
      handledTargetCommentKeyRef.current = targetKey;
      setTargetCommentError(null);
      const prefersReducedMotion = isReduceMotionEnabled();

      window.requestAnimationFrame(() => {
        const el = document.getElementById(`comment-${highlightId}`);
        if (el) {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center',
          });
        }
      });

      setHighlightedCommentId(highlightId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedCommentId((curr) => (curr === highlightId ? null : curr));
        highlightTimerRef.current = null;
      }, 3600);
      return;
    }

    if (
      switchingCommentSort ||
      locatingTargetComment ||
      targetCommentError !== null
    ) {
      return;
    }

    const requestPostId = post.id;
    const requestTargetCommentId = targetCommentId;
    const requestSortSeq = commentSortSeqRef.current;
    const activeSort = commentSort;
    setLocatingTargetComment(true);
    setTargetCommentError(null);

    getPostCommentContext(requestPostId, requestTargetCommentId)
      .then((res) => {
        if (
          !isCommentSortRequestActive(
            activePostIdRef.current,
            requestPostId,
            commentSortSeqRef.current,
            requestSortSeq,
          ) ||
          activeTargetCommentIdRef.current !== requestTargetCommentId
        ) {
          return;
        }

        const outcome = applyCommentContextResult({
          response: res,
          comments: [],
          hiddenComments: [],
          commentSort: activeSort,
        });

        if (outcome.action === 'not_found') {
          handledTargetCommentKeyRef.current = targetKey;
          if (outcome.toastMessage) {
            onToastRef.current?.(outcome.toastMessage);
          }
          return;
        }

        if (outcome.action === 'merged_hidden_top_level' && res.comment) {
          const injectedHidden = res.comment;
          setHiddenComments((prev) =>
            mergeCommentsBySort(prev, [injectedHidden], 'newest'),
          );
          setCommentPagination((prev) => ({
            ...prev,
            hiddenTopLevelCount: Math.max(prev.hiddenTopLevelCount ?? 0, 1),
          }));
          setHiddenDrawerOpen(true);
          if (
            outcome.toastMessage &&
            notifiedHiddenTargetKeyRef.current !== targetKey
          ) {
            notifiedHiddenTargetKeyRef.current = targetKey;
            onToastRef.current?.(outcome.toastMessage);
          }
          return;
        }

        if (res.comment) {
          const injectedComment = res.comment;
          setComments((prev) =>
            mergeCommentsBySort(prev, [injectedComment], activeSort),
          );
          if (outcome.expandHiddenRepliesParentId) {
            const parentId = outcome.expandHiddenRepliesParentId;
            setExpandedHiddenReplyCommentIds((prev) => {
              if (prev.has(parentId)) return prev;
              const next = new Set(prev);
              next.add(parentId);
              return next;
            });
          }
          if (
            outcome.toastMessage &&
            notifiedHiddenTargetKeyRef.current !== targetKey
          ) {
            notifiedHiddenTargetKeyRef.current = targetKey;
            onToastRef.current?.(outcome.toastMessage);
          }
        }
      })
      .catch(() => {
        if (
          !isCommentSortRequestActive(
            activePostIdRef.current,
            requestPostId,
            commentSortSeqRef.current,
            requestSortSeq,
          ) ||
          activeTargetCommentIdRef.current !== requestTargetCommentId
        ) {
          return;
        }
        setTargetCommentError(TARGET_COMMENT_LOCATE_ERROR_MESSAGE);
      })
      .finally(() => {
        if (
          isCommentSortRequestActive(
            activePostIdRef.current,
            requestPostId,
            commentSortSeqRef.current,
            requestSortSeq,
          ) &&
          activeTargetCommentIdRef.current === requestTargetCommentId
        ) {
          setLocatingTargetComment(false);
        }
      });
  }, [
    targetCommentId,
    targetCommentRetryNonce,
    loading,
    post,
    postId,
    comments,
    hiddenComments,
    hiddenDrawerOpen,
    expandedHiddenReplyCommentIds,
    commentSort,
    switchingCommentSort,
    locatingTargetComment,
    targetCommentError,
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
            const res = await listPosts({ tag, limit: 5 });
            return res.posts;
          },
          fetchAuthorPosts: async (authorId) => {
            const res = await getUserActivity<PostItem>(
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
        const res = await getDiscoverTopics(6);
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
    if (!post || post.hideLinkPreview) return null;
    return getPrimaryPreviewUrl(post.content);
  }, [post]);

  const shouldFallbackToLinkPreview = Boolean(
    !post?.hideLinkPreview && allImagesFailed && primaryPreviewUrl,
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
    async (rawText: string, images?: PostImageItem[]): Promise<boolean> => {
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
      const hasImages = Boolean(images && images.length > 0);
      if (!text && !hasImages) return false;

      setSubmittingComment(true);
      setActionError(null);
      try {
        const res = await addComment(post.id, text, {
          ...(hasImages ? { images } : {}),
          ...(canAdminUpdate && selectedTicketStatus
            ? {
                ticketStatus: selectedTicketStatus,
                ...(post.canReply === false ? { asOfficial: true } : {}),
              }
            : {}),
        });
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

  const executeChangeCommentSort = async (nextSort: CommentSortMode) => {
    if (!post) return;

    const requestPostId = post.id;
    const seq = ++commentSortSeqRef.current;
    setPendingCommentSort(nextSort);
    setCommentSortError(null);
    setLoadMoreCommentsError(null);
    setLoadingMoreComments(false);
    setLocatingTargetComment(false);

    try {
      const res = await getPostComments(requestPostId, {
        limit: COMMENT_PAGE_SIZE,
        sort: nextSort,
      });
      if (
        !isCommentSortRequestActive(
          activePostIdRef.current,
          requestPostId,
          commentSortSeqRef.current,
          seq,
        )
      ) {
        return;
      }
      setCommentSort(nextSort);
      setComments(res.comments);
      setCommentPagination(res.commentPagination);
      setCommentSortError(null);
      if (currentUser) {
        updateCommentPreferences({ defaultCommentSort: nextSort }).catch(() => {
          // Non-blocking preference sync
        });
      }
    } catch (err) {
      if (
        !isCommentSortRequestActive(
          activePostIdRef.current,
          requestPostId,
          commentSortSeqRef.current,
          seq,
        )
      ) {
        return;
      }
      setCommentSortError({
        targetSort: nextSort,
        message:
          err instanceof ApiError ? err.message : '切换评论排序失败，请重试',
      });
    } finally {
      if (
        isCommentSortRequestActive(
          activePostIdRef.current,
          requestPostId,
          commentSortSeqRef.current,
          seq,
        )
      ) {
        setPendingCommentSort(null);
      }
    }
  };

  const handleChangeCommentSort = async (nextSort: CommentSortMode) => {
    const action = resolveCommentSortAction({
      hasPost: Boolean(post),
      isAuthenticated: Boolean(currentUser),
      committedSort: commentSort,
      pendingSort: pendingCommentSort,
      nextSort,
    });
    if (action === 'noop') return;
    if (action === 'require_auth') {
      onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.commentSortFollowing);
      return;
    }
    if (action === 'cancel_pending') {
      commentSortSeqRef.current += 1;
      setPendingCommentSort(null);
      setCommentSortError(null);
      setLocatingTargetComment(false);
      return;
    }
    if (!post) return;

    const editGuardAction = resolveCommentEditGuardAction({
      activeTarget: editingCommentTargetRef.current,
      isDirty: commentEditDirtyRef.current,
      isSaving: savingCommentEditRef.current,
    });
    if (editGuardAction === 'block') return;
    if (editGuardAction === 'confirm') {
      setPendingEditDiscard({
        description: getCommentEditDiscardDescription(
          editingCommentTargetRef.current,
          'switch-sort',
        ),
        run: () => {
          closeCommentEditImmediately();
          void executeChangeCommentSort(nextSort);
        },
      });
      return;
    }
    if (editingCommentTargetRef.current) {
      closeCommentEditImmediately();
    }
    await executeChangeCommentSort(nextSort);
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
    const requestSortSeq = commentSortSeqRef.current;
    const activeSort = commentSort;
    setLoadingMoreComments(true);
    setLoadMoreCommentsError(null);
    try {
      const res = await getPostComments(requestPostId, {
        cursor: commentPagination.nextCursor,
        limit: COMMENT_PAGE_SIZE,
        sort: activeSort,
      });
      if (
        !isCommentSortRequestActive(
          activePostIdRef.current,
          requestPostId,
          commentSortSeqRef.current,
          requestSortSeq,
        )
      ) {
        return;
      }
      setComments((prev) =>
        mergeCommentsBySort(prev, res.comments, activeSort),
      );
      setCommentPagination(res.commentPagination);
    } catch (err) {
      if (
        !isCommentSortRequestActive(
          activePostIdRef.current,
          requestPostId,
          commentSortSeqRef.current,
          requestSortSeq,
        )
      ) {
        return;
      }
      setLoadMoreCommentsError(
        err instanceof ApiError ? err.message : '加载更多评论失败，请重试',
      );
    } finally {
      if (
        isCommentSortRequestActive(
          activePostIdRef.current,
          requestPostId,
          commentSortSeqRef.current,
          requestSortSeq,
        )
      ) {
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
      const res = await getPostComments(requestPostId, {
        limit: COMMENT_PAGE_SIZE,
        sort: 'newest',
        hiddenOnly: true,
        ...(append && hiddenPagination.nextCursor
          ? { cursor: hiddenPagination.nextCursor }
          : {}),
      });
      if (activePostIdRef.current !== requestPostId) return;
      setHiddenComments((prev) =>
        mergeCommentsBySort(prev, res.comments, 'newest'),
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

  const postRef = React.useRef(post);
  postRef.current = post;
  const currentUserRef = React.useRef(currentUser);
  currentUserRef.current = currentUser;
  const onRequireAuthRef = React.useRef(onRequireAuth);
  onRequireAuthRef.current = onRequireAuth;
  const replyTargetRef = React.useRef(replyTarget);
  replyTargetRef.current = replyTarget;
  const submittingReplyRef = React.useRef(submittingReply);
  submittingReplyRef.current = submittingReply;
  const togglingHiddenCommentIdsRef = React.useRef(togglingHiddenCommentIds);
  togglingHiddenCommentIdsRef.current = togglingHiddenCommentIds;
  const togglingHiddenReplyIdsRef = React.useRef(togglingHiddenReplyIds);
  togglingHiddenReplyIdsRef.current = togglingHiddenReplyIds;
  const likingCommentIdsRef = React.useRef(likingCommentIds);
  likingCommentIdsRef.current = likingCommentIds;
  const likingReplyIdsRef = React.useRef(likingReplyIds);
  likingReplyIdsRef.current = likingReplyIds;
  const hiddenCommentsLoadedRef = React.useRef(hiddenCommentsLoaded);
  hiddenCommentsLoadedRef.current = hiddenCommentsLoaded;
  const hiddenDrawerOpenRef = React.useRef(hiddenDrawerOpen);
  hiddenDrawerOpenRef.current = hiddenDrawerOpen;
  const commentSortRef = React.useRef(commentSort);
  commentSortRef.current = commentSort;

  const handleToggleCommentLike = React.useCallback(
    async (target: CommentItem) => {
      const currentPost = postRef.current;
      if (!currentPost || likingCommentIdsRef.current.has(target.id)) {
        return;
      }
      if (!currentUserRef.current) {
        onRequireAuthRef.current(undefined, AUTH_PROMPT_CONTEXTS.like);
        return;
      }
      const requestPostId = currentPost.id;
      const prevLiked = Boolean(target.likedByMe);
      const prevCount = Number(target.likesCount ?? 0);
      const optimisticLiked = !prevLiked;
      const optimisticCount = Math.max(
        0,
        prevCount + (optimisticLiked ? 1 : -1),
      );

      setLikingCommentIds((prev) => new Set(prev).add(target.id));
      setActionError(null);
      setComments((prev) =>
        prev.map((item) =>
          item.id === target.id
            ? {
                ...item,
                likedByMe: optimisticLiked,
                likesCount: optimisticCount,
              }
            : item,
        ),
      );
      try {
        const res = await toggleCommentLike(requestPostId, target.id);
        if (activePostIdRef.current !== requestPostId) return;
        setComments((prev) =>
          prev.map((item) =>
            item.id === target.id
              ? {
                  ...item,
                  likedByMe: res.liked,
                  likesCount: res.likesCount,
                }
              : item,
          ),
        );
      } catch (err) {
        if (activePostIdRef.current !== requestPostId) return;
        setComments((prev) =>
          prev.map((item) =>
            item.id === target.id
              ? {
                  ...item,
                  likedByMe: prevLiked,
                  likesCount: prevCount,
                }
              : item,
          ),
        );
        const message =
          err instanceof ApiError ? err.message : '点赞评论失败，请稍后重试';
        setActionError(message);
        onToastRef.current?.(message, 'error');
      } finally {
        setLikingCommentIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
      }
    },
    [],
  );

  const handleToggleReplyLike = React.useCallback(
    async (commentId: string, target: CommentReplyItem) => {
      const currentPost = postRef.current;
      if (!currentPost || likingReplyIdsRef.current.has(target.id)) {
        return;
      }
      if (!currentUserRef.current) {
        onRequireAuthRef.current(undefined, AUTH_PROMPT_CONTEXTS.like);
        return;
      }
      const requestPostId = currentPost.id;
      const prevLiked = Boolean(target.likedByMe);
      const prevCount = Number(target.likesCount ?? 0);
      const optimisticLiked = !prevLiked;
      const optimisticCount = Math.max(
        0,
        prevCount + (optimisticLiked ? 1 : -1),
      );

      setLikingReplyIds((prev) => new Set(prev).add(target.id));
      setActionError(null);
      setComments((prev) =>
        prev.map((item) =>
          item.id === commentId
            ? {
                ...item,
                replies: (item.replies ?? []).map((rp) =>
                  rp.id === target.id
                    ? {
                        ...rp,
                        likedByMe: optimisticLiked,
                        likesCount: optimisticCount,
                      }
                    : rp,
                ),
              }
            : item,
        ),
      );
      try {
        const res = await toggleReplyLike(requestPostId, commentId, target.id);
        if (activePostIdRef.current !== requestPostId) return;
        setComments((prev) =>
          prev.map((item) =>
            item.id === commentId
              ? {
                  ...item,
                  replies: (item.replies ?? []).map((rp) =>
                    rp.id === target.id
                      ? {
                          ...rp,
                          likedByMe: res.liked,
                          likesCount: res.likesCount,
                        }
                      : rp,
                  ),
                }
              : item,
          ),
        );
      } catch (err) {
        if (activePostIdRef.current !== requestPostId) return;
        setComments((prev) =>
          prev.map((item) =>
            item.id === commentId
              ? {
                  ...item,
                  replies: (item.replies ?? []).map((rp) =>
                    rp.id === target.id
                      ? {
                          ...rp,
                          likedByMe: prevLiked,
                          likesCount: prevCount,
                        }
                      : rp,
                  ),
                }
              : item,
          ),
        );
        const message =
          err instanceof ApiError ? err.message : '点赞回复失败，请稍后重试';
        setActionError(message);
        onToastRef.current?.(message, 'error');
      } finally {
        setLikingReplyIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
      }
    },
    [],
  );

  const handleHideComment = React.useCallback(async (target: CommentItem) => {
    const currentPost = postRef.current;
    if (!currentPost || togglingHiddenCommentIdsRef.current.has(target.id)) {
      return;
    }
    const requestPostId = currentPost.id;
    setTogglingHiddenCommentIds((prev) => new Set(prev).add(target.id));
    setActionError(null);
    try {
      const res = await hideComment(requestPostId, target.id);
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
      if (hiddenCommentsLoadedRef.current || hiddenDrawerOpenRef.current) {
        setHiddenComments((prev) =>
          mergeCommentsBySort(prev, [hiddenItem], 'newest'),
        );
      }
      onToastRef.current?.('已隐藏该评论，可随时在底部取消隐藏');
    } catch (err) {
      if (activePostIdRef.current !== requestPostId) return;
      const message = err instanceof ApiError ? err.message : '隐藏评论失败';
      setActionError(message);
      onToastRef.current?.(message, 'error');
    } finally {
      setTogglingHiddenCommentIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  }, []);

  const handleUnhideComment = React.useCallback(async (target: CommentItem) => {
    const currentPost = postRef.current;
    if (!currentPost || togglingHiddenCommentIdsRef.current.has(target.id)) {
      return;
    }
    const requestPostId = currentPost.id;
    setTogglingHiddenCommentIds((prev) => new Set(prev).add(target.id));
    setActionError(null);
    try {
      await unhideComment(requestPostId, target.id);
      if (activePostIdRef.current !== requestPostId) return;
      const restoredItem: CommentItem = {
        ...target,
        hiddenByAuthor: false,
        hiddenAt: null,
      };
      setHiddenComments((prev) => prev.filter((item) => item.id !== target.id));
      setComments((prev) =>
        mergeCommentsBySort(prev, [restoredItem], commentSortRef.current, {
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
      const message =
        err instanceof ApiError ? err.message : '取消隐藏评论失败';
      setActionError(message);
      onToastRef.current?.(message, 'error');
    } finally {
      setTogglingHiddenCommentIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  }, []);

  const handleHideReply = React.useCallback(
    async (commentId: string, replyId: string) => {
      const currentPost = postRef.current;
      if (!currentPost || togglingHiddenReplyIdsRef.current.has(replyId)) {
        return;
      }
      const requestPostId = currentPost.id;
      setTogglingHiddenReplyIds((prev) => new Set(prev).add(replyId));
      setActionError(null);
      try {
        const res = await hideCommentReply(requestPostId, commentId, replyId);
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
        const message = err instanceof ApiError ? err.message : '隐藏回复失败';
        setActionError(message);
        onToastRef.current?.(message, 'error');
      } finally {
        setTogglingHiddenReplyIds((prev) => {
          const next = new Set(prev);
          next.delete(replyId);
          return next;
        });
      }
    },
    [],
  );

  const handleUnhideReply = React.useCallback(
    async (commentId: string, replyId: string) => {
      const currentPost = postRef.current;
      if (!currentPost || togglingHiddenReplyIdsRef.current.has(replyId)) {
        return;
      }
      const requestPostId = currentPost.id;
      setTogglingHiddenReplyIds((prev) => new Set(prev).add(replyId));
      setActionError(null);
      try {
        await unhideCommentReply(requestPostId, commentId, replyId);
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
        const message =
          err instanceof ApiError ? err.message : '取消隐藏回复失败';
        setActionError(message);
        onToastRef.current?.(message, 'error');
      } finally {
        setTogglingHiddenReplyIds((prev) => {
          const next = new Set(prev);
          next.delete(replyId);
          return next;
        });
      }
    },
    [],
  );

  const toggleHiddenRepliesForComment = React.useCallback(
    (commentId: string) => {
      setExpandedHiddenReplyCommentIds((prev) => {
        const next = new Set(prev);
        if (next.has(commentId)) {
          next.delete(commentId);
        } else {
          next.add(commentId);
        }
        return next;
      });
    },
    [],
  );

  const handleReportCommentItem = React.useCallback(
    (item: ReportableCommentItem) => {
      const openReport = () =>
        setReportTarget({
          targetType: 'comment',
          targetId: item.id,
          targetAuthorId: item.author.id,
          targetAuthorNickname: item.author.nickname,
          targetAuthorIsOfficial: item.author.isOfficial,
          previewText: item.content,
        });
      if (!currentUserRef.current) {
        onRequireAuthRef.current(openReport, AUTH_PROMPT_CONTEXTS.safetyAction);
        return;
      }
      openReport();
    },
    [],
  );

  const handleOpenReply = React.useCallback(
    (commentId: string, replyToNickname: string, replyToUserId?: string) => {
      if (postRef.current?.canReply === false) {
        return;
      }
      const nextTarget = { commentId, replyToNickname, replyToUserId };
      const openTarget = () => {
        setReplyError(null);
        setReplyDirty(false);
        setReplyTarget(nextTarget);
      };
      if (!currentUserRef.current) {
        onRequireAuthRef.current(openTarget, AUTH_PROMPT_CONTEXTS.reply);
        return;
      }
      const guardAction = resolveInlineReplyGuardAction({
        activeTarget: replyTargetRef.current,
        nextTarget,
        isDirty: replyDirtyRef.current,
        isSubmitting: submittingReplyRef.current,
      });
      if (guardAction === 'noop' || guardAction === 'block') return;
      if (guardAction === 'confirm') {
        setPendingEditDiscard({
          title: '放弃未保存的回复？',
          description:
            '你正在编写的回复尚未发送，切换回复目标将丢失当前未保存的内容与待上传配图。',
          cancelLabel: '继续回复',
          confirmLabel: '放弃回复',
          run: openTarget,
        });
        return;
      }
      openTarget();
    },
    [],
  );

  const handleRequestDeleteComment = React.useCallback(
    (id: string, repliesCount: number) => {
      setDeleteCommentError(null);
      setDeleteCommentTarget({ id, repliesCount });
    },
    [],
  );

  const handleRequestDeleteReply = React.useCallback(
    (commentId: string, replyId: string) => {
      setDeleteReplyError(null);
      setDeleteReplyTarget({ commentId, replyId });
    },
    [],
  );

  const handleCancelReply = React.useCallback(() => {
    const guardAction = resolveInlineReplyGuardAction({
      activeTarget: replyTargetRef.current,
      isDirty: replyDirtyRef.current,
      isSubmitting: submittingReplyRef.current,
    });
    if (guardAction === 'block') return;
    if (guardAction === 'confirm') {
      setPendingEditDiscard({
        title: '放弃未保存的回复？',
        description:
          '你正在编写的回复尚未发送，取消回复将丢失当前未保存的内容与待上传配图。',
        cancelLabel: '继续回复',
        confirmLabel: '放弃回复',
        run: closeReplyImmediately,
      });
      return;
    }
    closeReplyImmediately();
  }, [closeReplyImmediately]);

  const handleClearReplyError = React.useCallback(() => {
    setReplyError((prev) => (prev === null ? prev : null));
  }, []);

  const handleClearCommentEditError = React.useCallback(() => {
    setCommentEditError((prev) => (prev === null ? prev : null));
  }, []);

  const handleStartEditComment = React.useCallback((commentId: string) => {
    const nextTarget: EditingCommentTarget = { kind: 'comment', commentId };
    const guardAction = resolveCommentEditGuardAction({
      activeTarget: editingCommentTargetRef.current,
      nextTarget,
      isDirty: commentEditDirtyRef.current,
      isSaving: savingCommentEditRef.current,
    });
    if (guardAction === 'noop' || guardAction === 'block') return;
    const openTarget = () => {
      setCommentEditError(null);
      setCommentEditDirty(false);
      setEditingCommentTarget(nextTarget);
    };
    if (guardAction === 'confirm') {
      setPendingEditDiscard({
        description: getCommentEditDiscardDescription(
          editingCommentTargetRef.current,
          'switch-target',
        ),
        run: openTarget,
      });
      return;
    }
    openTarget();
  }, []);

  const handleStartEditReply = React.useCallback(
    (commentId: string, replyId: string) => {
      const nextTarget: EditingCommentTarget = {
        kind: 'reply',
        commentId,
        replyId,
      };
      const guardAction = resolveCommentEditGuardAction({
        activeTarget: editingCommentTargetRef.current,
        nextTarget,
        isDirty: commentEditDirtyRef.current,
        isSaving: savingCommentEditRef.current,
      });
      if (guardAction === 'noop' || guardAction === 'block') return;
      const openTarget = () => {
        setCommentEditError(null);
        setCommentEditDirty(false);
        setEditingCommentTarget(nextTarget);
      };
      if (guardAction === 'confirm') {
        setPendingEditDiscard({
          description: getCommentEditDiscardDescription(
            editingCommentTargetRef.current,
            'switch-target',
          ),
          run: openTarget,
        });
        return;
      }
      openTarget();
    },
    [],
  );

  const handleCancelCommentEdit = React.useCallback(() => {
    const guardAction = resolveCommentEditGuardAction({
      activeTarget: editingCommentTargetRef.current,
      isDirty: commentEditDirtyRef.current,
      isSaving: savingCommentEditRef.current,
    });
    if (guardAction === 'block') return;
    if (guardAction === 'confirm') {
      setPendingEditDiscard({
        description: getCommentEditDiscardDescription(
          editingCommentTargetRef.current,
          'cancel',
        ),
        run: closeCommentEditImmediately,
      });
      return;
    }
    closeCommentEditImmediately();
  }, [closeCommentEditImmediately]);

  const handleSaveCommentEdit = React.useCallback(
    async (rawText: string): Promise<boolean> => {
      const currentPost = postRef.current;
      const target = editingCommentTargetRef.current;
      if (!currentPost || !target || savingCommentEditRef.current) {
        return false;
      }
      const text = rawText.trim();
      const targetComment = commentsRef.current.find(
        (cm) => cm.id === target.commentId,
      );
      const targetReply =
        target.kind === 'reply'
          ? targetComment?.replies?.find((rp) => rp.id === target.replyId)
          : undefined;
      const targetHasImages = Boolean(
        target.kind === 'comment'
          ? targetComment?.images && targetComment.images.length > 0
          : targetReply?.images && targetReply.images.length > 0,
      );
      if (targetHasImages ? text.length > 1000 : !text || text.length > 1000) {
        setCommentEditError(
          target.kind === 'comment'
            ? targetHasImages
              ? '评论内容不能超过 1000 字'
              : '评论内容需在 1 到 1000 字之间'
            : targetHasImages
              ? '回复内容不能超过 1000 字'
              : '回复内容需在 1 到 1000 字之间',
        );
        return false;
      }

      const originalContent =
        target.kind === 'comment'
          ? targetComment?.content
          : targetReply?.content;
      if (originalContent !== undefined && text === originalContent.trim()) {
        return false;
      }

      const requestPostId = currentPost.id;
      setSavingCommentEdit(true);
      setCommentEditError(null);
      try {
        if (target.kind === 'comment') {
          const res = await updateComment(
            requestPostId,
            target.commentId,
            text,
          );
          if (activePostIdRef.current !== requestPostId) return false;
          setComments((prev) =>
            prev.map((cm) =>
              cm.id === target.commentId
                ? {
                    ...cm,
                    content: res.comment.content,
                    mentions: res.comment.mentions,
                    editedAt: res.comment.editedAt,
                  }
                : cm,
            ),
          );
          closeCommentEditImmediately();
          onToastRef.current?.('评论已更新');
          return true;
        }
        const res = await updateReply(
          requestPostId,
          target.commentId,
          target.replyId,
          text,
        );
        if (activePostIdRef.current !== requestPostId) return false;
        setComments((prev) =>
          prev.map((cm) =>
            cm.id === target.commentId
              ? {
                  ...cm,
                  replies: (cm.replies ?? []).map((rp) =>
                    rp.id === target.replyId
                      ? {
                          ...rp,
                          content: res.reply.content,
                          mentions: res.reply.mentions,
                          editedAt: res.reply.editedAt,
                        }
                      : rp,
                  ),
                }
              : cm,
          ),
        );
        closeCommentEditImmediately();
        onToastRef.current?.('回复已更新');
        return true;
      } catch (err) {
        if (activePostIdRef.current !== requestPostId) return false;
        setCommentEditError(
          err instanceof ApiError ? err.message : '保存失败，请稍后重试',
        );
        return false;
      } finally {
        if (activePostIdRef.current === requestPostId) {
          setSavingCommentEdit(false);
        }
      }
    },
    [closeCommentEditImmediately],
  );

  const submitReply = React.useCallback(
    async (rawText: string, images?: PostImageItem[]): Promise<boolean> => {
      const currentPost = postRef.current;
      const currentReplyTarget = replyTargetRef.current;
      if (!currentPost || !currentReplyTarget || submittingReplyRef.current) {
        return false;
      }
      if (!currentUserRef.current) {
        onRequireAuthRef.current(undefined, AUTH_PROMPT_CONTEXTS.reply);
        return false;
      }
      const text = rawText.trim();
      const hasImages = Boolean(images && images.length > 0);
      if (!text && !hasImages) return false;

      const requestPostId = currentPost.id;
      setSubmittingReply(true);
      setActionError(null);
      setReplyError(null);
      try {
        const res = await addReply(
          requestPostId,
          currentReplyTarget.commentId,
          text,
          currentReplyTarget.replyToUserId,
          hasImages ? { images } : undefined,
        );
        if (activePostIdRef.current !== requestPostId) return false;
        setComments((prev) =>
          prev.map((cm) =>
            cm.id === currentReplyTarget.commentId
              ? { ...cm, replies: [...(cm.replies ?? []), res.reply] }
              : cm,
          ),
        );
        const basePost =
          postRef.current && postRef.current.id === requestPostId
            ? postRef.current
            : currentPost;
        const updated = {
          ...basePost,
          commentsCount: basePost.commentsCount + 1,
        };
        setPost(updated);
        onPostUpdatedRef.current(updated, { kind: 'engagement' });
        closeReplyImmediately();
        return true;
      } catch (err) {
        if (activePostIdRef.current !== requestPostId) return false;
        const message = err instanceof ApiError ? err.message : '发表回复失败';
        setActionError(message);
        setReplyError(message);
        onToastRef.current?.(message, 'error');
        return false;
      } finally {
        setSubmittingReply(false);
      }
    },
    [closeReplyImmediately],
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
      await deletePost(post.id);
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
      const res = await deleteComment(post.id, deleteCommentTarget.id);
      setComments((prev) =>
        prev.filter((cm) => cm.id !== deleteCommentTarget.id),
      );
      setCommentPagination((prev) => ({
        ...prev,
        totalTopLevel: Math.max(0, prev.totalTopLevel - 1),
      }));
      if (replyTarget?.commentId === deleteCommentTarget.id) {
        closeReplyImmediately();
      }
      if (editingCommentTarget?.commentId === deleteCommentTarget.id) {
        closeCommentEditImmediately();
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
      const res = await deleteReply(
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
      if (
        editingCommentTarget?.kind === 'reply' &&
        editingCommentTarget.replyId === deleteReplyTarget.replyId
      ) {
        closeCommentEditImmediately();
      }
      onToast?.('回复已删除');
    } catch (err) {
      setDeleteReplyError(
        err instanceof ApiError ? err.message : '删除回复失败，请稍后重试',
      );
    } finally {
      setDeletingReply(false);
    }
  };

  const canModerateHidden =
    isAdmin ||
    Boolean(currentUser && post && currentUser.id === post.author.id);
  const isPostAuthor = Boolean(
    currentUser && post && currentUser.id === post.author.id,
  );
  const replyDisabledTitle =
    post && post.canReply === false
      ? post.replyDisabledReason ||
        getReplyRulesSummary({
          replyPolicy: post.replyPolicy,
          replyRules: post.replyRules,
          isAuthor: isPostAuthor,
        }).disabledReason ||
        '当前无法回复'
      : undefined;

  const handleThreadAppended = React.useCallback(
    (result: ThreadAppendResult) => {
      const { threadRootId, threadCount, posts: appendedPosts } = result;
      setThreadPosts((prev) =>
        mergeAppendedThreadPosts({
          prevThreadPosts: prev,
          currentPost: post,
          threadRootId,
          threadCount,
          appendedPosts,
        }),
      );
      setPost((prev) => {
        if (!prev) return prev;
        const nextPost = applyAppendedThreadToPost(
          prev,
          threadRootId,
          threadCount,
        );
        onPostUpdatedRef.current(nextPost, { kind: 'content' });
        return nextPost;
      });
      onToast?.(`已成功续写 ${appendedPosts.length} 条串联动态`);
    },
    [onToast, post],
  );

  const appendToThreadContext =
    React.useMemo<AppendToThreadContext | null>(() => {
      if (!post || !currentUser || currentUser.id !== post.author.id) {
        return null;
      }
      const effectiveList = threadPosts.length > 0 ? threadPosts : [post];
      const rootPost = effectiveList[0] ?? post;
      const tailPost = effectiveList[effectiveList.length - 1] ?? post;
      const existingCount = Math.max(
        effectiveList.length,
        post.threadCount ?? 1,
      );
      return {
        targetPostId: post.id,
        threadRootId: post.threadRootId ?? post.id,
        existingCount,
        tailPost: {
          id: tailPost.id,
          content: tailPost.content,
          authorNickname: tailPost.author.nickname,
          createdAt: tailPost.createdAt,
        },
        visibility: rootPost.visibility ?? post.visibility ?? 'public',
        replyPolicy: rootPost.replyPolicy ?? post.replyPolicy ?? 'everyone',
        quotePolicy: rootPost.quotePolicy ?? post.quotePolicy ?? 'everyone',
        language: rootPost.language ?? post.language ?? null,
      };
    }, [currentUser, post, threadPosts]);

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
        <PostDetailSkeleton label="正在加载动态详情..." />
      ) : post ? (
        <>
          {(() => {
            const hasMultiPostThread = threadPosts.length > 1;
            const isThreadAuthor = Boolean(
              currentUser && post && currentUser.id === post.author.id,
            );
            const currentThreadCount = Math.max(
              threadPosts.length,
              post.threadCount ?? 1,
            );
            const isThreadAtLimit =
              currentThreadCount >= MAX_TOTAL_THREAD_POSTS;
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
              const itemLabelDisplay = resolvePostLabelDisplay(
                item.selfLabels,
                labelPreferences,
              );
              const itemHiddenByLabel = itemLabelDisplay.action === 'hide';
              const itemHasLabelWarn = itemLabelDisplay.action === 'warn';
              const itemDefaultExpanded = itemHasLabelWarn
                ? false
                : alwaysExpandCw;
              const itemCwExpanded =
                item.id in siblingCwOverrides
                  ? siblingCwOverrides[item.id]
                  : itemDefaultExpanded;
              const itemImages = normalizePostImages({
                images: item.images,
                imageUrl: item.imageUrl,
              });
              const itemPreviewUrl = item.hideLinkPreview
                ? null
                : getPrimaryPreviewUrl(item.content);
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
                          <UserIdentityBadges
                            isOfficial={item.author.isOfficial}
                            officialBadge={item.author.officialBadge}
                            isBot={item.author.isBot}
                            size="sm"
                          />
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
                        {itemHiddenByLabel ? (
                          <div
                            data-testid="post-label-hidden-card"
                            data-hidden-labels={itemLabelDisplay.hiddenLabels.join(
                              ',',
                            )}
                            className="flex items-center gap-2 rounded-xl border border-line-subtle bg-surface-subtle/80 px-3 py-2.5 text-xs text-ink-muted"
                          >
                            <EyeOff
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0"
                            />
                            <span className="min-w-0 flex-1 leading-relaxed">
                              已按你的标签偏好隐藏（
                              {formatPostSelfLabelsText(
                                itemLabelDisplay.hiddenLabels,
                              ) || '敏感标签'}
                              ），可在「设置 → 显示偏好」中调整。
                            </span>
                          </div>
                        ) : (
                          <>
                            {(itemCw.length > 0 || itemHasLabelWarn) && (
                              <ContentWarningBanner
                                label={
                                  itemHasLabelWarn && itemCw.length > 0
                                    ? '内容标签与警告：'
                                    : itemHasLabelWarn
                                      ? '内容标签警告：'
                                      : '内容警告：'
                                }
                                warning={
                                  itemHasLabelWarn && itemCw.length > 0
                                    ? `${formatPostSelfLabelsText(itemLabelDisplay.warnedLabels)} · ${itemCw}`
                                    : itemHasLabelWarn
                                      ? `含「${formatPostSelfLabelsText(itemLabelDisplay.warnedLabels)}」内容`
                                      : itemCw
                                }
                                expanded={itemCwExpanded}
                                onToggle={() =>
                                  setSiblingCwOverrides((prev) => ({
                                    ...prev,
                                    [item.id]: !itemCwExpanded,
                                  }))
                                }
                              />
                            )}
                            {((itemCw.length === 0 && !itemHasLabelWarn) ||
                              itemCwExpanded) && (
                              <>
                                <ThreadSiblingPostBody
                                  item={item}
                                  preferredLanguages={
                                    currentUser?.preferredLanguages
                                  }
                                  onSelectTag={handleSelectTag}
                                  onSelectMention={handleSelectMention}
                                />
                                {item.poll ? (
                                  <PostPollSection
                                    postId={item.id}
                                    poll={item.poll}
                                    isAuthenticated={Boolean(currentUser)}
                                    description="该投票模块暂时无法加载，帖子正文与其他内容仍可正常浏览。"
                                    onRequireAuth={onRequireAuth}
                                    onPollUpdated={
                                      handleThreadSiblingPollUpdated
                                    }
                                    onToast={onToast}
                                  />
                                ) : itemImages.length > 0 ? (
                                  <PostImagesGrid
                                    images={itemImages}
                                    fallbackAlt={
                                      item.content.slice(0, 40) || '动态配图'
                                    }
                                    variant="card"
                                    isSensitive={Boolean(item.isSensitive)}
                                    selfLabels={item.selfLabels}
                                    mediaDisplayMode={mediaDisplayMode}
                                    labelPreferences={labelPreferences}
                                  />
                                ) : !item.hideLinkPreview && itemPreviewUrl ? (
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
                                    onRequireAuth={onRequireAuth}
                                    alwaysExpandCw={alwaysExpandCw}
                                    mediaDisplayMode={mediaDisplayMode}
                                    labelPreferences={labelPreferences}
                                  />
                                )}
                              </>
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
                          <LazyRepostMenu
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
                          <LazySharePostMenu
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
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/25 bg-accent-soft/50 px-3.5 py-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-accent-text">
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        串联动态 · 共 {threadPosts.length} 条（当前第{' '}
                        {activeThreadIdx + 1} 条）
                      </span>
                    </div>
                    {isThreadAuthor && (
                      <button
                        type="button"
                        data-testid="post-detail-thread-banner-append-btn"
                        disabled={isThreadAtLimit || editingBusy}
                        onPointerEnter={() => {
                          if (!isThreadAtLimit && !editingBusy) {
                            void loadComposeDialog().catch(() => {});
                          }
                        }}
                        onClick={() =>
                          guardEditNavigation(() =>
                            setAppendThreadDialogOpen(true),
                          )
                        }
                        title={
                          isThreadAtLimit
                            ? `已达到单条串联上限（${MAX_TOTAL_THREAD_POSTS} 条）`
                            : editingBusy
                              ? '正在保存修改，请稍候'
                              : '在当前串联末尾继续追加新动态'
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-accent-text transition hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{isThreadAtLimit ? '已达上限' : '继续串联'}</span>
                      </button>
                    )}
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
                      {(followingThreadPosts.length > 0 || isThreadAuthor) && (
                        <div className="w-0.5 flex-1 bg-line-strong" />
                      )}
                    </div>
                  )}
                  <div
                    className={cn(
                      'min-w-0 flex-1',
                      hasMultiPostThread &&
                        (followingThreadPosts.length > 0 || isThreadAuthor) &&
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
                              <UserIdentityBadges
                                isOfficial={post.author.isOfficial}
                                officialBadge={post.author.officialBadge}
                                isBot={post.author.isBot}
                                size="sm"
                              />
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
                                        ? await pinMyPost(post.id)
                                        : await unpinMyPost(post.id);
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
                                {onDeleteAndRedraftPost && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    data-testid="redraft-post-button"
                                    onClick={() => onDeleteAndRedraftPost(post)}
                                    disabled={
                                      deleting || editingBusy || togglingPin
                                    }
                                    className="shrink-0 text-warning-fg hover:bg-warning-bg hover:text-warning-fg"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    删除并重新编辑
                                  </Button>
                                )}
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
                          <LazySafetyActionMenu
                            ariaLabel="更多动态操作"
                            triggerTestId="post-detail-more-menu"
                            onToast={onToast}
                            isMuted={authorMuted}
                            isBlocked={authorBlocked}
                            isThreadMuted={Boolean(post.isThreadMuted)}
                            isHiddenPost={Boolean(post.isHiddenByMe)}
                            hideBlock={Boolean(post.author.isOfficial)}
                            reportLabel="举报动态"
                            onMuteThread={() => {
                              void handleToggleThreadMute();
                            }}
                            onUnmuteThread={() => {
                              void handleToggleThreadMute();
                            }}
                            onHidePost={() => {
                              void handleToggleHidePost();
                            }}
                            onUnhidePost={() => {
                              void handleToggleHidePost();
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
                        {currentUser && post.isHiddenByMe && (
                          <div
                            role="status"
                            data-testid="post-detail-hidden-banner"
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-strong bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-primary"
                          >
                            <div className="flex items-center gap-2">
                              <EyeOff className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                              <span>你已隐藏此动态，它不会出现在信息流中</span>
                            </div>
                            <button
                              type="button"
                              disabled={togglingHidePost}
                              data-testid="post-detail-unhide-btn"
                              onClick={() => void handleToggleHidePost()}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-accent-text transition hover:bg-accent-soft hover:underline disabled:opacity-50"
                            >
                              {togglingHidePost && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              恢复显示
                            </button>
                          </div>
                        )}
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
                            const labelDisplay = resolvePostLabelDisplay(
                              post.selfLabels,
                              labelPreferences,
                            );
                            const hasSelfLabelWarning =
                              labelDisplay.action === 'warn';
                            const defaultCwExpanded = hasSelfLabelWarning
                              ? false
                              : alwaysExpandCw;
                            const cwExpanded =
                              cwOverride?.postId === post.id
                                ? cwOverride.expanded
                                : defaultCwExpanded;

                            return (
                              <>
                                <h1 className="sr-only">
                                  {hasMutedWordWarning && !mutedWordExpanded
                                    ? `屏蔽词折叠：${mutedWordWarningText}`
                                    : labelDisplay.action === 'hide'
                                      ? `已按标签偏好隐藏：${formatPostSelfLabelsText(labelDisplay.hiddenLabels)}`
                                      : (hasContentWarning ||
                                            hasSelfLabelWarning) &&
                                          !cwExpanded
                                        ? `内容警告：${contentWarning || formatPostSelfLabelsText(labelDisplay.warnedLabels)}`
                                        : headingTitle}
                                </h1>

                                <PostContentWarningGate
                                  hasMutedWordWarning={hasMutedWordWarning}
                                  mutedWordWarningText={mutedWordWarningText}
                                  mutedWordExpanded={mutedWordExpanded}
                                  onToggleMutedWord={() =>
                                    setMutedWordExpandedKey((prev) =>
                                      prev === mutedWordKey
                                        ? null
                                        : mutedWordKey,
                                    )
                                  }
                                  hasContentWarning={hasContentWarning}
                                  contentWarning={contentWarning}
                                  contentWarningExpanded={cwExpanded}
                                  onToggleContentWarning={() =>
                                    setCwOverride({
                                      postId: post.id,
                                      expanded: !cwExpanded,
                                    })
                                  }
                                  labelDisplay={labelDisplay}
                                >
                                  {post.content.trim().length > 0 && (
                                    <>
                                      <p
                                        lang={
                                          postTranslation.translatedLangAttr
                                        }
                                        data-testid={
                                          postTranslation.isShowingTranslation
                                            ? 'detail-translated-content'
                                            : undefined
                                        }
                                        className="whitespace-pre-wrap text-[15px] sm:text-base leading-relaxed text-ink-primary break-words"
                                      >
                                        <HashtagText
                                          content={
                                            postTranslation.isShowingTranslation &&
                                            postTranslation.translation
                                              ? postTranslation.translation
                                                  .translatedContent
                                              : post.content
                                          }
                                          mentions={post.mentions}
                                          onSelectTag={handleSelectTag}
                                          onSelectMention={handleSelectMention}
                                        />
                                      </p>
                                      {postTranslation.isShowingTranslation &&
                                        postTranslation.attributionText && (
                                          <p
                                            data-testid="detail-translation-meta"
                                            className="text-xs text-ink-muted"
                                          >
                                            {postTranslation.attributionText}
                                          </p>
                                        )}
                                      {postTranslation.errorMessage && (
                                        <div
                                          role="status"
                                          data-testid="detail-translation-error"
                                          className="flex flex-wrap items-center gap-2 text-xs text-danger-fg"
                                        >
                                          <span>
                                            {postTranslation.errorMessage}
                                          </span>
                                          <button
                                            type="button"
                                            data-testid="detail-translation-retry-btn"
                                            disabled={postTranslation.isLoading}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              void postTranslation.toggleTranslation(
                                                e,
                                              );
                                            }}
                                            className="inline-flex shrink-0 items-center font-medium underline underline-offset-2 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                                          >
                                            重试
                                          </button>
                                        </div>
                                      )}
                                    </>
                                  )}

                                  {post.poll ? (
                                    <PostPollSection
                                      postId={post.id}
                                      poll={post.poll}
                                      isAuthenticated={Boolean(currentUser)}
                                      description="该投票模块暂时无法加载，帖子正文与评论区仍可正常浏览。"
                                      onRequireAuth={onRequireAuth}
                                      onPollUpdated={handlePollUpdated}
                                      onToast={onToast}
                                    />
                                  ) : postImages.length > 0 &&
                                    !shouldFallbackToLinkPreview ? (
                                    <PostImagesGrid
                                      key={imagesKey || post.id}
                                      images={postImages}
                                      fallbackAlt={headingTitle || '动态配图'}
                                      variant="detail"
                                      isSensitive={Boolean(post.isSensitive)}
                                      selfLabels={post.selfLabels}
                                      mediaDisplayMode={mediaDisplayMode}
                                      labelPreferences={labelPreferences}
                                      onAllImagesError={handleAllImagesError}
                                    />
                                  ) : !post.hideLinkPreview &&
                                    primaryPreviewUrl ? (
                                    <LinkPreview url={primaryPreviewUrl} />
                                  ) : null}

                                  {post.quotedPost && (
                                    <QuotedPostCard
                                      quotedPost={post.quotedPost}
                                      onOpenPost={handleOpenPost}
                                      quotingPostId={post.id}
                                      quotingPostAuthorId={post.author.id}
                                      currentUserId={currentUser?.id ?? null}
                                      onDetachQuote={onDetachQuote}
                                      onRestoreQuote={onRestoreQuote}
                                      onRequireAuth={onRequireAuth}
                                      alwaysExpandCw={alwaysExpandCw}
                                      mediaDisplayMode={mediaDisplayMode}
                                      labelPreferences={labelPreferences}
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
                                </PostContentWarningGate>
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
                          <LazyRepostMenu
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
                            aria-pressed={Boolean(post.bookmarkedByMe)}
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
                          <LazySharePostMenu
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
                    orderIdx < threadPosts.length - 1 || isThreadAuthor,
                  );
                })}

                {isThreadAuthor && (
                  <div
                    data-testid="post-detail-thread-append-bar"
                    className={cn(hasMultiPostThread ? 'flex gap-3' : 'mt-3')}
                  >
                    {hasMultiPostThread && (
                      <div className="flex w-7 shrink-0 flex-col items-center">
                        <div className="h-3 w-0.5 bg-line-strong" />
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-accent/60 bg-accent-soft/50 text-accent-text">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-accent/35 bg-accent-soft/25 px-4 py-3 text-xs">
                        <div className="flex min-w-0 items-center gap-2 text-ink-secondary">
                          <Layers className="h-4 w-4 shrink-0 text-accent-text" />
                          <span className="leading-relaxed">
                            {isThreadAtLimit
                              ? `当前串联已达上限（${MAX_TOTAL_THREAD_POSTS} 条），无法继续追加`
                              : hasMultiPostThread
                                ? `在当前串联末尾继续追加新动态（已有 ${currentThreadCount}/${MAX_TOTAL_THREAD_POSTS} 条）`
                                : '继续在下方追加新动态，将此动态扩展为连续串联'}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant={isThreadAtLimit ? 'outline' : 'default'}
                          size="sm"
                          data-testid="post-detail-thread-append-btn"
                          disabled={isThreadAtLimit || editingBusy}
                          onPointerEnter={() => {
                            if (!isThreadAtLimit && !editingBusy) {
                              void loadComposeDialog().catch(() => {});
                            }
                          }}
                          onClick={() =>
                            guardEditNavigation(() =>
                              setAppendThreadDialogOpen(true),
                            )
                          }
                          className="h-8 shrink-0 gap-1 rounded-full px-3.5 text-xs font-semibold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            {isThreadAtLimit ? '已达串联上限' : '继续串联'}
                          </span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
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
                    const isPending = pendingCommentSort === opt.value;
                    const isGuestFollowingOnly =
                      opt.value === 'following_first' && !currentUser;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`comment-sort-${opt.value}`}
                        aria-pressed={isActive}
                        aria-busy={isPending || undefined}
                        title={
                          isGuestFollowingOnly
                            ? '登录后可使用关注优先排序'
                            : `按${opt.label}排序`
                        }
                        onClick={() => {
                          void handleChangeCommentSort(opt.value);
                        }}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                          isActive
                            ? 'bg-surface text-ink-primary shadow-sm'
                            : isPending
                              ? 'bg-surface/70 text-ink-primary'
                              : isGuestFollowingOnly
                                ? 'text-ink-muted opacity-60 hover:text-ink-secondary hover:opacity-80'
                                : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        {isPending && (
                          <Loader2
                            aria-label="切换排序中"
                            className="h-3 w-3 animate-spin text-ink-muted"
                          />
                        )}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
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
                {!authorBlocked &&
                  !authorMuted &&
                  postTranslation.canTranslate && (
                    <PostTranslateButton
                      translation={postTranslation}
                      testId="detail-translate-btn"
                      className="px-2.5"
                    />
                  )}
                {post.visibility && post.visibility !== 'public' && (
                  <PostVisibilityBadge
                    visibility={post.visibility}
                    testId="detail-visibility-badge"
                    className="px-2.5"
                  />
                )}
                {isReplyPolicyRestricted(post.replyPolicy, post.replyRules) && (
                  <PostReplyPolicyBadge
                    replyPolicy={post.replyPolicy ?? 'everyone'}
                    replyRules={post.replyRules}
                    isAuthor={isPostAuthor}
                    testId="detail-reply-policy-badge"
                    className="px-2.5"
                  />
                )}
              </div>
            </div>

            {commentSortError && (
              <Banner
                variant="danger"
                data-testid="comment-sort-error"
                onDismiss={() => setCommentSortError(null)}
                dismissLabel="关闭排序错误提示"
                className="items-center px-3 py-2"
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="comment-sort-retry-button"
                    disabled={switchingCommentSort}
                    onClick={() => {
                      void handleChangeCommentSort(commentSortError.targetSort);
                    }}
                    className="h-7 rounded-full px-2.5 text-xs font-medium"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>重试</span>
                  </Button>
                }
              >
                {commentSortError.message}
              </Banner>
            )}

            {targetCommentError && (
              <Banner
                variant="danger"
                data-testid="comment-deep-link-error"
                onDismiss={() => setTargetCommentError(null)}
                dismissLabel="关闭定位错误提示"
                className="items-center px-3 py-2"
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="comment-deep-link-retry-button"
                    disabled={locatingTargetComment || switchingCommentSort}
                    onClick={handleRetryTargetComment}
                    className="h-7 rounded-full px-2.5 text-xs font-medium"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>重试定位</span>
                  </Button>
                }
              >
                {targetCommentError}
              </Banner>
            )}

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
                    getReplyRulesSummary({
                      replyPolicy: post.replyPolicy,
                      replyRules: post.replyRules,
                      isAuthor: isPostAuthor,
                    }).disabledReason ||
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
                  requireAltText={requireAltText}
                  placeholder="写下你的评论或补充建议，支持换行、图片与 @提及..."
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
                  const isReplyingThisComment =
                    replyTarget?.commentId === cm.id;
                  const highlightedReplyIdForComment =
                    highlightedCommentId !== null &&
                    cm.replies?.some((rp) => rp.id === highlightedCommentId)
                      ? highlightedCommentId
                      : null;
                  const commentTogglingHiddenReplyIds =
                    togglingHiddenReplyIds.size > 0 &&
                    cm.replies?.some((rp) => togglingHiddenReplyIds.has(rp.id))
                      ? togglingHiddenReplyIds
                      : EMPTY_STRING_SET;
                  const isEditingThisComment =
                    editingCommentTarget?.kind === 'comment' &&
                    editingCommentTarget.commentId === cm.id;
                  const editingReplyIdForComment =
                    editingCommentTarget?.kind === 'reply' &&
                    editingCommentTarget.commentId === cm.id
                      ? editingCommentTarget.replyId
                      : null;
                  const isEditingInsideThisComment =
                    isEditingThisComment || editingReplyIdForComment !== null;
                  return (
                    <CommentItemRow
                      key={cm.id}
                      comment={cm}
                      isHidden={false}
                      isHighlighted={highlightedCommentId === cm.id}
                      highlightedReplyId={highlightedReplyIdForComment}
                      currentUserId={currentUser?.id}
                      postAuthorId={post.author.id}
                      isAdmin={isAdmin}
                      canReply={post.canReply !== false}
                      replyDisabledTitle={replyDisabledTitle}
                      canModerateHidden={canModerateHidden}
                      isTogglingHidden={togglingHiddenCommentIds.has(cm.id)}
                      togglingHiddenReplyIds={commentTogglingHiddenReplyIds}
                      isLikingComment={likingCommentIds.has(cm.id)}
                      likingReplyIds={
                        likingReplyIds.size > 0 &&
                        cm.replies?.some((rp) => likingReplyIds.has(rp.id))
                          ? likingReplyIds
                          : EMPTY_STRING_SET
                      }
                      hiddenRepliesExpanded={expandedHiddenReplyCommentIds.has(
                        cm.id,
                      )}
                      activeReplyTarget={
                        isReplyingThisComment ? replyTarget : null
                      }
                      submittingReply={
                        isReplyingThisComment ? submittingReply : false
                      }
                      replyError={isReplyingThisComment ? replyError : null}
                      requireAltText={requireAltText}
                      isEditingComment={isEditingThisComment}
                      editingReplyId={editingReplyIdForComment}
                      savingEdit={
                        isEditingInsideThisComment ? savingCommentEdit : false
                      }
                      editError={
                        isEditingInsideThisComment ? commentEditError : null
                      }
                      onAuthorLinkClick={handleAuthorLinkClick}
                      onSelectTag={handleSelectTag}
                      onSelectMention={handleSelectMention}
                      onOpenReply={handleOpenReply}
                      onToggleLikeComment={handleToggleCommentLike}
                      onToggleLikeReply={handleToggleReplyLike}
                      onReport={handleReportCommentItem}
                      onHideComment={handleHideComment}
                      onRequestDeleteComment={handleRequestDeleteComment}
                      onToggleHiddenReplies={toggleHiddenRepliesForComment}
                      onHideReply={handleHideReply}
                      onUnhideReply={handleUnhideReply}
                      onRequestDeleteReply={handleRequestDeleteReply}
                      onCancelReply={handleCancelReply}
                      onClearReplyError={handleClearReplyError}
                      onReplyDirtyChange={setReplyDirty}
                      onSubmitReply={submitReply}
                      onStartEditComment={handleStartEditComment}
                      onStartEditReply={handleStartEditReply}
                      onClearEditError={handleClearCommentEditError}
                      onEditDirtyChange={setCommentEditDirty}
                      onCancelEdit={handleCancelCommentEdit}
                      onSaveEdit={handleSaveCommentEdit}
                    />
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
                      disabled={loadingMoreComments || switchingCommentSort}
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
                          {hiddenComments.map((cm) => (
                            <CommentItemRow
                              key={cm.id}
                              comment={cm}
                              isHidden
                              isHighlighted={highlightedCommentId === cm.id}
                              currentUserId={currentUser?.id}
                              postAuthorId={post.author.id}
                              isAdmin={isAdmin}
                              canModerateHidden={canModerateHidden}
                              isTogglingHidden={togglingHiddenCommentIds.has(
                                cm.id,
                              )}
                              onAuthorLinkClick={handleAuthorLinkClick}
                              onSelectTag={handleSelectTag}
                              onSelectMention={handleSelectMention}
                              onUnhideComment={handleUnhideComment}
                            />
                          ))}
                        </ul>

                        {!hiddenCommentsLoaded &&
                        (commentPagination.hiddenTopLevelCount ?? 0) >
                          hiddenComments.length ? (
                          <div className="flex justify-center pt-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={loadingHiddenComments}
                              onClick={() => {
                                void handleLoadHiddenComments();
                              }}
                              className="h-8 rounded-full px-4 text-xs font-medium"
                            >
                              {loadingHiddenComments ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>加载中...</span>
                                </>
                              ) : (
                                <span>查看全部已隐藏评论</span>
                              )}
                            </Button>
                          </div>
                        ) : (
                          hiddenPagination.hasMore && (
                            <div className="flex justify-center pt-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={loadingHiddenComments}
                                onClick={() => {
                                  void handleLoadHiddenComments({
                                    append: true,
                                  });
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
                          )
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
      ) : errorKind === 'auth_required' ? (
        /* Logged-out restricted post prompt card */
        <LoggedOutRestrictedCard
          testId="post-logged-out-restricted"
          loginButtonTestId="post-restricted-login-btn"
          dataErrorKind="auth_required"
          title="该动态仅对登录用户可见"
          description={
            error ||
            '作者已开启「对未登录访客隐藏」保护，登录账号后即可查看该动态与评论。'
          }
          onLogin={() =>
            onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.restrictedPost)
          }
          onGoHome={() => guardEditNavigation(onGoFeed)}
        />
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
                await blockUser(blockTarget.userId);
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
            onViewReports={
              onOpenSafetyLists ? () => onOpenSafetyLists('reports') : undefined
            }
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

      {appendThreadDialogOpen && appendToThreadContext && (
        <LazyDialogBoundary
          resetKeys={[
            appendThreadDialogOpen,
            appendToThreadContext.threadRootId,
          ]}
          onClose={() => setAppendThreadDialogOpen(false)}
          title="续写串联弹窗加载失败"
          description="续写编辑器暂时无法加载，请稍后重试。"
        >
          <LazyComposeDialog
            open={appendThreadDialogOpen}
            currentUser={currentUser}
            appendToThread={appendToThreadContext}
            onOpenChange={setAppendThreadDialogOpen}
            onThreadAppended={handleThreadAppended}
            onCreated={() => {
              setAppendThreadDialogOpen(false);
            }}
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
            title={pendingEditDiscard?.title ?? '放弃未保存的修改？'}
            description={
              pendingEditDiscard?.description ??
              '你对这条动态所做的修改尚未保存，离开或退出编辑将丢失当前未保存的内容与待上传配图。'
            }
            cancelLabel={pendingEditDiscard?.cancelLabel ?? '继续编辑'}
            confirmLabel={pendingEditDiscard?.confirmLabel ?? '放弃修改'}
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
