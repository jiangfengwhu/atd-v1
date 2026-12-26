import {
  formatLanguageLabel,
  getSeoLanguageMetadata,
  normalizeLanguageCode,
  type PostLanguageCode,
} from '@shared/languages';
import * as React from 'react';
import { ApiError } from '@/lib/apiClient';
import type { PostTranslationResponse } from '@/lib/apiTypes';
import { translatePost } from '@/lib/feedApi';

export const DEFAULT_UI_LANGUAGE: PostLanguageCode = 'zh';
export const DEFAULT_TRANSLATION_ERROR_MESSAGE =
  '翻译服务暂时不可用，请稍后重试';

export type TranslatePostFn = (
  postId: string,
  payload?: { targetLang?: PostLanguageCode },
) => Promise<PostTranslationResponse>;

export function detectCurrentUiLanguage(
  explicitUiLanguage?: string | null,
): PostLanguageCode {
  const fromExplicit = normalizeLanguageCode(explicitUiLanguage);
  if (fromExplicit) {
    return fromExplicit;
  }
  if (typeof document !== 'undefined') {
    const fromHtml = normalizeLanguageCode(document.documentElement?.lang);
    if (fromHtml) {
      return fromHtml;
    }
  }
  if (typeof navigator !== 'undefined') {
    const fromNavigator = normalizeLanguageCode(navigator.language);
    if (fromNavigator) {
      return fromNavigator;
    }
  }
  return DEFAULT_UI_LANGUAGE;
}

export function normalizePreferredLanguagesList(
  preferredLanguages?: readonly PostLanguageCode[] | null,
): PostLanguageCode[] {
  if (!preferredLanguages || preferredLanguages.length === 0) {
    return [];
  }
  const normalized: PostLanguageCode[] = [];
  const seen = new Set<PostLanguageCode>();
  for (const lang of preferredLanguages) {
    const code = normalizeLanguageCode(lang);
    if (code && !seen.has(code)) {
      seen.add(code);
      normalized.push(code);
    }
  }
  return normalized;
}

export function shouldOfferPostTranslation(
  postLanguage: string | null | undefined,
  preferredLanguages?: readonly PostLanguageCode[] | null,
  uiLanguage?: string | null,
): boolean {
  const normalizedPostLang = normalizeLanguageCode(postLanguage);
  if (!normalizedPostLang) {
    return false;
  }
  const normalizedPrefs = normalizePreferredLanguagesList(preferredLanguages);
  if (normalizedPrefs.length > 0) {
    return !normalizedPrefs.includes(normalizedPostLang);
  }
  const currentUiLang = detectCurrentUiLanguage(uiLanguage);
  return normalizedPostLang !== currentUiLang;
}

export function resolveClientTranslationTargetLang(
  preferredLanguages?: readonly PostLanguageCode[] | null,
  uiLanguage?: string | null,
): PostLanguageCode {
  const normalizedPrefs = normalizePreferredLanguagesList(preferredLanguages);
  if (normalizedPrefs.length > 0) {
    return normalizedPrefs[0];
  }
  return detectCurrentUiLanguage(uiLanguage);
}

export function formatTranslationAttribution(params: {
  sourceLang?: PostLanguageCode | null;
  fallbackSourceLang?: string | null;
  providerLabel?: string | null;
  provider?: string | null;
}): string {
  const sourceCode =
    normalizeLanguageCode(params.sourceLang) ??
    normalizeLanguageCode(params.fallbackSourceLang);
  const sourceLabel = sourceCode ? formatLanguageLabel(sourceCode) : '';
  const base = sourceLabel ? `已从${sourceLabel}翻译` : '已翻译';
  const providerText = (
    params.providerLabel?.trim() ||
    params.provider?.trim() ||
    ''
  ).trim();
  return providerText ? `${base} · ${providerText}` : base;
}

export function getTranslationTargetBcp47(
  targetLang: PostLanguageCode | null | undefined,
): string | undefined {
  if (!targetLang) return undefined;
  return getSeoLanguageMetadata(targetLang)?.bcp47 ?? targetLang;
}

export function extractTranslationErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const trimmed = err.message.trim();
    if (trimmed) {
      return trimmed;
    }
    if (err.status === 503) {
      return DEFAULT_TRANSLATION_ERROR_MESSAGE;
    }
    if (err.status === 429) {
      return '翻译请求过于频繁，请稍后再试';
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return DEFAULT_TRANSLATION_ERROR_MESSAGE;
}

export interface UsePostTranslationOptions {
  postId: string;
  content: string;
  language?: PostLanguageCode | null;
  preferredLanguages?: readonly PostLanguageCode[] | null;
  uiLanguage?: string | null;
  translateFn?: TranslatePostFn;
}

export interface UsePostTranslationResult {
  canTranslate: boolean;
  targetLang: PostLanguageCode;
  isShowingTranslation: boolean;
  isLoading: boolean;
  translation: PostTranslationResponse | null;
  errorMessage: string | null;
  translatedLangAttr: string | undefined;
  attributionText: string;
  buttonLabel: string;
  buttonAriaLabel: string;
  toggleTranslation: (e?: React.MouseEvent) => Promise<void>;
}

export function usePostTranslation({
  postId,
  content,
  language,
  preferredLanguages,
  uiLanguage,
  translateFn = translatePost,
}: UsePostTranslationOptions): UsePostTranslationResult {
  const targetLang = React.useMemo(
    () => resolveClientTranslationTargetLang(preferredLanguages, uiLanguage),
    [preferredLanguages, uiLanguage],
  );
  const canTranslate = React.useMemo(
    () =>
      content.trim().length > 0 &&
      shouldOfferPostTranslation(language, preferredLanguages, uiLanguage),
    [content, language, preferredLanguages, uiLanguage],
  );

  const cacheKey = `${postId}\u0000${content}\u0000${targetLang}`;
  const activeKeyRef = React.useRef(cacheKey);
  activeKeyRef.current = cacheKey;

  const [state, setState] = React.useState<{
    key: string;
    translation: PostTranslationResponse | null;
    showTranslated: boolean;
    loading: boolean;
    errorMessage: string | null;
  }>({
    key: cacheKey,
    translation: null,
    showTranslated: false,
    loading: false,
    errorMessage: null,
  });

  const isCurrentKey = state.key === cacheKey;
  const translation = isCurrentKey ? state.translation : null;
  const isShowingTranslation =
    isCurrentKey && state.showTranslated && Boolean(translation);
  const isLoading = isCurrentKey && state.loading;
  const errorMessage = isCurrentKey ? state.errorMessage : null;

  const toggleTranslation = React.useCallback(
    async (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (!canTranslate || isLoading) {
        return;
      }

      if (isShowingTranslation) {
        setState((prev) => ({
          ...prev,
          key: cacheKey,
          showTranslated: false,
          errorMessage: null,
        }));
        return;
      }

      if (translation) {
        setState((prev) => ({
          ...prev,
          key: cacheKey,
          showTranslated: true,
          errorMessage: null,
        }));
        return;
      }

      const requestKey = cacheKey;
      setState({
        key: requestKey,
        translation: null,
        showTranslated: false,
        loading: true,
        errorMessage: null,
      });

      try {
        const result = await translateFn(postId, { targetLang });
        if (activeKeyRef.current !== requestKey) {
          return;
        }
        setState({
          key: requestKey,
          translation: result,
          showTranslated: true,
          loading: false,
          errorMessage: null,
        });
      } catch (err) {
        if (activeKeyRef.current !== requestKey) {
          return;
        }
        setState({
          key: requestKey,
          translation: null,
          showTranslated: false,
          loading: false,
          errorMessage: extractTranslationErrorMessage(err),
        });
      }
    },
    [
      cacheKey,
      canTranslate,
      isLoading,
      isShowingTranslation,
      postId,
      targetLang,
      translateFn,
      translation,
    ],
  );

  const sourceLabel = formatLanguageLabel(language);
  const targetLabel = formatLanguageLabel(targetLang);
  const buttonLabel = isLoading
    ? '翻译中…'
    : isShowingTranslation
      ? '查看原文'
      : '翻译';
  const buttonAriaLabel = isLoading
    ? '正在翻译动态内容'
    : isShowingTranslation
      ? '查看原文'
      : sourceLabel && targetLabel
        ? `将${sourceLabel}动态翻译为${targetLabel}`
        : '翻译动态内容';

  const attributionText = translation
    ? formatTranslationAttribution({
        sourceLang: translation.sourceLang,
        fallbackSourceLang: language,
        providerLabel: translation.providerLabel,
        provider: translation.provider,
      })
    : '';

  const translatedLangAttr = isShowingTranslation
    ? getTranslationTargetBcp47(translation?.targetLang ?? targetLang)
    : undefined;

  return {
    canTranslate,
    targetLang,
    isShowingTranslation,
    isLoading,
    translation,
    errorMessage,
    translatedLangAttr,
    attributionText,
    buttonLabel,
    buttonAriaLabel,
    toggleTranslation,
  };
}
