import { Check, FolderPlus, Loader2, Lock, Plus } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { BookmarkCollectionItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  addPostToBookmarkCollection,
  createBookmarkCollection,
  getBookmarkCollectionMemberships,
  removePostFromBookmarkCollection,
} from '@/lib/feedApi';
import { isLatestActiveRequest } from '@/lib/requestSeqGuard';
import { cn } from '@/lib/utils';

const MAX_COLLECTION_NAME_LENGTH = 30;
const MAX_COLLECTIONS_PER_USER = 20;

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
    Array<BookmarkCollectionItem & { hasPost: boolean }>
  >([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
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
    setLoading(false);
    setTogglingId(null);
  }, [open, postId, loadMemberships]);

  const handleToggle = async (
    item: BookmarkCollectionItem & { hasPost: boolean },
  ) => {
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
    if (!postId || !trimmed || creating || togglingId) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createBookmarkCollection({ name: trimmed });
      const added = await addPostToBookmarkCollection(
        created.collection.id,
        postId,
      );
      const nextItem: BookmarkCollectionItem & { hasPost: boolean } = {
        ...created.collection,
        itemsCount: added.itemsCount,
        hasPost: true,
      };
      const nextCollections = [nextItem, ...collections];
      setCollections(nextCollections);
      setNewName('');
      onMembershipChanged?.(
        postId,
        nextCollections.filter((c) => c.hasPost).map((c) => c.id),
        added.autoBookmarked,
        added.bookmarksCount,
      );
      onToast?.(`已创建收藏夹「${created.collection.name}」并加入`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '新建收藏夹失败');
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
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-6">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
              <FolderPlus className="h-5 w-5" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1">
              <DialogTitle>整理到收藏夹</DialogTitle>
              <DialogDescription>
                一条收藏动态可同时归属多个私密收藏夹，移出收藏夹不会取消原动态的收藏状态。
              </DialogDescription>
            </DialogHeader>
          </div>

          {postPreview && (
            <p className="line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/70 px-3 py-2 text-xs text-ink-secondary">
              {postPreview}
            </p>
          )}

          {error && <Banner variant="danger">{error}</Banner>}

          <form
            onSubmit={handleQuickCreate}
            className="flex items-center gap-2"
          >
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={MAX_COLLECTION_NAME_LENGTH}
              placeholder="输入名称新建私密收藏夹并加入..."
              data-testid="picker-new-collection-input"
              disabled={
                creating || collections.length >= MAX_COLLECTIONS_PER_USER
              }
              className="h-9 flex-1 text-xs"
            />
            <Button
              type="submit"
              variant="gradient"
              size="sm"
              data-testid="picker-create-collection-btn"
              disabled={
                creating ||
                !newName.trim() ||
                collections.length >= MAX_COLLECTIONS_PER_USER
              }
              className="h-9 shrink-0 px-3"
            >
              {creating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              新建并加入
            </Button>
          </form>

          {loading ? (
            <div className="flex h-36 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
            </div>
          ) : collections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-surface-muted/50 px-4 py-8 text-center">
              <p className="text-xs font-semibold text-ink-primary">
                还没有创建任何收藏夹
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                在上方输入名称（如「AI」「前端」「架构」）即可快速新建并加入
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {collections.map((item) => {
                const isBusy = togglingId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`picker-collection-row-${item.id}`}
                    disabled={isBusy || creating}
                    onClick={() => void handleToggle(item)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition',
                      item.hasPost
                        ? 'border-accent/40 bg-accent-soft/60 text-ink-primary'
                        : 'border-line-subtle bg-surface hover:border-line-strong hover:bg-surface-muted/60',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Lock className="h-3 w-3 shrink-0 text-ink-muted" />
                        <span className="truncate text-sm font-semibold text-ink-primary">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-[11px] tabular-nums text-ink-muted">
                          {item.itemsCount} 条
                        </span>
                      </div>
                      {item.description && (
                        <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                          {item.description}
                        </p>
                      )}
                    </div>
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                        item.hasPost
                          ? 'border-accent bg-accent text-accent-foreground'
                          : 'border-line-strong bg-surface',
                      )}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : item.hasPost ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
