import * as React from 'react';
import { MediaUploadStatusOverlay } from '@/components/MediaUploadStatusOverlay';
import { PostImageAltEditor } from '@/components/PostImageAltEditor';
import { PostImageQueueGrid } from '@/components/PostImageQueueGrid';
import type { MediaUploadItem } from '@/lib/mediaUploadQueue';

export function isMediaUploadItemFailed(item: MediaUploadItem): boolean {
  return item.status === 'error' || item.status === 'aborted';
}

export function isMediaUploadItemUploading(item: MediaUploadItem): boolean {
  return (
    item.status === 'queued' ||
    item.status === 'compressing' ||
    item.status === 'uploading'
  );
}

export interface PostImageQueueSectionProps {
  items: MediaUploadItem[];
  editingAltId: string | null;
  testIdPrefix: 'composer' | 'edit';
  overlayTestIdPrefix?: 'composer-image' | 'edit-image';
  altEditorTestIdPrefix?: string;
  disabled?: boolean;
  removeDisabled?: boolean;
  requireAltText?: boolean;
  highlightMissingAlt?: boolean;
  altErrorMessage?: string | null;
  itemClassName?: string;
  singleImageClassName?: string;
  multiImageClassName?: string;
  getImageAlt?: (item: MediaUploadItem, index: number) => string;
  getRemoveAriaLabel?: (index: number) => string;
  renderTopRightExtra?: (
    item: MediaUploadItem,
    index: number,
  ) => React.ReactNode;
  onRemove: (id: string) => void;
  onCancel?: (id: string) => void;
  onRetry: (id: string) => void;
  onCrop?: (id: string) => void;
  onEditFocus?: (id: string) => void;
  onToggleAlt: (id: string) => void;
  onChangeAlt: (id: string, nextAlt: string) => void;
  onDoneAlt: () => void;
  onMove: (id: string, direction: -1 | 1) => void;
}

export function PostImageQueueSection({
  items,
  editingAltId,
  testIdPrefix,
  overlayTestIdPrefix,
  altEditorTestIdPrefix,
  disabled = false,
  removeDisabled,
  requireAltText = false,
  highlightMissingAlt = false,
  altErrorMessage = null,
  itemClassName,
  singleImageClassName,
  multiImageClassName,
  getImageAlt,
  getRemoveAriaLabel,
  renderTopRightExtra,
  onRemove,
  onCancel,
  onRetry,
  onCrop,
  onEditFocus,
  onToggleAlt,
  onChangeAlt,
  onDoneAlt,
  onMove,
}: PostImageQueueSectionProps) {
  const editingAltIndex = React.useMemo(
    () =>
      editingAltId ? items.findIndex((item) => item.id === editingAltId) : -1,
    [editingAltId, items],
  );
  const editingAltItem = editingAltIndex >= 0 ? items[editingAltIndex] : null;

  if (items.length === 0) {
    return null;
  }

  const resolvedOverlayPrefix = overlayTestIdPrefix ?? `${testIdPrefix}-image`;
  const resolvedAltPrefix = altEditorTestIdPrefix ?? `${testIdPrefix}-alt`;

  return (
    <div className="space-y-2">
      <PostImageQueueGrid
        items={items}
        getImageSrc={(item) => item.previewUrl}
        getImageAlt={getImageAlt}
        editingAltId={editingAltId}
        testIdPrefix={testIdPrefix}
        disabled={disabled}
        removeDisabled={removeDisabled}
        requireAltText={requireAltText}
        highlightMissingAlt={highlightMissingAlt}
        itemClassName={itemClassName}
        singleImageClassName={singleImageClassName}
        multiImageClassName={multiImageClassName}
        getRemoveAriaLabel={getRemoveAriaLabel}
        getItemUploadStatus={(item) => item.status}
        isItemFailed={isMediaUploadItemFailed}
        isItemUploading={isMediaUploadItemUploading}
        renderTopLeft={(item) =>
          item.autoCompressedSize && item.status === 'uploaded' ? (
            <span
              data-testid="image-compression-badge"
              className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
            >
              已自动压缩至 {item.autoCompressedSize}
            </span>
          ) : null
        }
        renderOverlay={(item, idx) => (
          <MediaUploadStatusOverlay
            item={item}
            index={idx}
            testIdPrefix={resolvedOverlayPrefix}
            onCancel={onCancel ?? onRemove}
            onRetry={onRetry}
            onCrop={onCrop}
          />
        )}
        renderTopRightExtra={renderTopRightExtra}
        onRemove={onRemove}
        onToggleAlt={onToggleAlt}
        onEditFocus={onEditFocus}
        onMove={onMove}
      />

      {editingAltItem && (
        <PostImageAltEditor
          inputId={`${testIdPrefix}-alt-input-${editingAltItem.id}`}
          label={`图 ${editingAltIndex + 1} / ${items.length} 的 Alt 描述`}
          value={editingAltItem.alt}
          onChange={(nextAlt) => onChangeAlt(editingAltItem.id, nextAlt)}
          onDone={onDoneAlt}
          disabled={disabled}
          required={requireAltText}
          errorMessage={
            requireAltText && !editingAltItem.alt.trim()
              ? altErrorMessage
              : null
          }
          editorTestId={`${resolvedAltPrefix}-editor`}
          charCountTestId={`${resolvedAltPrefix}-char-count`}
          textareaTestId={`${resolvedAltPrefix}-textarea`}
          clearButtonTestId={`${resolvedAltPrefix}-clear-btn`}
          doneButtonTestId={`${resolvedAltPrefix}-done-btn`}
        />
      )}
    </div>
  );
}
