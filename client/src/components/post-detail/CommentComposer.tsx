import { AtSign, ImagePlus, Loader2, Send } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { PostImageQueueSection } from '@/components/PostImageQueueSection';
import { Button } from '@/components/ui/button';
import { useMediaUploadQueue } from '@/hooks/useMediaUploadQueue';
import { isReduceMotionEnabled } from '@/lib/accessibilityPreferences';
import type { PostImageItem } from '@/lib/api';
import { isSupportedImageFile, MAX_POST_IMAGES } from '@/lib/mediaUploadQueue';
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

const MISSING_ALT_ERROR =
  '已开启强制图片替代文本（Alt）偏好，请为所有图片填写替代文本后再发送';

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
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [highlightMissingAlt, setHighlightMissingAlt] = React.useState(false);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const internalTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const commentTextareaRef = textareaRef ?? internalTextareaRef;
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);
  const onFocusRequestConsumedRef = React.useRef(onFocusRequestConsumed);
  onFocusRequestConsumedRef.current = onFocusRequestConsumed;
  const onDirtyStateChangeRef = React.useRef(onDirtyStateChange);
  onDirtyStateChangeRef.current = onDirtyStateChange;

  const uploadQueue = useMediaUploadQueue({ maxImages: MAX_POST_IMAGES });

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
    if (!requireAltText) {
      setHighlightMissingAlt(false);
    }
  }, [requireAltText]);

  const readyImages = React.useMemo<PostImageItem[]>(
    () =>
      uploadQueue.items
        .filter(
          (item) => item.status === 'uploaded' && Boolean(item.uploadedUrl),
        )
        .map((item) => ({
          url: item.uploadedUrl as string,
          alt: item.alt.trim(),
          ...(item.focus ? { focus: item.focus } : {}),
        })),
    [uploadQueue.items],
  );

  const hasMissingRequiredAlt = React.useMemo(
    () =>
      requireAltText &&
      uploadQueue.items.some(
        (item) => item.status === 'uploaded' && !item.alt.trim(),
      ),
    [requireAltText, uploadQueue.items],
  );

  React.useEffect(() => {
    if (!hasMissingRequiredAlt && highlightMissingAlt) {
      setHighlightMissingAlt(false);
      if (imageError === MISSING_ALT_ERROR) {
        setImageError(null);
      }
    }
  }, [hasMissingRequiredAlt, highlightMissingAlt, imageError]);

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

  const enqueueImageFiles = React.useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const supported: File[] = [];
      let unsupportedCount = 0;
      for (const file of files) {
        if (isSupportedImageFile(file)) {
          supported.push(file);
        } else {
          unsupportedCount += 1;
        }
      }
      const messages: string[] = [];
      if (unsupportedCount > 0) {
        messages.push('仅支持 PNG、JPEG、WebP 或 GIF 格式图片');
      }
      if (supported.length > 0) {
        const result = uploadQueue.enqueueFiles(supported);
        if (result.oversizedGifMessages.length > 0) {
          messages.push(result.oversizedGifMessages[0]);
        }
        if (result.rejectedOversizedCount > 0) {
          messages.push('部分图片超过大小限制，已跳过');
        }
        if (result.truncatedCount > 0) {
          messages.push(`单条评论最多支持 ${MAX_POST_IMAGES} 张图片`);
        }
      }
      setImageError(messages.length > 0 ? messages.join('；') : null);
    },
    [uploadQueue],
  );

  const handleFileInputChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      enqueueImageFiles(files);
    },
    [enqueueImageFiles],
  );

  const handlePaste = React.useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const clipboardItems = Array.from(e.clipboardData?.items ?? []);
      const imageFiles: File[] = [];
      for (const item of clipboardItems) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        enqueueImageFiles(imageFiles);
      }
    },
    [enqueueImageFiles],
  );

  const handleRemoveImage = React.useCallback(
    (id: string) => {
      uploadQueue.removeItem(id);
      setEditingAltId((prev) => (prev === id ? null : prev));
      setImageError(null);
    },
    [uploadQueue],
  );

  const handleToggleAlt = React.useCallback((id: string) => {
    setEditingAltId((prev) => (prev === id ? null : id));
  }, []);

  const canSubmit =
    !submitting &&
    !uploadQueue.hasUploading &&
    !uploadQueue.hasFailed &&
    (commentText.trim().length > 0 || readyImages.length > 0);

  const submitDraft = React.useCallback(async () => {
    if (submitting || uploadQueue.hasUploading || uploadQueue.hasFailed) return;
    const text = commentText.trim();
    if (!text && readyImages.length === 0) return;

    if (requireAltText) {
      const firstMissing = uploadQueue.items.find(
        (item) => item.status === 'uploaded' && !item.alt.trim(),
      );
      if (firstMissing) {
        setHighlightMissingAlt(true);
        setEditingAltId(firstMissing.id);
        setImageError(MISSING_ALT_ERROR);
        return;
      }
    }

    const succeeded = await onSubmitComment(
      text,
      readyImages.length > 0 ? readyImages : undefined,
    );
    if (succeeded) {
      setCommentText('');
      uploadQueue.reset();
      setEditingAltId(null);
      setHighlightMissingAlt(false);
      setImageError(null);
    }
  }, [
    commentText,
    onSubmitComment,
    readyImages,
    requireAltText,
    submitting,
    uploadQueue,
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

  const remainingSlots = MAX_POST_IMAGES - uploadQueue.items.length;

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

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          data-testid="comment-image-file-input"
          className="hidden"
          onChange={handleFileInputChange}
          disabled={submitting || remainingSlots <= 0}
        />

        {uploadQueue.items.length > 0 && (
          <div className="mt-2.5">
            <PostImageQueueSection
              items={uploadQueue.items}
              editingAltId={editingAltId}
              testIdPrefix="comment"
              overlayTestIdPrefix="comment-image"
              altEditorTestIdPrefix="comment-alt"
              disabled={submitting}
              requireAltText={requireAltText}
              highlightMissingAlt={highlightMissingAlt}
              altErrorMessage={highlightMissingAlt ? MISSING_ALT_ERROR : null}
              singleImageClassName="max-h-44 object-cover"
              multiImageClassName="h-28 object-cover sm:h-32"
              onRemove={handleRemoveImage}
              onCancel={handleRemoveImage}
              onRetry={uploadQueue.retryItem}
              onToggleAlt={handleToggleAlt}
              onChangeAlt={uploadQueue.updateItemAlt}
              onDoneAlt={() => setEditingAltId(null)}
              onMove={uploadQueue.moveItem}
            />
          </div>
        )}

        {imageError && (
          <p
            role="alert"
            data-testid="comment-image-error"
            className="mt-2 text-xs text-danger-fg"
          >
            {imageError}
          </p>
        )}

        {!imageError && uploadQueue.hasFailed && (
          <p
            role="status"
            data-testid="comment-image-failed-hint"
            className="mt-2 text-xs text-danger-fg"
          >
            有图片上传失败，请重试或移除后再发送
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <button
              type="button"
              data-testid="comment-image-upload-btn"
              disabled={submitting || remainingSlots <= 0}
              onClick={() => fileInputRef.current?.click()}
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
