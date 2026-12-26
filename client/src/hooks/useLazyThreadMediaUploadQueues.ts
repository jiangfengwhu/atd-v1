import type { PostImageFocus } from '@shared/image-focus';
import * as React from 'react';
import type {
  EnqueueFilesResult,
  InitialMediaImage,
  MediaUploadItem,
  MediaUploadQueueController,
} from '@/lib/mediaUploadQueue';

const EMPTY_MEDIA_ITEMS: MediaUploadItem[] = [];

const EMPTY_ENQUEUE_RESULT: EnqueueFilesResult = {
  addedIds: [],
  rejectedOversizedCount: 0,
  oversizedGifMessages: [],
  truncatedCount: 0,
};

let mediaUploadQueueModulePromise: Promise<
  typeof import('@/lib/mediaUploadQueue')
> | null = null;

export function loadMediaUploadQueueModule(): Promise<
  typeof import('@/lib/mediaUploadQueue')
> {
  if (!mediaUploadQueueModulePromise) {
    mediaUploadQueueModulePromise = import('@/lib/mediaUploadQueue').catch(
      (err) => {
        mediaUploadQueueModulePromise = null;
        throw err;
      },
    );
  }
  return mediaUploadQueueModulePromise;
}

export interface LazyThreadMediaUploadQueuesOptions {
  maxImages?: number;
  maxConcurrency?: number;
}

export interface LazyThreadMediaUploadQueuesReturn {
  preload: () => void;
  getItems: (postId: string) => MediaUploadItem[];
  enqueueFiles: (postId: string, files: File[]) => Promise<EnqueueFilesResult>;
  removeItem: (postId: string, itemId: string) => void;
  retryItem: (postId: string, itemId: string) => void;
  replaceItemFile: (postId: string, itemId: string, newFile: File) => void;
  moveItem: (postId: string, itemId: string, delta: -1 | 1) => void;
  updateItemAlt: (postId: string, itemId: string, nextAlt: string) => void;
  updateItemFocus: (
    postId: string,
    itemId: string,
    nextFocus: PostImageFocus | undefined,
  ) => void;
  resetPost: (postId: string, initialImages?: InitialMediaImage[]) => void;
  disposePost: (postId: string) => void;
  disposeAll: () => void;
}

export function useLazyThreadMediaUploadQueues(
  options: LazyThreadMediaUploadQueuesOptions = {},
): LazyThreadMediaUploadQueuesReturn {
  const maxImages = options.maxImages ?? 4;
  const maxConcurrency = options.maxConcurrency ?? 2;

  const controllersRef = React.useRef<
    Map<
      string,
      { controller: MediaUploadQueueController; unsubscribe: () => void }
    >
  >(new Map());
  const postResetGenRef = React.useRef<Map<string, number>>(new Map());
  const globalResetGenRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  const [, forceUpdate] = React.useReducer((c: number) => c + 1, 0);

  const rafIdRef = React.useRef<number | null>(null);
  const microtaskScheduledRef = React.useRef(false);
  const scheduleGenRef = React.useRef(0);

  const scheduleRender = React.useCallback(() => {
    if (rafIdRef.current !== null || microtaskScheduledRef.current) return;
    const gen = scheduleGenRef.current;
    const flush = () => {
      if (gen !== scheduleGenRef.current || !mountedRef.current) return;
      rafIdRef.current = null;
      microtaskScheduledRef.current = false;
      forceUpdate();
    };
    if (typeof globalThis.requestAnimationFrame === 'function') {
      rafIdRef.current = globalThis.requestAnimationFrame(flush);
    } else {
      microtaskScheduledRef.current = true;
      queueMicrotask(flush);
    }
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    const map = controllersRef.current;
    return () => {
      mountedRef.current = false;
      scheduleGenRef.current += 1;
      if (
        rafIdRef.current !== null &&
        typeof globalThis.cancelAnimationFrame === 'function'
      ) {
        globalThis.cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = null;
      microtaskScheduledRef.current = false;
      for (const entry of map.values()) {
        entry.unsubscribe();
        entry.controller.dispose();
      }
      map.clear();
    };
  }, []);

  const getOrCreateControllerWithModule = React.useCallback(
    (
      postId: string,
      mod: typeof import('@/lib/mediaUploadQueue'),
    ): MediaUploadQueueController => {
      const existing = controllersRef.current.get(postId);
      if (existing) {
        return existing.controller;
      }
      const controller = new mod.MediaUploadQueueController({
        maxImages,
        maxConcurrency,
      });
      const unsubscribe = controller.subscribe(() => {
        scheduleRender();
      });
      controllersRef.current.set(postId, { controller, unsubscribe });
      return controller;
    },
    [maxImages, maxConcurrency, scheduleRender],
  );

  const preload = React.useCallback(() => {
    void loadMediaUploadQueueModule().catch(() => undefined);
  }, []);

  const getItems = React.useCallback((postId: string): MediaUploadItem[] => {
    return (
      controllersRef.current.get(postId)?.controller.getSnapshot() ??
      EMPTY_MEDIA_ITEMS
    );
  }, []);

  const enqueueFiles = React.useCallback(
    async (postId: string, files: File[]): Promise<EnqueueFilesResult> => {
      const existing = controllersRef.current.get(postId);
      if (existing) {
        return existing.controller.enqueueFiles(files);
      }
      const postGen = postResetGenRef.current.get(postId) ?? 0;
      const globalGen = globalResetGenRef.current;
      const mod = await loadMediaUploadQueueModule();
      if (
        !mountedRef.current ||
        globalResetGenRef.current !== globalGen ||
        (postResetGenRef.current.get(postId) ?? 0) !== postGen
      ) {
        return EMPTY_ENQUEUE_RESULT;
      }
      const controller = getOrCreateControllerWithModule(postId, mod);
      const result = controller.enqueueFiles(files);
      forceUpdate();
      return result;
    },
    [getOrCreateControllerWithModule],
  );

  const removeItem = React.useCallback((postId: string, itemId: string) => {
    controllersRef.current.get(postId)?.controller.removeItem(itemId);
  }, []);

  const retryItem = React.useCallback((postId: string, itemId: string) => {
    controllersRef.current.get(postId)?.controller.retryItem(itemId);
  }, []);

  const replaceItemFile = React.useCallback(
    (postId: string, itemId: string, newFile: File) => {
      controllersRef.current
        .get(postId)
        ?.controller.replaceItemFile(itemId, newFile);
    },
    [],
  );

  const moveItem = React.useCallback(
    (postId: string, itemId: string, delta: -1 | 1) => {
      controllersRef.current.get(postId)?.controller.moveItem(itemId, delta);
    },
    [],
  );

  const updateItemAlt = React.useCallback(
    (postId: string, itemId: string, nextAlt: string) => {
      controllersRef.current
        .get(postId)
        ?.controller.updateItemAlt(itemId, nextAlt);
    },
    [],
  );

  const updateItemFocus = React.useCallback(
    (postId: string, itemId: string, nextFocus: PostImageFocus | undefined) => {
      controllersRef.current
        .get(postId)
        ?.controller.updateItemFocus(itemId, nextFocus);
    },
    [],
  );

  const resetPost = React.useCallback(
    (postId: string, initialImages?: InitialMediaImage[]) => {
      const nextGen = (postResetGenRef.current.get(postId) ?? 0) + 1;
      postResetGenRef.current.set(postId, nextGen);

      const existing = controllersRef.current.get(postId);
      if (!initialImages || initialImages.length === 0) {
        if (existing) {
          existing.controller.reset([]);
        }
        return;
      }

      if (existing) {
        existing.controller.reset(initialImages);
        return;
      }

      const globalGen = globalResetGenRef.current;
      void loadMediaUploadQueueModule()
        .then((mod) => {
          if (
            !mountedRef.current ||
            globalResetGenRef.current !== globalGen ||
            (postResetGenRef.current.get(postId) ?? 0) !== nextGen
          ) {
            return;
          }
          const controller = getOrCreateControllerWithModule(postId, mod);
          controller.reset(initialImages);
          forceUpdate();
        })
        .catch(() => undefined);
    },
    [getOrCreateControllerWithModule],
  );

  const disposePost = React.useCallback((postId: string) => {
    postResetGenRef.current.set(
      postId,
      (postResetGenRef.current.get(postId) ?? 0) + 1,
    );
    const entry = controllersRef.current.get(postId);
    if (!entry) return;
    entry.unsubscribe();
    entry.controller.dispose();
    controllersRef.current.delete(postId);
    forceUpdate();
  }, []);

  const disposeAll = React.useCallback(() => {
    globalResetGenRef.current += 1;
    if (controllersRef.current.size === 0) return;
    for (const entry of controllersRef.current.values()) {
      entry.unsubscribe();
      entry.controller.dispose();
    }
    controllersRef.current.clear();
    forceUpdate();
  }, []);

  return {
    preload,
    getItems,
    enqueueFiles,
    removeItem,
    retryItem,
    replaceItemFile,
    moveItem,
    updateItemAlt,
    updateItemFocus,
    resetPost,
    disposePost,
    disposeAll,
  };
}
