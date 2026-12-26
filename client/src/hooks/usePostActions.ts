import * as React from 'react';
import { ApiError } from '@/lib/apiClient';
import type { PostItem, ShareChannel, UserProfile } from '@/lib/apiTypes';
import {
  AUTH_PROMPT_CONTEXTS,
  type AuthPromptContext,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import {
  repostPost as apiRepostPost,
  toggleBookmark as apiToggleBookmark,
  toggleLike as apiToggleLike,
  unrepostPost as apiUnrepostPost,
} from '@/lib/feedApi';
import {
  applyPostSyncToList,
  type PostSyncPatch,
  type PostSyncPinContext,
  type PostSyncState,
  patchPostInList,
  sortProfilePostsWithPinned,
} from '@/lib/postSync';

export {
  applyPostSyncToList,
  type PostSyncPatch,
  type PostSyncPinContext,
  type PostSyncState,
  patchPostInList,
  sortProfilePostsWithPinned,
};

export interface ShareSyncState {
  postId: string;
  sharesCount: number;
  seq: number;
}

export interface LikeToggleResult {
  liked: boolean;
  likesCount: number;
}

export interface BookmarkToggleResult {
  bookmarked: boolean;
  bookmarksCount: number;
  removedCollectionIds?: string[];
  restoredCollectionIds?: string[];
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
  onRequireAuth?: RequireAuthHandler;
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
  onPostSynced?: (
    postId: string,
    patch: PostSyncPatch,
    pinContext?: PostSyncPinContext,
  ) => void;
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

export type OptimisticPostToggleAction = 'like' | 'bookmark' | 'repost';

export interface OptimisticToggleTransition {
  nextActive: boolean;
  delta: 1 | -1;
  optimisticPatch: Partial<PostItem>;
  rollbackPatch: Partial<PostItem>;
}

export interface OptimisticToggleResult {
  transition: OptimisticToggleTransition;
  rollback: () => void;
}

export function computeOptimisticPostToggle(
  post: PostItem,
  action: 'like' | 'bookmark',
): OptimisticToggleTransition;
export function computeOptimisticPostToggle(
  post: PostItem,
  action: 'repost',
  currentlyReposted: boolean,
): OptimisticToggleTransition;
export function computeOptimisticPostToggle(
  post: PostItem,
  action: OptimisticPostToggleAction,
  currentlyReposted?: boolean,
): OptimisticToggleTransition {
  if (action === 'like') {
    const prevActive = post.likedByMe;
    const prevCount = post.likesCount;
    const nextActive = !prevActive;
    const delta: 1 | -1 = nextActive ? 1 : -1;
    const nextCount = Math.max(0, prevCount + delta);
    return {
      nextActive,
      delta,
      optimisticPatch: { likedByMe: nextActive, likesCount: nextCount },
      rollbackPatch: { likedByMe: prevActive, likesCount: prevCount },
    };
  }
  if (action === 'bookmark') {
    const prevActive = post.bookmarkedByMe;
    const prevCount = post.bookmarksCount;
    const nextActive = !prevActive;
    const delta: 1 | -1 = nextActive ? 1 : -1;
    const nextCount = Math.max(0, prevCount + delta);
    return {
      nextActive,
      delta,
      optimisticPatch: {
        bookmarkedByMe: nextActive,
        bookmarksCount: nextCount,
      },
      rollbackPatch: {
        bookmarkedByMe: prevActive,
        bookmarksCount: prevCount,
      },
    };
  }
  const prevActive = Boolean(post.repostedByMe);
  const prevCount = post.repostsCount ?? 0;
  const nextActive = !(currentlyReposted ?? prevActive);
  const delta: 1 | -1 = nextActive ? 1 : -1;
  const nextCount = Math.max(0, prevCount + delta);
  return {
    nextActive,
    delta,
    optimisticPatch: { repostedByMe: nextActive, repostsCount: nextCount },
    rollbackPatch: { repostedByMe: prevActive, repostsCount: prevCount },
  };
}

export function applyOptimisticToggleInList(
  posts: PostItem[],
  setPosts: (updater: (prev: PostItem[]) => PostItem[]) => void,
  postId: string,
  action: 'like' | 'bookmark',
): OptimisticToggleResult | undefined;
export function applyOptimisticToggleInList(
  posts: PostItem[],
  setPosts: (updater: (prev: PostItem[]) => PostItem[]) => void,
  postId: string,
  action: 'repost',
  currentlyReposted: boolean,
): OptimisticToggleResult | undefined;
export function applyOptimisticToggleInList(
  posts: PostItem[],
  setPosts: (updater: (prev: PostItem[]) => PostItem[]) => void,
  postId: string,
  action: OptimisticPostToggleAction,
  currentlyReposted?: boolean,
): OptimisticToggleResult | undefined {
  const target = posts.find((post) => post.id === postId);
  if (!target) return undefined;
  const transition =
    action === 'repost'
      ? computeOptimisticPostToggle(
          target,
          'repost',
          Boolean(currentlyReposted),
        )
      : computeOptimisticPostToggle(target, action);
  setPosts((prev) => patchPostInList(prev, postId, transition.optimisticPatch));
  return {
    transition,
    rollback: () => {
      setPosts((prev) =>
        patchPostInList(prev, postId, transition.rollbackPatch),
      );
    },
  };
}

export function applyOptimisticToggleOnPost(
  post: PostItem | null,
  setPost: (updater: (prev: PostItem | null) => PostItem | null) => void,
  postId: string,
  action: 'like' | 'bookmark',
): OptimisticToggleResult | undefined;
export function applyOptimisticToggleOnPost(
  post: PostItem | null,
  setPost: (updater: (prev: PostItem | null) => PostItem | null) => void,
  postId: string,
  action: 'repost',
  currentlyReposted: boolean,
): OptimisticToggleResult | undefined;
export function applyOptimisticToggleOnPost(
  post: PostItem | null,
  setPost: (updater: (prev: PostItem | null) => PostItem | null) => void,
  postId: string,
  action: OptimisticPostToggleAction,
  currentlyReposted?: boolean,
): OptimisticToggleResult | undefined {
  if (!post || post.id !== postId) return undefined;
  const transition =
    action === 'repost'
      ? computeOptimisticPostToggle(post, 'repost', Boolean(currentlyReposted))
      : computeOptimisticPostToggle(post, action);
  setPost((prev) =>
    prev && prev.id === postId
      ? { ...prev, ...transition.optimisticPatch }
      : prev,
  );
  return {
    transition,
    rollback: () => {
      setPost((prev) =>
        prev && prev.id === postId
          ? { ...prev, ...transition.rollbackPatch }
          : prev,
      );
    },
  };
}

export interface AuthGuardedToggleConfig<TResult> {
  inFlightRef: React.MutableRefObject<Set<string>>;
  optionsRef: React.MutableRefObject<UsePostActionsOptions>;
  onOptimistic: (
    options: UsePostActionsOptions,
    postId: string,
  ) => (() => void) | undefined;
  request: (postId: string) => Promise<TResult>;
  onSuccess: (
    options: UsePostActionsOptions,
    postId: string,
    res: TResult,
  ) => void;
  fallbackErrorMessage: string;
  authPromptContext?: AuthPromptContext;
}

export function createAuthGuardedToggleHandler<TResult>({
  inFlightRef,
  optionsRef,
  onOptimistic,
  request,
  onSuccess,
  fallbackErrorMessage,
  authPromptContext,
}: AuthGuardedToggleConfig<TResult>): (
  postId: string,
  e?: React.MouseEvent,
) => Promise<void> {
  const execute = async (postId: string) => {
    if (inFlightRef.current.has(postId)) {
      return;
    }
    inFlightRef.current.add(postId);
    const rollback = onOptimistic(optionsRef.current, postId);
    try {
      const res = await request(postId);
      onSuccess(optionsRef.current, postId, res);
    } catch (err) {
      rollback?.();
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        return;
      }
      const message =
        err instanceof ApiError ? err.message : fallbackErrorMessage;
      optionsRef.current.onActionError?.(message);
    } finally {
      inFlightRef.current.delete(postId);
    }
  };

  return async (postId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const { currentUser, onRequireAuth } = optionsRef.current;
    if (!currentUser) {
      onRequireAuth?.(() => {
        void execute(postId);
      }, authPromptContext);
      return;
    }
    await execute(postId);
  };
}

export interface AuthGuardedRepostConfig {
  inFlightRef: React.MutableRefObject<Set<string>>;
  optionsRef: React.MutableRefObject<UsePostActionsOptions>;
  repostPost?: (postId: string) => Promise<RepostToggleResult>;
  unrepostPost?: (postId: string) => Promise<RepostToggleResult>;
}

export function createAuthGuardedRepostHandler({
  inFlightRef,
  optionsRef,
  repostPost = (postId) => apiRepostPost(postId),
  unrepostPost = (postId) => apiUnrepostPost(postId),
}: AuthGuardedRepostConfig): (
  postId: string,
  currentlyReposted: boolean,
  e?: React.MouseEvent,
) => Promise<void> {
  const execute = async (postId: string, currentlyReposted: boolean) => {
    if (inFlightRef.current.has(postId)) {
      return;
    }
    inFlightRef.current.add(postId);
    const rollback = optionsRef.current.onRepostOptimistic?.(
      postId,
      currentlyReposted,
    );
    try {
      const res = currentlyReposted
        ? await unrepostPost(postId)
        : await repostPost(postId);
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
        err instanceof ApiError && err.message ? err.message : fallbackMessage;
      optionsRef.current.onActionError?.(message);
    } finally {
      inFlightRef.current.delete(postId);
    }
  };

  return async (
    postId: string,
    currentlyReposted: boolean,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    const { currentUser, onRequireAuth } = optionsRef.current;
    if (!currentUser) {
      onRequireAuth?.(() => {
        void execute(postId, currentlyReposted);
      }, AUTH_PROMPT_CONTEXTS.repost);
      return;
    }
    await execute(postId, currentlyReposted);
  };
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
    optionsRef.current.onPostSynced?.(
      postSync.postId,
      postSync.patch,
      postSync.pinContext,
    );
  }, [postSync]);

  const handleToggleLike = React.useMemo(
    () =>
      createAuthGuardedToggleHandler({
        inFlightRef: likeInFlightRef,
        optionsRef,
        onOptimistic: (opts, postId) => opts.onLikeOptimistic?.(postId),
        request: (postId) => apiToggleLike(postId),
        onSuccess: (opts, postId, res) => {
          opts.onLikeToggled?.(postId, {
            liked: res.liked,
            likesCount: res.likesCount,
          });
        },
        fallbackErrorMessage: '点赞失败，请稍后重试',
        authPromptContext: AUTH_PROMPT_CONTEXTS.like,
      }),
    [],
  );

  const handleToggleBookmark = React.useMemo(
    () =>
      createAuthGuardedToggleHandler({
        inFlightRef: bookmarkInFlightRef,
        optionsRef,
        onOptimistic: (opts, postId) => opts.onBookmarkOptimistic?.(postId),
        request: (postId) => apiToggleBookmark(postId),
        onSuccess: (opts, postId, res) => {
          opts.onBookmarkToggled?.(postId, {
            bookmarked: res.bookmarked,
            bookmarksCount: res.bookmarksCount,
            ...(res.removedCollectionIds !== undefined
              ? { removedCollectionIds: res.removedCollectionIds }
              : {}),
            ...(res.restoredCollectionIds !== undefined
              ? { restoredCollectionIds: res.restoredCollectionIds }
              : {}),
          });
        },
        fallbackErrorMessage: '收藏失败，请稍后重试',
        authPromptContext: AUTH_PROMPT_CONTEXTS.bookmark,
      }),
    [],
  );

  const handleToggleRepost = React.useMemo(
    () =>
      createAuthGuardedRepostHandler({
        inFlightRef: repostInFlightRef,
        optionsRef,
      }),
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
