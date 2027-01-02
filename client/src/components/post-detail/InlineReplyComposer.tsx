import { CornerDownRight, ImagePlus, Loader2 } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { ComposerImageAttachments } from '@/components/post-detail/ComposerImageAttachments';
import { useComposerImageAttachments } from '@/components/post-detail/useComposerImageAttachments';
import { Button } from '@/components/ui/button';
import type { PostImageItem } from '@/lib/api';
import { isInlineReplyDraftDirty } from '@/lib/inlineCommentEditGuard';
import { MAX_POST_IMAGES } from '@/lib/mediaUploadQueue';
import { getSubmitShortcutLabel } from '@/lib/platform';

export interface InlineReplyComposerProps {
  replyToNickname: string;
  submitting: boolean;
  error?: string | null;
  requireAltText?: boolean;
  onClearError?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onCancel: () => void;
  onSubmitReply: (text: string, images?: PostImageItem[]) => Promise<boolean>;
}

export const InlineReplyComposer = React.memo(function InlineReplyComposer({
  replyToNickname,
  submitting,
  error,
  requireAltText = false,
  onClearError,
  onDirtyChange,
  onCancel,
  onSubmitReply,
}: InlineReplyComposerProps) {
  const [replyText, setReplyText] = React.useState('');
  const replyTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);

  const handleReplyTextChange = React.useCallback(
    (nextText: string) => {
      setReplyText(nextText);
      if (error) {
        onClearError?.();
      }
    },
    [error, onClearError],
  );

  const {
    uploadQueue,
    fileInputRef,
    editingAltId,
    highlightMissingAlt,
    imageError,
    readyImages,
    remainingSlots,
    handleFileInputChange,
    handlePaste,
    handleRemoveImage,
    handleToggleAlt,
    handleDoneAlt,
    openFilePicker,
    validateRequiredAlt,
    resetAttachments,
  } = useComposerImageAttachments({
    requireAltText,
    maxImagesErrorMessage: `单条回复最多支持 ${MAX_POST_IMAGES} 张图片`,
  });

  const isDirty = isInlineReplyDraftDirty(replyText, uploadQueue.items.length);

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  React.useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const canSubmit =
    !submitting &&
    !uploadQueue.hasUploading &&
    !uploadQueue.hasFailed &&
    (replyText.trim().length > 0 || readyImages.length > 0);

  const submitDraft = React.useCallback(async () => {
    if (submitting || uploadQueue.hasUploading || uploadQueue.hasFailed) return;
    const text = replyText.trim();
    if (!text && readyImages.length === 0) return;

    if (!validateRequiredAlt()) return;

    const succeeded = await onSubmitReply(
      text,
      readyImages.length > 0 ? readyImages : undefined,
    );
    if (succeeded) {
      setReplyText('');
      resetAttachments();
    }
  }, [
    onSubmitReply,
    readyImages,
    replyText,
    resetAttachments,
    submitting,
    uploadQueue.hasFailed,
    uploadQueue.hasUploading,
    validateRequiredAlt,
  ]);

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
          onChange={handleReplyTextChange}
          onSubmitShortcut={handleSubmitShortcut}
          onEscape={handleEscape}
          onPaste={handlePaste}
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

        <ComposerImageAttachments
          fileInputRef={fileInputRef}
          items={uploadQueue.items}
          editingAltId={editingAltId}
          requireAltText={requireAltText}
          highlightMissingAlt={highlightMissingAlt}
          imageError={imageError}
          hasFailed={uploadQueue.hasFailed}
          disabled={submitting}
          remainingSlots={remainingSlots}
          testIdPrefix="reply"
          overlayTestIdPrefix="reply-image"
          altEditorTestIdPrefix="reply-alt"
          fileInputTestId="reply-image-file-input"
          errorTestId="reply-image-error"
          failedHintTestId="reply-image-failed-hint"
          singleImageClassName="max-h-36 object-cover"
          multiImageClassName="h-24 object-cover"
          queueWrapperClassName="mt-2"
          errorClassName="mt-1.5 text-[11px] text-danger-fg"
          onFileInputChange={handleFileInputChange}
          onRemove={handleRemoveImage}
          onRetry={uploadQueue.retryItem}
          onToggleAlt={handleToggleAlt}
          onChangeAlt={uploadQueue.updateItemAlt}
          onDoneAlt={handleDoneAlt}
          onMove={uploadQueue.moveItem}
        />

        {error && (
          <p
            role="alert"
            data-testid="reply-submit-error"
            className="mt-1.5 text-[11px] text-danger-fg"
          >
            {error}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="reply-image-upload-btn"
              disabled={submitting || remainingSlots <= 0}
              onClick={openFilePicker}
              aria-label="添加回复图片"
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>
                图片
                {uploadQueue.items.length > 0
                  ? ` (${uploadQueue.items.length}/${MAX_POST_IMAGES})`
                  : ''}
              </span>
            </button>
            <LazyEmojiPickerPopover
              value={replyText}
              onChange={handleReplyTextChange}
              textareaRef={replyTextareaRef}
              maxLength={1000}
              disabled={submitting}
              variant="compact"
              testIdPrefix="reply-emoji"
            />
            <span
              data-testid="reply-shortcut-hint"
              className="hidden sm:inline text-[11px] text-ink-muted"
            >
              支持 @提及 / #话题 · {submitShortcutLabel} 发送 · Esc 取消
            </span>
            <span
              data-testid="reply-char-count"
              className="text-[11px] tabular-nums text-ink-muted"
            >
              {replyText.length}/1000
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={submitting}
              onClick={onCancel}
              className="h-7 rounded-full px-2.5 text-xs"
            >
              取消
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!canSubmit}
              className="h-7 rounded-full px-3 text-xs"
            >
              {submitting || uploadQueue.hasUploading ? (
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
