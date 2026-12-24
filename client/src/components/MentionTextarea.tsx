import * as React from 'react';
import {
  MentionPopover,
  useMentionPopoverPlacement,
} from '@/components/MentionPopover';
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

  const {
    popoverRef,
    placement: popoverPlacement,
    listboxId,
    getOptionId,
    activeDescendantId,
  } = useMentionPopoverPlacement({
    anchorRef: textareaRef,
    isOpen: isPopoverOpen,
    candidates: mentionCandidates,
    activeIndex: activeMentionIndex,
    idPrefix: id,
  });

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

      <MentionPopover
        open={isPopoverOpen}
        popoverRef={popoverRef}
        listboxId={listboxId}
        placement={popoverPlacement}
        candidates={mentionCandidates}
        loading={mentionLoading}
        activeIndex={activeMentionIndex}
        getOptionId={getOptionId}
        onActiveIndexChange={setActiveMentionIndex}
        onSelect={insertMention}
        className={popoverClassName}
      />
    </div>
  );
}
