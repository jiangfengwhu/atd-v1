import { AlertTriangle, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ProtectedSummaryTextProps {
  text?: string | null;
  contentWarning?: string | null;
  prefix?: string;
  fallback?: string;
  variant?: 'inline' | 'box';
  className?: string;
  testId?: string;
}

export function ProtectedSummaryText({
  text,
  contentWarning,
  prefix = '',
  fallback = '',
  variant = 'inline',
  className,
  testId,
}: ProtectedSummaryTextProps) {
  const warning = (contentWarning ?? '').trim();

  if (warning) {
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
            <span className="font-semibold text-warning-fg">内容警告：</span>
            <span>{warning}</span>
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
            <span className="font-semibold">内容警告：</span>
            <span className="text-ink-primary">{warning}</span>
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

export interface ProtectedThumbnailProps {
  src: string;
  alt: string;
  isSensitive?: boolean;
  hasContentWarning?: boolean;
  className?: string;
  testId?: string;
}

export function ProtectedThumbnail({
  src,
  alt,
  isSensitive = false,
  hasContentWarning = false,
  className,
  testId,
}: ProtectedThumbnailProps) {
  const shouldBlur = Boolean(isSensitive || hasContentWarning);
  const safeAlt = shouldBlur
    ? isSensitive
      ? '敏感内容配图（已模糊）'
      : '内容警告配图（已模糊）'
    : alt;

  return (
    <div
      data-testid={
        testId ??
        (shouldBlur ? 'protected-thumbnail-blur' : 'protected-thumbnail')
      }
      data-sensitive-blurred={shouldBlur ? 'true' : 'false'}
      className={cn(
        'relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line-subtle bg-surface-muted',
        className,
      )}
    >
      <img
        src={src}
        alt={safeAlt}
        className={cn(
          'h-full w-full object-cover',
          shouldBlur && 'scale-110 blur-md',
        )}
      />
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
