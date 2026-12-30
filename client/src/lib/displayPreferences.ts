import {
  areLabelPreferencesEqual,
  DEFAULT_ALWAYS_EXPAND_CW,
  DEFAULT_CONFIRM_BEFORE_REPOST,
  DEFAULT_CONFIRM_BEFORE_UNFOLLOW,
  DEFAULT_LABEL_PREFERENCES,
  DEFAULT_MEDIA_DISPLAY_MODE,
  isValidMediaDisplayMode,
  type LabelPreferences,
  type MediaDisplayMode,
  normalizeLabelPreferences,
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
  confirmBeforeUnfollow: boolean;
  confirmBeforeRepost: boolean;
  labelPreferences: LabelPreferences;
}

export interface DisplayPreferencesUserLike {
  id?: string | null;
  alwaysExpandCw?: boolean;
  mediaDisplayMode?: MediaDisplayMode;
  confirmBeforeUnfollow?: boolean;
  confirmBeforeRepost?: boolean;
  labelPreferences?: Partial<LabelPreferences> | null;
}

export interface DisplayPreferencesSyncDetail extends DisplayPreferences {
  userId: string | null;
  activeUserChanged?: boolean;
}

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  alwaysExpandCw: DEFAULT_ALWAYS_EXPAND_CW,
  mediaDisplayMode: DEFAULT_MEDIA_DISPLAY_MODE,
  confirmBeforeUnfollow: DEFAULT_CONFIRM_BEFORE_UNFOLLOW,
  confirmBeforeRepost: DEFAULT_CONFIRM_BEFORE_REPOST,
  labelPreferences: DEFAULT_LABEL_PREFERENCES,
};

function areDisplayPreferencesEqual(
  a: DisplayPreferences,
  b: DisplayPreferences,
): boolean {
  return (
    a.alwaysExpandCw === b.alwaysExpandCw &&
    a.mediaDisplayMode === b.mediaDisplayMode &&
    a.confirmBeforeUnfollow === b.confirmBeforeUnfollow &&
    a.confirmBeforeRepost === b.confirmBeforeRepost &&
    areLabelPreferencesEqual(a.labelPreferences, b.labelPreferences)
  );
}

function normalizeDisplayPreferences(
  prefs: DisplayPreferences,
): DisplayPreferences {
  const normalized: DisplayPreferences = {
    alwaysExpandCw: Boolean(prefs.alwaysExpandCw),
    mediaDisplayMode: normalizeMediaDisplayMode(prefs.mediaDisplayMode),
    confirmBeforeUnfollow: Boolean(prefs.confirmBeforeUnfollow),
    confirmBeforeRepost: Boolean(prefs.confirmBeforeRepost),
    labelPreferences: normalizeLabelPreferences(prefs.labelPreferences),
  };
  return areDisplayPreferencesEqual(normalized, DEFAULT_DISPLAY_PREFERENCES)
    ? DEFAULT_DISPLAY_PREFERENCES
    : normalized;
}

function hasLabelPreferencesObject(
  value: unknown,
): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function hasServerDisplayPreferenceFields(
  user?: DisplayPreferencesUserLike | null,
): boolean {
  return (
    typeof user?.alwaysExpandCw === 'boolean' ||
    isValidMediaDisplayMode(user?.mediaDisplayMode) ||
    typeof user?.confirmBeforeUnfollow === 'boolean' ||
    typeof user?.confirmBeforeRepost === 'boolean' ||
    hasLabelPreferencesObject(user?.labelPreferences)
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
      confirmBeforeUnfollow?: unknown;
      confirmBeforeRepost?: unknown;
      labelPreferences?: unknown;
    } | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return {
      alwaysExpandCw:
        typeof parsed.alwaysExpandCw === 'boolean'
          ? parsed.alwaysExpandCw
          : DEFAULT_ALWAYS_EXPAND_CW,
      mediaDisplayMode: normalizeMediaDisplayMode(parsed.mediaDisplayMode),
      confirmBeforeUnfollow:
        typeof parsed.confirmBeforeUnfollow === 'boolean'
          ? parsed.confirmBeforeUnfollow
          : DEFAULT_CONFIRM_BEFORE_UNFOLLOW,
      confirmBeforeRepost:
        typeof parsed.confirmBeforeRepost === 'boolean'
          ? parsed.confirmBeforeRepost
          : DEFAULT_CONFIRM_BEFORE_REPOST,
      labelPreferences: normalizeLabelPreferences(parsed.labelPreferences),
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
        : (cached?.alwaysExpandCw ?? DEFAULT_ALWAYS_EXPAND_CW),
    mediaDisplayMode: isValidMediaDisplayMode(user?.mediaDisplayMode)
      ? user.mediaDisplayMode
      : (cached?.mediaDisplayMode ?? DEFAULT_MEDIA_DISPLAY_MODE),
    confirmBeforeUnfollow:
      typeof user?.confirmBeforeUnfollow === 'boolean'
        ? user.confirmBeforeUnfollow
        : (cached?.confirmBeforeUnfollow ?? DEFAULT_CONFIRM_BEFORE_UNFOLLOW),
    confirmBeforeRepost:
      typeof user?.confirmBeforeRepost === 'boolean'
        ? user.confirmBeforeRepost
        : (cached?.confirmBeforeRepost ?? DEFAULT_CONFIRM_BEFORE_REPOST),
    labelPreferences: hasLabelPreferencesObject(user?.labelPreferences)
      ? normalizeLabelPreferences(user.labelPreferences)
      : (cached?.labelPreferences ?? DEFAULT_LABEL_PREFERENCES),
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
  getServerFieldsKey: (user) => {
    const lp = hasLabelPreferencesObject(user?.labelPreferences)
      ? normalizeLabelPreferences(user.labelPreferences)
      : null;
    const lpKey = lp
      ? `${lp.spoiler},${lp.nudity},${lp.sexual},${lp.graphic_media}`
      : 'undefined';
    return `${String(user?.alwaysExpandCw)}|${String(user?.mediaDisplayMode)}|${String(user?.confirmBeforeUnfollow)}|${String(user?.confirmBeforeRepost)}|${lpKey}`;
  },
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
const selectConfirmBeforeUnfollow = (prefs: DisplayPreferences): boolean =>
  prefs.confirmBeforeUnfollow;
const selectConfirmBeforeRepost = (prefs: DisplayPreferences): boolean =>
  prefs.confirmBeforeRepost;
const selectLabelPreferences = (prefs: DisplayPreferences): LabelPreferences =>
  prefs.labelPreferences;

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

export function useConfirmBeforeUnfollow(
  user?: DisplayPreferencesUserLike | null,
): boolean {
  return useDisplayPreferencesSelector(selectConfirmBeforeUnfollow, user);
}

export function useConfirmBeforeRepost(
  user?: DisplayPreferencesUserLike | null,
): boolean {
  return useDisplayPreferencesSelector(selectConfirmBeforeRepost, user);
}

export function useLabelPreferences(
  user?: DisplayPreferencesUserLike | null,
): LabelPreferences {
  return useDisplayPreferencesSelector(selectLabelPreferences, user);
}
