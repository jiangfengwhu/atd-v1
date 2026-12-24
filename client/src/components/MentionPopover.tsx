import { AtSign, Loader2 } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import type { MentionCandidateItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export type MentionPopoverPlacement = 'bottom' | 'top';

export interface UseMentionPopoverPlacementOptions {
  anchorRef: React.RefObject<HTMLElement | null>;
  isOpen: boolean;
  candidates: MentionCandidateItem[];
  activeIndex: number;
  idPrefix?: string;
}

export interface UseMentionPopoverPlacementResult {
  popoverRef: React.MutableRefObject<HTMLDivElement | null>;
  placement: MentionPopoverPlacement;
  listboxId: string;
  getOptionId: (candidateId: string) => string;
  activeDescendantId: string | undefined;
}

export function useMentionPopoverPlacement({
  anchorRef,
  isOpen,
  candidates,
  activeIndex,
  idPrefix,
}: UseMentionPopoverPlacementOptions): UseMentionPopoverPlacementResult {
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const placementRafRef = React.useRef<number | null>(null);
  const generatedId = React.useId();
  const listboxId = `${idPrefix ?? generatedId}-mention-listbox`;
  const [placement, setPlacement] =
    React.useState<MentionPopoverPlacement>('bottom');

  const updatePopoverPlacement = React.useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.max(
      popoverRef.current?.offsetHeight ?? 0,
      240,
    );
    const gap = 12;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const nextPlacement: MentionPopoverPlacement =
      spaceBelow < estimatedHeight + gap && spaceAbove > spaceBelow
        ? 'top'
        : 'bottom';
    setPlacement((prev) => (prev === nextPlacement ? prev : nextPlacement));
  }, [anchorRef]);

  React.useLayoutEffect(() => {
    if (!isOpen) {
      setPlacement('bottom');
      return;
    }
    void candidates.length;
    updatePopoverPlacement();
  }, [isOpen, candidates.length, updatePopoverPlacement]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleViewportChange = () => {
      if (placementRafRef.current !== null) return;
      placementRafRef.current = window.requestAnimationFrame(() => {
        placementRafRef.current = null;
        updatePopoverPlacement();
      });
    };

    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      if (placementRafRef.current !== null) {
        window.cancelAnimationFrame(placementRafRef.current);
        placementRafRef.current = null;
      }
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen, updatePopoverPlacement]);

  const getOptionId = React.useCallback(
    (candidateId: string) => `${listboxId}-option-${candidateId}`,
    [listboxId],
  );

  const activeCandidate =
    isOpen && candidates.length > 0
      ? (candidates[activeIndex] ?? candidates[0])
      : null;
  const activeDescendantId = activeCandidate
    ? getOptionId(activeCandidate.id)
    : undefined;

  return {
    popoverRef,
    placement,
    listboxId,
    getOptionId,
    activeDescendantId,
  };
}

export interface MentionPopoverProps {
  open: boolean;
  popoverRef: React.Ref<HTMLDivElement>;
  listboxId: string;
  placement: MentionPopoverPlacement;
  candidates: MentionCandidateItem[];
  loading: boolean;
  activeIndex: number;
  getOptionId: (candidateId: string) => string;
  onActiveIndexChange: (index: number) => void;
  onSelect: (candidate: MentionCandidateItem) => void;
  className?: string;
  emptyText?: string;
}

export function MentionPopover({
  open,
  popoverRef,
  listboxId,
  placement,
  candidates,
  loading,
  activeIndex,
  getOptionId,
  onActiveIndexChange,
  onSelect,
  className,
  emptyText = '未找到匹配用户，可直接发送保留文本',
}: MentionPopoverProps) {
  if (!open) return null;

  return (
    <div
      ref={popoverRef}
      id={listboxId}
      role="listbox"
      aria-label="提及用户列表"
      data-testid="mention-popover"
      data-placement={placement}
      className={cn(
        'absolute left-0 z-30 w-full max-w-[300px] overflow-hidden rounded-2xl border border-line-subtle bg-surface-elevated shadow-xl',
        placement === 'top'
          ? cn(className, 'bottom-full top-auto mb-2 mt-0')
          : cn('top-full mt-2', className),
      )}
    >
      <div className="max-h-56 overflow-y-auto p-1.5">
        {loading && candidates.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-ink-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            <span>正在匹配用户...</span>
          </div>
        ) : candidates.length === 0 ? (
          <div className="px-3 py-2.5 text-xs text-ink-muted">{emptyText}</div>
        ) : (
          <div className="space-y-0.5">
            {candidates.map((candidate, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={candidate.id}
                  id={getOptionId(candidate.id)}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-testid={`mention-option-${candidate.id}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => onActiveIndexChange(idx)}
                  onClick={() => onSelect(candidate)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                    isActive
                      ? 'bg-accent-soft text-ink-primary'
                      : candidate.isOfficial
                        ? 'bg-accent-soft/50 text-ink-primary hover:bg-accent-soft'
                        : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                  )}
                >
                  <AvatarBadge
                    nickname={candidate.nickname}
                    seed={candidate.avatarSeed}
                    avatarUrl={candidate.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-ink-primary">
                        {candidate.nickname}
                      </span>
                      {candidate.isOfficial && (
                        <OfficialBadge label={candidate.officialBadge} />
                      )}
                    </div>
                    <p className="truncate text-[11px] text-ink-muted">
                      {candidate.bio ||
                        `@${candidate.handle || candidate.nickname}`}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-line-subtle bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <AtSign className="h-3 w-3 text-accent-text" />
          ↑↓ 选择 · Enter 插入
        </span>
        <span>ESC 关闭</span>
      </div>
    </div>
  );
}
