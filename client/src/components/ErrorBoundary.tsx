import { AlertTriangle, RefreshCw, RotateCcw, X } from 'lucide-react';
import * as React from 'react';
import { isChunkLoadError } from '@/lib/chunkError';
import { reportClientError } from '@/lib/errorReporter';

export { isChunkLoadError };

export type ErrorBoundaryVariant = 'page' | 'section' | 'dialog';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  variant?: ErrorBoundaryVariant;
  resetKeys?: ReadonlyArray<unknown>;
  onReset?: () => void;
  onClose?: () => void;
  title?: string;
  description?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

function haveResetKeysChanged(
  prevKeys?: ReadonlyArray<unknown>,
  nextKeys?: ReadonlyArray<unknown>,
): boolean {
  if (prevKeys === nextKeys) return false;
  if (!prevKeys || !nextKeys) return true;
  if (prevKeys.length !== nextKeys.length) return true;
  for (let i = 0; i < prevKeys.length; i += 1) {
    if (!Object.is(prevKeys[i], nextKeys[i])) {
      return true;
    }
  }
  return false;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    reportClientError({
      errorName: error.name || 'ReactRenderError',
      message: error.message || 'Component render crash',
      stack: [error.stack || '', errorInfo.componentStack || '']
        .filter(Boolean)
        .join('\n'),
    });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      haveResetKeysChanged(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  private handleClose = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onClose?.();
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const variant = this.props.variant ?? 'page';
    const chunkError = isChunkLoadError(this.state.error);

    const heading =
      this.props.title ??
      (chunkError
        ? '检测到页面资源更新'
        : variant === 'page'
          ? '页面渲染出现异常'
          : variant === 'dialog'
            ? '弹窗内容加载失败'
            : '当前区域加载异常');

    const bodyText =
      this.props.description ??
      (chunkError
        ? '站点刚刚发布了新版本，当前页面缓存的模块已失效，刷新页面即可恢复正常。'
        : variant === 'page'
          ? '该问题已自动上报给开发团队进行排查修复，你可以先刷新页面继续使用。'
          : '该问题已自动上报，其余区域仍可正常浏览。你可以尝试重新加载当前模块。');

    if (variant === 'dialog') {
      return (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={heading}
          data-testid="error-boundary-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-sm rounded-3xl border border-line-subtle bg-surface p-6 text-center text-ink-primary shadow-2xl">
            {this.props.onClose && (
              <button
                type="button"
                onClick={this.handleClose}
                aria-label="关闭弹窗"
                className="absolute right-4 top-4 rounded-full p-2 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-warning-bg text-warning-fg">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-base font-bold text-ink-primary">
              {heading}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              {bodyText}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {chunkError ? (
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>刷新页面</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重试</span>
                </button>
              )}
              {this.props.onClose && (
                <button
                  type="button"
                  onClick={this.handleClose}
                  className="inline-flex items-center justify-center rounded-full border border-line-strong bg-surface-subtle px-4 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                >
                  关闭
                </button>
              )}
            </div>
          </div>
        </div>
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
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>刷新页面</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition hover:bg-accent-hover"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重新尝试</span>
                </button>
                <button
                  type="button"
                  onClick={this.handleReload}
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
          <h1 className="mt-3 text-base font-bold text-ink-primary">
            {heading}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            {bodyText}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {!chunkError && (
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-surface-subtle px-5 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>尝试恢复</span>
              </button>
            )}
            <button
              type="button"
              onClick={this.handleReload}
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
}
