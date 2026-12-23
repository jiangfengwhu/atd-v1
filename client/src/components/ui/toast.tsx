import { cva } from 'class-variance-authority';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export type ToastVariant = 'info' | 'success' | 'error';

export interface ToastOptions {
  variant?: ToastVariant;
  duration?: number;
}

export type ShowToastFn = (
  message: string,
  options?: ToastOptions | ToastVariant,
) => void;

interface ActiveToast {
  id: number;
  message: string;
  variant: ToastVariant;
  duration: number;
}

interface ToastContextValue {
  showToast: ShowToastFn;
  dismissToast: () => void;
}

const DEFAULT_DURATIONS: Record<ToastVariant, number> = {
  info: 2800,
  success: 2800,
  error: 5000,
};

const toastVariants = cva(
  'toast-enter pointer-events-auto flex w-auto max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold shadow-lg backdrop-blur-md transition-colors',
  {
    variants: {
      variant: {
        info: 'border-info-border/70 bg-info-bg/95 text-info-fg',
        success: 'border-success-border/70 bg-success-bg/95 text-success-fg',
        error: 'border-danger-border/80 bg-danger-bg/95 text-danger-fg',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  },
);

const ToastContext = React.createContext<ToastContextValue | null>(null);

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'error') {
    return <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (variant === 'success') {
    return <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <Info className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

interface ToastViewportProps {
  toast: ActiveToast | null;
  onDismiss: () => void;
  onPause: () => void;
  onResume: () => void;
}

export function ToastViewport({
  toast,
  onDismiss,
  onPause,
  onResume,
}: ToastViewportProps) {
  const toastElRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const el = toastElRef.current;
    if (!el || !toast) return;
    el.addEventListener('mouseenter', onPause);
    el.addEventListener('mouseleave', onResume);
    el.addEventListener('focusin', onPause);
    el.addEventListener('focusout', onResume);
    return () => {
      el.removeEventListener('mouseenter', onPause);
      el.removeEventListener('mouseleave', onResume);
      el.removeEventListener('focusin', onPause);
      el.removeEventListener('focusout', onResume);
    };
  }, [toast, onPause, onResume]);

  if (!toast) return null;

  const isError = toast.variant === 'error';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-toast-safe z-[60] flex justify-center px-4 md:bottom-6">
      <div
        ref={toastElRef}
        key={toast.id}
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        aria-atomic="true"
        data-testid="app-toast"
        data-toast-variant={toast.variant}
        className={cn(toastVariants({ variant: toast.variant }))}
      >
        <ToastIcon variant={toast.variant} />
        <span className="min-w-0 break-words leading-snug">
          {toast.message}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭提示"
          data-testid="app-toast-dismiss"
          className="ml-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-75 transition hover:bg-black/5 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:bg-white/10"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = React.useState<ActiveToast | null>(null);
  const timerRef = React.useRef<number | null>(null);
  const startedAtRef = React.useRef<number>(0);
  const remainingMsRef = React.useRef<number>(0);
  const seqRef = React.useRef<number>(0);

  const clearTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = React.useCallback(() => {
    clearTimer();
    remainingMsRef.current = 0;
    setToast(null);
  }, [clearTimer]);

  const scheduleDismiss = React.useCallback(
    (delayMs: number) => {
      clearTimer();
      if (delayMs <= 0) return;
      startedAtRef.current = Date.now();
      remainingMsRef.current = delayMs;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        remainingMsRef.current = 0;
        setToast(null);
      }, delayMs);
    },
    [clearTimer],
  );

  const pauseTimer = React.useCallback(() => {
    if (timerRef.current === null) return;
    const elapsed = Date.now() - startedAtRef.current;
    remainingMsRef.current = Math.max(800, remainingMsRef.current - elapsed);
    clearTimer();
  }, [clearTimer]);

  const resumeTimer = React.useCallback(() => {
    if (timerRef.current !== null || remainingMsRef.current <= 0) return;
    scheduleDismiss(remainingMsRef.current);
  }, [scheduleDismiss]);

  const showToast = React.useCallback<ShowToastFn>(
    (message, options) => {
      const normalized: ToastOptions =
        typeof options === 'string' ? { variant: options } : (options ?? {});
      const variant: ToastVariant = normalized.variant ?? 'info';
      const duration = normalized.duration ?? DEFAULT_DURATIONS[variant];
      seqRef.current += 1;
      setToast({
        id: seqRef.current,
        message,
        variant,
        duration,
      });
      scheduleDismiss(duration);
    },
    [scheduleDismiss],
  );

  React.useEffect(() => clearTimer, [clearTimer]);

  // Keep context value referentially stable so showing/dismissing toasts
  // never triggers re-renders in consumer trees (e.g., feed PostCards).
  const contextValue = React.useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastViewport
        toast={toast}
        onDismiss={dismissToast}
        onPause={pauseTimer}
        onResume={resumeTimer}
      />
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
