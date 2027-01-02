import type * as React from 'react';
import { PostImageQueueSection } from '@/components/PostImageQueueSection';
import { MISSING_ALT_ERROR } from '@/components/post-detail/useComposerImageAttachments';
import { shouldRenderOuterImageError } from '@/lib/inlineCommentEditGuard';
import type { MediaUploadItem } from '@/lib/mediaUploadQueue';

export interface ComposerImageAttachmentsProps {
  fileInputRef: React.RefObject<HTMLInputElement>;
  items: MediaUploadItem[];
  editingAltId: string | null;
  requireAltText: boolean;
  highlightMissingAlt: boolean;
  imageError: string | null;
  hasFailed: boolean;
  disabled: boolean;
  remainingSlots: number;
  testIdPrefix: string;
  overlayTestIdPrefix: string;
  altEditorTestIdPrefix: string;
  fileInputTestId: string;
  errorTestId: string;
  failedHintTestId: string;
  singleImageClassName: string;
  multiImageClassName: string;
  queueWrapperClassName: string;
  errorClassName: string;
  onFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onToggleAlt: (id: string) => void;
  onChangeAlt: (id: string, nextAlt: string) => void;
  onDoneAlt: () => void;
  onMove: (id: string, direction: -1 | 1) => void;
}

export function ComposerImageAttachments({
  fileInputRef,
  items,
  editingAltId,
  requireAltText,
  highlightMissingAlt,
  imageError,
  hasFailed,
  disabled,
  remainingSlots,
  testIdPrefix,
  overlayTestIdPrefix,
  altEditorTestIdPrefix,
  fileInputTestId,
  errorTestId,
  failedHintTestId,
  singleImageClassName,
  multiImageClassName,
  queueWrapperClassName,
  errorClassName,
  onFileInputChange,
  onRemove,
  onRetry,
  onToggleAlt,
  onChangeAlt,
  onDoneAlt,
  onMove,
}: ComposerImageAttachmentsProps) {
  const showOuterImageError = shouldRenderOuterImageError({
    items,
    editingAltId,
    requireAltText,
    highlightMissingAlt,
    imageError,
  });

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        data-testid={fileInputTestId}
        className="hidden"
        onChange={onFileInputChange}
        disabled={disabled || remainingSlots <= 0}
      />

      {items.length > 0 && (
        <div className={queueWrapperClassName}>
          <PostImageQueueSection
            items={items}
            editingAltId={editingAltId}
            testIdPrefix={testIdPrefix}
            overlayTestIdPrefix={overlayTestIdPrefix}
            altEditorTestIdPrefix={altEditorTestIdPrefix}
            disabled={disabled}
            requireAltText={requireAltText}
            highlightMissingAlt={highlightMissingAlt}
            altErrorMessage={highlightMissingAlt ? MISSING_ALT_ERROR : null}
            singleImageClassName={singleImageClassName}
            multiImageClassName={multiImageClassName}
            onRemove={onRemove}
            onCancel={onRemove}
            onRetry={onRetry}
            onToggleAlt={onToggleAlt}
            onChangeAlt={onChangeAlt}
            onDoneAlt={onDoneAlt}
            onMove={onMove}
          />
        </div>
      )}

      {showOuterImageError && (
        <p role="alert" data-testid={errorTestId} className={errorClassName}>
          {imageError}
        </p>
      )}

      {!imageError && hasFailed && (
        <p
          role="status"
          data-testid={failedHintTestId}
          className={errorClassName}
        >
          有图片上传失败，请重试或移除后再发送
        </p>
      )}
    </>
  );
}
