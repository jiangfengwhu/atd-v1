import { AtSign, Loader2, Send } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { Button } from '@/components/ui/button';
import { isReduceMotionEnabled } from '@/lib/accessibilityPreferences';
import { getSubmitShortcutLabel } from '@/lib/platform';

export interface CommentComposerProps {
  submitting: boolean;
  placeholder: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  focusRequestId?: number;
  onFocusRequestConsumed?: () => void;
  onSubmitComment: (text: string) => Promise<boolean>;
}

export const CommentComposer = React.memo(function CommentComposer({
  submitting,
  placeholder,
  textareaRef,
  focusRequestId = 0,
  onFocusRequestConsumed,
  onSubmitComment,
}: CommentComposerProps) {
  const [commentText, setCommentText] = React.useState('');
  const internalTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const commentTextareaRef = textareaRef ?? internalTextareaRef;
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);
  const onFocusRequestConsumedRef = React.useRef(onFocusRequestConsumed);
  onFocusRequestConsumedRef.current = onFocusRequestConsumed;

  React.useEffect(() => {
    if (focusRequestId <= 0) return;
    const rafId = window.requestAnimationFrame(() => {
      const textarea = commentTextareaRef.current;
      if (textarea) {
        const prefersReducedMotion = isReduceMotionEnabled();
        textarea.scrollIntoView({
          block: 'center',
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
        textarea.focus();
      }
      onFocusRequestConsumedRef.current?.();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [focusRequestId, commentTextareaRef]);

  const submitDraft = React.useCallback(async () => {
    if (submitting) return;
    const text = commentText.trim();
    if (!text) return;
    const succeeded = await onSubmitComment(text);
    if (succeeded) {
      setCommentText('');
    }
  }, [commentText, onSubmitComment, submitting]);

  const handleSubmit = React.useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      await submitDraft();
    },
    [submitDraft],
  );

  const handleInsertAtSymbol = React.useCallback(() => {
    const el = commentTextareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? commentText.length;
    const end = el.selectionEnd ?? commentText.length;
    const needsLeadingSpace = start > 0 && !/\s/.test(commentText[start - 1]);
    const insertText = needsLeadingSpace ? ' @' : '@';
    const nextValue =
      `${commentText.slice(0, start)}${insertText}${commentText.slice(end)}`.slice(
        0,
        1000,
      );
    const nextCaret = Math.min(start + insertText.length, 1000);
    setCommentText(nextValue);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
      el.dispatchEvent(new Event('click', { bubbles: true }));
    });
  }, [commentText, commentTextareaRef]);

  const handleSubmitShortcut = React.useCallback(() => {
    void submitDraft();
  }, [submitDraft]);

  return (
    <form onSubmit={handleSubmit}>
      <div className="rounded-2xl border border-line-strong bg-surface-subtle p-3 transition-colors focus-within:border-accent focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent/20">
        <MentionTextarea
          textareaRef={commentTextareaRef}
          testId="comment-mention-textarea"
          ariaLabel="发表评论"
          value={commentText}
          onChange={setCommentText}
          onSubmitShortcut={handleSubmitShortcut}
          placeholder={placeholder}
          maxLength={1000}
          rows={2}
          minHeight={56}
          maxHeight={200}
          disabled={submitting}
          popoverClassName="mt-14"
        />
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <button
              type="button"
              onClick={handleInsertAtSymbol}
              aria-label="插入 @提及"
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text"
            >
              <AtSign className="h-3.5 w-3.5" />
              <span>提及</span>
            </button>
            <LazyEmojiPickerPopover
              value={commentText}
              onChange={setCommentText}
              textareaRef={commentTextareaRef}
              maxLength={1000}
              disabled={submitting}
              variant="compact"
              testIdPrefix="comment-emoji"
            />
            <span className="hidden sm:inline text-[11px] text-ink-muted">
              {submitShortcutLabel} 发送
            </span>
            {commentText.length > 0 && (
              <span className="text-[11px] tabular-nums text-ink-muted">
                {commentText.length}/1000
              </span>
            )}
          </div>
          <Button
            type="submit"
            disabled={submitting || !commentText.trim()}
            className="h-8 shrink-0 rounded-full px-4 text-xs"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            发送
          </Button>
        </div>
      </div>
    </form>
  );
});
