import { CornerDownRight, Loader2 } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { Button } from '@/components/ui/button';
import { getSubmitShortcutLabel } from '@/lib/platform';

export interface InlineReplyComposerProps {
  replyToNickname: string;
  submitting: boolean;
  onCancel: () => void;
  onSubmitReply: (text: string) => Promise<boolean>;
}

export const InlineReplyComposer = React.memo(function InlineReplyComposer({
  replyToNickname,
  submitting,
  onCancel,
  onSubmitReply,
}: InlineReplyComposerProps) {
  const [replyText, setReplyText] = React.useState('');
  const replyTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);

  const submitDraft = React.useCallback(async () => {
    if (submitting) return;
    const text = replyText.trim();
    if (!text) return;
    const succeeded = await onSubmitReply(text);
    if (succeeded) {
      setReplyText('');
    }
  }, [onSubmitReply, replyText, submitting]);

  const handleSubmit = React.useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      await submitDraft();
    },
    [submitDraft],
  );

  const handleSubmitShortcut = React.useCallback(() => {
    void submitDraft();
  }, [submitDraft]);

  return (
    <form
      onSubmit={handleSubmit}
      className="ml-6 sm:ml-8 flex items-start gap-2 pt-1.5"
    >
      <CornerDownRight className="mt-2.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
      <div className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface p-2.5 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        <MentionTextarea
          textareaRef={replyTextareaRef}
          testId="reply-mention-textarea"
          ariaLabel={`回复 @${replyToNickname}`}
          value={replyText}
          onChange={setReplyText}
          onSubmitShortcut={handleSubmitShortcut}
          placeholder={`回复 @${replyToNickname}...`}
          maxLength={1000}
          rows={2}
          minHeight={44}
          maxHeight={160}
          disabled={submitting}
          autoFocus
          textareaClassName="text-xs leading-relaxed"
          popoverClassName="mt-12"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
          <div className="flex items-center gap-2">
            <LazyEmojiPickerPopover
              value={replyText}
              onChange={setReplyText}
              textareaRef={replyTextareaRef}
              maxLength={1000}
              disabled={submitting}
              variant="compact"
              testIdPrefix="reply-emoji"
            />
            <span className="text-[11px] text-ink-muted">
              支持 @提及 / #话题 · {submitShortcutLabel} 发送
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onCancel}
              className="h-7 rounded-full px-2.5 text-xs"
            >
              取消
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || !replyText.trim()}
              className="h-7 rounded-full px-3 text-xs"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                '发送'
              )}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
});
