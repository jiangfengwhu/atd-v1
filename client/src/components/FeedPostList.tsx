import * as React from 'react';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { PostCard } from '@/components/PostCard';
import type { ShowToastFn } from '@/components/ui/toast';
import type { PollSummary, PostItem, ShareChannel } from '@/lib/api';

export interface FeedPostListProps {
  posts: PostItem[];
  currentUserId: string | null;
  hidden?: boolean;
  total: number;
  baseOffset: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  nextPageHref: string | null;
  onLoadMore: () => void;
  onOpen: (postId: string) => void;
  onToggleLike: (postId: string, e: React.MouseEvent) => void;
  onToggleBookmark: (postId: string, e: React.MouseEvent) => void;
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
  onShareViaDm: (post: PostItem) => void;
  onPostShared: (
    postId: string,
    sharesCount: number,
    channel: ShareChannel,
  ) => void;
  onRequireAuth: () => void;
  onPollUpdated: (postId: string, poll: PollSummary) => void;
  onToast: ShowToastFn;
  onOpenAuthor: (userId: string) => void;
  onSelectTag: (tag: string, e: React.MouseEvent) => void;
  onAddAuthorToList?: (author: PostItem['author']) => void;
  onToggleMuteThread?: (post: PostItem) => void;
  onMuteAuthor: (author: PostItem['author']) => void;
  onBlockAuthor: (author: PostItem['author']) => void;
  onReportPost: (post: PostItem) => void;
  onEditPost: (post: PostItem) => void;
  onDeletePost: (post: PostItem) => void;
  onViewHistory: (post: PostItem) => void;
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
    prev.total === next.total &&
    prev.baseOffset === next.baseOffset &&
    prev.hasMore === next.hasMore &&
    prev.loadingMore === next.loadingMore &&
    prev.loadMoreError === next.loadMoreError &&
    prev.nextPageHref === next.nextPageHref &&
    prev.onLoadMore === next.onLoadMore &&
    prev.onOpen === next.onOpen &&
    prev.onToggleLike === next.onToggleLike &&
    prev.onToggleBookmark === next.onToggleBookmark &&
    prev.onToggleRepost === next.onToggleRepost &&
    prev.onQuotePost === next.onQuotePost &&
    prev.onDetachQuote === next.onDetachQuote &&
    prev.onShareViaDm === next.onShareViaDm &&
    prev.onPostShared === next.onPostShared &&
    prev.onRequireAuth === next.onRequireAuth &&
    prev.onPollUpdated === next.onPollUpdated &&
    prev.onToast === next.onToast &&
    prev.onOpenAuthor === next.onOpenAuthor &&
    prev.onSelectTag === next.onSelectTag &&
    prev.onAddAuthorToList === next.onAddAuthorToList &&
    prev.onToggleMuteThread === next.onToggleMuteThread &&
    prev.onMuteAuthor === next.onMuteAuthor &&
    prev.onBlockAuthor === next.onBlockAuthor &&
    prev.onReportPost === next.onReportPost &&
    prev.onEditPost === next.onEditPost &&
    prev.onDeletePost === next.onDeletePost &&
    prev.onViewHistory === next.onViewHistory
  );
}

export const FeedPostList = React.memo(function FeedPostList({
  posts,
  currentUserId,
  total,
  baseOffset,
  hasMore,
  loadingMore,
  loadMoreError,
  nextPageHref,
  onLoadMore,
  onOpen,
  onToggleLike,
  onToggleBookmark,
  onToggleRepost,
  onQuotePost,
  onDetachQuote,
  onShareViaDm,
  onPostShared,
  onRequireAuth,
  onPollUpdated,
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
  onViewHistory,
}: FeedPostListProps) {
  return (
    <div className="space-y-2.5">
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          currentUserId={currentUserId}
          onOpen={onOpen}
          onToggleLike={onToggleLike}
          onToggleBookmark={onToggleBookmark}
          onToggleRepost={onToggleRepost}
          onQuotePost={onQuotePost}
          onDetachQuote={onDetachQuote}
          onShareViaDm={onShareViaDm}
          onPostShared={onPostShared}
          onRequireAuth={onRequireAuth}
          onPollUpdated={onPollUpdated}
          onToast={onToast}
          onOpenAuthor={onOpenAuthor}
          onSelectTag={onSelectTag}
          onAddAuthorToList={onAddAuthorToList}
          onToggleMuteThread={onToggleMuteThread}
          onMuteAuthor={onMuteAuthor}
          onBlockAuthor={onBlockAuthor}
          onReportPost={onReportPost}
          onEditPost={onEditPost}
          onDeletePost={onDeletePost}
          onViewHistory={onViewHistory}
        />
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
