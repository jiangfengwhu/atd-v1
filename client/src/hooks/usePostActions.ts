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

export interface UsePostActionsOptions {
  currentUser: UserProfile | null;
  shareSync?: ShareSyncState | null;
  postSync?: PostSyncState | null;
  onRequireAuth?: () => void;
  onUnauthorized?: () => void;
  onLikeToggled?: (postId: string, result: LikeToggleResult) => void;
  onBookmarkToggled?: (postId: string, result: BookmarkToggleResult) => void;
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
  const next = posts.map((post) => {
    if (post.id !== postId) return post;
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

  const { shareSync, postSync } = options;

  React.useEffect(() => {
    if (!shareSync) return;
    optionsRef.current.onShareSynced?.(shareSync.postId, shareSync.sharesCount);
  }, [shareSync]);

  React.useEffect(() => {
    if (!postSync) return;
    optionsRef.current.onPostSynced?.(postSync.postId, postSync.patch);
  }, [postSync]);

  const handleToggleLike = React.useCallback(
    async (postId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      const { currentUser, onRequireAuth } = optionsRef.current;
      if (!currentUser) {
        onRequireAuth?.();
        return;
      }
      try {
        const res = await api.toggleLike(postId);
        optionsRef.current.onLikeToggled?.(postId, {
          liked: res.liked,
          likesCount: res.likesCount,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          (
            optionsRef.current.onUnauthorized ??
            optionsRef.current.onRequireAuth
          )?.();
        }
      }
    },
    [],
  );

  const handleToggleBookmark = React.useCallback(
    async (postId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      const { currentUser, onRequireAuth } = optionsRef.current;
      if (!currentUser) {
        onRequireAuth?.();
        return;
      }
      try {
        const res = await api.toggleBookmark(postId);
        optionsRef.current.onBookmarkToggled?.(postId, {
          bookmarked: res.bookmarked,
          bookmarksCount: res.bookmarksCount,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          (
            optionsRef.current.onUnauthorized ??
            optionsRef.current.onRequireAuth
          )?.();
        }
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
    handlePostShared,
  };
}
