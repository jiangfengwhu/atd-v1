import { Hash, Loader2 } from 'lucide-react';
import * as React from 'react';
import type { HashtagCandidateItem } from '@/lib/hashtags';
import { cn } from '@/lib/utils';

export type HashtagPopoverPlacement = 'bottom' | 'top';

export interface UseHashtagPopoverPlacementOptions {
  anchorRef: React.RefObject<HTMLElement | null>;
  isOpen: boolean;
  candidates: HashtagCandidateItem[];
  activeIndex: number;
  idPrefix?: string;
}

export interface UseHashtagPopoverPlacementResult {
  popoverRef: React.MutableRefObject<HTMLDivElement | null>;
  placement: HashtagPopoverPlacement;
  listboxId: string;
  getOptionId: (tag: string) => string;
  activeDescendantId: string | undefined;
}

export function useHashtagPopoverPlacement({
  anchorRef,
  isOpen,
  candidates,
  activeIndex,
  idPrefix,
}: UseHashtagPopoverPlacementOptions): UseHashtagPopoverPlacementResult {
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const placementRafRef = React.useRef<number | null>(null);
  const generatedId = React.useId();
  const listboxId = `${idPrefix ?? generatedId}-hashtag-listbox`;
  const [placement, setPlacement] =
    React.useState<HashtagPopoverPlacement>('bottom');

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
    const nextPlacement: HashtagPopoverPlacement =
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
    (tag: string) => `${listboxId}-option-${encodeURIComponent(tag)}`,
    [listboxId],
  );

  const activeCandidate =
    isOpen && candidates.length > 0
      ? (candidates[activeIndex] ?? candidates[0])
      : null;
  const activeDescendantId = activeCandidate
    ? getOptionId(activeCandidate.tag)
    : undefined;

  return {
    popoverRef,
    placement,
    listboxId,
    getOptionId,
    activeDescendantId,
  };
}

export interface HashtagPopoverProps {
  open: boolean;
  popoverRef: React.Ref<HTMLDivElement>;
  listboxId: string;
  placement: HashtagPopoverPlacement;
  candidates: HashtagCandidateItem[];
  loading: boolean;
  activeIndex: number;
  getOptionId: (tag: string) => string;
  onActiveIndexChange: (index: number) => void;
  onSelect: (candidate: HashtagCandidateItem) => void;
  className?: string;
  emptyText?: string;
}

export function HashtagPopover({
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
  emptyText = '未找到匹配话题，可直接发布创建自定义话题',
}: HashtagPopoverProps) {
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    optionRefs.current.length = candidates.length;
    if (!open || candidates.length === 0) return;
    const activeOption = optionRefs.current[activeIndex];
    if (activeOption && typeof activeOption.scrollIntoView === 'function') {
      activeOption.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex, candidates.length]);

  if (!open) return null;

  return (
    <div
      ref={popoverRef}
      id={listboxId}
      role="listbox"
      aria-label="推荐话题列表"
      data-testid="hashtag-popover"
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
            <span>正在匹配话题...</span>
          </div>
        ) : candidates.length === 0 ? (
          <div className="px-3 py-2.5 text-xs text-ink-muted">{emptyText}</div>
        ) : (
          <div className="space-y-0.5">
            {candidates.map((candidate, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={candidate.tag}
                  ref={(node) => {
                    optionRefs.current[idx] = node;
                  }}
                  id={getOptionId(candidate.tag)}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-testid={`hashtag-option-${candidate.tag}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => onActiveIndexChange(idx)}
                  onClick={() => onSelect(candidate)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                    isActive
                      ? 'bg-accent-soft text-ink-primary'
                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                  )}
                >
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft/80 text-accent-text">
                    <Hash className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-ink-primary">
                        #{candidate.tag}
                      </span>
                      {candidate.isFollowing && (
                        <span className="shrink-0 rounded-full border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent-text">
                          已关注
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] tabular-nums text-ink-muted">
                      {candidate.postsCount} 条动态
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
          <Hash className="h-3 w-3 text-accent-text" />
          ↑↓ 选择 · Enter 插入
        </span>
        <span>ESC 关闭</span>
      </div>
    </div>
  );
}
