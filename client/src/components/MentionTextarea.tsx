import * as React from 'react';
import {
  HashtagPopover,
  useHashtagPopoverPlacement,
} from '@/components/HashtagPopover';
import {
  MentionPopover,
  useMentionPopoverPlacement,
} from '@/components/MentionPopover';
import { useHashtagAutocomplete } from '@/hooks/useHashtagAutocomplete';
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
    closeMentionPopover,
    insertMention,
    handleKeyDown: handleMentionKeyDown,
    handleKeyUp: handleMentionKeyUp,
    handleClick: handleMentionClick,
    handleBlur: handleMentionBlur,
  } = useMentionAutocomplete({
    value,
    onChange,
    textareaRef,
    maxLength,
    disabled,
    onMentionInserted,
    onSubmitShortcut,
  });

  const {
    hashtagTrigger,
    hashtagCandidates,
    hashtagLoading,
    activeHashtagIndex,
    setActiveHashtagIndex,
    syncHashtagTrigger,
    closeHashtagPopover,
    insertHashtag,
    handleKeyDown: handleHashtagKeyDown,
    handleKeyUp: handleHashtagKeyUp,
    handleClick: handleHashtagClick,
    handleBlur: handleHashtagBlur,
    handleCompositionStart: handleHashtagCompositionStart,
    handleCompositionEnd: handleHashtagCompositionEnd,
  } = useHashtagAutocomplete({
    value,
    onChange,
    textareaRef,
    maxLength,
    disabled,
  });

  const syncTriggers = React.useCallback(
    (nextValue: string, caretPos: number | null) => {
      syncMentionTrigger(nextValue, caretPos);
      const nextHashtag = syncHashtagTrigger(nextValue, caretPos);
      if (nextHashtag) {
        closeMentionPopover();
      }
    },
    [syncMentionTrigger, syncHashtagTrigger, closeMentionPopover],
  );

  React.useEffect(() => {
    if (mentionTrigger !== null && hashtagTrigger !== null) {
      closeHashtagPopover();
    }
  }, [mentionTrigger, hashtagTrigger, closeHashtagPopover]);

  const isMentionPopoverOpen = mentionTrigger !== null;
  const isHashtagPopoverOpen = !isMentionPopoverOpen && hashtagTrigger !== null;
  const isAnyPopoverOpen = isMentionPopoverOpen || isHashtagPopoverOpen;

  const {
    popoverRef: mentionPopoverRef,
    placement: mentionPopoverPlacement,
    listboxId: mentionListboxId,
    getOptionId: getMentionOptionId,
    activeDescendantId: mentionActiveDescendantId,
  } = useMentionPopoverPlacement({
    anchorRef: textareaRef,
    isOpen: isMentionPopoverOpen,
    candidates: mentionCandidates,
    activeIndex: activeMentionIndex,
    idPrefix: id,
  });

  const {
    popoverRef: hashtagPopoverRef,
    placement: hashtagPopoverPlacement,
    listboxId: hashtagListboxId,
    getOptionId: getHashtagOptionId,
    activeDescendantId: hashtagActiveDescendantId,
  } = useHashtagPopoverPlacement({
    anchorRef: textareaRef,
    isOpen: isHashtagPopoverOpen,
    candidates: hashtagCandidates,
    activeIndex: activeHashtagIndex,
    idPrefix: id,
  });

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (isHashtagPopoverOpen && handleHashtagKeyDown(e)) {
        return;
      }
      handleMentionKeyDown(e);
    },
    [isHashtagPopoverOpen, handleHashtagKeyDown, handleMentionKeyDown],
  );

  const handleKeyUp = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      handleMentionKeyUp(e);
      handleHashtagKeyUp(e);
    },
    [handleMentionKeyUp, handleHashtagKeyUp],
  );

  const handleClick = React.useCallback(
    (e: React.MouseEvent<HTMLTextAreaElement>) => {
      handleMentionClick(e);
      handleHashtagClick(e);
    },
    [handleMentionClick, handleHashtagClick],
  );

  const handleBlur = React.useCallback(() => {
    handleMentionBlur();
    handleHashtagBlur();
  }, [handleMentionBlur, handleHashtagBlur]);

  const handleCompositionEnd = React.useCallback(
    (e: React.CompositionEvent<HTMLTextAreaElement>) => {
      handleHashtagCompositionEnd(e);
      syncMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
    },
    [handleHashtagCompositionEnd, syncMentionTrigger],
  );

  return (
    <div className={cn('relative w-full', className)}>
      <textarea
        ref={textareaRef}
        id={id}
        data-testid={testId}
        role="combobox"
        aria-expanded={isAnyPopoverOpen}
        aria-controls={
          isMentionPopoverOpen
            ? mentionListboxId
            : isHashtagPopoverOpen
              ? hashtagListboxId
              : undefined
        }
        aria-autocomplete="list"
        aria-activedescendant={
          isMentionPopoverOpen
            ? mentionActiveDescendantId
            : isHashtagPopoverOpen
              ? hashtagActiveDescendantId
              : undefined
        }
        aria-label={ariaLabel}
        value={value}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          const nextVal = e.target.value;
          onChange(nextVal);
          syncTriggers(nextVal, e.target.selectionStart);
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onClick={handleClick}
        onBlur={handleBlur}
        onCompositionStart={handleHashtagCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        style={{ minHeight: `${minHeight}px`, maxHeight: `${maxHeight}px` }}
        className={cn(
          'w-full resize-none bg-transparent text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          textareaClassName,
        )}
      />

      <MentionPopover
        open={isMentionPopoverOpen}
        popoverRef={mentionPopoverRef}
        listboxId={mentionListboxId}
        placement={mentionPopoverPlacement}
        candidates={mentionCandidates}
        loading={mentionLoading}
        activeIndex={activeMentionIndex}
        getOptionId={getMentionOptionId}
        onActiveIndexChange={setActiveMentionIndex}
        onSelect={insertMention}
        className={popoverClassName}
      />

      <HashtagPopover
        open={isHashtagPopoverOpen}
        popoverRef={hashtagPopoverRef}
        listboxId={hashtagListboxId}
        placement={hashtagPopoverPlacement}
        candidates={hashtagCandidates}
        loading={hashtagLoading}
        activeIndex={activeHashtagIndex}
        getOptionId={getHashtagOptionId}
        onActiveIndexChange={setActiveHashtagIndex}
        onSelect={insertHashtag}
        className={popoverClassName}
      />
    </div>
  );
}
