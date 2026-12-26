import {
  DEFAULT_MEDIA_DISPLAY_MODE,
  isValidMediaDisplayMode,
  type MediaDisplayMode,
  normalizeMediaDisplayMode,
} from '@shared/display-preferences';
import * as React from 'react';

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

let activeUserId: string | null = null;
let activePreferences: DisplayPreferences = DEFAULT_DISPLAY_PREFERENCES;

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
  const normalized: DisplayPreferences = {
    alwaysExpandCw: Boolean(prefs.alwaysExpandCw),
    mediaDisplayMode: normalizeMediaDisplayMode(prefs.mediaDisplayMode),
  };
  if (!userId) return;
  if (userId === activeUserId) {
    activePreferences = normalized;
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
    dispatchDisplayPreferencesSync({
      userId,
      ...normalized,
    });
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
  return {
    alwaysExpandCw:
      typeof user?.alwaysExpandCw === 'boolean'
        ? user.alwaysExpandCw
        : (cached?.alwaysExpandCw ?? false),
    mediaDisplayMode: isValidMediaDisplayMode(user?.mediaDisplayMode)
      ? user.mediaDisplayMode
      : (cached?.mediaDisplayMode ?? DEFAULT_MEDIA_DISPLAY_MODE),
  };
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
  const nextUserId = user?.id ?? null;
  const nextPrefs = resolveDisplayPreferences(user);
  const changed =
    activeUserId !== nextUserId ||
    activePreferences.alwaysExpandCw !== nextPrefs.alwaysExpandCw ||
    activePreferences.mediaDisplayMode !== nextPrefs.mediaDisplayMode;

  activeUserId = nextUserId;
  activePreferences = nextPrefs;

  if (
    nextUserId &&
    (typeof user?.alwaysExpandCw === 'boolean' ||
      isValidMediaDisplayMode(user?.mediaDisplayMode))
  ) {
    setCachedDisplayPreferences(nextPrefs, nextUserId, { emitEvent: false });
  }

  if (changed) {
    dispatchDisplayPreferencesSync({
      userId: nextUserId,
      ...nextPrefs,
      activeUserChanged: true,
    });
  }

  return nextPrefs;
}

export function useDisplayPreferences(
  user?: DisplayPreferencesUserLike | null,
): DisplayPreferences {
  const hasExplicitUser = user !== undefined;
  const explicitUserId = hasExplicitUser ? (user?.id ?? null) : null;
  const serverAlwaysExpandCw = hasExplicitUser
    ? user?.alwaysExpandCw
    : undefined;
  const serverMediaDisplayMode = hasExplicitUser
    ? user?.mediaDisplayMode
    : undefined;

  const [prefs, setPrefs] = React.useState<DisplayPreferences>(() =>
    hasExplicitUser
      ? resolveDisplayPreferences(user)
      : getActiveDisplayPreferences(),
  );

  React.useEffect(() => {
    if (!hasExplicitUser) {
      setPrefs(getActiveDisplayPreferences());
      return;
    }
    if (!explicitUserId) {
      setPrefs(DEFAULT_DISPLAY_PREFERENCES);
      return;
    }
    const resolved = resolveDisplayPreferences({
      id: explicitUserId,
      alwaysExpandCw: serverAlwaysExpandCw,
      mediaDisplayMode: serverMediaDisplayMode,
    });
    setPrefs(resolved);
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

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hasExplicitUser && !explicitUserId) return;

    const handleSyncEvent = (event: Event) => {
      const detail = (event as CustomEvent<DisplayPreferencesSyncDetail>)
        .detail;
      if (!detail) return;
      if (hasExplicitUser) {
        if (detail.userId !== explicitUserId) return;
        setPrefs({
          alwaysExpandCw: Boolean(detail.alwaysExpandCw),
          mediaDisplayMode: normalizeMediaDisplayMode(detail.mediaDisplayMode),
        });
      } else {
        if (detail.activeUserChanged || detail.userId === activeUserId) {
          setPrefs(
            detail.userId
              ? {
                  alwaysExpandCw: Boolean(detail.alwaysExpandCw),
                  mediaDisplayMode: normalizeMediaDisplayMode(
                    detail.mediaDisplayMode,
                  ),
                }
              : DEFAULT_DISPLAY_PREFERENCES,
          );
        }
      }
    };

    const handleStorageEvent = (event: StorageEvent) => {
      const targetUserId = hasExplicitUser ? explicitUserId : activeUserId;
      if (!targetUserId) return;
      if (event.key !== getDisplayPreferencesStorageKey(targetUserId)) return;
      const parsed =
        parseCachedDisplayPreferences(event.newValue) ??
        DEFAULT_DISPLAY_PREFERENCES;
      if (!hasExplicitUser && targetUserId === activeUserId) {
        activePreferences = parsed;
      }
      setPrefs(parsed);
    };

    window.addEventListener(DISPLAY_PREFERENCES_SYNC_EVENT, handleSyncEvent);
    window.addEventListener('storage', handleStorageEvent);
    return () => {
      window.removeEventListener(
        DISPLAY_PREFERENCES_SYNC_EVENT,
        handleSyncEvent,
      );
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, [hasExplicitUser, explicitUserId]);

  return prefs;
}
