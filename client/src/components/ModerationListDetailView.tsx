import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Flag,
  Loader2,
  Search,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Users,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import type { ReportTarget } from '@/components/ReportDialog';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ApiError,
  api,
  type MentionCandidateItem,
  type ModerationListActionMode,
  type ModerationListItem,
  type ModerationListMemberItem,
  type UserProfile,
} from '@/lib/api';
import { buildModerationListHref } from '@/lib/routes';
import { emitSafetySync } from '@/lib/safetySync';
import { cn } from '@/lib/utils';

const MEMBERS_PAGE_SIZE = 20;

export interface ModerationListDetailViewProps {
  listId: string;
  user: UserProfile | null;
  onGoBack: () => void;
  onOpenUserProfile: (userId: string) => void;
  onRequireAuth: (pendingAction?: () => void) => void;
  onReportTarget?: (target: ReportTarget) => void;
  onToast?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ModerationListDetailView({
  listId,
  user,
  onGoBack,
  onOpenUserProfile,
  onRequireAuth,
  onReportTarget,
  onToast,
}: ModerationListDetailViewProps) {
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [list, setList] = React.useState<ModerationListItem | null>(null);
  const [members, setMembers] = React.useState<ModerationListMemberItem[]>([]);
  const [membersTotal, setMembersTotal] = React.useState(0);
  const [hasMore, setHasMore] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [subBusy, setSubBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  // Owner quick add member state
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchResults, setSearchResults] = React.useState<
    MentionCandidateItem[]
  >([]);
  const [searching, setSearching] = React.useState(false);
  const [memberBusyId, setMemberBusyId] = React.useState<string | null>(null);
  const searchSeqRef = React.useRef(0);

  const loadDetail = React.useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const [detailRes, membersRes] = await Promise.all([
        api.getModerationList(listId),
        api.listModerationListMembers(listId, {
          limit: MEMBERS_PAGE_SIZE,
          offset: 0,
        }),
      ]);
      setList(detailRes.list);
      setMembers(membersRes.members);
      setMembersTotal(membersRes.total);
      setHasMore(membersRes.hasMore);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
        setList(null);
      } else {
        setError(
          err instanceof ApiError ? err.message : '加载治理名单详情失败',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [listId]);

  const viewerId = user?.id ?? null;

  React.useEffect(() => {
    void viewerId;
    void loadDetail();
  }, [loadDetail, viewerId]);

  React.useEffect(() => {
    if (!list?.isOwner) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchSeqRef.current += 1;
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void api
        .searchMentionCandidates(trimmed, 8)
        .then((res) => {
          if (searchSeqRef.current !== seq) return;
          setSearchResults(res.users);
        })
        .catch(() => {
          if (searchSeqRef.current !== seq) return;
          setSearchResults([]);
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setSearching(false);
          }
        });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [list?.isOwner, searchQuery]);

  const handleLoadMoreMembers = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await api.listModerationListMembers(listId, {
        limit: MEMBERS_PAGE_SIZE,
        offset: members.length,
      });
      setMembers((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...res.members.filter((m) => !seen.has(m.id))];
      });
      setMembersTotal(res.total);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载更多成员失败');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSubscribe = async (mode: ModerationListActionMode) => {
    if (!list || subBusy) return;
    if (!user) {
      onRequireAuth(() => {
        void handleSubscribe(mode);
      });
      return;
    }
    setSubBusy(true);
    setError(null);
    const wasSubscribed = Boolean(list.subscription);
    try {
      const res = await api.subscribeModerationList(list.id, mode);
      setList((prev) =>
        prev
          ? {
              ...prev,
              subscribersCount: res.subscribersCount,
              subscription: {
                actionMode: res.actionMode,
                createdAt: res.createdAt,
                updatedAt: res.updatedAt,
              },
            }
          : prev,
      );
      emitSafetySync({
        userId: '',
        action: wasSubscribed
          ? 'moderation_list_update'
          : 'moderation_list_subscribe',
        moderationListId: list.id,
        actionMode: mode,
      });
      onToast?.(
        mode === 'block'
          ? `已订阅「${list.name}」并启用拉黑模式`
          : `已订阅「${list.name}」并启用静音模式`,
        'success',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '订阅治理名单失败');
    } finally {
      setSubBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    if (!list || subBusy || !user) return;
    setSubBusy(true);
    setError(null);
    try {
      const res = await api.unsubscribeModerationList(list.id);
      setList((prev) =>
        prev
          ? {
              ...prev,
              subscribersCount: res.subscribersCount,
              subscription: null,
            }
          : prev,
      );
      emitSafetySync({
        userId: '',
        action: 'moderation_list_unsubscribe',
        moderationListId: list.id,
      });
      onToast?.(`已退订治理名单「${list.name}」`, 'info');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '退订治理名单失败');
    } finally {
      setSubBusy(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!list) return;
    const shareUrl = `${window.location.origin}${buildModerationListHref(list.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      onToast?.('已复制公开治理名单链接', 'success');
    } catch {
      onToast?.(`分享链接：${shareUrl}`, 'info');
    }
  };

  const handleAddMember = async (candidate: MentionCandidateItem) => {
    if (!list?.isOwner || memberBusyId) return;
    setMemberBusyId(`add:${candidate.id}`);
    setError(null);
    try {
      const res = await api.addModerationListMember(list.id, candidate.id);
      if (!res.alreadyMember) {
        setMembers((prev) => [
          res.member,
          ...prev.filter((m) => m.id !== res.member.id),
        ]);
      }
      setMembersTotal(res.membersCount);
      setList((prev) =>
        prev ? { ...prev, membersCount: res.membersCount } : prev,
      );
      onToast?.(
        res.alreadyMember
          ? `${candidate.nickname} 已在名单中`
          : `已将 ${candidate.nickname} 加入名单`,
        'success',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加成员失败');
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleRemoveMember = async (member: ModerationListMemberItem) => {
    if (!list?.isOwner || memberBusyId) return;
    setMemberBusyId(`rem:${member.id}`);
    setError(null);
    try {
      const res = await api.removeModerationListMember(list.id, member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setMembersTotal(res.membersCount);
      setList((prev) =>
        prev ? { ...prev, membersCount: res.membersCount } : prev,
      );
      onToast?.(`已将 ${member.nickname} 移出名单`, 'info');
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

  return (
    <div
      data-testid="moderation-list-detail-view"
      className="mx-auto max-w-2xl space-y-4 pb-10"
    >
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="moderation-detail-back-btn"
          onClick={onGoBack}
          className="h-8 gap-1.5 rounded-full px-3 text-xs font-semibold text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回信息流
        </Button>

        {list && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="moderation-detail-copy-link-btn"
              onClick={() => void handleCopyShareLink()}
              className="h-8 rounded-full px-3 text-xs"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" />
                  已复制链接
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  复制分享链接
                </>
              )}
            </Button>
            {user && !list.isOwner && onReportTarget && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="moderation-detail-report-btn"
                onClick={() =>
                  onReportTarget({
                    targetType: 'moderation_list',
                    targetId: list.id,
                    targetAuthorId: list.owner.id,
                    targetAuthorNickname: list.owner.nickname,
                    targetAuthorIsOfficial: list.owner.isOfficial,
                    previewText: `治理名单「${list.name}」${list.description ? `：${list.description}` : ''}`,
                  })
                }
                className="h-8 rounded-full px-2.5 text-xs text-ink-muted hover:text-danger"
              >
                <Flag className="h-3.5 w-3.5" />
                举报名单
              </Button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-line-subtle bg-surface shadow-card">
          <Loader2 className="h-5 w-5 animate-spin text-accent" />
        </div>
      ) : notFound || !list ? (
        <div
          data-testid="moderation-list-not-found"
          className="rounded-2xl border border-line-subtle bg-surface p-8 text-center shadow-card"
        >
          <ShieldAlert className="mx-auto h-10 w-10 text-ink-muted" />
          <h2 className="mt-3 text-base font-bold text-ink-primary">
            治理名单不存在或已被删除
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            该公开治理名单可能已被维护者删除或因违规被下架。
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onGoBack}
            className="mt-4 rounded-full px-4 text-xs"
          >
            返回首页
          </Button>
        </div>
      ) : (
        <>
          {error && <Banner variant="danger">{error}</Banner>}

          {/* Header Card */}
          <section className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-5 shadow-card">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    data-testid="moderation-detail-title"
                    className="text-lg font-bold text-ink-primary"
                  >
                    {list.name}
                  </h1>
                  <span className="rounded-full border border-line-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                    公开治理名单 ·{' '}
                    {list.recommendedMode === 'block' ? '推荐拉黑' : '推荐静音'}
                  </span>
                </div>
                {list.description && (
                  <p
                    data-testid="moderation-detail-description"
                    className="whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary"
                  >
                    {list.description}
                  </p>
                )}
              </div>
            </div>

            {/* Maintainer & Stats */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
              <button
                type="button"
                data-testid="moderation-detail-owner-btn"
                onClick={() => onOpenUserProfile(list.owner.id)}
                className="flex min-w-0 items-center gap-2 text-left hover:underline"
              >
                <AvatarBadge
                  nickname={list.owner.nickname}
                  seed={list.owner.avatarSeed}
                  avatarUrl={list.owner.avatarUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-xs font-semibold text-ink-primary">
                      {list.owner.nickname}
                    </span>
                    {list.owner.isOfficial && (
                      <OfficialBadge label={list.owner.officialBadge} />
                    )}
                  </div>
                  <div className="text-[11px] text-ink-muted">名单维护者</div>
                </div>
              </button>

              <div className="flex items-center gap-4 text-xs text-ink-secondary">
                <span data-testid="moderation-detail-members-count">
                  <strong className="font-bold text-ink-primary">
                    {list.membersCount}
                  </strong>{' '}
                  名成员
                </span>
                <span data-testid="moderation-detail-subscribers-count">
                  <strong className="font-bold text-ink-primary">
                    {list.subscribersCount}
                  </strong>{' '}
                  人订阅
                </span>
              </div>
            </div>

            {/* Subscribe / Switch Mode / Unsubscribe Actions */}
            <div className="space-y-2">
              {list.subscription ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/40 px-3.5 py-2.5">
                  <div className="text-xs text-ink-primary">
                    <span className="font-semibold">当前已订阅：</span>
                    <span
                      data-testid="moderation-detail-active-mode"
                      className={cn(
                        'font-bold',
                        list.subscription.actionMode === 'block'
                          ? 'text-danger'
                          : 'text-accent-text',
                      )}
                    >
                      {list.subscription.actionMode === 'block'
                        ? '拉黑模式（隐藏内容并拦截交互）'
                        : '静音模式（隐藏内容与通知）'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={subBusy}
                      data-testid="moderation-detail-switch-mode-btn"
                      onClick={() =>
                        void handleSubscribe(
                          list.subscription?.actionMode === 'block'
                            ? 'mute'
                            : 'block',
                        )
                      }
                      className="h-8 rounded-full px-3 text-xs"
                    >
                      {list.subscription.actionMode === 'block' ? (
                        <>
                          <VolumeX className="h-3.5 w-3.5" />
                          切换为静音
                        </>
                      ) : (
                        <>
                          <Ban className="h-3.5 w-3.5" />
                          切换为拉黑
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={subBusy}
                      data-testid="moderation-detail-unsubscribe-btn"
                      onClick={() => void handleUnsubscribe()}
                      className="h-8 rounded-full px-3 text-xs text-danger-fg hover:bg-danger-bg"
                    >
                      取消订阅
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={
                      list.recommendedMode === 'mute' ? 'gradient' : 'outline'
                    }
                    size="sm"
                    disabled={subBusy}
                    data-testid="moderation-detail-subscribe-mute-btn"
                    onClick={() => void handleSubscribe('mute')}
                    className="h-9 rounded-full px-4 text-xs font-semibold"
                  >
                    <VolumeX className="h-3.5 w-3.5" />
                    订阅并静音
                  </Button>
                  <Button
                    type="button"
                    variant={
                      list.recommendedMode === 'block' ? 'gradient' : 'outline'
                    }
                    size="sm"
                    disabled={subBusy}
                    data-testid="moderation-detail-subscribe-block-btn"
                    onClick={() => void handleSubscribe('block')}
                    className="h-9 rounded-full px-4 text-xs font-semibold"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    订阅并拉黑
                  </Button>
                </div>
              )}

              <p className="text-[11px] text-ink-muted">
                安全保护：系统始终豁免你本人，且拉黑模式不会对官方服务账号生效；退订后立即恢复可见，不影响你的个人拉黑/屏蔽记录。
              </p>
            </div>
          </section>

          {/* Owner Quick Member Add */}
          {list.isOwner && (
            <section className="space-y-2.5 rounded-2xl border border-line-subtle bg-surface p-4 shadow-card">
              <div className="text-xs font-bold text-ink-primary">
                添加成员到治理名单
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="输入昵称搜索并添加账号（不会通知对方）"
                  data-testid="moderation-detail-member-search"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              {searchQuery.trim() && (
                <div className="space-y-1">
                  {searching ? (
                    <p className="py-2 text-center text-xs text-ink-muted">
                      正在搜索...
                    </p>
                  ) : searchResults.length === 0 ? (
                    <p className="py-2 text-center text-xs text-ink-muted">
                      未找到匹配账号
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {searchResults.map((candidate) => {
                        const alreadyIn = memberIds.has(candidate.id);
                        return (
                          <li
                            key={candidate.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3 py-2"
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
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={
                                alreadyIn ||
                                memberBusyId === `add:${candidate.id}`
                              }
                              onClick={() => void handleAddMember(candidate)}
                              className="h-7 px-2.5 text-xs"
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
            </section>
          )}

          {/* Member List */}
          <section className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-primary">
                <Users className="h-4 w-4 text-accent-text" />
                名单成员 ({membersTotal})
              </h2>
            </div>

            {members.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-ink-muted">
                该治理名单目前还没有添加任何成员
              </p>
            ) : (
              <ul
                data-testid="moderation-detail-members-list"
                className="space-y-2"
              >
                {members.map((member) => (
                  <li
                    key={member.id}
                    data-testid={`moderation-detail-member-${member.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(member.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:underline"
                    >
                      <AvatarBadge
                        nickname={member.nickname}
                        seed={member.avatarSeed}
                        avatarUrl={member.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-ink-primary">
                            {member.nickname}
                          </span>
                          {member.isOfficial && (
                            <OfficialBadge label={member.officialBadge} />
                          )}
                        </div>
                        {member.bio && (
                          <p className="truncate text-[11px] text-ink-muted">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </button>

                    {list.isOwner && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={memberBusyId === `rem:${member.id}`}
                        onClick={() => void handleRemoveMember(member)}
                        className="h-7 shrink-0 px-2 text-xs text-danger-fg hover:bg-danger-bg"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        移除
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {hasMore && (
              <div className="pt-1 text-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingMore}
                  data-testid="moderation-detail-load-more-btn"
                  onClick={() => void handleLoadMoreMembers()}
                  className="h-8 rounded-full px-4 text-xs"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      加载中...
                    </>
                  ) : (
                    '加载更多成员'
                  )}
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
