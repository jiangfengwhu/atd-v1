import {
  type ContrastModePreference,
  DEFAULT_CONTRAST_MODE,
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SCALE,
  DEFAULT_REDUCE_MOTION,
  type FontFamilyPreference,
  type FontScalePreference,
  normalizeContrastModePreference,
  normalizeFontFamilyPreference,
  normalizeFontScalePreference,
  normalizeReduceMotionPreference,
  type ReduceMotionPreference,
} from '@shared/accessibility-preferences';

export const ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX =
  'atd_accessibility_preferences';
export const ACCESSIBILITY_PREFERENCES_BOOT_KEY =
  'atd_accessibility_preferences_boot';
export const ACCESSIBILITY_PREFERENCES_SYNC_EVENT =
  'atd:accessibility-preferences-sync';

export interface AccessibilityDomPreferences {
  reduceMotion: ReduceMotionPreference;
  fontScale: FontScalePreference;
  fontFamily: FontFamilyPreference;
  contrastMode: ContrastModePreference;
}

export const DEFAULT_ACCESSIBILITY_DOM_PREFERENCES: AccessibilityDomPreferences =
  {
    reduceMotion: DEFAULT_REDUCE_MOTION,
    fontScale: DEFAULT_FONT_SCALE,
    fontFamily: DEFAULT_FONT_FAMILY,
    contrastMode: DEFAULT_CONTRAST_MODE,
  };

export function createMediaQueryStore(query: string) {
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

export const reducedMotionMediaStore = createMediaQueryStore(
  '(prefers-reduced-motion: reduce)',
);
export const highContrastMediaStore = createMediaQueryStore(
  '(prefers-contrast: more)',
);

const syncEventListeners = new Set<(event: Event) => void>();
const storageEventListeners = new Set<(event: StorageEvent) => void>();
let syncWindowListenerAttached = false;
let storageWindowListenerAttached = false;

function dispatchToSyncListeners(event: Event): void {
  for (const listener of syncEventListeners) {
    listener(event);
  }
}

function dispatchToStorageListeners(event: StorageEvent): void {
  for (const listener of storageEventListeners) {
    listener(event);
  }
}

export function subscribeAccessibilitySyncEvent(
  listener: (event: Event) => void,
): () => void {
  if (
    typeof window !== 'undefined' &&
    syncEventListeners.size === 0 &&
    !syncWindowListenerAttached
  ) {
    window.addEventListener(
      ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
      dispatchToSyncListeners,
    );
    syncWindowListenerAttached = true;
  }
  syncEventListeners.add(listener);
  return () => {
    syncEventListeners.delete(listener);
    if (
      typeof window !== 'undefined' &&
      syncEventListeners.size === 0 &&
      syncWindowListenerAttached
    ) {
      window.removeEventListener(
        ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
        dispatchToSyncListeners,
      );
      syncWindowListenerAttached = false;
    }
  };
}

export function subscribeAccessibilityStorageEvent(
  listener: (event: StorageEvent) => void,
): () => void {
  if (
    typeof window !== 'undefined' &&
    storageEventListeners.size === 0 &&
    !storageWindowListenerAttached
  ) {
    window.addEventListener('storage', dispatchToStorageListeners);
    storageWindowListenerAttached = true;
  }
  storageEventListeners.add(listener);
  return () => {
    storageEventListeners.delete(listener);
    if (
      typeof window !== 'undefined' &&
      storageEventListeners.size === 0 &&
      storageWindowListenerAttached
    ) {
      window.removeEventListener('storage', dispatchToStorageListeners);
      storageWindowListenerAttached = false;
    }
  };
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

function parseBootDomPreferences(
  raw: string | null,
): AccessibilityDomPreferences | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      reduceMotion?: unknown;
      fontScale?: unknown;
      fontFamily?: unknown;
      contrastMode?: unknown;
    } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return {
      reduceMotion: normalizeReduceMotionPreference(parsed.reduceMotion),
      fontScale: normalizeFontScalePreference(parsed.fontScale),
      fontFamily: normalizeFontFamilyPreference(parsed.fontFamily),
      contrastMode: normalizeContrastModePreference(parsed.contrastMode),
    };
  } catch {
    return null;
  }
}

export function readBootAccessibilityDomPreferences(): AccessibilityDomPreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_ACCESSIBILITY_DOM_PREFERENCES;
  }
  try {
    const raw =
      window.localStorage.getItem(ACCESSIBILITY_PREFERENCES_BOOT_KEY) ||
      window.localStorage.getItem(ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX);
    return (
      parseBootDomPreferences(raw) ?? DEFAULT_ACCESSIBILITY_DOM_PREFERENCES
    );
  } catch {
    return DEFAULT_ACCESSIBILITY_DOM_PREFERENCES;
  }
}

let currentDomPreferences: AccessibilityDomPreferences =
  DEFAULT_ACCESSIBILITY_DOM_PREFERENCES;
let domSyncManagedByStore = false;

export function applyAccessibilityDomPreferences(
  prefs: AccessibilityDomPreferences,
  overrides?: {
    systemPrefersReducedMotion?: boolean;
    systemPrefersHighContrast?: boolean;
  },
): void {
  applyReduceMotionAttribute(
    resolveEffectiveReduceMotion(
      prefs.reduceMotion,
      overrides?.systemPrefersReducedMotion,
    ),
  );
  applyReadingAccessibilityAttributes({
    fontScale: prefs.fontScale,
    fontFamily: prefs.fontFamily,
    highContrast: resolveEffectiveHighContrast(
      prefs.contrastMode,
      overrides?.systemPrefersHighContrast,
    ),
  });
}

export function syncAccessibilityDomPreferences(
  prefs: AccessibilityDomPreferences,
  options?: { managedByStore?: boolean },
): void {
  if (options?.managedByStore) {
    domSyncManagedByStore = true;
  }
  currentDomPreferences = {
    reduceMotion: normalizeReduceMotionPreference(prefs.reduceMotion),
    fontScale: normalizeFontScalePreference(prefs.fontScale),
    fontFamily: normalizeFontFamilyPreference(prefs.fontFamily),
    contrastMode: normalizeContrastModePreference(prefs.contrastMode),
  };
  applyAccessibilityDomPreferences(currentDomPreferences, {
    systemPrefersReducedMotion: reducedMotionMediaStore.getSnapshot(),
    systemPrefersHighContrast: highContrastMediaStore.getSnapshot(),
  });
}

export function applyBootAccessibilityAttributes(): void {
  if (typeof window === 'undefined') return;
  currentDomPreferences = readBootAccessibilityDomPreferences();
  applyAccessibilityDomPreferences(currentDomPreferences);
}

export function startAccessibilityBootSync(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  if (!domSyncManagedByStore) {
    currentDomPreferences = readBootAccessibilityDomPreferences();
  }
  applyAccessibilityDomPreferences(currentDomPreferences, {
    systemPrefersReducedMotion: reducedMotionMediaStore.getSnapshot(),
    systemPrefersHighContrast: highContrastMediaStore.getSnapshot(),
  });

  const unsubReducedMotion = reducedMotionMediaStore.subscribe(() => {
    applyReduceMotionAttribute(
      resolveEffectiveReduceMotion(
        currentDomPreferences.reduceMotion,
        reducedMotionMediaStore.getSnapshot(),
      ),
    );
  });

  const unsubHighContrast = highContrastMediaStore.subscribe(() => {
    applyReadingAccessibilityAttributes({
      fontScale: currentDomPreferences.fontScale,
      fontFamily: currentDomPreferences.fontFamily,
      highContrast: resolveEffectiveHighContrast(
        currentDomPreferences.contrastMode,
        highContrastMediaStore.getSnapshot(),
      ),
    });
  });

  const unsubSync = subscribeAccessibilitySyncEvent((event) => {
    if (domSyncManagedByStore) return;
    const detail = (
      event as CustomEvent<Partial<AccessibilityDomPreferences> | undefined>
    ).detail;
    if (!detail) return;
    syncAccessibilityDomPreferences({
      reduceMotion: normalizeReduceMotionPreference(detail.reduceMotion),
      fontScale: normalizeFontScalePreference(detail.fontScale),
      fontFamily: normalizeFontFamilyPreference(detail.fontFamily),
      contrastMode: normalizeContrastModePreference(detail.contrastMode),
    });
  });

  const unsubStorage = subscribeAccessibilityStorageEvent((event) => {
    if (domSyncManagedByStore) return;
    if (
      event.key !== ACCESSIBILITY_PREFERENCES_BOOT_KEY &&
      event.key !== ACCESSIBILITY_PREFERENCES_STORAGE_PREFIX
    ) {
      return;
    }
    syncAccessibilityDomPreferences(
      parseBootDomPreferences(event.newValue) ??
        DEFAULT_ACCESSIBILITY_DOM_PREFERENCES,
    );
  });

  return () => {
    unsubReducedMotion();
    unsubHighContrast();
    unsubSync();
    unsubStorage();
  };
}

export function resetAccessibilityBootStateForTests(): void {
  currentDomPreferences = DEFAULT_ACCESSIBILITY_DOM_PREFERENCES;
  domSyncManagedByStore = false;
  if (
    typeof window !== 'undefined' &&
    syncEventListeners.size === 0 &&
    syncWindowListenerAttached
  ) {
    window.removeEventListener(
      ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
      dispatchToSyncListeners,
    );
    syncWindowListenerAttached = false;
  }
  if (
    typeof window !== 'undefined' &&
    storageEventListeners.size === 0 &&
    storageWindowListenerAttached
  ) {
    window.removeEventListener('storage', dispatchToStorageListeners);
    storageWindowListenerAttached = false;
  }
  reducedMotionMediaStore.resetForTests();
  highContrastMediaStore.resetForTests();
}
