import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const bannerVariants = cva(
  'rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        neutral: 'border-line-subtle bg-surface-muted text-ink-secondary',
        info: 'border-info-border/50 bg-info-bg/75 text-info-fg',
        success: 'border-success-border/50 bg-success-bg/75 text-success-fg',
        warning: 'border-warning-border/50 bg-warning-bg/75 text-warning-fg',
        danger: 'border-danger-border/50 bg-danger-bg/75 text-danger-fg',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BannerProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof bannerVariants> {
  onDismiss?: () => void;
  dismissLabel?: string;
  action?: React.ReactNode;
}

export const Banner = React.forwardRef<HTMLDivElement, BannerProps>(
  (
    {
      className,
      variant,
      role,
      onDismiss,
      dismissLabel = '关闭提示',
      action,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedRole =
      role ??
      (variant === 'danger' || variant === 'warning' ? 'alert' : 'status');
    const hasControls = Boolean(onDismiss || action);

    return (
      <div
        ref={ref}
        role={resolvedRole}
        className={cn(
          bannerVariants({ variant }),
          hasControls && 'flex items-start justify-between gap-3',
          className,
        )}
        {...props}
      >
        {hasControls ? (
          <>
            <div className="min-w-0 flex-1">{children}</div>
            <div className="flex shrink-0 items-center gap-1.5">
              {action}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label={dismissLabel}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg opacity-75 transition hover:bg-black/5 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        ) : (
          children
        )}
      </div>
    );
  },
);
Banner.displayName = 'Banner';
