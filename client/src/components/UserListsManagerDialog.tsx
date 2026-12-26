import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  EyeOff,
  Globe,
  Link2,
  List,
  Loader2,
  Lock,
  Pin,
  PinOff,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import { UserCandidateSearchPicker } from '@/components/UserCandidateSearchPicker';
import { Badge } from '@/components/ui/badge';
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
import { useUserCandidateSearch } from '@/hooks/useUserCandidateSearch';
import {
  ApiError,
  api,
  type MentionCandidateItem,
  type UserListItem,
  type UserListMemberItem,
  type UserListRepliesPolicy,
  type UserListVisibility,
} from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { isLatestActiveRequest } from '@/lib/requestSeqGuard';
import { buildCuratedListHref, handleClientNavigation } from '@/lib/routes';
import {
  getUserListRepliesPolicyShortLabel,
  getUserListVisibilityBadgeLabel,
  normalizeClientUserListVisibility,
  USER_LIST_REPLIES_POLICY_OPTIONS,
  USER_LIST_VISIBILITY_OPTIONS,
} from '@/lib/userListPolicy';
import { cn } from '@/lib/utils';

const MAX_LISTS_PER_USER = 20;
const MAX_PINNED_LISTS_PER_USER = 8;
const MAX_LIST_NAME_LENGTH = 30;
const MAX_LIST_DESCRIPTION_LENGTH = 120;

function sortUserLists(items: UserListItem[]): UserListItem[] {
  return [...items].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (a.isPinned && b.isPinned && a.pinOrder !== b.pinOrder) {
      return a.pinOrder - b.pinOrder;
    }
    if (a.updatedAt !== b.updatedAt) {
      return a.updatedAt > b.updatedAt ? -1 : 1;
    }
    return a.createdAt > b.createdAt ? -1 : 1;
  });
}

export interface UserListsManagerPanelProps {
  active: boolean;
  embedded?: boolean;
  initialSelectedListId?: string | null;
  activeListId?: string;
  onRequestClose?: () => void;
  onSelectListTimeline: (listId: string) => void;
  onOpenCuratedList?: (listId: string) => void;
  onOpenUser?: (userId: string) => void;
  onListsChanged?: (lists: UserListItem[], deletedListId?: string) => void;
  onToast?: (message: string) => void;
}

export interface UserListsManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSelectedListId?: string | null;
  activeListId?: string;
  onSelectListTimeline: (listId: string) => void;
  onOpenCuratedList?: (listId: string) => void;
  onOpenUser?: (userId: string) => void;
  onListsChanged: (lists: UserListItem[], deletedListId?: string) => void;
  onToast?: (message: string) => void;
}

export function UserListsManagerPanel({
  active,
  embedded = false,
  initialSelectedListId,
  activeListId,
  onRequestClose,
  onSelectListTimeline,
  onOpenCuratedList,
  onOpenUser,
  onListsChanged,
  onToast,
}: UserListsManagerPanelProps) {
  const [lists, setLists] = React.useState<UserListItem[]>([]);
  const [loadingLists, setLoadingLists] = React.useState(false);
  const [selectedListId, setSelectedListId] = React.useState<string | null>(
    null,
  );
  const [members, setMembers] = React.useState<UserListMemberItem[]>([]);
  const [loadingMembers, setLoadingMembers] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Create form state
  const [createMode, setCreateMode] = React.useState(false);
  const [createName, setCreateName] = React.useState('');
  const [createDescription, setCreateDescription] = React.useState('');
  const [createVisibility, setCreateVisibility] =
    React.useState<UserListVisibility>('private');
  const [createExclusive, setCreateExclusive] = React.useState(false);
  const [createRepliesPolicy, setCreateRepliesPolicy] =
    React.useState<UserListRepliesPolicy>('list');
  const [creating, setCreating] = React.useState(false);

  // Edit form state
  const [editMode, setEditMode] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editVisibility, setEditVisibility] =
    React.useState<UserListVisibility>('private');
  const [editExclusive, setEditExclusive] = React.useState(false);
  const [editRepliesPolicy, setEditRepliesPolicy] =
    React.useState<UserListRepliesPolicy>('list');
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [copiedListId, setCopiedListId] = React.useState<string | null>(null);

  // Remove member / Delete list state
  const [removingMemberId, setRemovingMemberId] = React.useState<string | null>(
    null,
  );
  const [addingMemberId, setAddingMemberId] = React.useState<string | null>(
    null,
  );
  const {
    query: memberSearchQuery,
    setQuery: setMemberSearchQuery,
    results: memberSearchResults,
    searching: searchingCandidates,
    error: memberSearchError,
    reset: resetMemberSearch,
  } = useUserCandidateSearch({
    enabled: Boolean(active && selectedListId),
    defaultErrorMessage: '搜索创作者失败',
  });
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deletingList, setDeletingList] = React.useState(false);
  const [togglingPinId, setTogglingPinId] = React.useState<string | null>(null);
  const [reorderingPins, setReorderingPins] = React.useState(false);

  const selectedList = React.useMemo(
    () => lists.find((item) => item.id === selectedListId) ?? null,
    [lists, selectedListId],
  );

  const pinnedLists = React.useMemo(
    () =>
      lists
        .filter((item) => item.isPinned)
        .sort((a, b) => a.pinOrder - b.pinOrder),
    [lists],
  );

  const memberIdSet = React.useMemo(
    () => new Set(members.map((item) => item.id)),
    [members],
  );

  const onListsChangedRef = React.useRef(onListsChanged);
  onListsChangedRef.current = onListsChanged;
  const activeRef = React.useRef(active);
  activeRef.current = active;
  const membersRequestSeqRef = React.useRef(0);
  const listsRequestSeqRef = React.useRef(0);

  const loadMembers = React.useCallback(async (listId: string) => {
    const requestSeq = ++membersRequestSeqRef.current;
    setMembers([]);
    setLoadingMembers(true);
    setError(null);
    try {
      const res = await api.getUserListMembers(listId);
      if (
        !isLatestActiveRequest(
          membersRequestSeqRef.current,
          requestSeq,
          activeRef.current,
        )
      ) {
        return;
      }
      setMembers(res.members);
    } catch (err) {
      if (
        !isLatestActiveRequest(
          membersRequestSeqRef.current,
          requestSeq,
          activeRef.current,
        )
      ) {
        return;
      }
      setError(err instanceof ApiError ? err.message : '加载列表成员失败');
      setMembers([]);
    } finally {
      if (
        isLatestActiveRequest(
          membersRequestSeqRef.current,
          requestSeq,
          activeRef.current,
        )
      ) {
        setLoadingMembers(false);
      }
    }
  }, []);

  const loadLists = React.useCallback(
    async (preferredId?: string | null) => {
      const requestSeq = ++listsRequestSeqRef.current;
      setLoadingLists(true);
      setError(null);
      try {
        const res = await api.listUserLists();
        if (
          !isLatestActiveRequest(
            listsRequestSeqRef.current,
            requestSeq,
            activeRef.current,
          )
        ) {
          return;
        }
        setLists(res.lists);
        const nextId =
          (preferredId && res.lists.some((l) => l.id === preferredId)
            ? preferredId
            : null) ??
          res.lists[0]?.id ??
          null;
        setSelectedListId(nextId);
        if (nextId) {
          void loadMembers(nextId);
        } else {
          membersRequestSeqRef.current += 1;
          setLoadingMembers(false);
          setMembers([]);
        }
      } catch (err) {
        if (
          !isLatestActiveRequest(
            listsRequestSeqRef.current,
            requestSeq,
            activeRef.current,
          )
        ) {
          return;
        }
        setError(err instanceof ApiError ? err.message : '加载个人列表失败');
      } finally {
        if (
          isLatestActiveRequest(
            listsRequestSeqRef.current,
            requestSeq,
            activeRef.current,
          )
        ) {
          setLoadingLists(false);
        }
      }
    },
    [loadMembers],
  );

  React.useEffect(() => {
    if (!active) {
      listsRequestSeqRef.current += 1;
      membersRequestSeqRef.current += 1;
      setLoadingLists(false);
      setLoadingMembers(false);
      return;
    }
    setCreateMode(false);
    setEditMode(false);
    setCreateName('');
    setCreateDescription('');
    setCreateExclusive(false);
    setCreateRepliesPolicy('list');
    setConfirmDeleteOpen(false);
    resetMemberSearch();
    void loadLists(initialSelectedListId ?? activeListId ?? null);
  }, [
    active,
    initialSelectedListId,
    activeListId,
    loadLists,
    resetMemberSearch,
  ]);

  React.useEffect(() => {
    return () => {
      activeRef.current = false;
      listsRequestSeqRef.current += 1;
      membersRequestSeqRef.current += 1;
    };
  }, []);

  const handleSelectList = (list: UserListItem) => {
    setSelectedListId(list.id);
    setCreateMode(false);
    setEditMode(false);
    setError(null);
    resetMemberSearch();
    void loadMembers(list.id);
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = createName.trim();
    if (!trimmedName || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.createUserList({
        name: trimmedName,
        description: createDescription.trim(),
        visibility: createVisibility,
        isExclusive: createExclusive,
        repliesPolicy: createRepliesPolicy,
      });
      const nextLists = sortUserLists([res.list, ...lists]);
      setLists(nextLists);
      onListsChangedRef.current?.(nextLists);
      membersRequestSeqRef.current += 1;
      setLoadingMembers(false);
      setSelectedListId(res.list.id);
      setMembers([]);
      setCreateName('');
      setCreateDescription('');
      setCreateVisibility('private');
      setCreateExclusive(false);
      setCreateRepliesPolicy('list');
      setCreateMode(false);
      resetMemberSearch();
      onToast?.(`已创建列表「${res.list.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建列表失败');
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = () => {
    if (!selectedList) return;
    setEditName(selectedList.name);
    setEditDescription(selectedList.description);
    setEditVisibility(
      normalizeClientUserListVisibility(selectedList.visibility),
    );
    setEditExclusive(Boolean(selectedList.isExclusive));
    setEditRepliesPolicy(selectedList.repliesPolicy ?? 'list');
    setEditMode(true);
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedList || savingEdit) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setError('列表名称不能为空');
      return;
    }
    setSavingEdit(true);
    setError(null);
    try {
      const res = await api.updateUserList(selectedList.id, {
        name: trimmedName,
        description: editDescription.trim(),
        visibility: editVisibility,
        isExclusive: editExclusive,
        repliesPolicy: editRepliesPolicy,
      });
      const nextLists = sortUserLists(
        lists.map((item) => (item.id === selectedList.id ? res.list : item)),
      );
      setLists(nextLists);
      onListsChangedRef.current?.(nextLists);
      setEditMode(false);
      onToast?.(`已更新列表「${res.list.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存列表信息失败');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddMember = async (candidate: MentionCandidateItem) => {
    if (!selectedList || addingMemberId || removingMemberId) return;
    setAddingMemberId(candidate.id);
    setError(null);
    try {
      const res = await api.addUserListMember(selectedList.id, candidate.id);
      const nextMember: UserListMemberItem = {
        id: candidate.id,
        nickname: candidate.nickname,
        avatarSeed: candidate.avatarSeed,
        avatarUrl: candidate.avatarUrl,
        bio: candidate.bio,
        isOfficial: candidate.isOfficial,
        officialBadge: candidate.officialBadge,
        addedAt: new Date().toISOString(),
      };
      setMembers((prev) =>
        prev.some((item) => item.id === candidate.id)
          ? prev
          : [nextMember, ...prev],
      );
      const nextLists = lists.map((item) =>
        item.id === selectedList.id
          ? { ...item, membersCount: res.membersCount }
          : item,
      );
      setLists(nextLists);
      onListsChangedRef.current?.(nextLists);
      onToast?.(`已将 ${candidate.nickname} 加入「${selectedList.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加成员失败');
    } finally {
      setAddingMemberId(null);
    }
  };

  const handleRemoveMember = async (member: UserListMemberItem) => {
    if (!selectedList || removingMemberId || addingMemberId) return;
    setRemovingMemberId(member.id);
    setError(null);
    try {
      const res = await api.removeUserListMember(selectedList.id, member.id);
      setMembers((prev) => prev.filter((item) => item.id !== member.id));
      const nextLists = lists.map((item) =>
        item.id === selectedList.id
          ? { ...item, membersCount: res.membersCount }
          : item,
      );
      setLists(nextLists);
      onListsChangedRef.current?.(nextLists);
      onToast?.(`已将 ${member.nickname} 移出「${selectedList.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '移除成员失败');
    } finally {
      setRemovingMemberId(null);
    }
  };

  const handleTogglePin = async (target: UserListItem) => {
    if (togglingPinId || reorderingPins) return;
    setTogglingPinId(target.id);
    setError(null);
    try {
      const res = await api.updateUserList(target.id, {
        isPinned: !target.isPinned,
      });
      const nextLists = sortUserLists(
        lists.map((item) => (item.id === target.id ? res.list : item)),
      );
      setLists(nextLists);
      onListsChangedRef.current?.(nextLists);
      onToast?.(
        res.list.isPinned
          ? `已将「${res.list.name}」固定到首页顶栏`
          : `已取消固定「${res.list.name}」`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新列表固定状态失败');
    } finally {
      setTogglingPinId(null);
    }
  };

  const handleMovePinned = async (listId: string, direction: 'up' | 'down') => {
    if (reorderingPins || togglingPinId) return;
    const currentIndex = pinnedLists.findIndex((item) => item.id === listId);
    if (currentIndex < 0) return;
    const swapIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (swapIndex < 0 || swapIndex >= pinnedLists.length) return;

    const reorderedIds = pinnedLists.map((item) => item.id);
    const [moved] = reorderedIds.splice(currentIndex, 1);
    reorderedIds.splice(swapIndex, 0, moved);

    setReorderingPins(true);
    setError(null);
    try {
      const res = await api.reorderPinnedUserLists(reorderedIds);
      setLists(res.lists);
      onListsChangedRef.current?.(res.lists);
      onToast?.('已更新固定列表顺序');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '调整固定列表顺序失败');
    } finally {
      setReorderingPins(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedList || deletingList) return;
    setDeletingList(true);
    setError(null);
    try {
      const deletedId = selectedList.id;
      const deletedName = selectedList.name;
      await api.deleteUserList(deletedId);
      const nextLists = lists.filter((item) => item.id !== deletedId);
      setLists(nextLists);
      onListsChangedRef.current?.(nextLists, deletedId);
      setConfirmDeleteOpen(false);
      setEditMode(false);
      resetMemberSearch();
      const nextSelected = nextLists[0]?.id ?? null;
      setSelectedListId(nextSelected);
      if (nextSelected) {
        void loadMembers(nextSelected);
      } else {
        membersRequestSeqRef.current += 1;
        setLoadingMembers(false);
        setMembers([]);
      }
      onToast?.(`已删除列表「${deletedName}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除列表失败');
    } finally {
      setDeletingList(false);
    }
  };

  const handleCopyShareLink = async (listId: string) => {
    const url = `${window.location.origin}${buildCuratedListHref(listId)}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedListId(listId);
      onToast?.('已复制列表分享链接');
      window.setTimeout(() => {
        setCopiedListId((prev) => (prev === listId ? null : prev));
      }, 2000);
    } else {
      setError('复制链接失败，请手动复制');
    }
  };

  return (
    <>
      <div className="space-y-4">
        <div
          className={cn(
            'flex items-start justify-between gap-3',
            !embedded && 'pr-6',
          )}
        >
          {embedded ? (
            <div className="text-xs text-ink-muted">
              当前已创建 {lists.length}/{MAX_LISTS_PER_USER} 个列表
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                <List className="h-5 w-5" />
              </div>
              <DialogHeader className="min-w-0 space-y-1">
                <DialogTitle>我的列表</DialogTitle>
                <DialogDescription>
                  将创作者按兴趣或圈层分组浏览，可设为私密、仅链接可见或公开分享，删除列表不会影响关注关系。
                </DialogDescription>
              </DialogHeader>
            </div>
          )}
          <Button
            type="button"
            variant="gradient"
            size="sm"
            data-testid="lists-manager-new-btn"
            disabled={lists.length >= MAX_LISTS_PER_USER}
            onClick={() => {
              setCreateMode((prev) => !prev);
              setEditMode(false);
              setError(null);
            }}
            className="h-8 shrink-0 px-3"
          >
            <Plus className="h-3.5 w-3.5" />
            新建列表
          </Button>
        </div>

        {error && <Banner variant="danger">{error}</Banner>}

        {createMode && (
          <form
            onSubmit={handleCreateList}
            data-testid="lists-manager-create-form"
            className="space-y-2.5 rounded-xl border border-line-strong bg-surface-subtle/60 p-3.5"
          >
            <div className="text-xs font-semibold text-ink-primary">
              新建私密列表（{lists.length}/{MAX_LISTS_PER_USER}）
            </div>
            <Input
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              maxLength={MAX_LIST_NAME_LENGTH}
              placeholder="列表名称（1-30 个字符，例如：前端开发、核心好友）"
              data-testid="lists-manager-create-name"
              className="h-9 text-xs"
            />
            <Input
              value={createDescription}
              onChange={(e) => setCreateDescription(e.target.value)}
              maxLength={MAX_LIST_DESCRIPTION_LENGTH}
              placeholder="简介（可选，最多 120 个字符）"
              data-testid="lists-manager-create-desc"
              className="h-9 text-xs"
            />
            <label className="block space-y-1 text-xs">
              <span className="block font-semibold text-ink-secondary">
                列表可见性
              </span>
              <select
                value={createVisibility}
                onChange={(e) =>
                  setCreateVisibility(e.target.value as UserListVisibility)
                }
                data-testid="lists-manager-create-visibility"
                className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none"
              >
                {USER_LIST_VISIBILITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line-subtle bg-surface px-3 py-2 text-xs">
              <input
                type="checkbox"
                checked={createExclusive}
                onChange={(e) => setCreateExclusive(e.target.checked)}
                data-testid="lists-manager-create-exclusive"
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-accent"
              />
              <span className="min-w-0">
                <span className="block font-semibold text-ink-primary">
                  从关注流隐藏成员动态
                </span>
                <span className="mt-0.5 block text-[11px] text-ink-muted">
                  开启后，该列表成员的发帖与转发不再出现在首页主关注流，仍保留在列表时间线中。
                </span>
              </span>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="block font-semibold text-ink-secondary">
                回复显示策略
              </span>
              <select
                value={createRepliesPolicy}
                onChange={(e) =>
                  setCreateRepliesPolicy(
                    e.target.value as UserListRepliesPolicy,
                  )
                }
                data-testid="lists-manager-create-replies-policy"
                className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none"
              >
                {USER_LIST_REPLIES_POLICY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateMode(false)}
                className="h-8"
              >
                取消
              </Button>
              <Button
                type="submit"
                variant="gradient"
                size="sm"
                data-testid="lists-manager-create-submit"
                disabled={creating || !createName.trim()}
                className="h-8"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                创建
              </Button>
            </div>
          </form>
        )}

        {loadingLists ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-accent" />
          </div>
        ) : lists.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface-subtle/50 px-6 py-12 text-center">
            <Lock className="mx-auto h-8 w-8 text-ink-muted" />
            <p className="mt-3 text-sm font-semibold text-ink-primary">
              还没有创建任何私密列表
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              点击右上角「新建列表」，或前往任意创作者主页点击「加入列表」快速创建。
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
            {/* Left column: user's lists */}
            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {lists.map((item) => {
                const isSelected = item.id === selectedListId;
                const pinnedIndex = item.isPinned
                  ? pinnedLists.findIndex((entry) => entry.id === item.id)
                  : -1;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center gap-1 rounded-xl border transition',
                      isSelected
                        ? 'border-accent/60 bg-accent-soft/50 text-ink-primary'
                        : 'border-line-subtle bg-surface hover:bg-surface-subtle text-ink-secondary',
                    )}
                  >
                    <button
                      type="button"
                      data-testid={`lists-manager-item-${item.id}`}
                      onClick={() => handleSelectList(item)}
                      className="flex min-w-0 flex-1 flex-col px-3 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {item.isPinned ? (
                          <Pin className="h-3 w-3 shrink-0 text-accent-text" />
                        ) : (
                          <Lock className="h-3 w-3 shrink-0 text-ink-muted" />
                        )}
                        <span className="truncate text-xs font-semibold text-ink-primary">
                          {item.name}
                        </span>
                        {item.isExclusive && (
                          <Badge
                            variant="warning"
                            data-testid={`lists-manager-item-exclusive-badge-${item.id}`}
                            className="px-1.5 text-[10px]"
                          >
                            独占
                          </Badge>
                        )}
                      </div>
                      <span className="mt-0.5 text-[11px] text-ink-muted">
                        {item.membersCount} 位成员
                        {item.isPinned ? ' · 已固定' : ''}
                      </span>
                    </button>
                    {item.isPinned && pinnedLists.length > 1 && (
                      <div className="flex shrink-0 flex-col pr-1.5">
                        <button
                          type="button"
                          data-testid={`lists-manager-move-up-${item.id}`}
                          aria-label={`上移固定列表 ${item.name}`}
                          title="上移"
                          disabled={pinnedIndex <= 0 || reorderingPins}
                          onClick={() => void handleMovePinned(item.id, 'up')}
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          data-testid={`lists-manager-move-down-${item.id}`}
                          aria-label={`下移固定列表 ${item.name}`}
                          title="下移"
                          disabled={
                            pinnedIndex < 0 ||
                            pinnedIndex >= pinnedLists.length - 1 ||
                            reorderingPins
                          }
                          onClick={() => void handleMovePinned(item.id, 'down')}
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right column: selected list details & members */}
            {selectedList && (
              <div className="min-w-0 space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle/40 p-4">
                {editMode ? (
                  <form
                    onSubmit={handleSaveEdit}
                    data-testid="lists-manager-edit-form"
                    className="space-y-2.5"
                  >
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={MAX_LIST_NAME_LENGTH}
                      placeholder="列表名称（1-30 个字符）"
                      data-testid="lists-manager-edit-name"
                      className="h-9 text-xs"
                    />
                    <Input
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      maxLength={MAX_LIST_DESCRIPTION_LENGTH}
                      placeholder="列表简介（最多 120 个字符）"
                      data-testid="lists-manager-edit-desc"
                      className="h-9 text-xs"
                    />
                    <label className="block space-y-1 text-xs">
                      <span className="block font-semibold text-ink-secondary">
                        列表可见性
                      </span>
                      <select
                        value={editVisibility}
                        onChange={(e) =>
                          setEditVisibility(
                            e.target.value as UserListVisibility,
                          )
                        }
                        data-testid="lists-manager-edit-visibility"
                        className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none"
                      >
                        {USER_LIST_VISIBILITY_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line-subtle bg-surface px-3 py-2 text-xs">
                      <input
                        type="checkbox"
                        checked={editExclusive}
                        onChange={(e) => setEditExclusive(e.target.checked)}
                        data-testid="lists-manager-edit-exclusive"
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-accent"
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold text-ink-primary">
                          从关注流隐藏成员动态
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          开启后，该列表成员的发帖与转发不再出现在首页主关注流，仍保留在列表时间线中。
                        </span>
                      </span>
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="block font-semibold text-ink-secondary">
                        回复显示策略
                      </span>
                      <select
                        value={editRepliesPolicy}
                        onChange={(e) =>
                          setEditRepliesPolicy(
                            e.target.value as UserListRepliesPolicy,
                          )
                        }
                        data-testid="lists-manager-edit-replies-policy"
                        className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs text-ink-primary focus:border-accent focus:outline-none"
                      >
                        {USER_LIST_REPLIES_POLICY_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditMode(false)}
                        className="h-8"
                      >
                        取消
                      </Button>
                      <Button
                        type="submit"
                        variant="gradient"
                        size="sm"
                        data-testid="lists-manager-edit-save"
                        disabled={savingEdit || !editName.trim()}
                        className="h-8"
                      >
                        {savingEdit && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        保存
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2.5 border-b border-line-subtle pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {normalizeClientUserListVisibility(
                          selectedList.visibility,
                        ) === 'public' ? (
                          <Globe className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        ) : normalizeClientUserListVisibility(
                            selectedList.visibility,
                          ) === 'unlisted' ? (
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        )}
                        <h3 className="truncate text-sm font-bold text-ink-primary">
                          {selectedList.name}
                        </h3>
                        <span
                          data-testid="lists-manager-detail-visibility-badge"
                          className="inline-flex items-center rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text"
                        >
                          {getUserListVisibilityBadgeLabel(
                            selectedList.visibility,
                          )}
                        </span>
                        {selectedList.isExclusive && (
                          <Badge
                            variant="warning"
                            data-testid="lists-manager-detail-exclusive-badge"
                            className="px-2"
                          >
                            <EyeOff className="h-3 w-3" />
                            独占
                          </Badge>
                        )}
                        <span
                          data-testid="lists-manager-detail-replies-policy"
                          className="inline-flex items-center rounded-full border border-line-subtle bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                        >
                          {getUserListRepliesPolicyShortLabel(
                            selectedList.repliesPolicy,
                          )}
                        </span>
                      </div>
                      {selectedList.description ? (
                        <p className="mt-1 text-xs text-ink-secondary">
                          {selectedList.description}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-ink-muted">
                          暂无简介
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="lists-manager-pin-btn"
                        disabled={
                          togglingPinId === selectedList.id ||
                          reorderingPins ||
                          (!selectedList.isPinned &&
                            pinnedLists.length >= MAX_PINNED_LISTS_PER_USER)
                        }
                        onClick={() => void handleTogglePin(selectedList)}
                        className={cn(
                          'h-8 px-2.5 text-xs',
                          selectedList.isPinned &&
                            'border-accent/50 bg-accent-soft/50 text-accent-text hover:bg-accent-soft',
                        )}
                      >
                        {togglingPinId === selectedList.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : selectedList.isPinned ? (
                          <PinOff className="h-3.5 w-3.5" />
                        ) : (
                          <Pin className="h-3.5 w-3.5" />
                        )}
                        {selectedList.isPinned ? '取消固定' : '固定到首页'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="lists-manager-view-timeline-btn"
                        onClick={() => {
                          onSelectListTimeline(selectedList.id);
                          onRequestClose?.();
                        }}
                        className="h-8 px-2.5 text-xs"
                      >
                        查看时间线
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                      {normalizeClientUserListVisibility(
                        selectedList.visibility,
                      ) !== 'private' && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="lists-manager-copy-share-link-btn"
                            onClick={() =>
                              void handleCopyShareLink(selectedList.id)
                            }
                            className="h-8 px-2.5 text-xs"
                          >
                            {copiedListId === selectedList.id ? (
                              <Check className="h-3.5 w-3.5 text-success-fg" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedListId === selectedList.id
                              ? '已复制链接'
                              : '复制分享链接'}
                          </Button>
                          {onOpenCuratedList && (
                            <a
                              href={buildCuratedListHref(selectedList.id)}
                              data-testid="lists-manager-open-detail-link"
                              onClick={(e) =>
                                handleClientNavigation(e, () => {
                                  onOpenCuratedList(selectedList.id);
                                  onRequestClose?.();
                                })
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-xl border border-line-strong bg-surface px-2.5 text-xs font-semibold text-ink-secondary transition hover:border-accent/40 hover:text-ink-primary"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              详情页
                            </a>
                          )}
                        </>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="lists-manager-edit-btn"
                        onClick={handleStartEdit}
                        className="h-8 px-2.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="lists-manager-delete-btn"
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="h-8 px-2.5 text-xs text-danger-fg hover:border-danger-border hover:bg-danger-bg"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除
                      </Button>
                    </div>
                  </div>
                )}

                {/* Members list */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-ink-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      列表成员（{members.length}）
                    </span>
                  </div>

                  {/* Inline creator search to add members */}
                  <UserCandidateSearchPicker
                    query={memberSearchQuery}
                    onQueryChange={setMemberSearchQuery}
                    results={memberSearchResults}
                    searching={searchingCandidates}
                    error={memberSearchError}
                    placeholder="搜索创作者昵称并一键加入列表..."
                    inputAriaLabel="搜索创作者添加成员"
                    inputTestId="lists-manager-member-search-input"
                    resultsTestId="lists-manager-member-search-results"
                    getRowTestId={(candidate) =>
                      `lists-manager-candidate-${candidate.id}`
                    }
                    loadingText="正在搜索创作者..."
                    emptyText="未找到可添加的创作者"
                    showBio
                    showClearButton
                    showLoadingSpinner
                    onClear={resetMemberSearch}
                    excludeIds={memberIdSet}
                    resultsContainerClassName="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-line-subtle bg-surface p-1.5"
                    rowClassName="border-transparent bg-transparent px-2 py-1.5 transition hover:bg-surface-subtle"
                    nicknameClassName="font-semibold"
                    stateTextClassName="px-2 py-2 text-[11px]"
                    onSelectCandidate={(candidate) => {
                      if (addingMemberId || removingMemberId) {
                        return;
                      }
                      void handleAddMember(candidate);
                    }}
                    renderAction={(candidate) => {
                      const isAdding = addingMemberId === candidate.id;
                      return (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid={`lists-manager-add-candidate-${candidate.id}`}
                          disabled={
                            Boolean(addingMemberId) || Boolean(removingMemberId)
                          }
                          onClick={() => handleAddMember(candidate)}
                          className="h-7 shrink-0 px-2 text-[11px]"
                        >
                          {isAdding ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <UserPlus className="h-3 w-3" />
                          )}
                          加入
                        </Button>
                      );
                    }}
                  />

                  {loadingMembers ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-4 w-4 animate-spin text-accent" />
                    </div>
                  ) : members.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-line-strong bg-surface/70 px-4 py-6 text-center text-xs text-ink-muted">
                      该列表暂无成员。可在上方直接搜索创作者昵称一键加入，或前往创作者主页添加。
                    </div>
                  ) : (
                    <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {members.map((member) => (
                        <div
                          key={member.id}
                          data-testid={`lists-manager-member-${member.id}`}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-line-subtle bg-surface px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onOpenUser?.(member.id);
                              onRequestClose?.();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <AvatarBadge
                              nickname={member.nickname}
                              seed={member.avatarSeed}
                              avatarUrl={member.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1">
                                <span className="truncate text-xs font-semibold text-ink-primary hover:underline">
                                  {member.nickname}
                                </span>
                                {member.isOfficial && (
                                  <OfficialBadge
                                    label={member.officialBadge}
                                    size="sm"
                                  />
                                )}
                              </div>
                              {member.bio && (
                                <p className="truncate text-[11px] text-ink-muted">
                                  {member.bio}
                                </p>
                              )}
                            </div>
                          </button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid={`lists-manager-remove-member-${member.id}`}
                            disabled={removingMemberId === member.id}
                            onClick={() => handleRemoveMember(member)}
                            className="h-7 shrink-0 px-2 text-[11px]"
                          >
                            {removingMemberId === member.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <UserMinus className="h-3 w-3" />
                            )}
                            移除
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={`删除列表「${selectedList?.name ?? ''}」？`}
        description="删除后该列表及其成员记录将被清除，但不会影响你与这些用户的全局关注关系。"
        confirmLabel="确认删除"
        variant="destructive"
        loading={deletingList}
        testId="lists-manager-delete-confirm-dialog"
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}

export function UserListsManagerDialog({
  open,
  onOpenChange,
  initialSelectedListId,
  activeListId,
  onSelectListTimeline,
  onOpenCuratedList,
  onOpenUser,
  onListsChanged,
  onToast,
}: UserListsManagerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="user-lists-manager-dialog"
        className="max-w-2xl p-6"
      >
        <UserListsManagerPanel
          active={open}
          initialSelectedListId={initialSelectedListId}
          activeListId={activeListId}
          onRequestClose={() => onOpenChange(false)}
          onSelectListTimeline={onSelectListTimeline}
          onOpenCuratedList={onOpenCuratedList}
          onOpenUser={onOpenUser}
          onListsChanged={onListsChanged}
          onToast={onToast}
        />
      </DialogContent>
    </Dialog>
  );
}
