import {
  formatPostSelfLabelsText,
  getPostSelfLabelDefinition,
  type LabelPreferenceAction,
  type MediaDisplayMode,
  normalizeMediaDisplayMode,
  type PostSelfLabel,
  resolvePostLabelDisplay,
  shouldBlurMediaWithSelfLabels,
} from '@shared/display-preferences';
import { AlertTriangle, EyeOff, ImageOff } from 'lucide-react';
import * as React from 'react';
import { useDisplayPreferences } from '@/lib/displayPreferences';
import { cn } from '@/lib/utils';

export interface ProtectedSummaryTextProps {
  text?: string | null;
  contentWarning?: string | null;
  selfLabels?: readonly PostSelfLabel[] | null;
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null;
  prefix?: string;
  fallback?: string;
  variant?: 'inline' | 'box';
  className?: string;
  testId?: string;
}

export function ProtectedSummaryText({
  text,
  contentWarning,
  selfLabels,
  labelPreferences,
  prefix = '',
  fallback = '',
  variant = 'inline',
  className,
  testId,
}: ProtectedSummaryTextProps) {
  const displayPrefs = useDisplayPreferences();
  const effectiveLabelPreferences =
    labelPreferences ?? displayPrefs.labelPreferences;
  const warning = (contentWarning ?? '').trim();
  const labelDisplay = resolvePostLabelDisplay(
    selfLabels,
    effectiveLabelPreferences,
  );

  if (labelDisplay.action === 'hide') {
    const hiddenLabelsText =
      formatPostSelfLabelsText(labelDisplay.hiddenLabels) || '敏感标签';
    if (variant === 'box') {
      return (
        <div
          data-testid={testId ?? 'protected-summary-label-hidden'}
          data-hidden-labels={labelDisplay.hiddenLabels.join(',')}
          className={cn(
            'flex items-start gap-1.5 rounded-xl border border-line-subtle bg-surface-muted/70 px-3 py-1.5 text-xs text-ink-muted',
            className,
          )}
        >
          <EyeOff aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="min-w-0 flex-1 line-clamp-2">
            {prefix && (
              <span className="font-medium text-ink-secondary">{prefix}</span>
            )}
            <span>已按标签偏好隐藏（{hiddenLabelsText}）</span>
          </p>
        </div>
      );
    }

    return (
      <span
        data-testid={testId ?? 'protected-summary-label-hidden'}
        data-hidden-labels={labelDisplay.hiddenLabels.join(',')}
        className={cn(
          'inline-flex max-w-full min-w-0 items-center gap-1',
          className,
        )}
      >
        {prefix && <span className="shrink-0">{prefix}</span>}
        <span className="inline-flex min-w-0 items-center gap-1 rounded-md border border-line-subtle bg-surface-muted/70 px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
          <EyeOff aria-hidden="true" className="h-3 w-3 shrink-0" />
          <span className="truncate">已按偏好隐藏：{hiddenLabelsText}</span>
        </span>
      </span>
    );
  }

  const warnedLabelsText =
    labelDisplay.action === 'warn'
      ? labelDisplay.warnedLabels
          .map((label) => getPostSelfLabelDefinition(label).label)
          .join('、')
      : '';
  const noticeTitle = warning ? '内容警告：' : '内容提示：';
  const noticeBody = warning || warnedLabelsText;

  if (noticeBody) {
    if (variant === 'box') {
      return (
        <div
          data-testid={testId ?? 'protected-summary-cw'}
          className={cn(
            'flex items-start gap-1.5 rounded-xl border border-warning-border bg-warning-bg px-3 py-1.5 text-xs',
            className,
          )}
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-fg"
          />
          <p className="min-w-0 flex-1 line-clamp-2 text-ink-primary">
            {prefix && (
              <span className="font-medium text-ink-secondary">{prefix}</span>
            )}
            <span className="font-semibold text-warning-fg">{noticeTitle}</span>
            <span>{noticeBody}</span>
          </p>
        </div>
      );
    }

    return (
      <span
        data-testid={testId ?? 'protected-summary-cw'}
        className={cn(
          'inline-flex max-w-full min-w-0 items-center gap-1',
          className,
        )}
      >
        {prefix && <span className="shrink-0">{prefix}</span>}
        <span className="inline-flex min-w-0 items-center gap-1 rounded-md border border-warning-border bg-warning-bg px-1.5 py-0.5 text-[11px] font-medium text-warning-fg">
          <AlertTriangle
            aria-hidden="true"
            className="h-3 w-3 shrink-0 text-warning-fg"
          />
          <span className="truncate">
            <span className="font-semibold">{noticeTitle}</span>
            <span className="text-ink-primary">{noticeBody}</span>
          </span>
        </span>
      </span>
    );
  }

  const displayText = text || fallback;
  if (!displayText && !prefix) return null;

  if (variant === 'box') {
    return (
      <p
        data-testid={testId}
        className={cn(
          'line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/60 px-3 py-1.5 text-sm text-ink-secondary',
          className,
        )}
      >
        {prefix}
        {displayText}
      </p>
    );
  }

  return (
    <span data-testid={testId} className={className}>
      {prefix}
      {displayText}
    </span>
  );
}

export interface ProtectedThumbnailViewState {
  shouldBlur: boolean;
  hasError: boolean;
  safeAlt: string;
  fallbackAriaLabel: string;
}

export function getProtectedThumbnailViewState(params: {
  src: string;
  alt: string;
  isSensitive?: boolean;
  hasContentWarning?: boolean;
  selfLabels?: readonly PostSelfLabel[] | null;
  mediaDisplayMode?: MediaDisplayMode;
  alwaysExpandCw?: boolean;
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null;
  failedSrc: string | null;
}): ProtectedThumbnailViewState {
  const mode = normalizeMediaDisplayMode(params.mediaDisplayMode);
  const alwaysExpandCw = Boolean(params.alwaysExpandCw);
  const labelDisplay = resolvePostLabelDisplay(
    params.selfLabels,
    params.labelPreferences,
  );
  const blurredByLabel =
    labelDisplay.action === 'warn' || labelDisplay.action === 'hide';
  const blurredByMedia = shouldBlurMediaWithSelfLabels({
    isSensitive: Boolean(params.isSensitive),
    selfLabels: params.selfLabels,
    mediaDisplayMode: mode,
    labelPreferences: params.labelPreferences,
  });
  const blurredByCw = Boolean(params.hasContentWarning) && !alwaysExpandCw;
  const shouldBlur = blurredByMedia || blurredByCw || blurredByLabel;
  const trimmedSrc = params.src.trim();
  const hasError = !trimmedSrc || params.failedSrc === params.src;
  const safeAlt = shouldBlur
    ? params.isSensitive
      ? '敏感内容配图（已模糊）'
      : blurredByCw
        ? '内容警告配图（已模糊）'
        : blurredByLabel
          ? '内容标签配图（已模糊）'
          : '已按偏好隐藏的配图（已模糊）'
    : params.alt;
  const fallbackAriaLabel = shouldBlur
    ? params.isSensitive
      ? '敏感内容配图（加载失败）'
      : blurredByCw
        ? '内容警告配图（加载失败）'
        : blurredByLabel
          ? '内容标签配图（加载失败）'
          : '已按偏好隐藏的配图（加载失败）'
    : params.alt.trim()
      ? `${params.alt.trim()}（图片加载失败）`
      : '图片加载失败';

  return {
    shouldBlur,
    hasError,
    safeAlt,
    fallbackAriaLabel,
  };
}

export interface ProtectedThumbnailProps {
  src: string;
  alt: string;
  isSensitive?: boolean;
  hasContentWarning?: boolean;
  selfLabels?: readonly PostSelfLabel[] | null;
  mediaDisplayMode?: MediaDisplayMode;
  alwaysExpandCw?: boolean;
  labelPreferences?: Partial<
    Record<PostSelfLabel, LabelPreferenceAction>
  > | null;
  className?: string;
  testId?: string;
}

export function ProtectedThumbnail({
  src,
  alt,
  isSensitive = false,
  hasContentWarning = false,
  selfLabels,
  mediaDisplayMode,
  alwaysExpandCw,
  labelPreferences,
  className,
  testId,
}: ProtectedThumbnailProps) {
  const displayPrefs = useDisplayPreferences();
  const effectiveMediaDisplayMode =
    mediaDisplayMode ?? displayPrefs.mediaDisplayMode;
  const effectiveAlwaysExpandCw = alwaysExpandCw ?? displayPrefs.alwaysExpandCw;
  const effectiveLabelPreferences =
    labelPreferences ?? displayPrefs.labelPreferences;
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);

  React.useEffect(() => {
    setFailedSrc((prev) => (prev === src ? prev : null));
  }, [src]);

  const { shouldBlur, hasError, safeAlt, fallbackAriaLabel } =
    getProtectedThumbnailViewState({
      src,
      alt,
      isSensitive,
      hasContentWarning,
      selfLabels,
      mediaDisplayMode: effectiveMediaDisplayMode,
      alwaysExpandCw: effectiveAlwaysExpandCw,
      labelPreferences: effectiveLabelPreferences,
      failedSrc,
    });

  return (
    <div
      data-testid={
        testId ??
        (shouldBlur ? 'protected-thumbnail-blur' : 'protected-thumbnail')
      }
      data-sensitive-blurred={shouldBlur ? 'true' : 'false'}
      data-image-error={hasError ? 'true' : 'false'}
      className={cn(
        'relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line-subtle bg-surface-muted',
        className,
      )}
    >
      {hasError ? (
        <div
          role="img"
          aria-label={fallbackAriaLabel}
          data-testid="protected-thumbnail-fallback"
          className="flex h-full w-full items-center justify-center bg-surface-subtle text-ink-muted"
        >
          {!shouldBlur && (
            <ImageOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </div>
      ) : (
        <img
          src={src}
          alt={safeAlt}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className={cn(
            'h-full w-full object-cover',
            shouldBlur && 'scale-110 blur-md',
          )}
        />
      )}
      {shouldBlur && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35"
        >
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white shadow-sm">
            <EyeOff className="h-3.5 w-3.5" />
          </span>
        </div>
      )}
    </div>
  );
}
