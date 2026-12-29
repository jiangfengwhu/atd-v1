import {
  type ContrastModePreference,
  DEFAULT_AUTOPLAY_GIFS,
  DEFAULT_CONTRAST_MODE,
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SCALE,
  DEFAULT_REDUCE_MOTION,
  type FontFamilyPreference,
  type FontScalePreference,
  isValidContrastModePreference,
  isValidFontFamilyPreference,
  isValidFontScalePreference,
  isValidReduceMotionPreference,
  normalizeAutoplayGifs,
  normalizeContrastModePreference,
  normalizeFontFamilyPreference,
  normalizeFontScalePreference,
  normalizeReduceMotionPreference,
  type ReduceMotionPreference,
} from '@shared/accessibility-preferences';
import * as React from 'react';
import {
  ACCESSIBILITY_PREFERENCES_BOOT_KEY,
  ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX,
  ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
  applyReadingAccessibilityAttributes,
  applyReduceMotionAttribute,
  getSystemPrefersHighContrast,
  getSystemPrefersReducedMotion,
  highContrastMediaStore,
  reducedMotionMediaStore,
  resetAccessibilityBootStateForTests,
  resolveEffectiveHighContrast,
  resolveEffectiveReduceMotion,
  subscribeAccessibilityStorageEvent,
  subscribeAccessibilitySyncEvent,
  syncAccessibilityDomPreferences,
} from '@/lib/accessibilityBoot';
import {
  createUserPreferencesStore,
  noopSubscribe,
  useExplicitUserPreferencesSnapshotGetter,
} from '@/lib/createUserPreferencesStore';

export {
  ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
  applyReadingAccessibilityAttributes,
  applyReduceMotionAttribute,
  getSystemPrefersHighContrast,
  getSystemPrefersReducedMotion,
  resolveEffectiveHighContrast,
  resolveEffectiveReduceMotion,
};

const REQUIRE_ALT_TEXT_STORAGE_PREFIX = 'atd_require_alt_text';
const REQUIRE_ALT_TEXT_USER_STORAGE_PREFIX = `${REQUIRE_ALT_TEXT_STORAGE_PREFIX}:`;
const GUEST_SNAPSHOT_KEY = '__guest__';

export interface AccessibilityPreferences {
  requireAltText: boolean;
  autoplayGifs: boolean;
  reduceMotion: ReduceMotionPreference;
  fontScale: FontScalePreference;
  fontFamily: FontFamilyPreference;
  contrastMode: ContrastModePreference;
}

export interface AccessibilityPreferencesUserLike {
  id?: string | null;
  requireAltText?: boolean;
  autoplayGifs?: boolean;
  reduceMotion?: ReduceMotionPreference;
  fontScale?: FontScalePreference;
  fontFamily?: FontFamilyPreference;
  contrastMode?: ContrastModePreference;
}

export interface AccessibilityPreferencesSyncDetail
  extends AccessibilityPreferences {
  userId: string | null;
  activeUserChanged?: boolean;
}

export const DEFAULT_ACCESSIBILITY_PREFERENCES: AccessibilityPreferences = {
  requireAltText: false,
  autoplayGifs: DEFAULT_AUTOPLAY_GIFS,
  reduceMotion: DEFAULT_REDUCE_MOTION,
  fontScale: DEFAULT_FONT_SCALE,
  fontFamily: DEFAULT_FONT_FAMILY,
  contrastMode: DEFAULT_CONTRAST_MODE,
};

let cachedBootPreferences: AccessibilityPreferences =
  DEFAULT_ACCESSIBILITY_PREFERENCES;

function areAccessibilityPreferencesEqual(
  a: AccessibilityPreferences,
  b: AccessibilityPreferences,
): boolean {
  return (
    a.requireAltText === b.requireAltText &&
    a.autoplayGifs === b.autoplayGifs &&
    a.reduceMotion === b.reduceMotion &&
    a.fontScale === b.fontScale &&
    a.fontFamily === b.fontFamily &&
    a.contrastMode === b.contrastMode
  );
}

function normalizeAccessibilityPreferences(
  prefs: AccessibilityPreferences,
): AccessibilityPreferences {
  const normalized: AccessibilityPreferences = {
    requireAltText: Boolean(prefs.requireAltText),
    autoplayGifs: normalizeAutoplayGifs(prefs.autoplayGifs),
    reduceMotion: normalizeReduceMotionPreference(prefs.reduceMotion),
    fontScale: normalizeFontScalePreference(prefs.fontScale),
    fontFamily: normalizeFontFamilyPreference(prefs.fontFamily),
    contrastMode: normalizeContrastModePreference(prefs.contrastMode),
  };
  return areAccessibilityPreferencesEqual(
    normalized,
    DEFAULT_ACCESSIBILITY_PREFERENCES,
  )
    ? DEFAULT_ACCESSIBILITY_PREFERENCES
    : normalized;
}

function hasServerAccessibilityPreferenceFields(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  return (
    typeof user?.requireAltText === 'boolean' ||
    typeof user?.autoplayGifs === 'boolean' ||
    isValidReduceMotionPreference(user?.reduceMotion) ||
    isValidFontScalePreference(user?.fontScale) ||
    isValidFontFamilyPreference(user?.fontFamily) ||
    isValidContrastModePreference(user?.contrastMode)
  );
}

function getStableBootPreferences(): AccessibilityPreferences {
  const currentBoot = getBootCachedAccessibilityPreferences();
  if (!areAccessibilityPreferencesEqual(cachedBootPreferences, currentBoot)) {
    cachedBootPreferences = areAccessibilityPreferencesEqual(
      currentBoot,
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    )
      ? DEFAULT_ACCESSIBILITY_PREFERENCES
      : currentBoot;
  }
  return cachedBootPreferences;
}

export function getRequireAltTextStorageKey(userId?: string | null): string {
  return userId
    ? `${REQUIRE_ALT_TEXT_STORAGE_PREFIX}:${userId}`
    : REQUIRE_ALT_TEXT_STORAGE_PREFIX;
}

export function getAccessibilityPreferencesStorageKey(
  userId?: string | null,
): string {
  return userId
    ? `${ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX}:${userId}`
    : ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX;
}

export function parseCachedAccessibilityPreferences(
  raw: string | null,
): AccessibilityPreferences | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      requireAltText?: unknown;
      autoplayGifs?: unknown;
      reduceMotion?: unknown;
      fontScale?: unknown;
      fontFamily?: unknown;
      contrastMode?: unknown;
    } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return {
      requireAltText:
        typeof parsed.requireAltText === 'boolean'
          ? parsed.requireAltText
          : false,
      autoplayGifs:
        typeof parsed.autoplayGifs === 'boolean'
          ? parsed.autoplayGifs
          : DEFAULT_AUTOPLAY_GIFS,
      reduceMotion: normalizeReduceMotionPreference(parsed.reduceMotion),
      fontScale: normalizeFontScalePreference(parsed.fontScale),
      fontFamily: normalizeFontFamilyPreference(parsed.fontFamily),
      contrastMode: normalizeContrastModePreference(parsed.contrastMode),
    };
  } catch {
    return null;
  }
}

function getLegacyRequireAltText(userId?: string | null): boolean | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(
      getRequireAltTextStorageKey(userId),
    );
    if (raw === '1' || raw === 'true') return true;
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function getCachedAccessibilityPreferences(
  userId?: string | null,
): AccessibilityPreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      getAccessibilityPreferencesStorageKey(userId),
    );
    const parsed = parseCachedAccessibilityPreferences(raw);
    if (parsed) {
      return parsed;
    }
    if (userId) {
      const legacyRequireAltText = getLegacyRequireAltText(userId);
      if (legacyRequireAltText !== null) {
        return {
          ...DEFAULT_ACCESSIBILITY_PREFERENCES,
          requireAltText: legacyRequireAltText,
        };
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function getBootCachedAccessibilityPreferences(): AccessibilityPreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_ACCESSIBILITY_PREFERENCES;
  }
  try {
    const bootRaw = window.localStorage.getItem(
      ACCESSIBILITY_PREFERENCES_BOOT_KEY,
    );
    const bootParsed = parseCachedAccessibilityPreferences(bootRaw);
    if (bootParsed) {
      return bootParsed;
    }
  } catch {
    // Ignore storage access errors
  }
  return (
    getCachedAccessibilityPreferences(null) ?? DEFAULT_ACCESSIBILITY_PREFERENCES
  );
}

function writeBootCache(prefs: AccessibilityPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ACCESSIBILITY_PREFERENCES_BOOT_KEY,
      JSON.stringify(prefs),
    );
  } catch {
    // Ignore storage access errors
  }
}

export function resolveAccessibilityPreferences(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  const userId = user?.id ?? null;
  if (!userId) {
    const guestCached = getCachedAccessibilityPreferences(null);
    if (!guestCached) return DEFAULT_ACCESSIBILITY_PREFERENCES;
    return areAccessibilityPreferencesEqual(
      guestCached,
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    )
      ? DEFAULT_ACCESSIBILITY_PREFERENCES
      : guestCached;
  }
  const cached = getCachedAccessibilityPreferences(userId);
  const resolved: AccessibilityPreferences = {
    requireAltText:
      typeof user?.requireAltText === 'boolean'
        ? user.requireAltText
        : (cached?.requireAltText ?? false),
    autoplayGifs:
      typeof user?.autoplayGifs === 'boolean'
        ? user.autoplayGifs
        : (cached?.autoplayGifs ?? DEFAULT_AUTOPLAY_GIFS),
    reduceMotion: isValidReduceMotionPreference(user?.reduceMotion)
      ? user.reduceMotion
      : (cached?.reduceMotion ?? DEFAULT_REDUCE_MOTION),
    fontScale: isValidFontScalePreference(user?.fontScale)
      ? user.fontScale
      : (cached?.fontScale ?? DEFAULT_FONT_SCALE),
    fontFamily: isValidFontFamilyPreference(user?.fontFamily)
      ? user.fontFamily
      : (cached?.fontFamily ?? DEFAULT_FONT_FAMILY),
    contrastMode: isValidContrastModePreference(user?.contrastMode)
      ? user.contrastMode
      : (cached?.contrastMode ?? DEFAULT_CONTRAST_MODE),
  };
  return areAccessibilityPreferencesEqual(
    resolved,
    DEFAULT_ACCESSIBILITY_PREFERENCES,
  )
    ? DEFAULT_ACCESSIBILITY_PREFERENCES
    : resolved;
}

const accessibilityPreferencesStore = createUserPreferencesStore<
  AccessibilityPreferences,
  AccessibilityPreferencesUserLike,
  AccessibilityPreferencesSyncDetail
>({
  storagePrefix: ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX,
  syncEventName: ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
  defaultPreferences: DEFAULT_ACCESSIBILITY_PREFERENCES,
  guestSnapshotKey: GUEST_SNAPSHOT_KEY,
  areEqual: areAccessibilityPreferencesEqual,
  normalize: normalizeAccessibilityPreferences,
  parseCached: parseCachedAccessibilityPreferences,
  resolvePreferences: resolveAccessibilityPreferences,
  hasServerPreferenceFields: hasServerAccessibilityPreferenceFields,
  getServerFieldsKey: (user) =>
    `${String(user?.requireAltText)}|${String(user?.autoplayGifs)}|${String(user?.reduceMotion)}|${String(user?.fontScale)}|${String(user?.fontFamily)}|${String(user?.contrastMode)}`,
  getStorageKey: getAccessibilityPreferencesStorageKey,
  getUninitializedActivePreferences: getStableBootPreferences,
  subscribeSyncEvent: subscribeAccessibilitySyncEvent,
  subscribeStorageEvent: subscribeAccessibilityStorageEvent,
  shouldKeepWindowListenersAttached: ({ activeUserInitialized }) =>
    activeUserInitialized,
  attachListenersOnSyncActiveUser: true,
  onActivePreferencesApplied: (prefs) => {
    syncAccessibilityDomPreferences(prefs, {
      managedByStore: true,
    });
  },
  onWriteExtraStorage: (prefs, targetUserId) => {
    if (targetUserId) {
      window.localStorage.setItem(
        getRequireAltTextStorageKey(targetUserId),
        prefs.requireAltText ? '1' : '0',
      );
    }
  },
  onAfterCacheWrite: (prefs, _targetUserId, state) => {
    if (state.isActiveUser || !state.activeUserInitialized) {
      writeBootCache(prefs);
    }
  },
  onSyncActiveUserWithoutServerFields: writeBootCache,
  onExtraStorageEvent: (event, ctx) => {
    const key = event.key;
    if (!key?.startsWith(REQUIRE_ALT_TEXT_USER_STORAGE_PREFIX)) {
      return;
    }
    const targetUserId = key.slice(REQUIRE_ALT_TEXT_USER_STORAGE_PREFIX.length);
    if (!targetUserId) return;
    const nextRequireAltText =
      event.newValue === '1' || event.newValue === 'true';

    let changed = false;

    const baseExplicit =
      ctx.getExplicitSnapshot(targetUserId) ??
      getCachedAccessibilityPreferences(targetUserId) ??
      DEFAULT_ACCESSIBILITY_PREFERENCES;
    if (baseExplicit.requireAltText !== nextRequireAltText) {
      const nextExplicit = normalizeAccessibilityPreferences({
        ...baseExplicit,
        requireAltText: nextRequireAltText,
      });
      if (ctx.upsertExplicitUserSnapshot(targetUserId, nextExplicit)) {
        changed = true;
      }
    }

    if (targetUserId === ctx.getActiveUserId()) {
      const prevActive = ctx.getActivePreferences();
      if (prevActive.requireAltText !== nextRequireAltText) {
        ctx.setActivePreferences(
          normalizeAccessibilityPreferences({
            ...prevActive,
            requireAltText: nextRequireAltText,
          }),
        );
        changed = true;
      }
    }

    if (changed) {
      ctx.notifyStoreListeners();
    }
  },
  onResetForTests: () => {
    cachedBootPreferences = DEFAULT_ACCESSIBILITY_PREFERENCES;
    resetAccessibilityBootStateForTests();
  },
});

function subscribeAccessibilityWithReducedMotion(
  listener: () => void,
): () => void {
  const unsubA11y = accessibilityPreferencesStore.subscribe(listener);
  const unsubMedia = reducedMotionMediaStore.subscribe(listener);
  return () => {
    unsubA11y();
    unsubMedia();
  };
}

function subscribeAccessibilityWithHighContrast(
  listener: () => void,
): () => void {
  const unsubA11y = accessibilityPreferencesStore.subscribe(listener);
  const unsubMedia = highContrastMediaStore.subscribe(listener);
  return () => {
    unsubA11y();
    unsubMedia();
  };
}

export function setCachedAccessibilityPreferences(
  prefs: AccessibilityPreferences,
  userId?: string | null,
  options?: { emitEvent?: boolean },
): void {
  accessibilityPreferencesStore.setCached(prefs, userId, options);
}

export function getActiveAccessibilityPreferences(): AccessibilityPreferences {
  return accessibilityPreferencesStore.getActive();
}

export function syncActiveAccessibilityPreferencesUser(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  return accessibilityPreferencesStore.syncActiveUser(user);
}

export function resetAccessibilityPreferencesStateForTests(): void {
  accessibilityPreferencesStore.resetForTests();
}

export function isReduceMotionEnabled(
  reduceMotion?: ReduceMotionPreference,
): boolean {
  if (reduceMotion !== undefined) {
    return resolveEffectiveReduceMotion(reduceMotion);
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    const attr = document.documentElement.dataset.reduceMotion;
    if (attr === 'true') return true;
    if (attr === 'false') return false;
  }
  return resolveEffectiveReduceMotion(
    getActiveAccessibilityPreferences().reduceMotion,
  );
}

export function useAccessibilityPreferences(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  const { getPrefsSnapshot } = useExplicitUserPreferencesSnapshotGetter(
    accessibilityPreferencesStore,
    user,
  );
  return React.useSyncExternalStore(
    accessibilityPreferencesStore.subscribe,
    getPrefsSnapshot,
    getPrefsSnapshot,
  );
}

export function useEffectiveReduceMotion(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  const { getPrefsSnapshot } = useExplicitUserPreferencesSnapshotGetter(
    accessibilityPreferencesStore,
    user,
  );

  const getSnapshot = () =>
    resolveEffectiveReduceMotion(
      getPrefsSnapshot().reduceMotion,
      reducedMotionMediaStore.getSnapshot(),
    );

  const getServerSnapshot = () =>
    resolveEffectiveReduceMotion(
      getPrefsSnapshot().reduceMotion,
      reducedMotionMediaStore.getServerSnapshot(),
    );

  return React.useSyncExternalStore(
    subscribeAccessibilityWithReducedMotion,
    getSnapshot,
    getServerSnapshot,
  );
}

export function useEffectiveHighContrast(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  const { getPrefsSnapshot } = useExplicitUserPreferencesSnapshotGetter(
    accessibilityPreferencesStore,
    user,
  );

  const getSnapshot = () =>
    resolveEffectiveHighContrast(
      getPrefsSnapshot().contrastMode,
      highContrastMediaStore.getSnapshot(),
    );

  const getServerSnapshot = () =>
    resolveEffectiveHighContrast(
      getPrefsSnapshot().contrastMode,
      highContrastMediaStore.getServerSnapshot(),
    );

  return React.useSyncExternalStore(
    subscribeAccessibilityWithHighContrast,
    getSnapshot,
    getServerSnapshot,
  );
}

export function useDefaultGifAutoplay(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  const { getPrefsSnapshot } = useExplicitUserPreferencesSnapshotGetter(
    accessibilityPreferencesStore,
    user,
  );

  const getSnapshot = () => {
    const prefs = getPrefsSnapshot();
    return (
      prefs.autoplayGifs &&
      !resolveEffectiveReduceMotion(
        prefs.reduceMotion,
        reducedMotionMediaStore.getSnapshot(),
      )
    );
  };

  const getServerSnapshot = () => {
    const prefs = getPrefsSnapshot();
    return (
      prefs.autoplayGifs &&
      !resolveEffectiveReduceMotion(
        prefs.reduceMotion,
        reducedMotionMediaStore.getServerSnapshot(),
      )
    );
  };

  return React.useSyncExternalStore(
    subscribeAccessibilityWithReducedMotion,
    getSnapshot,
    getServerSnapshot,
  );
}

export function useRequireAltTextPreference(
  user?: { id?: string | null; requireAltText?: boolean } | null,
): boolean {
  const hasUserId = Boolean(user?.id);
  const { getPrefsSnapshot } = useExplicitUserPreferencesSnapshotGetter(
    accessibilityPreferencesStore,
    user,
  );

  const subscribe = hasUserId
    ? accessibilityPreferencesStore.subscribe
    : noopSubscribe;

  const getSnapshot = () =>
    hasUserId ? getPrefsSnapshot().requireAltText : false;

  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
