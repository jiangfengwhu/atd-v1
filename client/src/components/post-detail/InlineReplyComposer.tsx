import { CornerDownRight, ImagePlus, Loader2 } from 'lucide-react';
import * as React from 'react';
import { LazyEmojiPickerPopover } from '@/components/LazyEmojiPickerPopover';
import { MentionTextarea } from '@/components/MentionTextarea';
import { PostImageQueueSection } from '@/components/PostImageQueueSection';
import { Button } from '@/components/ui/button';
import { useMediaUploadQueue } from '@/hooks/useMediaUploadQueue';
import type { PostImageItem } from '@/lib/api';
import { isSupportedImageFile, MAX_POST_IMAGES } from '@/lib/mediaUploadQueue';
import { getSubmitShortcutLabel } from '@/lib/platform';

export interface InlineReplyComposerProps {
  replyToNickname: string;
  submitting: boolean;
  requireAltText?: boolean;
  onCancel: () => void;
  onSubmitReply: (text: string, images?: PostImageItem[]) => Promise<boolean>;
}

const MISSING_ALT_ERROR =
  '已开启强制图片替代文本（Alt）偏好，请为所有图片填写替代文本后再发送';

export const InlineReplyComposer = React.memo(function InlineReplyComposer({
  replyToNickname,
  submitting,
  requireAltText = false,
  onCancel,
  onSubmitReply,
}: InlineReplyComposerProps) {
  const [replyText, setReplyText] = React.useState('');
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [highlightMissingAlt, setHighlightMissingAlt] = React.useState(false);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const replyTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const submitShortcutLabel = React.useMemo(() => getSubmitShortcutLabel(), []);

  const uploadQueue = useMediaUploadQueue({ maxImages: MAX_POST_IMAGES });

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
          messages.push(`单条回复最多支持 ${MAX_POST_IMAGES} 张图片`);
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
    (replyText.trim().length > 0 || readyImages.length > 0);

  const submitDraft = React.useCallback(async () => {
    if (submitting || uploadQueue.hasUploading || uploadQueue.hasFailed) return;
    const text = replyText.trim();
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

    const succeeded = await onSubmitReply(
      text,
      readyImages.length > 0 ? readyImages : undefined,
    );
    if (succeeded) {
      setReplyText('');
      uploadQueue.reset();
      setEditingAltId(null);
      setHighlightMissingAlt(false);
      setImageError(null);
    }
  }, [
    onSubmitReply,
    readyImages,
    replyText,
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

  const handleSubmitShortcut = React.useCallback(() => {
    void submitDraft();
  }, [submitDraft]);

  const remainingSlots = MAX_POST_IMAGES - uploadQueue.items.length;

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

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          data-testid="reply-image-file-input"
          className="hidden"
          onChange={handleFileInputChange}
          disabled={submitting || remainingSlots <= 0}
        />

        {uploadQueue.items.length > 0 && (
          <div className="mt-2">
            <PostImageQueueSection
              items={uploadQueue.items}
              editingAltId={editingAltId}
              testIdPrefix="reply"
              overlayTestIdPrefix="reply-image"
              altEditorTestIdPrefix="reply-alt"
              disabled={submitting}
              requireAltText={requireAltText}
              highlightMissingAlt={highlightMissingAlt}
              altErrorMessage={highlightMissingAlt ? MISSING_ALT_ERROR : null}
              singleImageClassName="max-h-36 object-cover"
              multiImageClassName="h-24 object-cover"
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
            data-testid="reply-image-error"
            className="mt-1.5 text-[11px] text-danger-fg"
          >
            {imageError}
          </p>
        )}

        {!imageError && uploadQueue.hasFailed && (
          <p
            role="status"
            data-testid="reply-image-failed-hint"
            className="mt-1.5 text-[11px] text-danger-fg"
          >
            有图片上传失败，请重试或移除后再发送
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="reply-image-upload-btn"
              disabled={submitting || remainingSlots <= 0}
              onClick={() => fileInputRef.current?.click()}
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
