import { Loader2 } from 'lucide-react';
import type * as React from 'react';

export interface ProfileCurationManagerCardProps {
  testIdPrefix: string;
  icon: React.ReactNode;
  title: string;
  count: number;
  maxCount: number;
  description: React.ReactNode;
  topSlot?: React.ReactNode;
  error: string | null;
  loading: boolean;
  loadingLabel: string;
  emptyMessage: React.ReactNode;
  emptyPaddingClassName?: string;
  children: React.ReactNode;
  footerSlot?: React.ReactNode;
}

export function ProfileCurationManagerCard({
  testIdPrefix,
  icon,
  title,
  count,
  maxCount,
  description,
  topSlot,
  error,
  loading,
  loadingLabel,
  emptyMessage,
  emptyPaddingClassName = 'py-4',
  children,
  footerSlot,
}: ProfileCurationManagerCardProps) {
  return (
    <div
      data-testid={`${testIdPrefix}-manager`}
      className="space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle/50 p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {icon}
          <span className="text-xs font-semibold text-ink-primary">
            {title}
          </span>
        </div>
        <span
          data-testid={`${testIdPrefix}-count-badge`}
          className="text-[11px] font-medium tabular-nums text-ink-muted"
        >
          {count}/{maxCount}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-ink-muted">
        {description}
      </p>

      {topSlot}

      {error && (
        <p
          data-testid={`${testIdPrefix}-error`}
          role="alert"
          className="text-xs text-danger-fg"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-4 text-xs text-ink-muted">
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-accent" />
          {loadingLabel}
        </div>
      ) : count === 0 ? (
        <div
          data-testid={`${testIdPrefix}-empty`}
          className={`rounded-xl border border-dashed border-line-strong bg-surface/60 px-3 ${emptyPaddingClassName} text-center text-xs text-ink-muted`}
        >
          {emptyMessage}
        </div>
      ) : (
        <ul data-testid={`${testIdPrefix}-manage-list`} className="space-y-1.5">
          {children}
        </ul>
      )}

      {footerSlot}
    </div>
  );
}
