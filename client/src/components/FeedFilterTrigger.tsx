import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StructuredFilterValues {
  author: string;
  since: string;
  until: string;
  lang: string;
  has: string;
  exclude: string;
  mentions: string;
  domain: string;
}

export interface FeedFilterTriggerProps {
  variant: 'desktop' | 'mobile' | 'modal';
  open: boolean;
  activeCount: number;
  onToggle: () => void;
  className?: string;
}

export function FeedFilterTrigger({
  variant,
  open,
  activeCount,
  onToggle,
  className,
}: FeedFilterTriggerProps) {
  return (
    <button
      type="button"
      data-testid={`${variant}-filter-toggle`}
      aria-expanded={open}
      aria-controls={`${variant}-filter-panel`}
      onClick={onToggle}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-1',
        open || activeCount > 0
          ? 'border-accent/50 bg-accent-soft text-accent-text'
          : 'border-line-subtle bg-surface text-ink-secondary shadow-card hover:border-line-strong hover:text-ink-primary',
        variant === 'desktop' ? 'h-10 px-3' : 'h-9 px-3',
        className,
      )}
    >
      <SlidersHorizontal className="h-3.5 w-3.5" />
      <span>筛选</span>
      {activeCount > 0 && (
        <span
          data-testid={`${variant}-filter-badge`}
          className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-accent-foreground"
        >
          {activeCount}
        </span>
      )}
    </button>
  );
}
