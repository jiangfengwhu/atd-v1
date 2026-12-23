import { AtSign, Loader2 } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { useMentionAutocomplete } from '@/hooks/useMentionAutocomplete';
import type { MentionCandidateItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface MentionTextareaProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSubmitShortcut?: () => void;
  onMentionInserted?: (candidate: MentionCandidateItem) => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  minHeight?: number;
  maxHeight?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
  className?: string;
  textareaClassName?: string;
  popoverClassName?: string;
  testId?: string;
  textareaRef?: React.MutableRefObject<HTMLTextAreaElement | null>;
}

export function MentionTextarea({
  id,
  value,
  onChange,
  onSubmitShortcut,
  onMentionInserted,
  placeholder,
  maxLength = 1000,
  rows = 2,
  minHeight = 64,
  maxHeight = 220,
  disabled = false,
  autoFocus = false,
  ariaLabel,
  className,
  textareaClassName,
  popoverClassName,
  testId,
  textareaRef: externalRef,
}: MentionTextareaProps) {
  const internalRef = React.useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = externalRef ?? internalRef;
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const placementRafRef = React.useRef<number | null>(null);
  const generatedId = React.useId();
  const listboxId = `${id ?? generatedId}-mention-listbox`;
  const [popoverPlacement, setPopoverPlacement] = React.useState<
    'bottom' | 'top'
  >('bottom');

  const adjustHeight = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.max(
      minHeight,
      Math.min(el.scrollHeight, maxHeight),
    );
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [textareaRef, minHeight, maxHeight]);

  React.useLayoutEffect(() => {
    void value;
    adjustHeight();
  }, [value, adjustHeight]);

  React.useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus, textareaRef]);

  const {
    mentionTrigger,
    mentionCandidates,
    mentionLoading,
    activeMentionIndex,
    setActiveMentionIndex,
    syncMentionTrigger,
    insertMention,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
  } = useMentionAutocomplete({
    value,
    onChange,
    textareaRef,
    maxLength,
    disabled,
    onMentionInserted,
    onSubmitShortcut,
  });

  const isPopoverOpen = mentionTrigger !== null;

  const updatePopoverPlacement = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.max(
      popoverRef.current?.offsetHeight ?? 0,
      240,
    );
    const gap = 12;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const nextPlacement: 'bottom' | 'top' =
      spaceBelow < estimatedHeight + gap && spaceAbove > spaceBelow
        ? 'top'
        : 'bottom';
    setPopoverPlacement((prev) =>
      prev === nextPlacement ? prev : nextPlacement,
    );
  }, [textareaRef]);

  React.useLayoutEffect(() => {
    if (!isPopoverOpen) {
      setPopoverPlacement('bottom');
      return;
    }
    void mentionCandidates.length;
    updatePopoverPlacement();
  }, [isPopoverOpen, mentionCandidates.length, updatePopoverPlacement]);

  React.useEffect(() => {
    if (!isPopoverOpen) return;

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
  }, [isPopoverOpen, updatePopoverPlacement]);

  const getOptionId = (candidateId: string) =>
    `${listboxId}-option-${candidateId}`;

  const activeCandidate =
    isPopoverOpen && mentionCandidates.length > 0
      ? (mentionCandidates[activeMentionIndex] ?? mentionCandidates[0])
      : null;
  const activeDescendantId = activeCandidate
    ? getOptionId(activeCandidate.id)
    : undefined;

  return (
    <div className={cn('relative w-full', className)}>
      <textarea
        ref={textareaRef}
        id={id}
        data-testid={testId}
        role="combobox"
        aria-expanded={isPopoverOpen}
        aria-controls={isPopoverOpen ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendantId}
        aria-label={ariaLabel}
        value={value}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          const nextVal = e.target.value;
          onChange(nextVal);
          syncMentionTrigger(nextVal, e.target.selectionStart);
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onClick={handleClick}
        onBlur={handleBlur}
        style={{ minHeight: `${minHeight}px`, maxHeight: `${maxHeight}px` }}
        className={cn(
          'w-full resize-none bg-transparent text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          textareaClassName,
        )}
      />

      {isPopoverOpen && (
        <div
          ref={popoverRef}
          id={listboxId}
          role="listbox"
          aria-label="提及用户列表"
          data-testid="mention-popover"
          data-placement={popoverPlacement}
          className={cn(
            'absolute left-0 z-30 w-full max-w-[300px] overflow-hidden rounded-2xl border border-line-subtle bg-surface-elevated shadow-xl',
            popoverPlacement === 'top'
              ? cn(popoverClassName, 'bottom-full top-auto mb-2 mt-0')
              : cn('top-full mt-2', popoverClassName),
          )}
        >
          <div className="max-h-56 overflow-y-auto p-1.5">
            {mentionLoading && mentionCandidates.length === 0 ? (
              <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                <span>正在匹配用户...</span>
              </div>
            ) : mentionCandidates.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-ink-muted">
                未找到匹配用户，可直接发送保留文本
              </div>
            ) : (
              <div className="space-y-0.5">
                {mentionCandidates.map((candidate, idx) => {
                  const isActive = idx === activeMentionIndex;
                  return (
                    <button
                      key={candidate.id}
                      id={getOptionId(candidate.id)}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-testid={`mention-option-${candidate.id}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveMentionIndex(idx)}
                      onClick={() => insertMention(candidate)}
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
      )}
    </div>
  );
}
