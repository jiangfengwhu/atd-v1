import type { PostImageFocus } from '@shared/image-focus';
import * as React from 'react';
import {
  type EnqueueFilesResult,
  type InitialMediaImage,
  MAX_POST_IMAGES,
  MAX_UPLOAD_CONCURRENCY,
  type MediaUploadItem,
  MediaUploadQueueController,
} from '@/lib/mediaUploadQueue';

export interface FrameCoalescedScheduler {
  schedule: () => void;
  cancel: () => void;
}

export function createFrameCoalescedScheduler(
  callback: () => void,
): FrameCoalescedScheduler {
  let rafId: number | null = null;
  let microtaskScheduled = false;
  let generation = 0;

  const flush = (scheduledGen: number) => {
    if (scheduledGen !== generation) return;
    rafId = null;
    microtaskScheduled = false;
    callback();
  };

  return {
    schedule() {
      if (rafId !== null || microtaskScheduled) {
        return;
      }
      const scheduledGen = generation;
      if (typeof globalThis.requestAnimationFrame === 'function') {
        rafId = globalThis.requestAnimationFrame(() => {
          flush(scheduledGen);
        });
      } else {
        microtaskScheduled = true;
        queueMicrotask(() => {
          flush(scheduledGen);
        });
      }
    },
    cancel() {
      generation += 1;
      if (
        rafId !== null &&
        typeof globalThis.cancelAnimationFrame === 'function'
      ) {
        globalThis.cancelAnimationFrame(rafId);
      }
      rafId = null;
      microtaskScheduled = false;
    },
  };
}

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
  updateItemFocus: (id: string, nextFocus: PostImageFocus | undefined) => void;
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

  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      const scheduler = createFrameCoalescedScheduler(onStoreChange);
      const unsubscribe = controller.subscribe(() => {
        scheduler.schedule();
      });
      return () => {
        unsubscribe();
        scheduler.cancel();
      };
    },
    [controller],
  );

  const items = React.useSyncExternalStore(
    subscribe,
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
  const updateItemFocus = React.useCallback(
    (id: string, nextFocus: PostImageFocus | undefined) =>
      controller.updateItemFocus(id, nextFocus),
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
    updateItemFocus,
    abortAll,
    reset,
  };
}
