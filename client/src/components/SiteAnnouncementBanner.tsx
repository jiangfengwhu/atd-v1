import {
  SITE_ANNOUNCEMENT_TONE_LABELS,
  type SiteAnnouncementTone,
} from '@shared/site-announcements';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Megaphone,
  X,
} from 'lucide-react';
import * as React from 'react';
import type { SiteAnnouncementItem } from '@/lib/announcementsApi';
import { normalizeAnnouncementPlainText } from '@/lib/siteAnnouncementStorage';
import { cn } from '@/lib/utils';

export interface SiteAnnouncementBannerProps {
  announcements: readonly SiteAnnouncementItem[];
  onDismiss?: (id: string) => void;
  dismissingId?: string | null;
  previewMode?: boolean;
  className?: string;
}

const TONE_CONTAINER_CLASSES: Record<SiteAnnouncementTone, string> = {
  info: 'border-info-border/60 bg-info-bg/75 text-info-fg',
  warning: 'border-warning-border/60 bg-warning-bg/75 text-warning-fg',
  success: 'border-success-border/60 bg-success-bg/75 text-success-fg',
  danger: 'border-danger-border/60 bg-danger-bg/75 text-danger-fg',
};

const TONE_BADGE_CLASSES: Record<SiteAnnouncementTone, string> = {
  info: 'bg-info-fg/10 text-info-fg ring-info-border/50',
  warning: 'bg-warning-fg/10 text-warning-fg ring-warning-border/50',
  success: 'bg-success-fg/10 text-success-fg ring-success-border/50',
  danger: 'bg-danger-fg/10 text-danger-fg ring-danger-border/50',
};

function getToneIcon(tone: SiteAnnouncementTone) {
  switch (tone) {
    case 'warning':
    case 'danger':
      return AlertTriangle;
    case 'success':
      return CheckCircle2;
    default:
      return Info;
  }
}

export function SiteAnnouncementBanner({
  announcements,
  onDismiss,
  dismissingId = null,
  previewMode = false,
  className,
}: SiteAnnouncementBannerProps) {
  const [activeIndex, setActiveIndex] = React.useState(0);

  const count = announcements.length;
  const safeIndex = count > 0 ? Math.min(activeIndex, count - 1) : 0;

  React.useEffect(() => {
    if (count > 0 && activeIndex >= count) {
      setActiveIndex(count - 1);
    }
  }, [activeIndex, count]);

  if (count === 0) {
    return null;
  }

  const current = announcements[safeIndex];
  if (!current) {
    return null;
  }

  const ToneIcon = getToneIcon(current.tone);
  const toneLabel = SITE_ANNOUNCEMENT_TONE_LABELS[current.tone] ?? '通知';
  const safeTitle = current.title.trim();
  const safeContent = normalizeAnnouncementPlainText(current.content);
  const isDismissing = Boolean(dismissingId && dismissingId === current.id);
  const role =
    current.tone === 'danger' || current.tone === 'warning'
      ? 'alert'
      : 'status';

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % count);
  };

  return (
    <section
      role={role}
      aria-label={safeTitle ? `全站公告：${safeTitle}` : '全站公告'}
      data-testid="site-announcement-banner"
      data-announcement-id={current.id}
      data-announcement-tone={current.tone}
      className={cn(
        'mb-3 rounded-2xl border px-4 py-3 shadow-card transition-colors',
        TONE_CONTAINER_CLASSES[current.tone],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                TONE_BADGE_CLASSES[current.tone],
              )}
            >
              <Megaphone className="h-3 w-3" aria-hidden="true" />
              全站公告
            </span>
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
                TONE_BADGE_CLASSES[current.tone],
              )}
            >
              <ToneIcon className="h-3 w-3" aria-hidden="true" />
              {toneLabel}
            </span>
            {safeTitle && (
              <h2
                data-testid="site-announcement-title"
                className="min-w-0 break-words text-sm font-bold leading-snug"
              >
                {safeTitle}
              </h2>
            )}
          </div>

          <p
            data-testid="site-announcement-content"
            className="whitespace-pre-wrap break-words text-[13px] leading-relaxed opacity-95"
          >
            {safeContent}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
          {count > 1 && (
            <div
              data-testid="site-announcement-pager"
              className="inline-flex items-center gap-0.5 rounded-full bg-black/5 px-1 py-0.5 text-[11px] font-semibold tabular-nums dark:bg-white/10"
            >
              <button
                type="button"
                onClick={handlePrev}
                aria-label="上一条公告"
                data-testid="site-announcement-prev"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:bg-white/15"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span
                data-testid="site-announcement-counter"
                className="px-1 text-[11px]"
              >
                {safeIndex + 1} / {count}
              </span>
              <button
                type="button"
                onClick={handleNext}
                aria-label="下一条公告"
                data-testid="site-announcement-next"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:bg-white/15"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {!previewMode && onDismiss && (
            <button
              type="button"
              disabled={isDismissing}
              onClick={() => onDismiss(current.id)}
              aria-label="已知晓并关闭此公告"
              data-testid="site-announcement-dismiss"
              className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2.5 py-1 text-xs font-semibold transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 dark:bg-white/10 dark:hover:bg-white/15"
            >
              <span>已知晓</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
