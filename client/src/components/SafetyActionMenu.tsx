import { Ban, Flag, MoreHorizontal, Volume2, VolumeX } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SafetyActionMenuProps {
  ariaLabel?: string;
  triggerTestId?: string;
  triggerClassName?: string;
  align?: 'left' | 'right';
  isMuted?: boolean;
  isBlocked?: boolean;
  hideBlock?: boolean;
  reportLabel?: string;
  onMute?: () => void;
  onUnmute?: () => void;
  onBlock?: () => void;
  onUnblock?: () => void;
  onReport?: () => void;
}

export function SafetyActionMenu({
  ariaLabel = '更多操作',
  triggerTestId,
  triggerClassName,
  align = 'right',
  isMuted = false,
  isBlocked = false,
  hideBlock = false,
  reportLabel = '举报',
  onMute,
  onUnmute,
  onBlock,
  onUnblock,
  onReport,
}: SafetyActionMenuProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const hasMuteAction = isMuted ? Boolean(onUnmute) : Boolean(onMute);
  const hasBlockAction =
    !hideBlock && (isBlocked ? Boolean(onUnblock) : Boolean(onBlock));
  const hasAnyAction = hasMuteAction || hasBlockAction || Boolean(onReport);

  if (!hasAnyAction) return null;

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        data-testid={triggerTestId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          'relative z-[1] inline-flex items-center justify-center rounded-full p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary',
          triggerClassName,
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className={cn(
            'absolute top-full z-40 mt-1.5 w-44 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {hasMuteAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={isMuted ? 'safety-menu-unmute' : 'safety-menu-mute'}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isMuted) {
                  onUnmute?.();
                } else {
                  onMute?.();
                }
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              {isMuted ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  <span>取消屏蔽</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 shrink-0 text-warning-fg" />
                  <span>屏蔽作者</span>
                </>
              )}
            </button>
          )}

          {hasBlockAction && (
            <button
              type="button"
              role="menuitem"
              data-testid={
                isBlocked ? 'safety-menu-unblock' : 'safety-menu-block'
              }
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                if (isBlocked) {
                  onUnblock?.();
                } else {
                  onBlock?.();
                }
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
                isBlocked
                  ? 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
                  : 'text-danger-fg hover:bg-danger-bg',
              )}
            >
              <Ban className="h-3.5 w-3.5 shrink-0" />
              <span>{isBlocked ? '解除拉黑' : '拉黑作者'}</span>
            </button>
          )}

          {onReport && (
            <button
              type="button"
              role="menuitem"
              data-testid="safety-menu-report"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onReport();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" />
              <span>{reportLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
