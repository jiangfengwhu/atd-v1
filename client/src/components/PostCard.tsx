import {
  formatLanguageLabel,
  formatLanguageShortLabel,
} from '@shared/languages';
import {
  formatPinnedBadgeLabel,
  formatPinnedQuotaFullMessage,
  MAX_PINNED_POSTS,
} from '@shared/pinned-posts';
import {
  AtSign,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FolderPlus,
  Globe,
  Hash,
  Heart,
  History,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Repeat2,
  Share2,
  UserCheck,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { HashtagText } from '@/components/HashtagText';
import { LinkPreview } from '@/components/LinkPreview';
import { OfficialBadge } from '@/components/OfficialBadge';
import {
  normalizePostImages,
  PostImagesGrid,
} from '@/components/PostImagesGrid';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import type { RepostMenuProps } from '@/components/RepostMenu';
import type { SafetyActionMenuProps } from '@/components/SafetyActionMenu';
import type { SharePostMenuProps } from '@/components/SharePostMenu';
import { TicketStatusBadge } from '@/components/TicketStatusBadge';
import type { ShowToastFn } from '@/components/ui/toast';
import type {
  PollSummary,
  PostItem,
  PostMentionItem,
  ShareChannel,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import { getPerfHook } from '@/lib/perfHook';
import type { PostCardAuthorAndSafetyCallbacks } from '@/lib/postCardActions';
import { parsePostContent } from '@/lib/postTextParser';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import { getReplyPolicyOption } from '@/lib/replyPolicy';
import {
  buildPostHref,
  buildTopicHref,
  buildUserHref,
  handleClientNavigation,
  isModifiedClick,
} from '@/lib/routes';
import { cn, formatRelativeTime, isPostEdited } from '@/lib/utils';

const loadPostPollCard = () => import('@/components/PostPollCard');
const loadRepostMenu = () => import('@/components/RepostMenu');
const loadSafetyActionMenu = () => import('@/components/SafetyActionMenu');
const loadSharePostMenu = () => import('@/components/SharePostMenu');

const LazyPostPollCard = React.lazy(() =>
  loadPostPollCard().then((m) => ({ default: m.PostPollCard })),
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

function LazyCardRepostMenu(props: RepostMenuProps) {
  const [activated, setActivated] = React.useState(false);
  const { post } = props;
  const reposted = Boolean(post.repostedByMe);
  const isFollowersOnly = post.visibility === 'followers';
  const totalCount = (post.repostsCount ?? 0) + (post.quotesCount ?? 0);

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        aria-label={
          isFollowersOnly
            ? '仅关注者动态（不可转发，仅限仅关注者引用）'
            : reposted
              ? '已转发，打开转发菜单'
              : '转发'
        }
        aria-haspopup="menu"
        aria-expanded={false}
        title={
          isFollowersOnly
            ? '仅关注者动态不支持转发，且不可公开引用'
            : (post.quoteDisabledReason ?? undefined)
        }
        data-testid={`repost-trigger-${post.id}`}
        onPointerEnter={() => {
          void loadRepostMenu();
        }}
        onFocus={() => {
          void loadRepostMenu();
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className={cn(
          'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
          isFollowersOnly
            ? 'text-ink-muted hover:bg-surface-subtle hover:text-ink-secondary'
            : reposted
              ? 'bg-success-bg font-semibold text-success-fg'
              : 'hover:bg-success-bg hover:text-success-fg',
        )}
      >
        <Repeat2 className="h-4 w-4" />
        <span className="tabular-nums">{totalCount}</span>
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <React.Suspense fallback={idleButton}>
      <LazyRepostMenu {...props} defaultOpen />
    </React.Suspense>
  );
}

function LazyCardSharePostMenu(props: SharePostMenuProps) {
  const [activated, setActivated] = React.useState(false);
  const { post } = props;

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        aria-label="分享"
        aria-haspopup="menu"
        aria-expanded={false}
        onPointerEnter={() => {
          void loadSharePostMenu();
        }}
        onFocus={() => {
          void loadSharePostMenu();
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg"
      >
        <Share2 className="h-4 w-4" />
        <span className="tabular-nums">{post.sharesCount ?? 0}</span>
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <React.Suspense fallback={idleButton}>
      <LazySharePostMenu {...props} defaultOpen />
    </React.Suspense>
  );
}

function LazyCardSafetyActionMenu(props: SafetyActionMenuProps) {
  const [activated, setActivated] = React.useState(false);
  const { ariaLabel = '更多操作', triggerTestId, triggerClassName } = props;

  const idleButton = (
    <div className="relative inline-flex">
      <button
        type="button"
        data-testid={triggerTestId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={false}
        onPointerEnter={() => {
          void loadSafetyActionMenu();
        }}
        onFocus={() => {
          void loadSafetyActionMenu();
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActivated(true);
        }}
        className={cn(
          'relative z-[1] inline-flex items-center justify-center rounded-full p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary',
          triggerClassName,
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
    </div>
  );

  if (!activated) {
    return idleButton;
  }

  return (
    <React.Suspense fallback={idleButton}>
      <LazySafetyActionMenu {...props} defaultOpen />
    </React.Suspense>
  );
}

interface PostCardProps extends PostCardAuthorAndSafetyCallbacks {
  post: PostItem;
  currentUserId?: string | null;
  isKeyboardFocused?: boolean;
  isPriorityLcp?: boolean;
  onOpen: (postId: string) => void;
  onToggleLike: (postId: string, e: React.MouseEvent) => void;
  onToggleBookmark?: (postId: string, e: React.MouseEvent) => void;
  onManageBookmarkCollections?: (post: PostItem, e: React.MouseEvent) => void;
  bookmarkCollectionNames?: string[];
  onToggleRepost?: (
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
  onShareViaDm?: (post: PostItem) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
  onOpenAuthor?: (userId: string) => void;
  onSelectTag?: (tag: string, e: React.MouseEvent) => void;
  onRequireAuth?: RequireAuthHandler;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  pinnedPosition?: number;
  pinnedCount?: number;
  currentUserPinnedCount?: number;
  movingPinnedDirection?: 'up' | 'down' | null;
  onMovePinnedPost?: (postId: string, direction: 'up' | 'down') => void;
}

export const PostCard = React.memo(function PostCard({
  post,
  currentUserId,
  isKeyboardFocused = false,
  isPriorityLcp = false,
  onOpen,
  onToggleLike,
  onToggleBookmark,
  onManageBookmarkCollections,
  bookmarkCollectionNames,
  onToggleRepost,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onToast,
  onOpenAuthor,
  onSelectTag,
  onAddAuthorToList,
  onToggleMuteThread,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeletePost,
  onTogglePin,
  onViewHistory,
  onRequireAuth,
  onPollUpdated,
  pinnedPosition,
  pinnedCount,
  currentUserPinnedCount,
  movingPinnedDirection = null,
  onMovePinnedPost,
}: PostCardProps) {
  getPerfHook()?.onPostCardRender?.(post.id);
  const postImages = React.useMemo(
    () =>
      normalizePostImages({
        images: post.images,
        imageUrl: post.imageUrl,
      }),
    [post.images, post.imageUrl],
  );
  const [failedImagesKey, setFailedImagesKey] = React.useState<string | null>(
    null,
  );
  const imagesKey = React.useMemo(
    () =>
      postImages.length > 0
        ? `${post.id}:${postImages.map((img) => img.url).join('|')}`
        : '',
    [post.id, postImages],
  );
  const handleAllImagesError = React.useCallback(() => {
    setFailedImagesKey(imagesKey);
  }, [imagesKey]);
  const allImagesFailed = Boolean(imagesKey && failedImagesKey === imagesKey);
  const [cwExpandedKey, setCwExpandedKey] = React.useState<string | null>(null);
  const [mutedWordExpandedKey, setMutedWordExpandedKey] = React.useState<
    string | null
  >(null);

  const filteredBy = post.filteredBy ?? [];
  const hasMutedWordWarning = filteredBy.length > 0;
  const mutedWordKeywords = React.useMemo(
    () => Array.from(new Set(filteredBy.map((item) => item.keyword))),
    [filteredBy],
  );
  const mutedWordKey = `${post.id}:${filteredBy.map((item) => item.ruleId).join(',')}`;
  const mutedWordExpanded = mutedWordExpandedKey === mutedWordKey;
  const mutedWordWarningText = React.useMemo(
    () =>
      mutedWordKeywords.length > 0
        ? `已命中屏蔽词「${mutedWordKeywords.join('、')}」`
        : '已命中屏蔽词规则',
    [mutedWordKeywords],
  );

  const contentWarning = (post.contentWarning ?? '').trim();
  const hasContentWarning = contentWarning.length > 0;
  const cwKey = `${post.id}:${contentWarning}`;
  const cwExpanded = cwExpandedKey === cwKey;

  const isAuthor = Boolean(currentUserId && currentUserId === post.author.id);
  const canTogglePin = isAuthor && !post.repostedBy && Boolean(onTogglePin);
  const hasAuthorActions =
    isAuthor &&
    Boolean(onEditPost || onDeletePost || canTogglePin || onToggleMuteThread);
  const hasOtherActions =
    !isAuthor &&
    Boolean(
      (Boolean(currentUserId) && Boolean(onAddAuthorToList)) ||
        (Boolean(currentUserId) && Boolean(onToggleMuteThread)) ||
        onMuteAuthor ||
        onBlockAuthor ||
        onReportPost,
    );
  const hasOverflowMenu = hasAuthorActions || hasOtherActions;

  const hasVisibilityBadge = Boolean(
    post.visibility && post.visibility !== 'public',
  );
  const hasReplyPolicyBadge = Boolean(
    post.replyPolicy && post.replyPolicy !== 'everyone',
  );
  const hasLanguageBadge = Boolean(post.language);
  const hasMetaBar =
    hasVisibilityBadge ||
    hasReplyPolicyBadge ||
    hasLanguageBadge ||
    Boolean(onManageBookmarkCollections);

  const handleSelectMention = React.useCallback(
    (mention: PostMentionItem) => {
      onOpenAuthor?.(mention.userId);
    },
    [onOpenAuthor],
  );

  const parsedContent = React.useMemo(
    () => parsePostContent(post.content, post.mentions),
    [post.content, post.mentions],
  );

  const fallbackTags = React.useMemo(() => {
    if (!post.tags || post.tags.length === 0) return [];
    return post.tags.filter((t) => !parsedContent.inlineTags.has(t));
  }, [post.tags, parsedContent.inlineTags]);

  const primaryPreviewUrl =
    post.primaryPreviewUrl || parsedContent.primaryPreviewUrl;
  const shouldFallbackToLinkPreview = Boolean(
    allImagesFailed && primaryPreviewUrl,
  );

  const postHref = buildPostHref(post.id);
  const authorHref = buildUserHref(post.author.id);
  const edited = isPostEdited(post);
  const threadCount = post.threadCount ?? 1;
  const hasThread = threadCount > 1;

  return (
    // biome-ignore lint/a11y/useSemanticElements: Interactive post card contains nested links and buttons
    <article
      tabIndex={0}
      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: Interactive post card supports keyboard activation alongside nested controls
      role="button"
      data-post-id={post.id}
      data-keyboard-focused={isKeyboardFocused ? 'true' : undefined}
      aria-label={`打开 ${post.author.nickname} 的动态`}
      onClick={(e) => {
        const interactiveEl =
          e.target instanceof Element
            ? e.target.closest(
                'a, button, [role="button"], [role="menu"], [role="dialog"], [data-poll-card="true"]',
              )
            : null;
        if (interactiveEl && interactiveEl !== e.currentTarget) {
          return;
        }
        if (window.getSelection()?.toString()) {
          return;
        }
        if (isModifiedClick(e)) {
          window.open(postHref, '_blank', 'noopener,noreferrer');
          return;
        }
        onOpen(post.id);
      }}
      onKeyDown={(e) => {
        if (
          e.target === e.currentTarget &&
          (e.key === 'Enter' || e.key === ' ')
        ) {
          e.preventDefault();
          onOpen(post.id);
        }
      }}
      className={cn(
        'relative group cursor-pointer rounded-2xl border border-line-subtle bg-surface px-4 py-3.5 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
        isKeyboardFocused && 'ring-2 ring-accent ring-offset-2',
      )}
    >
      {post.isPinned && (
        <div
          data-testid="pinned-post-badge"
          className="mb-2 flex items-center justify-between gap-2 pl-1 text-xs font-medium text-accent-text"
        >
          <div className="flex items-center gap-1.5">
            <Pin className="h-3.5 w-3.5 shrink-0" />
            <span>{formatPinnedBadgeLabel(pinnedPosition, pinnedCount)}</span>
          </div>
          {onMovePinnedPost &&
            pinnedCount !== undefined &&
            pinnedCount > 1 &&
            pinnedPosition !== undefined && (
              <div
                role="toolbar"
                aria-label="置顶顺序调整"
                data-testid={`pin-reorder-controls-${post.id}`}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                className="-my-2 -mr-1.5 flex items-center gap-2"
              >
                <button
                  type="button"
                  data-testid={`pin-move-up-${post.id}`}
                  aria-label="上移置顶"
                  aria-busy={movingPinnedDirection === 'up' || undefined}
                  title="上移置顶"
                  disabled={pinnedPosition <= 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMovePinnedPost(post.id, 'up');
                  }}
                  className="group/pinbtn inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line-subtle bg-surface transition-colors group-hover/pinbtn:bg-surface-muted group-hover/pinbtn:text-ink-primary">
                    {movingPinnedDirection === 'up' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-text" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid={`pin-move-down-${post.id}`}
                  aria-label="下移置顶"
                  aria-busy={movingPinnedDirection === 'down' || undefined}
                  title="下移置顶"
                  disabled={pinnedPosition >= pinnedCount - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMovePinnedPost(post.id, 'down');
                  }}
                  className="group/pinbtn inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line-subtle bg-surface transition-colors group-hover/pinbtn:bg-surface-muted group-hover/pinbtn:text-ink-primary">
                    {movingPinnedDirection === 'down' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-text" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              </div>
            )}
        </div>
      )}
      {post.repostedBy && (
        <div
          data-testid="reposted-by-banner"
          className="mb-2 flex items-center gap-1.5 pl-1 text-xs font-medium text-ink-muted"
        >
          <Repeat2 className="h-3.5 w-3.5 shrink-0 text-success-fg" />
          <a
            href={buildUserHref(post.repostedBy.userId)}
            onClick={(e) => {
              if (!onOpenAuthor || !post.repostedBy) return;
              e.stopPropagation();
              handleClientNavigation(e, () =>
                onOpenAuthor(post.repostedBy!.userId),
              );
            }}
            className="truncate hover:text-ink-primary hover:underline"
          >
            由 {post.repostedBy.nickname} 转发
          </a>
        </div>
      )}
      {!post.repostedBy && post.matchedTopicTag && (
        <div
          data-testid="followed-topic-banner"
          className="mb-2 flex items-center gap-1.5 pl-1 text-xs font-medium text-ink-muted"
        >
          <Hash className="h-3.5 w-3.5 shrink-0 text-accent-text" />
          <span className="truncate">
            来自已关注话题{' '}
            <a
              href={buildTopicHref(post.matchedTopicTag)}
              onClick={(e) => {
                const matchedTag = post.matchedTopicTag;
                if (!onSelectTag || !matchedTag) return;
                e.stopPropagation();
                handleClientNavigation(e, () => onSelectTag(matchedTag, e));
              }}
              className="font-semibold text-accent-text hover:underline"
            >
              #{post.matchedTopicTag}
            </a>
          </span>
        </div>
      )}
      <div className="flex gap-3">
        {/* Left Avatar Gutter (X.com timeline style) */}
        <div className="flex shrink-0 flex-col items-center">
          <a
            href={authorHref}
            onClick={(e) => {
              if (!onOpenAuthor) return;
              e.stopPropagation();
              handleClientNavigation(e, () => onOpenAuthor(post.author.id));
            }}
            className="shrink-0 transition-opacity hover:opacity-80"
            aria-label={`查看 ${post.author.nickname} 的主页`}
          >
            <AvatarBadge
              nickname={post.author.nickname}
              seed={post.author.avatarSeed}
              avatarUrl={post.author.avatarUrl}
              size="md"
            />
          </a>
          {hasThread && (
            <div
              aria-hidden="true"
              className="mt-1.5 w-0.5 flex-1 rounded-full bg-accent/35"
            />
          )}
        </div>

        {/* Right Timeline Content Column */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Author + Timestamp (dedicated semantic anchor links, zero nested <a>) */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <a
                href={authorHref}
                onClick={(e) => {
                  if (!onOpenAuthor) return;
                  e.stopPropagation();
                  handleClientNavigation(e, () => onOpenAuthor(post.author.id));
                }}
                className="flex min-w-0 items-center gap-1.5 text-left transition-opacity hover:opacity-80"
              >
                <span className="truncate text-sm font-bold text-ink-primary">
                  {post.author.nickname}
                </span>
                {post.author.isOfficial && (
                  <OfficialBadge label={post.author.officialBadge} />
                )}
              </a>
              <a
                href={postHref}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClientNavigation(e, () => onOpen(post.id));
                }}
                aria-label={`查看 ${post.author.nickname} 的动态详情`}
                className="shrink-0 text-xs text-ink-muted transition-colors hover:text-accent-text hover:underline"
              >
                ·{' '}
                <time dateTime={post.createdAt}>
                  {formatRelativeTime(post.createdAt)}
                </time>
              </a>
              {(edited || Boolean(post.editedAt)) && (
                <button
                  type="button"
                  data-testid="post-card-edited-badge"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onViewHistory) {
                      onViewHistory(post);
                    } else {
                      onOpen(post.id);
                    }
                  }}
                  title={
                    post.editedAt || post.updatedAt
                      ? `最近编辑于 ${formatRelativeTime(post.editedAt || post.updatedAt || post.createdAt)}，点击查看编辑历史`
                      : '已编辑，点击查看编辑历史'
                  }
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-accent-text"
                >
                  <History className="h-2.5 w-2.5" />
                  <span data-testid="post-edited-badge">已编辑</span>
                </button>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {hasThread && (
                <span
                  data-testid="post-card-thread-badge"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-accent/25 bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text"
                >
                  <Layers className="h-3 w-3 shrink-0" />
                  <span>串联 · 共 {threadCount} 条</span>
                </span>
              )}
              {post.feedbackTicket && (
                <TicketStatusBadge status={post.feedbackTicket.status} />
              )}
              {hasOverflowMenu && (
                <LazyCardSafetyActionMenu
                  ariaLabel={isAuthor ? '更多操作' : '更多动态操作'}
                  triggerTestId={
                    isAuthor
                      ? 'post-card-more-menu'
                      : `post-more-menu-${post.id}`
                  }
                  menuTestId={isAuthor ? 'post-card-more-dropdown' : undefined}
                  threadMuteTestId={
                    isAuthor ? 'post-card-mute-thread-action' : undefined
                  }
                  triggerClassName="h-7 w-7 p-0"
                  isThreadMuted={Boolean(post.isThreadMuted)}
                  isPinned={Boolean(post.isPinned)}
                  pinnedCount={currentUserPinnedCount}
                  maxPinnedPosts={MAX_PINNED_POSTS}
                  hideBlock={Boolean(post.author.isOfficial)}
                  reportLabel="举报动态"
                  onMuteThread={
                    (isAuthor || currentUserId) && onToggleMuteThread
                      ? () => onToggleMuteThread(post)
                      : undefined
                  }
                  onUnmuteThread={
                    (isAuthor || currentUserId) && onToggleMuteThread
                      ? () => onToggleMuteThread(post)
                      : undefined
                  }
                  onTogglePin={
                    canTogglePin && onTogglePin
                      ? () => onTogglePin(post)
                      : undefined
                  }
                  onPinnedQuotaFull={
                    canTogglePin
                      ? () =>
                          onToast?.(
                            formatPinnedQuotaFullMessage(MAX_PINNED_POSTS),
                            'error',
                          )
                      : undefined
                  }
                  onEdit={
                    isAuthor && onEditPost ? () => onEditPost(post) : undefined
                  }
                  onDelete={
                    isAuthor && onDeletePost
                      ? () => onDeletePost(post)
                      : undefined
                  }
                  onAddToList={
                    !isAuthor && currentUserId && onAddAuthorToList
                      ? () => onAddAuthorToList(post.author)
                      : undefined
                  }
                  onMute={
                    !isAuthor && onMuteAuthor
                      ? () => onMuteAuthor(post.author)
                      : undefined
                  }
                  onBlock={
                    !isAuthor && onBlockAuthor
                      ? () => onBlockAuthor(post.author)
                      : undefined
                  }
                  onReport={
                    !isAuthor && onReportPost
                      ? () => onReportPost(post)
                      : undefined
                  }
                />
              )}
            </div>
          </div>

          {hasMutedWordWarning && (
            <ContentWarningBanner
              label="屏蔽词折叠："
              warning={mutedWordWarningText}
              expanded={mutedWordExpanded}
              onToggle={() =>
                setMutedWordExpandedKey((prev) =>
                  prev === mutedWordKey ? null : mutedWordKey,
                )
              }
              bannerTestId="muted-word-warning-banner"
              textTestId="muted-word-warning-text"
              toggleTestId="muted-word-warning-toggle"
            />
          )}

          {(!hasMutedWordWarning || mutedWordExpanded) && hasContentWarning && (
            <ContentWarningBanner
              warning={contentWarning}
              expanded={cwExpanded}
              onToggle={() =>
                setCwExpandedKey((prev) => (prev === cwKey ? null : cwKey))
              }
            />
          )}

          {(!hasMutedWordWarning || mutedWordExpanded) &&
            (!hasContentWarning || cwExpanded) && (
              <>
                {/* Post Body with inline clickable #hashtags and @mentions */}
                <p className="line-clamp-5 whitespace-pre-wrap text-[14px] leading-relaxed text-ink-primary">
                  <HashtagText
                    content={post.content}
                    mentions={post.mentions}
                    parsedNodes={parsedContent.nodes}
                    onSelectTag={onSelectTag}
                    onSelectMention={
                      onOpenAuthor ? handleSelectMention : undefined
                    }
                  />
                </p>

                {/* Fallback Tags (for legacy posts whose tags weren't written inline) */}
                {fallbackTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {fallbackTags.slice(0, 4).map((tag) => (
                      <a
                        key={tag}
                        href={buildTopicHref(tag)}
                        onClick={(e) => {
                          if (!onSelectTag) return;
                          e.stopPropagation();
                          handleClientNavigation(e, () => onSelectTag(tag, e));
                        }}
                        className="relative z-[1] inline-flex items-center gap-0.5 rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-accent-text transition hover:bg-accent-soft"
                      >
                        <Hash className="h-2.5 w-2.5" />
                        {tag}
                      </a>
                    ))}
                  </div>
                )}

                {/* Media Images or Poll */}
                {post.poll ? (
                  <React.Suspense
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
                      isAuthenticated={Boolean(currentUserId)}
                      onRequireAuth={onRequireAuth}
                      onPollUpdated={onPollUpdated}
                      onToast={onToast}
                    />
                  </React.Suspense>
                ) : postImages.length > 0 && !shouldFallbackToLinkPreview ? (
                  <PostImagesGrid
                    key={imagesKey || post.id}
                    images={postImages}
                    fallbackAlt={post.content.slice(0, 40) || '动态配图'}
                    variant="card"
                    isSensitive={Boolean(post.isSensitive)}
                    isPriorityLcp={isPriorityLcp}
                    onAllImagesError={handleAllImagesError}
                  />
                ) : primaryPreviewUrl ? (
                  <LinkPreview
                    url={primaryPreviewUrl}
                    compact
                    className="relative z-[1]"
                  />
                ) : null}

                {/* Embedded Quoted Post (Single-level) */}
                {post.quotedPost && (
                  <QuotedPostCard
                    quotedPost={post.quotedPost}
                    onOpenPost={onOpen}
                    quotingPostId={post.id}
                    quotingPostAuthorId={post.author.id}
                    currentUserId={currentUserId}
                    onDetachQuote={onDetachQuote}
                    onRestoreQuote={onRestoreQuote}
                  />
                )}
              </>
            )}

          {hasThread && (
            <div className="pt-0.5">
              <a
                href={postHref}
                data-testid="post-card-view-thread-link"
                onClick={(e) => {
                  e.stopPropagation();
                  handleClientNavigation(e, () => onOpen(post.id));
                }}
                className="relative z-[1] inline-flex items-center gap-1.5 rounded-full bg-accent-soft/70 px-2.5 py-1 text-xs font-semibold text-accent-text transition-colors hover:bg-accent-soft"
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span>查看完整串联（共 {threadCount} 条）</span>
              </a>
            </div>
          )}

          {hasMetaBar && (
            <div
              data-testid="post-card-meta-bar"
              className="flex flex-wrap items-center gap-1.5 pt-0.5"
            >
              {hasLanguageBadge && post.language && (
                <span
                  data-testid="post-language-badge"
                  title={`动态语言：${formatLanguageLabel(post.language)}`}
                  className="relative z-[1] inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                >
                  <Globe className="h-3 w-3 shrink-0" />
                  <span>{formatLanguageShortLabel(post.language)}</span>
                </span>
              )}
              {hasVisibilityBadge && post.visibility && (
                <span
                  data-testid="post-visibility-badge"
                  title={getPostVisibilityOption(post.visibility).description}
                  className={cn(
                    'relative z-[1] inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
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
              {hasReplyPolicyBadge && post.replyPolicy && (
                <span
                  data-testid="post-reply-policy-badge"
                  title={
                    getReplyPolicyOption(post.replyPolicy).disabledReason ??
                    getReplyPolicyOption(post.replyPolicy).badgeLabel
                  }
                  className="relative z-[1] inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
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
              {onManageBookmarkCollections && (
                <button
                  type="button"
                  data-testid={`post-bookmark-collections-${post.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onManageBookmarkCollections(post, e);
                  }}
                  aria-label="管理收藏夹"
                  title="加入或移出收藏夹"
                  className={cn(
                    'relative z-[1] inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                    bookmarkCollectionNames &&
                      bookmarkCollectionNames.length > 0
                      ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                      : 'bg-surface-muted text-ink-secondary hover:bg-accent-soft hover:text-accent-text',
                  )}
                >
                  <FolderPlus className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {bookmarkCollectionNames &&
                    bookmarkCollectionNames.length > 0
                      ? bookmarkCollectionNames.length === 1
                        ? bookmarkCollectionNames[0]
                        : `${bookmarkCollectionNames.length} 个收藏夹`
                      : '收藏夹'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* X.com Style Bottom Action Bar */}
          <div
            data-testid="post-card-action-bar"
            className="flex items-center justify-between gap-1 pt-0.5 text-xs text-ink-muted"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen(post.id);
              }}
              aria-label="评论"
              className="relative z-[1] inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg"
            >
              <MessageCircle className="h-4 w-4" />
              <span className="tabular-nums">{post.commentsCount}</span>
            </button>

            <LazyCardRepostMenu
              post={post}
              placement="down"
              align="left"
              triggerVariant="card"
              onToggleRepost={onToggleRepost}
              onQuotePost={onQuotePost}
            />

            <button
              type="button"
              onClick={(e) => onToggleLike(post.id, e)}
              aria-pressed={post.likedByMe}
              aria-label={post.likedByMe ? '取消点赞' : '点赞'}
              className={cn(
                'relative z-[1] inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
                post.likedByMe
                  ? 'bg-danger-bg font-semibold text-danger-fg'
                  : 'hover:bg-danger-bg hover:text-danger-fg',
              )}
            >
              <Heart
                className={cn('h-4 w-4', post.likedByMe && 'fill-current')}
              />
              <span className="tabular-nums">{post.likesCount}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                if (onToggleBookmark) {
                  onToggleBookmark(post.id, e);
                }
              }}
              aria-label={post.bookmarkedByMe ? '取消收藏' : '收藏'}
              className={cn(
                'relative z-[1] inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
                post.bookmarkedByMe
                  ? 'bg-warning-bg font-semibold text-warning-fg'
                  : 'hover:bg-warning-bg hover:text-warning-fg',
              )}
            >
              <Bookmark
                className={cn('h-4 w-4', post.bookmarkedByMe && 'fill-current')}
              />
              <span className="tabular-nums">{post.bookmarksCount ?? 0}</span>
            </button>

            <span
              role="status"
              title="浏览数"
              aria-label={`浏览 ${post.viewsCount ?? 0}`}
              className="relative z-[1] hidden shrink-0 items-center gap-1.5 px-2 py-1 text-ink-muted sm:inline-flex"
            >
              <Eye className="h-4 w-4" />
              <span className="tabular-nums">{post.viewsCount ?? 0}</span>
            </span>

            <LazyCardSharePostMenu
              post={post}
              placement="down"
              align="right"
              triggerVariant="card"
              onShareViaDm={(targetPost) => onShareViaDm?.(targetPost)}
              onShareSuccess={(postId, sharesCount, channel) =>
                onPostShared?.(postId, sharesCount, channel)
              }
              onToast={onToast}
            />
          </div>
        </div>
      </div>
    </article>
  );
});
