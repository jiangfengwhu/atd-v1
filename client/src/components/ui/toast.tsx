import * as React from 'react';
import { AlertCircle, CheckCircle2, Info, RotateCw, X } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export type ToastVariant = 'default' | 'error' | 'success';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  message: string;
  variant?: ToastVariant;
  action?: ToastAction;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (messageOrOptions: string | ToastOptions) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 3;
const DEFAULT_DURATION_MS = 2800;
const ERROR_DURATION_MS = 5500;

/**
 * Converts unknown errors into plain-language Chinese messages without raw
 * HTTP status codes or stack traces.
 */
export function toPlainErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status >= 500) {
      return fallback;
    }
    const msg = (err.message || '').trim();
    if (
      msg &&
      !/^请求失败\s*\(\d+\)$/.test(msg) &&
      !/\b(HTTP\s*\d{3}|status\s*\d{3})\b/i.test(msg) &&
      !/\n\s*at\s+/.test(msg)
    ) {
      return msg;
    }
    return fallback;
  }

  if (err instanceof TypeError) {
    return '网络连接异常，请检查网络后重试';
  }

  return fallback;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const timersRef = React.useRef<Map<string, number>>(new Map());
  const seqRef = React.useRef(0);

  const clearTimer = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = React.useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer]
  );

  const showToast = React.useCallback(
    (messageOrOptions: string | ToastOptions): string => {
      const options: ToastOptions =
        typeof messageOrOptions === 'string'
          ? { message: messageOrOptions }
          : messageOrOptions;

      const variant: ToastVariant = options.variant ?? 'default';
      const durationMs =
        options.durationMs ??
        (variant === 'error' || options.action ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);

      const id = `toast-${++seqRef.current}`;
      const nextItem: ToastItem = {
        id,
        message: options.message,
        variant,
        action: options.action,
      };

      setToasts((prev) => {
        // Deduplicate identical active messages to avoid spam
        const filtered = prev.filter((item) => {
          if (item.message === nextItem.message && item.variant === nextItem.variant) {
            clearTimer(item.id);
            return false;
          }
          return true;
        });
        const next = [...filtered, nextItem];
        if (next.length > MAX_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_TOASTS);
          for (const item of evicted) {
            clearTimer(item.id);
          }
          return next.slice(next.length - MAX_TOASTS);
        }
        return next;
      });

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [clearTimer]
  );

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  React.useEffect(() => {
    if (toasts.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const latest = toasts[toasts.length - 1];
        if (latest) {
          dismissToast(latest.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toasts, dismissToast]);

  const contextValue = React.useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        aria-label="通知提示"
        data-testid="toast-region"
        className="pointer-events-none fixed bottom-20 left-1/2 z-[100] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 flex-col items-center gap-2 md:bottom-6"
      >
        {toasts.map((toast) => {
          const isError = toast.variant === 'error';
          const isSuccess = toast.variant === 'success';
          return (
            <div
              key={toast.id}
              role="status"
              data-testid={isError ? 'toast-error' : 'toast-item'}
              className={cn(
                'pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-lg ring-1 transition-all',
                isError
                  ? 'bg-red-600 text-white ring-red-500/40 dark:bg-red-950 dark:text-red-100 dark:ring-red-800/80'
                  : isSuccess
                    ? 'bg-emerald-600 text-white ring-emerald-500/40 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-800/80'
                    : 'bg-slate-900 text-white ring-slate-800 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                {isError ? (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                ) : isSuccess ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <Info className="h-4 w-4 shrink-0 opacity-80" />
                )}
                <span className="break-words leading-snug">{toast.message}</span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {toast.action && (
                  <button
                    type="button"
                    data-testid="toast-retry-button"
                    onClick={() => {
                      const onClick = toast.action?.onClick;
                      dismissToast(toast.id);
                      onClick?.();
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition focus:outline-none focus:ring-2 focus:ring-white/70',
                      isError
                        ? 'bg-white/20 text-white hover:bg-white/30 dark:bg-red-800/80 dark:hover:bg-red-700/80'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    )}
                  >
                    <RotateCw className="h-3 w-3" />
                    {toast.action.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="关闭提示"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/70"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
