import { makeContentPreview } from './validation';

export interface ProtectedContentInput {
  content?: string | null;
  imageUrl?: string | null;
  contentWarning?: string | null;
  isSensitive?: boolean | number | null;
  maxLength?: number;
}

export interface ProtectedContentProjection {
  hasContentWarning: boolean;
  contentWarning: string;
  isSensitive: boolean;
  warningNotice: string;
  summaryText: string;
  shouldBlurMedia: boolean;
  imageUrl: string;
}

export function formatContentWarningNotice(warning: string): string {
  const trimmed = warning.trim();
  if (!trimmed) return '';
  return `内容警告：${trimmed}`;
}

export function projectProtectedContent(
  input: ProtectedContentInput,
): ProtectedContentProjection {
  const contentWarning = (input.contentWarning ?? '').trim();
  const hasContentWarning = contentWarning.length > 0;
  const isSensitive = Boolean(input.isSensitive);
  const warningNotice = hasContentWarning
    ? formatContentWarningNotice(contentWarning)
    : '';
  const summaryText = hasContentWarning
    ? warningNotice
    : makeContentPreview(input.content ?? '', input.maxLength ?? 80);
  const imageUrl = (input.imageUrl ?? '').trim();
  const shouldBlurMedia =
    Boolean(imageUrl) && (isSensitive || hasContentWarning);

  return {
    hasContentWarning,
    contentWarning,
    isSensitive,
    warningNotice,
    summaryText,
    shouldBlurMedia,
    imageUrl,
  };
}
