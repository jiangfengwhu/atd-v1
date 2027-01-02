import * as React from 'react';
import {
  type UseMediaUploadQueueReturn,
  useMediaUploadQueue,
} from '@/hooks/useMediaUploadQueue';
import type { PostImageItem } from '@/lib/api';
import {
  MISSING_ALT_ERROR,
  resolveImageErrorAfterRemove,
} from '@/lib/inlineCommentEditGuard';
import { isSupportedImageFile, MAX_POST_IMAGES } from '@/lib/mediaUploadQueue';

export { MISSING_ALT_ERROR };

export interface UseComposerImageAttachmentsOptions {
  requireAltText: boolean;
  maxImagesErrorMessage: string;
  maxImages?: number;
}

export interface UseComposerImageAttachmentsReturn {
  uploadQueue: UseMediaUploadQueueReturn;
  fileInputRef: React.RefObject<HTMLInputElement>;
  editingAltId: string | null;
  highlightMissingAlt: boolean;
  imageError: string | null;
  readyImages: PostImageItem[];
  remainingSlots: number;
  enqueueImageFiles: (files: File[]) => void;
  handleFileInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handlePaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  handleRemoveImage: (id: string) => void;
  handleToggleAlt: (id: string) => void;
  handleDoneAlt: () => void;
  openFilePicker: () => void;
  validateRequiredAlt: () => boolean;
  resetAttachments: () => void;
}

export function useComposerImageAttachments({
  requireAltText,
  maxImagesErrorMessage,
  maxImages = MAX_POST_IMAGES,
}: UseComposerImageAttachmentsOptions): UseComposerImageAttachmentsReturn {
  const [editingAltId, setEditingAltId] = React.useState<string | null>(null);
  const [highlightMissingAlt, setHighlightMissingAlt] = React.useState(false);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const uploadQueue = useMediaUploadQueue({ maxImages });
  const {
    items,
    enqueueFiles: queueEnqueueFiles,
    removeItem: queueRemoveItem,
    reset: queueReset,
  } = uploadQueue;

  React.useEffect(() => {
    if (!requireAltText) {
      setHighlightMissingAlt(false);
    }
  }, [requireAltText]);

  const readyImages = React.useMemo<PostImageItem[]>(
    () =>
      items
        .filter(
          (item) => item.status === 'uploaded' && Boolean(item.uploadedUrl),
        )
        .map((item) => ({
          url: item.uploadedUrl as string,
          alt: item.alt.trim(),
          ...(item.focus ? { focus: item.focus } : {}),
        })),
    [items],
  );

  const hasMissingRequiredAlt = React.useMemo(
    () =>
      requireAltText &&
      items.some((item) => item.status === 'uploaded' && !item.alt.trim()),
    [requireAltText, items],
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
        const result = queueEnqueueFiles(supported);
        if (result.oversizedGifMessages.length > 0) {
          messages.push(result.oversizedGifMessages[0]);
        }
        if (result.rejectedOversizedCount > 0) {
          messages.push('部分图片超过大小限制，已跳过');
        }
        if (result.truncatedCount > 0) {
          messages.push(maxImagesErrorMessage);
        }
      }
      setImageError(messages.length > 0 ? messages.join('；') : null);
    },
    [maxImagesErrorMessage, queueEnqueueFiles],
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
      const remainingItems = items.filter((item) => item.id !== id);
      queueRemoveItem(id);
      setEditingAltId((prev) => (prev === id ? null : prev));
      setImageError((prev) =>
        resolveImageErrorAfterRemove({
          currentError: prev,
          remainingItems,
          requireAltText,
          highlightMissingAlt,
        }),
      );
    },
    [highlightMissingAlt, items, queueRemoveItem, requireAltText],
  );

  const handleToggleAlt = React.useCallback((id: string) => {
    setEditingAltId((prev) => (prev === id ? null : id));
  }, []);

  const handleDoneAlt = React.useCallback(() => {
    setEditingAltId(null);
  }, []);

  const openFilePicker = React.useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const validateRequiredAlt = React.useCallback((): boolean => {
    if (!requireAltText) return true;
    const firstMissing = items.find(
      (item) => item.status === 'uploaded' && !item.alt.trim(),
    );
    if (firstMissing) {
      setHighlightMissingAlt(true);
      setEditingAltId(firstMissing.id);
      setImageError(MISSING_ALT_ERROR);
      return false;
    }
    return true;
  }, [items, requireAltText]);

  const resetAttachments = React.useCallback(() => {
    queueReset();
    setEditingAltId(null);
    setHighlightMissingAlt(false);
    setImageError(null);
  }, [queueReset]);

  const remainingSlots = maxImages - items.length;

  return {
    uploadQueue,
    fileInputRef,
    editingAltId,
    highlightMissingAlt,
    imageError,
    readyImages,
    remainingSlots,
    enqueueImageFiles,
    handleFileInputChange,
    handlePaste,
    handleRemoveImage,
    handleToggleAlt,
    handleDoneAlt,
    openFilePicker,
    validateRequiredAlt,
    resetAttachments,
  };
}
