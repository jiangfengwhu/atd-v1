import { AtSign } from 'lucide-react';
import type * as React from 'react';
import { AutocompletePopoverShell } from '@/components/AutocompletePopoverShell';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import {
  type AutocompletePopoverPlacement,
  type UseAutocompletePopoverPlacementResult,
  useAutocompletePopoverPlacement,
} from '@/hooks/useAutocompletePopoverPlacement';
import type { MentionCandidateItem } from '@/lib/api';

export type MentionPopoverPlacement = AutocompletePopoverPlacement;

export interface UseMentionPopoverPlacementOptions {
  anchorRef: React.RefObject<HTMLElement | null>;
  isOpen: boolean;
  candidates: MentionCandidateItem[];
  activeIndex: number;
  idPrefix?: string;
}

export type UseMentionPopoverPlacementResult =
  UseAutocompletePopoverPlacementResult;

const getMentionCandidateKey = (candidate: MentionCandidateItem) =>
  candidate.id;

const getMentionOptionClassName = (
  candidate: MentionCandidateItem,
  isActive: boolean,
) =>
  isActive
    ? 'bg-accent-soft text-ink-primary'
    : candidate.isOfficial
      ? 'bg-accent-soft/50 text-ink-primary hover:bg-accent-soft'
      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary';

export function useMentionPopoverPlacement({
  anchorRef,
  isOpen,
  candidates,
  activeIndex,
  idPrefix,
}: UseMentionPopoverPlacementOptions): UseMentionPopoverPlacementResult {
  return useAutocompletePopoverPlacement({
    anchorRef,
    isOpen,
    candidates,
    activeIndex,
    idPrefix,
    listboxSuffix: 'mention-listbox',
    getCandidateKey: getMentionCandidateKey,
  });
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
  return (
    <AutocompletePopoverShell
      open={open}
      popoverRef={popoverRef}
      listboxId={listboxId}
      placement={placement}
      ariaLabel="提及用户列表"
      testId="mention-popover"
      optionTestIdPrefix="mention-option"
      candidates={candidates}
      loading={loading}
      loadingText="正在匹配用户..."
      emptyText={emptyText}
      activeIndex={activeIndex}
      getCandidateKey={getMentionCandidateKey}
      getOptionId={getOptionId}
      onActiveIndexChange={onActiveIndexChange}
      onSelect={onSelect}
      getOptionClassName={getMentionOptionClassName}
      footerIcon={<AtSign className="h-3 w-3 text-accent-text" />}
      className={className}
      renderOption={(candidate) => (
        <>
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
              {candidate.bio || `@${candidate.handle || candidate.nickname}`}
            </p>
          </div>
        </>
      )}
    />
  );
}
