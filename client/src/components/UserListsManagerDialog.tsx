import {
  ArrowRight,
  Edit3,
  List,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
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
import {
  ApiError,
  api,
  type MentionCandidateItem,
  type UserListItem,
  type UserListMemberItem,
} from '@/lib/api';
import { cn } from '@/lib/utils';

const MAX_LISTS_PER_USER = 20;
const MAX_LIST_NAME_LENGTH = 30;
const MAX_LIST_DESCRIPTION_LENGTH = 120;

interface UserListsManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSelectedListId?: string | null;
  activeListId?: string;
  onSelectListTimeline: (listId: string) => void;
  onOpenUser?: (userId: string) => void;
  onListsChanged: (lists: UserListItem[], deletedListId?: string) => void;
  onToast?: (message: string) => void;
}

export function UserListsManagerDialog({
  open,
  onOpenChange,
  initialSelectedListId,
  activeListId,
  onSelectListTimeline,
  onOpenUser,
  onListsChanged,
  onToast,
}: UserListsManagerDialogProps) {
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
  const [creating, setCreating] = React.useState(false);

  // Edit form state
  const [editMode, setEditMode] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Remove member / Delete list state
  const [removingMemberId, setRemovingMemberId] = React.useState<string | null>(
    null,
  );
  const [addingMemberId, setAddingMemberId] = React.useState<string | null>(
    null,
  );
  const [memberSearchQuery, setMemberSearchQuery] = React.useState('');
  const [memberSearchResults, setMemberSearchResults] = React.useState<
    MentionCandidateItem[]
  >([]);
  const [searchingCandidates, setSearchingCandidates] = React.useState(false);
  const [memberSearchError, setMemberSearchError] = React.useState<
    string | null
  >(null);
  const searchSeqRef = React.useRef(0);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [deletingList, setDeletingList] = React.useState(false);

  const selectedList = React.useMemo(
    () => lists.find((item) => item.id === selectedListId) ?? null,
    [lists, selectedListId],
  );

  const memberIdSet = React.useMemo(
    () => new Set(members.map((item) => item.id)),
    [members],
  );

  const filteredCandidates = React.useMemo(
    () => memberSearchResults.filter((item) => !memberIdSet.has(item.id)),
    [memberSearchResults, memberIdSet],
  );

  const resetMemberSearch = React.useCallback(() => {
    searchSeqRef.current += 1;
    setMemberSearchQuery('');
    setMemberSearchResults([]);
    setSearchingCandidates(false);
    setMemberSearchError(null);
  }, []);

  const onListsChangedRef = React.useRef(onListsChanged);
  onListsChangedRef.current = onListsChanged;

  const loadMembers = React.useCallback(async (listId: string) => {
    setLoadingMembers(true);
    setError(null);
    try {
      const res = await api.getUserListMembers(listId);
      setMembers(res.members);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载列表成员失败');
      setMembers([]);
    } finally {
      setLoadingMembers(false);
    }
  }, []);

  const loadLists = React.useCallback(
    async (preferredId?: string | null) => {
      setLoadingLists(true);
      setError(null);
      try {
        const res = await api.listUserLists();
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
          setMembers([]);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '加载个人列表失败');
      } finally {
        setLoadingLists(false);
      }
    },
    [loadMembers],
  );

  React.useEffect(() => {
    if (open) {
      setCreateMode(false);
      setEditMode(false);
      setCreateName('');
      setCreateDescription('');
      setConfirmDeleteOpen(false);
      resetMemberSearch();
      void loadLists(initialSelectedListId ?? activeListId ?? null);
    }
  }, [open, initialSelectedListId, activeListId, loadLists, resetMemberSearch]);

  React.useEffect(() => {
    if (!open || !selectedListId) return;
    const trimmed = memberSearchQuery.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setMemberSearchResults([]);
      setSearchingCandidates(false);
      setMemberSearchError(null);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearchingCandidates(true);
    setMemberSearchError(null);

    const timer = window.setTimeout(() => {
      void api
        .searchMentionCandidates(trimmed, 8)
        .then((res) => {
          if (searchSeqRef.current !== seq) return;
          setMemberSearchResults(res.users);
        })
        .catch((err) => {
          if (searchSeqRef.current !== seq) return;
          setMemberSearchError(
            err instanceof ApiError ? err.message : '搜索创作者失败',
          );
          setMemberSearchResults([]);
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setSearchingCandidates(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, selectedListId, memberSearchQuery]);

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
      });
      const nextLists = [res.list, ...lists];
      setLists(nextLists);
      onListsChangedRef.current(nextLists);
      setSelectedListId(res.list.id);
      setMembers([]);
      setCreateName('');
      setCreateDescription('');
      setCreateMode(false);
      resetMemberSearch();
      onToast?.(`已创建私密列表「${res.list.name}」`);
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
      });
      const nextLists = lists.map((item) =>
        item.id === selectedList.id ? res.list : item,
      );
      setLists(nextLists);
      onListsChangedRef.current(nextLists);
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
      onListsChangedRef.current(nextLists);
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
      onListsChangedRef.current(nextLists);
      onToast?.(`已将 ${member.nickname} 移出「${selectedList.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '移除成员失败');
    } finally {
      setRemovingMemberId(null);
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
      onListsChangedRef.current(nextLists, deletedId);
      setConfirmDeleteOpen(false);
      setEditMode(false);
      resetMemberSearch();
      const nextSelected = nextLists[0]?.id ?? null;
      setSelectedListId(nextSelected);
      if (nextSelected) {
        void loadMembers(nextSelected);
      } else {
        setMembers([]);
      }
      onToast?.(`已删除列表「${deletedName}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除列表失败');
    } finally {
      setDeletingList(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="user-lists-manager-dialog"
          className="max-w-2xl p-6"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 pr-6">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                  <List className="h-5 w-5" />
                </div>
                <DialogHeader className="min-w-0 space-y-1">
                  <DialogTitle>我的私密列表</DialogTitle>
                  <DialogDescription>
                    将创作者按兴趣或圈层分组浏览，列表仅自己可见，删除列表不会影响关注关系。
                  </DialogDescription>
                </DialogHeader>
              </div>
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
                    {creating && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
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
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`lists-manager-item-${item.id}`}
                        onClick={() => handleSelectList(item)}
                        className={cn(
                          'flex w-full flex-col rounded-xl border px-3 py-2.5 text-left transition',
                          isSelected
                            ? 'border-accent/60 bg-accent-soft/50 text-ink-primary'
                            : 'border-line-subtle bg-surface hover:bg-surface-subtle text-ink-secondary',
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          <Lock className="h-3 w-3 shrink-0 text-ink-muted" />
                          <span className="truncate text-xs font-semibold text-ink-primary">
                            {item.name}
                          </span>
                        </div>
                        <span className="mt-0.5 text-[11px] text-ink-muted">
                          {item.membersCount} 位成员
                        </span>
                      </button>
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
                          <div className="flex items-center gap-1.5">
                            <Lock className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                            <h3 className="truncate text-sm font-bold text-ink-primary">
                              {selectedList.name}
                            </h3>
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
                            data-testid="lists-manager-view-timeline-btn"
                            onClick={() => {
                              onSelectListTimeline(selectedList.id);
                              onOpenChange(false);
                            }}
                            className="h-8 px-2.5 text-xs"
                          >
                            查看时间线
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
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
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                          <Input
                            value={memberSearchQuery}
                            onChange={(e) =>
                              setMemberSearchQuery(e.target.value)
                            }
                            placeholder="搜索创作者昵称并一键加入列表..."
                            aria-label="搜索创作者添加成员"
                            data-testid="lists-manager-member-search-input"
                            className="h-8 pl-8 pr-7 text-xs"
                          />
                          {memberSearchQuery && (
                            <button
                              type="button"
                              aria-label="清除搜索"
                              onClick={resetMemberSearch}
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        {memberSearchQuery.trim() && (
                          <div
                            data-testid="lists-manager-member-search-results"
                            className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-line-subtle bg-surface p-1.5"
                          >
                            {searchingCandidates ? (
                              <div className="flex items-center justify-center gap-1.5 py-3 text-[11px] text-ink-muted">
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                                <span>正在搜索创作者...</span>
                              </div>
                            ) : memberSearchError ? (
                              <p className="px-2 py-2 text-center text-[11px] text-danger-fg">
                                {memberSearchError}
                              </p>
                            ) : filteredCandidates.length === 0 ? (
                              <p className="px-2 py-2 text-center text-[11px] text-ink-muted">
                                未找到可添加的创作者
                              </p>
                            ) : (
                              filteredCandidates.map((candidate) => {
                                const isAdding =
                                  addingMemberId === candidate.id;
                                return (
                                  <div
                                    key={candidate.id}
                                    data-testid={`lists-manager-candidate-${candidate.id}`}
                                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition hover:bg-surface-subtle"
                                  >
                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                      <AvatarBadge
                                        nickname={candidate.nickname}
                                        seed={candidate.avatarSeed}
                                        avatarUrl={candidate.avatarUrl}
                                        size="sm"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1">
                                          <span className="truncate text-xs font-semibold text-ink-primary">
                                            {candidate.nickname}
                                          </span>
                                          {candidate.isOfficial && (
                                            <OfficialBadge
                                              label={candidate.officialBadge}
                                              size="sm"
                                            />
                                          )}
                                        </div>
                                        {candidate.bio && (
                                          <p className="truncate text-[11px] text-ink-muted">
                                            {candidate.bio}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      data-testid={`lists-manager-add-candidate-${candidate.id}`}
                                      disabled={
                                        Boolean(addingMemberId) ||
                                        Boolean(removingMemberId)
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
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>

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
                                  onOpenChange(false);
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
        </DialogContent>
      </Dialog>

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
