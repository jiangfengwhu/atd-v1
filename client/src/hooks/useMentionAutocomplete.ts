import * as React from 'react';
import type { MentionCandidateItem } from '@/lib/api';
import {
  extractMentionTriggerBeforeCaret,
  type MentionTrigger,
} from '@/lib/mentions';
import { searchMentionCandidates } from '@/lib/userApi';

export interface UseMentionAutocompleteOptions {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.MutableRefObject<HTMLTextAreaElement | null>;
  maxLength?: number;
  limit?: number;
  disabled?: boolean;
  onMentionInserted?: (candidate: MentionCandidateItem) => void;
  onSubmitShortcut?: () => void;
}

export interface UseMentionAutocompleteResult {
  mentionTrigger: MentionTrigger | null;
  mentionCandidates: MentionCandidateItem[];
  mentionLoading: boolean;
  activeMentionIndex: number;
  setActiveMentionIndex: React.Dispatch<React.SetStateAction<number>>;
  syncMentionTrigger: (nextValue: string, caretPos: number | null) => void;
  closeMentionPopover: () => void;
  resetMentionState: () => void;
  insertMention: (candidate: MentionCandidateItem) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleKeyUp: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  handleClick: (e: React.MouseEvent<HTMLTextAreaElement>) => void;
  handleBlur: () => void;
}

export function useMentionAutocomplete({
  value,
  onChange,
  textareaRef,
  maxLength = 1000,
  limit = 8,
  disabled = false,
  onMentionInserted,
  onSubmitShortcut,
}: UseMentionAutocompleteOptions): UseMentionAutocompleteResult {
  const [mentionTrigger, setMentionTrigger] =
    React.useState<MentionTrigger | null>(null);
  const [mentionCandidates, setMentionCandidates] = React.useState<
    MentionCandidateItem[]
  >([]);
  const [mentionLoading, setMentionLoading] = React.useState(false);
  const [activeMentionIndex, setActiveMentionIndex] = React.useState(0);

  const mentionSeqRef = React.useRef(0);
  const pendingCaretRef = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    void value;
    if (pendingCaretRef.current !== null && textareaRef.current) {
      const pos = pendingCaretRef.current;
      pendingCaretRef.current = null;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos, pos);
    }
  }, [value, textareaRef]);

  const mentionTriggerQuery = disabled ? null : (mentionTrigger?.query ?? null);

  React.useEffect(() => {
    if (mentionTriggerQuery === null) {
      setMentionCandidates([]);
      setMentionLoading(false);
      setActiveMentionIndex(0);
      return;
    }

    const seq = ++mentionSeqRef.current;
    setMentionLoading(true);
    const delay = mentionTriggerQuery === '' ? 0 : 80;
    const timer = window.setTimeout(() => {
      searchMentionCandidates(mentionTriggerQuery, limit)
        .then((res) => {
          if (seq !== mentionSeqRef.current) return;
          setMentionCandidates(res.users);
          setActiveMentionIndex(0);
        })
        .catch(() => {
          if (seq !== mentionSeqRef.current) return;
          setMentionCandidates([]);
        })
        .finally(() => {
          if (seq === mentionSeqRef.current) {
            setMentionLoading(false);
          }
        });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [mentionTriggerQuery, limit]);

  const syncMentionTrigger = React.useCallback(
    (nextValue: string, caretPos: number | null) => {
      if (disabled) {
        setMentionTrigger(null);
        return;
      }
      const pos = caretPos ?? nextValue.length;
      setMentionTrigger(extractMentionTriggerBeforeCaret(nextValue, pos));
    },
    [disabled],
  );

  const closeMentionPopover = React.useCallback(() => {
    setMentionTrigger(null);
  }, []);

  const resetMentionState = React.useCallback(() => {
    mentionSeqRef.current += 1;
    setMentionTrigger(null);
    setMentionCandidates([]);
    setMentionLoading(false);
    setActiveMentionIndex(0);
  }, []);

  const insertMention = React.useCallback(
    (candidate: MentionCandidateItem) => {
      if (!mentionTrigger) return;
      const before = value.slice(0, mentionTrigger.start);
      const after = value.slice(mentionTrigger.end);
      const mentionText = `@${candidate.nickname}`;
      const needsTrailingSpace = after === '' || !/^\s/.test(after);
      const inserted = `${mentionText}${needsTrailingSpace ? ' ' : ''}`;
      const nextContent = `${before}${inserted}${after}`.slice(0, maxLength);
      const nextCaret = Math.min(before.length + inserted.length, maxLength);

      onMentionInserted?.(candidate);
      pendingCaretRef.current = nextCaret;
      onChange(nextContent);
      setMentionTrigger(null);
      setMentionCandidates([]);
      setActiveMentionIndex(0);
    },
    [value, mentionTrigger, maxLength, onChange, onMentionInserted],
  );

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      if (mentionTrigger !== null) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setMentionTrigger(null);
          return;
        }
        if (mentionCandidates.length > 0) {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveMentionIndex((i) => (i + 1) % mentionCandidates.length);
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveMentionIndex(
              (i) =>
                (i - 1 + mentionCandidates.length) % mentionCandidates.length,
            );
            return;
          }
          if (
            (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.shiftKey) ||
            e.key === 'Tab'
          ) {
            e.preventDefault();
            const target =
              mentionCandidates[activeMentionIndex] ?? mentionCandidates[0];
            if (target) insertMention(target);
            return;
          }
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !disabled) {
        if (onSubmitShortcut) {
          e.preventDefault();
          onSubmitShortcut();
        }
      }
    },
    [
      mentionTrigger,
      mentionCandidates,
      activeMentionIndex,
      insertMention,
      disabled,
      onSubmitShortcut,
    ],
  );

  const handleKeyUp = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'Home' ||
        e.key === 'End'
      ) {
        syncMentionTrigger(
          e.currentTarget.value,
          e.currentTarget.selectionStart,
        );
      }
    },
    [syncMentionTrigger],
  );

  const handleClick = React.useCallback(
    (e: React.MouseEvent<HTMLTextAreaElement>) => {
      syncMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
    },
    [syncMentionTrigger],
  );

  const handleBlur = React.useCallback(() => {
    setMentionTrigger(null);
  }, []);

  return {
    mentionTrigger,
    mentionCandidates,
    mentionLoading,
    activeMentionIndex,
    setActiveMentionIndex,
    syncMentionTrigger,
    closeMentionPopover,
    resetMentionState,
    insertMention,
    handleKeyDown,
    handleKeyUp,
    handleClick,
    handleBlur,
  };
}
