import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const switchTrackVariants = cva(
  'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      size: {
        sm: 'h-5 w-9',
        md: 'h-6 w-11',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

const switchThumbVariants = cva(
  'pointer-events-none inline-block rounded-full bg-white shadow-sm transition-transform',
  {
    variants: {
      size: {
        sm: 'h-3.5 w-3.5',
        md: 'h-[18px] w-[18px]',
      },
      checked: {
        true: '',
        false: 'translate-x-[2px]',
      },
    },
    compoundVariants: [
      {
        size: 'sm',
        checked: true,
        className: 'translate-x-[18px]',
      },
      {
        size: 'md',
        checked: true,
        className: 'translate-x-[22px]',
      },
    ],
    defaultVariants: {
      size: 'md',
      checked: false,
    },
  },
);

export interface SwitchProps
  extends Omit<
      React.ButtonHTMLAttributes<HTMLButtonElement>,
      'role' | 'aria-checked'
    >,
    VariantProps<typeof switchTrackVariants> {
  checked: boolean;
  saving?: boolean;
  'data-testid'?: string;
  onCheckedChange?: (checked: boolean) => void;
}

export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  (
    {
      checked,
      disabled,
      saving = false,
      size = 'md',
      className,
      type = 'button',
      onClick,
      onCheckedChange,
      ...props
    },
    ref,
  ) => {
    const isDisabled = Boolean(disabled || saving);

    const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
      if (isDisabled) return;
      onClick?.(event);
      if (!event.defaultPrevented) {
        onCheckedChange?.(!checked);
      }
    };

    return (
      <div className="flex shrink-0 items-center gap-2">
        {saving && (
          <Loader2
            aria-hidden="true"
            className={cn(
              'animate-spin text-ink-muted',
              size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5',
            )}
          />
        )}
        <button
          ref={ref}
          type={type}
          role="switch"
          aria-checked={checked}
          aria-busy={saving || undefined}
          data-saving={saving ? 'true' : undefined}
          disabled={isDisabled}
          onClick={handleClick}
          className={cn(
            switchTrackVariants({ size }),
            checked
              ? 'border-accent bg-accent'
              : 'border-line-strong bg-surface-muted',
            className,
          )}
          {...props}
        >
          <span
            aria-hidden="true"
            className={cn(switchThumbVariants({ size, checked }))}
          />
        </button>
      </div>
    );
  },
);
Switch.displayName = 'Switch';
