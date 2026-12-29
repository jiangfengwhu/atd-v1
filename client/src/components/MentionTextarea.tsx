import * as React from 'react';
import { HashtagPopover } from '@/components/HashtagPopover';
import { MentionPopover } from '@/components/MentionPopover';
import { useDualAutocompleteTriggers } from '@/hooks/useDualAutocompleteTriggers';
import type { MentionCandidateItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface MentionTextareaProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSubmitShortcut?: () => void;
  onEscape?: () => void;
  onPaste?: React.ClipboardEventHandler<HTMLTextAreaElement>;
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
  onEscape,
  onPaste,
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
    syncTriggers,
    comboboxAriaProps,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
    handleCompositionStart,
    handleCompositionEnd,
    mentionPopoverProps,
    hashtagPopoverProps,
  } = useDualAutocompleteTriggers({
    value,
    onChange,
    textareaRef,
    maxLength,
    disabled,
    idPrefix: id,
    onMentionInserted,
    onSubmitShortcut,
    onEscape,
  });

  return (
    <div className={cn('relative w-full', className)}>
      <textarea
        ref={textareaRef}
        id={id}
        data-testid={testId}
        {...comboboxAriaProps}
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
        onPaste={onPaste}
        onCompositionStart={handleCompositionStart}
        onCompositionEnd={handleCompositionEnd}
        style={{ minHeight: `${minHeight}px`, maxHeight: `${maxHeight}px` }}
        className={cn(
          'w-full resize-none bg-transparent text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          textareaClassName,
        )}
      />

      <MentionPopover {...mentionPopoverProps} className={popoverClassName} />

      <HashtagPopover {...hashtagPopoverProps} className={popoverClassName} />
    </div>
  );
}
