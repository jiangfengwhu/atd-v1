import {
  normalizeLanguageCode,
  type PostLanguageCode,
} from '@shared/languages';
import * as React from 'react';

const LAST_POST_LANGUAGE_PREFIX = 'atd_last_post_language';
const LANGUAGE_PREFS_EVENT = 'atd:language-preferences-updated';

interface LanguagePreferencesEventDetail {
  userId?: string | null;
  preferredLanguages?: PostLanguageCode[];
  defaultPostLanguage?: PostLanguageCode | null;
}

function getStorageKey(userId?: string | null): string {
  const cleanId = userId?.trim();
  return cleanId
    ? `${LAST_POST_LANGUAGE_PREFIX}:${cleanId}`
    : `${LAST_POST_LANGUAGE_PREFIX}:anon`;
}

export function getLastPostLanguage(
  userId?: string | null,
): PostLanguageCode | '' {
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    return normalizeLanguageCode(raw) ?? '';
  } catch {
    return '';
  }
}

export function setLastPostLanguage(
  language: PostLanguageCode | '' | null,
  userId?: string | null,
): void {
  try {
    const key = getStorageKey(userId);
    const normalized = normalizeLanguageCode(language);
    if (normalized) {
      window.localStorage.setItem(key, normalized);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function broadcastLanguagePreferencesUpdated(
  detail: LanguagePreferencesEventDetail,
): void {
  try {
    window.dispatchEvent(
      new CustomEvent<LanguagePreferencesEventDetail>(LANGUAGE_PREFS_EVENT, {
        detail,
      }),
    );
  } catch {
    // ignore event errors
  }
}

export function resolveInitialComposerLanguage(
  user?: {
    id?: string | null;
    defaultPostLanguage?: PostLanguageCode | null;
  } | null,
): PostLanguageCode | '' {
  const accountDefault = normalizeLanguageCode(user?.defaultPostLanguage);
  if (accountDefault) {
    return accountDefault;
  }
  return getLastPostLanguage(user?.id);
}

export function useDefaultPostLanguagePreference(
  user?: {
    id?: string | null;
    defaultPostLanguage?: PostLanguageCode | null;
  } | null,
): PostLanguageCode | null {
  const userId = user?.id ?? null;
  const serverDefault = normalizeLanguageCode(user?.defaultPostLanguage);
  const [defaultLang, setDefaultLang] = React.useState<PostLanguageCode | null>(
    serverDefault,
  );

  React.useEffect(() => {
    setDefaultLang(serverDefault);
  }, [serverDefault]);

  React.useEffect(() => {
    const handleEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<LanguagePreferencesEventDetail>).detail;
      if (!detail) return;
      if (detail.userId && userId && detail.userId !== userId) return;
      if (detail.defaultPostLanguage !== undefined) {
        setDefaultLang(normalizeLanguageCode(detail.defaultPostLanguage));
      }
    };
    window.addEventListener(LANGUAGE_PREFS_EVENT, handleEvent);
    return () => window.removeEventListener(LANGUAGE_PREFS_EVENT, handleEvent);
  }, [userId]);

  return defaultLang;
}
