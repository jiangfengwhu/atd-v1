import {
  getPostSelfLabelDefinition,
  normalizePostSelfLabels,
  type PostSelfLabel,
  parsePostSelfLabelsJson,
} from '../../shared/display-preferences';
import { makeContentPreview } from './validation';

/**
 * SQL prefix buffer lengths for `makeContentPreview(..., 80)` and `makeContentPreview(..., 140)`.
 * Uses a 3x buffer after trimming leading ASCII whitespace to cover interior whitespace collapsing.
 */
export const CONTENT_PREVIEW_80_SQL_PREFIX_CHARS = 240;
export const CONTENT_PREVIEW_140_SQL_PREFIX_CHARS = 420;

const SQL_LEADING_WHITESPACE_CHARS = "' ' || CHAR(9) || CHAR(10) || CHAR(13)";

/**
 * Builds a SQLite/D1 SQL projection that trims leading ASCII whitespace (space, tab, LF, CR)
 * and reads only a bounded character prefix for content preview construction.
 */
export function buildContentPreviewSqlExpr(
  columnExpr: string,
  alias: string,
  prefixChars: number = CONTENT_PREVIEW_80_SQL_PREFIX_CHARS,
): string {
  const safePrefixChars = Math.max(1, Math.floor(prefixChars));
  return `SUBSTR(LTRIM(${columnExpr}, ${SQL_LEADING_WHITESPACE_CHARS}), 1, ${safePrefixChars}) AS ${alias}`;
}

export interface ProtectedContentInput {
  content?: string | null;
  imageUrl?: string | null;
  contentWarning?: string | null;
  selfLabels?: readonly PostSelfLabel[] | string | null;
  isSensitive?: boolean | number | null;
  maxLength?: number;
}

export interface ProtectedContentProjection {
  hasContentWarning: boolean;
  contentWarning: string;
  selfLabels: PostSelfLabel[];
  hasSelfLabels: boolean;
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

export function resolveNormalizedSelfLabels(
  selfLabels?: readonly PostSelfLabel[] | string | null,
): PostSelfLabel[] {
  if (typeof selfLabels === 'string') {
    return parsePostSelfLabelsJson(selfLabels);
  }
  return normalizePostSelfLabels(selfLabels);
}

export function formatSelfLabelsNotice(
  selfLabels?: readonly PostSelfLabel[] | string | null,
): string {
  const normalized = resolveNormalizedSelfLabels(selfLabels);
  if (normalized.length === 0) return '';
  const labelsText = normalized
    .map((label) => getPostSelfLabelDefinition(label).label)
    .join('、');
  return `内容提示：${labelsText}`;
}

export const SENSITIVE_CONTENT_NOTICE = '内容提示：敏感内容';

export interface SeoProtectedContentProjection
  extends ProtectedContentProjection {
  isProtected: boolean;
  noticeText: string;
}

export function projectSeoProtectedContent(
  input: ProtectedContentInput,
): SeoProtectedContentProjection {
  const projection = projectProtectedContent(input);
  const isProtected =
    projection.hasContentWarning ||
    projection.hasSelfLabels ||
    projection.isSensitive;
  const noticeText =
    projection.warningNotice ||
    (projection.isSensitive ? SENSITIVE_CONTENT_NOTICE : '');

  return {
    ...projection,
    isProtected,
    noticeText,
  };
}

export function projectProtectedContent(
  input: ProtectedContentInput,
): ProtectedContentProjection {
  const contentWarning = (input.contentWarning ?? '').trim();
  const hasContentWarning = contentWarning.length > 0;
  const selfLabels = resolveNormalizedSelfLabels(input.selfLabels);
  const hasSelfLabels = selfLabels.length > 0;
  const isSensitive = Boolean(input.isSensitive);
  const warningNotice = hasContentWarning
    ? formatContentWarningNotice(contentWarning)
    : hasSelfLabels
      ? formatSelfLabelsNotice(selfLabels)
      : '';
  const summaryText =
    hasContentWarning || hasSelfLabels
      ? warningNotice
      : makeContentPreview(input.content ?? '', input.maxLength ?? 80);
  const imageUrl = (input.imageUrl ?? '').trim();
  const shouldBlurMedia =
    Boolean(imageUrl) && (isSensitive || hasContentWarning || hasSelfLabels);

  return {
    hasContentWarning,
    contentWarning,
    selfLabels,
    hasSelfLabels,
    isSensitive,
    warningNotice,
    summaryText,
    shouldBlurMedia,
    imageUrl,
  };
}
