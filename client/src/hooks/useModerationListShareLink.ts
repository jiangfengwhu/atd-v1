import * as React from 'react';
import type { ModerationListActionMode, ModerationListItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import type { RequireAuthHandler } from '@/lib/authPrompt';
import {
  subscribeModerationList,
  unsubscribeModerationList,
} from '@/lib/moderationListsApi';
import { buildModerationListHref } from '@/lib/routes';
import { emitSafetySync } from '@/lib/safetySync';

export const MODERATION_LIST_COPY_RESET_MS = 1800;

export type ModerationListToastTone = 'info' | 'success' | 'error';
export type ModerationListToastFn = (
  message: string,
  tone?: ModerationListToastTone,
) => void;

export function buildModerationListShareUrl(
  listId: string,
  origin?: string,
): string {
  const resolvedOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${resolvedOrigin}${buildModerationListHref(listId)}`;
}

export interface CopyModerationListShareLinkDeps {
  writeText?: (text: string) => Promise<void>;
  origin?: string;
  successMessage?: string;
  onToast?: ModerationListToastFn;
}

export async function copyModerationListShareLink(
  listId: string,
  deps: CopyModerationListShareLinkDeps = {},
): Promise<{ copied: boolean; shareUrl: string }> {
  const shareUrl = buildModerationListShareUrl(listId, deps.origin);
  const writeText =
    deps.writeText ?? ((text: string) => navigator.clipboard.writeText(text));
  const successMessage = deps.successMessage ?? '已复制公开治理名单分享链接';

  try {
    await writeText(shareUrl);
    deps.onToast?.(successMessage, 'success');
    return { copied: true, shareUrl };
  } catch {
    deps.onToast?.(`分享链接：${shareUrl}`, 'info');
    return { copied: false, shareUrl };
  }
}

export interface UseModerationListShareLinkOptions {
  onToast?: ModerationListToastFn;
  successMessage?: string;
  durationMs?: number;
  resetKey?: string | number | boolean | null;
}

export interface UseModerationListShareLinkReturn {
  copiedId: string | null;
  isCopied: (listId: string) => boolean;
  copyShareLink: (listId: string) => Promise<boolean>;
  resetCopied: () => void;
}

export function useModerationListShareLink({
  onToast,
  successMessage = '已复制公开治理名单分享链接',
  durationMs = MODERATION_LIST_COPY_RESET_MS,
  resetKey,
}: UseModerationListShareLinkOptions = {}): UseModerationListShareLinkReturn {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;

  const clearTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetCopied = React.useCallback(() => {
    clearTimer();
    setCopiedId(null);
  }, [clearTimer]);

  React.useEffect(() => {
    void resetKey;
    resetCopied();
  }, [resetKey, resetCopied]);

  React.useEffect(() => clearTimer, [clearTimer]);

  const copyShareLink = React.useCallback(
    async (listId: string) => {
      const { copied } = await copyModerationListShareLink(listId, {
        successMessage,
        onToast: onToastRef.current,
      });
      if (!copied) {
        return false;
      }
      clearTimer();
      setCopiedId(listId);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setCopiedId((prev) => (prev === listId ? null : prev));
      }, durationMs);
      return true;
    },
    [clearTimer, durationMs, successMessage],
  );

  const isCopied = React.useCallback(
    (listId: string) => copiedId === listId,
    [copiedId],
  );

  return {
    copiedId,
    isCopied,
    copyShareLink,
    resetCopied,
  };
}

export type ModerationListSubscribeResult = Awaited<
  ReturnType<typeof subscribeModerationList>
>;
export type ModerationListUnsubscribeResult = Awaited<
  ReturnType<typeof unsubscribeModerationList>
>;

export interface ModerationListSubscriptionPatch {
  subscribersCount: number;
  subscription: {
    actionMode: ModerationListActionMode;
    createdAt: string;
    updatedAt: string;
  };
}

export interface ModerationListUnsubscribePatch {
  subscribersCount: number;
  subscription: null;
}

export function buildModerationListSubscriptionPatch(
  res: ModerationListSubscribeResult,
): ModerationListSubscriptionPatch {
  return {
    subscribersCount: res.subscribersCount,
    subscription: {
      actionMode: res.actionMode,
      createdAt: res.createdAt,
      updatedAt: res.updatedAt,
    },
  };
}

export function applyModerationListSubscriptionPatch(
  list: ModerationListItem,
  res: ModerationListSubscribeResult,
): ModerationListItem {
  return {
    ...list,
    ...buildModerationListSubscriptionPatch(res),
  };
}

export function applyModerationListUnsubscribePatch(
  list: ModerationListItem,
  res: ModerationListUnsubscribeResult,
): ModerationListItem {
  return {
    ...list,
    subscribersCount: res.subscribersCount,
    subscription: null,
  };
}

export interface ExecuteModerationListSubscribeParams {
  list: Pick<ModerationListItem, 'id' | 'name' | 'subscription'>;
  mode: ModerationListActionMode;
  isAuthenticated?: boolean;
  onRequireAuth?: RequireAuthHandler;
  subscribeFn?: typeof subscribeModerationList;
  emitSync?: typeof emitSafetySync;
  onBeforeRequest?: () => void;
  onSuccess?: (res: ModerationListSubscribeResult) => void;
  onError?: (message: string) => void;
  onFinally?: () => void;
  fallbackErrorMessage?: string;
}

export async function executeModerationListSubscribe(
  params: ExecuteModerationListSubscribeParams,
  internal?: { skipAuthCheck?: boolean },
): Promise<ModerationListSubscribeResult | null> {
  const {
    list,
    mode,
    isAuthenticated = true,
    onRequireAuth,
    subscribeFn = subscribeModerationList,
    emitSync = emitSafetySync,
    onBeforeRequest,
    onSuccess,
    onError,
    onFinally,
    fallbackErrorMessage = '订阅治理名单失败',
  } = params;

  if (!internal?.skipAuthCheck && !isAuthenticated) {
    onRequireAuth?.(() => {
      void executeModerationListSubscribe(params, { skipAuthCheck: true });
    });
    return null;
  }

  onBeforeRequest?.();
  const wasSubscribed = Boolean(list.subscription);
  try {
    const res = await subscribeFn(list.id, mode);
    onSuccess?.(res);
    emitSync({
      userId: '',
      action: wasSubscribed
        ? 'moderation_list_update'
        : 'moderation_list_subscribe',
      moderationListId: list.id,
      actionMode: mode,
    });
    return res;
  } catch (err) {
    onError?.(err instanceof ApiError ? err.message : fallbackErrorMessage);
    return null;
  } finally {
    onFinally?.();
  }
}

export interface ExecuteModerationListUnsubscribeParams {
  list: Pick<ModerationListItem, 'id' | 'name'>;
  isAuthenticated?: boolean;
  unsubscribeFn?: typeof unsubscribeModerationList;
  emitSync?: typeof emitSafetySync;
  onBeforeRequest?: () => void;
  onSuccess?: (res: ModerationListUnsubscribeResult) => void;
  onError?: (message: string) => void;
  onFinally?: () => void;
  fallbackErrorMessage?: string;
}

export async function executeModerationListUnsubscribe({
  list,
  isAuthenticated = true,
  unsubscribeFn = unsubscribeModerationList,
  emitSync = emitSafetySync,
  onBeforeRequest,
  onSuccess,
  onError,
  onFinally,
  fallbackErrorMessage = '退订治理名单失败',
}: ExecuteModerationListUnsubscribeParams): Promise<ModerationListUnsubscribeResult | null> {
  if (!isAuthenticated) {
    return null;
  }

  onBeforeRequest?.();
  try {
    const res = await unsubscribeFn(list.id);
    onSuccess?.(res);
    emitSync({
      userId: '',
      action: 'moderation_list_unsubscribe',
      moderationListId: list.id,
    });
    return res;
  } catch (err) {
    onError?.(err instanceof ApiError ? err.message : fallbackErrorMessage);
    return null;
  } finally {
    onFinally?.();
  }
}
