import {
  DEFAULT_ALWAYS_EXPAND_CW,
  DEFAULT_LABEL_PREFERENCES,
  DEFAULT_MEDIA_DISPLAY_MODE,
  type LabelPreferences,
  type MediaDisplayMode,
  resolvePostLabelDisplay,
  shouldBlurMediaWithSelfLabels,
} from '@shared/display-preferences';
import type { PostLanguageCode } from '@shared/languages';
import * as React from 'react';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { PostCard } from '@/components/PostCard';
import { normalizePostImages } from '@/components/PostImagesGrid';
import { ReadingMarkerDivider } from '@/components/ReadingMarkerDivider';
import type { ShowToastFn } from '@/components/ui/toast';
import type { PollSummary, PostItem, ShareChannel } from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import {
  useAlwaysExpandCw,
  useLabelPreferences,
  useMediaDisplayMode,
} from '@/lib/displayPreferences';
import {
  buildPostCardAuthorAndSafetyProps,
  type PostCardAuthorAndSafetyCallbacks,
} from '@/lib/postCardActions';

export interface FeedPostListProps extends PostCardAuthorAndSafetyCallbacks {
  posts: PostItem[];
  currentUserId: string | null;
  preferredLanguages?: readonly PostLanguageCode[];
  currentUserPinnedCount?: number;
  focusedPostId?: string | null;
  readingMarkerDividerPostId?: string | null;
  readingMarkerFallbackByTimestamp?: boolean;
  readingMarkerNewerCount?: number;
  hiddenPostIds?: ReadonlySet<string>;
  pendingHidePostIds?: ReadonlySet<string>;
  hidden?: boolean;
  total: number;
  baseOffset: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  nextPageHref: string | null;
  onLoadMore: () => void;
  onOpen: (postId: string) => void;
  onReplyPost?: (post: PostItem) => void;
  onToggleLike: (postId: string, e: React.MouseEvent) => void;
  onToggleBookmark: (postId: string, e: React.MouseEvent) => void;
  onManageBookmarkCollections?: (post: PostItem, e: React.MouseEvent) => void;
  onToggleRepost: (
    postId: string,
    currentlyReposted: boolean,
    e?: React.MouseEvent,
  ) => void;
  onQuotePost: (post: PostItem) => void;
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
  onRequireAuth: RequireAuthHandler;
  onPollUpdated: (postId: string, poll: PollSummary) => void;
  onToast: ShowToastFn;
  onOpenAuthor: (userId: string) => void;
  onSelectTag: (tag: string, e: React.MouseEvent) => void;
}

function areFeedPostListPropsEqual(
  prev: FeedPostListProps,
  next: FeedPostListProps,
): boolean {
  // When the keep-alive feed is hidden (e.g. viewing PostDetailView),
  // skip re-rendering the entire list subtree until it becomes visible again.
  if (next.hidden) {
    return true;
  }

  return (
    prev.hidden === next.hidden &&
    prev.posts === next.posts &&
    prev.currentUserId === next.currentUserId &&
    prev.preferredLanguages === next.preferredLanguages &&
    prev.currentUserPinnedCount === next.currentUserPinnedCount &&
    prev.focusedPostId === next.focusedPostId &&
    prev.readingMarkerDividerPostId === next.readingMarkerDividerPostId &&
    prev.readingMarkerFallbackByTimestamp ===
      next.readingMarkerFallbackByTimestamp &&
    prev.readingMarkerNewerCount === next.readingMarkerNewerCount &&
    prev.hiddenPostIds === next.hiddenPostIds &&
    prev.pendingHidePostIds === next.pendingHidePostIds &&
    prev.total === next.total &&
    prev.baseOffset === next.baseOffset &&
    prev.hasMore === next.hasMore &&
    prev.loadingMore === next.loadingMore &&
    prev.loadMoreError === next.loadMoreError &&
    prev.nextPageHref === next.nextPageHref &&
    prev.onLoadMore === next.onLoadMore &&
    prev.onOpen === next.onOpen &&
    prev.onReplyPost === next.onReplyPost &&
    prev.onToggleLike === next.onToggleLike &&
    prev.onToggleBookmark === next.onToggleBookmark &&
    prev.onManageBookmarkCollections === next.onManageBookmarkCollections &&
    prev.onToggleRepost === next.onToggleRepost &&
    prev.onQuotePost === next.onQuotePost &&
    prev.onDetachQuote === next.onDetachQuote &&
    prev.onRestoreQuote === next.onRestoreQuote &&
    prev.onShareViaDm === next.onShareViaDm &&
    prev.onPostShared === next.onPostShared &&
    prev.onRequireAuth === next.onRequireAuth &&
    prev.onPollUpdated === next.onPollUpdated &&
    prev.onToast === next.onToast &&
    prev.onOpenAuthor === next.onOpenAuthor &&
    prev.onSelectTag === next.onSelectTag &&
    prev.onAddAuthorToList === next.onAddAuthorToList &&
    prev.onToggleMuteThread === next.onToggleMuteThread &&
    prev.onHidePost === next.onHidePost &&
    prev.onUnhidePost === next.onUnhidePost &&
    prev.onMuteAuthor === next.onMuteAuthor &&
    prev.onBlockAuthor === next.onBlockAuthor &&
    prev.onReportPost === next.onReportPost &&
    prev.onEditPost === next.onEditPost &&
    prev.onDeleteAndRedraftPost === next.onDeleteAndRedraftPost &&
    prev.onDeletePost === next.onDeletePost &&
    prev.onTogglePin === next.onTogglePin &&
    prev.onViewHistory === next.onViewHistory
  );
}

export interface FindFirstPriorityLcpPostIndexOptions {
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
  labelPreferences?: Partial<LabelPreferences> | null;
  hiddenPostIds?: ReadonlySet<string>;
}

export function findFirstPriorityLcpPostIndex(
  posts: readonly PostItem[],
  options?: FindFirstPriorityLcpPostIndexOptions,
): number {
  const alwaysExpandCw = options?.alwaysExpandCw ?? DEFAULT_ALWAYS_EXPAND_CW;
  const mediaDisplayMode =
    options?.mediaDisplayMode ?? DEFAULT_MEDIA_DISPLAY_MODE;
  const labelPreferences =
    options?.labelPreferences ?? DEFAULT_LABEL_PREFERENCES;
  const hiddenPostIds = options?.hiddenPostIds;

  return posts.findIndex((post) => {
    if (hiddenPostIds?.has(post.id)) {
      return false;
    }
    if (post.poll) {
      return false;
    }
    if (
      normalizePostImages({
        images: post.images,
        imageUrl: post.imageUrl,
      }).length === 0
    ) {
      return false;
    }
    if ((post.filteredBy?.length ?? 0) > 0) {
      return false;
    }

    const labelDisplay = resolvePostLabelDisplay(
      post.selfLabels,
      labelPreferences,
    );
    if (labelDisplay.action === 'hide' || labelDisplay.action === 'warn') {
      return false;
    }

    const hasContentWarning = (post.contentWarning ?? '').trim().length > 0;
    if (hasContentWarning && !alwaysExpandCw) {
      return false;
    }

    if (
      shouldBlurMediaWithSelfLabels({
        isSensitive: Boolean(post.isSensitive),
        selfLabels: post.selfLabels,
        mediaDisplayMode,
        labelPreferences,
      })
    ) {
      return false;
    }

    return true;
  });
}

export const FeedPostList = React.memo(function FeedPostList({
  posts,
  currentUserId,
  preferredLanguages,
  currentUserPinnedCount,
  focusedPostId = null,
  readingMarkerDividerPostId = null,
  readingMarkerFallbackByTimestamp = false,
  readingMarkerNewerCount,
  hiddenPostIds,
  pendingHidePostIds,
  total,
  baseOffset,
  hasMore,
  loadingMore,
  loadMoreError,
  nextPageHref,
  onLoadMore,
  onOpen,
  onReplyPost,
  onToggleLike,
  onToggleBookmark,
  onManageBookmarkCollections,
  onToggleRepost,
  onQuotePost,
  onDetachQuote,
  onRestoreQuote,
  onShareViaDm,
  onPostShared,
  onRequireAuth,
  onPollUpdated,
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
}: FeedPostListProps) {
  const authorAndSafetyProps = buildPostCardAuthorAndSafetyProps({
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
  });

  const alwaysExpandCw = useAlwaysExpandCw();
  const mediaDisplayMode = useMediaDisplayMode();
  const labelPreferences = useLabelPreferences();

  const firstImagePostIndex = React.useMemo(
    () =>
      findFirstPriorityLcpPostIndex(posts, {
        alwaysExpandCw,
        mediaDisplayMode,
        labelPreferences,
        hiddenPostIds,
      }),
    [posts, alwaysExpandCw, mediaDisplayMode, labelPreferences, hiddenPostIds],
  );

  return (
    <div className="space-y-2.5" data-testid="feed-post-list">
      {posts.map((post, index) => (
        <React.Fragment key={post.id}>
          {readingMarkerDividerPostId === post.id && (
            <ReadingMarkerDivider
              testId="home-reading-marker-divider"
              fallbackByTimestamp={readingMarkerFallbackByTimestamp}
              newerCount={readingMarkerNewerCount}
            />
          )}
          <PostCard
            post={post}
            currentUserId={currentUserId}
            preferredLanguages={preferredLanguages}
            currentUserPinnedCount={currentUserPinnedCount}
            isKeyboardFocused={focusedPostId === post.id}
            isPriorityLcp={index === firstImagePostIndex}
            isHidden={hiddenPostIds?.has(post.id) ?? false}
            hidePending={pendingHidePostIds?.has(post.id) ?? false}
            onOpen={onOpen}
            onReplyPost={onReplyPost}
            onToggleLike={onToggleLike}
            onToggleBookmark={onToggleBookmark}
            onManageBookmarkCollections={
              currentUserId && post.bookmarkedByMe
                ? onManageBookmarkCollections
                : undefined
            }
            onToggleRepost={onToggleRepost}
            onQuotePost={onQuotePost}
            onDetachQuote={onDetachQuote}
            onRestoreQuote={onRestoreQuote}
            onShareViaDm={onShareViaDm}
            onPostShared={onPostShared}
            onRequireAuth={onRequireAuth}
            onPollUpdated={onPollUpdated}
            onToast={onToast}
            onOpenAuthor={onOpenAuthor}
            onSelectTag={onSelectTag}
            {...authorAndSafetyProps}
          />
        </React.Fragment>
      ))}
      <LoadMoreFooter
        loadedCount={posts.length}
        total={total}
        baseOffset={baseOffset}
        hasMore={hasMore}
        loadingMore={loadingMore}
        error={loadMoreError}
        onLoadMore={onLoadMore}
        nextPageHref={nextPageHref}
      />
    </div>
  );
}, areFeedPostListPropsEqual);
