import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Edit3,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FollowActionButton } from '@/components/FollowActionButton';
import { LoggedOutRestrictedCard } from '@/components/LoggedOutRestrictedCard';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import {
  computeOptimisticFollowState,
  getFollowRequestToastMessage,
  resolveFollowToggleResponse,
} from '@/hooks/useFollowToggle';
import type {
  StarterPackFollowAllResponse,
  UserProfile,
  UserStarterPackItem,
  UserStarterPackMember,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import {
  deleteUserStarterPack,
  followAllStarterPack,
  getUserStarterPack,
  removeStarterPackMember,
} from '@/lib/feedApi';
import {
  buildStarterPackHref,
  buildUserHref,
  handleClientNavigation,
} from '@/lib/routes';
import {
  classifyStarterPackLoadError,
  computeStarterPackFollowState,
  DEFAULT_LOAD_ERROR_MESSAGE,
  DEFAULT_RESTRICTED_STARTER_PACK_MESSAGE,
  type StarterPackLoadStatus,
  shouldSkipViewerReload,
} from '@/lib/starterPackDetailState';
import { toggleFollow } from '@/lib/userApi';
import { invalidateUserHoverCardCache } from '@/lib/userHoverCardCache';

const StarterPackEditorDialog = React.lazy(() =>
  import('@/components/StarterPackEditorDialog').then((m) => ({
    default: m.StarterPackEditorDialog,
  })),
);

export interface StarterPackMetaUpdate {
  packId: string;
  title?: string;
  description?: string;
  creatorNickname?: string;
  creatorIsPrivate?: boolean;
  creatorNoindex?: boolean;
  membersCount?: number;
  notFound?: boolean;
  restrictedForLoggedOut?: boolean;
}

export interface StarterPackDetailViewProps {
  packId: string;
  user: UserProfile | null;
  onGoBack: () => void;
  onOpenStarterPacks?: () => void;
  onOpenUserProfile: (userId: string) => void;
  onRequireAuth: RequireAuthHandler;
  onToast?: ShowToastFn;
  onFollowStateChanged?: () => void;
  onPackMetaChange?: (meta: StarterPackMetaUpdate) => void;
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
  onOpenStarterPacks,
  onOpenUserProfile,
  onRequireAuth,
  onToast,
  onFollowStateChanged,
  onPackMetaChange,
}: StarterPackDetailViewProps) {
  const [loadStatus, setLoadStatus] =
    React.useState<StarterPackLoadStatus>('loading');
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [pack, setPack] = React.useState<UserStarterPackItem | null>(null);
  const [members, setMembers] = React.useState<UserStarterPackMember[]>([]);

  const [followAllBusy, setFollowAllBusy] = React.useState(false);
  const [followAllNotice, setFollowAllNotice] = React.useState<string | null>(
    null,
  );
  const [memberBusyId, setMemberBusyId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const loadSeqRef = React.useRef(0);
  const pendingPostAuthRef = React.useRef(false);
  const prevPackIdRef = React.useRef<string | null>(null);
  const onPackMetaChangeRef = React.useRef(onPackMetaChange);
  onPackMetaChangeRef.current = onPackMetaChange;

  React.useEffect(() => {
    return () => {
      loadSeqRef.current += 1;
    };
  }, []);

  const loadDetail = React.useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      const seq = ++loadSeqRef.current;
      if (!silent) {
        setLoadStatus('loading');
        setLoadError(null);
      }
      try {
        const res = await getUserStarterPack(packId);
        if (seq !== loadSeqRef.current) return;
        setPack(res.pack);
        setMembers(res.members);
        setLoadError(null);
        setLoadStatus('ready');
        onPackMetaChangeRef.current?.({
          packId: res.pack.id,
          title: res.pack.title,
          description: res.pack.description,
          creatorNickname: res.pack.creator.nickname,
          creatorIsPrivate: Boolean(res.pack.creator.isPrivate),
          creatorNoindex: Boolean(res.pack.creator.noindex),
          membersCount: res.pack.membersCount,
          notFound: false,
          restrictedForLoggedOut: false,
        });
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        const classified = classifyStarterPackLoadError(err);
        if (classified.status === 'not_found') {
          setPack(null);
          setMembers([]);
          setLoadError(null);
          setLoadStatus('not_found');
          onPackMetaChangeRef.current?.({
            packId,
            notFound: true,
            restrictedForLoggedOut: false,
          });
        } else if (classified.status === 'auth_required') {
          setPack(null);
          setMembers([]);
          setLoadError(classified.errorMessage);
          setLoadStatus('auth_required');
          onPackMetaChangeRef.current?.({
            packId,
            notFound: false,
            restrictedForLoggedOut: true,
          });
        } else if (!silent) {
          setLoadError(classified.errorMessage);
          setLoadStatus('error');
        }
      }
    },
    [packId],
  );

  const runPostAuthAction = React.useCallback(
    async (action: () => Promise<void>) => {
      pendingPostAuthRef.current = true;
      const actionSeq = ++loadSeqRef.current;
      try {
        await action();
        if (loadSeqRef.current === actionSeq) {
          await loadDetail({ silent: true });
        }
      } finally {
        pendingPostAuthRef.current = false;
      }
    },
    [loadDetail],
  );

  const viewerId = user?.id ?? null;

  React.useEffect(() => {
    const isSamePack = prevPackIdRef.current === packId;
    prevPackIdRef.current = packId;
    if (!isSamePack) {
      setActionError(null);
      setFollowAllNotice(null);
      setDeleteDialogOpen(false);
      setDeleteError(null);
    }
    if (
      shouldSkipViewerReload({
        isSamePack,
        hasPendingPostAuth: pendingPostAuthRef.current,
      })
    ) {
      return;
    }
    void viewerId;
    void loadDetail();
  }, [loadDetail, packId, viewerId]);

  const { isAllFollowed } = React.useMemo(
    () => computeStarterPackFollowState(user, members),
    [user, members],
  );

  const executeFollowAll = React.useCallback(async () => {
    setFollowAllBusy(true);
    setActionError(null);
    setFollowAllNotice(null);
    try {
      const res = await followAllStarterPack(packId);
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
      setActionError(msg);
      onToast?.(msg, 'error');
    } finally {
      setFollowAllBusy(false);
    }
  }, [packId, onToast, onFollowStateChanged]);

  const handleFollowAllClick = () => {
    if (!pack || followAllBusy || members.length === 0 || isAllFollowed) return;
    if (!user) {
      onRequireAuth(() => {
        void runPostAuthAction(executeFollowAll);
      });
      return;
    }
    void executeFollowAll();
  };

  const executeToggleMemberFollow = React.useCallback(
    async (member: UserStarterPackMember) => {
      const {
        prevFollowing,
        prevRequested,
        nextFollowing,
        nextRequested,
        optimisticDelta,
      } = computeOptimisticFollowState({
        isFollowing: member.isFollowing,
        hasRequestedFollow: member.hasRequestedFollow,
        isPrivate: member.isPrivate,
      });
      const prevFollowersCount = member.followersCount;
      const nextFollowersCount = Math.max(
        0,
        prevFollowersCount + optimisticDelta,
      );

      setMemberBusyId(member.id);
      setActionError(null);
      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id
            ? {
                ...m,
                isFollowing: nextFollowing,
                hasRequestedFollow: nextRequested,
                followersCount: nextFollowersCount,
              }
            : m,
        ),
      );
      try {
        const res = await toggleFollow(member.id);
        invalidateUserHoverCardCache(member.id);
        const resolved = resolveFollowToggleResponse(res);
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  isFollowing: resolved.following,
                  hasRequestedFollow: resolved.requested,
                  followersCount: res.followersCount,
                }
              : m,
          ),
        );
        const requestToast = getFollowRequestToastMessage(
          { prevFollowing, prevRequested },
          res,
        );
        if (requestToast) {
          onToast?.(requestToast, resolved.requested ? 'success' : 'info');
        } else if (resolved.following) {
          onToast?.(`已关注 ${member.nickname}`, 'success');
        } else {
          onToast?.(`已取消关注 ${member.nickname}`, 'info');
        }
        onFollowStateChanged?.();
      } catch (err) {
        setMembers((prev) =>
          prev.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  isFollowing: prevFollowing,
                  hasRequestedFollow: prevRequested,
                  followersCount: prevFollowersCount,
                }
              : m,
          ),
        );
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          return;
        }
        const msg =
          err instanceof ApiError ? err.message : '更新关注状态失败，请重试';
        onToast?.(msg, 'error');
      } finally {
        setMemberBusyId((prev) => (prev === member.id ? null : prev));
      }
    },
    [onToast, onFollowStateChanged],
  );

  const handleMemberFollowClick = (member: UserStarterPackMember) => {
    if (memberBusyId) return;
    if (!user) {
      onRequireAuth(() => {
        void runPostAuthAction(() => executeToggleMemberFollow(member));
      });
      return;
    }
    void executeToggleMemberFollow(member);
  };

  const handleRemoveMember = async (member: UserStarterPackMember) => {
    if (!pack?.isOwner || memberBusyId) return;
    setMemberBusyId(member.id);
    try {
      const res = await removeStarterPackMember(pack.id, member.id);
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

  const handleOpenDeleteDialog = () => {
    if (!pack?.isOwner || deleting) return;
    setDeleteError(null);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDeletePack = async () => {
    if (!pack?.isOwner || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteUserStarterPack(pack.id);
      setDeleteDialogOpen(false);
      onToast?.('关注包已删除', 'success');
      onGoBack();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '删除关注包失败';
      setDeleteError(msg);
      onToast?.(msg, 'error');
      setDeleting(false);
    }
  };

  if (loadStatus === 'loading') {
    return (
      <div
        data-testid="starter-pack-loading"
        className="flex h-64 items-center justify-center rounded-3xl border border-line-subtle bg-surface shadow-sm"
      >
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (loadStatus === 'not_found') {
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

  if (loadStatus === 'auth_required') {
    return (
      <LoggedOutRestrictedCard
        testId="starter-pack-logged-out-restricted"
        loginButtonTestId="starter-pack-restricted-login-btn"
        dataErrorKind="auth_required"
        title="该关注包仅对登录用户可见"
        description={loadError ?? DEFAULT_RESTRICTED_STARTER_PACK_MESSAGE}
        onLogin={() =>
          onRequireAuth(undefined, AUTH_PROMPT_CONTEXTS.restrictedStarterPack)
        }
        onGoHome={onGoBack}
      />
    );
  }

  if (loadStatus === 'error' || !pack) {
    return (
      <section
        data-testid="starter-pack-load-error"
        className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center shadow-sm"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-bg text-danger-fg">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-ink-primary">
          加载关注包失败
        </h1>
        <p className="mt-2 max-w-md text-sm text-ink-secondary">
          {loadError ?? DEFAULT_LOAD_ERROR_MESSAGE}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            type="button"
            onClick={() => void loadDetail()}
            data-testid="starter-pack-retry-btn"
          >
            <RefreshCw className="mr-1.5 h-4 w-4" />
            重试
          </Button>
          <Button type="button" variant="outline" onClick={onGoBack}>
            返回首页
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div data-testid="starter-pack-detail-view" className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {onOpenStarterPacks ? (
            <a
              href="/starter-packs"
              onClick={(e) => handleClientNavigation(e, onOpenStarterPacks)}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-surface hover:text-ink-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>关注包目录</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onGoBack}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-surface hover:text-ink-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>返回社区</span>
            </button>
          )}
        </div>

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
              onClick={handleOpenDeleteDialog}
              data-testid="starter-pack-delete-btn"
              className="text-danger-fg hover:border-danger-border hover:bg-danger-bg"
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
            disabled={followAllBusy || members.length === 0 || isAllFollowed}
            data-testid="starter-pack-follow-all-btn"
            className="min-w-[8.5rem]"
          >
            {followAllBusy ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : isAllFollowed ? (
              <UserCheck className="mr-1.5 h-4 w-4" />
            ) : (
              <UserPlus className="mr-1.5 h-4 w-4" />
            )}
            {isAllFollowed ? '已全部关注' : '全部关注'}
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

        {actionError && (
          <div className="mt-4">
            <Banner variant="danger">{actionError}</Banner>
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
                      <FollowActionButton
                        isFollowing={member.isFollowing}
                        isRequested={Boolean(
                          !member.isFollowing && member.hasRequestedFollow,
                        )}
                        isPrivate={Boolean(member.isPrivate)}
                        followsYou={Boolean(member.followsYou)}
                        pending={busy}
                        disabled={Boolean(memberBusyId && !busy)}
                        dataTestId={`starter-pack-member-follow-${member.id}`}
                        iconClassName="h-3.5 w-3.5"
                        onClick={() => handleMemberFollowClick(member)}
                      />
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
              onPackMetaChangeRef.current?.({
                packId: updatedPack.id,
                title: updatedPack.title,
                description: updatedPack.description,
                creatorNickname: updatedPack.creator.nickname,
                creatorIsPrivate: Boolean(updatedPack.creator.isPrivate),
                creatorNoindex: Boolean(updatedPack.creator.noindex),
                membersCount: updatedPack.membersCount,
                notFound: false,
              });
              onToast?.('关注包已更新', 'success');
            }}
          />
        </React.Suspense>
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && deleting) return;
          setDeleteDialogOpen(nextOpen);
          if (!nextOpen) setDeleteError(null);
        }}
        title={`删除关注包「${pack.title}」？`}
        description="删除后分享链接将失效，且无法恢复。"
        confirmLabel="确认删除"
        variant="destructive"
        loading={deleting}
        error={deleteError}
        onConfirm={handleConfirmDeletePack}
        testId="starter-pack-delete-confirm-dialog"
      />
    </div>
  );
}
