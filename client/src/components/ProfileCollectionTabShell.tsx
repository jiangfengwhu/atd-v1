import { Check, Copy, ExternalLink } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ListCardSkeleton } from '@/components/ui/skeletons';
import type { ShowToastFn } from '@/components/ui/toast';
import { copyTextToClipboard } from '@/lib/clipboard';
import { handleClientNavigation } from '@/lib/routes';

export const DEFAULT_COPY_FEEDBACK_MS = 2000;
const DEFAULT_COPY_ERROR_MESSAGE = '复制链接失败，请进入详情页复制地址栏';

export interface CopyShareLinkTimerRef {
  current: number | null;
}

export interface ExecuteCopyShareLinkParams {
  id: string;
  url: string;
  successMessage: string;
  errorMessage?: string;
  resetDelayMs?: number;
  resetTimerRef: CopyShareLinkTimerRef;
  mountedRef: { current: boolean };
  setCopiedId: React.Dispatch<React.SetStateAction<string | null>>;
  onToast?: ShowToastFn;
  copyText?: (text: string) => Promise<boolean>;
  setTimeoutFn?: (handler: () => void, timeout: number) => number;
  clearTimeoutFn?: (handle: number) => void;
}

export function clearCopiedResetTimer(
  resetTimerRef: CopyShareLinkTimerRef,
  clearTimeoutFn: (handle: number) => void = (handle) =>
    window.clearTimeout(handle),
): void {
  if (resetTimerRef.current !== null) {
    clearTimeoutFn(resetTimerRef.current);
    resetTimerRef.current = null;
  }
}

export async function executeCopyShareLink({
  id,
  url,
  successMessage,
  errorMessage = DEFAULT_COPY_ERROR_MESSAGE,
  resetDelayMs = DEFAULT_COPY_FEEDBACK_MS,
  resetTimerRef,
  mountedRef,
  setCopiedId,
  onToast,
  copyText = copyTextToClipboard,
  setTimeoutFn = (handler, timeout) => window.setTimeout(handler, timeout),
  clearTimeoutFn = (handle) => window.clearTimeout(handle),
}: ExecuteCopyShareLinkParams): Promise<boolean> {
  const ok = await copyText(url);
  if (!mountedRef.current) {
    return ok;
  }

  if (ok) {
    clearCopiedResetTimer(resetTimerRef, clearTimeoutFn);
    setCopiedId(id);
    onToast?.(successMessage, 'success');
    resetTimerRef.current = setTimeoutFn(() => {
      resetTimerRef.current = null;
      if (!mountedRef.current) return;
      setCopiedId((prev) => (prev === id ? null : prev));
    }, resetDelayMs);
  } else {
    onToast?.(errorMessage, 'error');
  }

  return ok;
}

export interface UseCopyShareLinkOptions {
  buildHref: (id: string) => string;
  successMessage: string;
  errorMessage?: string;
  onToast?: ShowToastFn;
  resetDelayMs?: number;
}

export interface UseCopyShareLinkResult {
  copiedId: string | null;
  copyLink: (id: string) => Promise<boolean>;
}

export function useCopyShareLink({
  buildHref,
  successMessage,
  errorMessage = DEFAULT_COPY_ERROR_MESSAGE,
  onToast,
  resetDelayMs = DEFAULT_COPY_FEEDBACK_MS,
}: UseCopyShareLinkOptions): UseCopyShareLinkResult {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const resetTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearCopiedResetTimer(resetTimerRef);
    };
  }, []);

  const copyLink = React.useCallback(
    async (id: string) => {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}${buildHref(id)}`;
      return executeCopyShareLink({
        id,
        url,
        successMessage,
        errorMessage,
        resetDelayMs,
        resetTimerRef,
        mountedRef,
        setCopiedId,
        onToast: onToastRef.current,
      });
    },
    [buildHref, errorMessage, resetDelayMs, successMessage],
  );

  return { copiedId, copyLink };
}

export interface ProfileCollectionTabShellProps {
  panelTestId: string;
  showOverviewBar: boolean;
  overviewTitle: React.ReactNode;
  overviewSubtitle: React.ReactNode;
  overviewAction?: React.ReactNode;
  loading: boolean;
  loadingLabel?: string;
  loadingFallback?: React.ReactNode;
  error: string | null;
  onRetry: () => void;
  isEmpty: boolean;
  emptyTestId: string;
  emptyIcon: React.ReactNode;
  emptyTitle: React.ReactNode;
  emptyDescription: React.ReactNode;
  emptyAction?: React.ReactNode;
  children?: React.ReactNode;
  afterContent?: React.ReactNode;
}

export function ProfileCollectionTabShell({
  panelTestId,
  showOverviewBar,
  overviewTitle,
  overviewSubtitle,
  overviewAction,
  loading,
  loadingLabel = '正在加载列表...',
  loadingFallback,
  error,
  onRetry,
  isEmpty,
  emptyTestId,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  emptyAction,
  children,
  afterContent,
}: ProfileCollectionTabShellProps) {
  return (
    <div data-testid={panelTestId} className="space-y-4 outline-none">
      {showOverviewBar && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface px-4 py-3 shadow-card">
          <div>
            <p className="text-sm font-bold text-ink-primary">
              {overviewTitle}
            </p>
            <p className="text-xs text-ink-muted tabular-nums">
              {overviewSubtitle}
            </p>
          </div>
          {overviewAction}
        </div>
      )}

      {loading ? (
        (loadingFallback ?? <ListCardSkeleton count={3} label={loadingLabel} />)
      ) : error ? (
        <Banner
          variant="danger"
          className="flex flex-col items-center justify-center rounded-3xl bg-surface py-10 text-center"
        >
          <p className="text-sm text-danger-fg">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-3"
          >
            重新加载
          </Button>
        </Banner>
      ) : isEmpty ? (
        <div
          data-testid={emptyTestId}
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface/80 px-6 py-12 text-center"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            {emptyIcon}
          </div>
          <p className="mt-3 text-sm font-semibold text-ink-primary">
            {emptyTitle}
          </p>
          <p className="mt-1 max-w-sm text-xs text-ink-muted">
            {emptyDescription}
          </p>
          {emptyAction}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">{children}</div>
      )}

      {afterContent}
    </div>
  );
}

export interface ProfileCollectionCardShellProps {
  testId: string;
  href: string;
  onOpen: () => void;
  meta: React.ReactNode;
  title: React.ReactNode;
  description?: string | null;
  body?: React.ReactNode;
  isCopied: boolean;
  onCopyLink: () => void;
  copyButtonTestId: string;
  extraActions?: React.ReactNode;
}

export function ProfileCollectionCardShell({
  testId,
  href,
  onOpen,
  meta,
  title,
  description,
  body,
  isCopied,
  onCopyLink,
  copyButtonTestId,
  extraActions,
}: ProfileCollectionCardShellProps) {
  return (
    <article
      data-testid={testId}
      className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card transition hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <a
          href={href}
          onClick={(e) => handleClientNavigation(e, onOpen)}
          className="min-w-0 flex-1 group"
        >
          {meta}
          <h3 className="mt-2 truncate text-base font-bold text-ink-primary group-hover:text-accent">
            {title}
          </h3>
          {description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
              {description}
            </p>
          )}
        </a>

        <a
          href={href}
          onClick={(e) => handleClientNavigation(e, onOpen)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line-subtle px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:border-accent/40 hover:text-accent"
        >
          <span>查看</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {body}

      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-line-subtle/70 pt-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onCopyLink}
          data-testid={copyButtonTestId}
        >
          {isCopied ? (
            <Check className="mr-1.5 h-3.5 w-3.5 text-success-fg" />
          ) : (
            <Copy className="mr-1.5 h-3.5 w-3.5" />
          )}
          {isCopied ? '已复制链接' : '复制链接'}
        </Button>
        {extraActions}
      </div>
    </article>
  );
}
