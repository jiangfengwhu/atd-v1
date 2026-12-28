import * as React from 'react';
import {
  type HashtagPopoverProps,
  useHashtagPopoverPlacement,
} from '@/components/HashtagPopover';
import {
  type MentionPopoverProps,
  useMentionPopoverPlacement,
} from '@/components/MentionPopover';
import { useHashtagAutocomplete } from '@/hooks/useHashtagAutocomplete';
import { useMentionAutocomplete } from '@/hooks/useMentionAutocomplete';
import type { MentionCandidateItem } from '@/lib/api';
import type { HashtagCandidateItem } from '@/lib/hashtags';
import { shouldTriggerEscapeCancel } from '@/lib/inlineCommentEditGuard';

export interface UseDualAutocompleteTriggersOptions {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  disabled?: boolean;
  mentionDisabled?: boolean;
  hashtagDisabled?: boolean;
  idPrefix?: string;
  mentionLimit?: number;
  hashtagLimit?: number;
  onMentionInserted?: (candidate: MentionCandidateItem) => void;
  onHashtagInserted?: (candidate: HashtagCandidateItem) => void;
  onSubmitShortcut?: () => void;
  onEscape?: () => void;
}

export interface ComboboxAriaProps {
  role: 'combobox';
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  'aria-autocomplete': 'list';
  'aria-activedescendant': string | undefined;
}

export interface UseDualAutocompleteTriggersResult {
  syncTriggers: (nextValue: string, caretPos: number | null) => void;
  isMentionPopoverOpen: boolean;
  isHashtagPopoverOpen: boolean;
  isAnyPopoverOpen: boolean;
  comboboxAriaProps: ComboboxAriaProps;
  handleKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleKeyUp: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleClick: (e: React.MouseEvent<HTMLTextAreaElement>) => void;
  handleBlur: () => void;
  handleCompositionStart: () => void;
  handleCompositionEnd: (
    e: React.CompositionEvent<HTMLTextAreaElement>,
  ) => void;
  resetMentionState: () => void;
  resetHashtagState: () => void;
  resetAll: () => void;
  mentionPopoverProps: Omit<MentionPopoverProps, 'className' | 'emptyText'>;
  hashtagPopoverProps: Omit<HashtagPopoverProps, 'className' | 'emptyText'>;
}

export function useDualAutocompleteTriggers({
  value,
  onChange,
  textareaRef,
  maxLength = 1000,
  disabled = false,
  mentionDisabled,
  hashtagDisabled,
  idPrefix,
  mentionLimit,
  hashtagLimit,
  onMentionInserted,
  onHashtagInserted,
  onSubmitShortcut,
  onEscape,
}: UseDualAutocompleteTriggersOptions): UseDualAutocompleteTriggersResult {
  const isComposingRef = React.useRef(false);
  const {
    mentionTrigger,
    mentionCandidates,
    mentionLoading,
    activeMentionIndex,
    setActiveMentionIndex,
    syncMentionTrigger,
    closeMentionPopover,
    resetMentionState,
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
    limit: mentionLimit,
    disabled: mentionDisabled ?? disabled,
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
    resetHashtagState,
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
    limit: hashtagLimit,
    disabled: hashtagDisabled ?? disabled,
    onHashtagInserted,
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
    idPrefix,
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
    idPrefix,
  });

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (isHashtagPopoverOpen && handleHashtagKeyDown(e)) {
        return;
      }
      if (isMentionPopoverOpen) {
        handleMentionKeyDown(e);
        return;
      }
      if (
        shouldTriggerEscapeCancel({
          key: e.key,
          isAnyPopoverOpen,
          isComposing: isComposingRef.current || e.nativeEvent.isComposing,
          keyCode: e.keyCode,
          disabled,
          hasOnEscape: Boolean(onEscape),
        })
      ) {
        e.preventDefault();
        e.stopPropagation();
        onEscape?.();
        return;
      }
      handleMentionKeyDown(e);
    },
    [
      isHashtagPopoverOpen,
      isMentionPopoverOpen,
      isAnyPopoverOpen,
      handleHashtagKeyDown,
      handleMentionKeyDown,
      disabled,
      onEscape,
    ],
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

  const handleCompositionStart = React.useCallback(() => {
    isComposingRef.current = true;
    handleHashtagCompositionStart();
  }, [handleHashtagCompositionStart]);

  const handleCompositionEnd = React.useCallback(
    (e: React.CompositionEvent<HTMLTextAreaElement>) => {
      isComposingRef.current = false;
      handleHashtagCompositionEnd(e);
      syncMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
    },
    [handleHashtagCompositionEnd, syncMentionTrigger],
  );

  const resetAll = React.useCallback(() => {
    resetMentionState();
    resetHashtagState();
  }, [resetMentionState, resetHashtagState]);

  const comboboxAriaProps: ComboboxAriaProps = {
    role: 'combobox',
    'aria-expanded': isAnyPopoverOpen,
    'aria-controls': isMentionPopoverOpen
      ? mentionListboxId
      : isHashtagPopoverOpen
        ? hashtagListboxId
        : undefined,
    'aria-autocomplete': 'list',
    'aria-activedescendant': isMentionPopoverOpen
      ? mentionActiveDescendantId
      : isHashtagPopoverOpen
        ? hashtagActiveDescendantId
        : undefined,
  };

  const mentionPopoverProps: Omit<
    MentionPopoverProps,
    'className' | 'emptyText'
  > = {
    open: isMentionPopoverOpen,
    popoverRef: mentionPopoverRef,
    listboxId: mentionListboxId,
    placement: mentionPopoverPlacement,
    candidates: mentionCandidates,
    loading: mentionLoading,
    activeIndex: activeMentionIndex,
    getOptionId: getMentionOptionId,
    onActiveIndexChange: setActiveMentionIndex,
    onSelect: insertMention,
  };

  const hashtagPopoverProps: Omit<
    HashtagPopoverProps,
    'className' | 'emptyText'
  > = {
    open: isHashtagPopoverOpen,
    popoverRef: hashtagPopoverRef,
    listboxId: hashtagListboxId,
    placement: hashtagPopoverPlacement,
    candidates: hashtagCandidates,
    loading: hashtagLoading,
    activeIndex: activeHashtagIndex,
    getOptionId: getHashtagOptionId,
    onActiveIndexChange: setActiveHashtagIndex,
    onSelect: insertHashtag,
  };

  return {
    syncTriggers,
    isMentionPopoverOpen,
    isHashtagPopoverOpen,
    isAnyPopoverOpen,
    comboboxAriaProps,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
    handleCompositionStart,
    handleCompositionEnd,
    resetMentionState,
    resetHashtagState,
    resetAll,
    mentionPopoverProps,
    hashtagPopoverProps,
  };
}
