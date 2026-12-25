import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Edit3,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  ApiError,
  api,
  type StarterPackFollowAllResponse,
  type UserProfile,
  type UserStarterPackItem,
  type UserStarterPackMember,
} from '@/lib/api';
import {
  buildStarterPackHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';

const StarterPackEditorDialog = React.lazy(() =>
  import('@/components/StarterPackEditorDialog').then((m) => ({
    default: m.StarterPackEditorDialog,
  })),
);

export interface StarterPackDetailViewProps {
  packId: string;
  user: UserProfile | null;
  onGoBack: () => void;
  onOpenUserProfile: (userId: string) => void;
  onRequireAuth: (pendingAction?: () => void) => void;
  onToast?: ShowToastFn;
  onFollowStateChanged?: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      document.body.removeChild(textarea);
      return false;
    }
  }
  return false;
}

function formatFollowAllSummary(res: StarterPackFollowAllResponse): string {
  const parts: string[] = [];
  if (res.followedCount > 0) {
    parts.push(`已关注 ${res.followedCount} 位创作者`);
  }
  if ((res.requestedCount ?? 0) > 0) {
    parts.push(`已发送 ${res.requestedCount ?? 0} 份私密账号关注申请`);
  }
  if (res.alreadyFollowingCount > 0) {
    parts.push(`${res.alreadyFollowingCount} 位已在关注中`);
  }
  if (res.skippedCount > 0) {
    parts.push(`跳过 ${res.skippedCount} 位（自身或不可关注）`);
  }
  if (parts.length === 0) {
    return '该关注包暂无可关注的新成员';
  }
  return parts.join('，');
}

export function StarterPackDetailView({
  packId,
  user,
  onGoBack,
  onOpenUserProfile,
  onRequireAuth,
  onToast,
  onFollowStateChanged,
}: StarterPackDetailViewProps) {
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pack, setPack] = React.useState<UserStarterPackItem | null>(null);
  const [members, setMembers] = React.useState<UserStarterPackMember[]>([]);

  const [followAllBusy, setFollowAllBusy] = React.useState(false);
  const [followAllNotice, setFollowAllNotice] = React.useState<string | null>(
    null,
  );
  const [memberBusyId, setMemberBusyId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const loadDetail = React.useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const res = await api.getUserStarterPack(packId);
      setPack(res.pack);
      setMembers(res.members);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
        setPack(null);
        setMembers([]);
      } else {
        setError(
          err instanceof ApiError ? err.message : '加载关注包详情失败，请重试',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [packId]);

  const viewerId = user?.id ?? null;

  React.useEffect(() => {
    void viewerId;
    void loadDetail();
  }, [loadDetail, viewerId]);

  const executeFollowAll = React.useCallback(async () => {
    setFollowAllBusy(true);
    setError(null);
    setFollowAllNotice(null);
    try {
      const res = await api.followAllStarterPack(packId);
      const followedSet = new Set(res.followedUserIds);
      const requestedSet = new Set(res.requestedUserIds);
      setMembers((prev) =>
        prev.map((m) => {
          if (followedSet.has(m.id)) {
            return {
              ...m,
              isFollowing: true,
              hasRequestedFollow: false,
              followersCount: m.followersCount + 1,
            };
          }
          if (requestedSet.has(m.id)) {
            return {
              ...m,
              hasRequestedFollow: true,
            };
          }
          return m;
        }),
      );
      const summary = formatFollowAllSummary(res);
      setFollowAllNotice(summary);
      onToast?.(summary, 'success');
      onFollowStateChanged?.();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '一键关注失败，请稍后重试';
      setError(msg);
      onToast?.(msg, 'error');
    } finally {
      setFollowAllBusy(false);
    }
  }, [packId, onToast, onFollowStateChanged]);

  const handleFollowAllClick = () => {
    if (!pack || followAllBusy) return;
    if (!user) {
      onRequireAuth(() => {
        void executeFollowAll();
      });
      return;
    }
    void executeFollowAll();
  };

  const executeToggleMemberFollow = React.useCallback(
    async (member: UserStarterPackMember) => {
      setMemberBusyId(member.id);
      setError(null);
      try {
        const res = await api.toggleFollow(member.id);
        const nowFollowing = Boolean(res.following);
        const nowRequested = Boolean(res.requested);
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  isFollowing: nowFollowing,
                  hasRequestedFollow: nowRequested,
                  followersCount: res.followersCount,
                }
              : m,
          ),
        );
        if (nowFollowing) {
          onToast?.(`已关注 ${member.nickname}`, 'success');
        } else if (nowRequested) {
          onToast?.(`已向 ${member.nickname} 发送关注申请`, 'success');
        } else {
          onToast?.(
            member.hasRequestedFollow
              ? '已取消关注申请'
              : `已取消关注 ${member.nickname}`,
            'info',
          );
        }
        onFollowStateChanged?.();
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : '更新关注状态失败，请重试';
        onToast?.(msg, 'error');
      } finally {
        setMemberBusyId(null);
      }
    },
    [onToast, onFollowStateChanged],
  );

  const handleMemberFollowClick = (member: UserStarterPackMember) => {
    if (memberBusyId) return;
    if (!user) {
      onRequireAuth(() => {
        void executeToggleMemberFollow(member);
      });
      return;
    }
    void executeToggleMemberFollow(member);
  };

  const handleRemoveMember = async (member: UserStarterPackMember) => {
    if (!pack?.isOwner || memberBusyId) return;
    setMemberBusyId(member.id);
    try {
      const res = await api.removeStarterPackMember(pack.id, member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setPack((prev) =>
        prev ? { ...prev, membersCount: res.membersCount } : prev,
      );
      onToast?.(`已将 ${member.nickname} 移出关注包`, 'info');
    } catch (err) {
      onToast?.(
        err instanceof ApiError ? err.message : '移除成员失败',
        'error',
      );
    } finally {
      setMemberBusyId(null);
    }
  };

  const handleCopyShareLink = async () => {
    if (!pack) return;
    const shareUrl = `${window.location.origin}${buildStarterPackHref(pack.id)}`;
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      onToast?.('已复制关注包分享链接', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      onToast?.('复制链接失败，请手动复制浏览器地址栏', 'error');
    }
  };

  const handleDeletePack = async () => {
    if (!pack?.isOwner || deleting) return;
    if (
      !window.confirm(
        `确定要删除关注包「${pack.title}」吗？删除后分享链接将失效。`,
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await api.deleteUserStarterPack(pack.id);
      onToast?.('关注包已删除', 'success');
      onGoBack();
    } catch (err) {
      onToast?.(
        err instanceof ApiError ? err.message : '删除关注包失败',
        'error',
      );
      setDeleting(false);
    }
  };

  const eligibleUnfollowedCount = React.useMemo(
    () =>
      members.filter(
        (m) => !m.isSelf && !m.isFollowing && !m.hasRequestedFollow,
      ).length,
    [members],
  );

  if (loading) {
    return (
      <div
        data-testid="starter-pack-loading"
        className="flex h-64 items-center justify-center rounded-3xl border border-line-subtle bg-surface shadow-sm"
      >
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (notFound || !pack) {
    return (
      <section
        data-testid="starter-pack-not-found"
        className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center shadow-sm"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-ink-primary">
          关注包不存在或已被删除
        </h1>
        <p className="mt-2 max-w-md text-sm text-ink-secondary">
          该关注包链接可能已失效，你可以返回社区首页继续浏览更多创作者。
        </p>
        <Button onClick={onGoBack} className="mt-5">
          返回首页
        </Button>
      </section>
    );
  }

  return (
    <div data-testid="starter-pack-detail-view" className="space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onGoBack}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-surface hover:text-ink-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>返回社区</span>
        </button>

        {pack.isOwner && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEditOpen(true)}
              data-testid="starter-pack-edit-btn"
            >
              <Edit3 className="mr-1.5 h-3.5 w-3.5" />
              编辑
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deleting}
              onClick={handleDeletePack}
              data-testid="starter-pack-delete-btn"
              className="text-danger-fg hover:border-danger-fg/40 hover:bg-danger-soft/40"
            >
              {deleting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              )}
              删除
            </Button>
          </div>
        )}
      </div>

      {/* Hero Header Card */}
      <section className="overflow-hidden rounded-3xl border border-line-subtle bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
            <Sparkles className="h-3 w-3" />
            关注包
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
            <Users className="h-3.5 w-3.5" />共 {members.length} 位推荐创作者
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-primary">
          {pack.title}
        </h1>

        {pack.description && (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-secondary">
            {pack.description}
          </p>
        )}

        {/* Creator Card */}
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line-subtle bg-surface-subtle/60 p-3">
          <a
            href={buildUserHref(pack.creator.id)}
            onClick={(e) =>
              handleClientNavigation(e, () =>
                onOpenUserProfile(pack.creator.id),
              )
            }
            className="flex min-w-0 flex-1 items-center gap-3 group"
          >
            <AvatarBadge
              seed={pack.creator.avatarSeed}
              nickname={pack.creator.nickname}
              avatarUrl={pack.creator.avatarUrl}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-ink-muted">创建者</span>
                <span className="truncate text-sm font-bold text-ink-primary group-hover:text-accent">
                  {pack.creator.nickname}
                </span>
                {pack.creator.isOfficial && (
                  <OfficialBadge label={pack.creator.officialBadge} size="sm" />
                )}
              </div>
              {pack.creator.bio && (
                <p className="mt-0.5 truncate text-xs text-ink-secondary">
                  {pack.creator.bio}
                </p>
              )}
            </div>
          </a>
        </div>

        {/* Action Bar */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={handleFollowAllClick}
            disabled={followAllBusy || members.length === 0}
            data-testid="starter-pack-follow-all-btn"
            className="min-w-[8.5rem]"
          >
            {followAllBusy ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="mr-1.5 h-4 w-4" />
            )}
            {user && eligibleUnfollowedCount === 0 && members.length > 0
              ? '已全部关注'
              : '全部关注'}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleCopyShareLink}
            data-testid="starter-pack-copy-link-btn"
          >
            {copied ? (
              <Check className="mr-1.5 h-4 w-4 text-success-fg" />
            ) : (
              <Copy className="mr-1.5 h-4 w-4" />
            )}
            {copied ? '已复制链接' : '一键复制分享链接'}
          </Button>
        </div>

        {!user && members.length > 0 && (
          <p className="mt-3 text-xs text-ink-muted">
            点击「全部关注」后将引导登录，完成登录即可自动一键关注包内创作者。
          </p>
        )}

        {followAllNotice && (
          <div className="mt-4">
            <Banner variant="success" data-testid="starter-pack-follow-summary">
              {followAllNotice}
            </Banner>
          </div>
        )}

        {error && (
          <div className="mt-4">
            <Banner variant="danger">{error}</Banner>
          </div>
        )}
      </section>

      {/* Members List */}
      <section className="rounded-3xl border border-line-subtle bg-surface p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-ink-primary">
            推荐成员（{members.length}）
          </h2>
        </div>

        {members.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-subtle py-12 text-center text-sm text-ink-muted">
            该关注包暂未添加推荐成员
          </div>
        ) : (
          <div className="divide-y divide-line-subtle">
            {members.map((member) => {
              const busy = memberBusyId === member.id;
              return (
                <div
                  key={member.id}
                  data-testid={`starter-pack-member-${member.id}`}
                  className="flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                >
                  <a
                    href={buildUserHref(member.id)}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onOpenUserProfile(member.id),
                      )
                    }
                    className="flex min-w-0 flex-1 items-start gap-3 group"
                  >
                    <AvatarBadge
                      seed={member.avatarSeed}
                      nickname={member.nickname}
                      avatarUrl={member.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ink-primary group-hover:text-accent">
                          {member.nickname}
                        </span>
                        {member.isOfficial && (
                          <OfficialBadge
                            label={member.officialBadge}
                            size="sm"
                          />
                        )}
                        {member.isPrivate && (
                          <span
                            title="私密账号，需批准后才能关注"
                            className="inline-flex items-center gap-0.5 rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-muted"
                          >
                            <Lock className="h-3 w-3" />
                            私密
                          </span>
                        )}
                        {member.followsYou && (
                          <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-muted">
                            关注了你
                          </span>
                        )}
                      </div>
                      {member.bio && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                          {member.bio}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                        {member.followersCount} 位粉丝
                      </p>
                    </div>
                  </a>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!member.isSelf && (
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          member.isFollowing || member.hasRequestedFollow
                            ? 'outline'
                            : 'default'
                        }
                        disabled={busy}
                        onClick={() => handleMemberFollowClick(member)}
                        data-testid={`starter-pack-member-follow-${member.id}`}
                      >
                        {busy ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : member.isFollowing ? (
                          <UserCheck className="mr-1 h-3.5 w-3.5" />
                        ) : member.hasRequestedFollow ? (
                          <Clock className="mr-1 h-3.5 w-3.5" />
                        ) : (
                          <UserPlus className="mr-1 h-3.5 w-3.5" />
                        )}
                        {member.isFollowing
                          ? '已关注'
                          : member.hasRequestedFollow
                            ? '已申请'
                            : '关注'}
                      </Button>
                    )}

                    {pack.isOwner && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => handleRemoveMember(member)}
                        aria-label={`移出 ${member.nickname}`}
                        title="移出关注包"
                        className="text-ink-muted hover:text-danger-fg"
                      >
                        <UserMinus className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editOpen && (
        <React.Suspense fallback={null}>
          <StarterPackEditorDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            editingPack={pack}
            initialMembers={members}
            onSaved={(updatedPack, updatedMembers) => {
              setPack(updatedPack);
              setMembers(updatedMembers);
              onToast?.('关注包已更新', 'success');
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
}
