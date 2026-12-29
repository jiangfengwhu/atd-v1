import { Bot } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BotBadgeProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const CONTAINER_SIZE_CLASSES: Record<
  NonNullable<BotBadgeProps['size']>,
  string
> = {
  sm: 'gap-0.5 px-1.5 py-0.5 text-[10px]',
  md: 'gap-1 px-2 py-0.5 text-xs',
  lg: 'gap-1 px-2.5 py-0.5 text-xs',
};

const ICON_SIZE_CLASSES: Record<NonNullable<BotBadgeProps['size']>, string> = {
  sm: 'h-2.5 w-2.5',
  md: 'h-3 w-3',
  lg: 'h-3.5 w-3.5',
};

export function BotBadge({
  label = '机器人',
  size = 'sm',
  className,
}: BotBadgeProps) {
  const accessibleLabel = `自动化账号（${label}）`;
  return (
    <span
      data-testid="bot-badge"
      role="img"
      aria-label={accessibleLabel}
      title={accessibleLabel}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-line-strong/80 bg-surface-muted font-semibold leading-none text-ink-secondary align-middle',
        CONTAINER_SIZE_CLASSES[size],
        className,
      )}
    >
      <Bot
        className={cn('shrink-0', ICON_SIZE_CLASSES[size])}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
