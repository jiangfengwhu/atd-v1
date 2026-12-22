import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
  {
    variants: {
      variant: {
        neutral: 'border-line-subtle bg-surface-muted text-ink-secondary',
        info: 'border-info-border/40 bg-info-bg/75 text-info-fg',
        success: 'border-success-border/40 bg-success-bg/75 text-success-fg',
        warning: 'border-warning-border/40 bg-warning-bg/75 text-warning-fg',
        danger: 'border-danger-border/40 bg-danger-bg/75 text-danger-fg',
        mention: 'border-mention-border/40 bg-mention-bg/75 text-mention-fg',
        accent: 'border-transparent bg-accent text-accent-foreground',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, ...props }, ref) => (
    <span
      ref={ref}
      className={cn(badgeVariants({ variant, className }))}
      {...props}
    />
  ),
);
Badge.displayName = 'Badge';
