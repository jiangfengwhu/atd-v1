import {
  isValidLabelPreferenceAction,
  isValidPostSelfLabel,
  type LabelPreferenceAction,
  type LabelPreferences,
  MAX_POST_SELF_LABELS,
  type PostSelfLabel,
} from '../../shared/display-preferences';
import {
  extractHashtagsFromContent,
  isValidHashtag,
  MAX_HASHTAG_LENGTH,
  MAX_HASHTAGS_PER_POST,
} from '../../shared/hashtags';
import {
  type PostImageFocus,
  sanitizeImageFocus,
} from '../../shared/image-focus';
import {
  isProfileLinkUrlItem,
  parseProfileLinksJson,
  sanitizeProfileLinks,
} from '../../shared/profile-links';

export {
  isProfileLinkUrlItem,
  MAX_HASHTAG_LENGTH,
  type PostImageFocus,
  parseProfileLinksJson,
  sanitizeImageFocus,
  sanitizeProfileLinks,
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const UPLOAD_PATH_REGEX =
  /^\/api\/uploads\/[a-zA-Z0-9_-]{6,80}(?:\.(?:png|jpg|jpeg|webp|gif))?$/;
const STATIC_AVATAR_PATH_REGEX =
  /^\/avatars\/[a-zA-Z0-9_-]{1,80}\.(?:svg|png|webp|jpg|jpeg)$/;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB
export const MAX_POST_IMAGES = 4;
export const MAX_IMAGE_ALT_LENGTH = 1000;
export const MAX_CONTENT_WARNING_LENGTH = 100;

export type SanitizeContentWarningResult =
  { ok: true; value: string } | { ok: false; error: string };

export function sanitizeContentWarning(
  raw: unknown,
): SanitizeContentWarningResult {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: '内容警告格式无效' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > MAX_CONTENT_WARNING_LENGTH) {
    return {
      ok: false,
      error: `内容警告长度不能超过 ${MAX_CONTENT_WARNING_LENGTH} 个字符`,
    };
  }
  return { ok: true, value: trimmed };
}

export type SanitizeIsSensitiveResult =
  { ok: true; value: boolean } | { ok: false; error: string };

export function sanitizeIsSensitive(raw: unknown): SanitizeIsSensitiveResult {
  if (raw === undefined || raw === null) {
    return { ok: true, value: false };
  }
  if (typeof raw !== 'boolean') {
    return { ok: false, error: '敏感图片标记格式无效' };
  }
  return { ok: true, value: raw };
}

export type SanitizePostSelfLabelsResult =
  { ok: true; value: PostSelfLabel[] } | { ok: false; error: string };

export function sanitizePostSelfLabels(
  raw: unknown,
): SanitizePostSelfLabelsResult {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: '内容分类标签格式无效' };
  }
  if (raw.length > MAX_POST_SELF_LABELS) {
    return {
      ok: false,
      error: `内容分类标签最多选择 ${MAX_POST_SELF_LABELS} 项`,
    };
  }
  const seen = new Set<PostSelfLabel>();
  const sanitized: PostSelfLabel[] = [];
  for (const item of raw) {
    if (!isValidPostSelfLabel(item)) {
      return { ok: false, error: '包含不支持的内容分类标签' };
    }
    if (!seen.has(item)) {
      seen.add(item);
      sanitized.push(item);
    }
  }
  return { ok: true, value: sanitized };
}

export type ValidateLabelPreferencesResult =
  | { ok: true; value: Partial<Record<PostSelfLabel, LabelPreferenceAction>> }
  | { ok: false; error: string };

export function validateLabelPreferencesInput(
  raw: unknown,
): ValidateLabelPreferencesResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'labelPreferences 参数需为对象' };
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) {
    return { ok: false, error: '请至少提供一个内容分类展示偏好项' };
  }
  const out: Partial<LabelPreferences> = {};
  for (const [key, value] of entries) {
    if (!isValidPostSelfLabel(key)) {
      return { ok: false, error: `不支持的内容分类标签：${key}` };
    }
    if (!isValidLabelPreferenceAction(value)) {
      return {
        ok: false,
        error: `内容分类「${key}」的展示策略无效，仅支持 show、warn 或 hide`,
      };
    }
    out[key] = value;
  }
  return { ok: true, value: out };
}

export type SanitizeHideLinkPreviewResult =
  { ok: true; value: boolean } | { ok: false; error: string };

export function sanitizeHideLinkPreview(
  raw: unknown,
): SanitizeHideLinkPreviewResult {
  if (raw === undefined || raw === null) {
    return { ok: true, value: false };
  }
  if (typeof raw !== 'boolean') {
    return { ok: false, error: '隐藏链接预览标记格式无效' };
  }
  return { ok: true, value: raw };
}

export interface PostImageItem {
  url: string;
  alt: string;
  focus?: PostImageFocus;
}

export type SanitizePostImagesResult =
  | {
      ok: true;
      images: PostImageItem[];
      primaryImageUrl: string;
    }
  | {
      ok: false;
      error: string;
    };

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return (
    trimmed.length >= 3 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed)
  );
}

export function isValidFromEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160) return false;
  if (EMAIL_REGEX.test(trimmed)) return true;
  // Support "Display Name <email@domain.com>"
  const bracketMatch = trimmed.match(/^[^<>]{1,80}<([^<>]+)>$/);
  return Boolean(bracketMatch && EMAIL_REGEX.test(bracketMatch[1].trim()));
}

export function isValidUploadPath(url: string): boolean {
  return UPLOAD_PATH_REGEX.test(url.trim());
}

export type SanitizeDmImagesResult =
  { ok: true; images: string[] } | { ok: false; error: string };

export function sanitizeDmImages(rawImages: unknown): SanitizeDmImagesResult {
  if (rawImages === undefined || rawImages === null) {
    return { ok: true, images: [] };
  }
  if (!Array.isArray(rawImages)) {
    return { ok: false, error: '图片参数格式无效' };
  }
  if (rawImages.length > MAX_POST_IMAGES) {
    return {
      ok: false,
      error: `单条私信最多发送 ${MAX_POST_IMAGES} 张图片`,
    };
  }

  const sanitized: string[] = [];
  for (const item of rawImages) {
    if (typeof item !== 'string') {
      return { ok: false, error: '私信图片仅支持站内上传路径' };
    }
    const trimmed = item.trim();
    if (!UPLOAD_PATH_REGEX.test(trimmed)) {
      return { ok: false, error: '私信图片仅支持站内上传路径' };
    }
    sanitized.push(trimmed);
  }

  return { ok: true, images: sanitized };
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 1024) return false;
  if (UPLOAD_PATH_REGEX.test(trimmed)) return true;
  if (STATIC_AVATAR_PATH_REGEX.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizePostImages(
  rawImages: unknown,
  fallbackImageUrl?: unknown,
): SanitizePostImagesResult {
  if (rawImages !== undefined && rawImages !== null) {
    if (!Array.isArray(rawImages)) {
      return { ok: false, error: '配图参数格式无效' };
    }
    if (rawImages.length > MAX_POST_IMAGES) {
      return {
        ok: false,
        error: `单条动态最多支持 ${MAX_POST_IMAGES} 张配图`,
      };
    }

    const sanitized: PostImageItem[] = [];
    for (const item of rawImages) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, error: '配图项格式无效' };
      }
      const record = item as { url?: unknown; alt?: unknown; focus?: unknown };
      if (typeof record.url !== 'string') {
        return {
          ok: false,
          error: '图片链接仅支持站内上传路径或 http/https 地址',
        };
      }
      const url = record.url.trim();
      if (!url || !isValidImageUrl(url)) {
        return {
          ok: false,
          error: '图片链接仅支持站内上传路径或 http/https 地址',
        };
      }

      let alt = '';
      if (record.alt !== undefined && record.alt !== null) {
        if (typeof record.alt !== 'string') {
          return { ok: false, error: '图片描述（Alt）格式无效' };
        }
        alt = record.alt.trim();
        if (alt.length > MAX_IMAGE_ALT_LENGTH) {
          return {
            ok: false,
            error: `图片描述（Alt）长度不能超过 ${MAX_IMAGE_ALT_LENGTH} 个字符`,
          };
        }
      }

      const focusResult = sanitizeImageFocus(record.focus);
      if (!focusResult.ok) {
        return { ok: false, error: focusResult.error };
      }

      sanitized.push(
        focusResult.focus
          ? { url, alt, focus: focusResult.focus }
          : { url, alt },
      );
    }

    if (sanitized.length > 0) {
      return {
        ok: true,
        images: sanitized,
        primaryImageUrl: sanitized[0].url,
      };
    }

    // Empty `images: []` passed; fall through to fallbackImageUrl if non-empty
  }

  if (fallbackImageUrl !== undefined && fallbackImageUrl !== null) {
    if (typeof fallbackImageUrl !== 'string') {
      return {
        ok: false,
        error: '图片链接仅支持站内上传路径或 http/https 地址',
      };
    }
    const trimmed = fallbackImageUrl.trim();
    if (!isValidImageUrl(trimmed)) {
      return {
        ok: false,
        error: '图片链接仅支持站内上传路径或 http/https 地址',
      };
    }
    if (trimmed) {
      return {
        ok: true,
        images: [{ url: trimmed, alt: '' }],
        primaryImageUrl: trimmed,
      };
    }
  }

  return {
    ok: true,
    images: [],
    primaryImageUrl: '',
  };
}

export function mergePostTags(content: string, extraTags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of [...extractHashtagsFromContent(content), ...extraTags]) {
    const clean = tag.trim().replace(/^#+/, '').slice(0, MAX_HASHTAG_LENGTH);
    if (!clean || !isValidHashtag(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_HASHTAGS_PER_POST) break;
  }
  return out;
}

export function makeContentPreview(content: string, maxLength = 80): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}...`;
}

export function sanitizeTags(raw: unknown): string[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') return null;
    const clean = item.trim().replace(/^#+/, '').slice(0, MAX_HASHTAG_LENGTH);
    if (!clean || !isValidHashtag(clean)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= MAX_HASHTAGS_PER_POST) break;
    }
  }
  return out;
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array,
): string | null {
  if (bytes.length < 4) return null;
  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF8
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function escapeSqlLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}
