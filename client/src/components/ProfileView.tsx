import * as Tabs from '@radix-ui/react-tabs';
import type { PostLanguageCode } from '@shared/languages';
import {
  formatPinnedQuotaFullMessage,
  formatPinReorderAnnouncement,
  MAX_PINNED_POSTS,
} from '@shared/pinned-posts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  BellRing,
  Bookmark,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  FileText,
  Hash,
  Heart,
  Image as ImageIcon,
  ImageOff,
  ImagePlus,
  List,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Pin,
  QrCode,
  RefreshCw,
  RotateCcw,
  Rss,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ProtectedSummaryText } from '@/components/ContentProtectionPrimitives';
import { FollowActionButton } from '@/components/FollowActionButton';
import { GifAwareImage } from '@/components/GifAwareImage';
import { LazySafetyActionMenu } from '@/components/LazyActionMenu';
import {
  LazyDialogBoundary,
  LazySectionBoundary,
} from '@/components/LazyBoundaries';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import type { MuteTarget } from '@/components/MuteOptionsDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import { PostCard } from '@/components/PostCard';
import type { ReportTarget } from '@/components/ReportDialog';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  computeFollowCountDeltaCorrection,
  computeOptimisticFollowState,
  resolveFollowToggleResponse,
  useFollowToggle,
} from '@/hooks/useFollowToggle';
import { useMenuKeyboard } from '@/hooks/useMenuKeyboard';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  applyOptimisticToggleInList,
  applyPostSyncToList,
  type PostSyncPatch,
  type PostSyncState,
  patchPostInList,
  type ShareSyncState,
  sortProfilePostsWithPinned,
  usePostActions,
} from '@/hooks/usePostActions';
import { useThreadMuteToggle } from '@/hooks/useThreadMuteToggle';
import {
  ApiError,
  api,
  type CommentActivityItem,
  type EndorsedAccountItem,
  type FollowUserItem,
  type ModerationListSourceRef,
  type PollSummary,
  type PostImageItem,
  type PostItem,
  type PublicUserProfile,
  type ReplyActivityItem,
  type ShareChannel,
  type UserProfile,
} from '@/lib/api';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import {
  createUndoUnbookmarkHandler,
  formatRestoreBookmarkToastMessage,
  formatUnbookmarkToastMessage,
} from '@/lib/bookmarkUndo';
import { useDisplayPreferences } from '@/lib/displayPreferences';
import {
  executeUnblockAndRefreshProfile,
  getProfileDmActionState,
} from '@/lib/dm-state';
import {
  dismissEndorsedGuide,
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
  formatUnfollowEndorsedRemovalMessage,
  isEndorsedGuideDismissed,
} from '@/lib/endorsedAccountsEvents';
import {
  FEATURED_TAGS_UPDATED_EVENT,
  type FeaturedTagsUpdatedEventDetail,
} from '@/lib/featuredTagsEvents';
import { getKnownFollowersSummaryParts } from '@/lib/known-followers';
import { getPerfHook } from '@/lib/perfHook';
import {
  buildPostCardAuthorAndSafetyProps,
  type PostCardAuthorAndSafetyCallbacks,
} from '@/lib/postCardActions';
import { resolvePinnedPostIds } from '@/lib/postSync';
import { resolveProfileMediaTile } from '@/lib/profile-media';
import {
  buildProfileActivityLoadKey,
  buildProfileActivitySearchParams,
  hasActiveProfileFilters,
  isSearchableProfileTab,
  reconcileSelectedFeaturedTag,
  toggleSelectedFeaturedTag,
} from '@/lib/profile-search';
import {
  buildModerationListHref,
  buildUserHref,
  buildUserRssHref,
  handleClientNavigation,
} from '@/lib/routes';
import {
  applyThreadMuteStateToPosts,
  emitSafetySync,
  filterPostsExcludingSafetyUser,
  isBulkSafetyImportAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import { invalidateUserHoverCardCache } from '@/lib/userHoverCardCache';
import { cn, formatRelativeTime } from '@/lib/utils';

const ImageCropDialog = React.lazy(() =>
  import('@/components/ImageCropDialog').then((m) => ({
    default: m.ImageCropDialog,
  })),
);

const ImageLightboxDialog = React.lazy(() =>
  import('@/components/ImageLightboxDialog').then((m) => ({
    default: m.ImageLightboxDialog,
  })),
);

const ProfileStarterPacksTab = React.lazy(() =>
  import('@/components/ProfileStarterPacksTab').then((m) => ({
    default: m.ProfileStarterPacksTab,
  })),
);
const ProfileListsTab = React.lazy(() =>
  import('@/components/ProfileListsTab').then((m) => ({
    default: m.ProfileListsTab,
  })),
);

const LazyAddToListDialog = React.lazy(() =>
  import('@/components/AddToListDialog').then((m) => ({
    default: m.AddToListDialog,
  })),
);

const LazyConfirmDialog = React.lazy(() =>
  import('@/components/ConfirmDialog').then((m) => ({
    default: m.ConfirmDialog,
  })),
);

const LazyFeaturedTagsManager = React.lazy(() =>
  import('@/components/FeaturedTagsManager').then((m) => ({
    default: m.FeaturedTagsManager,
  })),
);

const LazyEndorsedAccountsManager = React.lazy(() =>
  import('@/components/EndorsedAccountsManager').then((m) => ({
    default: m.EndorsedAccountsManager,
  })),
);

const LazyMuteOptionsDialog = React.lazy(() =>
  import('@/components/MuteOptionsDialog').then((m) => ({
    default: m.MuteOptionsDialog,
  })),
);

const LazyReportDialog = React.lazy(() =>
  import('@/components/ReportDialog').then((m) => ({
    default: m.ReportDialog,
  })),
);

const LazyProfileQrShareDialog = React.lazy(() =>
  import('@/components/ProfileQrShareDialog').then((m) => ({
    default: m.ProfileQrShareDialog,
  })),
);

interface ProfileSelfActionsMenuProps {
  includeFollowRequests: boolean;
  onShareProfile?: () => void;
  onOpenFeaturedTags: () => void;
  onOpenEndorsedAccounts: () => void;
  onOpenFollowRequests?: () => void;
  onOpenSafetyLists?: () => void;
  onOpenDataExport?: () => void;
  onCopyRss?: () => void;
  rssHref?: string;
}

const ProfileSelfActionsMenu = React.memo(function ProfileSelfActionsMenu({
  includeFollowRequests,
  onShareProfile,
  onOpenFeaturedTags,
  onOpenEndorsedAccounts,
  onOpenFollowRequests,
  onOpenSafetyLists,
  onOpenDataExport,
  onCopyRss,
  rssHref,
}: ProfileSelfActionsMenuProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);

  const closeMenu = React.useCallback(() => {
    setOpen(false);
  }, []);

  const { handleMenuKeyDown } = useMenuKeyboard({
    open,
    onClose: closeMenu,
    containerRef,
    menuRef,
    triggerRef,
  });

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        data-testid="profile-more-actions-btn"
        aria-label="更多设置"
        title="更多设置"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="relative z-[1] inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          data-testid="profile-more-actions-menu"
          aria-label="更多设置"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 top-full z-40 mt-1.5 w-44 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl"
        >
          {onShareProfile && (
            <button
              type="button"
              role="menuitem"
              data-testid="profile-more-share-qr-btn"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onShareProfile();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0 text-accent-text" />
              <span>分享主页二维码</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            data-testid="profile-more-featured-tags-btn"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onOpenFeaturedTags();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Hash className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            <span>管理精选话题</span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="profile-more-endorsed-accounts-btn"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onOpenEndorsedAccounts();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            <span>管理推荐账号</span>
          </button>

          {includeFollowRequests && (
            <button
              type="button"
              role="menuitem"
              data-testid="profile-follow-requests-btn"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onOpenFollowRequests?.();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
              <span>关注审批</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            data-testid="profile-safety-lists-btn"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onOpenSafetyLists?.();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Shield className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span>隐私与屏蔽</span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="profile-data-export-btn"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onOpenDataExport?.();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Download className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <span>数据导出</span>
          </button>

          {onCopyRss && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                role="menuitem"
                data-testid="profile-rss-copy-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  onCopyRss();
                }}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 pl-3 pr-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
              >
                <Rss className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span className="truncate">复制 RSS 链接</span>
              </button>
              {rssHref && (
                <a
                  href={rssHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  data-testid="profile-rss-link"
                  aria-label="在新标签页打开 RSS"
                  title="在新标签页打开 RSS"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  className="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-xl text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      document.body.removeChild(textarea);
      return false;
    }
  }
  return false;
}

type ActivityTab =
  | 'posts'
  | 'media'
  | 'likes'
  | 'bookmarks'
  | 'comments'
  | 'replies'
  | 'starter-packs'
  | 'lists';

type ApiActivityTab = Exclude<ActivityTab, 'starter-packs' | 'lists'>;

const PROFILE_ACTIVITY_PAGE_SIZE = 24;

export function buildProfileNextPageHref(params: {
  userId: string | null | undefined;
  isPrivate?: boolean;
  activeTab: ActivityTab;
  loadedTab: ActivityTab;
  isFilteringActive: boolean;
  hasMore: boolean;
  baseOffset: number;
  loadedCount: number;
}): string | null {
  const {
    userId,
    isPrivate,
    activeTab,
    loadedTab,
    isFilteringActive,
    hasMore,
    baseOffset,
    loadedCount,
  } = params;
  if (
    !userId ||
    isPrivate ||
    activeTab !== 'posts' ||
    loadedTab !== 'posts' ||
    isFilteringActive ||
    !hasMore
  ) {
    return null;
  }
  const nextPage = Math.max(
    2,
    Math.floor((baseOffset + loadedCount) / PROFILE_ACTIVITY_PAGE_SIZE) + 1,
  );
  return buildUserHref(userId, nextPage);
}

interface ActivityPaginationState {
  loadedCount: number;
  total: number;
  hasMore: boolean;
  loadingMore: boolean;
  error: string | null;
  onLoadMore: () => void;
  nextPageHref?: string | null;
}

function ActivityLoadMoreFooter({
  pagination,
}: {
  pagination: ActivityPaginationState;
}) {
  return (
    <LoadMoreFooter
      loadedCount={pagination.loadedCount}
      total={pagination.total}
      hasMore={pagination.hasMore}
      loadingMore={pagination.loadingMore}
      error={pagination.error}
      onLoadMore={pagination.onLoadMore}
      nextPageHref={pagination.nextPageHref}
    />
  );
}

interface ProfilePostListTabProps extends PostCardAuthorAndSafetyCallbacks {
  value: 'posts' | 'likes' | 'bookmarks';
  emptyText: string;
  emptyAction?: React.ReactNode;
  posts: PostItem[];
  currentUserId: string | null;
  preferredLanguages?: readonly PostLanguageCode[];
  onOpen: (postId: string) => void;
  onToggleLike: (postId: string, e: React.MouseEvent) => void;
  onToggleBookmark: (postId: string, e: React.MouseEvent) => void;
  onManageBookmarkCollections?: (post: PostItem, e: React.MouseEvent) => void;
  onToggleRepost: (
    postId: string,
    currentlyReposted: boolean,
    e?: React.MouseEvent,
  ) => void;
  onQuotePost?: (post: PostItem) => void;
  onDetachQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRestoreQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onShareViaDm: (post: PostItem) => void;
  onPostShared: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onRequireAuth: RequireAuthHandler;
  onToast?: ShowToastFn;
  onOpenAuthor: (userId: string) => void;
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
  pagination: ActivityPaginationState;
  profileUserId?: string;
  currentUserPinnedCount?: number;
  pinnedPostIds?: string[];
  movingPinAction?: { postId: string; direction: 'up' | 'down' } | null;
  pinReorderAnnouncement?: string;
  onMovePinnedPost?: (postId: string, direction: 'up' | 'down') => void;
}

const ProfilePostListTab = React.memo(function ProfilePostListTab({
  value,
  emptyText,
  emptyAction,
  posts,
  currentUserId,
  preferredLanguages,
  onOpen,
  onToggleLike,
  onToggleBookmark,
  onManageBookmarkCollections,
  onToggleRepost,
  onAddAuthorToList,
  onToggleMuteThread,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeleteAndRedraftPost,
  onDeletePost,
  onTogglePin,
  onViewHistory,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onPollUpdated,
  onRequireAuth,
  onToast,
  onOpenAuthor,
  onSelectTag,
  pagination,
  profileUserId,
  currentUserPinnedCount,
  pinnedPostIds,
  movingPinAction = null,
  pinReorderAnnouncement = '',
  onMovePinnedPost,
}: ProfilePostListTabProps) {
  const [pinnedExpanded, setPinnedExpanded] = React.useState(false);

  React.useEffect(() => {
    void profileUserId;
    setPinnedExpanded(false);
  }, [profileUserId]);

  const { pinnedPosts, regularPosts } = React.useMemo(() => {
    if (value !== 'posts') {
      return { pinnedPosts: [] as PostItem[], regularPosts: posts };
    }
    const pinned: PostItem[] = [];
    const regular: PostItem[] = [];
    for (const post of posts) {
      if (post.isPinned) {
        pinned.push(post);
      } else {
        regular.push(post);
      }
    }
    return { pinnedPosts: pinned, regularPosts: regular };
  }, [posts, value]);

  React.useEffect(() => {
    if (pinnedPosts.length <= 1 && pinnedExpanded) {
      setPinnedExpanded(false);
    }
  }, [pinnedExpanded, pinnedPosts.length]);

  const handleMovePinnedPostInline = React.useCallback(
    (postId: string, direction: 'up' | 'down') => {
      if (!onMovePinnedPost) return;
      if (!pinnedExpanded && pinnedPosts.length > 1) {
        setPinnedExpanded(true);
      }
      onMovePinnedPost(postId, direction);
    },
    [onMovePinnedPost, pinnedExpanded, pinnedPosts.length],
  );

  const authorAndSafetyProps = React.useMemo(
    () =>
      buildPostCardAuthorAndSafetyProps({
        onAddAuthorToList,
        onToggleMuteThread,
        onMuteAuthor,
        onBlockAuthor,
        onReportPost,
        onEditPost,
        onDeleteAndRedraftPost,
        onDeletePost,
        onTogglePin,
        onViewHistory,
      }),
    [
      onAddAuthorToList,
      onToggleMuteThread,
      onMuteAuthor,
      onBlockAuthor,
      onReportPost,
      onEditPost,
      onDeleteAndRedraftPost,
      onDeletePost,
      onTogglePin,
      onViewHistory,
    ],
  );

  const effectivePinnedOrder = React.useMemo(() => {
    if (pinnedPostIds && pinnedPostIds.length > 0) {
      return pinnedPostIds;
    }
    return pinnedPosts.map((item) => item.id);
  }, [pinnedPostIds, pinnedPosts]);

  const renderPostCard = (post: PostItem) => {
    const pinnedPosition =
      value === 'posts' && post.isPinned
        ? effectivePinnedOrder.indexOf(post.id)
        : -1;
    const pinnedTotal =
      value === 'posts' && post.isPinned
        ? effectivePinnedOrder.length
        : undefined;
    const movingPinnedDirection =
      movingPinAction && movingPinAction.postId === post.id
        ? movingPinAction.direction
        : null;

    return (
      <PostCard
        key={post.id}
        post={post}
        currentUserId={currentUserId}
        preferredLanguages={preferredLanguages}
        currentUserPinnedCount={currentUserPinnedCount}
        onOpen={onOpen}
        onToggleLike={onToggleLike}
        onToggleBookmark={onToggleBookmark}
        onManageBookmarkCollections={
          currentUserId && (value === 'bookmarks' || post.bookmarkedByMe)
            ? onManageBookmarkCollections
            : undefined
        }
        onToggleRepost={onToggleRepost}
        onQuotePost={onQuotePost}
        onDetachQuote={onDetachQuote}
        onRestoreQuote={onRestoreQuote}
        onShareViaDm={onShareViaDm}
        onPostShared={onPostShared}
        onPollUpdated={onPollUpdated}
        onRequireAuth={onRequireAuth}
        onToast={onToast}
        onOpenAuthor={onOpenAuthor}
        onSelectTag={onSelectTag}
        pinnedPosition={pinnedPosition >= 0 ? pinnedPosition : undefined}
        pinnedCount={pinnedTotal}
        movingPinnedDirection={movingPinnedDirection}
        onMovePinnedPost={
          pinnedPosition >= 0 && onMovePinnedPost
            ? handleMovePinnedPostInline
            : undefined
        }
        {...authorAndSafetyProps}
      />
    );
  };

  const hasPinnedSection = value === 'posts' && pinnedPosts.length > 0;
  const visiblePinnedPosts =
    pinnedExpanded || pinnedPosts.length <= 1
      ? pinnedPosts
      : pinnedPosts.slice(0, 1);
  const collapsedPinnedCount = Math.max(0, pinnedPosts.length - 1);

  return (
    <Tabs.Content value={value}>
      {value === 'posts' && (
        <div
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="pinned-reorder-live-region"
        >
          {pinReorderAnnouncement}
        </div>
      )}
      {posts.length === 0 ? (
        <div
          data-testid={`profile-${value}-empty`}
          className="rounded-3xl border border-dashed border-line-strong bg-surface/70 px-6 py-14 text-center text-sm text-ink-muted"
        >
          <p>{emptyText}</p>
          {emptyAction && <div className="mt-3">{emptyAction}</div>}
        </div>
      ) : hasPinnedSection ? (
        <div className="space-y-4">
          <section
            aria-labelledby="profile-pinned-section-heading"
            data-testid="profile-pinned-section"
            className="space-y-3"
          >
            <h3
              id="profile-pinned-section-heading"
              tabIndex={-1}
              data-testid="profile-pinned-section-heading"
              className="flex items-center gap-1.5 px-1 text-xs font-semibold text-ink-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 rounded-md"
            >
              <Pin className="h-3.5 w-3.5 shrink-0 text-accent-text" />
              <span>
                置顶动态（{pinnedPosts.length}/{MAX_PINNED_POSTS}）
              </span>
            </h3>
            <div className="space-y-3">
              {visiblePinnedPosts.map(renderPostCard)}
            </div>
            {pinnedPosts.length > 1 && (
              <button
                type="button"
                data-testid="profile-pinned-toggle"
                aria-expanded={pinnedExpanded}
                onClick={() => setPinnedExpanded((prev) => !prev)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-line-subtle bg-surface-subtle/70 px-4 py-2.5 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
              >
                {pinnedExpanded ? (
                  <>
                    <ChevronUp className="h-4 w-4 shrink-0" />
                    <span>收起其余 {collapsedPinnedCount} 条置顶动态</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4 shrink-0" />
                    <span>展开其余 {collapsedPinnedCount} 条置顶动态</span>
                  </>
                )}
              </button>
            )}
          </section>

          {regularPosts.length > 0 && (
            <section
              aria-labelledby="profile-latest-section-heading"
              data-testid="profile-latest-section"
              className="space-y-4"
            >
              <div
                data-testid="profile-latest-divider"
                className="flex items-center gap-3 pt-1"
              >
                <div className="h-px flex-1 bg-line-subtle" />
                <h3
                  id="profile-latest-section-heading"
                  className="text-xs font-semibold text-ink-muted"
                >
                  最新动态
                </h3>
                <div className="h-px flex-1 bg-line-subtle" />
              </div>
              <div className="space-y-4">
                {regularPosts.map(renderPostCard)}
              </div>
            </section>
          )}

          <ActivityLoadMoreFooter pagination={pagination} />
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map(renderPostCard)}
          <ActivityLoadMoreFooter pagination={pagination} />
        </div>
      )}
    </Tabs.Content>
  );
});

interface ProfileMediaGridTabProps {
  userId: string;
  currentUser?: UserProfile | null;
  posts: PostItem[];
  emptyText?: string;
  emptyAction?: React.ReactNode;
  onOpenPost: (postId: string) => void;
  pagination: ActivityPaginationState;
}

const ProfileMediaGridTab = React.memo(function ProfileMediaGridTab({
  userId,
  currentUser,
  posts,
  emptyText = '还没有发布过含图动态',
  emptyAction,
  onOpenPost,
  pagination,
}: ProfileMediaGridTabProps) {
  const { mediaDisplayMode, alwaysExpandCw } =
    useDisplayPreferences(currentUser);
  const [revealedPostIds, setRevealedPostIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [failedPostIds, setFailedPostIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [lightboxTarget, setLightboxTarget] = React.useState<{
    images: PostImageItem[];
    fallbackAlt: string;
  } | null>(null);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    void userId;
    setRevealedPostIds(new Set());
    setFailedPostIds(new Set());
    setLightboxTarget(null);
  }, [userId]);

  React.useEffect(() => {
    void mediaDisplayMode;
    void alwaysExpandCw;
    setRevealedPostIds(new Set());
  }, [mediaDisplayMode, alwaysExpandCw]);

  const markFailed = React.useCallback((postId: string) => {
    setFailedPostIds((prev) => {
      if (prev.has(postId)) return prev;
      const next = new Set(prev);
      next.add(postId);
      return next;
    });
  }, []);

  const revealPost = React.useCallback((postId: string) => {
    setRevealedPostIds((prev) => {
      if (prev.has(postId)) return prev;
      const next = new Set(prev);
      next.add(postId);
      return next;
    });
  }, []);

  return (
    <Tabs.Content value="media">
      {posts.length === 0 ? (
        <div
          data-testid="profile-media-empty"
          className="rounded-3xl border border-dashed border-line-strong bg-surface/70 px-6 py-14 text-center text-sm text-ink-muted"
        >
          <p>{emptyText}</p>
          {emptyAction && <div className="mt-3">{emptyAction}</div>}
        </div>
      ) : (
        <div className="space-y-4">
          <div
            data-testid="profile-media-grid"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
          >
            {posts.map((post) => {
              const tile = resolveProfileMediaTile(post, {
                mediaDisplayMode,
                alwaysExpandCw,
              });
              const coverImage = tile.coverImage;
              const isRevealed = revealedPostIds.has(post.id);
              const isBlurred = tile.isProtected && !isRevealed;
              const hasFailed = failedPostIds.has(post.id);

              return (
                <div
                  key={post.id}
                  data-testid="profile-media-tile"
                  data-post-id={post.id}
                  data-sensitive-blurred={isBlurred ? 'true' : 'false'}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-line-subtle bg-surface-muted transition hover:border-accent/50 hover:shadow-sm"
                >
                  {!coverImage || hasFailed ? (
                    <div
                      data-testid="profile-media-fallback"
                      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-subtle p-4 text-center text-ink-muted"
                    >
                      <ImageOff
                        className="h-7 w-7 opacity-70"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium">图片加载失败</span>
                      <button
                        type="button"
                        data-testid="profile-media-open-post-btn"
                        onClick={() => onOpenPost(post.id)}
                        className="mt-1 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-medium text-ink-secondary transition hover:border-accent/50 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        查看原帖
                      </button>
                    </div>
                  ) : isBlurred ? (
                    <>
                      <GifAwareImage
                        src={coverImage.url}
                        alt={
                          post.isSensitive
                            ? '敏感内容配图（已模糊）'
                            : post.contentWarning?.trim() && !alwaysExpandCw
                              ? '内容警告配图（已模糊）'
                              : '已按偏好隐藏的配图（已模糊）'
                        }
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        isBlurred
                        blurClassName="scale-110 blur-xl"
                        onError={() => markFailed(post.id)}
                        className="h-full w-full object-cover transition-all duration-300"
                      />
                      <div
                        data-testid="profile-media-sensitive-overlay"
                        className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 p-3 text-center backdrop-blur-md"
                      >
                        <EyeOff
                          className="h-6 w-6 text-white/95"
                          aria-hidden="true"
                        />
                        <span className="line-clamp-2 max-w-full text-xs font-semibold text-white">
                          {tile.warningLabel}
                        </span>
                        <button
                          type="button"
                          data-testid="profile-media-reveal-btn"
                          onClick={() => revealPost(post.id)}
                          className="rounded-full border border-white/30 bg-white/20 px-3.5 py-1 text-xs font-medium text-white transition hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 active:scale-95"
                        >
                          点击显示
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid="profile-media-thumb-btn"
                        aria-label={`预览图片：${coverImage.alt || tile.fallbackAlt}`}
                        onClick={(e) => {
                          returnFocusRef.current = e.currentTarget;
                          setLightboxTarget({
                            images: tile.images,
                            fallbackAlt: tile.fallbackAlt,
                          });
                        }}
                        className="relative block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                      >
                        <GifAwareImage
                          src={coverImage.url}
                          alt={coverImage.alt || tile.fallbackAlt}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          showGifBadge
                          gifBadgeTestId="profile-media-gif-badge"
                          gifBadgeClassName="left-2.5 top-2.5 px-1.5 py-0.5 text-[11px]"
                          onError={() => markFailed(post.id)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </button>

                      {tile.multiImageBadge && (
                        <span
                          data-testid="profile-media-count-badge"
                          className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-sm"
                        >
                          {tile.multiImageBadge}
                        </span>
                      )}

                      <button
                        type="button"
                        data-testid="profile-media-open-post-btn"
                        onClick={() => onOpenPost(post.id)}
                        className="absolute bottom-2.5 right-2.5 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm transition-all duration-200 hover:bg-accent focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                      >
                        查看原帖
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <ActivityLoadMoreFooter pagination={pagination} />
        </div>
      )}

      {lightboxTarget && (
        <LazyDialogBoundary
          resetKeys={[lightboxTarget.fallbackAlt, lightboxTarget.images.length]}
          onClose={() => setLightboxTarget(null)}
        >
          <ImageLightboxDialog
            open={Boolean(lightboxTarget)}
            onOpenChange={(open) => {
              if (!open) setLightboxTarget(null);
            }}
            images={lightboxTarget.images}
            initialIndex={0}
            fallbackAlt={lightboxTarget.fallbackAlt}
            returnFocusRef={returnFocusRef}
          />
        </LazyDialogBoundary>
      )}
    </Tabs.Content>
  );
});

interface KeyboardActivatableActivityItemProps {
  onActivate: () => void;
  children: React.ReactNode;
}

function KeyboardActivatableActivityItem({
  onActivate,
  children,
}: KeyboardActivatableActivityItemProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: Interactive item card in profile activity list
    <li
      tabIndex={0}
      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: List item supports keyboard activation
      role="button"
      onClick={onActivate}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === 'Enter' || e.key === ' ')
        ) {
          e.preventDefault();
          onActivate();
        }
      }}
      className="cursor-pointer rounded-2xl border border-line-subtle bg-surface p-4 shadow-sm transition hover:border-info-border hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
    >
      {children}
    </li>
  );
}

interface ProfileViewProps extends PostCardAuthorAndSafetyCallbacks {
  hidden?: boolean;
  userId: string;
  currentUser: UserProfile | null;
  refreshKey?: number;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  onRequireAuth: RequireAuthHandler;
  onOpenEditProfile: () => void;
  onOpenSafetyLists?: (tab?: SafetyListsTab) => void;
  onOpenAccountSecurity?: (tab?: 'sessions' | 'email' | 'lifecycle') => void;
  onOpenDataExport?: () => void;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
  onStartMessage: (peerId: string) => void;
  onQuotePost?: (post: PostItem) => void;
  onDetachQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onRestoreQuote?: (
    quotedPostId: string,
    quotingPostId: string,
  ) => Promise<void> | void;
  onShareViaDm: (post: PostItem) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
  onLikeChanged?: (postId: string, liked: boolean, likesCount: number) => void;
  onBookmarkChanged?: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onManageBookmarkCollections?: (post: PostItem, e: React.MouseEvent) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onPinChanged?: (
    postId: string,
    pinned: boolean,
    authorId: string,
    pinnedPostIds?: string[],
  ) => void;
  onCurrentUserUpdated: (user: UserProfile) => void;
  onUserListsChanged?: () => void;
  onOpenStarterPack?: (packId: string) => void;
  onOpenCuratedList?: (listId: string) => void;
  onManageOwnLists?: () => void;
  onOpenModerationList?: (listId: string) => void;
  onProfileLoaded?: (
    profile: PublicUserProfile | null,
    error: string | null,
  ) => void;
}

const MAX_PRIVATE_NOTE_LENGTH = 500;

interface ProfilePrivateNoteEditorProps {
  profileId: string;
  userId: string;
  savedNote: string;
  onSavedNote: (profileId: string, nextNote: string) => void;
  onToast?: ShowToastFn;
}

const ProfilePrivateNoteEditor = React.memo(function ProfilePrivateNoteEditor({
  profileId,
  userId,
  savedNote,
  onSavedNote,
  onToast,
}: ProfilePrivateNoteEditorProps) {
  const [noteEditing, setNoteEditing] = React.useState(false);
  const [noteDraft, setNoteDraft] = React.useState(savedNote);
  const [noteSaving, setNoteSaving] = React.useState(false);
  const [noteError, setNoteError] = React.useState<string | null>(null);
  const [confirmClearNoteOpen, setConfirmClearNoteOpen] = React.useState(false);

  const isMountedRef = React.useRef(true);
  const activeProfileIdRef = React.useRef(profileId);
  activeProfileIdRef.current = profileId;
  const activeUserIdRef = React.useRef(userId);
  activeUserIdRef.current = userId;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    void profileId;
    void userId;
    setNoteEditing(false);
    setNoteDraft(savedNote);
    setNoteError(null);
    setNoteSaving(false);
    setConfirmClearNoteOpen(false);
  }, [profileId, savedNote, userId]);

  const handleSavePrivateNote = React.useCallback(
    async (nextRawNote: string): Promise<boolean> => {
      if (noteSaving) {
        return false;
      }
      const normalized = nextRawNote.trim();
      if (Array.from(normalized).length > MAX_PRIVATE_NOTE_LENGTH) {
        setNoteError(`私密备注最多 ${MAX_PRIVATE_NOTE_LENGTH} 字`);
        return false;
      }
      const targetProfileId = profileId;
      const targetUserId = userId;
      const isStillActiveProfile = () =>
        isMountedRef.current &&
        activeProfileIdRef.current === targetProfileId &&
        activeUserIdRef.current === targetUserId;

      setNoteSaving(true);
      setNoteError(null);
      try {
        const res = await api.updateUserPrivateNote(
          targetProfileId,
          normalized,
        );
        invalidateUserHoverCardCache(targetProfileId);
        if (!isStillActiveProfile()) {
          return false;
        }
        onSavedNote(targetProfileId, res.privateNote);
        setNoteDraft(res.privateNote);
        setNoteEditing(false);
        onToast?.(
          res.privateNote ? '私密备注已保存' : '私密备注已清空',
          'success',
        );
        return true;
      } catch (err) {
        if (!isStillActiveProfile()) {
          return false;
        }
        const msg =
          err instanceof ApiError
            ? err.message
            : '保存私密备注失败，请稍后重试';
        setNoteError(msg);
        onToast?.(msg, 'error');
        return false;
      } finally {
        if (isStillActiveProfile()) {
          setNoteSaving(false);
        }
      }
    },
    [noteSaving, onSavedNote, onToast, profileId, userId],
  );

  const trimmedCount = Array.from(noteDraft.trim()).length;
  const isOverLimit = trimmedCount > MAX_PRIVATE_NOTE_LENGTH;

  if (!noteEditing && !savedNote) {
    return (
      <div data-testid="profile-private-note-section" className="mt-2.5">
        <button
          type="button"
          data-testid="profile-private-note-add-btn"
          onClick={() => {
            setNoteDraft('');
            setNoteError(null);
            setNoteEditing(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-ink-muted transition hover:bg-surface-subtle hover:text-accent-text"
        >
          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>添加私密备注</span>
          <span className="text-[11px] font-normal text-ink-muted/80">
            （仅自己可见）
          </span>
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        data-testid="profile-private-note-section"
        className="mt-3.5 rounded-xl border border-line-subtle bg-surface-subtle/60 px-3.5 py-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <Lock
              className="h-3.5 w-3.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <span>私密备注</span>
            <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] font-normal text-ink-muted">
              仅自己可见
            </span>
          </div>
          {!noteEditing && savedNote ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="profile-private-note-edit-btn"
                disabled={noteSaving}
                onClick={() => {
                  setNoteDraft(savedNote);
                  setNoteError(null);
                  setNoteEditing(true);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-ink-secondary transition hover:bg-surface hover:text-accent-text disabled:opacity-50"
              >
                <Edit3 className="h-3 w-3" />
                编辑
              </button>
              <button
                type="button"
                data-testid="profile-private-note-clear-btn"
                disabled={noteSaving}
                onClick={() => {
                  setNoteError(null);
                  setConfirmClearNoteOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-ink-muted transition hover:bg-surface hover:text-danger-fg disabled:opacity-50"
              >
                {noteSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                清空
              </button>
            </div>
          ) : !noteEditing ? (
            <button
              type="button"
              data-testid="profile-private-note-add-btn"
              onClick={() => {
                setNoteDraft('');
                setNoteError(null);
                setNoteEditing(true);
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-accent-text transition hover:bg-accent-soft/70"
            >
              <Edit3 className="h-3 w-3" />
              添加备注
            </button>
          ) : null}
        </div>

        {!noteEditing ? (
          savedNote ? (
            <p
              data-testid="profile-private-note-text"
              className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-primary"
            >
              {savedNote}
            </p>
          ) : (
            <p className="mt-1 text-xs text-ink-muted">
              记录关于 TA 的备忘（例如认识来源或关注原因），仅你本人可见。
            </p>
          )
        ) : (
          <div className="mt-2 space-y-2">
            <textarea
              data-testid="profile-private-note-input"
              value={noteDraft}
              onChange={(e) => {
                setNoteDraft(e.target.value);
                if (noteError) setNoteError(null);
              }}
              rows={3}
              placeholder="输入仅自己可见的私密备注（最多 500 字）..."
              disabled={noteSaving}
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
            />
            {noteError && (
              <p
                data-testid="profile-private-note-error"
                className="text-xs text-danger-fg"
              >
                {noteError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                data-testid="profile-private-note-counter"
                className={cn(
                  'text-[11px] tabular-nums',
                  isOverLimit
                    ? 'font-semibold text-danger-fg'
                    : 'text-ink-muted',
                )}
              >
                {trimmedCount}/{MAX_PRIVATE_NOTE_LENGTH}
              </span>
              <div className="flex items-center gap-1.5">
                {savedNote && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="profile-private-note-edit-clear-btn"
                    disabled={noteSaving}
                    onClick={() => {
                      setNoteError(null);
                      setConfirmClearNoteOpen(true);
                    }}
                    className="h-7 px-2.5 text-xs text-ink-muted hover:text-danger-fg"
                  >
                    清空
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={noteSaving}
                  onClick={() => {
                    setNoteDraft(savedNote);
                    setNoteError(null);
                    setNoteEditing(false);
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  取消
                </Button>
                <Button
                  type="button"
                  size="sm"
                  data-testid="profile-private-note-save-btn"
                  disabled={noteSaving || isOverLimit}
                  onClick={() => {
                    void handleSavePrivateNote(noteDraft);
                  }}
                  className="h-7 gap-1 px-3 text-xs"
                >
                  {noteSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                  保存
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {confirmClearNoteOpen && (
        <LazyDialogBoundary
          resetKeys={[confirmClearNoteOpen]}
          onClose={() => {
            if (!noteSaving) {
              setConfirmClearNoteOpen(false);
            }
          }}
        >
          <LazyConfirmDialog
            open={confirmClearNoteOpen}
            onOpenChange={(open) => {
              if (!open && noteSaving) return;
              setConfirmClearNoteOpen(open);
            }}
            title="确认清空私密备注？"
            description="清空后将永久删除你为该用户记录的私密备注，且无法恢复。"
            confirmLabel="确认清空"
            variant="destructive"
            loading={noteSaving}
            error={noteError}
            testId="profile-private-note-clear-confirm-dialog"
            onConfirm={async () => {
              const cleared = await handleSavePrivateNote('');
              if (cleared) {
                setConfirmClearNoteOpen(false);
              }
            }}
          />
        </LazyDialogBoundary>
      )}
    </>
  );
});

interface ProfileSearchInputProps {
  userId: string;
  resetNonce: number;
  profileNickname: string;
  effectiveTab: ActivityTab;
  onEnsureSearchableTab: () => void;
  onDebouncedQueryChange: (query: string) => void;
}

const ProfileSearchInput = React.memo(function ProfileSearchInput({
  userId,
  resetNonce,
  profileNickname,
  effectiveTab,
  onEnsureSearchableTab,
  onDebouncedQueryChange,
}: ProfileSearchInputProps) {
  const [searchInput, setSearchInput] = React.useState('');
  const timerRef = React.useRef<number | null>(null);

  const clearPendingTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    void userId;
    void resetNonce;
    clearPendingTimer();
    setSearchInput('');
  }, [clearPendingTimer, resetNonce, userId]);

  React.useEffect(() => {
    return () => {
      clearPendingTimer();
    };
  }, [clearPendingTimer]);

  const scheduleDebouncedQuery = React.useCallback(
    (nextVal: string) => {
      clearPendingTimer();
      const trimmed = nextVal.trim();
      if (!trimmed) {
        onDebouncedQueryChange('');
        return;
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        onDebouncedQueryChange(trimmed);
      }, 300);
    },
    [clearPendingTimer, onDebouncedQueryChange],
  );

  return (
    <div className="relative flex-1">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
      <input
        type="text"
        data-testid="profile-search-input"
        value={searchInput}
        onChange={(e) => {
          const nextVal = e.target.value;
          setSearchInput(nextVal);
          scheduleDebouncedQuery(nextVal);
          if (nextVal.trim() && !isSearchableProfileTab(effectiveTab)) {
            onEnsureSearchableTab();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            clearPendingTimer();
            const trimmed = searchInput.trim();
            onDebouncedQueryChange(trimmed);
            if (trimmed && !isSearchableProfileTab(effectiveTab)) {
              onEnsureSearchableTab();
            }
          }
        }}
        placeholder={`在 ${profileNickname} 的发帖与媒体中搜索关键词或 #话题...`}
        aria-label={`在 ${profileNickname} 的主页内搜索`}
        className="h-9 w-full rounded-xl border border-line-subtle bg-surface-subtle pl-9 pr-8 text-xs text-ink-primary placeholder:text-ink-muted transition focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/20"
      />
      {searchInput && (
        <button
          type="button"
          data-testid="profile-search-clear-input-btn"
          aria-label="清空搜索词"
          onClick={() => {
            clearPendingTimer();
            setSearchInput('');
            onDebouncedQueryChange('');
          }}
          className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
});

interface ProfileModerationBannerProps {
  kind: 'block' | 'mute';
  variant: 'danger' | 'warning';
  modLists: ModerationListSourceRef[];
  isDirectlyActive?: boolean;
  muteNotifications?: boolean;
  safetyBusy: boolean;
  onOpenModerationList?: (listId: string) => void;
  onRelease: () => void;
}

const ProfileModerationBanner = React.memo(function ProfileModerationBanner({
  kind,
  variant,
  modLists,
  isDirectlyActive,
  muteNotifications,
  safetyBusy,
  onOpenModerationList,
  onRelease,
}: ProfileModerationBannerProps) {
  const hasModLists = modLists.length > 0;
  const isDirectly = isDirectlyActive ?? !hasModLists;

  const renderModerationListLinks = () =>
    modLists.map((list) => (
      <a
        key={list.id}
        href={buildModerationListHref(list.id)}
        data-testid={`profile-modlist-${kind}-link-${list.id}`}
        onClick={(e) => {
          if (onOpenModerationList) {
            handleClientNavigation(e, () => onOpenModerationList(list.id));
          }
        }}
        className="inline-flex items-center gap-0.5 font-semibold underline decoration-current/60 underline-offset-2 hover:opacity-80"
      >
        <span>「{list.name}」</span>
        <ExternalLink className="h-3 w-3 shrink-0" />
      </a>
    ));

  const manageLinkToneClassName =
    variant === 'danger'
      ? 'border-danger-border text-danger-fg hover:bg-danger-bg'
      : 'border-warning-border text-warning-fg hover:bg-warning-bg';

  const releaseTestId =
    kind === 'block' ? 'profile-unblock-btn' : 'profile-unmute-btn';
  const releaseLabel =
    kind === 'block'
      ? hasModLists
        ? '解除个人拉黑'
        : '解除拉黑'
      : hasModLists
        ? '取消个人屏蔽'
        : '取消屏蔽';

  return (
    <Banner
      variant={variant}
      data-testid={
        hasModLists
          ? `profile-modlist-${kind}-banner`
          : `profile-direct-${kind}-banner`
      }
      className="mt-4 flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {isDirectly && !hasModLists && (
          <span>
            {kind === 'block' ? (
              '你已拉黑该用户，已解除关注并阻断私信与评论互动。'
            ) : (
              <>
                你已屏蔽该用户
                {muteNotifications ? '（已静音通知）' : ''}
                ，首页动态流将隐藏其内容。
              </>
            )}
          </span>
        )}
        {!isDirectly && hasModLists && (
          <>
            <span>
              {kind === 'block'
                ? '该用户已被你订阅的治理名单拉黑，已阻断关注、私信与评论互动：'
                : '该用户已被你订阅的治理名单静音，首页动态流将隐藏其内容：'}
            </span>
            {renderModerationListLinks()}
          </>
        )}
        {isDirectly && hasModLists && (
          <>
            <span>
              {kind === 'block' ? (
                '你已个人拉黑该用户，且该用户同时位于已订阅的治理名单'
              ) : (
                <>
                  你已个人屏蔽该用户
                  {muteNotifications ? '（已静音通知）' : ''}
                  ，且该用户同时位于已订阅的静音治理名单
                </>
              )}
            </span>
            {renderModerationListLinks()}
            <span>中。</span>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {hasModLists && (
          <a
            href={buildModerationListHref(modLists[0].id)}
            data-testid={`profile-modlist-${kind}-manage-btn`}
            onClick={(e) => {
              if (onOpenModerationList) {
                handleClientNavigation(e, () =>
                  onOpenModerationList(modLists[0].id),
                );
              }
            }}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-full border bg-surface px-2.5 text-xs font-medium transition',
              manageLinkToneClassName,
            )}
          >
            查看治理名单
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
        {isDirectly && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={safetyBusy}
            data-testid={releaseTestId}
            onClick={onRelease}
            className="h-7 gap-1 px-2.5 text-xs"
          >
            {safetyBusy && <Loader2 className="h-3 w-3 animate-spin" />}
            {releaseLabel}
          </Button>
        )}
      </div>
    </Banner>
  );
});

function applyBlockedProfileState(
  prev: PublicUserProfile,
  counts?: { followersCount: number; followingCount: number },
): PublicUserProfile {
  return {
    ...prev,
    isBlockedByMe: true,
    isDirectlyBlockedByMe: true,
    isFollowing: false,
    postsCount: 0,
    mediaCount: 0,
    likesCount: 0,
    commentsCount: 0,
    repliesCount: 0,
    featuredTags: [],
    endorsedAccounts: [],
    endorsedAccountsCount: 0,
    isEndorsedByMe: false,
    ...(counts
      ? {
          followersCount: counts.followersCount,
          followingCount: counts.followingCount,
        }
      : {}),
  };
}

function ProfileViewInner({
  hidden = false,
  userId,
  currentUser,
  refreshKey = 0,
  shareSync,
  postSync,
  onRequireAuth,
  onOpenEditProfile,
  onOpenSafetyLists,
  onOpenAccountSecurity: _onOpenAccountSecurity,
  onOpenDataExport,
  onOpenPost,
  onOpenUserProfile,
  onSelectTag,
  onStartMessage,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onToast,
  onLikeChanged,
  onBookmarkChanged,
  onManageBookmarkCollections,
  onPollUpdated,
  onPinChanged,
  onAddAuthorToList,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeleteAndRedraftPost,
  onDeletePost,
  onViewHistory,
  onCurrentUserUpdated,
  onUserListsChanged,
  onOpenStarterPack,
  onOpenCuratedList,
  onManageOwnLists,
  onOpenModerationList,
  onProfileLoaded,
}: ProfileViewProps) {
  getPerfHook()?.onProfileViewRender?.(userId, hidden);
  const [profile, setProfile] = React.useState<PublicUserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = React.useState(true);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [loadedProfileKey, setLoadedProfileKey] = React.useState<string | null>(
    null,
  );
  const [failedProfileKey, setFailedProfileKey] = React.useState<string | null>(
    null,
  );
  const profileRequestSeqRef = React.useRef(0);

  const [activeTab, setActiveTab] = React.useState<ActivityTab>('posts');
  const [loadedTab, setLoadedTab] = React.useState<ActivityTab>('posts');
  const prevUserIdRef = React.useRef(userId);
  const effectiveTab: ActivityTab =
    prevUserIdRef.current !== userId ? 'posts' : activeTab;
  const lastLoadedProfileKeyRef = React.useRef<string | null>(null);
  const lastLoadedActivityKeyRef = React.useRef<string | null>(null);
  const expectedProfileKey = `${userId}:${refreshKey}`;
  const isCurrentProfileLoaded = loadedProfileKey === expectedProfileKey;
  const isCurrentProfileFailed = failedProfileKey === expectedProfileKey;
  const isProfileBlocked = Boolean(
    isCurrentProfileLoaded &&
      profile &&
      !profile.isSelf &&
      (profile.isBlockedByMe || profile.hasBlockedMe),
  );
  const isProfileBlockedRef = React.useRef(isProfileBlocked);
  isProfileBlockedRef.current = isProfileBlocked;

  const { isFollowPending, toggleFollow } = useFollowToggle({
    currentUser,
    onRequireAuth,
    onToast,
  });
  const optimisticCounterDeltaRef = React.useRef<{
    like: Map<string, number>;
    bookmark: Map<string, number>;
  }>({
    like: new Map(),
    bookmark: new Map(),
  });
  const lastLocalCounterSyncRef = React.useRef<{
    like: { postId: string; active: boolean } | null;
    bookmark: { postId: string; active: boolean } | null;
  }>({
    like: null,
    bookmark: null,
  });
  const [followsModalType, setFollowsModalType] = React.useState<
    'following' | 'followers' | 'known-followers' | null
  >(null);
  const [followsHiddenByServer, setFollowsHiddenByServer] =
    React.useState(false);
  const [followsSearchInput, setFollowsSearchInput] = React.useState('');
  const [followsDebouncedQuery, setFollowsDebouncedQuery] = React.useState('');
  const [followsRelationFilter, setFollowsRelationFilter] = React.useState<
    'all' | 'mutual' | 'not_following_back'
  >('all');
  const [removeFollowerTarget, setRemoveFollowerTarget] =
    React.useState<FollowUserItem | null>(null);
  const [removingFollowerId, setRemovingFollowerId] = React.useState<
    string | null
  >(null);
  const [removeFollowerError, setRemoveFollowerError] = React.useState<
    string | null
  >(null);
  const followsListScrollRef = React.useRef<HTMLDivElement | null>(null);

  const [cropSrc, setCropSrc] = React.useState<string | null>(null);
  const [cropMode, setCropMode] = React.useState<'avatar' | 'banner'>('avatar');
  const [cropFileName, setCropFileName] = React.useState('avatar.png');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [uploadingBanner, setUploadingBanner] = React.useState(false);
  const [bannerLoadFailed, setBannerLoadFailed] = React.useState(false);

  const profileBannerUrl = profile?.bannerUrl ?? '';
  React.useEffect(() => {
    void profileBannerUrl;
    setBannerLoadFailed(false);
  }, [profileBannerUrl]);

  const [addToListOpen, setAddToListOpen] = React.useState(false);
  const [qrShareDialogOpen, setQrShareDialogOpen] = React.useState(false);
  const [reportTarget, setReportTarget] = React.useState<ReportTarget | null>(
    null,
  );
  const [muteTarget, setMuteTarget] = React.useState<MuteTarget | null>(null);
  const [confirmBlockOpen, setConfirmBlockOpen] = React.useState(false);
  const [safetyBusy, setSafetyBusy] = React.useState(false);
  const [postSubscriptionBusy, setPostSubscriptionBusy] = React.useState(false);
  const [safetyError, setSafetyError] = React.useState<string | null>(null);
  const isMountedRef = React.useRef(true);
  const activeUserIdRef = React.useRef(userId);
  activeUserIdRef.current = userId;
  const [debouncedSearchQuery, setDebouncedSearchQuery] = React.useState('');
  const [searchResetNonce, setSearchResetNonce] = React.useState(0);
  const [selectedFeaturedTag, setSelectedFeaturedTag] = React.useState<
    string | null
  >(null);
  const [featuredTagsDialogOpen, setFeaturedTagsDialogOpen] =
    React.useState(false);
  const [endorsedAccountsDialogOpen, setEndorsedAccountsDialogOpen] =
    React.useState(false);
  const resolvedEndorsedGuideUserId = profile?.id ?? userId;
  const [endorsedGuideDismissed, setEndorsedGuideDismissed] = React.useState(
    () => isEndorsedGuideDismissed(resolvedEndorsedGuideUserId),
  );

  React.useEffect(() => {
    setEndorsedGuideDismissed(
      isEndorsedGuideDismissed(resolvedEndorsedGuideUserId),
    );
  }, [resolvedEndorsedGuideUserId]);

  const profileRef = React.useRef<PublicUserProfile | null>(null);
  profileRef.current = profile;

  const applyFeaturedTagsUpdate = React.useCallback(
    (
      nextTags: NonNullable<PublicUserProfile['featuredTags']>,
      targetUserId?: string,
    ) => {
      const currentProfile = profileRef.current;
      if (!currentProfile?.isSelf) return;
      if (targetUserId && targetUserId !== currentProfile.id) return;
      setProfile((prev) => {
        if (!prev?.isSelf) return prev;
        if (targetUserId && targetUserId !== prev.id) return prev;
        return {
          ...prev,
          featuredTags: nextTags,
        };
      });
      setSelectedFeaturedTag((prevTag) =>
        reconcileSelectedFeaturedTag(prevTag, nextTags),
      );
    },
    [],
  );

  React.useEffect(() => {
    const handleFeaturedTagsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<FeaturedTagsUpdatedEventDetail>)
        .detail;
      if (!detail || !Array.isArray(detail.featuredTags)) return;
      applyFeaturedTagsUpdate(detail.featuredTags, detail.userId);
    };
    window.addEventListener(
      FEATURED_TAGS_UPDATED_EVENT,
      handleFeaturedTagsUpdated,
    );
    return () => {
      window.removeEventListener(
        FEATURED_TAGS_UPDATED_EVENT,
        handleFeaturedTagsUpdated,
      );
    };
  }, [applyFeaturedTagsUpdate]);

  const applyEndorsedAccountsUpdate = React.useCallback(
    (nextAccounts: EndorsedAccountItem[], targetUserId?: string) => {
      const currentProfile = profileRef.current;
      if (!currentProfile?.isSelf) return;
      if (targetUserId && targetUserId !== currentProfile.id) return;
      setProfile((prev) => {
        if (!prev?.isSelf) return prev;
        if (targetUserId && targetUserId !== prev.id) return prev;
        return {
          ...prev,
          endorsedAccounts: nextAccounts,
          endorsedAccountsCount: nextAccounts.length,
        };
      });
    },
    [],
  );

  React.useEffect(() => {
    const handleEndorsedAccountsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<EndorsedAccountsUpdatedEventDetail>)
        .detail;
      if (!detail || !Array.isArray(detail.endorsedAccounts)) return;
      applyEndorsedAccountsUpdate(detail.endorsedAccounts, detail.userId);
    };
    window.addEventListener(
      ENDORSED_ACCOUNTS_UPDATED_EVENT,
      handleEndorsedAccountsUpdated,
    );
    return () => {
      window.removeEventListener(
        ENDORSED_ACCOUNTS_UPDATED_EVENT,
        handleEndorsedAccountsUpdated,
      );
    };
  }, [applyEndorsedAccountsUpdate]);

  const activeSearchFilters = React.useMemo(
    () => ({
      query: debouncedSearchQuery,
      tag: selectedFeaturedTag,
    }),
    [debouncedSearchQuery, selectedFeaturedTag],
  );
  const activeSearchFiltersRef = React.useRef(activeSearchFilters);
  activeSearchFiltersRef.current = activeSearchFilters;

  const isFilteringActive = hasActiveProfileFilters({
    query: debouncedSearchQuery,
    tag: selectedFeaturedTag,
  });

  const handleResetProfileSearch = React.useCallback(() => {
    setSearchResetNonce((prev) => prev + 1);
    setDebouncedSearchQuery('');
    setSelectedFeaturedTag(null);
  }, []);

  const renderFilterEmptyResetButton = (testId: string) =>
    isFilteringActive ? (
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid={testId}
        onClick={handleResetProfileSearch}
        className="gap-1.5"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        重置筛选
      </Button>
    ) : undefined;

  const handleEnsureSearchableTab = React.useCallback(() => {
    setActiveTab('posts');
  }, []);

  const handleToggleFeaturedTag = React.useCallback(
    (tag: string) => {
      const nextTag = toggleSelectedFeaturedTag(selectedFeaturedTag, tag);
      setSelectedFeaturedTag(nextTag);
      if (nextTag && !isSearchableProfileTab(effectiveTab)) {
        setActiveTab('posts');
      }
    },
    [effectiveTab, selectedFeaturedTag],
  );

  const handleSavedPrivateNote = React.useCallback(
    (targetProfileId: string, nextNote: string) => {
      setProfile((prev) =>
        prev && prev.id === targetProfileId
          ? { ...prev, privateNote: nextNote }
          : prev,
      );
    },
    [],
  );

  const activity = usePaginatedList<
    PostItem | CommentActivityItem | ReplyActivityItem
  >({
    pageSize: PROFILE_ACTIVITY_PAGE_SIZE,
    initialLoading: true,
    getId: (item) => item.id,
    defaultErrorMessage: '加载动态记录失败',
    fetchPage: async (offset, limit) => {
      if (effectiveTab === 'starter-packs' || effectiveTab === 'lists') {
        return { items: [], total: 0 };
      }
      const res = await api.getUserActivity(
        userId,
        effectiveTab,
        limit,
        offset,
        buildProfileActivitySearchParams(
          effectiveTab,
          activeSearchFiltersRef.current,
        ),
      );
      return {
        items: res.items,
        total: res.total,
      };
    },
  });

  const follows = usePaginatedList<FollowUserItem>({
    pageSize: 30,
    getId: (u) => u.id,
    defaultErrorMessage: '加载用户列表失败',
    fetchPage: async (offset, limit) => {
      if (!profile || !followsModalType) {
        return { items: [], total: 0 };
      }
      const res =
        followsModalType === 'known-followers'
          ? await api.getKnownFollowers(profile.id, limit, offset)
          : await api.getFollows(profile.id, followsModalType, limit, offset, {
              q: followsDebouncedQuery || undefined,
              relation: currentUser ? followsRelationFilter : 'all',
            });
      setFollowsHiddenByServer(Boolean(res.hideCollections));
      return {
        items: res.users,
        total: res.total,
      };
    },
  });

  const isFollowsSearchableModal =
    followsModalType === 'following' || followsModalType === 'followers';
  const effectiveFollowsRelation = currentUser ? followsRelationFilter : 'all';
  const hasActiveFollowsFilter =
    isFollowsSearchableModal &&
    (followsDebouncedQuery.length > 0 || effectiveFollowsRelation !== 'all');

  React.useEffect(() => {
    if (!isFollowsSearchableModal) return;
    const trimmed = followsSearchInput.trim();
    if (trimmed === followsDebouncedQuery) return;
    const timer = window.setTimeout(() => {
      setFollowsDebouncedQuery(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [isFollowsSearchableModal, followsSearchInput, followsDebouncedQuery]);

  React.useEffect(() => {
    if (!currentUser && followsRelationFilter !== 'all') {
      setFollowsRelationFilter('all');
    }
  }, [currentUser, followsRelationFilter]);

  const profileIdForFollows = profile?.id ?? null;
  React.useEffect(() => {
    if (!profileIdForFollows || !followsModalType) return;
    if (followsListScrollRef.current) {
      followsListScrollRef.current.scrollTop = 0;
    }
    void follows.loadInitial(async (offset, limit) => {
      const res =
        followsModalType === 'known-followers'
          ? await api.getKnownFollowers(profileIdForFollows, limit, offset)
          : await api.getFollows(
              profileIdForFollows,
              followsModalType,
              limit,
              offset,
              {
                q: followsDebouncedQuery || undefined,
                relation: effectiveFollowsRelation,
              },
            );
      setFollowsHiddenByServer(Boolean(res.hideCollections));
      return {
        items: res.users,
        total: res.total,
      };
    });
  }, [
    profileIdForFollows,
    followsModalType,
    followsDebouncedQuery,
    effectiveFollowsRelation,
    follows.loadInitial,
  ]);

  React.useEffect(() => {
    return () => {
      if (cropSrc) URL.revokeObjectURL(cropSrc);
    };
  }, [cropSrc]);

  const onProfileLoadedRef = React.useRef(onProfileLoaded);
  onProfileLoadedRef.current = onProfileLoaded;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      lastLoadedProfileKeyRef.current = null;
      lastLoadedActivityKeyRef.current = null;
    };
  }, []);

  const loadProfile = React.useCallback(async () => {
    const seq = ++profileRequestSeqRef.current;
    const targetKey = `${userId}:${refreshKey}`;
    setLoadingProfile(true);
    setProfileError(null);
    setFailedProfileKey(null);
    try {
      const res = await api.getUserProfile(userId);
      if (!isMountedRef.current || profileRequestSeqRef.current !== seq) {
        return;
      }
      const isBlockedRelation = Boolean(
        !res.user.isSelf && (res.user.isBlockedByMe || res.user.hasBlockedMe),
      );
      if (isBlockedRelation) {
        lastLoadedActivityKeyRef.current = null;
        activity.reset();
      }
      setProfile(res.user);
      setLoadedProfileKey(targetKey);
      onProfileLoadedRef.current?.(res.user, null);
    } catch (err) {
      if (!isMountedRef.current || profileRequestSeqRef.current !== seq) {
        return;
      }
      const message =
        err instanceof ApiError ? err.message : '加载个人主页失败';
      lastLoadedActivityKeyRef.current = null;
      activity.reset();
      setProfile(null);
      setFailedProfileKey(targetKey);
      setProfileError(message);
      onProfileLoadedRef.current?.(null, message);
    } finally {
      if (isMountedRef.current && profileRequestSeqRef.current === seq) {
        setLoadingProfile(false);
      }
    }
  }, [activity.reset, userId, refreshKey]);

  const refreshProfileActivitySilent = React.useCallback(() => {
    if (effectiveTab === 'starter-packs' || effectiveTab === 'lists') {
      return;
    }
    void activity.refreshSilent(async (offset, limit) => {
      const res = await api.getUserActivity(
        userId,
        effectiveTab,
        limit,
        offset,
        buildProfileActivitySearchParams(
          effectiveTab,
          activeSearchFiltersRef.current,
        ),
      );
      return {
        items: res.items,
        total: res.total,
      };
    });
  }, [activity.refreshSilent, effectiveTab, userId]);

  useSafetySync((event) => {
    if (isThreadMuteSafetyAction(event.action) && event.rootPostId) {
      const nextMuted = event.action === 'thread_mute';
      const targetRootId = event.rootPostId;
      activity.setItems((prev) =>
        applyThreadMuteStateToPosts(prev, targetRootId, nextMuted),
      );
      return;
    }

    if (isBulkSafetyImportAction(event.action)) {
      if (hidden) {
        lastLoadedProfileKeyRef.current = null;
        lastLoadedActivityKeyRef.current = null;
        return;
      }
      void loadProfile();
      if (
        !isProfileBlockedRef.current &&
        effectiveTab !== 'starter-packs' &&
        effectiveTab !== 'lists'
      ) {
        refreshProfileActivitySilent();
      }
      return;
    }

    if (isMutedWordSafetyAction(event.action)) {
      if (
        hidden ||
        isProfileBlockedRef.current ||
        effectiveTab === 'starter-packs' ||
        effectiveTab === 'lists'
      ) {
        lastLoadedActivityKeyRef.current = null;
        return;
      }
      refreshProfileActivitySilent();
      return;
    }

    if (event.action === 'block' || event.action === 'mute') {
      if (
        event.userId &&
        (loadedTab === 'posts' ||
          loadedTab === 'likes' ||
          loadedTab === 'bookmarks')
      ) {
        activity.setItems((prev) =>
          filterPostsExcludingSafetyUser(prev as PostItem[], event.userId),
        );
      }
    }

    setProfile((prev) => {
      if (!prev || prev.isSelf || prev.id !== event.userId) return prev;
      if (event.action === 'block') {
        return applyBlockedProfileState(prev);
      }
      if (event.action === 'unblock') {
        const stillBlockedByModList =
          (prev.blockedByModerationLists?.length ?? 0) > 0;
        return {
          ...prev,
          isDirectlyBlockedByMe: false,
          isBlockedByMe: stillBlockedByModList,
        };
      }
      if (event.action === 'mute') {
        return {
          ...prev,
          isMutedByMe: true,
          isDirectlyMutedByMe: true,
          muteNotifications: event.muteNotifications ?? prev.muteNotifications,
          muteExpiresAt:
            event.expiresAt !== undefined
              ? event.expiresAt
              : prev.muteExpiresAt,
        };
      }
      const stillMutedByModList =
        (prev.mutedByModerationLists?.length ?? 0) > 0;
      return {
        ...prev,
        isDirectlyMutedByMe: false,
        isMutedByMe: stillMutedByModList,
        muteNotifications: false,
        muteExpiresAt: null,
      };
    });
  });

  const loadActivity = React.useCallback(
    async (
      tab: ApiActivityTab,
      filters?: { query: string; tag: string | null },
    ) => {
      const effectiveFilters = filters ?? activeSearchFiltersRef.current;
      const apiFilters = buildProfileActivitySearchParams(
        tab,
        effectiveFilters,
      );
      await activity.loadInitial(async (offset, limit, isCurrent) => {
        try {
          const res = await api.getUserActivity(
            userId,
            tab,
            limit,
            offset,
            apiFilters,
          );
          return {
            items: res.items,
            total: res.total,
          };
        } finally {
          if (isCurrent()) {
            setLoadedTab(tab);
          }
        }
      });
    },
    [activity.loadInitial, userId],
  );

  React.useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      setActiveTab('posts');
      setDebouncedSearchQuery('');
      setSelectedFeaturedTag(null);
      setFeaturedTagsDialogOpen(false);
      setEndorsedAccountsDialogOpen(false);
    }
  }, [userId]);

  React.useEffect(() => {
    if (hidden) return;
    if (lastLoadedProfileKeyRef.current === expectedProfileKey) return;
    lastLoadedProfileKeyRef.current = expectedProfileKey;
    void loadProfile();
  }, [hidden, expectedProfileKey, loadProfile]);

  React.useEffect(() => {
    if (hidden) return;
    if (isCurrentProfileFailed) return;
    if (isProfileBlocked) {
      if (lastLoadedActivityKeyRef.current !== null) {
        lastLoadedActivityKeyRef.current = null;
        activity.reset();
      }
      return;
    }
    if (effectiveTab === 'starter-packs' || effectiveTab === 'lists') {
      return;
    }
    const nextKey = buildProfileActivityLoadKey({
      userId,
      tab: effectiveTab,
      refreshKey,
      query: debouncedSearchQuery,
      tag: selectedFeaturedTag,
    });
    if (lastLoadedActivityKeyRef.current === nextKey) return;
    lastLoadedActivityKeyRef.current = nextKey;
    void loadActivity(effectiveTab, {
      query: debouncedSearchQuery,
      tag: selectedFeaturedTag,
    });
  }, [
    hidden,
    userId,
    effectiveTab,
    refreshKey,
    debouncedSearchQuery,
    selectedFeaturedTag,
    isCurrentProfileFailed,
    isProfileBlocked,
    loadActivity,
    activity.reset,
  ]);

  const followPending = profile ? isFollowPending(profile.id) : false;

  const handleUnblockProfile = React.useCallback(async () => {
    if (!currentUser || !profile || safetyBusy) return;
    const targetId = profile.id;
    const targetNickname = profile.nickname;
    setSafetyBusy(true);
    try {
      await executeUnblockAndRefreshProfile({
        userId: targetId,
        unblockUser: async (id) => {
          const res = await api.unblockUser(id);
          invalidateUserHoverCardCache(id);
          emitSafetySync({
            userId: id,
            action: 'unblock',
            nickname: targetNickname,
          });
          return res;
        },
        fetchUserProfile: (id) => api.getUserProfile(id),
        isStillViewingUser: (id) =>
          isMountedRef.current && activeUserIdRef.current === id,
        onProfileRefreshed: (user) => {
          setProfile(user);
          onProfileLoadedRef.current?.(user, null);
        },
      });
      onToast?.(`已解除对 ${targetNickname} 的拉黑`, 'success');
    } catch (err) {
      onToast?.(
        err instanceof ApiError ? err.message : '解除拉黑失败',
        'error',
      );
    } finally {
      if (isMountedRef.current) {
        setSafetyBusy(false);
      }
    }
  }, [currentUser, onToast, profile, safetyBusy]);

  const handleUnmuteProfile = React.useCallback(async () => {
    if (!currentUser || !profile || safetyBusy) return;
    const targetId = profile.id;
    const targetNickname = profile.nickname;
    setSafetyBusy(true);
    try {
      await api.unmuteUser(targetId);
      emitSafetySync({
        userId: targetId,
        action: 'unmute',
        nickname: targetNickname,
      });
      onToast?.(`已取消屏蔽 ${targetNickname}`);
    } catch (err) {
      onToast?.(err instanceof ApiError ? err.message : '取消屏蔽失败');
    } finally {
      if (isMountedRef.current) {
        setSafetyBusy(false);
      }
    }
  }, [currentUser, onToast, profile, safetyBusy]);

  const profileRssHref = profile ? buildUserRssHref(profile.id) : undefined;

  const handleCopyProfileRss = React.useCallback(() => {
    if (!profileRssHref) return;
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${profileRssHref}`
        : profileRssHref;
    void copyTextToClipboard(fullUrl).then((ok) => {
      if (ok) {
        onToast?.('已复制个人 RSS 订阅链接', 'success');
      } else {
        onToast?.('复制失败，请手动打开 RSS 链接后复制地址', 'error');
      }
    });
  }, [onToast, profileRssHref]);

  const handleToggleHideReposts = React.useCallback(
    async (nextHideReposts: boolean) => {
      if (!profile || !currentUser || safetyBusy) return;
      const targetId = profile.id;
      const targetNickname = profile.nickname;
      const prevHideReposts = Boolean(profile.hideReposts);
      setSafetyBusy(true);
      setProfile((prev) =>
        prev && prev.id === targetId
          ? { ...prev, hideReposts: nextHideReposts }
          : prev,
      );
      try {
        const res = await api.updateFollowPreferences(targetId, {
          hideReposts: nextHideReposts,
        });
        emitSafetySync({
          userId: targetId,
          action: res.hideReposts
            ? 'follow_hide_reposts'
            : 'follow_show_reposts',
          nickname: targetNickname,
        });
        if (!isMountedRef.current) return;
        setProfile((prev) =>
          prev && prev.id === targetId
            ? { ...prev, hideReposts: res.hideReposts }
            : prev,
        );
        onToast?.(
          res.hideReposts
            ? `已隐藏 ${targetNickname} 的转发，关注流将仅显示其原创内容`
            : `已恢复显示 ${targetNickname} 的转发`,
        );
      } catch (err) {
        if (isMountedRef.current) {
          setProfile((prev) =>
            prev && prev.id === targetId
              ? { ...prev, hideReposts: prevHideReposts }
              : prev,
          );
        }
        onToast?.(
          err instanceof ApiError
            ? err.message
            : '更新转发偏好失败，请稍后重试',
        );
      } finally {
        if (isMountedRef.current) {
          setSafetyBusy(false);
        }
      }
    },
    [currentUser, onToast, profile, safetyBusy],
  );

  const handleToggleEndorse = React.useCallback(
    async (nextEndorsed: boolean) => {
      if (!profile || !currentUser || safetyBusy) return;
      const targetId = profile.id;
      const targetNickname = profile.nickname;
      const prevEndorsed = Boolean(profile.isEndorsedByMe);
      setSafetyBusy(true);
      setProfile((prev) =>
        prev && prev.id === targetId
          ? { ...prev, isEndorsedByMe: nextEndorsed }
          : prev,
      );
      try {
        const res = nextEndorsed
          ? await api.endorseUser(targetId)
          : await api.unendorseUser(targetId);
        emitEndorsedAccountsUpdated(res.endorsedAccounts, currentUser.id);
        if (!isMountedRef.current) return;
        setProfile((prev) =>
          prev && prev.id === targetId
            ? { ...prev, isEndorsedByMe: res.isEndorsedByMe }
            : prev,
        );
        onToast?.(
          res.isEndorsedByMe
            ? `已将 ${targetNickname} 推荐到你的个人主页`
            : `已取消在主页推荐 ${targetNickname}`,
          'success',
        );
      } catch (err) {
        if (isMountedRef.current) {
          setProfile((prev) =>
            prev && prev.id === targetId
              ? { ...prev, isEndorsedByMe: prevEndorsed }
              : prev,
          );
        }
        onToast?.(
          err instanceof ApiError
            ? err.message
            : nextEndorsed
              ? '推荐账号失败，请稍后重试'
              : '取消主页推荐失败，请稍后重试',
          'error',
        );
      } finally {
        if (isMountedRef.current) {
          setSafetyBusy(false);
        }
      }
    },
    [currentUser, onToast, profile, safetyBusy],
  );

  const handleToggleEndorsedCardFollow = React.useCallback(
    async (item: EndorsedAccountItem) => {
      if (!currentUser) {
        onRequireAuth(() => {
          void handleToggleEndorsedCardFollow(item);
        }, AUTH_PROMPT_CONTEXTS.follow);
        return;
      }
      const prevFollowing = Boolean(item.isFollowing);
      const prevRequested = Boolean(
        !prevFollowing &&
          (item.hasRequestedFollow || item.followRequestStatus === 'pending'),
      );
      const { nextFollowing, nextRequested } = computeOptimisticFollowState({
        isFollowing: prevFollowing,
        hasRequestedFollow: prevRequested,
        isPrivate: Boolean(item.isPrivate),
      });

      await toggleFollow({
        targetId: item.id,
        prevFollowing,
        prevRequested,
        onOptimistic: () => {
          setProfile((prev) => {
            if (!prev?.endorsedAccounts) return prev;
            return {
              ...prev,
              endorsedAccounts: prev.endorsedAccounts.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      isFollowing: nextFollowing,
                      hasRequestedFollow: nextRequested,
                      followRequestStatus: nextRequested ? 'pending' : 'none',
                    }
                  : entry,
              ),
            };
          });
        },
        onSuccess: (res) => {
          const resolved = resolveFollowToggleResponse(res);
          const shouldNotifyEndorsedRemoval = Boolean(
            profileRef.current?.isSelf &&
              !resolved.following &&
              profileRef.current.endorsedAccounts?.some(
                (entry) => entry.id === item.id,
              ),
          );
          setProfile((prev) => {
            if (!prev?.endorsedAccounts) return prev;
            if (prev.isSelf && !resolved.following) {
              const remaining = prev.endorsedAccounts.filter(
                (entry) => entry.id !== item.id,
              );
              emitEndorsedAccountsUpdated(remaining, prev.id);
              return {
                ...prev,
                endorsedAccounts: remaining,
                endorsedAccountsCount: remaining.length,
              };
            }
            return {
              ...prev,
              endorsedAccounts: prev.endorsedAccounts.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      isFollowing: resolved.following,
                      hasRequestedFollow: resolved.requested,
                      followRequestStatus: resolved.followRequestStatus,
                    }
                  : entry,
              ),
            };
          });
          if (shouldNotifyEndorsedRemoval) {
            onToast?.(
              formatUnfollowEndorsedRemovalMessage(item.nickname),
              'info',
            );
          }
        },
        onRollback: () => {
          setProfile((prev) => {
            if (!prev?.endorsedAccounts) return prev;
            return {
              ...prev,
              endorsedAccounts: prev.endorsedAccounts.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      isFollowing: prevFollowing,
                      hasRequestedFollow: prevRequested,
                      followRequestStatus: prevRequested ? 'pending' : 'none',
                    }
                  : entry,
              ),
            };
          });
        },
      });
    },
    [currentUser, onRequireAuth, onToast, toggleFollow],
  );

  const handleTogglePostSubscription = React.useCallback(async () => {
    if (!profile || !currentUser || postSubscriptionBusy) return;
    if (!profile.isFollowing) return;
    const targetId = profile.id;
    const targetNickname = profile.nickname;
    const prevNotifyOnPost = Boolean(profile.notifyOnPost);
    const nextNotifyOnPost = !prevNotifyOnPost;

    if (nextNotifyOnPost && profile.canSubscribeToPosts === false) {
      onToast?.(
        profile.postSubscriptionDisabledReason ?? '作者已关闭发帖订阅提醒',
      );
      return;
    }

    setPostSubscriptionBusy(true);
    setProfile((prev) =>
      prev && prev.id === targetId
        ? { ...prev, notifyOnPost: nextNotifyOnPost }
        : prev,
    );
    try {
      const res = await api.updatePostSubscription(targetId, nextNotifyOnPost);
      if (!isMountedRef.current) return;
      setProfile((prev) =>
        prev && prev.id === targetId
          ? { ...prev, notifyOnPost: res.notifyOnPost }
          : prev,
      );
      onToast?.(
        res.notifyOnPost
          ? `已开启 ${targetNickname} 的发帖提醒`
          : `已关闭 ${targetNickname} 的发帖提醒`,
      );
    } catch (err) {
      if (isMountedRef.current) {
        setProfile((prev) =>
          prev && prev.id === targetId
            ? { ...prev, notifyOnPost: prevNotifyOnPost }
            : prev,
        );
      }
      onToast?.(
        err instanceof ApiError ? err.message : '更新发帖订阅失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setPostSubscriptionBusy(false);
      }
    }
  }, [currentUser, onToast, postSubscriptionBusy, profile]);

  const handleToggleFollow = async () => {
    if (!profile) return;
    const targetId = profile.id;
    const {
      prevFollowing,
      prevRequested,
      nextFollowing,
      nextRequested,
      optimisticDelta,
    } = computeOptimisticFollowState(profile);
    const prevFollowersCount = profile.followersCount;
    const prevMutualFollow = Boolean(profile.isMutualFollow);
    const nextFollowersCount = Math.max(
      0,
      prevFollowersCount + optimisticDelta,
    );

    await toggleFollow({
      targetId,
      prevFollowing,
      prevRequested,
      onOptimistic: () => {
        setProfile((prev) =>
          prev && prev.id === targetId
            ? {
                ...prev,
                isFollowing: nextFollowing,
                hasRequestedFollow: nextRequested,
                followRequestStatus: nextRequested ? 'pending' : 'none',
                isMutualFollow: Boolean(
                  nextFollowing &&
                    prev.followsYou &&
                    !prev.isBlockedByMe &&
                    !prev.hasBlockedMe,
                ),
                followersCount: nextFollowersCount,
              }
            : prev,
        );
      },
      onSuccess: (res) => {
        const resolved = resolveFollowToggleResponse(res);
        setProfile((prev) =>
          prev && prev.id === targetId
            ? {
                ...prev,
                isFollowing: resolved.following,
                isEndorsedByMe: resolved.following
                  ? prev.isEndorsedByMe
                  : false,
                hideReposts: resolved.following ? prev.hideReposts : false,
                notifyOnPost: resolved.following
                  ? Boolean(prev.notifyOnPost)
                  : false,
                canSubscribeToPosts: resolved.following
                  ? prev.postSubscriptionDisabledReason !==
                    '作者已关闭发帖订阅提醒'
                  : false,
                hasRequestedFollow: resolved.requested,
                followRequestStatus: resolved.followRequestStatus,
                isMutualFollow: Boolean(
                  resolved.following &&
                    prev.followsYou &&
                    !prev.isBlockedByMe &&
                    !prev.hasBlockedMe,
                ),
                followersCount: res.followersCount,
              }
            : prev,
        );
      },
      onRollback: () => {
        setProfile((prev) =>
          prev && prev.id === targetId
            ? {
                ...prev,
                isFollowing: prevFollowing,
                hasRequestedFollow: prevRequested,
                followRequestStatus: prevRequested ? 'pending' : 'none',
                isMutualFollow: prevMutualFollow,
                followersCount: prevFollowersCount,
              }
            : prev,
        );
      },
    });
  };

  const handleToggleModalFollow = async (
    targetUser: FollowUserItem,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    const targetId = targetUser.id;
    const {
      prevFollowing,
      prevRequested,
      nextFollowing,
      nextRequested,
      optimisticDelta,
    } = computeOptimisticFollowState(targetUser);
    const isSelfProfile = Boolean(profile?.isSelf);

    await toggleFollow({
      targetId,
      prevFollowing,
      prevRequested,
      onOptimistic: () => {
        follows.setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  isFollowing: nextFollowing,
                  hasRequestedFollow: nextRequested,
                }
              : item,
          ),
        );
        if (isSelfProfile && optimisticDelta !== 0) {
          setProfile((prev) =>
            prev?.isSelf
              ? {
                  ...prev,
                  followingCount: Math.max(
                    0,
                    prev.followingCount + optimisticDelta,
                  ),
                }
              : prev,
          );
        }
      },
      onSuccess: (res) => {
        const resolved = resolveFollowToggleResponse(res);
        follows.setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  isFollowing: resolved.following,
                  hasRequestedFollow: resolved.requested,
                  isPrivate: item.isPrivate || resolved.requested,
                }
              : item,
          ),
        );
        const deltaCorrection = computeFollowCountDeltaCorrection(
          prevFollowing,
          optimisticDelta,
          resolved.following,
        );
        if (isSelfProfile && deltaCorrection !== 0) {
          setProfile((prev) =>
            prev?.isSelf
              ? {
                  ...prev,
                  followingCount: Math.max(
                    0,
                    prev.followingCount + deltaCorrection,
                  ),
                }
              : prev,
          );
        }
      },
      onRollback: () => {
        follows.setItems((prev) =>
          prev.map((item) =>
            item.id === targetId
              ? {
                  ...item,
                  isFollowing: prevFollowing,
                  hasRequestedFollow: prevRequested,
                }
              : item,
          ),
        );
        if (isSelfProfile && optimisticDelta !== 0) {
          setProfile((prev) =>
            prev?.isSelf
              ? {
                  ...prev,
                  followingCount: Math.max(
                    0,
                    prev.followingCount - optimisticDelta,
                  ),
                }
              : prev,
          );
        }
      },
    });
  };

  const resetFollowsModalFilters = React.useCallback(() => {
    setFollowsSearchInput('');
    setFollowsDebouncedQuery('');
    setFollowsRelationFilter('all');
  }, []);

  const closeFollowsModal = React.useCallback(() => {
    setFollowsModalType(null);
    setRemoveFollowerTarget(null);
    setRemoveFollowerError(null);
    setFollowsHiddenByServer(false);
    resetFollowsModalFilters();
    follows.reset();
  }, [follows.reset, resetFollowsModalFilters]);

  const handleOpenFollows = (
    type: 'following' | 'followers' | 'known-followers',
  ) => {
    if (!profile || isProfileCollectionsHiddenForViewer(profile)) return;
    setFollowsHiddenByServer(false);
    resetFollowsModalFilters();
    setFollowsModalType(type);
  };

  const handleAvatarFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropMode('avatar');
    setCropFileName(file.name || 'avatar.png');
    setCropSrc(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleBannerFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropMode('banner');
    setCropFileName(file.name || 'banner.png');
    setCropSrc(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleImageCropped = async (croppedFile: File) => {
    if (!profile) return;
    const target = cropMode;
    if (target === 'banner') {
      setUploadingBanner(true);
    } else {
      setUploadingAvatar(true);
    }
    try {
      const uploaded = await api.uploadImage(croppedFile);
      const updated =
        target === 'banner'
          ? await api.updateProfile({ bannerUrl: uploaded.url })
          : await api.updateProfile({ avatarUrl: uploaded.url });
      setProfile((prev) =>
        prev
          ? target === 'banner'
            ? { ...prev, bannerUrl: updated.user.bannerUrl ?? '' }
            : { ...prev, avatarUrl: updated.user.avatarUrl ?? '' }
          : prev,
      );
      if (target === 'banner') {
        setBannerLoadFailed(false);
        onToast?.('主页封面已更新');
      }
      onCurrentUserUpdated(updated.user);
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        return;
      }
      onToast?.(
        err instanceof ApiError
          ? err.message
          : target === 'banner'
            ? '封面更新失败'
            : '头像更新失败',
        'error',
      );
    } finally {
      if (target === 'banner') {
        setUploadingBanner(false);
      } else {
        setUploadingAvatar(false);
      }
    }
  };

  const isPostTab =
    loadedTab === 'posts' ||
    loadedTab === 'media' ||
    loadedTab === 'likes' ||
    loadedTab === 'bookmarks';

  const handleActionError = React.useCallback(
    (msg: string) => onToast?.(msg, 'error'),
    [onToast],
  );

  const setPostItems = (updater: (prev: PostItem[]) => PostItem[]) => {
    activity.setItems((prev) => updater(prev as PostItem[]));
  };

  const adjustSelfProfileCount = (
    countField: 'likesCount' | 'bookmarksCount',
    delta: number,
  ) => {
    setProfile((prev) =>
      prev?.isSelf
        ? {
            ...prev,
            [countField]: Math.max(0, (prev[countField] ?? 0) + delta),
          }
        : prev,
    );
  };

  const getCounterMeta = (kind: 'like' | 'bookmark') =>
    kind === 'like'
      ? {
          countField: 'likesCount' as const,
          activeField: 'likedByMe' as const,
          otherActiveField: 'bookmarkedByMe' as const,
        }
      : {
          countField: 'bookmarksCount' as const,
          activeField: 'bookmarkedByMe' as const,
          otherActiveField: 'likedByMe' as const,
        };

  const applyProfileOptimisticToggle = (
    kind: 'like' | 'bookmark',
    postId: string,
  ) => {
    if (!isPostTab) return undefined;
    const result = applyOptimisticToggleInList(
      activity.items as PostItem[],
      setPostItems,
      postId,
      kind,
    );
    if (!result) return undefined;

    const { countField } = getCounterMeta(kind);
    const deltaMap = optimisticCounterDeltaRef.current[kind];
    const { delta } = result.transition;
    const isSelfProfile = Boolean(profile?.isSelf);

    if (isSelfProfile) {
      deltaMap.set(postId, delta);
      adjustSelfProfileCount(countField, delta);
    }

    return () => {
      result.rollback();
      if (isSelfProfile) {
        deltaMap.delete(postId);
        adjustSelfProfileCount(countField, -delta);
      }
    };
  };

  const reconcileSelfProfileCounter = (
    kind: 'like' | 'bookmark',
    postId: string,
    active: boolean,
  ) => {
    const { countField } = getCounterMeta(kind);
    const deltaMap = optimisticCounterDeltaRef.current[kind];
    const appliedDelta = deltaMap.get(postId) ?? 0;
    deltaMap.delete(postId);
    if (profile?.isSelf) {
      if (appliedDelta === 0) {
        adjustSelfProfileCount(countField, active ? 1 : -1);
      } else if (appliedDelta > 0 !== active) {
        adjustSelfProfileCount(countField, -appliedDelta);
      }
    }
    lastLocalCounterSyncRef.current[kind] = { postId, active };
  };

  const syncSelfProfileCounter = (
    kind: 'like' | 'bookmark',
    postId: string,
    patch: PostSyncPatch,
    existing: PostItem | undefined,
  ) => {
    const { countField, activeField, otherActiveField } = getCounterMeta(kind);
    const syncedActive = patch[activeField];
    if (!profile?.isSelf || syncedActive === undefined) {
      return;
    }
    const lastLocal = lastLocalCounterSyncRef.current[kind];
    if (lastLocal?.postId === postId && lastLocal.active === syncedActive) {
      lastLocalCounterSyncRef.current[kind] = null;
      return;
    }
    const isPureSync =
      patch[otherActiveField] === undefined &&
      patch.viewsCount === undefined &&
      patch.commentsCount === undefined &&
      patch.sharesCount === undefined &&
      patch.feedbackTicket === undefined;
    if (
      (existing && existing[activeField] !== syncedActive) ||
      (!existing && isPureSync)
    ) {
      adjustSelfProfileCount(countField, syncedActive ? 1 : -1);
    }
  };

  const undoBookmarkInFlightRef = React.useRef<Set<string>>(new Set());
  const loadedTabRef = React.useRef(loadedTab);
  loadedTabRef.current = loadedTab;

  const {
    handleToggleLike: handleTogglePostLike,
    handleToggleBookmark: handleTogglePostBookmark,
    handleToggleRepost: handleTogglePostRepost,
    handlePostShared: handlePostSharedLocal,
  } = usePostActions({
    currentUser,
    shareSync,
    postSync,
    onRequireAuth,
    onActionError: handleActionError,
    onLikeOptimistic: (postId) => applyProfileOptimisticToggle('like', postId),
    onBookmarkOptimistic: (postId) =>
      applyProfileOptimisticToggle('bookmark', postId),
    onRepostOptimistic: (postId, currentlyReposted) => {
      if (!isPostTab) return undefined;
      return applyOptimisticToggleInList(
        activity.items as PostItem[],
        setPostItems,
        postId,
        'repost',
        currentlyReposted,
      )?.rollback;
    },
    onLikeToggled: (postId, res) => {
      if (isPostTab) {
        setPostItems((prev) =>
          patchPostInList(prev, postId, {
            likedByMe: res.liked,
            likesCount: res.likesCount,
          }),
        );
      }
      reconcileSelfProfileCounter('like', postId, res.liked);
      onLikeChanged?.(postId, res.liked, res.likesCount);
    },
    onBookmarkToggled: (postId, res) => {
      if (loadedTab === 'bookmarks' && !res.bookmarked && profile?.isSelf) {
        const postItems = activity.items as PostItem[];
        const removedIndex = postItems.findIndex((item) => item.id === postId);
        const removedPost = removedIndex >= 0 ? postItems[removedIndex] : null;
        const removedCollectionIds = res.removedCollectionIds ?? [];

        activity.removeItem(postId, true);
        reconcileSelfProfileCounter('bookmark', postId, res.bookmarked);
        onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);

        if (onToast) {
          const handleUndo = createUndoUnbookmarkHandler({
            postId,
            removedCollectionIds,
            inFlightIds: undoBookmarkInFlightRef.current,
            restoreBookmark: api.toggleBookmark,
            onRestored: (restored, restoredIds) => {
              if (isMountedRef.current) {
                if (
                  loadedTabRef.current === 'bookmarks' &&
                  profileRef.current?.isSelf
                ) {
                  if (removedPost) {
                    activity.insertItemAt(
                      {
                        ...removedPost,
                        bookmarkedByMe: true,
                        bookmarksCount: restored.bookmarksCount,
                      },
                      removedIndex,
                      true,
                    );
                  }
                } else if (
                  loadedTabRef.current === 'posts' ||
                  loadedTabRef.current === 'media' ||
                  loadedTabRef.current === 'likes'
                ) {
                  setPostItems((prev) =>
                    patchPostInList(prev, postId, {
                      bookmarkedByMe: true,
                      bookmarksCount: restored.bookmarksCount,
                    }),
                  );
                }
                if (profileRef.current?.isSelf) {
                  reconcileSelfProfileCounter('bookmark', postId, true);
                }
              }
              onBookmarkChanged?.(
                postId,
                restored.bookmarked,
                restored.bookmarksCount,
              );
              onToast(
                formatRestoreBookmarkToastMessage(restoredIds),
                'success',
              );
            },
            onError: (message) => {
              onToast(message, 'error');
            },
          });

          onToast(formatUnbookmarkToastMessage(removedCollectionIds), {
            duration: 5000,
            action: {
              label: '撤销',
              onClick: handleUndo,
            },
          });
        }
        return;
      }
      if (isPostTab) {
        setPostItems((prev) =>
          patchPostInList(prev, postId, {
            bookmarkedByMe: res.bookmarked,
            bookmarksCount: res.bookmarksCount,
          }),
        );
      }
      reconcileSelfProfileCounter('bookmark', postId, res.bookmarked);
      onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);
    },
    onRepostToggled: (postId, res) => {
      if (
        loadedTab === 'posts' &&
        !res.reposted &&
        profile?.isSelf &&
        (activity.items as PostItem[]).some(
          (item) =>
            item.id === postId &&
            item.repostedBy?.userId === currentUser?.id &&
            item.author.id !== currentUser?.id,
        )
      ) {
        activity.removeItem(postId, true);
        setProfile((prev) =>
          prev && prev.isSelf
            ? { ...prev, postsCount: Math.max(0, prev.postsCount - 1) }
            : prev,
        );
      } else if (isPostTab) {
        setPostItems((prev) =>
          patchPostInList(prev, postId, {
            repostedByMe: res.reposted,
            repostsCount: res.repostsCount,
            quotesCount: res.quotesCount,
          }),
        );
      }
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (postId, sharesCount) => {
      if (isPostTab) {
        setPostItems((prev) => patchPostInList(prev, postId, { sharesCount }));
      }
    },
    onPostSynced: (postId, patch, pinContext) => {
      const existing = isPostTab
        ? (activity.items as PostItem[]).find((item) => item.id === postId)
        : undefined;
      if (pinContext) {
        const nextPinnedIds = resolvePinnedPostIds(pinContext);
        const nextPrimaryId = nextPinnedIds[0] ?? null;
        setProfile((prev) => {
          if (!prev || prev.id !== pinContext.authorId) return prev;
          const prevPinnedIds =
            prev.pinnedPostIds ??
            (prev.pinnedPostId ? [prev.pinnedPostId] : []);
          const sameIds =
            prevPinnedIds.length === nextPinnedIds.length &&
            prevPinnedIds.every((id, idx) => id === nextPinnedIds[idx]);
          if (sameIds && prev.pinnedPostId === nextPrimaryId) {
            return prev;
          }
          return {
            ...prev,
            pinnedPostId: nextPrimaryId,
            pinnedPostIds: nextPinnedIds,
          };
        });
      }
      if (isPostTab) {
        if (
          loadedTab === 'bookmarks' &&
          patch.bookmarkedByMe === false &&
          profile?.isSelf
        ) {
          activity.removeItem(postId, true);
        } else {
          setPostItems((prev) => {
            const patched = applyPostSyncToList(
              prev,
              postId,
              patch,
              pinContext,
            );
            if (
              loadedTab === 'posts' &&
              pinContext &&
              profile?.id === pinContext.authorId
            ) {
              return sortProfilePostsWithPinned(patched);
            }
            return patched;
          });
        }
      }

      syncSelfProfileCounter('bookmark', postId, patch, existing);
      syncSelfProfileCounter('like', postId, patch, existing);
    },
    onPostShared,
  });

  const pinningPostRef = React.useRef(false);
  const reorderSeqRef = React.useRef(0);
  const [movingPinAction, setMovingPinAction] = React.useState<{
    postId: string;
    direction: 'up' | 'down';
  } | null>(null);
  const [pinReorderAnnouncement, setPinReorderAnnouncement] =
    React.useState('');

  const handleTogglePinPost = React.useCallback(
    async (targetPost: PostItem) => {
      if (!profile?.isSelf || pinningPostRef.current) return;
      const nextPinned = !targetPost.isPinned;
      const currentPinnedIds =
        profile.pinnedPostIds ??
        (profile.pinnedPostId ? [profile.pinnedPostId] : []);
      if (nextPinned && currentPinnedIds.length >= MAX_PINNED_POSTS) {
        onToast?.(formatPinnedQuotaFullMessage(MAX_PINNED_POSTS), 'error');
        return;
      }
      pinningPostRef.current = true;
      try {
        const res = nextPinned
          ? await api.pinMyPost(targetPost.id)
          : await api.unpinMyPost(targetPost.id);
        setProfile((prev) =>
          prev?.isSelf
            ? {
                ...prev,
                pinnedPostId: res.pinnedPostId,
                pinnedPostIds: res.pinnedPostIds,
              }
            : prev,
        );
        if (loadedTab === 'posts') {
          const pinContext = {
            authorId: targetPost.author.id,
            pinnedPostIds: res.pinnedPostIds,
            pinnedPostId: res.pinnedPostId,
          };
          activity.setItems((prev) =>
            sortProfilePostsWithPinned(
              applyPostSyncToList(
                prev as PostItem[],
                targetPost.id,
                { isPinned: nextPinned },
                pinContext,
              ),
            ),
          );
        }
        onPinChanged?.(
          targetPost.id,
          nextPinned,
          targetPost.author.id,
          res.pinnedPostIds,
        );
        onToast?.(nextPinned ? '已置顶到个人主页' : '已取消置顶');
      } catch (err) {
        onToast?.(
          err instanceof ApiError ? err.message : '置顶操作失败，请稍后重试',
          'error',
        );
      } finally {
        pinningPostRef.current = false;
      }
    },
    [
      activity.setItems,
      loadedTab,
      onPinChanged,
      onToast,
      profile?.isSelf,
      profile?.pinnedPostId,
      profile?.pinnedPostIds,
    ],
  );

  const handleMovePinnedPost = React.useCallback(
    async (postId: string, direction: 'up' | 'down') => {
      if (!profile?.isSelf) return;
      const currentPinnedIds =
        profile.pinnedPostIds && profile.pinnedPostIds.length > 0
          ? profile.pinnedPostIds
          : (activity.items as PostItem[])
              .filter((item) => item.isPinned)
              .map((item) => item.id);
      const idx = currentPinnedIds.indexOf(postId);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= currentPinnedIds.length) {
        return;
      }

      const prevPinnedPostId = profile.pinnedPostId ?? null;
      const prevPinnedPostIds = [...currentPinnedIds];
      const nextOrder = [...currentPinnedIds];
      const [moved] = nextOrder.splice(idx, 1);
      nextOrder.splice(targetIdx, 0, moved);
      const nextPrimaryId = nextOrder[0] ?? null;

      const seq = ++reorderSeqRef.current;
      setMovingPinAction({ postId, direction });

      // Optimistically apply new pinned order immediately
      setProfile((prev) =>
        prev?.isSelf
          ? {
              ...prev,
              pinnedPostId: nextPrimaryId,
              pinnedPostIds: nextOrder,
            }
          : prev,
      );
      if (loadedTab === 'posts') {
        const optimisticPinContext = {
          authorId: profile.id,
          pinnedPostIds: nextOrder,
          pinnedPostId: nextPrimaryId,
        };
        activity.setItems((prev) =>
          sortProfilePostsWithPinned(
            applyPostSyncToList(
              prev as PostItem[],
              postId,
              { isPinned: true },
              optimisticPinContext,
            ),
          ),
        );
      }

      setPinReorderAnnouncement(
        formatPinReorderAnnouncement(targetIdx, nextOrder.length),
      );

      if (typeof window !== 'undefined') {
        const oppositeDirection = direction === 'up' ? 'down' : 'up';
        window.requestAnimationFrame(() => {
          const sameBtn = document.querySelector<HTMLButtonElement>(
            `[data-testid="pin-move-${direction}-${postId}"]`,
          );
          if (sameBtn && !sameBtn.disabled) {
            sameBtn.focus();
            return;
          }
          const oppositeBtn = document.querySelector<HTMLButtonElement>(
            `[data-testid="pin-move-${oppositeDirection}-${postId}"]`,
          );
          if (oppositeBtn && !oppositeBtn.disabled) {
            oppositeBtn.focus();
            return;
          }
          const heading = document.querySelector<HTMLElement>(
            '[data-testid="profile-pinned-section-heading"]',
          );
          heading?.focus();
        });
      }

      try {
        const res = await api.reorderMyPinnedPosts(nextOrder);
        if (seq !== reorderSeqRef.current) return;
        setProfile((prev) =>
          prev?.isSelf
            ? {
                ...prev,
                pinnedPostId: res.pinnedPostId,
                pinnedPostIds: res.pinnedPostIds,
              }
            : prev,
        );
        if (loadedTab === 'posts') {
          const pinContext = {
            authorId: profile.id,
            pinnedPostIds: res.pinnedPostIds,
            pinnedPostId: res.pinnedPostId,
          };
          activity.setItems((prev) =>
            sortProfilePostsWithPinned(
              applyPostSyncToList(
                prev as PostItem[],
                postId,
                { isPinned: true },
                pinContext,
              ),
            ),
          );
        }
        onPinChanged?.(postId, true, profile.id, res.pinnedPostIds);
        onToast?.('已更新置顶顺序');
      } catch (err) {
        if (seq !== reorderSeqRef.current) return;
        // Roll back to pre-move snapshot atomically
        setProfile((prev) =>
          prev?.isSelf
            ? {
                ...prev,
                pinnedPostId: prevPinnedPostId,
                pinnedPostIds: prevPinnedPostIds,
              }
            : prev,
        );
        if (loadedTab === 'posts') {
          const rollbackPinContext = {
            authorId: profile.id,
            pinnedPostIds: prevPinnedPostIds,
            pinnedPostId: prevPinnedPostId,
          };
          activity.setItems((prev) =>
            sortProfilePostsWithPinned(
              applyPostSyncToList(
                prev as PostItem[],
                postId,
                { isPinned: true },
                rollbackPinContext,
              ),
            ),
          );
        }
        onToast?.(
          err instanceof ApiError
            ? err.message
            : '更新置顶顺序失败，请稍后重试',
          'error',
        );
      } finally {
        if (seq === reorderSeqRef.current) {
          setMovingPinAction(null);
        }
      }
    },
    [
      activity.items,
      activity.setItems,
      loadedTab,
      onPinChanged,
      onToast,
      profile?.id,
      profile?.isSelf,
      profile?.pinnedPostId,
      profile?.pinnedPostIds,
    ],
  );

  const handlePollUpdatedLocal = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      if (isPostTab) {
        activity.setItems((prev) =>
          patchPostInList(prev as PostItem[], postId, {
            poll: updatedPoll,
          }),
        );
      }
      onPollUpdated?.(postId, updatedPoll);
    },
    [activity.setItems, isPostTab, onPollUpdated],
  );

  const { toggleMuteThread: handleToggleMuteThreadLocal } = useThreadMuteToggle(
    {
      currentUser,
      onRequireAuth,
      onToast,
      onSuccess: (res, nextMuted) => {
        activity.setItems((prev) =>
          applyThreadMuteStateToPosts(prev, res.rootPostId, nextMuted),
        );
      },
    },
  );

  const activityPagination = React.useMemo<ActivityPaginationState>(
    () => ({
      loadedCount: activity.items.length,
      total: activity.total,
      hasMore: activity.hasMore,
      loadingMore: activity.loadingMore,
      error: activity.loadMoreError,
      onLoadMore: activity.loadMore,
      nextPageHref: buildProfileNextPageHref({
        userId: profile?.id,
        isPrivate: Boolean(profile?.isPrivate),
        activeTab: effectiveTab,
        loadedTab,
        isFilteringActive,
        hasMore: activity.hasMore,
        baseOffset: activity.baseOffset,
        loadedCount: activity.items.length,
      }),
    }),
    [
      activity.items.length,
      activity.total,
      activity.hasMore,
      activity.loadingMore,
      activity.loadMoreError,
      activity.loadMore,
      activity.baseOffset,
      profile?.id,
      profile?.isPrivate,
      effectiveTab,
      loadedTab,
      isFilteringActive,
    ],
  );

  const currentUserId = currentUser?.id ?? null;
  const preferredLanguages = currentUser?.preferredLanguages;
  const sharedPostCardProps = React.useMemo(
    () => ({
      currentUserId,
      preferredLanguages,
      onOpen: onOpenPost,
      onToggleLike: handleTogglePostLike,
      onToggleBookmark: handleTogglePostBookmark,
      onManageBookmarkCollections,
      onToggleRepost: handleTogglePostRepost,
      onQuotePost,
      onDetachQuote,
      onRestoreQuote,
      onShareViaDm,
      onPostShared: handlePostSharedLocal,
      onPollUpdated: handlePollUpdatedLocal,
      onRequireAuth,
      onToast,
      onOpenAuthor: onOpenUserProfile,
      onSelectTag,
      ...buildPostCardAuthorAndSafetyProps({
        onAddAuthorToList,
        onToggleMuteThread: handleToggleMuteThreadLocal,
        onMuteAuthor,
        onBlockAuthor,
        onReportPost,
        onEditPost,
        onDeleteAndRedraftPost,
        onDeletePost,
        onViewHistory,
      }),
    }),
    [
      currentUserId,
      preferredLanguages,
      onOpenPost,
      handleTogglePostLike,
      handleTogglePostBookmark,
      onManageBookmarkCollections,
      handleTogglePostRepost,
      onQuotePost,
      onDetachQuote,
      onRestoreQuote,
      onShareViaDm,
      handlePostSharedLocal,
      handlePollUpdatedLocal,
      onRequireAuth,
      onToast,
      onOpenUserProfile,
      onSelectTag,
      onAddAuthorToList,
      handleToggleMuteThreadLocal,
      onMuteAuthor,
      onBlockAuthor,
      onReportPost,
      onEditPost,
      onDeleteAndRedraftPost,
      onDeletePost,
      onViewHistory,
    ],
  );

  if (loadingProfile) {
    return (
      <div className="space-y-6">
        <div className="rounded-3xl border border-line-subtle bg-surface p-6 shadow-card">
          <div className="flex items-center gap-5">
            <div className="h-20 w-20 animate-pulse rounded-full bg-surface-muted" />
            <div className="space-y-2.5 flex-1">
              <div className="h-6 w-40 animate-pulse rounded bg-surface-muted" />
              <div className="h-4 w-72 animate-pulse rounded bg-surface-subtle" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <Banner
        variant="danger"
        className="flex flex-col items-center justify-center rounded-3xl bg-surface py-16 px-6 text-center shadow-card"
      >
        <p className="text-sm font-medium text-danger-fg">
          {profileError || '用户不存在'}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={loadProfile}
          className="mt-4"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          重新加载
        </Button>
      </Banner>
    );
  }

  return (
    <div className="space-y-6">
      {/* Profile Header Card */}
      <section className="rounded-2xl border border-line-subtle bg-surface shadow-card">
        <div
          data-testid="profile-banner"
          className="relative aspect-[3/1] max-h-56 w-full overflow-hidden rounded-t-2xl bg-gradient-to-r from-surface-muted via-accent-soft to-surface-muted"
        >
          {profile.bannerUrl && !bannerLoadFailed && (
            <>
              <img
                src={profile.bannerUrl}
                alt={`${profile.nickname}的主页封面`}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                onError={() => setBannerLoadFailed(true)}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/30 to-transparent" />
            </>
          )}
          {profile.isSelf && !profile.isOfficial && (
            <label
              data-testid="profile-banner-upload-trigger"
              title={profile.bannerUrl ? '更换主页封面' : '上传主页封面'}
              className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-black/65"
            >
              {uploadingBanner ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              <span>
                {uploadingBanner
                  ? '上传中...'
                  : profile.bannerUrl
                    ? '更换封面'
                    : '上传封面'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleBannerFileSelect}
                disabled={uploadingBanner}
                className="sr-only"
              />
            </label>
          )}
        </div>
        <div className="px-6 pb-6">
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
            <div className="relative group -mt-10 shrink-0">
              <AvatarBadge
                nickname={profile.nickname}
                seed={profile.avatarSeed}
                avatarUrl={profile.avatarUrl}
                size="xl"
                loading="eager"
                className="ring-4 ring-surface"
              />
              {profile.isSelf && (
                <label
                  title="更换头像"
                  className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-line-subtle bg-surface-elevated text-ink-secondary shadow-sm transition hover:bg-accent-soft hover:text-accent-text"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarFileSelect}
                    disabled={uploadingAvatar}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3">
              {profile.isSelf ? (
                (() => {
                  const showDirectFollowRequestsBtn =
                    Boolean(profile.isPrivate) ||
                    (profile.pendingFollowRequestsCount ?? 0) > 0;
                  return (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOpenEditProfile}
                        className="h-9 px-4"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        编辑资料
                      </Button>
                      {showDirectFollowRequestsBtn && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="profile-follow-requests-btn"
                          onClick={() => onOpenSafetyLists?.('privacy')}
                          className="h-9 px-3.5"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>关注审批</span>
                          {(profile.pendingFollowRequestsCount ?? 0) > 0 && (
                            <span
                              data-testid="profile-follow-requests-badge"
                              className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground"
                            >
                              {(profile.pendingFollowRequestsCount ?? 0) > 99
                                ? '99+'
                                : profile.pendingFollowRequestsCount}
                            </span>
                          )}
                        </Button>
                      )}
                      <button
                        type="button"
                        data-testid="profile-qr-share-btn"
                        aria-label="分享主页二维码"
                        title="分享主页二维码"
                        onClick={() => setQrShareDialogOpen(true)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                      <ProfileSelfActionsMenu
                        includeFollowRequests={!showDirectFollowRequestsBtn}
                        onShareProfile={() => setQrShareDialogOpen(true)}
                        onOpenFeaturedTags={() =>
                          setFeaturedTagsDialogOpen(true)
                        }
                        onOpenEndorsedAccounts={() =>
                          setEndorsedAccountsDialogOpen(true)
                        }
                        onOpenFollowRequests={() =>
                          onOpenSafetyLists?.('privacy')
                        }
                        onOpenSafetyLists={() => onOpenSafetyLists?.('blocks')}
                        onOpenDataExport={() => onOpenDataExport?.()}
                        onCopyRss={
                          !profile.isPrivate ? handleCopyProfileRss : undefined
                        }
                        rssHref={
                          !profile.isPrivate ? profileRssHref : undefined
                        }
                      />
                    </>
                  );
                })()
              ) : (
                <>
                  <FollowActionButton
                    isFollowing={profile.isFollowing}
                    isRequested={Boolean(
                      !profile.isFollowing &&
                        (profile.hasRequestedFollow ||
                          profile.followRequestStatus === 'pending'),
                    )}
                    isPrivate={Boolean(profile.isPrivate)}
                    followsYou={Boolean(
                      !profile.isBlockedByMe &&
                        !profile.hasBlockedMe &&
                        profile.followsYou,
                    )}
                    pending={followPending}
                    disabled={
                      Boolean(profile.isBlockedByMe) ||
                      Boolean(profile.hasBlockedMe)
                    }
                    unfollowedVariant="gradient"
                    showPendingSpinner={false}
                    stopKeyDownPropagation={false}
                    testIdMap={{
                      following: 'profile-following-btn',
                      requested: 'profile-follow-pending-btn',
                      requestFollow: 'profile-request-follow-btn',
                      follow: 'profile-follow-btn',
                    }}
                    onClick={handleToggleFollow}
                    iconClassName="h-3.5 w-3.5"
                    className="h-9 px-4"
                  />
                  {profile.isFollowing &&
                    !profile.isBlockedByMe &&
                    !profile.hasBlockedMe &&
                    (() => {
                      const isSubscribed = Boolean(profile.notifyOnPost);
                      const isDisabledByPolicy =
                        !isSubscribed && profile.canSubscribeToPosts === false;
                      const disabledReason =
                        profile.postSubscriptionDisabledReason ??
                        '作者已关闭发帖订阅提醒';
                      return (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="profile-post-subscription-btn"
                          aria-pressed={isSubscribed}
                          aria-label={
                            isDisabledByPolicy
                              ? disabledReason
                              : isSubscribed
                                ? '关闭发帖提醒'
                                : '开启发帖提醒'
                          }
                          title={
                            isDisabledByPolicy
                              ? disabledReason
                              : isSubscribed
                                ? '已开启发帖提醒，点击关闭'
                                : '开启发帖提醒（TA 发新帖时通知你）'
                          }
                          disabled={postSubscriptionBusy || isDisabledByPolicy}
                          onClick={() => void handleTogglePostSubscription()}
                          className={cn(
                            'h-9 px-3',
                            isSubscribed &&
                              'border-accent/40 bg-accent-soft text-accent-text hover:bg-accent-soft/80',
                          )}
                        >
                          {postSubscriptionBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isDisabledByPolicy ? (
                            <BellOff className="h-3.5 w-3.5" />
                          ) : isSubscribed ? (
                            <BellRing className="h-3.5 w-3.5" />
                          ) : (
                            <Bell className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden sm:inline">
                            {isDisabledByPolicy
                              ? '订阅已关闭'
                              : isSubscribed
                                ? '已订阅'
                                : '发帖提醒'}
                          </span>
                        </Button>
                      );
                    })()}
                  {(() => {
                    const dmActionState = getProfileDmActionState(profile);
                    return (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="profile-dm-button"
                        disabled={dmActionState.disabled}
                        title={
                          dmActionState.showPolicyReason
                            ? dmActionState.policyReasonText
                            : undefined
                        }
                        aria-describedby={
                          dmActionState.showPolicyReason
                            ? 'profile-dm-blocked-reason'
                            : undefined
                        }
                        onClick={() => {
                          onStartMessage(profile.id);
                        }}
                        className="h-9 px-4"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        发私信
                      </Button>
                    );
                  })()}
                  <LazySafetyActionMenu
                    ariaLabel="用户安全操作"
                    triggerTestId="profile-safety-menu"
                    shareProfileTestId="profile-share-qr-btn"
                    addToListTestId="profile-add-to-list-btn"
                    copyRssTestId="profile-rss-copy-btn"
                    openRssTestId="profile-rss-link"
                    rssHref={
                      !profile.isPrivate &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe
                        ? profileRssHref
                        : undefined
                    }
                    triggerClassName="h-9 w-9 border border-line-strong bg-surface"
                    onToast={onToast}
                    onShareProfile={
                      !profile.isBlockedByMe && !profile.hasBlockedMe
                        ? () => setQrShareDialogOpen(true)
                        : undefined
                    }
                    onCopyRss={
                      !profile.isPrivate &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe
                        ? handleCopyProfileRss
                        : undefined
                    }
                    onAddToList={
                      !profile.isBlockedByMe && !profile.hasBlockedMe
                        ? () => {
                            if (!currentUser) {
                              onRequireAuth(
                                () => setAddToListOpen(true),
                                AUTH_PROMPT_CONTEXTS.safetyAction,
                              );
                              return;
                            }
                            setAddToListOpen(true);
                          }
                        : undefined
                    }
                    isMuted={
                      profile.isDirectlyMutedByMe ??
                      (Boolean(profile.isMutedByMe) &&
                        (profile.mutedByModerationLists?.length ?? 0) === 0)
                    }
                    isBlocked={
                      profile.isDirectlyBlockedByMe ??
                      (Boolean(profile.isBlockedByMe) &&
                        (profile.blockedByModerationLists?.length ?? 0) === 0)
                    }
                    isEndorsed={Boolean(profile.isEndorsedByMe)}
                    endorseTestId={
                      profile.isEndorsedByMe
                        ? 'profile-unendorse-btn'
                        : 'profile-endorse-btn'
                    }
                    onEndorse={
                      currentUser &&
                      profile.isFollowing &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe
                        ? () => {
                            void handleToggleEndorse(true);
                          }
                        : undefined
                    }
                    onUnendorse={
                      currentUser &&
                      profile.isFollowing &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe
                        ? () => {
                            void handleToggleEndorse(false);
                          }
                        : undefined
                    }
                    hideReposts={Boolean(profile.hideReposts)}
                    hideBlock={Boolean(profile.isOfficial)}
                    reportLabel="举报用户"
                    onHideReposts={
                      currentUser &&
                      profile.isFollowing &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe
                        ? () => {
                            void handleToggleHideReposts(true);
                          }
                        : undefined
                    }
                    onShowReposts={
                      currentUser &&
                      profile.isFollowing &&
                      !profile.isBlockedByMe &&
                      !profile.hasBlockedMe
                        ? () => {
                            void handleToggleHideReposts(false);
                          }
                        : undefined
                    }
                    onMute={() => {
                      const openMute = () =>
                        setMuteTarget({
                          userId: profile.id,
                          nickname: profile.nickname,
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
                      void handleUnmuteProfile();
                    }}
                    onBlock={() => {
                      const openBlock = () => {
                        setSafetyError(null);
                        setConfirmBlockOpen(true);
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
                      void handleUnblockProfile();
                    }}
                    onReport={() => {
                      const openReport = () =>
                        setReportTarget({
                          targetType: 'user',
                          targetId: profile.id,
                          targetAuthorId: profile.id,
                          targetAuthorNickname: profile.nickname,
                          targetAuthorIsOfficial: profile.isOfficial,
                          previewText: profile.bio || profile.nickname,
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
                </>
              )}
            </div>
          </div>

          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold tracking-tight text-ink-primary sm:text-2xl">
                {profile.nickname}
              </h1>
              {profile.isPrivate && (
                <span
                  data-testid="profile-private-badge"
                  title="私密账号：新关注需经本人手动审批"
                  className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text"
                >
                  <Lock className="h-3.5 w-3.5" />
                  私密账号
                </span>
              )}
              {profile.isOfficial && (
                <OfficialBadge label={profile.officialBadge} size="lg" />
              )}
              {!profile.isSelf &&
                !profile.isBlockedByMe &&
                !profile.hasBlockedMe &&
                (profile.isMutualFollow ||
                (profile.isFollowing && profile.followsYou) ? (
                  <span
                    data-testid="profile-relation-badge"
                    className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-text"
                  >
                    互相关注
                  </span>
                ) : profile.followsYou ? (
                  <span
                    data-testid="profile-relation-badge"
                    className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-text"
                  >
                    关注了你
                  </span>
                ) : null)}
            </div>
            {profile.isSelf && profile.email && (
              <p className="mt-0.5 break-all text-xs text-ink-muted">
                {profile.email}
              </p>
            )}
          </div>

          {!profile.isSelf &&
            profile.isPrivate &&
            !profile.isFollowing &&
            !profile.isBlockedByMe &&
            !profile.hasBlockedMe && (
              <div
                data-testid="profile-private-notice"
                className="mt-4 flex items-center gap-2 rounded-xl border border-info-border bg-accent-soft/50 px-3.5 py-2.5 text-xs text-ink-secondary"
              >
                <Lock className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span>
                  该账号已开启私密保护，需提交关注申请并获批准后才能查看仅关注者可见的动态。
                </span>
              </div>
            )}

          {!profile.isSelf && profile.isBlockedByMe && (
            <ProfileModerationBanner
              kind="block"
              variant="danger"
              modLists={profile.blockedByModerationLists ?? []}
              isDirectlyActive={profile.isDirectlyBlockedByMe}
              safetyBusy={safetyBusy}
              onOpenModerationList={onOpenModerationList}
              onRelease={() => {
                void handleUnblockProfile();
              }}
            />
          )}

          {!profile.isSelf &&
            !profile.isBlockedByMe &&
            profile.hasBlockedMe && (
              <Banner variant="warning" className="mt-4">
                由于对方的隐私设置，暂时无法关注或向其发送私信。
              </Banner>
            )}

          {(() => {
            const dmActionState = getProfileDmActionState(profile);
            if (!dmActionState.showPolicyReason) return null;
            return (
              <Banner
                variant="warning"
                id="profile-dm-blocked-reason"
                data-testid="profile-dm-blocked-reason"
                className="mt-4 flex items-center gap-2"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>{dmActionState.policyReasonText}</span>
              </Banner>
            );
          })()}

          {!profile.isSelf && profile.isMutedByMe && (
            <ProfileModerationBanner
              kind="mute"
              variant="warning"
              modLists={profile.mutedByModerationLists ?? []}
              isDirectlyActive={profile.isDirectlyMutedByMe}
              muteNotifications={profile.muteNotifications}
              safetyBusy={safetyBusy}
              onOpenModerationList={onOpenModerationList}
              onRelease={() => {
                void handleUnmuteProfile();
              }}
            />
          )}

          <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
            {profile.bio || '这个人很低调，还没有填写个人简介 ✨'}
          </p>

          {profile.links && profile.links.length > 0 && (
            <div
              data-testid="profile-links-list"
              className="mt-3 flex flex-wrap items-center gap-2"
            >
              {profile.links.map((link) => {
                const isVerified = Boolean(link.verifiedAt);
                const verifiedTimeLabel = link.verifiedAt
                  ? (() => {
                      const d = new Date(link.verifiedAt);
                      return Number.isNaN(d.getTime())
                        ? link.verifiedAt
                        : d.toLocaleString('zh-CN', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                    })()
                  : '';
                return (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel={
                      isVerified
                        ? 'me noopener noreferrer'
                        : 'me nofollow ugc noopener noreferrer'
                    }
                    data-verified={isVerified ? 'true' : 'false'}
                    aria-label={
                      isVerified
                        ? `${link.label}（已验证外链，验证时间 ${verifiedTimeLabel}）`
                        : `${link.label}（外部链接）`
                    }
                    title={
                      isVerified
                        ? `已验证外链 · 验证于 ${verifiedTimeLabel} (${link.url})`
                        : `${link.label} (${link.url})`
                    }
                    className={
                      isVerified
                        ? 'inline-flex max-w-full items-center gap-1.5 rounded-full border border-success-border/50 bg-success-bg/75 px-3 py-1 text-xs font-medium text-success-fg transition hover:border-success-border/80 hover:bg-success-bg'
                        : 'inline-flex max-w-full items-center gap-1.5 rounded-full border border-line-subtle bg-surface-subtle px-3 py-1 text-xs font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text'
                    }
                  >
                    {isVerified ? (
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-success-fg"
                        aria-hidden="true"
                      />
                    ) : (
                      <ExternalLink
                        className="h-3 w-3 shrink-0 opacity-75"
                        aria-hidden="true"
                      />
                    )}
                    <span className="max-w-[200px] truncate">{link.label}</span>
                  </a>
                );
              })}
            </div>
          )}

          {currentUser && !profile.isSelf && (
            <ProfilePrivateNoteEditor
              profileId={profile.id}
              userId={userId}
              savedNote={profile.privateNote ?? ''}
              onSavedNote={handleSavedPrivateNote}
              onToast={onToast}
            />
          )}

          {(() => {
            const collectionsHidden =
              isProfileCollectionsHiddenForViewer(profile);
            return (
              <div className="mt-5 flex flex-wrap items-center gap-6 border-t border-line-subtle pt-4 text-sm">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-bold text-ink-primary tabular-nums">
                    {profile.postsCount}
                  </span>
                  <span className="text-xs text-ink-secondary">发帖</span>
                </div>
                <button
                  type="button"
                  disabled={collectionsHidden}
                  data-testid="profile-following-btn"
                  title={
                    collectionsHidden ? '该用户已隐藏关注与粉丝列表' : undefined
                  }
                  aria-label={
                    collectionsHidden
                      ? '关注（该用户已隐藏关注与粉丝列表）'
                      : undefined
                  }
                  onClick={() => handleOpenFollows('following')}
                  className={cn(
                    'flex items-baseline gap-1.5 transition-colors',
                    collectionsHidden
                      ? 'cursor-not-allowed opacity-75'
                      : 'hover:text-accent-text',
                  )}
                >
                  <span className="font-bold text-ink-primary tabular-nums">
                    {profile.followingCount}
                  </span>
                  <span className="text-xs text-ink-secondary">关注</span>
                </button>
                <button
                  type="button"
                  disabled={collectionsHidden}
                  data-testid="profile-followers-btn"
                  title={
                    collectionsHidden ? '该用户已隐藏关注与粉丝列表' : undefined
                  }
                  aria-label={
                    collectionsHidden
                      ? '粉丝（该用户已隐藏关注与粉丝列表）'
                      : undefined
                  }
                  onClick={() => handleOpenFollows('followers')}
                  className={cn(
                    'flex items-baseline gap-1.5 transition-colors',
                    collectionsHidden
                      ? 'cursor-not-allowed opacity-75'
                      : 'hover:text-accent-text',
                  )}
                >
                  <span className="font-bold text-ink-primary tabular-nums">
                    {profile.followersCount}
                  </span>
                  <span className="text-xs text-ink-secondary">粉丝</span>
                </button>
                {collectionsHidden && (
                  <span
                    data-testid="profile-collections-hidden-hint"
                    className="text-xs text-ink-muted"
                  >
                    该用户已隐藏关注与粉丝列表
                  </span>
                )}
              </div>
            );
          })()}

          {(() => {
            if (
              profile.isSelf ||
              profile.isBlockedByMe ||
              profile.hasBlockedMe ||
              isProfileCollectionsHiddenForViewer(profile)
            ) {
              return null;
            }
            const summary = getKnownFollowersSummaryParts(
              profile.knownFollowers,
              profile.knownFollowersCount,
            );
            if (!summary) return null;
            const previewAvatars = (profile.knownFollowers ?? []).slice(0, 3);
            return (
              <button
                type="button"
                data-testid="profile-known-followers-bar"
                onClick={() => handleOpenFollows('known-followers')}
                className="group -mx-2.5 mt-3 flex w-[calc(100%+1.25rem)] items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-subtle"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {previewAvatars.length > 0 && (
                    <div className="flex shrink-0 -space-x-2">
                      {previewAvatars.map((kf) => (
                        <AvatarBadge
                          key={kf.id}
                          nickname={kf.nickname}
                          seed={kf.avatarSeed}
                          avatarUrl={kf.avatarUrl}
                          size="sm"
                          className="ring-2 ring-surface"
                        />
                      ))}
                    </div>
                  )}
                  <span className="truncate text-xs text-ink-secondary transition-colors group-hover:text-ink-primary">
                    {summary.items.length === 0 ? (
                      <>
                        你关注的{' '}
                        <span className="font-medium tabular-nums text-ink-primary">
                          {summary.totalCount}
                        </span>{' '}
                        人也关注了 TA
                      </>
                    ) : (
                      <>
                        你关注的{' '}
                        {summary.items.map((item, idx) => (
                          <React.Fragment key={item.id}>
                            {idx > 0 && '、'}
                            <span className="font-medium text-ink-primary">
                              {item.nickname}
                            </span>
                          </React.Fragment>
                        ))}
                        {summary.showEtcCount ? (
                          <>
                            {' '}
                            等{' '}
                            <span className="tabular-nums">
                              {summary.totalCount}
                            </span>{' '}
                            人也关注了 TA
                          </>
                        ) : (
                          ' 也关注了 TA'
                        )}
                      </>
                    )}
                  </span>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5" />
              </button>
            );
          })()}
        </div>
      </section>

      {/* Activity Tabs or Blocked Isolation Placeholder */}
      {isProfileBlocked ? (
        <section
          data-testid="profile-blocked-placeholder"
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface/80 px-6 py-14 text-center shadow-sm"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
            <Shield className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-ink-primary">
            {profile.isBlockedByMe
              ? '已隐藏该用户的动态'
              : '暂时无法查看对方动态'}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
            {profile.isBlockedByMe
              ? !(
                  profile.isDirectlyBlockedByMe ??
                  (profile.blockedByModerationLists?.length ?? 0) === 0
                ) && (profile.blockedByModerationLists?.length ?? 0) > 0
                ? '当前处于治理名单拉黑状态，该用户的历史发帖、媒体及互动记录不会展示。如需恢复查看，可前往上方治理名单详情页调整订阅设置。'
                : '当前处于拉黑状态，该用户的历史发帖、媒体及互动记录不会展示。如需恢复查看，可点击上方横幅解除拉黑。'
              : '由于对方的隐私与安全设置，你无法查看该用户的历史发帖、媒体及互动记录。'}
          </p>
        </section>
      ) : (
        <Tabs.Root
          value={effectiveTab}
          onValueChange={(v) => setActiveTab(v as ActivityTab)}
          className="space-y-4"
        >
          {/* Endorsed Accounts Section (Compact horizontal cards near Featured Tags) */}
          {(() => {
            const endorsedAccounts = profile.endorsedAccounts ?? [];
            if (endorsedAccounts.length === 0) {
              if (!profile.isSelf || endorsedGuideDismissed) return null;
              return (
                <div
                  data-testid="profile-endorsed-accounts-empty-guide"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-line-strong bg-surface/80 px-3.5 py-2.5 text-xs text-ink-muted shadow-sm"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>
                      点击「管理推荐账号」搜索添加已关注创作者，或在他人主页菜单中点击「推荐到我的主页」即可在此展示。
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      data-testid="profile-endorsed-accounts-manage-btn"
                      onClick={() => setEndorsedAccountsDialogOpen(true)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent-text transition hover:bg-accent-soft/70"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      管理推荐账号
                    </button>
                    <button
                      type="button"
                      data-testid="profile-endorsed-accounts-empty-guide-dismiss"
                      aria-label="不再提示"
                      title="不再提示"
                      onClick={() => {
                        dismissEndorsedGuide(profile.id);
                        setEndorsedGuideDismissed(true);
                      }}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <section
                data-testid="profile-endorsed-accounts-section"
                aria-label="精选推荐账号"
                className="rounded-2xl border border-line-subtle bg-surface p-3 shadow-sm"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles
                      className="h-3.5 w-3.5 text-accent-text"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-ink-secondary">
                      精选推荐账号
                    </span>
                    <span className="rounded-full bg-surface-subtle px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-ink-muted">
                      {endorsedAccounts.length}
                    </span>
                  </div>
                  {profile.isSelf && (
                    <button
                      type="button"
                      data-testid="profile-endorsed-accounts-manage-btn"
                      onClick={() => setEndorsedAccountsDialogOpen(true)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent-text transition hover:bg-accent-soft/70"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      管理
                    </button>
                  )}
                </div>

                <div
                  data-testid="profile-endorsed-accounts-list"
                  className="flex gap-2.5 overflow-x-auto pb-1"
                >
                  {endorsedAccounts.map((item) => {
                    const isMe = currentUser?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        data-testid={`profile-endorsed-account-card-${item.id}`}
                        className="flex w-56 shrink-0 flex-col justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle/60 p-2.5 transition hover:border-accent/40 hover:bg-surface-subtle"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile(item.id)}
                          className="flex min-w-0 items-start gap-2 text-left"
                        >
                          <AvatarBadge
                            nickname={item.nickname}
                            seed={item.avatarSeed}
                            avatarUrl={item.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-xs font-semibold text-ink-primary">
                                {item.nickname}
                              </span>
                              {item.isOfficial && (
                                <OfficialBadge label={item.officialBadge} />
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                              {item.bio || '这个人很懒，还没有填写简介'}
                            </p>
                          </div>
                        </button>

                        {!isMe && (
                          <div className="flex justify-end">
                            <FollowActionButton
                              isFollowing={Boolean(item.isFollowing)}
                              isRequested={Boolean(
                                !item.isFollowing &&
                                  (item.hasRequestedFollow ||
                                    item.followRequestStatus === 'pending'),
                              )}
                              isPrivate={Boolean(item.isPrivate)}
                              pending={isFollowPending(item.id)}
                              dataTestId={`profile-endorsed-follow-btn-${item.id}`}
                              size="sm"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleEndorsedCardFollow(item);
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Compact Featured Tags & In-Page Search Toolbar */}
          {(() => {
            const hasFeaturedTags = Boolean(
              profile.featuredTags && profile.featuredTags.length > 0,
            );
            return (
              <div
                data-testid="profile-search-bar"
                className="rounded-2xl border border-line-subtle bg-surface p-3 shadow-sm"
              >
                {hasFeaturedTags && profile.featuredTags && (
                  <section
                    data-testid="profile-featured-tags-bar"
                    aria-label="精选话题"
                    className="mb-2.5 border-b border-line-subtle/70 pb-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 pr-1 text-xs font-semibold text-ink-secondary">
                          <Hash
                            className="h-3.5 w-3.5 text-accent-text"
                            aria-hidden="true"
                          />
                          <span>精选话题</span>
                        </span>
                        {profile.featuredTags.map((item) => {
                          const isSelected =
                            selectedFeaturedTag !== null &&
                            selectedFeaturedTag.toLowerCase() ===
                              item.tag.toLowerCase();
                          return (
                            <button
                              key={item.tag}
                              type="button"
                              data-testid={`profile-featured-tag-${item.tag}`}
                              aria-pressed={isSelected}
                              onClick={() => handleToggleFeaturedTag(item.tag)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition',
                                isSelected
                                  ? 'border-accent bg-accent text-accent-foreground shadow-sm'
                                  : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-accent/45 hover:bg-accent-soft/60 hover:text-accent-text',
                              )}
                            >
                              <span>#{item.tag}</span>
                              <span
                                className={cn(
                                  'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                                  isSelected
                                    ? 'bg-white/20 text-accent-foreground'
                                    : 'bg-surface text-ink-muted',
                                )}
                              >
                                {item.postsCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {profile.isSelf && (
                        <button
                          type="button"
                          data-testid="profile-featured-tags-manage-btn"
                          onClick={() => setFeaturedTagsDialogOpen(true)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent-text transition hover:bg-accent-soft/70"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          管理
                        </button>
                      )}
                    </div>
                  </section>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <ProfileSearchInput
                    userId={userId}
                    resetNonce={searchResetNonce}
                    profileNickname={profile.nickname}
                    effectiveTab={effectiveTab}
                    onEnsureSearchableTab={handleEnsureSearchableTab}
                    onDebouncedQueryChange={setDebouncedSearchQuery}
                  />

                  {profile.isSelf && !hasFeaturedTags && (
                    <button
                      type="button"
                      data-testid="profile-featured-tags-manage-btn"
                      aria-label="添加精选话题"
                      title="添加精选话题"
                      onClick={() => setFeaturedTagsDialogOpen(true)}
                      className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-line-subtle bg-surface-subtle px-2.5 text-xs font-medium text-ink-secondary transition hover:border-accent/45 hover:bg-accent-soft/60 hover:text-accent-text"
                    >
                      <Hash className="h-3.5 w-3.5 text-accent-text" />
                      <span>精选话题</span>
                    </button>
                  )}

                  {isFilteringActive && (
                    <div
                      data-testid="profile-search-active-summary"
                      className="flex flex-wrap items-center justify-between gap-2 sm:justify-end"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
                        {selectedFeaturedTag && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-text">
                            #{selectedFeaturedTag}
                          </span>
                        )}
                        {debouncedSearchQuery && (
                          <span className="max-w-[160px] truncate rounded-full bg-surface-muted px-2.5 py-0.5 font-medium text-ink-primary">
                            “{debouncedSearchQuery}”
                          </span>
                        )}
                        {isSearchableProfileTab(effectiveTab) &&
                          !activity.loading && (
                            <span className="text-[11px] text-ink-muted tabular-nums">
                              共 {activity.total} 条
                            </span>
                          )}
                        {!isSearchableProfileTab(effectiveTab) && (
                          <span className="text-[11px] text-ink-muted">
                            筛选仅作用于发帖与媒体
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid="profile-search-reset-btn"
                        onClick={handleResetProfileSearch}
                        className="h-8 gap-1 rounded-xl px-2.5 text-xs"
                      >
                        <RotateCcw className="h-3 w-3" />
                        重置筛选
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          <Tabs.List className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-line-subtle bg-surface p-1.5 shadow-sm">
            {[
              {
                value: 'posts' as const,
                label: '历史发帖',
                count: profile.postsCount,
                icon: FileText,
              },
              {
                value: 'media' as const,
                label: '媒体',
                count: profile.mediaCount ?? 0,
                icon: ImageIcon,
              },
              {
                value: 'likes' as const,
                label: '点赞',
                count: profile.likesCount,
                icon: Heart,
              },
              ...(profile.isSelf
                ? [
                    {
                      value: 'bookmarks' as const,
                      label: '收藏',
                      count: profile.bookmarksCount ?? 0,
                      icon: Bookmark,
                    },
                  ]
                : []),
              {
                value: 'comments' as const,
                label: '评论',
                count: profile.commentsCount,
                icon: MessageCircle,
              },
              {
                value: 'replies' as const,
                label: '回复',
                count: profile.repliesCount,
                icon: CornerDownRight,
              },
              {
                value: 'starter-packs' as const,
                label: '关注包',
                count: profile.starterPacksCount ?? 0,
                icon: Sparkles,
              },
              {
                value: 'lists' as const,
                label: '列表',
                count: profile.publicListsCount ?? 0,
                icon: List,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <Tabs.Trigger
                  key={tab.value}
                  value={tab.value}
                  data-testid={`profile-tab-${tab.value}`}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition',
                    'data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-sm',
                    'data-[state=inactive]:text-ink-secondary data-[state=inactive]:hover:bg-surface-muted',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span className="opacity-70 tabular-nums">({tab.count})</span>
                </Tabs.Trigger>
              );
            })}
          </Tabs.List>

          {effectiveTab === 'starter-packs' ? (
            <LazySectionBoundary
              resetKeys={[profile.id, effectiveTab, refreshKey]}
              title="新手包列表加载失败"
              description="新手包标签页加载异常，你可以重试或切换其他标签继续浏览。"
              fallback={
                <div className="flex h-48 items-center justify-center rounded-2xl border border-line-subtle bg-surface">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                </div>
              }
            >
              <ProfileStarterPacksTab
                profileUserId={profile.id}
                isSelf={profile.isSelf}
                refreshKey={refreshKey}
                onOpenStarterPack={(packId) => {
                  if (onOpenStarterPack) {
                    onOpenStarterPack(packId);
                  } else {
                    window.location.assign(
                      `/starter-packs/${encodeURIComponent(packId)}`,
                    );
                  }
                }}
                onCountChanged={(count) => {
                  setProfile((prev) =>
                    prev ? { ...prev, starterPacksCount: count } : prev,
                  );
                }}
                onToast={onToast}
              />
            </LazySectionBoundary>
          ) : effectiveTab === 'lists' ? (
            <LazySectionBoundary
              resetKeys={[profile.id, effectiveTab, refreshKey]}
              title="公开列表加载失败"
              description="列表标签页加载异常，你可以重试或切换其他标签继续浏览。"
              fallback={
                <div className="flex h-48 items-center justify-center rounded-2xl border border-line-subtle bg-surface">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                </div>
              }
            >
              <ProfileListsTab
                profileUserId={profile.id}
                isSelf={profile.isSelf}
                refreshKey={refreshKey}
                onOpenCuratedList={(listId) => {
                  if (onOpenCuratedList) {
                    onOpenCuratedList(listId);
                  } else {
                    window.location.assign(
                      `/lists/${encodeURIComponent(listId)}`,
                    );
                  }
                }}
                onManageOwnLists={onManageOwnLists}
                onCountChanged={(count) => {
                  setProfile((prev) =>
                    prev ? { ...prev, publicListsCount: count } : prev,
                  );
                }}
                onToast={onToast}
              />
            </LazySectionBoundary>
          ) : activity.loading || loadedTab !== effectiveTab ? (
            <div className="flex h-48 items-center justify-center rounded-2xl border border-line-subtle bg-surface">
              <Loader2 className="h-6 w-6 animate-spin text-accent" />
            </div>
          ) : activity.error ? (
            <Banner
              variant="danger"
              className="flex flex-col items-center justify-center rounded-3xl bg-surface py-12 text-center"
            >
              <p className="text-sm text-danger-fg">{activity.error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadActivity(effectiveTab)}
                className="mt-3"
              >
                重新加载
              </Button>
            </Banner>
          ) : (
            <>
              {effectiveTab === 'posts' && (
                <ProfilePostListTab
                  value="posts"
                  emptyText={
                    isFilteringActive
                      ? '没有找到符合当前筛选条件的动态'
                      : '还没有发布过图文动态'
                  }
                  emptyAction={renderFilterEmptyResetButton(
                    'profile-search-empty-reset-btn',
                  )}
                  posts={activity.items as PostItem[]}
                  pagination={activityPagination}
                  profileUserId={profile.id}
                  currentUserPinnedCount={
                    profile.isSelf
                      ? (profile.pinnedPostIds?.length ??
                        (profile.pinnedPostId ? 1 : 0))
                      : currentUser?.pinnedPostIds?.length
                  }
                  {...sharedPostCardProps}
                  onTogglePin={profile.isSelf ? handleTogglePinPost : undefined}
                  pinnedPostIds={
                    !isFilteringActive
                      ? (profile.pinnedPostIds ??
                        (profile.pinnedPostId ? [profile.pinnedPostId] : []))
                      : undefined
                  }
                  movingPinAction={movingPinAction}
                  pinReorderAnnouncement={pinReorderAnnouncement}
                  onMovePinnedPost={
                    profile.isSelf && !isFilteringActive
                      ? handleMovePinnedPost
                      : undefined
                  }
                />
              )}

              {effectiveTab === 'media' && (
                <ProfileMediaGridTab
                  userId={profile.id}
                  currentUser={currentUser}
                  posts={activity.items as PostItem[]}
                  emptyText={
                    isFilteringActive
                      ? '没有找到符合当前筛选条件的含图动态'
                      : '还没有发布过含图动态'
                  }
                  emptyAction={renderFilterEmptyResetButton(
                    'profile-media-search-empty-reset-btn',
                  )}
                  onOpenPost={onOpenPost}
                  pagination={activityPagination}
                />
              )}

              {effectiveTab === 'likes' && (
                <ProfilePostListTab
                  value="likes"
                  emptyText="还没有点赞过图文"
                  posts={activity.items as PostItem[]}
                  pagination={activityPagination}
                  {...sharedPostCardProps}
                />
              )}

              {effectiveTab === 'bookmarks' && profile.isSelf && (
                <ProfilePostListTab
                  value="bookmarks"
                  emptyText="还没有收藏过动态，去动态列表点击收藏吧"
                  posts={activity.items as PostItem[]}
                  pagination={activityPagination}
                  {...sharedPostCardProps}
                />
              )}

              {effectiveTab === 'comments' && (
                <Tabs.Content value="comments">
                  {activity.items.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-line-strong bg-surface/70 py-14 text-center text-sm text-ink-muted">
                      还没有发表过评论
                    </div>
                  ) : (
                    <div>
                      <ul className="space-y-3">
                        {(activity.items as CommentActivityItem[]).map(
                          (item) => (
                            <KeyboardActivatableActivityItem
                              key={item.id}
                              onActivate={() => onOpenPost(item.postId)}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                                <ProtectedSummaryText
                                  prefix="评论了动态："
                                  text={item.postContentPreview}
                                  contentWarning={item.postContentWarning}
                                  className="min-w-0 font-medium text-ink-secondary truncate"
                                />
                                <span className="shrink-0">
                                  {formatRelativeTime(item.createdAt)}
                                </span>
                              </div>
                              <p className="mt-2 text-sm text-ink-primary whitespace-pre-wrap">
                                {item.content}
                              </p>
                            </KeyboardActivatableActivityItem>
                          ),
                        )}
                      </ul>
                      <ActivityLoadMoreFooter pagination={activityPagination} />
                    </div>
                  )}
                </Tabs.Content>
              )}

              {effectiveTab === 'replies' && (
                <Tabs.Content value="replies">
                  {activity.items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line-strong bg-surface/70 py-14 text-center text-sm text-ink-muted">
                      还没有回复记录
                    </div>
                  ) : (
                    <div>
                      <ul className="space-y-2.5">
                        {(activity.items as ReplyActivityItem[]).map((item) => (
                          <KeyboardActivatableActivityItem
                            key={item.id}
                            onActivate={() => onOpenPost(item.postId)}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={cn(
                                    'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                    item.direction === 'sent'
                                      ? 'border-info-border bg-info-bg text-info-fg'
                                      : 'border-success-border bg-success-bg text-success-fg',
                                  )}
                                >
                                  {item.direction === 'sent' ? (
                                    <ArrowUpRight className="h-3 w-3" />
                                  ) : (
                                    <ArrowDownLeft className="h-3 w-3" />
                                  )}
                                  {item.direction === 'sent'
                                    ? '发出回复'
                                    : '收到回复'}
                                </span>
                                <span className="truncate text-xs font-medium text-ink-secondary">
                                  {item.author.nickname}
                                  {item.replyToUser
                                    ? ` 回复 @${item.replyToUser.nickname}`
                                    : ''}
                                </span>
                              </div>
                              <span className="shrink-0 text-xs text-ink-muted">
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>

                            <p className="mt-2 text-sm text-ink-primary whitespace-pre-wrap">
                              {item.content}
                            </p>

                            <div className="mt-2.5 rounded-xl bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
                              <span className="line-clamp-1">
                                原评论：{item.parentCommentContent}
                              </span>
                              <ProtectedSummaryText
                                prefix="来源动态："
                                text={item.postContentPreview}
                                contentWarning={item.postContentWarning}
                                className="mt-0.5 block font-medium text-ink-primary truncate"
                              />
                            </div>
                          </KeyboardActivatableActivityItem>
                        ))}
                      </ul>
                      <ActivityLoadMoreFooter pagination={activityPagination} />
                    </div>
                  )}
                </Tabs.Content>
              )}
            </>
          )}
        </Tabs.Root>
      )}

      {/* Following / Followers Modal */}
      <Dialog
        open={Boolean(followsModalType)}
        onOpenChange={(v) => {
          if (!v) {
            closeFollowsModal();
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {followsModalType === 'following'
                ? '关注列表'
                : followsModalType === 'followers'
                  ? '粉丝列表'
                  : '共同关注'}
            </DialogTitle>
            <DialogDescription>
              {followsModalType === 'known-followers'
                ? `你关注的人中也关注了 ${profile.nickname} 的用户`
                : `${profile.nickname} 的社交关系`}
            </DialogDescription>
          </DialogHeader>

          {isFollowsSearchableModal && !followsHiddenByServer && (
            <div className="mt-3 space-y-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={followsSearchInput}
                  onChange={(e) => setFollowsSearchInput(e.target.value)}
                  placeholder="搜索昵称或简介..."
                  maxLength={64}
                  data-testid="follows-modal-search-input"
                  aria-label="搜索昵称或简介"
                  className="h-9 w-full rounded-xl border border-line-subtle bg-surface-subtle pl-8 pr-8 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                {followsSearchInput.length > 0 && (
                  <button
                    type="button"
                    data-testid="follows-modal-search-clear-btn"
                    aria-label="清空搜索词"
                    onClick={() => {
                      setFollowsSearchInput('');
                      setFollowsDebouncedQuery('');
                    }}
                    className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {currentUser && (
                <div
                  role="tablist"
                  aria-label="关系筛选"
                  data-testid="follows-modal-relation-tabs"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { value: 'all', label: '全部' },
                      { value: 'mutual', label: '互相关注' },
                      { value: 'not_following_back', label: '未回关' },
                    ] as const
                  ).map((tab) => {
                    const active = followsRelationFilter === tab.value;
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`follows-modal-relation-${tab.value}`}
                        onClick={() => setFollowsRelationFilter(tab.value)}
                        className={cn(
                          'inline-flex items-center rounded-full px-3 py-1 text-xs font-medium transition',
                          active
                            ? 'bg-accent text-accent-foreground shadow-sm'
                            : 'bg-surface-subtle text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {follows.loading ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : follows.error ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-xs font-medium text-danger-fg">
                {follows.error}
              </p>
              {followsModalType && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void follows.loadInitial()}
                  className="mt-3 h-8 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新加载
                </Button>
              )}
            </div>
          ) : followsHiddenByServer ? (
            <p
              data-testid="follows-modal-hidden-notice"
              className="py-10 text-center text-sm text-ink-muted"
            >
              该用户已隐藏关注与粉丝列表
            </p>
          ) : follows.items.length === 0 ? (
            hasActiveFollowsFilter ? (
              <div
                data-testid="follows-modal-empty-filtered"
                className="flex flex-col items-center justify-center gap-3 py-10 text-center"
              >
                <p className="text-sm text-ink-muted">没有匹配的账号</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="follows-modal-filter-reset-btn"
                  onClick={resetFollowsModalFilters}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  重置筛选
                </Button>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-ink-muted">
                {followsModalType === 'following'
                  ? '还没有关注任何人'
                  : followsModalType === 'followers'
                    ? '还没有粉丝'
                    : '暂无共同关注'}
              </p>
            )
          ) : (
            <div
              ref={followsListScrollRef}
              className="mt-3 max-h-80 overflow-y-auto pr-1"
            >
              <ul className="space-y-2.5">
                {follows.items.map((u) => {
                  const isSelfItem = currentUser?.id === u.id;
                  const pending = isFollowPending(u.id);
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: Interactive user row contains a nested follow button
                    <li
                      key={u.id}
                      tabIndex={0}
                      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: User row supports keyboard activation alongside nested follow button
                      role="button"
                      onClick={() => {
                        closeFollowsModal();
                        onOpenUserProfile(u.id);
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.key === 'Enter' || e.key === ' ')
                        ) {
                          e.preventDefault();
                          closeFollowsModal();
                          onOpenUserProfile(u.id);
                        }
                      }}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface-subtle p-3 transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AvatarBadge
                          nickname={u.nickname}
                          seed={u.avatarSeed}
                          avatarUrl={u.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-ink-primary">
                              {u.nickname}
                            </p>
                            {u.isPrivate && (
                              <span
                                data-testid="follows-modal-private-badge"
                                title="私密账号：新关注需经本人手动审批"
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-text"
                              >
                                <Lock className="h-2.5 w-2.5" />
                                私密
                              </span>
                            )}
                            {u.isOfficial && (
                              <OfficialBadge label={u.officialBadge} />
                            )}
                            {!isSelfItem &&
                              (u.isFollowing && u.followsYou ? (
                                <span
                                  data-testid="follows-modal-relation-badge"
                                  className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text"
                                >
                                  互相关注
                                </span>
                              ) : u.followsYou ? (
                                <span
                                  data-testid="follows-modal-relation-badge"
                                  className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent-text"
                                >
                                  关注了你
                                </span>
                              ) : null)}
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            {u.bio || '暂无个人简介'}
                          </p>
                        </div>
                      </div>
                      {!isSelfItem && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <FollowActionButton
                            isFollowing={u.isFollowing}
                            isRequested={Boolean(
                              !u.isFollowing && u.hasRequestedFollow,
                            )}
                            isPrivate={Boolean(u.isPrivate)}
                            followsYou={Boolean(u.followsYou)}
                            pending={pending}
                            stopKeyDownPropagation
                            testIdMap={{
                              following: 'follows-modal-following-btn',
                              requested: 'follows-modal-follow-pending-btn',
                              requestFollow: 'follows-modal-request-follow-btn',
                              follow: 'follows-modal-follow-btn',
                            }}
                            onClick={(e) => void handleToggleModalFollow(u, e)}
                            className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold"
                          />
                          {followsModalType === 'followers' &&
                            Boolean(profile?.isSelf) && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                data-testid="follows-modal-remove-follower-btn"
                                aria-label={`移除粉丝 ${u.nickname}`}
                                disabled={removingFollowerId === u.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRemoveFollowerError(null);
                                  setRemoveFollowerTarget(u);
                                }}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                }}
                                className="h-7 shrink-0 rounded-full px-2.5 text-[11px] font-medium text-ink-muted hover:border-danger-border hover:bg-danger-bg/60 hover:text-danger-fg"
                              >
                                {removingFollowerId === u.id
                                  ? '移除中...'
                                  : '移除粉丝'}
                              </Button>
                            )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <LoadMoreFooter
                compact
                loadedCount={follows.items.length}
                total={follows.total}
                hasMore={follows.hasMore}
                loadingMore={follows.loadingMore}
                error={follows.loadMoreError}
                onLoadMore={follows.loadMore}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {Boolean(cropSrc) && (
        <LazyDialogBoundary
          resetKeys={[cropSrc, cropMode]}
          onClose={() => {
            if (cropSrc) URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
        >
          <ImageCropDialog
            open={Boolean(cropSrc)}
            imageSrc={cropSrc}
            mode={cropMode}
            fileName={cropFileName}
            onClose={() => {
              if (cropSrc) URL.revokeObjectURL(cropSrc);
              setCropSrc(null);
            }}
            onConfirm={handleImageCropped}
          />
        </LazyDialogBoundary>
      )}

      {confirmBlockOpen && (
        <LazyDialogBoundary
          resetKeys={[confirmBlockOpen, profile.id]}
          onClose={() => {
            if (!safetyBusy) {
              setConfirmBlockOpen(false);
              setSafetyError(null);
            }
          }}
        >
          <LazyConfirmDialog
            open={confirmBlockOpen}
            onOpenChange={(open) => {
              if (!open && safetyBusy) return;
              setConfirmBlockOpen(open);
              if (!open) setSafetyError(null);
            }}
            title={`确认拉黑 ${profile.nickname}？`}
            description="拉黑后将自动解除双方关注关系，阻断后续私信、评论与通知，并在动态流和私信列表中隐藏对方内容。"
            confirmLabel="确认拉黑"
            loading={safetyBusy}
            error={safetyError}
            testId="profile-block-confirm-dialog"
            onConfirm={async () => {
              if (safetyBusy) return;
              setSafetyBusy(true);
              setSafetyError(null);
              try {
                const res = await api.blockUser(profile.id);
                invalidateUserHoverCardCache(profile.id);
                setProfile((prev) =>
                  prev
                    ? applyBlockedProfileState(prev, {
                        followersCount: res.followersCount,
                        followingCount: res.followingCount,
                      })
                    : prev,
                );
                emitSafetySync({
                  userId: profile.id,
                  action: 'block',
                  nickname: profile.nickname,
                });
                setConfirmBlockOpen(false);
                onToast?.(`已拉黑 ${profile.nickname}`);
              } catch (err) {
                setSafetyError(
                  err instanceof ApiError ? err.message : '拉黑失败',
                );
              } finally {
                setSafetyBusy(false);
              }
            }}
          />
        </LazyDialogBoundary>
      )}

      {removeFollowerTarget && (
        <LazyDialogBoundary
          resetKeys={[removeFollowerTarget.id, profile.id]}
          onClose={() => {
            if (!removingFollowerId) {
              setRemoveFollowerTarget(null);
              setRemoveFollowerError(null);
            }
          }}
        >
          <LazyConfirmDialog
            open={Boolean(removeFollowerTarget)}
            onOpenChange={(open) => {
              if (!open && removingFollowerId) return;
              if (!open) {
                setRemoveFollowerTarget(null);
                setRemoveFollowerError(null);
              }
            }}
            title={`确认移除粉丝 ${removeFollowerTarget.nickname}？`}
            description="移除后对方将不再关注你；此操作不会拉黑对方，也不会取消你对对方的关注。"
            confirmLabel="确认移除"
            loading={removingFollowerId === removeFollowerTarget.id}
            error={removeFollowerError}
            testId="profile-remove-follower-confirm-dialog"
            onConfirm={async () => {
              if (!removeFollowerTarget || removingFollowerId) return;
              const target = removeFollowerTarget;
              setRemovingFollowerId(target.id);
              setRemoveFollowerError(null);
              try {
                const res = await api.removeFollower(target.id);
                invalidateUserHoverCardCache(target.id);
                follows.removeItem(target.id, true);
                setProfile((prev) =>
                  prev?.isSelf
                    ? {
                        ...prev,
                        followersCount: res.followersCount,
                      }
                    : prev,
                );
                setRemoveFollowerTarget(null);
                onToast?.(`已移除粉丝 ${target.nickname}`);
              } catch (err) {
                setRemoveFollowerError(
                  err instanceof ApiError
                    ? err.message
                    : '移除粉丝失败，请稍后重试',
                );
              } finally {
                setRemovingFollowerId(null);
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
            onMuted={({ muteNotifications, expiresAt, nickname }) => {
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      isMutedByMe: true,
                      isDirectlyMutedByMe: true,
                      muteNotifications,
                      muteExpiresAt: expiresAt,
                    }
                  : prev,
              );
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
            onQuickMuted={() => {
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      isMutedByMe: true,
                      isDirectlyMutedByMe: true,
                      muteNotifications: true,
                    }
                  : prev,
              );
            }}
            onQuickBlocked={() => {
              setProfile((prev) =>
                prev ? applyBlockedProfileState(prev) : prev,
              );
            }}
            onViewReports={
              onOpenSafetyLists ? () => onOpenSafetyLists('reports') : undefined
            }
          />
        </LazyDialogBoundary>
      )}

      {profile.isSelf && featuredTagsDialogOpen && (
        <Dialog
          open={featuredTagsDialogOpen}
          onOpenChange={setFeaturedTagsDialogOpen}
        >
          <DialogContent
            data-testid="profile-featured-tags-dialog"
            className="max-h-[85vh] overflow-y-auto sm:max-w-lg"
          >
            <DialogHeader>
              <DialogTitle>管理个人主页精选话题</DialogTitle>
              <DialogDescription>
                添加你希望置顶展示的话题标签，访客点击即可在主页内快速筛选对应动态。
              </DialogDescription>
            </DialogHeader>
            <div className="mt-3">
              <LazySectionBoundary
                resetKeys={[profile.id, featuredTagsDialogOpen]}
                title="精选话题管理加载失败"
                description="精选话题管理模块暂时无法加载，你可以重试或刷新页面。"
                fallback={
                  <div className="flex h-32 items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-accent" />
                  </div>
                }
              >
                <LazyFeaturedTagsManager
                  active={featuredTagsDialogOpen}
                  userId={profile.id}
                  initialTags={profile.featuredTags}
                  onChanged={(nextTags) => {
                    applyFeaturedTagsUpdate(nextTags, profile.id);
                  }}
                  onToast={onToast}
                />
              </LazySectionBoundary>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {profile.isSelf && endorsedAccountsDialogOpen && (
        <Dialog
          open={endorsedAccountsDialogOpen}
          onOpenChange={setEndorsedAccountsDialogOpen}
        >
          <DialogContent
            data-testid="profile-endorsed-accounts-dialog"
            className="max-h-[85vh] overflow-y-auto sm:max-w-lg"
          >
            <DialogHeader>
              <DialogTitle>管理个人主页推荐账号</DialogTitle>
              <DialogDescription>
                搜索并添加已关注创作者到主页精选推荐，或调整展示顺序与移除推荐。
              </DialogDescription>
            </DialogHeader>
            <div className="mt-3">
              <LazySectionBoundary
                resetKeys={[profile.id, endorsedAccountsDialogOpen]}
                title="推荐账号管理加载失败"
                description="推荐账号管理模块暂时无法加载，你可以重试或刷新页面。"
                fallback={
                  <div className="flex h-32 items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-accent" />
                  </div>
                }
              >
                <LazyEndorsedAccountsManager
                  active={endorsedAccountsDialogOpen}
                  userId={profile.id}
                  initialAccounts={profile.endorsedAccounts}
                  onChanged={(nextAccounts) => {
                    applyEndorsedAccountsUpdate(nextAccounts, profile.id);
                  }}
                  onSelectUser={(targetId) => {
                    setEndorsedAccountsDialogOpen(false);
                    onOpenUserProfile(targetId);
                  }}
                  onToast={onToast}
                />
              </LazySectionBoundary>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {!profile.isSelf && addToListOpen && (
        <LazyDialogBoundary
          resetKeys={[addToListOpen, profile.id]}
          onClose={() => setAddToListOpen(false)}
        >
          <LazyAddToListDialog
            open={addToListOpen}
            onOpenChange={setAddToListOpen}
            targetUser={{ id: profile.id, nickname: profile.nickname }}
            onToast={onToast}
            onListsChanged={onUserListsChanged}
          />
        </LazyDialogBoundary>
      )}

      {qrShareDialogOpen && !profile.isBlockedByMe && !profile.hasBlockedMe && (
        <LazyDialogBoundary
          resetKeys={[qrShareDialogOpen, profile.id]}
          onClose={() => setQrShareDialogOpen(false)}
        >
          <LazyProfileQrShareDialog
            open={qrShareDialogOpen}
            onOpenChange={setQrShareDialogOpen}
            profile={profile}
            onToast={onToast}
          />
        </LazyDialogBoundary>
      )}
    </div>
  );
}

function areProfileViewPropsEqual(
  prev: ProfileViewProps,
  next: ProfileViewProps,
): boolean {
  if (
    prev.hidden &&
    next.hidden &&
    prev.userId === next.userId &&
    prev.refreshKey === next.refreshKey &&
    prev.postSync === next.postSync &&
    prev.shareSync === next.shareSync
  ) {
    return true;
  }
  const prevKeys = Object.keys(prev) as Array<keyof ProfileViewProps>;
  const nextKeys = Object.keys(next) as Array<keyof ProfileViewProps>;
  if (prevKeys.length !== nextKeys.length) {
    return false;
  }
  for (const key of prevKeys) {
    if (!Object.is(prev[key], next[key])) {
      return false;
    }
  }
  return true;
}

export function isProfileCollectionsHiddenForViewer(
  profile:
    | Pick<PublicUserProfile, 'hideCollections' | 'isSelf'>
    | null
    | undefined,
): boolean {
  return Boolean(profile?.hideCollections && !profile.isSelf);
}

export const ProfileView = React.memo(
  ProfileViewInner,
  areProfileViewPropsEqual,
);
