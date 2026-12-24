export interface LanguageOption {
  code: PostLanguageCode;
  label: string;
  nativeLabel: string;
  shortLabel: string;
}

export interface SeoLanguageMetadata {
  code: PostLanguageCode;
  bcp47: string;
  ogLocale: string;
}

export const DEFAULT_SEO_HTML_LANG = 'zh-CN';
export const DEFAULT_SEO_OG_LOCALE = 'zh_CN';

export const SUPPORTED_LANGUAGES = [
  { code: 'zh', label: '中文', nativeLabel: '中文', shortLabel: '中文' },
  { code: 'en', label: '英语', nativeLabel: 'English', shortLabel: 'EN' },
  { code: 'ja', label: '日语', nativeLabel: '日本語', shortLabel: 'JA' },
  { code: 'ko', label: '韩语', nativeLabel: '한국어', shortLabel: 'KO' },
  { code: 'fr', label: '法语', nativeLabel: 'Français', shortLabel: 'FR' },
  { code: 'de', label: '德语', nativeLabel: 'Deutsch', shortLabel: 'DE' },
  { code: 'es', label: '西班牙语', nativeLabel: 'Español', shortLabel: 'ES' },
  { code: 'ru', label: '俄语', nativeLabel: 'Русский', shortLabel: 'RU' },
  { code: 'pt', label: '葡萄牙语', nativeLabel: 'Português', shortLabel: 'PT' },
  { code: 'it', label: '意大利语', nativeLabel: 'Italiano', shortLabel: 'IT' },
  { code: 'ar', label: '阿拉伯语', nativeLabel: 'العربية', shortLabel: 'AR' },
  { code: 'vi', label: '越南语', nativeLabel: 'Tiếng Việt', shortLabel: 'VI' },
] as const;

export type PostLanguageCode = (typeof SUPPORTED_LANGUAGES)[number]['code'];

export const SEO_LANGUAGE_METADATA: Record<
  PostLanguageCode,
  SeoLanguageMetadata
> = {
  zh: { code: 'zh', bcp47: 'zh-CN', ogLocale: 'zh_CN' },
  en: { code: 'en', bcp47: 'en', ogLocale: 'en_US' },
  ja: { code: 'ja', bcp47: 'ja', ogLocale: 'ja_JP' },
  ko: { code: 'ko', bcp47: 'ko', ogLocale: 'ko_KR' },
  fr: { code: 'fr', bcp47: 'fr', ogLocale: 'fr_FR' },
  de: { code: 'de', bcp47: 'de', ogLocale: 'de_DE' },
  es: { code: 'es', bcp47: 'es', ogLocale: 'es_ES' },
  ru: { code: 'ru', bcp47: 'ru', ogLocale: 'ru_RU' },
  pt: { code: 'pt', bcp47: 'pt', ogLocale: 'pt_BR' },
  it: { code: 'it', bcp47: 'it', ogLocale: 'it_IT' },
  ar: { code: 'ar', bcp47: 'ar', ogLocale: 'ar_AR' },
  vi: { code: 'vi', bcp47: 'vi', ogLocale: 'vi_VN' },
};

const LANGUAGE_BY_CODE = new Map<string, LanguageOption>(
  SUPPORTED_LANGUAGES.map((item) => [item.code, item]),
);

export const SUPPORTED_LANGUAGE_CODES: readonly PostLanguageCode[] =
  SUPPORTED_LANGUAGES.map((item) => item.code);

const BCP47_LANG_REGEX = /^([a-z]{2})(?:[-_][a-z0-9]{2,8})*$/;

export function normalizeLanguageCode(raw: unknown): PostLanguageCode | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (LANGUAGE_BY_CODE.has(cleaned)) {
    return cleaned as PostLanguageCode;
  }
  const match = BCP47_LANG_REGEX.exec(cleaned);
  if (!match) return null;
  const base = match[1];
  return LANGUAGE_BY_CODE.has(base) ? (base as PostLanguageCode) : null;
}

export function isSupportedLanguageCode(
  value: unknown,
): value is PostLanguageCode {
  return normalizeLanguageCode(value) !== null;
}

export function getLanguageOption(
  code: string | null | undefined,
): LanguageOption | null {
  const normalized = normalizeLanguageCode(code);
  return normalized ? (LANGUAGE_BY_CODE.get(normalized) ?? null) : null;
}

export function getSeoLanguageMetadata(
  code: string | null | undefined,
): SeoLanguageMetadata | null {
  const normalized = normalizeLanguageCode(code);
  return normalized ? SEO_LANGUAGE_METADATA[normalized] : null;
}

export function formatLanguageLabel(code: string | null | undefined): string {
  const option = getLanguageOption(code);
  return option ? option.label : '';
}

export function formatLanguageShortLabel(
  code: string | null | undefined,
): string {
  const option = getLanguageOption(code);
  return option ? option.shortLabel : '';
}

export function sanitizePostLanguage(
  raw: unknown,
): { ok: true; value: PostLanguageCode | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '语言参数格式无效，请提供受支持的语言代码' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  const normalized = normalizeLanguageCode(trimmed);
  if (!normalized) {
    return {
      ok: false,
      error: `不支持的语言代码「${trimmed}」，请使用受支持的语言代码（如 zh、en、ja、ko）`,
    };
  }
  return { ok: true, value: normalized };
}

export function sanitizePreferredLanguages(
  raw: unknown,
): { ok: true; value: PostLanguageCode[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: '偏好语言列表须为语言代码数组' };
  }
  if (raw.length > SUPPORTED_LANGUAGES.length) {
    return {
      ok: false,
      error: `偏好语言数量不能超过 ${SUPPORTED_LANGUAGES.length} 项`,
    };
  }
  const result: PostLanguageCode[] = [];
  const seen = new Set<PostLanguageCode>();
  for (const item of raw) {
    if (typeof item !== 'string') {
      return { ok: false, error: '偏好语言列表中包含无效的语言代码' };
    }
    const trimmed = item.trim();
    const normalized = normalizeLanguageCode(trimmed);
    if (!normalized) {
      return {
        ok: false,
        error: `偏好语言包含不支持的语言代码「${trimmed || String(item)}」，请使用如 zh、en、ja、ko 等代码`,
      };
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return { ok: true, value: result };
}

export function parsePreferredLanguagesJson(raw: unknown): PostLanguageCode[] {
  if (Array.isArray(raw)) {
    const out: PostLanguageCode[] = [];
    const seen = new Set<PostLanguageCode>();
    for (const item of raw) {
      const normalized = normalizeLanguageCode(item);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
    }
    return out;
  }
  if (typeof raw !== 'string' || !raw.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsePreferredLanguagesJson(parsed) : [];
  } catch {
    return [];
  }
}
