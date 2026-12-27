import {
  Check,
  EyeOff,
  ListPlus,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
} from 'lucide-react';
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
import type { UserListItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  addUserListMember,
  createUserList,
  getUserListMemberships,
  removeUserListMember,
} from '@/lib/feedApi';
import { cn } from '@/lib/utils';

const MAX_LIST_NAME_LENGTH = 30;
const MAX_LISTS_PER_USER = 20;

export type UserListMembershipItem = UserListItem & { isMember: boolean };

export function formatAddToListMembershipToast(params: {
  action: 'add' | 'remove';
  targetNickname: string;
  listName: string;
  isExclusive: boolean;
}): string {
  const { action, targetNickname, listName, isExclusive } = params;
  if (action === 'add') {
    if (isExclusive) {
      return `已将 ${targetNickname} 加入独占列表「${listName}」，其动态将从主关注流隐藏`;
    }
    return `已将 ${targetNickname} 加入「${listName}」`;
  }
  if (isExclusive) {
    return `已将 ${targetNickname} 移出独占列表「${listName}」，若仍关注该作者，其动态将恢复显示在主关注流`;
  }
  return `已将 ${targetNickname} 移出「${listName}」`;
}

export interface AddToListDialogBodyProps {
  targetUser: {
    id: string;
    nickname: string;
  };
  lists: UserListMembershipItem[];
  loading: boolean;
  error: string | null;
  loadFailed?: boolean;
  togglingId: string | null;
  newListName: string;
  creating: boolean;
  onNewListNameChange: (value: string) => void;
  onQuickCreate: (e: React.FormEvent) => void;
  onToggleMembership: (item: UserListMembershipItem) => void;
  onRetryLoad: () => void;
  onClose: () => void;
}

export function AddToListDialogBody({
  targetUser,
  lists,
  loading,
  error,
  loadFailed,
  togglingId,
  newListName,
  creating,
  onNewListNameChange,
  onQuickCreate,
  onToggleMembership,
  onRetryLoad,
  onClose,
}: AddToListDialogBodyProps) {
  const isLoadErrorEmptyState =
    !loading && Boolean(error) && lists.length === 0 && (loadFailed ?? true);
  const hasExclusiveLists = lists.some((item) => item.isExclusive);
  const isAtListLimit =
    !isLoadErrorEmptyState && lists.length >= MAX_LISTS_PER_USER;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 pr-6">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
          <ListPlus className="h-5 w-5" />
        </div>
        <DialogHeader className="min-w-0 flex-1 space-y-1">
          <DialogTitle>将 {targetUser.nickname} 加入列表</DialogTitle>
          <DialogDescription>
            列表仅自己可见，添加或移除成员不会通知对方，也无需先关注对方。
            {hasExclusiveLists && (
              <span
                data-testid="add-to-list-exclusive-hint"
                className="mt-1 block text-amber-700 dark:text-amber-300"
              >
                标有「独占」的列表会将成员动态从「我的关注」主时间线隐藏。
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
      </div>

      {error && !isLoadErrorEmptyState && (
        <Banner variant="danger">{error}</Banner>
      )}

      {/* Inline quick create form */}
      <form onSubmit={onQuickCreate} className="flex items-center gap-2">
        <Input
          value={newListName}
          onChange={(e) => onNewListNameChange(e.target.value)}
          maxLength={MAX_LIST_NAME_LENGTH}
          placeholder="输入名称新建私密列表并自动加入..."
          data-testid="add-to-list-new-name-input"
          disabled={creating || isLoadErrorEmptyState || isAtListLimit}
          className="h-9 flex-1 text-xs"
        />
        <Button
          type="submit"
          variant="gradient"
          size="sm"
          data-testid="add-to-list-create-btn"
          disabled={
            creating ||
            isLoadErrorEmptyState ||
            !newListName.trim() ||
            isAtListLimit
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
      ) : isLoadErrorEmptyState ? (
        <div
          data-testid="add-to-list-error-state"
          className="rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-6 text-center"
        >
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            请重试加载你的私密列表，避免遗漏已有列表或误判列表上限
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="add-to-list-retry-btn"
            onClick={onRetryLoad}
            className="mt-3 h-8 px-3 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </div>
      ) : lists.length === 0 ? (
        <div
          data-testid="add-to-list-empty-state"
          className="rounded-xl border border-dashed border-line-strong bg-surface-subtle/60 px-4 py-8 text-center"
        >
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
                onClick={() => onToggleMembership(item)}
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
                    {item.isExclusive && (
                      <span
                        data-testid={`add-to-list-item-exclusive-badge-${item.id}`}
                        title="独占列表：加入后将从主关注流隐藏该作者动态"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                      >
                        <EyeOff className="h-2.5 w-2.5" aria-hidden="true" />
                        独占
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                    {item.membersCount} 位成员
                    {item.isExclusive && (
                      <span className="text-amber-700 dark:text-amber-300">
                        {' · 不显示在主关注流'}
                      </span>
                    )}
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
          {isLoadErrorEmptyState
            ? '暂未获取到列表数量'
            : `已创建 ${lists.length} / ${MAX_LISTS_PER_USER} 个私密列表`}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onClose}
          className="h-8 px-3"
        >
          完成
        </Button>
      </div>
    </div>
  );
}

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
  const [lists, setLists] = React.useState<UserListMembershipItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [newListName, setNewListName] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const loadMemberships = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setLoadFailed(false);
    try {
      const res = await getUserListMemberships(targetUser.id);
      setLists(res.lists);
    } catch (err) {
      setLoadFailed(true);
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

  const handleToggleMembership = async (item: UserListMembershipItem) => {
    if (togglingId || creating) return;
    setTogglingId(item.id);
    setError(null);
    try {
      if (item.isMember) {
        const res = await removeUserListMember(item.id, targetUser.id);
        setLists((prev) =>
          prev.map((l) =>
            l.id === item.id
              ? { ...l, isMember: false, membersCount: res.membersCount }
              : l,
          ),
        );
        onToast?.(
          formatAddToListMembershipToast({
            action: 'remove',
            targetNickname: targetUser.nickname,
            listName: item.name,
            isExclusive: item.isExclusive,
          }),
        );
      } else {
        const res = await addUserListMember(item.id, targetUser.id);
        setLists((prev) =>
          prev.map((l) =>
            l.id === item.id
              ? { ...l, isMember: true, membersCount: res.membersCount }
              : l,
          ),
        );
        onToast?.(
          formatAddToListMembershipToast({
            action: 'add',
            targetNickname: targetUser.nickname,
            listName: item.name,
            isExclusive: item.isExclusive,
          }),
        );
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
    if (
      !trimmed ||
      creating ||
      togglingId ||
      (loadFailed && lists.length === 0)
    ) {
      return;
    }
    setCreating(true);
    setError(null);
    let createdList: UserListItem;
    try {
      const created = await createUserList({ name: trimmed });
      createdList = created.list;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '新建列表失败');
      setCreating(false);
      return;
    }

    const initialItem: UserListMembershipItem = {
      ...createdList,
      isMember: false,
    };
    setLists((prev) => [initialItem, ...prev]);
    setNewListName('');
    onListsChanged?.();

    try {
      const added = await addUserListMember(createdList.id, targetUser.id);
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
        <AddToListDialogBody
          targetUser={targetUser}
          lists={lists}
          loading={loading}
          error={error}
          loadFailed={loadFailed}
          togglingId={togglingId}
          newListName={newListName}
          creating={creating}
          onNewListNameChange={setNewListName}
          onQuickCreate={handleQuickCreate}
          onToggleMembership={handleToggleMembership}
          onRetryLoad={() => void loadMemberships()}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
