import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import { ApiError } from '@/lib/apiClient';
import type { FollowedTopicItem, UserProfile } from '@/lib/apiTypes';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { followTopic, getFollowedTopics, unfollowTopic } from '@/lib/feedApi';
import {
  applyOptimisticTopicFollow,
  isTagFollowed,
  normalizeTopicKey,
} from '@/lib/topic-follow-state';

export interface UseTopicFollowOptions {
  currentUser: UserProfile | null;
  enabled?: boolean;
  onRequireAuth?: RequireAuthHandler;
  onChanged?: (tag: string, following: boolean) => void;
  onToast?: ShowToastFn;
}

export interface ToggleTopicFollowOptions {
  postsCount?: number;
  heatScore?: number;
  /** Force a specific target state instead of toggling current state */
  forceFollowing?: boolean;
}

export interface UseTopicFollowReturn {
  followedTopics: FollowedTopicItem[];
  followedTopicsLoading: boolean;
  followedTopicsError: string | null;
  pendingTopicKeys: Set<string>;
  isTopicFollowed: (tag: string) => boolean;
  isTopicFollowPending: (tag: string) => boolean;
  reloadFollowedTopics: () => Promise<void>;
  toggleTopicFollow: (
    tag: string,
    options?: ToggleTopicFollowOptions,
  ) => Promise<void>;
}

export function useTopicFollow(
  options: UseTopicFollowOptions,
): UseTopicFollowReturn {
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const [followedTopics, setFollowedTopics] = React.useState<
    FollowedTopicItem[]
  >([]);
  const [followedTopicsLoading, setFollowedTopicsLoading] =
    React.useState(false);
  const [followedTopicsError, setFollowedTopicsError] = React.useState<
    string | null
  >(null);
  const [pendingTopicKeys, setPendingTopicKeys] = React.useState<Set<string>>(
    () => new Set(),
  );

  const followedTopicsRef = React.useRef<FollowedTopicItem[]>(followedTopics);
  followedTopicsRef.current = followedTopics;
  const inFlightKeysRef = React.useRef<Set<string>>(new Set());
  const requestIdRef = React.useRef(0);
  const prevUserIdRef = React.useRef<string | null>(null);
  const loadedUserIdRef = React.useRef<string | null>(null);
  const inFlightUserIdRef = React.useRef<string | null>(null);

  const userId = options.currentUser?.id ?? null;
  const enabled = options.enabled ?? true;

  const reloadFollowedTopics = React.useCallback(async () => {
    const targetUserId = optionsRef.current.currentUser?.id ?? null;
    if (!targetUserId) {
      requestIdRef.current += 1;
      loadedUserIdRef.current = null;
      inFlightUserIdRef.current = null;
      setFollowedTopics([]);
      setFollowedTopicsError(null);
      setFollowedTopicsLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    inFlightUserIdRef.current = targetUserId;
    setFollowedTopicsLoading(true);
    setFollowedTopicsError(null);
    try {
      const res = await getFollowedTopics(100, 0);
      if (
        requestIdRef.current !== requestId ||
        optionsRef.current.currentUser?.id !== targetUserId
      ) {
        return;
      }
      loadedUserIdRef.current = targetUserId;
      setFollowedTopics(res.topics);
    } catch (err) {
      if (
        requestIdRef.current !== requestId ||
        optionsRef.current.currentUser?.id !== targetUserId
      ) {
        return;
      }
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        loadedUserIdRef.current = null;
        setFollowedTopics([]);
        return;
      }
      setFollowedTopicsError(
        err instanceof ApiError ? err.message : '加载已关注话题失败',
      );
    } finally {
      if (requestIdRef.current === requestId) {
        inFlightUserIdRef.current = null;
        setFollowedTopicsLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      requestIdRef.current += 1;
      loadedUserIdRef.current = null;
      inFlightUserIdRef.current = null;
      setFollowedTopics([]);
      setFollowedTopicsError(null);
      setFollowedTopicsLoading(false);
    }
    if (!userId || !enabled) {
      return;
    }
    if (
      loadedUserIdRef.current === userId ||
      inFlightUserIdRef.current === userId
    ) {
      return;
    }
    void reloadFollowedTopics();
  }, [userId, enabled, reloadFollowedTopics]);

  const isTopicFollowed = React.useCallback(
    (tag: string) => isTagFollowed(followedTopics, tag),
    [followedTopics],
  );

  const isTopicFollowPending = React.useCallback(
    (tag: string) => {
      const key = normalizeTopicKey(tag);
      return key ? pendingTopicKeys.has(key) : false;
    },
    [pendingTopicKeys],
  );

  const performToggle = React.useCallback(
    async (tag: string, toggleOptions?: ToggleTopicFollowOptions) => {
      const cleanTag = tag.trim().replace(/^#+/, '').trim();
      const key = normalizeTopicKey(cleanTag);
      if (!key) return;
      if (inFlightKeysRef.current.has(key)) return;

      const prevTopics = followedTopicsRef.current;
      const currentlyFollowed = isTagFollowed(prevTopics, cleanTag);
      const nextFollowing =
        toggleOptions?.forceFollowing !== undefined
          ? toggleOptions.forceFollowing
          : !currentlyFollowed;

      inFlightKeysRef.current.add(key);
      setPendingTopicKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });

      // Optimistic update
      setFollowedTopics((prev) =>
        applyOptimisticTopicFollow(prev, cleanTag, nextFollowing, {
          postsCount: toggleOptions?.postsCount,
          heatScore: toggleOptions?.heatScore,
        }),
      );

      try {
        const res = nextFollowing
          ? await followTopic(cleanTag)
          : await unfollowTopic(cleanTag);

        setFollowedTopics((prev) =>
          applyOptimisticTopicFollow(prev, res.tag || cleanTag, res.following, {
            postsCount: res.postsCount ?? toggleOptions?.postsCount,
            heatScore: res.heatScore ?? toggleOptions?.heatScore,
            followedAt: res.followedAt,
          }),
        );

        optionsRef.current.onChanged?.(res.tag || cleanTag, res.following);
        optionsRef.current.onToast?.(
          res.following
            ? `已关注话题 #${res.tag || cleanTag}`
            : `已取消关注话题 #${res.tag || cleanTag}`,
          'success',
        );
      } catch (err) {
        // Rollback
        setFollowedTopics(prevTopics);
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          return;
        }
        optionsRef.current.onToast?.(
          err instanceof ApiError
            ? err.message
            : '话题关注操作失败，请稍后重试',
          'error',
        );
      } finally {
        inFlightKeysRef.current.delete(key);
        setPendingTopicKeys((prev) => {
          if (!prev.has(key)) return prev;
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [],
  );

  const toggleTopicFollow = React.useCallback(
    async (tag: string, toggleOptions?: ToggleTopicFollowOptions) => {
      const { currentUser, onRequireAuth } = optionsRef.current;
      if (!currentUser) {
        if (onRequireAuth) {
          onRequireAuth(() => {
            void performToggle(tag, {
              ...toggleOptions,
              forceFollowing: true,
            });
          }, AUTH_PROMPT_CONTEXTS.topicFollow);
        }
        return;
      }
      await performToggle(tag, toggleOptions);
    },
    [performToggle],
  );

  return {
    followedTopics,
    followedTopicsLoading,
    followedTopicsError,
    pendingTopicKeys,
    isTopicFollowed,
    isTopicFollowPending,
    reloadFollowedTopics,
    toggleTopicFollow,
  };
}
