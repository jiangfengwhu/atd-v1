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
const ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX =
  'atd_accessibility_preferences';
const ACCESSIBILITY_PREFERENCES_BOOT_KEY = 'atd_accessibility_preferences_boot';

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

let activeUserId: string | null = null;
let activeUserInitialized = false;
let activePreferences: AccessibilityPreferences =
  DEFAULT_ACCESSIBILITY_PREFERENCES;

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
  const normalized: AccessibilityPreferences = {
    requireAltText: Boolean(prefs.requireAltText),
    autoplayGifs: normalizeAutoplayGifs(prefs.autoplayGifs),
    reduceMotion: normalizeReduceMotionPreference(prefs.reduceMotion),
    fontScale: normalizeFontScalePreference(prefs.fontScale),
    fontFamily: normalizeFontFamilyPreference(prefs.fontFamily),
    contrastMode: normalizeContrastModePreference(prefs.contrastMode),
  };
  const targetUserId = userId ?? null;
  if (targetUserId === activeUserId) {
    activePreferences = normalized;
    activeUserInitialized = true;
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
    dispatchAccessibilityPreferencesSync({
      userId: targetUserId,
      ...normalized,
    });
  }
}

export function resolveAccessibilityPreferences(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  const userId = user?.id ?? null;
  if (!userId) {
    return (
      getCachedAccessibilityPreferences(null) ??
      DEFAULT_ACCESSIBILITY_PREFERENCES
    );
  }
  const cached = getCachedAccessibilityPreferences(userId);
  return {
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
}

export function getActiveAccessibilityPreferences(): AccessibilityPreferences {
  if (!activeUserInitialized) {
    return getBootCachedAccessibilityPreferences();
  }
  return activePreferences;
}

export function syncActiveAccessibilityPreferencesUser(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
  const nextUserId = user?.id ?? null;
  const nextPrefs = resolveAccessibilityPreferences(user);
  const changed =
    !activeUserInitialized ||
    activeUserId !== nextUserId ||
    activePreferences.requireAltText !== nextPrefs.requireAltText ||
    activePreferences.autoplayGifs !== nextPrefs.autoplayGifs ||
    activePreferences.reduceMotion !== nextPrefs.reduceMotion ||
    activePreferences.fontScale !== nextPrefs.fontScale ||
    activePreferences.fontFamily !== nextPrefs.fontFamily ||
    activePreferences.contrastMode !== nextPrefs.contrastMode;

  activeUserId = nextUserId;
  activePreferences = nextPrefs;
  activeUserInitialized = true;

  if (
    nextUserId &&
    (typeof user?.requireAltText === 'boolean' ||
      typeof user?.autoplayGifs === 'boolean' ||
      isValidReduceMotionPreference(user?.reduceMotion) ||
      isValidFontScalePreference(user?.fontScale) ||
      isValidFontFamilyPreference(user?.fontFamily) ||
      isValidContrastModePreference(user?.contrastMode))
  ) {
    setCachedAccessibilityPreferences(nextPrefs, nextUserId, {
      emitEvent: false,
    });
  } else {
    writeBootCache(nextPrefs);
  }

  if (changed) {
    dispatchAccessibilityPreferencesSync({
      userId: nextUserId,
      ...nextPrefs,
      activeUserChanged: true,
    });
  }

  return nextPrefs;
}

export function resetAccessibilityPreferencesStateForTests(): void {
  activeUserId = null;
  activeUserInitialized = false;
  activePreferences = DEFAULT_ACCESSIBILITY_PREFERENCES;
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

export function useAccessibilityPreferences(
  user?: AccessibilityPreferencesUserLike | null,
): AccessibilityPreferences {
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

  const [prefs, setPrefs] = React.useState<AccessibilityPreferences>(() =>
    hasExplicitUser
      ? resolveAccessibilityPreferences(user)
      : getActiveAccessibilityPreferences(),
  );

  React.useEffect(() => {
    if (!hasExplicitUser) {
      setPrefs(getActiveAccessibilityPreferences());
      return;
    }
    const resolved = resolveAccessibilityPreferences({
      id: explicitUserId,
      requireAltText: serverRequireAltText,
      autoplayGifs: serverAutoplayGifs,
      reduceMotion: serverReduceMotion,
      fontScale: serverFontScale,
      fontFamily: serverFontFamily,
      contrastMode: serverContrastMode,
    });
    setPrefs(resolved);
    if (
      explicitUserId &&
      (typeof serverRequireAltText === 'boolean' ||
        typeof serverAutoplayGifs === 'boolean' ||
        isValidReduceMotionPreference(serverReduceMotion) ||
        isValidFontScalePreference(serverFontScale) ||
        isValidFontFamilyPreference(serverFontFamily) ||
        isValidContrastModePreference(serverContrastMode))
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

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleSyncEvent = (event: Event) => {
      const detail = (event as CustomEvent<AccessibilityPreferencesSyncDetail>)
        .detail;
      if (!detail) return;
      const next: AccessibilityPreferences = {
        requireAltText: Boolean(detail.requireAltText),
        autoplayGifs: normalizeAutoplayGifs(detail.autoplayGifs),
        reduceMotion: normalizeReduceMotionPreference(detail.reduceMotion),
        fontScale: normalizeFontScalePreference(detail.fontScale),
        fontFamily: normalizeFontFamilyPreference(detail.fontFamily),
        contrastMode: normalizeContrastModePreference(detail.contrastMode),
      };
      if (hasExplicitUser) {
        if (detail.userId !== explicitUserId) return;
        setPrefs(next);
      } else if (detail.activeUserChanged || detail.userId === activeUserId) {
        setPrefs(next);
      }
    };

    const handleStorageEvent = (event: StorageEvent) => {
      const targetUserId = hasExplicitUser ? explicitUserId : activeUserId;
      const expectedKey = getAccessibilityPreferencesStorageKey(targetUserId);
      const legacyKey = targetUserId
        ? getRequireAltTextStorageKey(targetUserId)
        : null;

      if (event.key === expectedKey) {
        const parsed =
          parseCachedAccessibilityPreferences(event.newValue) ??
          DEFAULT_ACCESSIBILITY_PREFERENCES;
        if (!hasExplicitUser && targetUserId === activeUserId) {
          activePreferences = parsed;
          activeUserInitialized = true;
        }
        setPrefs(parsed);
      } else if (legacyKey && event.key === legacyKey) {
        const nextRequireAltText =
          event.newValue === '1' || event.newValue === 'true';
        setPrefs((prev) => ({
          ...prev,
          requireAltText: nextRequireAltText,
        }));
      }
    };

    window.addEventListener(
      ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
      handleSyncEvent,
    );
    window.addEventListener('storage', handleStorageEvent);
    return () => {
      window.removeEventListener(
        ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
        handleSyncEvent,
      );
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, [hasExplicitUser, explicitUserId]);

  return prefs;
}

export function useEffectiveReduceMotion(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  const { reduceMotion } = useAccessibilityPreferences(user);
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] =
    React.useState<boolean>(() => getSystemPrefersReducedMotion());

  React.useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystemPrefersReducedMotion(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersReducedMotion(event.matches);
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  return resolveEffectiveReduceMotion(reduceMotion, systemPrefersReducedMotion);
}

export function useEffectiveHighContrast(
  user?: AccessibilityPreferencesUserLike | null,
): boolean {
  const { contrastMode } = useAccessibilityPreferences(user);
  const [systemPrefersHighContrast, setSystemPrefersHighContrast] =
    React.useState<boolean>(() => getSystemPrefersHighContrast());

  React.useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-contrast: more)');
    setSystemPrefersHighContrast(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersHighContrast(event.matches);
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  return resolveEffectiveHighContrast(contrastMode, systemPrefersHighContrast);
}

export function useRequireAltTextPreference(
  user?: { id?: string | null; requireAltText?: boolean } | null,
): boolean {
  const prefs = useAccessibilityPreferences(user);
  if (!user?.id) return false;
  return prefs.requireAltText;
}
