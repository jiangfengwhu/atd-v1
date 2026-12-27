import { Edit3, Folder, Loader2, Lock, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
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
  createBookmarkCollection,
  deleteBookmarkCollection,
  updateBookmarkCollection,
} from '@/lib/feedApi';

const MAX_COLLECTIONS_PER_USER = 20;
const MAX_COLLECTION_NAME_LENGTH = 30;
const MAX_COLLECTION_DESCRIPTION_LENGTH = 120;

interface BookmarkCollectionsManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collections: BookmarkCollectionItem[];
  onCollectionsChanged: (
    nextCollections: BookmarkCollectionItem[],
    deletedCollectionId?: string,
  ) => void;
  onToast?: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

export function BookmarkCollectionsManagerDialog({
  open,
  onOpenChange,
  collections,
  onCollectionsChanged,
  onToast,
}: BookmarkCollectionsManagerDialogProps) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [deleteTarget, setDeleteTarget] =
    React.useState<BookmarkCollectionItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setEditingId(null);
      setDeleteTarget(null);
      setError(null);
    }
  }, [open]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await createBookmarkCollection({
        name: trimmed,
        description: description.trim(),
      });
      onCollectionsChanged([res.collection, ...collections]);
      setName('');
      setDescription('');
      onToast?.(`已创建收藏夹「${res.collection.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建收藏夹失败');
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = (item: BookmarkCollectionItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditDescription(item.description ?? '');
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || savingEdit) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setError('收藏夹名称不能为空');
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const res = await updateBookmarkCollection(editingId, {
        name: trimmed,
        description: editDescription.trim(),
      });
      const next = collections.map((c) =>
        c.id === editingId ? res.collection : c,
      );
      onCollectionsChanged(next);
      setEditingId(null);
      onToast?.(`已更新收藏夹「${res.collection.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新收藏夹失败');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteBookmarkCollection(deleteTarget.id);
      const next = collections.filter((c) => c.id !== deleteTarget.id);
      onCollectionsChanged(next, deleteTarget.id);
      onToast?.(`已删除收藏夹「${deleteTarget.name}」`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除收藏夹失败');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="bookmark-collections-manager-dialog"
          className="max-w-lg p-6"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 pr-6">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-warning-bg text-warning-fg">
                <Folder className="h-5 w-5" />
              </div>
              <DialogHeader className="min-w-0 flex-1 space-y-1">
                <DialogTitle>管理私密收藏夹</DialogTitle>
                <DialogDescription>
                  按主题整理收藏内容，收藏夹仅自己可见（最多{' '}
                  {MAX_COLLECTIONS_PER_USER} 个）。删除收藏夹不会取消动态收藏。
                </DialogDescription>
              </DialogHeader>
            </div>

            {error && <Banner variant="danger">{error}</Banner>}

            <form
              onSubmit={handleCreate}
              className="space-y-2 rounded-xl border border-line-subtle bg-surface-muted/50 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-primary">
                  新建收藏夹
                </span>
                <span className="text-[11px] tabular-nums text-ink-muted">
                  {collections.length} / {MAX_COLLECTIONS_PER_USER}
                </span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={MAX_COLLECTION_NAME_LENGTH}
                  placeholder="收藏夹名称（1-30 字，如 AI、前端）"
                  data-testid="manager-create-name-input"
                  disabled={
                    creating || collections.length >= MAX_COLLECTIONS_PER_USER
                  }
                  className="h-9 flex-1 text-xs"
                />
                <Button
                  type="submit"
                  variant="gradient"
                  size="sm"
                  data-testid="manager-create-submit-btn"
                  disabled={
                    creating ||
                    !name.trim() ||
                    collections.length >= MAX_COLLECTIONS_PER_USER
                  }
                  className="h-9 shrink-0 px-3"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  新建
                </Button>
              </div>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={MAX_COLLECTION_DESCRIPTION_LENGTH}
                placeholder="简介（可选，最多 120 字）"
                data-testid="manager-create-desc-input"
                disabled={
                  creating || collections.length >= MAX_COLLECTIONS_PER_USER
                }
                className="h-8 text-xs"
              />
            </form>

            {collections.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong bg-surface/60 px-4 py-8 text-center">
                <p className="text-xs font-semibold text-ink-primary">
                  暂无自定义收藏夹
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  在上方创建一个收藏夹，即可将收藏动态分门别类整理
                </p>
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {collections.map((item) => {
                  const isEditing = editingId === item.id;
                  return (
                    <div
                      key={item.id}
                      data-testid={`manager-collection-item-${item.id}`}
                      className="rounded-xl border border-line-subtle bg-surface p-3"
                    >
                      {isEditing ? (
                        <form onSubmit={handleSaveEdit} className="space-y-2">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={MAX_COLLECTION_NAME_LENGTH}
                            placeholder="收藏夹名称"
                            data-testid="manager-edit-name-input"
                            className="h-8 text-xs"
                          />
                          <Input
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            maxLength={MAX_COLLECTION_DESCRIPTION_LENGTH}
                            placeholder="简介（可选）"
                            data-testid="manager-edit-desc-input"
                            className="h-8 text-xs"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingId(null)}
                              className="h-7 px-2.5 text-xs"
                            >
                              取消
                            </Button>
                            <Button
                              type="submit"
                              variant="gradient"
                              size="sm"
                              data-testid="manager-edit-save-btn"
                              disabled={savingEdit || !editName.trim()}
                              className="h-7 px-3 text-xs"
                            >
                              {savingEdit ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : null}
                              保存
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <Lock className="h-3 w-3 shrink-0 text-ink-muted" />
                              <span className="truncate text-sm font-semibold text-ink-primary">
                                {item.name}
                              </span>
                              <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] tabular-nums text-ink-muted">
                                {item.itemsCount} 条
                              </span>
                            </div>
                            {item.description && (
                              <p className="mt-1 text-xs text-ink-muted">
                                {item.description}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`编辑收藏夹 ${item.name}`}
                              data-testid={`manager-edit-btn-${item.id}`}
                              onClick={() => handleStartEdit(item)}
                              className="h-7 w-7 p-0 text-ink-secondary hover:text-ink-primary"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`删除收藏夹 ${item.name}`}
                              data-testid={`manager-delete-btn-${item.id}`}
                              onClick={() => setDeleteTarget(item)}
                              className="h-7 w-7 p-0 text-ink-secondary hover:text-danger-fg"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDeleteTarget(null);
        }}
        title={`删除收藏夹「${deleteTarget?.name ?? ''}」？`}
        description="删除后仅移除该收藏夹及分组关系，原有动态仍会保留在「全部收藏」中。"
        confirmLabel="确认删除"
        variant="destructive"
        testId="confirm-delete-bookmark-collection-dialog"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
}
