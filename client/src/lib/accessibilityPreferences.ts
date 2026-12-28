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

const REQUIRE_ALT_TEXT_STORAGE_PREFIX = 'atd_require_alt_text';
const REQUIRE_ALT_TEXT_USER_STORAGE_PREFIX = `${REQUIRE_ALT_TEXT_STORAGE_PREFIX}:`;
const ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX =
  'atd_accessibility_preferences';
const ACCESSIBILITY_PREFERENCES_USER_STORAGE_PREFIX = `${ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX}:`;
const ACCESSIBILITY_PREFERENCES_BOOT_KEY = 'atd_accessibility_preferences_boot';
const GUEST_SNAPSHOT_KEY = '__guest__';

export const ACCESSIBILITY_PREFERENCES_SYNC_EVENT =
  'atd:accessibility-preferences-sync';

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

interface UserSnapshotEntry {
  prefs: AccessibilityPreferences;
  version: number;
}

let activeUserId: string | null = null;
let activeUserInitialized = false;
let activePreferences: AccessibilityPreferences =
  DEFAULT_ACCESSIBILITY_PREFERENCES;
let cachedBootPreferences: AccessibilityPreferences =
  DEFAULT_ACCESSIBILITY_PREFERENCES;

const storeListeners = new Set<() => void>();
const explicitUserSnapshots = new Map<string, UserSnapshotEntry>();
let windowListenersAttached = false;

function getUserSnapshotKey(userId: string | null): string {
  return userId ?? GUEST_SNAPSHOT_KEY;
}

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

function notifyStoreListeners(): void {
  for (const listener of storeListeners) {
    listener();
  }
}

function upsertExplicitUserSnapshot(
  userId: string | null,
  nextPrefs: AccessibilityPreferences,
): boolean {
  const key = getUserSnapshotKey(userId);
  const existing = explicitUserSnapshots.get(key);
  if (existing && areAccessibilityPreferencesEqual(existing.prefs, nextPrefs)) {
    return false;
  }
  explicitUserSnapshots.set(key, {
    prefs: nextPrefs,
    version: (existing?.version ?? 0) + 1,
  });
  return true;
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

function handleWindowSyncEvent(event: Event): void {
  const detail = (event as CustomEvent<AccessibilityPreferencesSyncDetail>)
    .detail;
  if (!detail) return;

  const targetUserId = detail.userId ?? null;
  const nextPrefs = normalizeAccessibilityPreferences({
    requireAltText: Boolean(detail.requireAltText),
    autoplayGifs: normalizeAutoplayGifs(detail.autoplayGifs),
    reduceMotion: normalizeReduceMotionPreference(detail.reduceMotion),
    fontScale: normalizeFontScalePreference(detail.fontScale),
    fontFamily: normalizeFontFamilyPreference(detail.fontFamily),
    contrastMode: normalizeContrastModePreference(detail.contrastMode),
  });

  let changed = false;

  if (upsertExplicitUserSnapshot(targetUserId, nextPrefs)) {
    changed = true;
  }

  if (detail.activeUserChanged || targetUserId === activeUserId) {
    const prevActive = getActiveAccessibilityPreferences();
    if (detail.activeUserChanged) {
      activeUserId = targetUserId;
    }
    activeUserInitialized = true;
    if (!areAccessibilityPreferencesEqual(prevActive, nextPrefs)) {
      activePreferences = nextPrefs;
      changed = true;
    } else {
      activePreferences = prevActive;
    }
  }

  if (changed) {
    notifyStoreListeners();
  }
}

function handleWindowStorageEvent(event: StorageEvent): void {
  const key = event.key;
  if (!key) return;

  if (
    key === ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX ||
    key.startsWith(ACCESSIBILITY_PREFERENCES_USER_STORAGE_PREFIX)
  ) {
    const targetUserId =
      key === ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX
        ? null
        : key.slice(ACCESSIBILITY_PREFERENCES_USER_STORAGE_PREFIX.length);
    const parsed =
      parseCachedAccessibilityPreferences(event.newValue) ??
      DEFAULT_ACCESSIBILITY_PREFERENCES;
    const nextPrefs = areAccessibilityPreferencesEqual(
      parsed,
      DEFAULT_ACCESSIBILITY_PREFERENCES,
    )
      ? DEFAULT_ACCESSIBILITY_PREFERENCES
      : parsed;

    let changed = false;

    if (upsertExplicitUserSnapshot(targetUserId, nextPrefs)) {
      changed = true;
    }

    if (targetUserId === activeUserId) {
      const prevActive = getActiveAccessibilityPreferences();
      activeUserInitialized = true;
      if (!areAccessibilityPreferencesEqual(prevActive, nextPrefs)) {
        activePreferences = nextPrefs;
        changed = true;
      } else {
        activePreferences = prevActive;
      }
    }

    if (changed) {
      notifyStoreListeners();
    }
    return;
  }

  if (key.startsWith(REQUIRE_ALT_TEXT_USER_STORAGE_PREFIX)) {
    const targetUserId = key.slice(REQUIRE_ALT_TEXT_USER_STORAGE_PREFIX.length);
    if (!targetUserId) return;
    const nextRequireAltText =
      event.newValue === '1' || event.newValue === 'true';

    let changed = false;

    const existingEntry = explicitUserSnapshots.get(
      getUserSnapshotKey(targetUserId),
    );
    const baseExplicit =
      existingEntry?.prefs ??
      getCachedAccessibilityPreferences(targetUserId) ??
      DEFAULT_ACCESSIBILITY_PREFERENCES;
    if (baseExplicit.requireAltText !== nextRequireAltText) {
      const nextExplicit = normalizeAccessibilityPreferences({
        ...baseExplicit,
        requireAltText: nextRequireAltText,
      });
      if (upsertExplicitUserSnapshot(targetUserId, nextExplicit)) {
        changed = true;
      }
    }

    if (targetUserId === activeUserId) {
      const prevActive = getActiveAccessibilityPreferences();
      if (prevActive.requireAltText !== nextRequireAltText) {
        activePreferences = normalizeAccessibilityPreferences({
          ...prevActive,
          requireAltText: nextRequireAltText,
        });
        activeUserInitialized = true;
        changed = true;
      }
    }

    if (changed) {
      notifyStoreListeners();
    }
  }
}

function attachWindowListeners(): void {
  if (typeof window === 'undefined' || windowListenersAttached) return;
  window.addEventListener(
    ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
    handleWindowSyncEvent,
  );
  window.addEventListener('storage', handleWindowStorageEvent);
  windowListenersAttached = true;
}

function detachWindowListeners(): void {
  if (typeof window === 'undefined' || !windowListenersAttached) return;
  window.removeEventListener(
    ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
    handleWindowSyncEvent,
  );
  window.removeEventListener('storage', handleWindowStorageEvent);
  windowListenersAttached = false;
}

function subscribeAccessibilityPreferences(listener: () => void): () => void {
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

function createMediaQueryStore(query: string) {
  const listeners = new Set<() => void>();
  let mediaQuery: MediaQueryList | null = null;
  let currentMatches = false;

  const readLiveMatches = (): boolean => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return false;
    }
    try {
      return window.matchMedia(query).matches;
    } catch {
      return false;
    }
  };

  const handleChange = (event: MediaQueryListEvent): void => {
    const nextMatches = Boolean(event.matches);
    if (nextMatches === currentMatches) return;
    currentMatches = nextMatches;
    for (const listener of listeners) {
      listener();
    }
  };

  const attach = (): void => {
    if (
      mediaQuery !== null ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      currentMatches = false;
      return;
    }
    try {
      const mql = window.matchMedia(query);
      mediaQuery = mql;
      currentMatches = Boolean(mql.matches);
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(handleChange);
      }
    } catch {
      mediaQuery = null;
      currentMatches = false;
    }
  };

  const detach = (): void => {
    if (!mediaQuery) return;
    const mql = mediaQuery;
    mediaQuery = null;
    try {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleChange);
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(handleChange);
      }
    } catch {
      // Ignore detach errors
    }
  };

  return {
    subscribe(listener: () => void): () => void {
      if (listeners.size === 0) {
        attach();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          detach();
        }
      };
    },
    getSnapshot(): boolean {
      if (mediaQuery !== null) {
        return currentMatches;
      }
      return readLiveMatches();
    },
    getServerSnapshot(): boolean {
      return readLiveMatches();
    },
    resetForTests(): void {
      if (listeners.size === 0) {
        detach();
        currentMatches = false;
      }
    },
  };
}

const reducedMotionMediaStore = createMediaQueryStore(
  '(prefers-reduced-motion: reduce)',
);
const highContrastMediaStore = createMediaQueryStore(
  '(prefers-contrast: more)',
);

function subscribeAccessibilityWithReducedMotion(
  listener: () => void,
): () => void {
  const unsubA11y = subscribeAccessibilityPreferences(listener);
  const unsubMedia = reducedMotionMediaStore.subscribe(listener);
  return () => {
    unsubA11y();
    unsubMedia();
  };
}

function subscribeAccessibilityWithHighContrast(
  listener: () => void,
): () => void {
  const unsubA11y = subscribeAccessibilityPreferences(listener);
  const unsubMedia = highContrastMediaStore.subscribe(listener);
  return () => {
    unsubA11y();
    unsubMedia();
  };
}

function noopSubscribe(): () => void {
  return () => {};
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

function dispatchAccessibilityPreferencesSync(
  detail: AccessibilityPreferencesSyncDetail,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<AccessibilityPreferencesSyncDetail>(
        ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
        { detail },
      ),
    );
  } catch {
    // Ignore event dispatch errors
  }
}

export function setCachedAccessibilityPreferences(
  prefs: AccessibilityPreferences,
  userId?: string | null,
  options?: { emitEvent?: boolean },
): void {
  const normalized = normalizeAccessibilityPreferences(prefs);
  const targetUserId = userId ?? null;
  let changed = false;

  if (targetUserId === activeUserId) {
    const prevActive = getActiveAccessibilityPreferences();
    activeUserInitialized = true;
    if (!areAccessibilityPreferencesEqual(prevActive, normalized)) {
      activePreferences = normalized;
      changed = true;
    } else {
      activePreferences = prevActive;
    }
  }

  const snapshotKey = getUserSnapshotKey(targetUserId);
  if (options?.emitEvent !== false) {
    if (upsertExplicitUserSnapshot(targetUserId, normalized)) {
      changed = true;
    }
  } else if (!explicitUserSnapshots.has(snapshotKey)) {
    explicitUserSnapshots.set(snapshotKey, { prefs: normalized, version: 0 });
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getAccessibilityPreferencesStorageKey(targetUserId),
        JSON.stringify(normalized),
      );
      if (targetUserId) {
        window.localStorage.setItem(
          getRequireAltTextStorageKey(targetUserId),
          normalized.requireAltText ? '1' : '0',
        );
      }
    } catch {
      // Ignore storage access errors
    }
    if (targetUserId === activeUserId || !activeUserInitialized) {
      writeBootCache(normalized);
    }
  }

  if (options?.emitEvent !== false) {
    if (changed) {
      notifyStoreListeners();
    }
    dispatchAccessibilityPreferencesSync({
      userId: targetUserId,
      ...normalized,
    });
  } else if (changed) {
    notifyStoreListeners();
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

export function getActiveAccessibilityPreferences(): AccessibilityPreferences {
  if (!activeUserInitialized) {
    return getStableBootPreferences();
  }
  return activePreferences;
}

export function syncActiveAccessibilityPreferencesUser(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  const prevEffective = getActiveAccessibilityPreferences();
  const nextUserId = user?.id ?? null;
  const nextPrefs = resolveAccessibilityPreferences(user);
  const userChanged = !activeUserInitialized || activeUserId !== nextUserId;
  const prefsChanged = !areAccessibilityPreferencesEqual(
    prevEffective,
    nextPrefs,
  );

  activeUserId = nextUserId;
  activeUserInitialized = true;
  activePreferences = prefsChanged ? nextPrefs : prevEffective;

  const snapshotKey = getUserSnapshotKey(nextUserId);
  const existing = explicitUserSnapshots.get(snapshotKey);
  if (!existing) {
    explicitUserSnapshots.set(snapshotKey, {
      prefs: activePreferences,
      version: 0,
    });
  } else if (
    !areAccessibilityPreferencesEqual(existing.prefs, activePreferences)
  ) {
    explicitUserSnapshots.set(snapshotKey, {
      prefs: activePreferences,
      version: existing.version + 1,
    });
  }

  if (
    nextUserId &&
    (typeof user?.requireAltText === 'boolean' ||
      typeof user?.autoplayGifs === 'boolean' ||
      isValidReduceMotionPreference(user?.reduceMotion) ||
      isValidFontScalePreference(user?.fontScale) ||
      isValidFontFamilyPreference(user?.fontFamily) ||
      isValidContrastModePreference(user?.contrastMode))
  ) {
    setCachedAccessibilityPreferences(activePreferences, nextUserId, {
      emitEvent: false,
    });
  } else {
    writeBootCache(activePreferences);
  }

  if (prefsChanged) {
    notifyStoreListeners();
    dispatchAccessibilityPreferencesSync({
      userId: nextUserId,
      ...activePreferences,
      activeUserChanged: userChanged,
    });
  }

  return activePreferences;
}

export function resetAccessibilityPreferencesStateForTests(): void {
  activeUserId = null;
  activeUserInitialized = false;
  activePreferences = DEFAULT_ACCESSIBILITY_PREFERENCES;
  cachedBootPreferences = DEFAULT_ACCESSIBILITY_PREFERENCES;
  explicitUserSnapshots.clear();
  if (storeListeners.size === 0) {
    detachWindowListeners();
  }
  reducedMotionMediaStore.resetForTests();
  highContrastMediaStore.resetForTests();
}

export function getSystemPrefersReducedMotion(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function resolveEffectiveReduceMotion(
  reduceMotion: ReduceMotionPreference,
  systemPrefersReducedMotion?: boolean,
): boolean {
  if (reduceMotion === 'on') return true;
  if (reduceMotion === 'off') return false;
  return systemPrefersReducedMotion !== undefined
    ? systemPrefersReducedMotion
    : getSystemPrefersReducedMotion();
}

export function applyReduceMotionAttribute(effective: boolean): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.dataset.reduceMotion = effective ? 'true' : 'false';
}

export function getSystemPrefersHighContrast(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  try {
    return window.matchMedia('(prefers-contrast: more)').matches;
  } catch {
    return false;
  }
}

export function resolveEffectiveHighContrast(
  contrastMode: ContrastModePreference,
  systemPrefersHighContrast?: boolean,
): boolean {
  if (contrastMode === 'high') return true;
  if (contrastMode === 'normal') return false;
  return systemPrefersHighContrast !== undefined
    ? systemPrefersHighContrast
    : getSystemPrefersHighContrast();
}

export function applyReadingAccessibilityAttributes(options: {
  fontScale: FontScalePreference;
  fontFamily: FontFamilyPreference;
  highContrast: boolean;
}): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  root.dataset.fontScale = normalizeFontScalePreference(options.fontScale);
  root.dataset.fontFamily = normalizeFontFamilyPreference(options.fontFamily);
  if (options.highContrast) {
    root.dataset.contrast = 'high';
  } else {
    delete root.dataset.contrast;
  }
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

function useExplicitAccessibilitySnapshotGetter(
  user?: AccessibilityPreferencesUserLike | null,
): {
  hasExplicitUser: boolean;
  getPrefsSnapshot: () => AccessibilityPreferences;
} {
  const hasExplicitUser = user !== undefined;
  const explicitUserId = hasExplicitUser ? (user?.id ?? null) : null;
  const serverRequireAltText = hasExplicitUser
    ? user?.requireAltText
    : undefined;
  const serverAutoplayGifs = hasExplicitUser ? user?.autoplayGifs : undefined;
  const serverReduceMotion = hasExplicitUser ? user?.reduceMotion : undefined;
  const serverFontScale = hasExplicitUser ? user?.fontScale : undefined;
  const serverFontFamily = hasExplicitUser ? user?.fontFamily : undefined;
  const serverContrastMode = hasExplicitUser ? user?.contrastMode : undefined;

  React.useEffect(() => {
    if (!hasExplicitUser || !explicitUserId) return;
    const resolved = resolveAccessibilityPreferences({
      id: explicitUserId,
      requireAltText: serverRequireAltText,
      autoplayGifs: serverAutoplayGifs,
      reduceMotion: serverReduceMotion,
      fontScale: serverFontScale,
      fontFamily: serverFontFamily,
      contrastMode: serverContrastMode,
    });
    if (
      typeof serverRequireAltText === 'boolean' ||
      typeof serverAutoplayGifs === 'boolean' ||
      isValidReduceMotionPreference(serverReduceMotion) ||
      isValidFontScalePreference(serverFontScale) ||
      isValidFontFamilyPreference(serverFontFamily) ||
      isValidContrastModePreference(serverContrastMode)
    ) {
      setCachedAccessibilityPreferences(resolved, explicitUserId, {
        emitEvent: false,
      });
    }
  }, [
    hasExplicitUser,
    explicitUserId,
    serverRequireAltText,
    serverAutoplayGifs,
    serverReduceMotion,
    serverFontScale,
    serverFontFamily,
    serverContrastMode,
  ]);

  const explicitRef = React.useRef<{
    propKey: string;
    baseVersion: number;
    resolved: AccessibilityPreferences;
  } | null>(null);

  const getPrefsSnapshot = (): AccessibilityPreferences => {
    if (!hasExplicitUser) {
      return getActiveAccessibilityPreferences();
    }
    const snapshotKey = getUserSnapshotKey(explicitUserId);
    const propKey = `${snapshotKey}|${String(serverRequireAltText)}|${String(serverAutoplayGifs)}|${String(serverReduceMotion)}|${String(serverFontScale)}|${String(serverFontFamily)}|${String(serverContrastMode)}`;
    const storeEntry = explicitUserSnapshots.get(snapshotKey);
    const currentVersion = storeEntry?.version ?? 0;

    if (!explicitRef.current || explicitRef.current.propKey !== propKey) {
      const resolved = resolveAccessibilityPreferences({
        id: explicitUserId,
        requireAltText: serverRequireAltText,
        autoplayGifs: serverAutoplayGifs,
        reduceMotion: serverReduceMotion,
        fontScale: serverFontScale,
        fontFamily: serverFontFamily,
        contrastMode: serverContrastMode,
      });
      explicitRef.current = {
        propKey,
        baseVersion: currentVersion,
        resolved,
      };
    }

    if (storeEntry && storeEntry.version > explicitRef.current.baseVersion) {
      return areAccessibilityPreferencesEqual(
        storeEntry.prefs,
        explicitRef.current.resolved,
      )
        ? explicitRef.current.resolved
        : storeEntry.prefs;
    }

    return explicitRef.current.resolved;
  };

  return { hasExplicitUser, getPrefsSnapshot };
}

export function useAccessibilityPreferences(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  const { getPrefsSnapshot } = useExplicitAccessibilitySnapshotGetter(user);
  return React.useSyncExternalStore(
    subscribeAccessibilityPreferences,
    getPrefsSnapshot,
    getPrefsSnapshot,
  );
}

export function useEffectiveReduceMotion(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  const { getPrefsSnapshot } = useExplicitAccessibilitySnapshotGetter(user);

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
  const { getPrefsSnapshot } = useExplicitAccessibilitySnapshotGetter(user);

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
  const { getPrefsSnapshot } = useExplicitAccessibilitySnapshotGetter(user);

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
  const { getPrefsSnapshot } = useExplicitAccessibilitySnapshotGetter(user);

  const subscribe = hasUserId
    ? subscribeAccessibilityPreferences
    : noopSubscribe;

  const getSnapshot = () =>
    hasUserId ? getPrefsSnapshot().requireAltText : false;

  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
