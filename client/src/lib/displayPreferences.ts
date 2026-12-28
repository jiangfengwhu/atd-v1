import {
  DEFAULT_MEDIA_DISPLAY_MODE,
  isValidMediaDisplayMode,
  type MediaDisplayMode,
  normalizeMediaDisplayMode,
} from '@shared/display-preferences';
import * as React from 'react';

const DISPLAY_PREFERENCES_STORAGE_PREFIX = 'atd_display_preferences';
const DISPLAY_PREFERENCES_USER_STORAGE_PREFIX = `${DISPLAY_PREFERENCES_STORAGE_PREFIX}:`;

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

interface UserSnapshotEntry {
  prefs: DisplayPreferences;
  version: number;
}

let activeUserId: string | null = null;
let activePreferences: DisplayPreferences = DEFAULT_DISPLAY_PREFERENCES;

const storeListeners = new Set<() => void>();
const explicitUserSnapshots = new Map<string, UserSnapshotEntry>();
let windowListenersAttached = false;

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

function notifyStoreListeners(): void {
  for (const listener of storeListeners) {
    listener();
  }
}

function upsertExplicitUserSnapshot(
  userId: string,
  nextPrefs: DisplayPreferences,
): boolean {
  const existing = explicitUserSnapshots.get(userId);
  if (existing && areDisplayPreferencesEqual(existing.prefs, nextPrefs)) {
    return false;
  }
  explicitUserSnapshots.set(userId, {
    prefs: nextPrefs,
    version: (existing?.version ?? 0) + 1,
  });
  return true;
}

function handleWindowSyncEvent(event: Event): void {
  const detail = (event as CustomEvent<DisplayPreferencesSyncDetail>).detail;
  if (!detail) return;

  const nextPrefs = detail.userId
    ? normalizeDisplayPreferences({
        alwaysExpandCw: Boolean(detail.alwaysExpandCw),
        mediaDisplayMode: normalizeMediaDisplayMode(detail.mediaDisplayMode),
      })
    : DEFAULT_DISPLAY_PREFERENCES;

  let changed = false;

  if (detail.userId) {
    if (upsertExplicitUserSnapshot(detail.userId, nextPrefs)) {
      changed = true;
    }
  }

  if (detail.activeUserChanged || detail.userId === activeUserId) {
    if (detail.activeUserChanged) {
      activeUserId = detail.userId;
    }
    const prevActive = getActiveDisplayPreferences();
    if (!areDisplayPreferencesEqual(prevActive, nextPrefs)) {
      activePreferences = nextPrefs;
      changed = true;
    }
  }

  if (changed) {
    notifyStoreListeners();
  }
}

function handleWindowStorageEvent(event: StorageEvent): void {
  const key = event.key;
  if (!key?.startsWith(DISPLAY_PREFERENCES_USER_STORAGE_PREFIX)) {
    return;
  }
  const targetUserId = key.slice(
    DISPLAY_PREFERENCES_USER_STORAGE_PREFIX.length,
  );
  if (!targetUserId) return;

  const parsed =
    parseCachedDisplayPreferences(event.newValue) ??
    DEFAULT_DISPLAY_PREFERENCES;
  const nextPrefs = areDisplayPreferencesEqual(
    parsed,
    DEFAULT_DISPLAY_PREFERENCES,
  )
    ? DEFAULT_DISPLAY_PREFERENCES
    : parsed;

  let changed = false;

  if (upsertExplicitUserSnapshot(targetUserId, nextPrefs)) {
    changed = true;
  }

  if (targetUserId === activeUserId) {
    const prevActive = getActiveDisplayPreferences();
    if (!areDisplayPreferencesEqual(prevActive, nextPrefs)) {
      activePreferences = nextPrefs;
      changed = true;
    }
  }

  if (changed) {
    notifyStoreListeners();
  }
}

function attachWindowListeners(): void {
  if (typeof window === 'undefined' || windowListenersAttached) return;
  window.addEventListener(
    DISPLAY_PREFERENCES_SYNC_EVENT,
    handleWindowSyncEvent,
  );
  window.addEventListener('storage', handleWindowStorageEvent);
  windowListenersAttached = true;
}

function detachWindowListeners(): void {
  if (typeof window === 'undefined' || !windowListenersAttached) return;
  window.removeEventListener(
    DISPLAY_PREFERENCES_SYNC_EVENT,
    handleWindowSyncEvent,
  );
  window.removeEventListener('storage', handleWindowStorageEvent);
  windowListenersAttached = false;
}

function subscribeDisplayPreferences(listener: () => void): () => void {
  if (storeListeners.size === 0) {
    attachWindowListeners();
  }
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
    if (storeListeners.size === 0) {
      detachWindowListeners();
    }
  };
}

function noopSubscribe(): () => void {
  return () => {};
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

function dispatchDisplayPreferencesSync(
  detail: DisplayPreferencesSyncDetail,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<DisplayPreferencesSyncDetail>(
        DISPLAY_PREFERENCES_SYNC_EVENT,
        { detail },
      ),
    );
  } catch {
    // Ignore event dispatch errors
  }
}

export function setCachedDisplayPreferences(
  prefs: DisplayPreferences,
  userId?: string | null,
  options?: { emitEvent?: boolean },
): void {
  const normalized = normalizeDisplayPreferences(prefs);
  if (!userId) return;

  let changed = false;
  if (userId === activeUserId) {
    const prevActive = getActiveDisplayPreferences();
    if (!areDisplayPreferencesEqual(prevActive, normalized)) {
      activePreferences = normalized;
      changed = true;
    }
  }

  if (options?.emitEvent !== false) {
    if (upsertExplicitUserSnapshot(userId, normalized)) {
      changed = true;
    }
  } else if (!explicitUserSnapshots.has(userId)) {
    explicitUserSnapshots.set(userId, { prefs: normalized, version: 0 });
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getDisplayPreferencesStorageKey(userId),
        JSON.stringify(normalized),
      );
    } catch {
      // Ignore storage access errors
    }
  }

  if (options?.emitEvent !== false) {
    if (changed) {
      notifyStoreListeners();
    }
    dispatchDisplayPreferencesSync({
      userId,
      ...normalized,
    });
  } else if (changed) {
    notifyStoreListeners();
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

export function getActiveDisplayPreferences(): DisplayPreferences {
  if (!activeUserId) {
    return DEFAULT_DISPLAY_PREFERENCES;
  }
  return activePreferences;
}

export function syncActiveDisplayPreferencesUser(
  user?: DisplayPreferencesUserLike | null,
): DisplayPreferences {
  const prevEffective = getActiveDisplayPreferences();
  const nextUserId = user?.id ?? null;
  const nextPrefs = resolveDisplayPreferences(user);
  const userChanged = activeUserId !== nextUserId;
  const prefsChanged = !areDisplayPreferencesEqual(prevEffective, nextPrefs);

  activeUserId = nextUserId;
  if (prefsChanged) {
    activePreferences = nextPrefs;
  } else {
    activePreferences = prevEffective;
  }

  if (nextUserId) {
    const existing = explicitUserSnapshots.get(nextUserId);
    if (!existing) {
      explicitUserSnapshots.set(nextUserId, {
        prefs: activePreferences,
        version: 0,
      });
    } else if (!areDisplayPreferencesEqual(existing.prefs, activePreferences)) {
      explicitUserSnapshots.set(nextUserId, {
        prefs: activePreferences,
        version: existing.version + 1,
      });
    }
  }

  if (
    nextUserId &&
    (typeof user?.alwaysExpandCw === 'boolean' ||
      isValidMediaDisplayMode(user?.mediaDisplayMode))
  ) {
    setCachedDisplayPreferences(activePreferences, nextUserId, {
      emitEvent: false,
    });
  }

  if (prefsChanged) {
    notifyStoreListeners();
    dispatchDisplayPreferencesSync({
      userId: nextUserId,
      ...activePreferences,
      activeUserChanged: userChanged,
    });
  }

  return activePreferences;
}

export function resetDisplayPreferencesStateForTests(): void {
  activeUserId = null;
  activePreferences = DEFAULT_DISPLAY_PREFERENCES;
  explicitUserSnapshots.clear();
  if (storeListeners.size === 0) {
    detachWindowListeners();
  }
}

function useDisplayPreferencesSelector<T>(
  selector: (prefs: DisplayPreferences) => T,
  user?: DisplayPreferencesUserLike | null,
): T {
  const hasExplicitUser = user !== undefined;
  const explicitUserId = hasExplicitUser ? (user?.id ?? null) : null;
  const serverAlwaysExpandCw = hasExplicitUser
    ? user?.alwaysExpandCw
    : undefined;
  const serverMediaDisplayMode = hasExplicitUser
    ? user?.mediaDisplayMode
    : undefined;

  React.useEffect(() => {
    if (!hasExplicitUser || !explicitUserId) return;
    const resolved = resolveDisplayPreferences({
      id: explicitUserId,
      alwaysExpandCw: serverAlwaysExpandCw,
      mediaDisplayMode: serverMediaDisplayMode,
    });
    if (
      typeof serverAlwaysExpandCw === 'boolean' ||
      isValidMediaDisplayMode(serverMediaDisplayMode)
    ) {
      setCachedDisplayPreferences(resolved, explicitUserId, {
        emitEvent: false,
      });
    }
  }, [
    hasExplicitUser,
    explicitUserId,
    serverAlwaysExpandCw,
    serverMediaDisplayMode,
  ]);

  const explicitRef = React.useRef<{
    propKey: string;
    baseVersion: number;
    resolved: DisplayPreferences;
  } | null>(null);

  const getExplicitSnapshot = (): DisplayPreferences => {
    if (!explicitUserId) {
      return DEFAULT_DISPLAY_PREFERENCES;
    }
    const propKey = `${explicitUserId}|${String(serverAlwaysExpandCw)}|${String(serverMediaDisplayMode)}`;
    const storeEntry = explicitUserSnapshots.get(explicitUserId);
    const currentVersion = storeEntry?.version ?? 0;

    if (!explicitRef.current || explicitRef.current.propKey !== propKey) {
      const resolved = resolveDisplayPreferences({
        id: explicitUserId,
        alwaysExpandCw: serverAlwaysExpandCw,
        mediaDisplayMode: serverMediaDisplayMode,
      });
      explicitRef.current = {
        propKey,
        baseVersion: currentVersion,
        resolved,
      };
    }

    if (storeEntry && storeEntry.version > explicitRef.current.baseVersion) {
      return areDisplayPreferencesEqual(
        storeEntry.prefs,
        explicitRef.current.resolved,
      )
        ? explicitRef.current.resolved
        : storeEntry.prefs;
    }

    return explicitRef.current.resolved;
  };

  const subscribe =
    hasExplicitUser && !explicitUserId
      ? noopSubscribe
      : subscribeDisplayPreferences;

  const getSnapshot = () =>
    selector(
      hasExplicitUser ? getExplicitSnapshot() : getActiveDisplayPreferences(),
    );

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
