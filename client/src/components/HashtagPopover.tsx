import { Hash } from 'lucide-react';
import type * as React from 'react';
import { AutocompletePopoverShell } from '@/components/AutocompletePopoverShell';
import {
  type AutocompletePopoverPlacement,
  type UseAutocompletePopoverPlacementResult,
  useAutocompletePopoverPlacement,
} from '@/hooks/useAutocompletePopoverPlacement';
import type { HashtagCandidateItem } from '@/lib/hashtags';

export type HashtagPopoverPlacement = AutocompletePopoverPlacement;

export interface UseHashtagPopoverPlacementOptions {
  anchorRef: React.RefObject<HTMLElement | null>;
  isOpen: boolean;
  candidates: HashtagCandidateItem[];
  activeIndex: number;
  idPrefix?: string;
}

export type UseHashtagPopoverPlacementResult =
  UseAutocompletePopoverPlacementResult;

const getHashtagCandidateKey = (candidate: HashtagCandidateItem) =>
  candidate.tag;

export function useHashtagPopoverPlacement({
  anchorRef,
  isOpen,
  candidates,
  activeIndex,
  idPrefix,
}: UseHashtagPopoverPlacementOptions): UseHashtagPopoverPlacementResult {
  return useAutocompletePopoverPlacement({
    anchorRef,
    isOpen,
    candidates,
    activeIndex,
    idPrefix,
    listboxSuffix: 'hashtag-listbox',
    getCandidateKey: getHashtagCandidateKey,
  });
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
  return (
    <AutocompletePopoverShell
      open={open}
      popoverRef={popoverRef}
      listboxId={listboxId}
      placement={placement}
      ariaLabel="推荐话题列表"
      testId="hashtag-popover"
      optionTestIdPrefix="hashtag-option"
      candidates={candidates}
      loading={loading}
      loadingText="正在匹配话题..."
      emptyText={emptyText}
      activeIndex={activeIndex}
      getCandidateKey={getHashtagCandidateKey}
      getOptionId={getOptionId}
      onActiveIndexChange={onActiveIndexChange}
      onSelect={onSelect}
      footerIcon={<Hash className="h-3 w-3 text-accent-text" />}
      className={className}
      renderOption={(candidate) => (
        <>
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
        </>
      )}
    />
  );
}
