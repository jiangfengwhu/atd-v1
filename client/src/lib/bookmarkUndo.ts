import { ApiError } from '@/lib/apiClient';
import type { PostItem } from '@/lib/apiTypes';
import type {
  ToggleBookmarkOptions,
  ToggleBookmarkResponse,
} from '@/lib/feedApi';

export interface UnbookmarkSnapshot {
  post: PostItem;
  index: number;
  removedCollectionIds: string[];
}

export function insertPostAtIndex(
  items: PostItem[],
  post: PostItem,
  index: number,
): { items: PostItem[]; inserted: boolean } {
  const existingIdx = items.findIndex((item) => item.id === post.id);
  if (existingIdx >= 0) {
    const next = [...items];
    next[existingIdx] = post;
    return { items: next, inserted: false };
  }
  const safeIndex = Math.max(0, Math.min(index, items.length));
  return {
    items: [...items.slice(0, safeIndex), post, ...items.slice(safeIndex)],
    inserted: true,
  };
}

export function formatUnbookmarkToastMessage(
  removedCollectionIds: readonly string[],
): string {
  return removedCollectionIds.length > 0
    ? '已取消收藏，并移出所属收藏夹'
    : '已取消收藏';
}

export function formatRestoreBookmarkToastMessage(
  restoredCollectionIds: readonly string[],
): string {
  return restoredCollectionIds.length > 0
    ? '已恢复收藏与收藏夹归属'
    : '已恢复收藏';
}

export function shouldRestorePostIntoCollectionFilter(
  activeCollectionId: string,
  restoredCollectionIds: readonly string[],
): boolean {
  if (!activeCollectionId) {
    return true;
  }
  if (activeCollectionId === 'uncategorized') {
    return restoredCollectionIds.length === 0;
  }
  return restoredCollectionIds.includes(activeCollectionId);
}

export interface UndoUnbookmarkHandlerOptions {
  postId: string;
  removedCollectionIds: string[];
  inFlightIds: Set<string>;
  restoreBookmark: (
    postId: string,
    options?: ToggleBookmarkOptions,
  ) => Promise<ToggleBookmarkResponse>;
  onRestored: (
    res: ToggleBookmarkResponse,
    restoredCollectionIds: string[],
  ) => void;
  onError: (message: string) => void;
  fallbackErrorMessage?: string;
}

export function createUndoUnbookmarkHandler({
  postId,
  removedCollectionIds,
  inFlightIds,
  restoreBookmark,
  onRestored,
  onError,
  fallbackErrorMessage = '恢复收藏失败，请稍后重试',
}: UndoUnbookmarkHandlerOptions): () => Promise<void> {
  return async () => {
    if (inFlightIds.has(postId)) {
      return;
    }
    inFlightIds.add(postId);
    try {
      const res = await restoreBookmark(postId, {
        restoreCollectionIds: removedCollectionIds,
      });
      if (!res.bookmarked) {
        onError(fallbackErrorMessage);
        return;
      }
      const restoredIds = res.restoredCollectionIds ?? removedCollectionIds;
      onRestored(res, restoredIds);
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        return;
      }
      const message =
        err instanceof ApiError && err.message
          ? err.message
          : fallbackErrorMessage;
      onError(message);
    } finally {
      inFlightIds.delete(postId);
    }
  };
}
