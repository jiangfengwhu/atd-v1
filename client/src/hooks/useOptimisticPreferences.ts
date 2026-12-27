import * as React from 'react';
import { ApiError } from '@/lib/apiClient';

export interface UseOptimisticPreferencesOptions<T extends object> {
  syncedPrefs: T;
  save: (patch: Partial<T>) => Promise<T>;
  syncCache?: (next: T) => void;
  onUpdated?: (next: T) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  fallbackErrorMessage: string;
}

export interface UseOptimisticPreferencesResult<T extends object> {
  prefs: T;
  saving: boolean;
  error: string | null;
  commitUpdate: (
    patch: Partial<T>,
    successMessage: (next: T) => string,
  ) => Promise<void>;
}

export function useOptimisticPreferences<T extends object>({
  syncedPrefs,
  save,
  syncCache,
  onUpdated,
  onNotify,
  fallbackErrorMessage,
}: UseOptimisticPreferencesOptions<T>): UseOptimisticPreferencesResult<T> {
  const [prefs, setPrefs] = React.useState<T>(syncedPrefs);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const prefsRef = React.useRef<T>(prefs);
  prefsRef.current = prefs;

  const savingRef = React.useRef(false);

  const syncedPrefsKey = JSON.stringify(syncedPrefs);
  const lastSyncedKeyRef = React.useRef(syncedPrefsKey);

  React.useEffect(() => {
    if (lastSyncedKeyRef.current === syncedPrefsKey) return;
    lastSyncedKeyRef.current = syncedPrefsKey;
    prefsRef.current = syncedPrefs;
    setPrefs(syncedPrefs);
    setError(null);
  }, [syncedPrefs, syncedPrefsKey]);

  const commitUpdate = async (
    patch: Partial<T>,
    successMessage: (next: T) => string,
  ): Promise<void> => {
    if (savingRef.current) return;
    savingRef.current = true;

    const prevPrefs = prefsRef.current;
    const optimisticPrefs: T = { ...prevPrefs, ...patch };
    prefsRef.current = optimisticPrefs;
    setPrefs(optimisticPrefs);
    setSaving(true);
    setError(null);

    try {
      const nextPrefs = await save(patch);
      prefsRef.current = nextPrefs;
      setPrefs(nextPrefs);
      syncCache?.(nextPrefs);
      onUpdated?.(nextPrefs);
      onNotify?.(successMessage(nextPrefs), 'success');
    } catch (err) {
      prefsRef.current = prevPrefs;
      setPrefs(prevPrefs);
      setError(err instanceof ApiError ? err.message : fallbackErrorMessage);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return {
    prefs,
    saving,
    error,
    commitUpdate,
  };
}
