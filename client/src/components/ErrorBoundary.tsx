import * as React from 'react';
import { isChunkLoadError } from '@/lib/chunkError';
import { reportClientError } from '@/lib/errorReporter';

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

interface InlineFallbackProps {
  variant: ErrorBoundaryVariant;
  chunkError: boolean;
  title?: string;
  description?: string;
  canClose: boolean;
  onRetry: () => void;
  onClose: () => void;
  onReload: () => void;
}

const INLINE_FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function InlineErrorBoundaryFallback({
  variant,
  chunkError,
  title,
  description,
  canClose,
  onRetry,
  onClose,
  onReload,
}: InlineFallbackProps) {
  const isDialog = variant === 'dialog';
  const heading = title ?? (chunkError ? '检测到页面资源更新' : '页面加载异常');
  const body = description ?? '请刷新页面恢复。';
  const dialogRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!isDialog) {
      return;
    }

    const container = dialogRef.current;
    if (!container) {
      return;
    }

    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const getFocusableElements = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>(INLINE_FOCUSABLE_SELECTOR),
      ).filter(
        (el) =>
          !el.hasAttribute('disabled') && el.getAttribute('tabindex') !== '-1',
      );

    const initialTarget = getFocusableElements()[0] ?? container;
    initialTarget.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (canClose) {
          onClose();
        }
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const focusable = getFocusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      if (previousActive?.isConnected) {
        previousActive.focus();
      }
    };
  }, [canClose, isDialog, onClose]);

  const card = (
    <div className="w-full max-w-sm rounded-2xl border border-line-subtle bg-surface p-5 text-center text-ink-primary">
      <p className="text-sm font-bold">{heading}</p>
      <p className="mt-1.5 text-xs text-ink-muted">{body}</p>
      <div className="mt-4 flex justify-center gap-2">
        {!chunkError && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-line-strong px-4 py-1.5 text-xs font-semibold"
          >
            重试
          </button>
        )}
        <button
          type="button"
          onClick={onReload}
          className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground"
        >
          刷新页面
        </button>
        {isDialog && canClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-line-strong px-4 py-1.5 text-xs font-semibold"
          >
            关闭
          </button>
        )}
      </div>
    </div>
  );

  if (isDialog) {
    return (
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-label={heading}
        data-state="open"
        data-testid="error-boundary-dialog"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 outline-none"
      >
        {card}
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-testid={`error-boundary-${variant}`}
      className={
        variant === 'section'
          ? 'flex justify-center p-4'
          : 'flex min-h-screen items-center justify-center bg-canvas p-4'
      }
    >
      {card}
    </div>
  );
}

const LazyErrorBoundaryFallback = React.lazy(() =>
  import('./ErrorBoundaryFallback')
    .then((m) => ({ default: m.ErrorBoundaryFallback }))
    .catch(() => ({ default: InlineErrorBoundaryFallback })),
);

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

    const fallbackProps: InlineFallbackProps = {
      variant: this.props.variant ?? 'page',
      chunkError: isChunkLoadError(this.state.error),
      title: this.props.title,
      description: this.props.description,
      canClose: Boolean(this.props.onClose),
      onRetry: this.handleRetry,
      onClose: this.handleClose,
      onReload: this.handleReload,
    };

    return (
      <React.Suspense
        fallback={<InlineErrorBoundaryFallback {...fallbackProps} />}
      >
        <LazyErrorBoundaryFallback {...fallbackProps} />
      </React.Suspense>
    );
  }
}
