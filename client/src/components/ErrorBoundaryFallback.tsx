import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import type { ErrorBoundaryVariant } from '@/components/ErrorBoundary';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

export interface ErrorBoundaryFallbackProps {
  variant: ErrorBoundaryVariant;
  chunkError: boolean;
  title?: string;
  description?: string;
  canClose: boolean;
  onRetry: () => void;
  onClose: () => void;
  onReload: () => void;
}

export function ErrorBoundaryFallback({
  variant,
  chunkError,
  title,
  description,
  canClose,
  onRetry,
  onClose,
  onReload,
}: ErrorBoundaryFallbackProps) {
  const heading =
    title ??
    (chunkError
      ? '检测到页面资源更新'
      : variant === 'page'
        ? '页面渲染出现异常'
        : variant === 'dialog'
          ? '弹窗内容加载失败'
          : '当前区域加载异常');

  const bodyText =
    description ??
    (chunkError
      ? '站点刚刚发布了新版本，当前页面缓存的模块已失效，刷新页面即可恢复正常。'
      : variant === 'page'
        ? '该问题已自动上报给开发团队进行排查修复，你可以先刷新页面继续使用。'
        : '该问题已自动上报，其余区域仍可正常浏览。你可以尝试重新加载当前模块。');
  if (variant === 'dialog') {
    return (
      <Dialog
        open={true}
        onOpenChange={(open) => {
          if (!open && canClose) {
            onClose();
          }
        }}
      >
        <DialogContent
          role="alertdialog"
          aria-modal="true"
          aria-label={heading}
          hideClose={!canClose}
          data-testid="error-boundary-dialog"
          onEscapeKeyDown={(event) => {
            if (!canClose) {
              event.preventDefault();
            }
          }}
          onPointerDownOutside={(event) => {
            if (!canClose) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            if (!canClose) {
              event.preventDefault();
            }
          }}
          className="max-w-sm text-center"
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-warning-bg text-warning-fg">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <DialogTitle className="mt-3 text-base font-bold text-ink-primary">
            {heading}
          </DialogTitle>
          <DialogDescription className="mt-2 text-xs leading-relaxed text-ink-muted">
            {bodyText}
          </DialogDescription>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {chunkError ? (
              <button
                type="button"
                onClick={onReload}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>刷新页面</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重试</span>
              </button>
            )}
            {canClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-full border border-line-strong bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
              >
                关闭
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (variant === 'section') {
    return (
      <div
        role="alert"
        data-testid="error-boundary-section"
        className="rounded-2xl border border-line-subtle bg-surface p-6 text-center text-ink-primary shadow-card"
      >
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-warning-bg text-warning-fg">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="mt-3 text-sm font-bold text-ink-primary">{heading}</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-ink-muted">
          {bodyText}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {chunkError ? (
            <button
              type="button"
              onClick={onReload}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>刷新页面</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重新尝试</span>
              </button>
              <button
                type="button"
                onClick={onReload}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface-subtle px-4 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>刷新页面</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-testid="error-boundary-page"
      className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink-primary"
    >
      <div className="w-full max-w-md rounded-2xl border border-line-subtle bg-surface p-6 text-center shadow-sm">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-warning-bg text-warning-fg">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="mt-3 text-base font-bold text-ink-primary">{heading}</h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
          {bodyText}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {!chunkError && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface-subtle px-5 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>尝试恢复</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReload}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>重新加载页面</span>
          </button>
        </div>
      </div>
    </div>
  );
}
