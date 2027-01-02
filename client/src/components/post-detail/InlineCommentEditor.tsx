import { Loader2 } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { Button } from '@/components/ui/button';
import {
  canSubmitInlineCommentDraft,
  isInlineCommentDraftDirty,
} from '@/lib/inlineCommentEditGuard';
import { getSubmitShortcutLabel } from '@/lib/platform';

export interface InlineCommentEditorProps {
  initialContent: string;
  targetKind: 'comment' | 'reply';
  targetId: string;
  hasImages?: boolean;
  submitting: boolean;
  error?: string | null;
  onClearError?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onCancel: () => void;
  onSave: (nextContent: string) => Promise<boolean>;
}

export const InlineCommentEditor = React.memo(function InlineCommentEditor({
  initialContent,
  targetKind,
  targetId,
  hasImages = false,
  submitting,
  error,
  onClearError,
  onDirtyChange,
  onCancel,
  onSave,
}: InlineCommentEditorProps) {
  const [draft, setDraft] = React.useState(initialContent);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);

  const handleDraftChange = React.useCallback(
    (nextDraft: string) => {
      setDraft(nextDraft);
      if (error) {
        onClearError?.();
      }
    },
    [error, onClearError],
  );

  const trimmedDraft = draft.trim();
  const isDirty = isInlineCommentDraftDirty(draft, initialContent);
  const canSubmit = canSubmitInlineCommentDraft({
    draft,
    initialContent,
    submitting,
    allowEmpty: hasImages,
  });

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  React.useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const submitDraft = React.useCallback(async () => {
    if (!canSubmit) return;
    await onSave(trimmedDraft);
  }, [canSubmit, onSave, trimmedDraft]);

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

  const handleEscape = React.useCallback(() => {
    if (submitting) return;
    onCancel();
  }, [onCancel, submitting]);

  const kindLabel = targetKind === 'comment' ? '评论' : '回复';

  return (
    <form
      onSubmit={handleSubmit}
      data-testid={`edit-${targetKind}-form-${targetId}`}
      className="mt-1.5"
    >
      <div className="rounded-xl border border-line-strong bg-surface p-2.5 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        <MentionTextarea
          textareaRef={textareaRef}
          testId={`edit-${targetKind}-textarea-${targetId}`}
          ariaLabel={`编辑${kindLabel}`}
          value={draft}
          onChange={handleDraftChange}
          onSubmitShortcut={handleSubmitShortcut}
          onEscape={handleEscape}
          placeholder={`编辑${kindLabel}内容...`}
          maxLength={1000}
          rows={targetKind === 'comment' ? 3 : 2}
          minHeight={targetKind === 'comment' ? 60 : 44}
          maxHeight={200}
          disabled={submitting}
          autoFocus
          textareaClassName="text-xs leading-relaxed"
          popoverClassName="mt-12"
        />
        {error && (
          <p
            role="alert"
            data-testid={`edit-${targetKind}-error-${targetId}`}
            className="mt-1.5 text-[11px] text-danger-fg"
          >
            {error}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
          <div className="flex items-center gap-2">
            <LazyEmojiPickerPopover
              value={draft}
              onChange={handleDraftChange}
              textareaRef={textareaRef}
              maxLength={1000}
              disabled={submitting}
              variant="compact"
              testIdPrefix={`edit-${targetKind}-emoji`}
            />
            <span
              data-testid={`edit-${targetKind}-char-count-${targetId}`}
              className="text-[11px] text-ink-muted tabular-nums"
            >
              {draft.length}/1000
            </span>
            <span
              data-testid={`edit-${targetKind}-shortcut-hint-${targetId}`}
              className="hidden sm:inline text-[11px] text-ink-muted"
            >
              · {submitShortcutLabel} 保存 · Esc 取消
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid={`cancel-edit-${targetKind}-btn-${targetId}`}
              disabled={submitting}
              onClick={onCancel}
              className="h-7 rounded-full px-2.5 text-xs"
            >
              取消
            </Button>
            <Button
              type="submit"
              size="sm"
              data-testid={`save-edit-${targetKind}-btn-${targetId}`}
              disabled={!canSubmit}
              className="h-7 rounded-full px-3 text-xs"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                '保存'
              )}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
});
