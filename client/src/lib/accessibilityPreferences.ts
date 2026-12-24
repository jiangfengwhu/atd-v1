import * as React from 'react';

const REQUIRE_ALT_TEXT_STORAGE_PREFIX = 'atd_require_alt_text';

export const ACCESSIBILITY_PREFERENCES_SYNC_EVENT =
  'atd:accessibility-preferences-sync';

export interface AccessibilityPreferencesSyncDetail {
  userId: string | null;
  requireAltText: boolean;
}

export function getRequireAltTextStorageKey(userId?: string | null): string {
  return userId
    ? `${REQUIRE_ALT_TEXT_STORAGE_PREFIX}:${userId}`
    : REQUIRE_ALT_TEXT_STORAGE_PREFIX;
}

export function getCachedRequireAltText(
  userId?: string | null,
): boolean | null {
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

export function setCachedRequireAltText(
  requireAltText: boolean,
  userId?: string | null,
  options?: { emitEvent?: boolean },
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(
      getRequireAltTextStorageKey(userId),
      requireAltText ? '1' : '0',
    );
  } catch {
    // Ignore storage access errors
  }
  if (options?.emitEvent !== false) {
    try {
      window.dispatchEvent(
        new CustomEvent<AccessibilityPreferencesSyncDetail>(
          ACCESSIBILITY_PREFERENCES_SYNC_EVENT,
          {
            detail: { userId, requireAltText },
          },
        ),
      );
    } catch {
      // Ignore event dispatch errors
    }
  }
}

export function resolveRequireAltTextPreference(
  user?: { id?: string | null; requireAltText?: boolean } | null,
): boolean {
  const userId = user?.id ?? null;
  if (!userId) return false;
  if (typeof user?.requireAltText === 'boolean') {
    return user.requireAltText;
  }
  return getCachedRequireAltText(userId) ?? false;
}

export function useRequireAltTextPreference(
  user?: { id?: string | null; requireAltText?: boolean } | null,
): boolean {
  const userId = user?.id ?? null;
  const serverRequireAltText = user?.requireAltText;

  const [requireAltText, setRequireAltText] = React.useState<boolean>(() =>
    resolveRequireAltTextPreference(user),
  );

  React.useEffect(() => {
    if (!userId) {
      setRequireAltText(false);
      return;
    }
    if (typeof serverRequireAltText === 'boolean') {
      setRequireAltText(serverRequireAltText);
      setCachedRequireAltText(serverRequireAltText, userId, {
        emitEvent: false,
      });
    } else {
      setRequireAltText(getCachedRequireAltText(userId) ?? false);
    }
  }, [userId, serverRequireAltText]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !userId) return;
    const expectedKey = getRequireAltTextStorageKey(userId);

    const handleSyncEvent = (event: Event) => {
      const detail = (event as CustomEvent<AccessibilityPreferencesSyncDetail>)
        .detail;
      if (!detail || detail.userId !== userId) return;
      setRequireAltText(Boolean(detail.requireAltText));
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== expectedKey) return;
      if (event.newValue === '1' || event.newValue === 'true') {
        setRequireAltText(true);
      } else if (event.newValue === '0' || event.newValue === 'false') {
        setRequireAltText(false);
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
  }, [userId]);

  return requireAltText;
}
