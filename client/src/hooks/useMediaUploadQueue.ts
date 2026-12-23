import * as React from 'react';
import {
  type EnqueueFilesResult,
  type InitialMediaImage,
  MAX_POST_IMAGES,
  MAX_UPLOAD_CONCURRENCY,
  type MediaUploadItem,
  MediaUploadQueueController,
} from '@/lib/mediaUploadQueue';

export interface UseMediaUploadQueueOptions {
  initialImages?: InitialMediaImage[];
  maxImages?: number;
  maxConcurrency?: number;
}

export interface UseMediaUploadQueueReturn {
  items: MediaUploadItem[];
  hasUploading: boolean;
  hasCompressing: boolean;
  hasFailed: boolean;
  uploadedCount: number;
  failedCount: number;
  uploadingCount: number;
  enqueueFiles: (files: File[]) => EnqueueFilesResult;
  addExternalUrl: (url: string, alt?: string) => MediaUploadItem | null;
  cancelItem: (id: string) => void;
  removeItem: (id: string) => void;
  retryItem: (id: string) => void;
  replaceItemFile: (id: string, newFile: File) => void;
  moveItem: (id: string, delta: -1 | 1) => void;
  updateItemAlt: (id: string, nextAlt: string) => void;
  abortAll: () => void;
  reset: (initialImages?: InitialMediaImage[]) => void;
}

export function useMediaUploadQueue(
  options: UseMediaUploadQueueOptions = {},
): UseMediaUploadQueueReturn {
  const controllerRef = React.useRef<MediaUploadQueueController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new MediaUploadQueueController({
      initialImages: options.initialImages,
      maxImages: options.maxImages ?? MAX_POST_IMAGES,
      maxConcurrency: options.maxConcurrency ?? MAX_UPLOAD_CONCURRENCY,
    });
  }
  const controller = controllerRef.current;

  const items = React.useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );

  React.useEffect(() => {
    return () => {
      controller.dispose();
    };
  }, [controller]);

  const stats = React.useMemo(() => {
    let hasCompressing = false;
    let uploadingCount = 0;
    let failedCount = 0;
    let uploadedCount = 0;

    for (const item of items) {
      if (item.status === 'compressing') {
        hasCompressing = true;
        uploadingCount += 1;
      } else if (item.status === 'queued' || item.status === 'uploading') {
        uploadingCount += 1;
      } else if (item.status === 'error' || item.status === 'aborted') {
        failedCount += 1;
      } else if (item.status === 'uploaded') {
        uploadedCount += 1;
      }
    }

    return {
      hasCompressing,
      hasUploading: uploadingCount > 0,
      hasFailed: failedCount > 0,
      uploadedCount,
      failedCount,
      uploadingCount,
    };
  }, [items]);

  const enqueueFiles = React.useCallback(
    (files: File[]) => controller.enqueueFiles(files),
    [controller],
  );
  const addExternalUrl = React.useCallback(
    (url: string, alt?: string) => controller.addExternalUrl(url, alt),
    [controller],
  );
  const cancelItem = React.useCallback(
    (id: string) => controller.cancelItem(id),
    [controller],
  );
  const removeItem = React.useCallback(
    (id: string) => controller.removeItem(id),
    [controller],
  );
  const retryItem = React.useCallback(
    (id: string) => controller.retryItem(id),
    [controller],
  );
  const replaceItemFile = React.useCallback(
    (id: string, newFile: File) => controller.replaceItemFile(id, newFile),
    [controller],
  );
  const moveItem = React.useCallback(
    (id: string, delta: -1 | 1) => controller.moveItem(id, delta),
    [controller],
  );
  const updateItemAlt = React.useCallback(
    (id: string, nextAlt: string) => controller.updateItemAlt(id, nextAlt),
    [controller],
  );
  const abortAll = React.useCallback(() => controller.abortAll(), [controller]);
  const reset = React.useCallback(
    (initialImages?: InitialMediaImage[]) => controller.reset(initialImages),
    [controller],
  );

  return {
    items,
    ...stats,
    enqueueFiles,
    addExternalUrl,
    cancelItem,
    removeItem,
    retryItem,
    replaceItemFile,
    moveItem,
    updateItemAlt,
    abortAll,
    reset,
  };
}
