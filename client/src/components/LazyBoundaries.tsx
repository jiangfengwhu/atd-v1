import * as React from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { DialogLoadingFallback } from '@/components/ResilienceFallbacks';
import { isChunkLoadError } from '@/lib/chunkError';
import { reportClientError } from '@/lib/errorReporter';

export interface LazyDialogBoundaryProps {
  children?: React.ReactNode;
  resetKeys?: ReadonlyArray<unknown>;
  onClose?: () => void;
  onReset?: () => void;
  title?: string;
  description?: string;
  fallback?: React.ReactNode;
}

export function LazyDialogBoundary({
  children,
  resetKeys,
  onClose,
  onReset,
  title,
  description,
  fallback,
}: LazyDialogBoundaryProps) {
  return (
    <ErrorBoundary
      variant="dialog"
      resetKeys={resetKeys}
      onClose={onClose}
      onReset={onReset}
      title={title}
      description={description}
    >
      <React.Suspense fallback={fallback ?? <DialogLoadingFallback />}>
        {children}
      </React.Suspense>
    </ErrorBoundary>
  );
}

export interface LazySectionBoundaryProps {
  children?: React.ReactNode;
  fallback: React.ReactNode;
  resetKeys?: ReadonlyArray<unknown>;
  onReset?: () => void;
  title?: string;
  description?: string;
}

export function LazySectionBoundary({
  children,
  fallback,
  resetKeys,
  onReset,
  title,
  description,
}: LazySectionBoundaryProps) {
  return (
    <ErrorBoundary
      variant="section"
      resetKeys={resetKeys}
      onReset={onReset}
      title={title}
      description={description}
    >
      <React.Suspense fallback={fallback}>{children}</React.Suspense>
    </ErrorBoundary>
  );
}

export interface LazyMenuBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  resetKeys?: ReadonlyArray<unknown>;
  onError?: (error: Error, isChunkError: boolean) => void;
}

interface LazyMenuBoundaryState {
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

export function getLazyMenuErrorMessage(chunkError: boolean): string {
  return chunkError
    ? '检测到页面资源更新，请刷新页面后重试'
    : '菜单加载失败，请重试或刷新页面';
}

export class LazyMenuBoundary extends React.Component<
  LazyMenuBoundaryProps,
  LazyMenuBoundaryState
> {
  constructor(props: LazyMenuBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): LazyMenuBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    reportClientError({
      errorName: error.name || 'LazyMenuRenderError',
      message: error.message || 'Lazy menu render crash',
      stack: [error.stack || '', errorInfo.componentStack || '']
        .filter(Boolean)
        .join('\n'),
    });
    this.props.onError?.(error, isChunkLoadError(error));
  }

  componentDidUpdate(prevProps: LazyMenuBoundaryProps): void {
    if (
      this.state.hasError &&
      haveResetKeysChanged(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.setState({ hasError: false, error: null });
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}
