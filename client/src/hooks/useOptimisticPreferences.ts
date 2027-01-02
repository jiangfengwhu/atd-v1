import * as React from 'react';
import { ApiError } from '@/lib/apiClient';

export type OptimisticSaveStatus =
  'idle' | 'pending' | 'saving' | 'saved' | 'error';

export interface UseOptimisticPreferencesOptions<T extends object> {
  syncedPrefs: T;
  save: (patch: Partial<T>, nextPrefs: T) => Promise<T>;
  syncCache?: (next: T) => void;
  onUpdated?: (next: T) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onPendingChange?: (pending: boolean) => void;
  fallbackErrorMessage: string;
  debounceMs?: number;
  queueConcurrent?: boolean;
  notifyOnError?: boolean;
}

export interface UseOptimisticPreferencesResult<T extends object> {
  prefs: T;
  saving: boolean;
  hasPendingChanges: boolean;
  saveStatus: OptimisticSaveStatus;
  error: string | null;
  commitUpdate: (
    patch: Partial<T>,
    successMessage: (next: T) => string,
  ) => Promise<void>;
}

export interface OptimisticAutoSaveControllerOptions<T extends object> {
  initialPrefs: T;
  debounceMs?: number;
  save: (patch: Partial<T>, nextPrefs: T) => Promise<T>;
  syncCache?: (next: T) => void;
  onUpdated?: (next: T) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onPendingChange?: (pending: boolean) => void;
  fallbackErrorMessage: string;
  notifyOnError?: boolean;
  setPrefs: (next: T) => void;
  setSaving: (saving: boolean) => void;
  setHasPendingChanges: (pending: boolean) => void;
  setSaveStatus: (status: OptimisticSaveStatus) => void;
  setError: (error: string | null) => void;
  lastCacheSyncKeyRef?: { current: string | null };
}

export interface OptimisticAutoSaveController<T extends object> {
  schedule: (
    patch: Partial<T>,
    successMessage: (next: T) => string,
  ) => Promise<void>;
  flush: () => Promise<void>;
  syncFromExternal: (nextSynced: T) => void;
  dispose: () => void;
  getCurrentPrefs: () => T;
  isPending: () => boolean;
}

export function createOptimisticAutoSaveController<T extends object>(
  options: OptimisticAutoSaveControllerOptions<T>,
): OptimisticAutoSaveController<T> {
  const debounceMs = Math.max(0, options.debounceMs ?? 0);

  let confirmed: T = options.initialPrefs;
  let current: T = options.initialPrefs;
  let pendingPatch: Partial<T> | null = null;
  let pendingSuccessMessage: ((next: T) => string) | null = null;
  let saving = false;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastReportedPending = false;
  let inFlightPromise: Promise<void> | null = null;

  const syncExternalCache = (next: T) => {
    if (!options.syncCache) return;
    if (options.lastCacheSyncKeyRef) {
      options.lastCacheSyncKeyRef.current = JSON.stringify(next);
    }
    options.syncCache(next);
  };

  const reportPending = (nextPending: boolean) => {
    if (lastReportedPending === nextPending) return;
    lastReportedPending = nextPending;
    options.setHasPendingChanges(nextPending);
    options.onPendingChange?.(nextPending);
  };

  const clearDebounceTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  let debounceWaiters: Array<() => void> = [];
  const resolveDebounceWaiters = () => {
    if (debounceWaiters.length === 0) return;
    const waiters = debounceWaiters;
    debounceWaiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  };

  const getPendingPatch = (): Partial<T> | null => pendingPatch;

  const flush = async (): Promise<void> => {
    if (disposed || saving || pendingPatch === null) {
      if (!saving && pendingPatch === null) {
        resolveDebounceWaiters();
      }
      return inFlightPromise ?? undefined;
    }
    clearDebounceTimer();

    const patchToSend = pendingPatch;
    const snapshotToSend = current;
    const msgFn = pendingSuccessMessage;
    pendingPatch = null;
    pendingSuccessMessage = null;

    saving = true;
    options.setSaving(true);
    options.setSaveStatus('saving');
    reportPending(true);

    const run = (async () => {
      try {
        const saved = await options.save(patchToSend, snapshotToSend);
        if (disposed) return;

        confirmed = saved;
        const queuedPatch = getPendingPatch();
        if (queuedPatch !== null) {
          current = { ...saved, ...queuedPatch };
          options.setPrefs(current);
          syncExternalCache(current);
        } else {
          current = saved;
          options.setPrefs(saved);
          syncExternalCache(saved);
          options.setSaveStatus('saved');
          reportPending(false);
          options.onUpdated?.(saved);
          if (msgFn) {
            options.onNotify?.(msgFn(saved), 'success');
          }
        }
      } catch (err) {
        if (disposed) return;
        clearDebounceTimer();
        pendingPatch = null;
        pendingSuccessMessage = null;
        current = confirmed;
        options.setPrefs(confirmed);
        syncExternalCache(confirmed);
        const errMsg =
          err instanceof ApiError ? err.message : options.fallbackErrorMessage;
        options.setError(errMsg);
        options.setSaveStatus('error');
        reportPending(false);
        if (options.notifyOnError) {
          options.onNotify?.(errMsg, 'error');
        }
      } finally {
        saving = false;
        inFlightPromise = null;
        if (!disposed) {
          if (pendingPatch !== null) {
            if (debounceMs > 0) {
              options.setSaving(false);
              options.setSaveStatus('pending');
              clearDebounceTimer();
              timer = setTimeout(() => {
                timer = null;
                void flush();
              }, debounceMs);
            } else {
              void flush();
            }
          } else {
            options.setSaving(false);
            resolveDebounceWaiters();
          }
        } else {
          resolveDebounceWaiters();
        }
      }
    })();

    inFlightPromise = run;
    return run;
  };

  const schedule = (
    patch: Partial<T>,
    successMessage: (next: T) => string,
  ): Promise<void> => {
    if (disposed) return Promise.resolve();

    current = { ...current, ...patch };
    pendingPatch = { ...(pendingPatch ?? {}), ...patch };
    pendingSuccessMessage = successMessage;

    options.setPrefs(current);
    syncExternalCache(current);
    options.setError(null);

    if (!saving && JSON.stringify(current) === JSON.stringify(confirmed)) {
      clearDebounceTimer();
      pendingPatch = null;
      pendingSuccessMessage = null;
      options.setSaveStatus('idle');
      reportPending(false);
      resolveDebounceWaiters();
      return Promise.resolve();
    }

    reportPending(true);
    options.setSaveStatus(saving ? 'saving' : 'pending');

    if (saving) {
      return new Promise<void>((resolve) => {
        debounceWaiters.push(resolve);
      });
    }

    if (debounceMs > 0) {
      clearDebounceTimer();
      return new Promise<void>((resolve) => {
        debounceWaiters.push(resolve);
        timer = setTimeout(() => {
          timer = null;
          void flush();
        }, debounceMs);
      });
    }

    return flush();
  };

  const syncFromExternal = (nextSynced: T) => {
    confirmed = nextSynced;
    if (!saving && pendingPatch === null) {
      current = nextSynced;
      options.setPrefs(nextSynced);
      options.setError(null);
    }
  };

  const dispose = () => {
    disposed = true;
    clearDebounceTimer();
    pendingPatch = null;
    pendingSuccessMessage = null;
    resolveDebounceWaiters();
    if (lastReportedPending) {
      lastReportedPending = false;
      options.onPendingChange?.(false);
    }
  };

  return {
    schedule,
    flush,
    syncFromExternal,
    dispose,
    getCurrentPrefs: () => current,
    isPending: () => saving || pendingPatch !== null,
  };
}

export interface ExecuteOptimisticPreferencesCommitOptions<T extends object> {
  savingRef: { current: boolean };
  prefsRef: { current: T };
  lastCacheSyncKeyRef?: { current: string | null };
  patch: Partial<T>;
  successMessage: (next: T) => string;
  save: (patch: Partial<T>, nextPrefs: T) => Promise<T>;
  syncCache?: (next: T) => void;
  onUpdated?: (next: T) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  fallbackErrorMessage: string;
  setPrefs: (next: T) => void;
  setSaving: (saving: boolean) => void;
  setError: (error: string | null) => void;
}

export async function executeOptimisticPreferencesCommit<T extends object>({
  savingRef,
  prefsRef,
  lastCacheSyncKeyRef,
  patch,
  successMessage,
  save,
  syncCache,
  onUpdated,
  onNotify,
  fallbackErrorMessage,
  setPrefs,
  setSaving,
  setError,
}: ExecuteOptimisticPreferencesCommitOptions<T>): Promise<void> {
  if (savingRef.current) return;
  savingRef.current = true;

  const syncExternalCache = (next: T) => {
    if (!syncCache) return;
    if (lastCacheSyncKeyRef) {
      lastCacheSyncKeyRef.current = JSON.stringify(next);
    }
    syncCache(next);
  };

  const prevPrefs = prefsRef.current;
  const optimisticPrefs: T = { ...prevPrefs, ...patch };
  prefsRef.current = optimisticPrefs;
  setPrefs(optimisticPrefs);
  syncExternalCache(optimisticPrefs);
  setSaving(true);
  setError(null);

  try {
    const nextPrefs = await save(patch, optimisticPrefs);
    prefsRef.current = nextPrefs;
    setPrefs(nextPrefs);
    syncExternalCache(nextPrefs);
    onUpdated?.(nextPrefs);
    onNotify?.(successMessage(nextPrefs), 'success');
  } catch (err) {
    prefsRef.current = prevPrefs;
    setPrefs(prevPrefs);
    syncExternalCache(prevPrefs);
    setError(err instanceof ApiError ? err.message : fallbackErrorMessage);
  } finally {
    savingRef.current = false;
    setSaving(false);
  }
}

export function useOptimisticPreferences<T extends object>({
  syncedPrefs,
  save,
  syncCache,
  onUpdated,
  onNotify,
  onPendingChange,
  fallbackErrorMessage,
  debounceMs = 0,
  queueConcurrent = false,
  notifyOnError = false,
}: UseOptimisticPreferencesOptions<T>): UseOptimisticPreferencesResult<T> {
  const [prefs, setPrefs] = React.useState<T>(syncedPrefs);
  const [saving, setSaving] = React.useState(false);
  const [hasPendingChanges, setHasPendingChanges] = React.useState(false);
  const [saveStatus, setSaveStatus] =
    React.useState<OptimisticSaveStatus>('idle');
  const [error, setError] = React.useState<string | null>(null);

  const prefsRef = React.useRef<T>(prefs);
  prefsRef.current = prefs;

  const savingRef = React.useRef(false);
  const lastCacheSyncKeyRef = React.useRef<string | null>(null);

  const latestCallbacksRef = React.useRef({
    save,
    syncCache,
    onUpdated,
    onNotify,
    onPendingChange,
    fallbackErrorMessage,
    notifyOnError,
  });
  latestCallbacksRef.current = {
    save,
    syncCache,
    onUpdated,
    onNotify,
    onPendingChange,
    fallbackErrorMessage,
    notifyOnError,
  };

  const useQueuedController = queueConcurrent || debounceMs > 0;
  const controllerRef = React.useRef<OptimisticAutoSaveController<T> | null>(
    null,
  );
  const getController =
    React.useCallback((): OptimisticAutoSaveController<T> | null => {
      if (!useQueuedController) return null;
      if (!controllerRef.current) {
        controllerRef.current = createOptimisticAutoSaveController<T>({
          initialPrefs: prefsRef.current,
          debounceMs,
          save: (patch, nextPrefs) =>
            latestCallbacksRef.current.save(patch, nextPrefs),
          syncCache: (next) => latestCallbacksRef.current.syncCache?.(next),
          onUpdated: (next) => latestCallbacksRef.current.onUpdated?.(next),
          onNotify: (msg, tone) =>
            latestCallbacksRef.current.onNotify?.(msg, tone),
          onPendingChange: (pending) =>
            latestCallbacksRef.current.onPendingChange?.(pending),
          fallbackErrorMessage,
          notifyOnError,
          setPrefs,
          setSaving,
          setHasPendingChanges,
          setSaveStatus,
          setError,
          lastCacheSyncKeyRef,
        });
      }
      return controllerRef.current;
    }, [useQueuedController, debounceMs, fallbackErrorMessage, notifyOnError]);

  React.useEffect(() => {
    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  const syncedPrefsKey = JSON.stringify(syncedPrefs);
  const lastSyncedKeyRef = React.useRef(syncedPrefsKey);

  React.useEffect(() => {
    if (lastSyncedKeyRef.current === syncedPrefsKey) return;
    lastSyncedKeyRef.current = syncedPrefsKey;
    if (lastCacheSyncKeyRef.current === syncedPrefsKey) {
      lastCacheSyncKeyRef.current = null;
      return;
    }
    lastCacheSyncKeyRef.current = null;
    const controller = getController();
    if (controller) {
      controller.syncFromExternal(syncedPrefs);
    } else {
      prefsRef.current = syncedPrefs;
      setPrefs(syncedPrefs);
      setError(null);
    }
  }, [syncedPrefs, syncedPrefsKey, getController]);

  const commitUpdate = async (
    patch: Partial<T>,
    successMessage: (next: T) => string,
  ): Promise<void> => {
    const controller = getController();
    if (controller) {
      await controller.schedule(patch, successMessage);
      return;
    }

    setHasPendingChanges(true);
    setSaveStatus('saving');
    onPendingChange?.(true);
    let failed = false;
    await executeOptimisticPreferencesCommit({
      savingRef,
      prefsRef,
      lastCacheSyncKeyRef,
      patch,
      successMessage,
      save,
      syncCache,
      onUpdated,
      onNotify,
      fallbackErrorMessage,
      setPrefs,
      setSaving,
      setError: (nextErr) => {
        if (nextErr !== null) failed = true;
        setError(nextErr);
      },
    });
    setHasPendingChanges(false);
    setSaveStatus(failed ? 'error' : 'saved');
    onPendingChange?.(false);
  };

  return {
    prefs,
    saving,
    hasPendingChanges,
    saveStatus,
    error,
    commitUpdate,
  };
}
