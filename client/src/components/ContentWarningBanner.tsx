import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ContentWarningBannerProps {
  warning: string;
  expanded: boolean;
  onToggle: () => void;
  label?: string;
  bannerTestId?: string;
  textTestId?: string;
  toggleTestId?: string;
  className?: string;
}

export function ContentWarningBanner({
  warning,
  expanded,
  onToggle,
  label = '内容警告：',
  bannerTestId = 'content-warning-banner',
  textTestId = 'content-warning-text',
  toggleTestId = 'content-warning-toggle',
  className,
}: ContentWarningBannerProps) {
  return (
    <div
      data-testid={bannerTestId}
      className={cn(
        'relative z-[1] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-3 py-2.5 text-xs',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-warning-fg"
        />
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-warning-fg">{label}</span>
          <span
            data-testid={textTestId}
            className="break-words text-ink-primary"
          >
            {warning}
          </span>
        </div>
      </div>

      <button
        type="button"
        data-testid={toggleTestId}
        aria-expanded={expanded}
        aria-label={expanded ? '隐藏内容' : '显示内容'}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation();
          }
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-primary shadow-sm transition-colors hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-accent"
      >
        {expanded ? (
          <>
            <EyeOff className="h-3 w-3 text-ink-secondary" />
            <span>隐藏内容</span>
          </>
        ) : (
          <>
            <Eye className="h-3 w-3 text-warning-fg" />
            <span>显示内容</span>
          </>
        )}
      </button>
    </div>
  );
}
