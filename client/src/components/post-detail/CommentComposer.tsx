import { AtSign, ImagePlus, Loader2, Send } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { ComposerImageAttachments } from '@/components/post-detail/ComposerImageAttachments';
import { useComposerImageAttachments } from '@/components/post-detail/useComposerImageAttachments';
import { Button } from '@/components/ui/button';
import { isReduceMotionEnabled } from '@/lib/accessibilityPreferences';
import type { PostImageItem } from '@/lib/api';
import { MAX_POST_IMAGES } from '@/lib/mediaUploadQueue';
import { getSubmitShortcutLabel } from '@/lib/platform';
import {
  type CommentComposerDirtyState,
  computeCommentComposerDirtyState,
} from '@/lib/quickReplyGuard';

export type { CommentComposerDirtyState };

export interface CommentComposerProps {
  submitting: boolean;
  placeholder: string;
  requireAltText?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  focusRequestId?: number;
  onFocusRequestConsumed?: () => void;
  onDirtyStateChange?: (state: CommentComposerDirtyState) => void;
  onSubmitComment: (text: string, images?: PostImageItem[]) => Promise<boolean>;
}

export const CommentComposer = React.memo(function CommentComposer({
  submitting,
  placeholder,
  requireAltText = false,
  textareaRef,
  focusRequestId = 0,
  onFocusRequestConsumed,
  onDirtyStateChange,
  onSubmitComment,
}: CommentComposerProps) {
  const [commentText, setCommentText] = React.useState('');
  const internalTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const commentTextareaRef = textareaRef ?? internalTextareaRef;
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);
  const onFocusRequestConsumedRef = React.useRef(onFocusRequestConsumed);
  onFocusRequestConsumedRef.current = onFocusRequestConsumed;
  const onDirtyStateChangeRef = React.useRef(onDirtyStateChange);
  onDirtyStateChangeRef.current = onDirtyStateChange;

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
    maxImagesErrorMessage: `单条评论最多支持 ${MAX_POST_IMAGES} 张图片`,
  });

  const hasText = commentText.trim().length > 0;
  const imageCount = uploadQueue.items.length;
  const hasUploadingImages =
    uploadQueue.hasUploading || uploadQueue.hasCompressing;
  const hasFailedImages = uploadQueue.hasFailed;

  React.useEffect(() => {
    onDirtyStateChangeRef.current?.(
      computeCommentComposerDirtyState({
        commentText: hasText ? 'x' : '',
        imageCount,
        hasUploadingImages,
        hasFailedImages,
      }),
    );
  }, [hasText, imageCount, hasUploadingImages, hasFailedImages]);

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

  const canSubmit =
    !submitting &&
    !uploadQueue.hasUploading &&
    !uploadQueue.hasFailed &&
    (commentText.trim().length > 0 || readyImages.length > 0);

  const submitDraft = React.useCallback(async () => {
    if (submitting || uploadQueue.hasUploading || uploadQueue.hasFailed) return;
    const text = commentText.trim();
    if (!text && readyImages.length === 0) return;

    if (!validateRequiredAlt()) return;

    const succeeded = await onSubmitComment(
      text,
      readyImages.length > 0 ? readyImages : undefined,
    );
    if (succeeded) {
      setCommentText('');
      resetAttachments();
    }
  }, [
    commentText,
    onSubmitComment,
    readyImages,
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
          onPaste={handlePaste}
          placeholder={placeholder}
          maxLength={1000}
          rows={2}
          minHeight={56}
          maxHeight={200}
          disabled={submitting}
          popoverClassName="mt-14"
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
          testIdPrefix="comment"
          overlayTestIdPrefix="comment-image"
          altEditorTestIdPrefix="comment-alt"
          fileInputTestId="comment-image-file-input"
          errorTestId="comment-image-error"
          failedHintTestId="comment-image-failed-hint"
          singleImageClassName="max-h-44 object-cover"
          multiImageClassName="h-28 object-cover sm:h-32"
          queueWrapperClassName="mt-2.5"
          errorClassName="mt-2 text-xs text-danger-fg"
          onFileInputChange={handleFileInputChange}
          onRemove={handleRemoveImage}
          onRetry={uploadQueue.retryItem}
          onToggleAlt={handleToggleAlt}
          onChangeAlt={uploadQueue.updateItemAlt}
          onDoneAlt={handleDoneAlt}
          onMove={uploadQueue.moveItem}
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <button
              type="button"
              data-testid="comment-image-upload-btn"
              disabled={submitting || remainingSlots <= 0}
              onClick={openFilePicker}
              aria-label="添加图片"
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>
                图片
                {uploadQueue.items.length > 0
                  ? ` (${uploadQueue.items.length}/${MAX_POST_IMAGES})`
                  : ''}
              </span>
            </button>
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
            disabled={!canSubmit}
            className="h-8 shrink-0 rounded-full px-4 text-xs"
          >
            {submitting || uploadQueue.hasUploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {uploadQueue.hasUploading ? '上传中' : '发送'}
          </Button>
        </div>
      </div>
    </form>
  );
});
