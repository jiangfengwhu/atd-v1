import { FolderPlus } from 'lucide-react';
import * as React from 'react';
import { MembershipPickerDialogBody } from '@/components/MembershipPickerDialogBody';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { BookmarkCollectionItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  addPostToBookmarkCollection,
  createBookmarkCollection,
  getBookmarkCollectionMemberships,
  removePostFromBookmarkCollection,
} from '@/lib/feedApi';
import { isLatestActiveRequest } from '@/lib/requestSeqGuard';

const MAX_COLLECTION_NAME_LENGTH = 30;
const MAX_COLLECTIONS_PER_USER = 20;

export type BookmarkCollectionMembershipItem = BookmarkCollectionItem & {
  hasPost: boolean;
};

export interface BookmarkCollectionPickerDialogBodyProps {
  postPreview?: string;
  collections: BookmarkCollectionMembershipItem[];
  loading: boolean;
  error: string | null;
  loadFailed?: boolean;
  togglingId: string | null;
  newName: string;
  creating: boolean;
  onNewNameChange: (value: string) => void;
  onQuickCreate: (e: React.FormEvent) => void;
  onToggleCollection: (item: BookmarkCollectionMembershipItem) => void;
  onRetryLoad: () => void;
  onClose?: () => void;
}

export function BookmarkCollectionPickerDialogBody({
  postPreview,
  collections,
  loading,
  error,
  loadFailed,
  togglingId,
  newName,
  creating,
  onNewNameChange,
  onQuickCreate,
  onToggleCollection,
  onRetryLoad,
  onClose,
}: BookmarkCollectionPickerDialogBodyProps) {
  const pickerItems = React.useMemo(
    () => collections.map((item) => ({ ...item, isSelected: item.hasPost })),
    [collections],
  );

  return (
    <MembershipPickerDialogBody
      headerIcon={<FolderPlus className="h-5 w-5" />}
      title="整理到收藏夹"
      description="一条收藏动态可同时归属多个私密收藏夹，移出收藏夹不会取消原动态的收藏状态。"
      topSlot={
        postPreview ? (
          <p className="line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/70 px-3 py-2 text-xs text-ink-secondary">
            {postPreview}
          </p>
        ) : undefined
      }
      items={pickerItems}
      loading={loading}
      error={error}
      loadFailed={loadFailed}
      togglingId={togglingId}
      newItemName={newName}
      creating={creating}
      maxNameLength={MAX_COLLECTION_NAME_LENGTH}
      maxItems={MAX_COLLECTIONS_PER_USER}
      createPlaceholder="输入名称新建私密收藏夹并加入..."
      limitReachedText={`已达收藏夹上限（最多 ${MAX_COLLECTIONS_PER_USER} 个），如需新建请先删除不常用的收藏夹。`}
      loadErrorHint="请重试加载你的私密收藏夹，避免遗漏已有收藏夹或误判收藏夹上限"
      emptyTitle="还没有创建任何收藏夹"
      emptyDescription="在上方输入名称（如「AI」「前端」「架构」）即可快速新建并加入"
      testIds={{
        newNameInput: 'picker-new-collection-input',
        createButton: 'picker-create-collection-btn',
        limitHint: 'picker-limit-hint',
        errorState: 'picker-error-state',
        retryButton: 'picker-retry-btn',
        emptyState: 'picker-empty-state',
        itemRow: (id) => `picker-collection-row-${id}`,
      }}
      onNewItemNameChange={onNewNameChange}
      onQuickCreate={onQuickCreate}
      onToggleItem={onToggleCollection}
      onRetryLoad={onRetryLoad}
      renderItemHeaderMeta={(item) => (
        <span className="shrink-0 text-[11px] tabular-nums text-ink-muted">
          {item.itemsCount} 条
        </span>
      )}
      renderItemSubtext={(item) =>
        item.description ? (
          <p className="mt-0.5 truncate text-[11px] text-ink-muted">
            {item.description}
          </p>
        ) : null
      }
      footer={{
        loadErrorText: '暂未获取到收藏夹数量',
        countText: (count, max) => `已创建 ${count} / ${max} 个私密收藏夹`,
        onClose,
        closeLabel: '完成',
      }}
      loadingContainerClassName="flex h-36 items-center justify-center"
      loadingSpinnerClassName="h-5 w-5 animate-spin text-accent-text"
      emptyContainerClassName="rounded-xl border border-dashed border-line-strong bg-surface-muted/50 px-4 py-8 text-center"
      emptyTitleClassName="text-xs font-semibold text-ink-primary"
      rowPaddingClassName="px-3"
      selectedRowClassName="border-accent/40 bg-accent-soft/60 text-ink-primary"
      unselectedRowClassName="border-line-subtle bg-surface hover:border-line-strong hover:bg-surface-muted/60"
    />
  );
}

export interface QuickCreateBookmarkCollectionDeps {
  createCollection: (payload: {
    name: string;
  }) => Promise<{ collection: BookmarkCollectionItem }>;
  addPost: (
    collectionId: string,
    postId: string,
  ) => Promise<{
    itemsCount: number;
    autoBookmarked?: boolean;
    bookmarksCount?: number;
  }>;
}

export async function executeQuickCreateBookmarkCollection(params: {
  name: string;
  postId: string;
  deps: QuickCreateBookmarkCollectionDeps;
  onCreated: (item: BookmarkCollectionMembershipItem) => void;
  onAdded: (
    collection: BookmarkCollectionItem,
    added: {
      itemsCount: number;
      autoBookmarked?: boolean;
      bookmarksCount?: number;
    },
  ) => void;
  onError: (message: string) => void;
}): Promise<
  | { ok: true; collection: BookmarkCollectionItem }
  | { ok: false; stage: 'create' }
  | { ok: false; stage: 'add'; collection: BookmarkCollectionItem }
> {
  const { name, postId, deps, onCreated, onAdded, onError } = params;
  let createdCollection: BookmarkCollectionItem;
  try {
    const created = await deps.createCollection({ name });
    createdCollection = created.collection;
  } catch (err) {
    onError(err instanceof ApiError ? err.message : '新建收藏夹失败');
    return { ok: false, stage: 'create' };
  }

  onCreated({
    ...createdCollection,
    hasPost: false,
  });

  try {
    const added = await deps.addPost(createdCollection.id, postId);
    onAdded(createdCollection, added);
    return { ok: true, collection: createdCollection };
  } catch (err) {
    const detail = err instanceof ApiError ? err.message : '加入动态失败';
    onError(
      `已创建收藏夹「${createdCollection.name}」，但加入当前动态失败（${detail}），可直接点击下方收藏夹重试`,
    );
    return { ok: false, stage: 'add', collection: createdCollection };
  }
}

interface BookmarkCollectionPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  postId: string | null;
  postPreview?: string;
  onToast?: (message: string, variant?: 'success' | 'error' | 'info') => void;
  onMembershipChanged?: (
    postId: string,
    collectionIds: string[],
    autoBookmarked?: boolean,
    bookmarksCount?: number,
  ) => void;
}

export function BookmarkCollectionPickerDialog({
  open,
  onOpenChange,
  postId,
  postPreview,
  onToast,
  onMembershipChanged,
}: BookmarkCollectionPickerDialogProps) {
  const [collections, setCollections] = React.useState<
    BookmarkCollectionMembershipItem[]
  >([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [newName, setNewName] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const openRef = React.useRef(open);
  openRef.current = open;
  const activePostIdRef = React.useRef(postId);
  activePostIdRef.current = postId;
  const loadRequestSeqRef = React.useRef(0);

  const loadMemberships = React.useCallback(async (targetPostId: string) => {
    const requestSeq = ++loadRequestSeqRef.current;
    setCollections([]);
    setLoading(true);
    setError(null);
    setLoadFailed(false);
    try {
      const res = await getBookmarkCollectionMemberships(targetPostId);
      if (
        !isLatestActiveRequest(
          loadRequestSeqRef.current,
          requestSeq,
          openRef.current && activePostIdRef.current === targetPostId,
        )
      ) {
        return;
      }
      setCollections(res.collections);
    } catch (err) {
      if (
        !isLatestActiveRequest(
          loadRequestSeqRef.current,
          requestSeq,
          openRef.current && activePostIdRef.current === targetPostId,
        )
      ) {
        return;
      }
      setLoadFailed(true);
      setError(err instanceof ApiError ? err.message : '加载收藏夹失败');
      setCollections([]);
    } finally {
      if (
        isLatestActiveRequest(
          loadRequestSeqRef.current,
          requestSeq,
          openRef.current && activePostIdRef.current === targetPostId,
        )
      ) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (open && postId) {
      setNewName('');
      setTogglingId(null);
      void loadMemberships(postId);
      return () => {
        loadRequestSeqRef.current += 1;
      };
    }
    loadRequestSeqRef.current += 1;
    setCollections([]);
    setError(null);
    setLoadFailed(false);
    setLoading(false);
    setTogglingId(null);
  }, [open, postId, loadMemberships]);

  const handleToggle = async (item: BookmarkCollectionMembershipItem) => {
    if (!postId || togglingId || creating) return;
    setTogglingId(item.id);
    setError(null);
    try {
      if (item.hasPost) {
        const res = await removePostFromBookmarkCollection(item.id, postId);
        const nextCollections = collections.map((c) =>
          c.id === item.id
            ? { ...c, hasPost: false, itemsCount: res.itemsCount }
            : c,
        );
        setCollections(nextCollections);
        onMembershipChanged?.(
          postId,
          nextCollections.filter((c) => c.hasPost).map((c) => c.id),
        );
        onToast?.(`已移出收藏夹「${item.name}」`);
      } else {
        const res = await addPostToBookmarkCollection(item.id, postId);
        const nextCollections = collections.map((c) =>
          c.id === item.id
            ? { ...c, hasPost: true, itemsCount: res.itemsCount }
            : c,
        );
        setCollections(nextCollections);
        onMembershipChanged?.(
          postId,
          nextCollections.filter((c) => c.hasPost).map((c) => c.id),
          res.autoBookmarked,
          res.bookmarksCount,
        );
        onToast?.(`已加入收藏夹「${item.name}」`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新收藏夹归属失败');
    } finally {
      setTogglingId(null);
    }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (
      !postId ||
      !trimmed ||
      creating ||
      togglingId ||
      (loadFailed && collections.length === 0) ||
      collections.length >= MAX_COLLECTIONS_PER_USER
    ) {
      return;
    }
    const targetPostId = postId;
    const snapshotCollections = collections;
    setCreating(true);
    setError(null);
    try {
      await executeQuickCreateBookmarkCollection({
        name: trimmed,
        postId: targetPostId,
        deps: {
          createCollection: createBookmarkCollection,
          addPost: addPostToBookmarkCollection,
        },
        onCreated: (initialItem) => {
          setCollections((prev) => [initialItem, ...prev]);
          setNewName('');
        },
        onAdded: (createdCollection, added) => {
          const nextCollections = [
            {
              ...createdCollection,
              itemsCount: added.itemsCount,
              hasPost: true,
            },
            ...snapshotCollections,
          ];
          setCollections((prev) =>
            prev.map((item) =>
              item.id === createdCollection.id
                ? {
                    ...item,
                    itemsCount: added.itemsCount,
                    hasPost: true,
                  }
                : item,
            ),
          );
          onMembershipChanged?.(
            targetPostId,
            nextCollections.filter((c) => c.hasPost).map((c) => c.id),
            added.autoBookmarked,
            added.bookmarksCount,
          );
          onToast?.(`已创建收藏夹「${createdCollection.name}」并加入`);
        },
        onError: (message) => {
          setError(message);
        },
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="bookmark-collection-picker-dialog"
        className="max-w-md p-6"
      >
        <BookmarkCollectionPickerDialogBody
          postPreview={postPreview}
          collections={collections}
          loading={loading}
          error={error}
          loadFailed={loadFailed}
          togglingId={togglingId}
          newName={newName}
          creating={creating}
          onNewNameChange={setNewName}
          onQuickCreate={(e) => void handleQuickCreate(e)}
          onToggleCollection={(item) => void handleToggle(item)}
          onRetryLoad={() => {
            if (postId) void loadMemberships(postId);
          }}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
