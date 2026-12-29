import {
  DEFAULT_MEDIA_DISPLAY_MODE,
  isValidMediaDisplayMode,
  type MediaDisplayMode,
  normalizeMediaDisplayMode,
} from '@shared/display-preferences';
import * as React from 'react';
import {
  createUserPreferencesStore,
  useExplicitUserPreferencesSnapshotGetter,
} from '@/lib/createUserPreferencesStore';

const DISPLAY_PREFERENCES_STORAGE_PREFIX = 'atd_display_preferences';

export const DISPLAY_PREFERENCES_SYNC_EVENT = 'atd:display-preferences-sync';

export interface DisplayPreferences {
  alwaysExpandCw: boolean;
  mediaDisplayMode: MediaDisplayMode;
}

export interface DisplayPreferencesUserLike {
  id?: string | null;
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
}

export interface DisplayPreferencesSyncDetail extends DisplayPreferences {
  userId: string | null;
  activeUserChanged?: boolean;
}

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  alwaysExpandCw: false,
  mediaDisplayMode: DEFAULT_MEDIA_DISPLAY_MODE,
};

function areDisplayPreferencesEqual(
  a: DisplayPreferences,
  b: DisplayPreferences,
): boolean {
  return (
    a.alwaysExpandCw === b.alwaysExpandCw &&
    a.mediaDisplayMode === b.mediaDisplayMode
  );
}

function normalizeDisplayPreferences(
  prefs: DisplayPreferences,
): DisplayPreferences {
  const normalized: DisplayPreferences = {
    alwaysExpandCw: Boolean(prefs.alwaysExpandCw),
    mediaDisplayMode: normalizeMediaDisplayMode(prefs.mediaDisplayMode),
  };
  return areDisplayPreferencesEqual(normalized, DEFAULT_DISPLAY_PREFERENCES)
    ? DEFAULT_DISPLAY_PREFERENCES
    : normalized;
}

function hasServerDisplayPreferenceFields(
  user?: DisplayPreferencesUserLike | null,
): boolean {
  return (
    typeof user?.alwaysExpandCw === 'boolean' ||
    isValidMediaDisplayMode(user?.mediaDisplayMode)
  );
}

export function getDisplayPreferencesStorageKey(
  userId?: string | null,
): string {
  return userId
    ? `${DISPLAY_PREFERENCES_STORAGE_PREFIX}:${userId}`
    : DISPLAY_PREFERENCES_STORAGE_PREFIX;
}

export function parseCachedDisplayPreferences(
  raw: string | null,
): DisplayPreferences | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      alwaysExpandCw?: unknown;
      mediaDisplayMode?: unknown;
    } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return {
      alwaysExpandCw:
        typeof parsed.alwaysExpandCw === 'boolean'
          ? parsed.alwaysExpandCw
          : false,
      mediaDisplayMode: normalizeMediaDisplayMode(parsed.mediaDisplayMode),
    };
  } catch {
    return null;
  }
}

export function getCachedDisplayPreferences(
  userId?: string | null,
): DisplayPreferences | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    return parseCachedDisplayPreferences(
      window.localStorage.getItem(getDisplayPreferencesStorageKey(userId)),
    );
  } catch {
    return null;
  }
}

export function resolveDisplayPreferences(
  user?: DisplayPreferencesUserLike | null,
): DisplayPreferences {
  const userId = user?.id ?? null;
  if (!userId) {
    return DEFAULT_DISPLAY_PREFERENCES;
  }
  const cached = getCachedDisplayPreferences(userId);
  const resolved: DisplayPreferences = {
    alwaysExpandCw:
      typeof user?.alwaysExpandCw === 'boolean'
        ? user.alwaysExpandCw
        : (cached?.alwaysExpandCw ?? false),
    mediaDisplayMode: isValidMediaDisplayMode(user?.mediaDisplayMode)
      ? user.mediaDisplayMode
      : (cached?.mediaDisplayMode ?? DEFAULT_MEDIA_DISPLAY_MODE),
  };
  return areDisplayPreferencesEqual(resolved, DEFAULT_DISPLAY_PREFERENCES)
    ? DEFAULT_DISPLAY_PREFERENCES
    : resolved;
}

const displayPreferencesStore = createUserPreferencesStore<
  DisplayPreferences,
  DisplayPreferencesUserLike,
  DisplayPreferencesSyncDetail
>({
  storagePrefix: DISPLAY_PREFERENCES_STORAGE_PREFIX,
  syncEventName: DISPLAY_PREFERENCES_SYNC_EVENT,
  defaultPreferences: DEFAULT_DISPLAY_PREFERENCES,
  areEqual: areDisplayPreferencesEqual,
  normalize: normalizeDisplayPreferences,
  parseCached: parseCachedDisplayPreferences,
  resolvePreferences: resolveDisplayPreferences,
  hasServerPreferenceFields: hasServerDisplayPreferenceFields,
  getServerFieldsKey: (user) =>
    `${String(user?.alwaysExpandCw)}|${String(user?.mediaDisplayMode)}`,
  getStorageKey: getDisplayPreferencesStorageKey,
});

export function setCachedDisplayPreferences(
  prefs: DisplayPreferences,
  userId?: string | null,
  options?: { emitEvent?: boolean },
): void {
  displayPreferencesStore.setCached(prefs, userId, options);
}

export function getActiveDisplayPreferences(): DisplayPreferences {
  return displayPreferencesStore.getActive();
}

export function syncActiveDisplayPreferencesUser(
  user?: DisplayPreferencesUserLike | null,
): DisplayPreferences {
  return displayPreferencesStore.syncActiveUser(user);
}

export function resetDisplayPreferencesStateForTests(): void {
  displayPreferencesStore.resetForTests();
}

function useDisplayPreferencesSelector<T>(
  selector: (prefs: DisplayPreferences) => T,
  user?: DisplayPreferencesUserLike | null,
): T {
  const { subscribe, getPrefsSnapshot } =
    useExplicitUserPreferencesSnapshotGetter(displayPreferencesStore, user);

  const getSnapshot = () => selector(getPrefsSnapshot());

  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const selectAllDisplayPreferences = (
  prefs: DisplayPreferences,
): DisplayPreferences => prefs;
const selectMediaDisplayMode = (prefs: DisplayPreferences): MediaDisplayMode =>
  prefs.mediaDisplayMode;
const selectAlwaysExpandCw = (prefs: DisplayPreferences): boolean =>
  prefs.alwaysExpandCw;

export function useDisplayPreferences(
  user?: DisplayPreferencesUserLike | null,
): DisplayPreferences {
  return useDisplayPreferencesSelector(selectAllDisplayPreferences, user);
}

export function useMediaDisplayMode(
  user?: DisplayPreferencesUserLike | null,
): MediaDisplayMode {
  return useDisplayPreferencesSelector(selectMediaDisplayMode, user);
}

export function useAlwaysExpandCw(
  user?: DisplayPreferencesUserLike | null,
): boolean {
  return useDisplayPreferencesSelector(selectAlwaysExpandCw, user);
}
