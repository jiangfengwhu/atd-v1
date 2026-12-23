import * as React from 'react';
import {
  ApiError,
  api,
  type PostItem,
  type ShareChannel,
  type UserProfile,
} from '@/lib/api';

export interface ShareSyncState {
  postId: string;
  sharesCount: number;
  seq: number;
}

export type PostSyncPatch = Partial<
  Pick<
    PostItem,
    | 'content'
    | 'imageUrl'
    | 'images'
    | 'tags'
    | 'mentions'
    | 'updatedAt'
    | 'editedAt'
    | 'viewsCount'
    | 'likesCount'
    | 'likedByMe'
    | 'bookmarksCount'
    | 'bookmarkedByMe'
    | 'commentsCount'
    | 'sharesCount'
    | 'repostsCount'
    | 'quotesCount'
    | 'repostedByMe'
    | 'feedbackTicket'
  >
>;

export interface PostSyncState {
  postId: string;
  patch: PostSyncPatch;
  seq: number;
}

export interface LikeToggleResult {
  liked: boolean;
  likesCount: number;
}

export interface BookmarkToggleResult {
  bookmarked: boolean;
  bookmarksCount: number;
}

export interface RepostToggleResult {
  reposted: boolean;
  repostsCount: number;
  quotesCount: number;
}

export interface UsePostActionsOptions {
  currentUser: UserProfile | null;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  onRequireAuth?: (pendingAction?: () => void) => void;
  onLikeOptimistic?: (postId: string) => (() => void) | undefined;
  onBookmarkOptimistic?: (postId: string) => (() => void) | undefined;
  onRepostOptimistic?: (
    postId: string,
    currentlyReposted: boolean,
  ) => (() => void) | undefined;
  onActionError?: (message: string) => void;
  onLikeToggled?: (postId: string, result: LikeToggleResult) => void;
  onBookmarkToggled?: (postId: string, result: BookmarkToggleResult) => void;
  onRepostToggled?: (postId: string, result: RepostToggleResult) => void;
  onShareSynced?: (postId: string, sharesCount: number) => void;
  onPostSynced?: (postId: string, patch: PostSyncPatch) => void;
  onPostShared?: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
}

export interface UsePostActionsReturn {
  handleToggleLike: (postId: string, e?: React.MouseEvent) => Promise<void>;
  handleToggleBookmark: (postId: string, e?: React.MouseEvent) => Promise<void>;
  handleToggleRepost: (
    postId: string,
    currentlyReposted: boolean,
    e?: React.MouseEvent,
  ) => Promise<void>;
  handlePostShared: (
    postId: string,
    sharesCount: number,
    channel?: ShareChannel,
  ) => void;
}

export function patchPostInList(
  posts: PostItem[],
  postId: string,
  patch: Partial<PostItem>,
): PostItem[] {
  let changed = false;
  const patchKeys = Object.keys(patch) as (keyof PostItem)[];
  const next = posts.map((post) => {
    if (post.id !== postId) return post;
    const hasDiff = patchKeys.some((key) => !Object.is(post[key], patch[key]));
    if (!hasDiff) return post;
    changed = true;
    return { ...post, ...patch };
  });
  return changed ? next : posts;
}

export function usePostActions(
  options: UsePostActionsOptions,
): UsePostActionsReturn {
  const optionsRef = React.useRef(options);
  optionsRef.current = options;
  const likeInFlightRef = React.useRef<Set<string>>(new Set());
  const bookmarkInFlightRef = React.useRef<Set<string>>(new Set());
  const repostInFlightRef = React.useRef<Set<string>>(new Set());

  const { shareSync, postSync } = options;

  React.useEffect(() => {
    if (!shareSync) return;
    optionsRef.current.onShareSynced?.(shareSync.postId, shareSync.sharesCount);
  }, [shareSync]);

  React.useEffect(() => {
    if (!postSync) return;
    optionsRef.current.onPostSynced?.(postSync.postId, postSync.patch);
  }, [postSync]);

  const executeToggleLike = React.useCallback(async (postId: string) => {
    if (likeInFlightRef.current.has(postId)) {
      return;
    }
    likeInFlightRef.current.add(postId);
    const rollback = optionsRef.current.onLikeOptimistic?.(postId);
    try {
      const res = await api.toggleLike(postId);
      optionsRef.current.onLikeToggled?.(postId, {
        liked: res.liked,
        likesCount: res.likesCount,
      });
    } catch (err) {
      rollback?.();
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        return;
      }
      const message =
        err instanceof ApiError ? err.message : '点赞失败，请稍后重试';
      optionsRef.current.onActionError?.(message);
    } finally {
      likeInFlightRef.current.delete(postId);
    }
  }, []);

  const handleToggleLike = React.useCallback(
    async (postId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      const { currentUser, onRequireAuth } = optionsRef.current;
      if (!currentUser) {
        onRequireAuth?.(() => {
          void executeToggleLike(postId);
        });
        return;
      }
      await executeToggleLike(postId);
    },
    [executeToggleLike],
  );

  const executeToggleBookmark = React.useCallback(async (postId: string) => {
    if (bookmarkInFlightRef.current.has(postId)) {
      return;
    }
    bookmarkInFlightRef.current.add(postId);
    const rollback = optionsRef.current.onBookmarkOptimistic?.(postId);
    try {
      const res = await api.toggleBookmark(postId);
      optionsRef.current.onBookmarkToggled?.(postId, {
        bookmarked: res.bookmarked,
        bookmarksCount: res.bookmarksCount,
      });
    } catch (err) {
      rollback?.();
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        return;
      }
      const message =
        err instanceof ApiError ? err.message : '收藏失败，请稍后重试';
      optionsRef.current.onActionError?.(message);
    } finally {
      bookmarkInFlightRef.current.delete(postId);
    }
  }, []);

  const handleToggleBookmark = React.useCallback(
    async (postId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      const { currentUser, onRequireAuth } = optionsRef.current;
      if (!currentUser) {
        onRequireAuth?.(() => {
          void executeToggleBookmark(postId);
        });
        return;
      }
      await executeToggleBookmark(postId);
    },
    [executeToggleBookmark],
  );

  const handleToggleRepost = React.useCallback(
    async (
      postId: string,
      currentlyReposted: boolean,
      e?: React.MouseEvent,
    ) => {
      e?.stopPropagation();
      const { currentUser, onRequireAuth } = optionsRef.current;
      if (!currentUser) {
        onRequireAuth?.();
        return;
      }
      if (repostInFlightRef.current.has(postId)) {
        return;
      }
      repostInFlightRef.current.add(postId);
      const rollback = optionsRef.current.onRepostOptimistic?.(
        postId,
        currentlyReposted,
      );
      try {
        const res = currentlyReposted
          ? await api.unrepostPost(postId)
          : await api.repostPost(postId);
        optionsRef.current.onRepostToggled?.(postId, {
          reposted: res.reposted,
          repostsCount: res.repostsCount,
          quotesCount: res.quotesCount,
        });
      } catch (err) {
        rollback?.();
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          return;
        }
        const fallbackMessage = currentlyReposted
          ? '取消转发失败，请稍后重试'
          : '转发失败，请稍后重试';
        const message =
          err instanceof ApiError && err.message
            ? err.message
            : fallbackMessage;
        optionsRef.current.onActionError?.(message);
      } finally {
        repostInFlightRef.current.delete(postId);
      }
    },
    [],
  );

  const handlePostShared = React.useCallback(
    (postId: string, sharesCount: number, channel?: ShareChannel) => {
      optionsRef.current.onShareSynced?.(postId, sharesCount);
      optionsRef.current.onPostShared?.(postId, sharesCount, channel);
    },
    [],
  );

  return {
    handleToggleLike,
    handleToggleBookmark,
    handleToggleRepost,
    handlePostShared,
  };
}
