import * as React from 'react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => Promise<void> | void;
}

export interface ToastOptions {
  variant?: ToastVariant;
  duration?: number;
  action?: ToastAction;
}

export type ShowToastFn = (
  message: string,
  options?: ToastOptions | ToastVariant,
) => void;

export interface ActiveToast {
  id: number;
  message: string;
  variant: ToastVariant;
  duration: number;
  action?: ToastAction;
}

export interface ToastContextValue {
  showToast: ShowToastFn;
  dismissToast: () => void;
}

const DEFAULT_DURATIONS: Record<ToastVariant, number> = {
  info: 2800,
  success: 2800,
  warning: 4000,
  error: 5000,
};

const ToastContext = React.createContext<ToastContextValue | null>(null);

const LazyToastViewport = React.lazy(() =>
  import('./toast-viewport').then((m) => ({ default: m.ToastViewport })),
);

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
      const defaultDuration = normalized.action
        ? Math.max(DEFAULT_DURATIONS[variant], 5000)
        : DEFAULT_DURATIONS[variant];
      const duration = normalized.duration ?? defaultDuration;
      seqRef.current += 1;
      setToast({
        id: seqRef.current,
        message,
        variant,
        duration,
        action: normalized.action,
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
      {toast !== null && (
        <React.Suspense fallback={null}>
          <LazyToastViewport
            toast={toast}
            onDismiss={dismissToast}
            onPause={pauseTimer}
            onResume={resumeTimer}
          />
        </React.Suspense>
      )}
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
