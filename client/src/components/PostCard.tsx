import {
  formatLanguageLabel,
  formatLanguageShortLabel,
  type PostLanguageCode,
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
  Languages,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  Pin,
  Repeat2,
  UserCheck,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { BotBadge } from '@/components/BotBadge';
import { ContentWarningBanner } from '@/components/ContentWarningBanner';
import { HashtagText } from '@/components/HashtagText';
import {
  LazyRepostMenu,
  LazySafetyActionMenu,
  LazySharePostMenu,
} from '@/components/LazyActionMenu';
import { LazySectionBoundary } from '@/components/LazyBoundaries';
import { LinkPreview } from '@/components/LinkPreview';
import { OfficialBadge } from '@/components/OfficialBadge';
import {
  normalizePostImages,
  PostImagesGrid,
} from '@/components/PostImagesGrid';
import { QuotedPostCard } from '@/components/QuotedPostCard';
import { TicketStatusBadge } from '@/components/TicketStatusBadge';
import type { ShowToastFn } from '@/components/ui/toast';
import type {
  PollSummary,
  PostItem,
  PostMentionItem,
  ShareChannel,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import {
  useAlwaysExpandCw,
  useMediaDisplayMode,
} from '@/lib/displayPreferences';
import { getPerfHook } from '@/lib/perfHook';
import type { PostCardAuthorAndSafetyCallbacks } from '@/lib/postCardActions';
import { parsePostContent } from '@/lib/postTextParser';
import {
  type TranslatePostFn,
  usePostTranslation,
} from '@/lib/postTranslation';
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

const LazyPostPollCard = React.lazy(() =>
  loadPostPollCard().then((m) => ({ default: m.PostPollCard })),
);

interface PostCardProps extends PostCardAuthorAndSafetyCallbacks {
  post: PostItem;
  currentUserId?: string | null;
  preferredLanguages?: readonly PostLanguageCode[];
  translatePostFn?: TranslatePostFn;
  isKeyboardFocused?: boolean;
  isPriorityLcp?: boolean;
  isHidden?: boolean;
  hidePending?: boolean;
  onOpen: (postId: string) => void;
  onReplyPost?: (post: PostItem) => void;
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
  preferredLanguages,
  translatePostFn,
  isKeyboardFocused = false,
  isPriorityLcp = false,
  isHidden = false,
  hidePending = false,
  onOpen,
  onReplyPost,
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
  onHidePost,
  onUnhidePost,
  onMuteAuthor,
  onBlockAuthor,
  onReportPost,
  onEditPost,
  onDeleteAndRedraftPost,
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
  const alwaysExpandCw = useAlwaysExpandCw();
  const mediaDisplayMode = useMediaDisplayMode();
  const [cwOverride, setCwOverride] = React.useState<{
    key: string;
    expanded: boolean;
  } | null>(null);
  const [mutedWordExpandedKey, setMutedWordExpandedKey] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    void alwaysExpandCw;
    setCwOverride(null);
  }, [alwaysExpandCw]);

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
  const cwExpanded =
    cwOverride?.key === cwKey ? cwOverride.expanded : alwaysExpandCw;

  const isAuthor = Boolean(currentUserId && currentUserId === post.author.id);
  const canTogglePin = isAuthor && !post.repostedBy && Boolean(onTogglePin);
  const hasAuthorActions =
    isAuthor &&
    Boolean(
      onEditPost ||
        onDeleteAndRedraftPost ||
        onDeletePost ||
        canTogglePin ||
        onToggleMuteThread,
    );
  const hasOtherActions =
    !isAuthor &&
    Boolean(
      (Boolean(currentUserId) && Boolean(onAddAuthorToList)) ||
        (Boolean(currentUserId) && Boolean(onToggleMuteThread)) ||
        onHidePost ||
        onMuteAuthor ||
        onBlockAuthor ||
        onReportPost,
    );
  const hasOverflowMenu = hasAuthorActions || hasOtherActions;

  const hiddenUndoBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const prevIsHiddenRef = React.useRef(isHidden);
  React.useEffect(() => {
    if (isHidden && !prevIsHiddenRef.current) {
      hiddenUndoBtnRef.current?.focus();
    }
    prevIsHiddenRef.current = isHidden;
  }, [isHidden]);

  const hasVisibilityBadge = Boolean(
    post.visibility && post.visibility !== 'public',
  );
  const hasReplyPolicyBadge = Boolean(
    post.replyPolicy && post.replyPolicy !== 'everyone',
  );
  const hasLanguageBadge = Boolean(post.language);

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

  const postTranslation = usePostTranslation({
    postId: post.id,
    content: post.content,
    language: post.language,
    preferredLanguages,
    translateFn: translatePostFn,
  });
  const isPostBodyVisible =
    (!hasMutedWordWarning || mutedWordExpanded) &&
    (!hasContentWarning || cwExpanded);
  const showTranslateButton = isPostBodyVisible && postTranslation.canTranslate;
  const hasMetaBar =
    hasVisibilityBadge ||
    hasReplyPolicyBadge ||
    hasLanguageBadge ||
    showTranslateButton ||
    Boolean(onManageBookmarkCollections);

  const fallbackTags = React.useMemo(() => {
    if (!post.tags || post.tags.length === 0) return [];
    return post.tags.filter((t) => !parsedContent.inlineTags.has(t));
  }, [post.tags, parsedContent.inlineTags]);

  const primaryPreviewUrl = post.hideLinkPreview
    ? null
    : post.primaryPreviewUrl || parsedContent.primaryPreviewUrl;
  const shouldFallbackToLinkPreview = Boolean(
    !post.hideLinkPreview && allImagesFailed && primaryPreviewUrl,
  );

  const postHref = buildPostHref(post.id);
  const authorHref = buildUserHref(post.author.id);
  const edited = isPostEdited(post);
  const threadCount = post.threadCount ?? 1;
  const hasThread = threadCount > 1;

  if (isHidden) {
    return (
      <article
        role="status"
        aria-live="polite"
        data-post-id={post.id}
        data-testid={`post-hidden-placeholder-${post.id}`}
        className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line-strong bg-surface-subtle px-4 py-3 text-xs text-ink-secondary shadow-card"
      >
        <div className="flex min-w-0 items-center gap-2">
          <EyeOff className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          <span className="truncate font-medium text-ink-primary">
            已隐藏此动态
          </span>
        </div>
        {onUnhidePost && (
          <button
            ref={hiddenUndoBtnRef}
            type="button"
            disabled={hidePending}
            data-testid={`post-unhide-btn-${post.id}`}
            onClick={(e) => {
              e.stopPropagation();
              void onUnhidePost(post);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line-subtle bg-surface px-2.5 py-1 text-xs font-semibold text-accent-text transition hover:bg-accent-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {hidePending && <Loader2 className="h-3 w-3 animate-spin" />}
            撤销
          </button>
        )}
      </article>
    );
  }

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
                {post.author.isBot && <BotBadge size="sm" />}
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
                <LazySafetyActionMenu
                  ariaLabel={isAuthor ? '更多操作' : '更多动态操作'}
                  onToast={onToast}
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
                  onHidePost={
                    !isAuthor && onHidePost
                      ? () => {
                          void onHidePost(post);
                        }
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
                  onDeleteAndRedraft={
                    isAuthor && onDeleteAndRedraftPost
                      ? () => onDeleteAndRedraftPost(post)
                      : undefined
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
                setCwOverride({ key: cwKey, expanded: !cwExpanded })
              }
            />
          )}

          {(!hasMutedWordWarning || mutedWordExpanded) &&
            (!hasContentWarning || cwExpanded) && (
              <>
                {/* Post Body with inline clickable #hashtags and @mentions */}
                <p
                  lang={postTranslation.translatedLangAttr}
                  data-testid={
                    postTranslation.isShowingTranslation
                      ? 'post-card-translated-content'
                      : undefined
                  }
                  className={cn(
                    'whitespace-pre-wrap text-[14px] leading-relaxed text-ink-primary',
                    !postTranslation.isShowingTranslation && 'line-clamp-5',
                  )}
                >
                  {postTranslation.isShowingTranslation &&
                  postTranslation.translation ? (
                    <HashtagText
                      content={postTranslation.translation.translatedContent}
                      mentions={post.mentions}
                      onSelectTag={onSelectTag}
                      onSelectMention={
                        onOpenAuthor ? handleSelectMention : undefined
                      }
                      onRequireAuth={onRequireAuth}
                    />
                  ) : (
                    <HashtagText
                      content={post.content}
                      mentions={post.mentions}
                      parsedNodes={parsedContent.nodes}
                      onSelectTag={onSelectTag}
                      onSelectMention={
                        onOpenAuthor ? handleSelectMention : undefined
                      }
                      onRequireAuth={onRequireAuth}
                    />
                  )}
                </p>

                {postTranslation.isShowingTranslation &&
                  postTranslation.attributionText && (
                    <p
                      data-testid="post-translation-meta"
                      className="text-[11px] text-ink-muted"
                    >
                      {postTranslation.attributionText}
                    </p>
                  )}

                {postTranslation.errorMessage && (
                  <div
                    role="status"
                    data-testid="post-translation-error"
                    className="flex flex-wrap items-center gap-2 text-[11px] text-danger-fg"
                  >
                    <span>{postTranslation.errorMessage}</span>
                    <button
                      type="button"
                      data-testid="post-translation-retry-btn"
                      disabled={postTranslation.isLoading}
                      onClick={(e) => {
                        e.stopPropagation();
                        void postTranslation.toggleTranslation(e);
                      }}
                      className="relative z-[1] inline-flex shrink-0 items-center font-medium underline underline-offset-2 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      重试
                    </button>
                  </div>
                )}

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
                  <LazySectionBoundary
                    resetKeys={[post.id, post.poll.id]}
                    title="投票卡片加载失败"
                    description="该投票模块暂时无法加载，动态正文与其他信息流内容仍可正常浏览。"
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
                  </LazySectionBoundary>
                ) : postImages.length > 0 && !shouldFallbackToLinkPreview ? (
                  <PostImagesGrid
                    key={imagesKey || post.id}
                    images={postImages}
                    fallbackAlt={post.content.slice(0, 40) || '动态配图'}
                    variant="card"
                    isSensitive={Boolean(post.isSensitive)}
                    mediaDisplayMode={mediaDisplayMode}
                    isPriorityLcp={isPriorityLcp}
                    onAllImagesError={handleAllImagesError}
                  />
                ) : !post.hideLinkPreview && primaryPreviewUrl ? (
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
                    onRequireAuth={onRequireAuth}
                    alwaysExpandCw={alwaysExpandCw}
                    mediaDisplayMode={mediaDisplayMode}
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
              {showTranslateButton && (
                <button
                  type="button"
                  data-testid="post-translate-btn"
                  disabled={postTranslation.isLoading}
                  aria-pressed={postTranslation.isShowingTranslation}
                  aria-busy={postTranslation.isLoading}
                  aria-label={postTranslation.buttonAriaLabel}
                  onClick={(e) => {
                    e.stopPropagation();
                    void postTranslation.toggleTranslation(e);
                  }}
                  className={cn(
                    'relative z-[1] inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60',
                    postTranslation.isShowingTranslation
                      ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                      : 'bg-surface-muted text-accent-text hover:bg-accent-soft/70',
                  )}
                >
                  {postTranslation.isLoading ? (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                  ) : (
                    <Languages className="h-3 w-3 shrink-0" />
                  )}
                  <span>{postTranslation.buttonLabel}</span>
                </button>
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
                if (onReplyPost) {
                  onReplyPost(post);
                } else {
                  onOpen(post.id);
                }
              }}
              aria-label="评论"
              className="relative z-[1] inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-info-bg hover:text-info-fg"
            >
              <MessageCircle className="h-4 w-4" />
              <span className="tabular-nums">{post.commentsCount}</span>
            </button>

            <LazyRepostMenu
              post={post}
              placement="down"
              align="left"
              triggerVariant="card"
              onToggleRepost={onToggleRepost}
              onQuotePost={onQuotePost}
              onToast={onToast}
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

            <LazySharePostMenu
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
