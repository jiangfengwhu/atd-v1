import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  applyOptimisticToggleInList,
  applyPostSyncToList,
  type BookmarkToggleResult,
  type PostSyncPatch,
  type PostSyncPinContext,
  type PostSyncState,
  patchPostInList,
  type ShareSyncState,
  type UsePostActionsOptions,
  type UsePostActionsReturn,
  usePostActions,
} from '@/hooks/usePostActions';
import { useThreadMuteToggle } from '@/hooks/useThreadMuteToggle';
import type {
  PollSummary,
  PostItem,
  ShareChannel,
  UserProfile,
} from '@/lib/api';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import {
  buildPostCardAuthorAndSafetyProps,
  type PostCardAuthorAndSafetyCallbacks,
} from '@/lib/postCardActions';
import { applyThreadMuteStateToPosts } from '@/lib/safetySync';

export type PostListSetter = (
  updater: (prev: PostItem[]) => PostItem[],
) => void;

export interface UsePostListActionsOptions
  extends PostCardAuthorAndSafetyCallbacks {
  posts: PostItem[];
  setPosts: PostListSetter;
  currentUser: UserProfile | null;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  onRequireAuth?: RequireAuthHandler;
  onToast?: ShowToastFn;
  onLikeChanged?: (postId: string, liked: boolean, likesCount: number) => void;
  onBookmarkChanged?: (
    postId: string,
    bookmarked: boolean,
    bookmarksCount: number,
  ) => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
  onBookmarkToggled?: (
    postId: string,
    result: BookmarkToggleResult,
    applyDefaultPatch: () => void,
  ) => void;
  onBeforePostSynced?: (
    postId: string,
    patch: PostSyncPatch,
    pinContext?: PostSyncPinContext,
  ) => boolean | undefined;
}

export interface UsePostListActionsReturn extends UsePostActionsReturn {
  handleToggleMuteThread: (post: PostItem) => Promise<void>;
  handlePollUpdated: (postId: string, updatedPoll: PollSummary) => void;
  postCardAuthorAndSafetyProps: PostCardAuthorAndSafetyCallbacks;
}

export function createPostListUsePostActionsOptions({
  posts,
  setPosts,
  currentUser,
  shareSync,
  postSync,
  onRequireAuth,
  onActionError,
  onToast,
  onLikeChanged,
  onBookmarkChanged,
  onPostShared,
  onBookmarkToggled,
  onBeforePostSynced,
}: Pick<
  UsePostListActionsOptions,
  | 'posts'
  | 'setPosts'
  | 'currentUser'
  | 'shareSync'
  | 'postSync'
  | 'onRequireAuth'
  | 'onToast'
  | 'onLikeChanged'
  | 'onBookmarkChanged'
  | 'onPostShared'
  | 'onBookmarkToggled'
  | 'onBeforePostSynced'
> & {
  onActionError: (message: string) => void;
}): UsePostActionsOptions {
  return {
    currentUser,
    shareSync,
    postSync,
    onRequireAuth,
    onActionError,
    onLikeOptimistic: (postId) =>
      applyOptimisticToggleInList(posts, setPosts, postId, 'like')?.rollback,
    onBookmarkOptimistic: (postId) =>
      applyOptimisticToggleInList(posts, setPosts, postId, 'bookmark')
        ?.rollback,
    onRepostOptimistic: (postId, currentlyReposted) =>
      applyOptimisticToggleInList(
        posts,
        setPosts,
        postId,
        'repost',
        currentlyReposted,
      )?.rollback,
    onLikeToggled: (postId, res) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, {
          likedByMe: res.liked,
          likesCount: res.likesCount,
        }),
      );
      onLikeChanged?.(postId, res.liked, res.likesCount);
    },
    onBookmarkToggled: (postId, res) => {
      const applyDefaultPatch = () => {
        setPosts((prev) =>
          patchPostInList(prev, postId, {
            bookmarkedByMe: res.bookmarked,
            bookmarksCount: res.bookmarksCount,
          }),
        );
      };
      if (onBookmarkToggled) {
        onBookmarkToggled(postId, res, applyDefaultPatch);
      } else {
        applyDefaultPatch();
      }
      onBookmarkChanged?.(postId, res.bookmarked, res.bookmarksCount);
    },
    onRepostToggled: (postId, res) => {
      setPosts((prev) =>
        patchPostInList(prev, postId, {
          repostedByMe: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        }),
      );
      onToast?.(res.reposted ? '已转发到主页' : '已取消转发');
    },
    onShareSynced: (postId, sharesCount) => {
      setPosts((prev) => patchPostInList(prev, postId, { sharesCount }));
    },
    onPostSynced: (postId, patch, pinContext) => {
      if (onBeforePostSynced?.(postId, patch, pinContext) === true) {
        return;
      }
      setPosts((prev) => applyPostSyncToList(prev, postId, patch, pinContext));
    },
    onPostShared,
  };
}

export function createPostListPollUpdatedHandler(
  setPosts: PostListSetter,
  onPollUpdated?: (postId: string, poll: PollSummary) => void,
): (postId: string, updatedPoll: PollSummary) => void {
  return (postId: string, updatedPoll: PollSummary) => {
    setPosts((prev) =>
      patchPostInList(prev, postId, {
        poll: updatedPoll,
      }),
    );
    onPollUpdated?.(postId, updatedPoll);
  };
}

export function usePostListActions({
  posts,
  setPosts,
  currentUser,
  shareSync,
  postSync,
  onRequireAuth,
  onToast,
  onLikeChanged,
  onBookmarkChanged,
  onPollUpdated,
  onPostShared,
  onBookmarkToggled,
  onBeforePostSynced,
  onAddAuthorToList,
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
}: UsePostListActionsOptions): UsePostListActionsReturn {
  const { toggleMuteThread: handleToggleMuteThread } = useThreadMuteToggle({
    currentUser,
    onRequireAuth,
    onToast,
    onSuccess: (res, nextMuted) => {
      setPosts((prev) =>
        applyThreadMuteStateToPosts(prev, res.rootPostId, nextMuted),
      );
    },
  });

  const handleActionError = React.useCallback(
    (msg: string) => onToast?.(msg, 'error'),
    [onToast],
  );

  const {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared,
  } = usePostActions(
    createPostListUsePostActionsOptions({
      posts,
      setPosts,
      currentUser,
      shareSync,
      postSync,
      onRequireAuth,
      onActionError: handleActionError,
      onToast,
      onLikeChanged,
      onBookmarkChanged,
      onPostShared,
      onBookmarkToggled,
      onBeforePostSynced,
    }),
  );

  const handlePollUpdated = React.useCallback(
    (postId: string, updatedPoll: PollSummary) => {
      createPostListPollUpdatedHandler(setPosts, onPollUpdated)(
        postId,
        updatedPoll,
      );
    },
    [setPosts, onPollUpdated],
  );

  const postCardAuthorAndSafetyProps = React.useMemo(
    () =>
      buildPostCardAuthorAndSafetyProps({
        onAddAuthorToList,
        onToggleMuteThread: handleToggleMuteThread,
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
      }),
    [
      onAddAuthorToList,
      handleToggleMuteThread,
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
    ],
  );

  return {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared,
    handleToggleMuteThread,
    handlePollUpdated,
    postCardAuthorAndSafetyProps,
  };
}
