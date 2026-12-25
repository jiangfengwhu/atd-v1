import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import {
  ApiError,
  api,
  type MentionCandidateItem,
  type ModerationListActionMode,
  type ModerationListItem,
  type ModerationListLimits,
  type ModerationListMemberItem,
} from '@/lib/api';
import { buildModerationListHref } from '@/lib/routes';
import { emitSafetySync } from '@/lib/safetySync';
import { cn } from '@/lib/utils';

const DEFAULT_LIMITS: ModerationListLimits = {
  maxOwnedLists: 10,
  maxMembersPerList: 500,
  maxSubscriptions: 20,
};

export interface ModerationListsTabPanelProps {
  active: boolean;
  onOpenUser?: (userId: string) => void;
  onOpenModerationList?: (listId: string) => void;
  onRequestClose?: () => void;
  onChanged?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onCountsUpdated?: (total: number) => void;
}

export function ModerationListsTabPanel({
  active,
  onOpenUser,
  onOpenModerationList,
  onRequestClose,
  onChanged,
  onCountsUpdated,
}: ModerationListsTabPanelProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [ownedLists, setOwnedLists] = React.useState<ModerationListItem[]>([]);
  const [subscriptions, setSubscriptions] = React.useState<
    ModerationListItem[]
  >([]);
  const [limits, setLimits] =
    React.useState<ModerationListLimits>(DEFAULT_LIMITS);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<ModerationListItem | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  // Create / Edit form state
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingListId, setEditingListId] = React.useState<string | null>(null);
  const [nameInput, setNameInput] = React.useState('');
  const [descInput, setDescInput] = React.useState('');
  const [recommendedMode, setRecommendedMode] =
    React.useState<ModerationListActionMode>('mute');
  const [formSubmitting, setFormSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Member management state for a selected owned list
  const [managingListId, setManagingListId] = React.useState<string | null>(
    null,
  );
  const [members, setMembers] = React.useState<ModerationListMemberItem[]>([]);
  const [membersTotal, setMembersTotal] = React.useState(0);
  const [membersHasMore, setMembersHasMore] = React.useState(false);
  const [membersLoading, setMembersLoading] = React.useState(false);
  const [membersLoadingMore, setMembersLoadingMore] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchResults, setSearchResults] = React.useState<
    MentionCandidateItem[]
  >([]);
  const [checkedSearchMemberIds, setCheckedSearchMemberIds] = React.useState<
    Set<string>
  >(() => new Set());
  const [searching, setSearching] = React.useState(false);
  const [memberBusyId, setMemberBusyId] = React.useState<string | null>(null);
  const searchSeqRef = React.useRef(0);
  const membersSeqRef = React.useRef(0);

  const loadMyLists = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listMyModerationLists();
      setOwnedLists(res.ownedLists);
      setSubscriptions(res.subscriptions);
      setLimits(res.limits ?? DEFAULT_LIMITS);
      onCountsUpdated?.(res.ownedLists.length + res.subscriptions.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载治理名单失败');
    } finally {
      setLoading(false);
    }
  }, [onCountsUpdated]);

  React.useEffect(() => {
    if (active) {
      void loadMyLists();
    } else {
      setFormOpen(false);
      setEditingListId(null);
      setManagingListId(null);
      setDeleteTarget(null);
      setDeleteError(null);
      setSearchQuery('');
      setSearchResults([]);
      setCheckedSearchMemberIds(new Set());
    }
  }, [active, loadMyLists]);

  const loadMembers = React.useCallback(
    async (listId: string, options?: { append?: boolean; offset?: number }) => {
      const append = Boolean(options?.append);
      const offset = options?.offset ?? 0;
      const seq = ++membersSeqRef.current;
      if (append) {
        setMembersLoadingMore(true);
      } else {
        setMembersLoading(true);
      }
      try {
        const res = await api.listModerationListMembers(listId, {
          limit: 50,
          offset,
        });
        if (membersSeqRef.current !== seq) return;
        setMembers((prev) => {
          if (!append) return res.members;
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...res.members.filter((m) => !seen.has(m.id))];
        });
        setMembersTotal(res.total);
        setMembersHasMore(res.hasMore);
      } catch (err) {
        if (membersSeqRef.current !== seq) return;
        setError(err instanceof ApiError ? err.message : '加载名单成员失败');
      } finally {
        if (membersSeqRef.current === seq) {
          setMembersLoading(false);
          setMembersLoadingMore(false);
        }
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!managingListId) {
      membersSeqRef.current += 1;
      setMembers([]);
      setMembersTotal(0);
      setMembersHasMore(false);
      setMembersLoading(false);
      setMembersLoadingMore(false);
      setSearchQuery('');
      setSearchResults([]);
      setCheckedSearchMemberIds(new Set());
      return;
    }
    setSearchQuery('');
    setSearchResults([]);
    setCheckedSearchMemberIds(new Set());
    void loadMembers(managingListId, { append: false, offset: 0 });
  }, [managingListId, loadMembers]);

  React.useEffect(() => {
    if (!managingListId) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setSearchResults([]);
      setCheckedSearchMemberIds(new Set());
      setSearching(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    const activeListId = managingListId;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await api.searchMentionCandidates(trimmed, 8);
          if (searchSeqRef.current !== seq) return;
          setSearchResults(res.users);
          if (res.users.length === 0) {
            setCheckedSearchMemberIds(new Set());
            return;
          }
          try {
            const checkRes = await api.checkModerationListMembers(
              activeListId,
              res.users.map((u) => u.id),
            );
            if (searchSeqRef.current !== seq) return;
            setCheckedSearchMemberIds(new Set(checkRes.memberIds));
          } catch {
            if (searchSeqRef.current !== seq) return;
            setCheckedSearchMemberIds(new Set());
          }
        } catch {
          if (searchSeqRef.current !== seq) return;
          setSearchResults([]);
          setCheckedSearchMemberIds(new Set());
        } finally {
          if (searchSeqRef.current === seq) {
            setSearching(false);
          }
        }
      })();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [managingListId, searchQuery]);

  const openCreateForm = () => {
    setEditingListId(null);
    setNameInput('');
    setDescInput('');
    setRecommendedMode('mute');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (list: ModerationListItem) => {
    setEditingListId(list.id);
    setNameInput(list.name);
    setDescInput(list.description);
    setRecommendedMode(list.recommendedMode);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSubmitting) return;
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setFormError('请输入治理名单名称');
      return;
    }
    setFormSubmitting(true);
    setFormError(null);
    try {
      if (editingListId) {
        const res = await api.updateModerationList(editingListId, {
          name: trimmedName,
          description: descInput.trim(),
          recommendedMode,
        });
        setOwnedLists((prev) =>
          prev.map((item) => (item.id === editingListId ? res.list : item)),
        );
        onChanged?.(`已更新治理名单「${res.list.name}」`, 'success');
      } else {
        const res = await api.createModerationList({
          name: trimmedName,
          description: descInput.trim(),
          recommendedMode,
        });
        setOwnedLists((prev) => {
          const next = [res.list, ...prev];
          onCountsUpdated?.(next.length + subscriptions.length);
          return next;
        });
        setManagingListId(res.list.id);
        onChanged?.(`已创建公开治理名单「${res.list.name}」`, 'success');
      }
      setFormOpen(false);
      setEditingListId(null);
      setNameInput('');
      setDescInput('');
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : '保存治理名单失败，请稍后重试',
      );
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteList = async (list: ModerationListItem) => {
    if (busyId) return;
    setBusyId(`del:${list.id}`);
    setError(null);
    setDeleteError(null);
    try {
      await api.deleteModerationList(list.id);
      const nextOwned = ownedLists.filter((item) => item.id !== list.id);
      const nextSubs = subscriptions.filter((item) => item.id !== list.id);
      setOwnedLists(nextOwned);
      setSubscriptions(nextSubs);
      onCountsUpdated?.(nextOwned.length + nextSubs.length);
      if (managingListId === list.id) {
        setManagingListId(null);
      }
      setDeleteTarget(null);
      emitSafetySync({
        userId: '',
        action: 'moderation_list_unsubscribe',
        moderationListId: list.id,
      });
      onChanged?.(`已删除治理名单「${list.name}」`);
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '删除治理名单失败',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyShareLink = async (list: ModerationListItem) => {
    const shareUrl = `${window.location.origin}${buildModerationListHref(list.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(list.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === list.id ? null : prev));
      }, 1800);
      onChanged?.('已复制公开治理名单分享链接', 'success');
    } catch {
      onChanged?.(`分享链接：${shareUrl}`, 'info');
    }
  };

  const handleSwitchSubscriptionMode = async (
    list: ModerationListItem,
    nextMode: ModerationListActionMode,
  ) => {
    if (busyId || list.subscription?.actionMode === nextMode) return;
    setBusyId(`mode:${list.id}`);
    setError(null);
    try {
      const res = await api.subscribeModerationList(list.id, nextMode);
      setSubscriptions((prev) =>
        prev.map((item) =>
          item.id === list.id
            ? {
                ...item,
                subscribersCount: res.subscribersCount,
                subscription: {
                  actionMode: res.actionMode,
                  createdAt: res.createdAt,
                  updatedAt: res.updatedAt,
                },
              }
            : item,
        ),
      );
      emitSafetySync({
        userId: '',
        action: 'moderation_list_update',
        moderationListId: list.id,
        actionMode: nextMode,
      });
      onChanged?.(
        `已将「${list.name}」切换为${nextMode === 'block' ? '拉黑' : '静音'}模式`,
        'success',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '切换订阅模式失败');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnsubscribe = async (list: ModerationListItem) => {
    if (busyId) return;
    setBusyId(`unsub:${list.id}`);
    setError(null);
    try {
      await api.unsubscribeModerationList(list.id);
      const nextSubs = subscriptions.filter((item) => item.id !== list.id);
      setSubscriptions(nextSubs);
      onCountsUpdated?.(ownedLists.length + nextSubs.length);
      emitSafetySync({
        userId: '',
        action: 'moderation_list_unsubscribe',
        moderationListId: list.id,
      });
      onChanged?.(`已退订治理名单「${list.name}」`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '退订治理名单失败');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddMember = async (candidate: MentionCandidateItem) => {
    if (!managingListId || memberBusyId) return;
    setMemberBusyId(`add:${candidate.id}`);
    setError(null);
    try {
      const res = await api.addModerationListMember(
        managingListId,
        candidate.id,
      );
      if (!res.alreadyMember) {
        setMembers((prev) => {
          const next = [
            res.member,
            ...prev.filter((m) => m.id !== res.member.id),
          ];
          setMembersHasMore(next.length < res.membersCount);
          return next;
        });
      }
      setCheckedSearchMemberIds((prev) => {
        const next = new Set(prev);
        next.add(candidate.id);
        return next;
      });
      setMembersTotal(res.membersCount);
      setOwnedLists((prev) =>
        prev.map((item) =>
          item.id === managingListId
            ? { ...item, membersCount: res.membersCount }
            : item,
        ),
      );
      onChanged?.(
        res.alreadyMember
          ? `${candidate.nickname} 已在该治理名单中`
          : `已将 ${candidate.nickname} 加入治理名单`,
        'success',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加成员失败');
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleRemoveMember = async (member: ModerationListMemberItem) => {
    if (!managingListId || memberBusyId) return;
    setMemberBusyId(`rem:${member.id}`);
    setError(null);
    try {
      const res = await api.removeModerationListMember(
        managingListId,
        member.id,
      );
      setMembers((prev) => {
        const next = prev.filter((m) => m.id !== member.id);
        setMembersHasMore(next.length < res.membersCount);
        return next;
      });
      setCheckedSearchMemberIds((prev) => {
        if (!prev.has(member.id)) return prev;
        const next = new Set(prev);
        next.delete(member.id);
        return next;
      });
      setMembersTotal(res.membersCount);
      setOwnedLists((prev) =>
        prev.map((item) =>
          item.id === managingListId
            ? { ...item, membersCount: res.membersCount }
            : item,
        ),
      );
      onChanged?.(`已将 ${member.nickname} 移出治理名单`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '移除成员失败');
    } finally {
      setMemberBusyId(null);
    }
  };

  const memberIds = React.useMemo(
    () => new Set(members.map((m) => m.id)),
    [members],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-accent" />
      </div>
    );
  }

  return (
    <div data-testid="moderation-lists-panel" className="space-y-4">
      {error && <Banner variant="danger">{error}</Banner>}

      {/* Subscribed Moderation Lists */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-ink-primary">
              已订阅的治理名单 ({subscriptions.length}/{limits.maxSubscriptions}
              )
            </h3>
            <p className="text-[11px] text-ink-muted">
              订阅仅作为动态防护叠加层生效，不会修改你的个人拉黑或屏蔽记录。
            </p>
          </div>
        </div>

        {subscriptions.length === 0 ? (
          <p
            data-testid="moderation-subscriptions-empty"
            className="rounded-xl border border-dashed border-line-strong py-6 text-center text-xs text-ink-muted"
          >
            尚未订阅任何治理名单，打开他人分享的公开链接即可一键订阅。
          </p>
        ) : (
          <ul data-testid="moderation-subscriptions-list" className="space-y-2">
            {subscriptions.map((item) => {
              const activeMode = item.subscription?.actionMode ?? 'mute';
              const isBusy =
                busyId === `mode:${item.id}` || busyId === `unsub:${item.id}`;
              return (
                <li
                  key={item.id}
                  data-testid={`moderation-sub-item-${item.id}`}
                  className="space-y-2 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        data-testid={`moderation-sub-open-${item.id}`}
                        onClick={() => {
                          onRequestClose?.();
                          onOpenModerationList?.(item.id);
                        }}
                        className="inline-flex max-w-full items-center gap-1.5 text-left text-xs font-semibold text-ink-primary hover:text-accent-text hover:underline"
                      >
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                        <span className="truncate">{item.name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                      </button>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        维护者：{item.owner.nickname} · {item.membersCount}{' '}
                        名成员 · {item.subscribersCount} 人订阅
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      data-testid={`moderation-sub-unsubscribe-${item.id}`}
                      onClick={() => void handleUnsubscribe(item)}
                      className="h-7 shrink-0 px-2 text-xs text-danger-fg hover:bg-danger-bg"
                    >
                      退订
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg border border-line-subtle bg-surface p-0.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid={`moderation-sub-mode-mute-${item.id}`}
                        onClick={() =>
                          void handleSwitchSubscriptionMode(item, 'mute')
                        }
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition',
                          activeMode === 'mute'
                            ? 'bg-accent-soft text-accent-text shadow-sm'
                            : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        <VolumeX className="h-3 w-3" />
                        静音
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid={`moderation-sub-mode-block-${item.id}`}
                        onClick={() =>
                          void handleSwitchSubscriptionMode(item, 'block')
                        }
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition',
                          activeMode === 'block'
                            ? 'bg-danger-bg text-danger-fg shadow-sm'
                            : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        <Ban className="h-3 w-3" />
                        拉黑
                      </button>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyShareLink(item)}
                      className="h-7 px-2 text-[11px]"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3 w-3 text-success" />
                          已复制
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          分享链接
                        </>
                      )}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Owned Moderation Lists */}
      <section className="space-y-2.5 border-t border-line-subtle pt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-ink-primary">
              我创建的公开治理名单 ({ownedLists.length}/{limits.maxOwnedLists})
            </h3>
            <p className="text-[11px] text-ink-muted">
              添加或移除成员不会通知对方，订阅者将在下次刷新后自动生效。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="moderation-list-create-btn"
            disabled={ownedLists.length >= limits.maxOwnedLists}
            onClick={openCreateForm}
            className="h-7 shrink-0 px-2.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            新建名单
          </Button>
        </div>

        {formOpen && (
          <form
            data-testid="moderation-list-form"
            onSubmit={handleSubmitForm}
            className="space-y-2.5 rounded-xl border border-line-strong bg-surface-subtle p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-primary">
                {editingListId ? '编辑治理名单' : '创建公开治理名单'}
              </span>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-xs text-ink-muted hover:text-ink-primary"
              >
                取消
              </button>
            </div>
            {formError && <Banner variant="danger">{formError}</Banner>}
            <Input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="名单名称（如：广告机器人清理名单）"
              maxLength={40}
              data-testid="moderation-list-name-input"
              className="h-8 text-xs"
            />
            <Textarea
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              placeholder="简要说明收录标准与维护原则（选填，最多 200 字）"
              maxLength={200}
              rows={2}
              data-testid="moderation-list-desc-input"
              className="min-h-[60px] text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-ink-secondary">推荐订阅模式：</span>
                <button
                  type="button"
                  data-testid="moderation-list-rec-mute"
                  onClick={() => setRecommendedMode('mute')}
                  className={cn(
                    'rounded-md border px-2 py-0.5 text-[11px] font-medium transition',
                    recommendedMode === 'mute'
                      ? 'border-accent bg-accent-soft text-accent-text'
                      : 'border-line-subtle bg-surface text-ink-secondary',
                  )}
                >
                  推荐静音
                </button>
                <button
                  type="button"
                  data-testid="moderation-list-rec-block"
                  onClick={() => setRecommendedMode('block')}
                  className={cn(
                    'rounded-md border px-2 py-0.5 text-[11px] font-medium transition',
                    recommendedMode === 'block'
                      ? 'border-danger-border bg-danger-bg text-danger-fg'
                      : 'border-line-subtle bg-surface text-ink-secondary',
                  )}
                >
                  推荐拉黑
                </button>
              </div>
              <Button
                type="submit"
                variant="gradient"
                size="sm"
                disabled={formSubmitting}
                data-testid="moderation-list-submit-btn"
                className="h-7 px-3 text-xs"
              >
                {formSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : editingListId ? (
                  '保存修改'
                ) : (
                  '创建名单'
                )}
              </Button>
            </div>
          </form>
        )}

        {ownedLists.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong py-6 text-center text-xs text-ink-muted">
            你还没有创建过公开治理名单
          </p>
        ) : (
          <ul data-testid="moderation-owned-list" className="space-y-2">
            {ownedLists.map((item) => {
              const isManaging = managingListId === item.id;
              return (
                <li
                  key={item.id}
                  data-testid={`moderation-owned-item-${item.id}`}
                  className="space-y-2.5 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`moderation-owned-open-${item.id}`}
                          onClick={() => {
                            onRequestClose?.();
                            onOpenModerationList?.(item.id);
                          }}
                          className="inline-flex items-center gap-1 text-left text-xs font-semibold text-ink-primary hover:text-accent-text hover:underline"
                        >
                          <span className="truncate">{item.name}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                        </button>
                        <span className="rounded-full border border-line-subtle bg-surface px-1.5 py-0.5 text-[10px] text-ink-secondary">
                          {item.recommendedMode === 'block'
                            ? '推荐拉黑'
                            : '推荐静音'}
                        </span>
                      </div>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-secondary">
                          {item.description}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-ink-muted">
                        {item.membersCount}/{limits.maxMembersPerList} 名成员 ·{' '}
                        {item.subscribersCount} 人订阅
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant={isManaging ? 'default' : 'outline'}
                      size="sm"
                      data-testid={`moderation-owned-members-btn-${item.id}`}
                      onClick={() =>
                        setManagingListId(isManaging ? null : item.id)
                      }
                      className="h-7 px-2 text-[11px]"
                    >
                      <Users className="h-3 w-3" />
                      {isManaging ? '收起成员' : '管理成员'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid={`moderation-owned-copy-btn-${item.id}`}
                      onClick={() => void handleCopyShareLink(item)}
                      className="h-7 px-2 text-[11px]"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3 w-3 text-success" />
                          已复制链接
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          复制公开链接
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditForm(item)}
                      className="h-7 px-2 text-[11px]"
                    >
                      <Pencil className="h-3 w-3" />
                      编辑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyId === `del:${item.id}`}
                      data-testid={`moderation-owned-delete-btn-${item.id}`}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(item);
                      }}
                      className="h-7 px-2 text-[11px] text-danger-fg hover:bg-danger-bg"
                    >
                      <Trash2 className="h-3 w-3" />
                      删除
                    </Button>
                  </div>

                  {isManaging && (
                    <div
                      data-testid={`moderation-members-manager-${item.id}`}
                      className="space-y-2.5 rounded-lg border border-line-subtle bg-surface p-2.5"
                    >
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="搜索昵称添加账号到名单（不会通知对方）"
                          data-testid="moderation-member-search-input"
                          className="h-7 pl-8 text-xs"
                        />
                      </div>

                      {searchQuery.trim() && (
                        <div className="space-y-1">
                          {searching ? (
                            <p className="py-2 text-center text-[11px] text-ink-muted">
                              正在搜索用户...
                            </p>
                          ) : searchResults.length === 0 ? (
                            <p className="py-2 text-center text-[11px] text-ink-muted">
                              未找到匹配用户
                            </p>
                          ) : (
                            <ul className="space-y-1">
                              {searchResults.map((candidate) => {
                                const alreadyIn =
                                  memberIds.has(candidate.id) ||
                                  checkedSearchMemberIds.has(candidate.id);
                                return (
                                  <li
                                    key={candidate.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-line-subtle bg-surface-subtle px-2.5 py-1.5"
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <AvatarBadge
                                        nickname={candidate.nickname}
                                        seed={candidate.avatarSeed}
                                        avatarUrl={candidate.avatarUrl}
                                        size="sm"
                                      />
                                      <span className="truncate text-xs font-medium text-ink-primary">
                                        {candidate.nickname}
                                      </span>
                                      {candidate.isOfficial && (
                                        <OfficialBadge
                                          label={candidate.officialBadge}
                                        />
                                      )}
                                    </div>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={
                                        alreadyIn ||
                                        memberBusyId === `add:${candidate.id}`
                                      }
                                      data-testid={`moderation-member-add-${candidate.id}`}
                                      onClick={() =>
                                        void handleAddMember(candidate)
                                      }
                                      className="h-6 px-2 text-[11px]"
                                    >
                                      <UserPlus className="h-3 w-3" />
                                      {alreadyIn ? '已在名单' : '添加'}
                                    </Button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-ink-secondary">
                          名单成员 ({membersTotal})
                        </div>
                        {membersLoading ? (
                          <div className="flex justify-center py-4">
                            <Loader2 className="h-4 w-4 animate-spin text-accent" />
                          </div>
                        ) : members.length === 0 ? (
                          <p className="py-3 text-center text-[11px] text-ink-muted">
                            暂无成员，使用上方搜索框添加账号
                          </p>
                        ) : (
                          <ul className="max-h-52 space-y-1 overflow-y-auto">
                            {members.map((member) => (
                              <li
                                key={member.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-line-subtle bg-surface-subtle px-2.5 py-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRequestClose?.();
                                    onOpenUser?.(member.id);
                                  }}
                                  className="flex min-w-0 items-center gap-2 text-left hover:underline"
                                >
                                  <AvatarBadge
                                    nickname={member.nickname}
                                    seed={member.avatarSeed}
                                    avatarUrl={member.avatarUrl}
                                    size="sm"
                                  />
                                  <span className="truncate text-xs font-medium text-ink-primary">
                                    {member.nickname}
                                  </span>
                                  {member.isOfficial && (
                                    <OfficialBadge
                                      label={member.officialBadge}
                                    />
                                  )}
                                </button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={memberBusyId === `rem:${member.id}`}
                                  data-testid={`moderation-member-remove-${member.id}`}
                                  onClick={() =>
                                    void handleRemoveMember(member)
                                  }
                                  className="h-6 px-2 text-[11px] text-danger-fg hover:bg-danger-bg"
                                >
                                  <UserMinus className="h-3 w-3" />
                                  移除
                                </Button>
                              </li>
                            ))}
                          </ul>
                        )}
                        {!membersLoading &&
                          membersHasMore &&
                          managingListId && (
                            <div className="pt-1 text-center">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={membersLoadingMore}
                                data-testid="moderation-members-load-more-btn"
                                onClick={() =>
                                  void loadMembers(managingListId, {
                                    append: true,
                                    offset: members.length,
                                  })
                                }
                                className="h-7 px-3 text-[11px]"
                              >
                                {membersLoadingMore && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                加载更多成员 ({members.length}/{membersTotal})
                              </Button>
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title="确认删除治理名单"
        description={
          deleteTarget
            ? `删除「${deleteTarget.name}」后将永久移除名单内的 ${deleteTarget.membersCount} 名成员记录，并同步取消 ${deleteTarget.subscribersCount} 位订阅者的订阅关系，此操作不可撤销。`
            : ''
        }
        confirmLabel="确认删除"
        cancelLabel="取消"
        variant="destructive"
        loading={Boolean(deleteTarget && busyId === `del:${deleteTarget.id}`)}
        error={deleteError}
        testId="moderation-list-delete-confirm-dialog"
        onConfirm={() => {
          if (deleteTarget) {
            return handleDeleteList(deleteTarget);
          }
        }}
      />
    </div>
  );
}
