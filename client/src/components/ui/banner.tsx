import { cva, type VariantProps } from 'class-variance-authority';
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
    VariantProps<typeof bannerVariants> {}

export const Banner = React.forwardRef<HTMLDivElement, BannerProps>(
  ({ className, variant, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(bannerVariants({ variant, className }))}
      {...props}
    />
  ),
);
Banner.displayName = 'Banner';
