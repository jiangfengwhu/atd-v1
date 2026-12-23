import { Bookmark, Loader2, RefreshCw } from 'lucide-react';
import * as React from 'react';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { PostCard } from '@/components/PostCard';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  applyPostSyncToList,
  type PostSyncState,
  patchPostInList,
  type ShareSyncState,
  usePostActions,
} from '@/hooks/usePostActions';
import {
  api,
  type PollSummary,
  type PostItem,
  type ShareChannel,
  type UserProfile,
} from '@/lib/api';

interface BookmarksViewProps {
  currentUser: UserProfile;
  refreshKey?: number;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  onRequireAuth?: () => void;
  onOpenPost: (postId: string) => void;
  onOpenAuthor: (userId: string) => void;
  onSelectTag: (tag: string) => void;
  onQuotePost?: (post: PostItem) => void;
  onShareViaDm: (post: PostItem) => void;
  onPostShared: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onToast?: ShowToastFn;
  onBookmarkChanged?: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onLikeChanged?: (postId: string, liked: boolean, likesCount: number) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onGoFeed: () => void;
}

export const BookmarksView = React.memo(function BookmarksView({
  currentUser,
  refreshKey = 0,
  shareSync,
  postSync,
  onRequireAuth,
  onOpenPost,
  onOpenAuthor,
  onSelectTag,
  onQuotePost,
  onShareViaDm,
  onPostShared,
  onToast,
  onBookmarkChanged,
  onLikeChanged,
  onPollUpdated,
  onGoFeed,
}: BookmarksViewProps) {
  const {
    items,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    loadInitial: loadBookmarks,
    loadMore: loadMoreBookmarks,
    setItems,
    removeItem,
  } = usePaginatedList<PostItem>({
    pageSize: 50,
    initialLoading: true,
    getId: (post) => post.id,
    defaultErrorMessage: '加载收藏列表失败',
    fetchPage: async (offset, limit) => {
      const res = await api.getUserActivity<PostItem>(
        'me',
        'bookmarks',
        limit,
        offset,
      );
      return {
        items: res.items,
        total: res.total,
      };
    },
  });

  React.useEffect(() => {
    void currentUser.id;
    void refreshKey;
    loadBookmarks();
  }, [loadBookmarks, currentUser.id, refreshKey]);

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
    onLikeOptimistic: (postId) => {
      const target = items.find((post) => post.id === postId);
      if (!target) return undefined;
      const prevLiked = target.likedByMe;
      const prevCount = target.likesCount;
      const nextLiked = !prevLiked;
      const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));
      setItems((prev) =>
        patchPostInList(prev, postId, {
          likedByMe: nextLiked,
          likesCount: nextCount,
        }),
      );
      return () => {
        setItems((prev) =>
          patchPostInList(prev, postId, {
            likedByMe: prevLiked,
            likesCount: prevCount,
          }),
        );
      };
    },
    onBookmarkOptimistic: (postId) => {
      const target = items.find((post) => post.id === postId);
      if (!target) return undefined;
      const prevBookmarked = target.bookmarkedByMe;
      const prevCount = target.bookmarksCount;
      const nextBookmarked = !prevBookmarked;
      const nextCount = Math.max(0, prevCount + (nextBookmarked ? 1 : -1));
      setItems((prev) =>
        patchPostInList(prev, postId, {
          bookmarkedByMe: nextBookmarked,
          bookmarksCount: nextCount,
        }),
      );
      return () => {
        setItems((prev) =>
          patchPostInList(prev, postId, {
            bookmarkedByMe: prevBookmarked,
            bookmarksCount: prevCount,
          }),
        );
      };
    },
    onRepostOptimistic: (postId, currentlyReposted) => {
      const target = items.find((post) => post.id === postId);
      if (!target) return undefined;
      const prevReposted = Boolean(target.repostedByMe);
      const prevCount = target.repostsCount ?? 0;
      const nextReposted = !currentlyReposted;
      const nextCount = Math.max(0, prevCount + (nextReposted ? 1 : -1));
      setItems((prev) =>
        patchPostInList(prev, postId, {
          repostedByMe: nextReposted,
          repostsCount: nextCount,
        }),
      );
      return () => {
        setItems((prev) =>
          patchPostInList(prev, postId, {
            repostedByMe: prevReposted,
            repostsCount: prevCount,
          }),
        );
      };
    },
    onLikeToggled: (postId, res) => {
      setItems((prev) =>
        patchPostInList(prev, postId, {
          likedByMe: res.liked,
          likesCount: res.likesCount,
        }),
      );
      onLikeChanged?.(postId, res.liked, res.likesCount);
    },
    onBookmarkToggled: (postId, res) => {
      if (!res.bookmarked) {
        removeItem(postId, true);
      } else {
        setItems((prev) =>
          patchPostInList(prev, postId, {
            bookmarkedByMe: res.bookmarked,
            bookmarksCount: res.bookmarksCount,
          }),
        );
      }
      onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);
    },
    onRepostToggled: (postId, res) => {
      setItems((prev) =>
        patchPostInList(prev, postId, {
          repostedByMe: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        }),
      );
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (postId, sharesCount) => {
      setItems((prev) => patchPostInList(prev, postId, { sharesCount }));
    },
    onPostSynced: (postId, patch, pinContext) => {
      if (patch.bookmarkedByMe === false) {
        removeItem(postId, true);
        return;
      }
      setItems((prev) => applyPostSyncToList(prev, postId, patch, pinContext));
    },
    onPostShared,
  });

  const handlePollUpdated = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      setItems((prev) =>
        patchPostInList(prev, postId, {
          poll: updatedPoll,
        }),
      );
      onPollUpdated?.(postId, updatedPoll);
    },
    [setItems, onPollUpdated],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-line-subtle bg-surface px-4 py-3.5 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warning-bg text-warning-fg">
            <Bookmark className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-ink-primary sm:text-lg">
              我的收藏
            </h1>
            <p className="text-xs text-ink-muted">
              共 {total} 条已收藏的社区动态
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => loadBookmarks()}
          className="h-8 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          刷新
        </Button>
      </div>

      {loading ? (
        <div className="flex h-56 items-center justify-center rounded-2xl border border-line-subtle bg-surface shadow-card">
          <Loader2 className="h-6 w-6 animate-spin text-accent-text" />
        </div>
      ) : error ? (
        <Banner
          variant="danger"
          className="flex flex-col items-center justify-center rounded-2xl bg-surface py-14 px-6 text-center shadow-card"
        >
          <p className="text-sm font-medium text-danger-fg">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadBookmarks()}
            className="mt-4"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </Banner>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
            <Bookmark className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-ink-primary">
            还没有收藏任何动态
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            在社区浏览到优质内容时点击收藏按钮，方便随时回看
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onGoFeed}
            className="mt-4"
          >
            去逛逛动态
          </Button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUser.id}
              onOpen={onOpenPost}
              onToggleLike={handleToggleLike}
              onToggleBookmark={handleToggleBookmark}
              onToggleRepost={handleToggleRepost}
              onQuotePost={onQuotePost}
              onShareViaDm={onShareViaDm}
              onPostShared={handlePostShared}
              onPollUpdated={handlePollUpdated}
              onRequireAuth={onRequireAuth}
              onToast={onToast}
              onOpenAuthor={onOpenAuthor}
              onSelectTag={onSelectTag}
            />
          ))}
          <LoadMoreFooter
            loadedCount={items.length}
            total={total}
            hasMore={hasMore}
            loadingMore={loadingMore}
            error={loadMoreError}
            onLoadMore={loadMoreBookmarks}
          />
        </div>
      )}
    </div>
  );
});
