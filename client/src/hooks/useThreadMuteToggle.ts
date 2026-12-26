import * as React from 'react';
import type { ShowToastFn } from '@/components/ui/toast';
import { ApiError } from '@/lib/apiClient';
import type { MuteThreadResponse, PostItem, UserProfile } from '@/lib/apiTypes';
import {
  AUTH_PROMPT_CONTEXTS,
  type AuthPromptContext,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { muteThread, unmuteThread } from '@/lib/safetyApi';
import { emitSafetySync } from '@/lib/safetySync';

export type ThreadMuteTargetPost = Pick<
  PostItem,
  'id' | 'threadRootId' | 'isThreadMuted'
>;

export interface UseThreadMuteToggleOptions<
  TPost extends ThreadMuteTargetPost = PostItem,
> {
  currentUser: UserProfile | null;
  requireAuthThen?: (
    pendingAction: () => void,
    context?: AuthPromptContext,
  ) => void;
  onRequireAuth?: RequireAuthHandler;
  onToast?: ShowToastFn;
  onSuccess?: (
    res: MuteThreadResponse,
    nextMuted: boolean,
    post: TPost,
  ) => void;
}

export interface UseThreadMuteToggleReturn<
  TPost extends ThreadMuteTargetPost = PostItem,
> {
  toggling: boolean;
  togglingKeys: Set<string>;
  isToggling: (
    postOrKey: Pick<PostItem, 'id' | 'threadRootId'> | string,
  ) => boolean;
  toggleMuteThread: (post: TPost) => Promise<void>;
}

export interface ThreadMuteApiDeps {
  muteThread: (postId: string) => Promise<MuteThreadResponse>;
  unmuteThread: (postId: string) => Promise<MuteThreadResponse>;
}

export interface ThreadMuteToggleExecutionContext<
  TPost extends ThreadMuteTargetPost = PostItem,
> {
  getOptions: () => UseThreadMuteToggleOptions<TPost>;
  inFlight: Set<string>;
  onLockChange?: (lockKey: string, locked: boolean) => void;
  apiDeps?: ThreadMuteApiDeps;
}

export function getThreadMuteLockKey(
  post: Pick<PostItem, 'id' | 'threadRootId'>,
): string {
  return post.threadRootId ?? post.id;
}

async function runThreadMuteToggleRequest<TPost extends ThreadMuteTargetPost>(
  post: TPost,
  ctx: ThreadMuteToggleExecutionContext<TPost>,
): Promise<void> {
  const lockKey = getThreadMuteLockKey(post);
  if (ctx.inFlight.has(lockKey)) {
    return;
  }

  ctx.inFlight.add(lockKey);
  ctx.onLockChange?.(lockKey, true);

  const currentlyMuted = Boolean(post.isThreadMuted);
  const apiDeps = ctx.apiDeps ?? { muteThread, unmuteThread };

  try {
    const res = currentlyMuted
      ? await apiDeps.unmuteThread(post.id)
      : await apiDeps.muteThread(post.id);
    const nextMuted = Boolean(res.isThreadMuted);
    const { onSuccess, onToast } = ctx.getOptions();
    onSuccess?.(res, nextMuted, post);
    emitSafetySync({
      userId: '',
      action: nextMuted ? 'thread_mute' : 'thread_unmute',
      rootPostId: res.rootPostId,
      postId: post.id,
      unreadCount: res.unreadCount,
      unreadByType: res.unreadByType,
    });
    onToast?.(nextMuted ? '已静音此对话通知' : '已取消静音此对话通知');
  } catch (err) {
    const { onToast } = ctx.getOptions();
    onToast?.(
      err instanceof ApiError
        ? err.message
        : currentlyMuted
          ? '取消静音失败，请稍后重试'
          : '静音对话失败，请稍后重试',
      'error',
    );
  } finally {
    ctx.inFlight.delete(lockKey);
    ctx.onLockChange?.(lockKey, false);
  }
}

export async function executeThreadMuteToggle<
  TPost extends ThreadMuteTargetPost,
>(post: TPost, ctx: ThreadMuteToggleExecutionContext<TPost>): Promise<void> {
  const { currentUser, requireAuthThen, onRequireAuth } = ctx.getOptions();
  if (!currentUser) {
    const authHandler = requireAuthThen ?? onRequireAuth;
    authHandler?.(() => {
      void runThreadMuteToggleRequest(post, ctx);
    }, AUTH_PROMPT_CONTEXTS.muteThread);
    return;
  }

  await runThreadMuteToggleRequest(post, ctx);
}

export function useThreadMuteToggle<
  TPost extends ThreadMuteTargetPost = PostItem,
>(
  options: UseThreadMuteToggleOptions<TPost>,
): UseThreadMuteToggleReturn<TPost> {
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const [togglingKeys, setTogglingKeys] = React.useState<Set<string>>(
    () => new Set(),
  );
  const inFlightRef = React.useRef<Set<string>>(new Set());

  const isToggling = React.useCallback(
    (postOrKey: Pick<PostItem, 'id' | 'threadRootId'> | string) => {
      const key =
        typeof postOrKey === 'string'
          ? postOrKey
          : getThreadMuteLockKey(postOrKey);
      return togglingKeys.has(key);
    },
    [togglingKeys],
  );

  const toggleMuteThread = React.useCallback(async (post: TPost) => {
    await executeThreadMuteToggle(post, {
      getOptions: () => optionsRef.current,
      inFlight: inFlightRef.current,
      onLockChange: (lockKey, locked) => {
        setTogglingKeys((prev) => {
          if (locked) {
            if (prev.has(lockKey)) return prev;
            const next = new Set(prev);
            next.add(lockKey);
            return next;
          }
          if (!prev.has(lockKey)) return prev;
          const next = new Set(prev);
          next.delete(lockKey);
          return next;
        });
      },
    });
  }, []);

  return {
    toggling: togglingKeys.size > 0,
    togglingKeys,
    isToggling,
    toggleMuteThread,
  };
}
