import { Check, ListPlus, Loader2, Lock, Plus } from 'lucide-react';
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
import { ApiError, api, type UserListItem } from '@/lib/api';
import { cn } from '@/lib/utils';

const MAX_LIST_NAME_LENGTH = 30;
const MAX_LISTS_PER_USER = 20;

interface AddToListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetUser: {
    id: string;
    nickname: string;
  };
  onToast?: (message: string) => void;
  onListsChanged?: () => void;
}

export function AddToListDialog({
  open,
  onOpenChange,
  targetUser,
  onToast,
  onListsChanged,
}: AddToListDialogProps) {
  const [lists, setLists] = React.useState<
    Array<UserListItem & { isMember: boolean }>
  >([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [newListName, setNewListName] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const loadMemberships = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getUserListMemberships(targetUser.id);
      setLists(res.lists);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载个人列表失败');
    } finally {
      setLoading(false);
    }
  }, [targetUser.id]);

  React.useEffect(() => {
    if (open) {
      setNewListName('');
      void loadMemberships();
    }
  }, [open, loadMemberships]);

  const handleToggleMembership = async (
    item: UserListItem & { isMember: boolean },
  ) => {
    if (togglingId || creating) return;
    setTogglingId(item.id);
    setError(null);
    try {
      if (item.isMember) {
        const res = await api.removeUserListMember(item.id, targetUser.id);
        setLists((prev) =>
          prev.map((l) =>
            l.id === item.id
              ? { ...l, isMember: false, membersCount: res.membersCount }
              : l,
          ),
        );
        onToast?.(`已将 ${targetUser.nickname} 移出「${item.name}」`);
      } else {
        const res = await api.addUserListMember(item.id, targetUser.id);
        setLists((prev) =>
          prev.map((l) =>
            l.id === item.id
              ? { ...l, isMember: true, membersCount: res.membersCount }
              : l,
          ),
        );
        onToast?.(`已将 ${targetUser.nickname} 加入「${item.name}」`);
      }
      onListsChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新列表成员失败');
    } finally {
      setTogglingId(null);
    }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed || creating || togglingId) return;
    setCreating(true);
    setError(null);
    let createdList: UserListItem;
    try {
      const created = await api.createUserList({ name: trimmed });
      createdList = created.list;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '新建列表失败');
      setCreating(false);
      return;
    }

    const initialItem: UserListItem & { isMember: boolean } = {
      ...createdList,
      isMember: false,
    };
    setLists((prev) => [initialItem, ...prev]);
    setNewListName('');
    onListsChanged?.();

    try {
      const added = await api.addUserListMember(createdList.id, targetUser.id);
      setLists((prev) =>
        prev.map((item) =>
          item.id === createdList.id
            ? {
                ...item,
                membersCount: added.membersCount,
                isMember: true,
              }
            : item,
        ),
      );
      onToast?.(
        `已创建列表「${createdList.name}」并加入 ${targetUser.nickname}`,
      );
      onListsChanged?.();
    } catch (err) {
      const detail = err instanceof ApiError ? err.message : '添加成员失败';
      setError(
        `已创建列表「${createdList.name}」，但加入 ${targetUser.nickname} 失败（${detail}），可直接点击下方列表重试`,
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="add-to-list-dialog" className="max-w-md p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-6">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
              <ListPlus className="h-5 w-5" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1">
              <DialogTitle>将 {targetUser.nickname} 加入列表</DialogTitle>
              <DialogDescription>
                列表仅自己可见，添加或移除成员不会通知对方，也无需先关注对方。
              </DialogDescription>
            </DialogHeader>
          </div>

          {error && <Banner variant="danger">{error}</Banner>}

          {/* Inline quick create form */}
          <form
            onSubmit={handleQuickCreate}
            className="flex items-center gap-2"
          >
            <Input
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              maxLength={MAX_LIST_NAME_LENGTH}
              placeholder="输入名称新建私密列表并自动加入..."
              data-testid="add-to-list-new-name-input"
              disabled={creating || lists.length >= MAX_LISTS_PER_USER}
              className="h-9 flex-1 text-xs"
            />
            <Button
              type="submit"
              variant="gradient"
              size="sm"
              data-testid="add-to-list-create-btn"
              disabled={
                creating ||
                !newListName.trim() ||
                lists.length >= MAX_LISTS_PER_USER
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
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : lists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-surface-subtle/60 px-4 py-8 text-center">
              <p className="text-xs font-medium text-ink-secondary">
                还没有任何私密列表
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                在上方输入名称即可新建列表并立即加入 {targetUser.nickname}
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {lists.map((item) => {
                const isBusy = togglingId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={item.isMember}
                    data-testid={`add-to-list-item-${item.id}`}
                    disabled={Boolean(togglingId) || creating}
                    onClick={() => handleToggleMembership(item)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition',
                      item.isMember
                        ? 'border-accent/50 bg-accent-soft/40'
                        : 'border-line-subtle bg-surface hover:bg-surface-subtle',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Lock className="h-3 w-3 shrink-0 text-ink-muted" />
                        <span className="truncate text-sm font-semibold text-ink-primary">
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                        {item.membersCount} 位成员
                        {item.description ? ` · ${item.description}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                        item.isMember
                          ? 'border-accent bg-accent text-accent-foreground'
                          : 'border-line-strong bg-surface',
                      )}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : item.isMember ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-[11px] text-ink-muted">
            <span>
              已创建 {lists.length} / {MAX_LISTS_PER_USER} 个私密列表
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3"
            >
              完成
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
