import {
  Bell,
  Check,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  SearchX,
  ShieldOff,
  UserCheck,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { DmPrivacyCard } from '@/components/DmPrivacyCard';
import { LazySectionBoundary } from '@/components/LazyBoundaries';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/Switch';
import type {
  FollowRequestItem,
  PostSubscriptionPolicy,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  broadcastPostingDefaultsUpdated,
  POSTING_DEFAULTS_EVENT,
  type PostingDefaultsEventDetail,
  resolvePostingDefaults,
} from '@/lib/postingDefaults';
import {
  approveFollowRequest,
  listFollowRequests,
  rejectFollowRequest,
  updateAccountPrivacy,
  updatePostingDefaults,
} from '@/lib/userApi';
import { cn, formatRelativeTime } from '@/lib/utils';

const LazyPostAutoCleanupCard = React.lazy(() =>
  import('@/components/PostAutoCleanupCard').then((m) => ({
    default: m.PostAutoCleanupCard,
  })),
);

const POST_SUBSCRIPTION_POLICY_OPTIONS: Array<{
  value: PostSubscriptionPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'everyone',
    label: '所有人',
    description: '任何已关注你的用户均可开启发帖提醒',
  },
  {
    value: 'followers',
    label: '仅关注者',
    description: '仅已获批准的关注者可开启发帖提醒（默认）',
  },
  {
    value: 'none',
    label: '不允许任何人',
    description: '关闭发帖订阅，他人无法开启且历史订阅不再触发通知',
  },
];

export interface PrivacyAccountSectionProps {
  active: boolean;
  user: UserProfile | null;
  onPrivacyUpdated?: (isPrivate: boolean, pendingCount: number) => void;
  onHideCollectionsUpdated?: (hideCollections: boolean) => void;
  onNoindexUpdated?: (noindex: boolean) => void;
  onHideFromLoggedOutUpdated?: (hideFromLoggedOut: boolean) => void;
  onPostSubscriptionPolicyUpdated?: (policy: PostSubscriptionPolicy) => void;
  onFollowRequestsCountChange?: (count: number) => void;
  onOpenUserProfile?: (userId: string) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PrivacyAccountSection({
  active,
  user,
  onPrivacyUpdated,
  onHideCollectionsUpdated,
  onNoindexUpdated,
  onHideFromLoggedOutUpdated,
  onPostSubscriptionPolicyUpdated,
  onFollowRequestsCountChange,
  onOpenUserProfile,
  onNotify,
}: PrivacyAccountSectionProps) {
  const [isPrivate, setIsPrivate] = React.useState(Boolean(user?.isPrivate));
  const [hideCollections, setHideCollections] = React.useState(
    Boolean(user?.hideCollections),
  );
  const [hideCollectionsSaving, setHideCollectionsSaving] =
    React.useState(false);
  const [hideCollectionsError, setHideCollectionsError] = React.useState<
    string | null
  >(null);
  const [noindex, setNoindex] = React.useState(Boolean(user?.noindex));
  const [noindexSaving, setNoindexSaving] = React.useState(false);
  const [noindexError, setNoindexError] = React.useState<string | null>(null);
  const [hideFromLoggedOut, setHideFromLoggedOut] = React.useState(
    Boolean(user?.hideFromLoggedOut),
  );
  const [hideFromLoggedOutSaving, setHideFromLoggedOutSaving] =
    React.useState(false);
  const [hideFromLoggedOutError, setHideFromLoggedOutError] = React.useState<
    string | null
  >(null);
  const [postSubscriptionPolicy, setPostSubscriptionPolicy] =
    React.useState<PostSubscriptionPolicy>(
      user?.postSubscriptionPolicy ?? 'followers',
    );
  const [subscriptionPolicySaving, setSubscriptionPolicySaving] =
    React.useState(false);
  const [subscriptionPolicyError, setSubscriptionPolicyError] = React.useState<
    string | null
  >(null);
  const [privacySaving, setPrivacySaving] = React.useState(false);
  const [privacyError, setPrivacyError] = React.useState<string | null>(null);
  const [disableConfirmOpen, setDisableConfirmOpen] = React.useState(false);
  const [visibilityHintDismissed, setVisibilityHintDismissed] =
    React.useState(false);
  const [defaultVisibility, setDefaultVisibilityState] = React.useState(
    () => resolvePostingDefaults(user).defaultPostVisibility,
  );
  const [defaultVisibilitySaving, setDefaultVisibilitySaving] =
    React.useState(false);
  const [followRequests, setFollowRequests] = React.useState<
    FollowRequestItem[]
  >([]);
  const [followRequestsTotal, setFollowRequestsTotal] = React.useState(0);
  const [followRequestsLoading, setFollowRequestsLoading] =
    React.useState(false);
  const [followRequestsError, setFollowRequestsError] = React.useState<
    string | null
  >(null);
  const [handlingRequest, setHandlingRequest] = React.useState<{
    requesterId: string;
    action: 'approve' | 'reject';
  } | null>(null);

  const onCountChangeRef = React.useRef(onFollowRequestsCountChange);
  onCountChangeRef.current = onFollowRequestsCountChange;

  const loadFollowRequests = React.useCallback(async () => {
    setFollowRequestsLoading(true);
    setFollowRequestsError(null);
    try {
      const res = await listFollowRequests(50, 0);
      setFollowRequests(res.requests);
      setFollowRequestsTotal(res.total);
      onCountChangeRef.current?.(res.total);
    } catch (err) {
      setFollowRequestsError(
        err instanceof ApiError ? err.message : '加载待审批关注申请失败',
      );
    } finally {
      setFollowRequestsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!active || !user?.id) {
      setDisableConfirmOpen(false);
      setPrivacyError(null);
      return;
    }
    setIsPrivate(Boolean(user.isPrivate));
    setHideCollections(Boolean(user.hideCollections));
    setHideCollectionsError(null);
    setNoindex(Boolean(user.noindex));
    setNoindexError(null);
    setHideFromLoggedOut(Boolean(user.hideFromLoggedOut));
    setHideFromLoggedOutError(null);
    setPostSubscriptionPolicy(user.postSubscriptionPolicy ?? 'followers');
    setSubscriptionPolicyError(null);
    setDefaultVisibilityState(
      resolvePostingDefaults({
        id: user.id,
        defaultPostVisibility: user.defaultPostVisibility,
      }).defaultPostVisibility,
    );
    setVisibilityHintDismissed(false);
    setDisableConfirmOpen(false);
    setPrivacyError(null);
    void loadFollowRequests();
  }, [
    active,
    user?.id,
    user?.isPrivate,
    user?.hideCollections,
    user?.noindex,
    user?.hideFromLoggedOut,
    user?.postSubscriptionPolicy,
    user?.defaultPostVisibility,
    loadFollowRequests,
  ]);

  React.useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    const handleUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<PostingDefaultsEventDetail>).detail;
      if (!detail || (detail.userId && detail.userId !== userId)) return;
      if (detail.defaultPostVisibility) {
        setDefaultVisibilityState(detail.defaultPostVisibility);
      }
    };
    window.addEventListener(POSTING_DEFAULTS_EVENT, handleUpdated);
    return () =>
      window.removeEventListener(POSTING_DEFAULTS_EVENT, handleUpdated);
  }, [user?.id]);

  if (!user) return null;

  const applyPrivacyChange = async (
    nextPrivate: boolean,
    pendingAction: 'keep' | 'approve_all' = 'keep',
  ) => {
    setPrivacySaving(true);
    setPrivacyError(null);
    try {
      const res = await updateAccountPrivacy({
        isPrivate: nextPrivate,
        pendingAction,
      });
      setIsPrivate(res.isPrivate);
      setDisableConfirmOpen(false);
      setFollowRequestsTotal(res.pendingFollowRequestsCount);
      onCountChangeRef.current?.(res.pendingFollowRequestsCount);
      if (!res.isPrivate && pendingAction === 'approve_all') {
        setFollowRequests([]);
      }
      if (res.isPrivate) {
        setVisibilityHintDismissed(false);
      }
      onPrivacyUpdated?.(res.isPrivate, res.pendingFollowRequestsCount);
      if (res.isPrivate) {
        onNotify?.('已开启私密账号，新关注将需要你手动审批', 'success');
      } else if (pendingAction === 'approve_all' && res.approvedCount > 0) {
        onNotify?.(
          `已关闭私密账号，并自动通过了 ${res.approvedCount} 条待审批申请`,
          'success',
        );
      } else {
        onNotify?.('已关闭私密账号，新关注者可直接关注你', 'success');
      }
    } catch (err) {
      setPrivacyError(
        err instanceof ApiError ? err.message : '更新私密账号设置失败',
      );
    } finally {
      setPrivacySaving(false);
    }
  };

  const handleSelectPostSubscriptionPolicy = async (
    nextPolicy: PostSubscriptionPolicy,
  ) => {
    if (subscriptionPolicySaving || postSubscriptionPolicy === nextPolicy) {
      return;
    }
    const prevPolicy = postSubscriptionPolicy;
    setSubscriptionPolicySaving(true);
    setSubscriptionPolicyError(null);
    setPostSubscriptionPolicy(nextPolicy);
    try {
      const res = await updateAccountPrivacy({
        postSubscriptionPolicy: nextPolicy,
      });
      setPostSubscriptionPolicy(res.postSubscriptionPolicy);
      onPostSubscriptionPolicyUpdated?.(res.postSubscriptionPolicy);
      const label =
        POST_SUBSCRIPTION_POLICY_OPTIONS.find(
          (opt) => opt.value === res.postSubscriptionPolicy,
        )?.label ?? res.postSubscriptionPolicy;
      onNotify?.(`发帖订阅权限已更新为「${label}」`, 'success');
    } catch (err) {
      setPostSubscriptionPolicy(prevPolicy);
      setSubscriptionPolicyError(
        err instanceof ApiError ? err.message : '更新发帖订阅权限失败',
      );
    } finally {
      setSubscriptionPolicySaving(false);
    }
  };

  const handleTogglePrivateAccount = () => {
    if (privacySaving) return;
    if (isPrivate && followRequestsTotal > 0) {
      setDisableConfirmOpen(true);
      return;
    }
    void applyPrivacyChange(!isPrivate, 'keep');
  };

  const handleToggleHideCollections = async () => {
    if (hideCollectionsSaving) return;
    const prevValue = hideCollections;
    const nextValue = !prevValue;
    setHideCollectionsSaving(true);
    setHideCollectionsError(null);
    setHideCollections(nextValue);
    try {
      const res = await updateAccountPrivacy({
        hideCollections: nextValue,
      });
      setHideCollections(res.hideCollections);
      onHideCollectionsUpdated?.(res.hideCollections);
      onNotify?.(
        res.hideCollections
          ? '已隐藏关注与粉丝列表，仅你本人可见'
          : '已恢复公开显示关注与粉丝列表',
        'success',
      );
    } catch (err) {
      setHideCollections(prevValue);
      setHideCollectionsError(
        err instanceof ApiError ? err.message : '更新关注与粉丝隐藏设置失败',
      );
    } finally {
      setHideCollectionsSaving(false);
    }
  };

  const handleToggleNoindex = async () => {
    if (noindexSaving) return;
    const prevValue = noindex;
    const nextValue = !prevValue;
    setNoindexSaving(true);
    setNoindexError(null);
    setNoindex(nextValue);
    try {
      const res = await updateAccountPrivacy({
        noindex: nextValue,
      });
      setNoindex(res.noindex);
      onNoindexUpdated?.(res.noindex);
      onNotify?.(
        res.noindex
          ? '已开启禁止搜索引擎收录，主页与公开动态将退出收录'
          : '已恢复允许搜索引擎收录你的主页与公开动态',
        'success',
      );
    } catch (err) {
      setNoindex(prevValue);
      setNoindexError(
        err instanceof ApiError ? err.message : '更新搜索引擎收录设置失败',
      );
    } finally {
      setNoindexSaving(false);
    }
  };

  const handleToggleHideFromLoggedOut = async () => {
    if (hideFromLoggedOutSaving) return;
    const prevValue = hideFromLoggedOut;
    const nextValue = !prevValue;
    setHideFromLoggedOutSaving(true);
    setHideFromLoggedOutError(null);
    setHideFromLoggedOut(nextValue);
    try {
      const res = await updateAccountPrivacy({
        hideFromLoggedOut: nextValue,
      });
      setHideFromLoggedOut(res.hideFromLoggedOut);
      onHideFromLoggedOutUpdated?.(res.hideFromLoggedOut);
      onNotify?.(
        res.hideFromLoggedOut
          ? '已开启对未登录访客隐藏，你的主页与动态仅登录用户可见'
          : '已恢复对未登录访客展示你的公开主页与动态',
        'success',
      );
    } catch (err) {
      setHideFromLoggedOut(prevValue);
      setHideFromLoggedOutError(
        err instanceof ApiError
          ? err.message
          : '更新未登录访客隐藏设置失败，请稍后重试',
      );
    } finally {
      setHideFromLoggedOutSaving(false);
    }
  };

  const handleAdoptFollowersDefaultVisibility = async () => {
    if (defaultVisibilitySaving) return;
    setDefaultVisibilitySaving(true);
    setPrivacyError(null);
    try {
      const res = await updatePostingDefaults({
        defaultPostVisibility: 'followers',
      });
      setDefaultVisibilityState(res.defaultPostVisibility);
      broadcastPostingDefaultsUpdated({
        userId: user.id,
        defaultPostVisibility: res.defaultPostVisibility,
        defaultReplyPolicy: res.defaultReplyPolicy,
        defaultReplyRules: res.defaultReplyRules ?? null,
        defaultQuotePolicy: res.defaultQuotePolicy,
        defaultSensitiveMedia: res.defaultSensitiveMedia,
      });
      onNotify?.('已将新动态默认可见性设为「仅关注者」并同步至账号', 'success');
    } catch (err) {
      setPrivacyError(
        err instanceof ApiError
          ? err.message
          : '保存默认可见性失败，请稍后重试',
      );
    } finally {
      setDefaultVisibilitySaving(false);
    }
  };

  const handleFollowRequestAction = async (
    item: FollowRequestItem,
    action: 'approve' | 'reject',
  ) => {
    if (handlingRequest) return;
    setHandlingRequest({ requesterId: item.requesterId, action });
    setFollowRequestsError(null);
    try {
      const res =
        action === 'approve'
          ? await approveFollowRequest(item.requesterId)
          : await rejectFollowRequest(item.requesterId);
      setFollowRequests((prev) =>
        prev.filter((req) => req.requesterId !== item.requesterId),
      );
      setFollowRequestsTotal(res.pendingFollowRequestsCount);
      onCountChangeRef.current?.(res.pendingFollowRequestsCount);
      onPrivacyUpdated?.(isPrivate, res.pendingFollowRequestsCount);
      if (action === 'approve') {
        onNotify?.(`已通过 ${item.user.nickname} 的关注申请`, 'success');
      } else {
        onNotify?.(`已拒绝 ${item.user.nickname} 的关注申请`, 'info');
      }
    } catch (err) {
      setFollowRequestsError(
        err instanceof ApiError ? err.message : '处理关注申请失败，请稍后重试',
      );
    } finally {
      setHandlingRequest(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <Lock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">私密账号</h3>
              <p className="text-xs text-ink-muted">
                新关注者需经你手动批准后才能查看仅关注者动态
              </p>
            </div>
          </div>
          <Switch
            checked={isPrivate}
            disabled={privacySaving}
            saving={privacySaving}
            aria-label="私密账号开关"
            data-testid="private-account-switch"
            onCheckedChange={() => {
              void handleTogglePrivateAccount();
            }}
          />
        </div>

        {privacyError && <Banner variant="danger">{privacyError}</Banner>}

        {isPrivate && !visibilityHintDismissed && (
          <div
            data-testid="private-default-visibility-banner"
            className="space-y-2.5 rounded-xl border border-info-border bg-accent-soft/60 p-3.5"
          >
            <p className="text-xs leading-relaxed text-ink-primary">
              {defaultVisibility === 'followers'
                ? '已开启私密账号，新动态默认可见性已设为「仅关注者」。'
                : '已开启私密账号：建议将新动态默认可见性设为「仅关注者」，让私密动态仅对已批准的关注者可见。'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {defaultVisibility === 'followers' ? (
                <span
                  data-testid="default-visibility-adopted-badge"
                  className="inline-flex items-center gap-1 rounded-lg border border-info-border bg-surface px-2.5 py-1 text-xs font-semibold text-accent-text"
                >
                  <Check className="h-3.5 w-3.5" />
                  已设为仅关注者
                </span>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={defaultVisibilitySaving}
                    data-testid="adopt-followers-visibility-btn"
                    onClick={() => void handleAdoptFollowersDefaultVisibility()}
                    className="h-7 border-info-border bg-surface px-3 text-xs text-accent-text hover:bg-accent-soft"
                  >
                    {defaultVisibilitySaving ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : null}
                    设为仅关注者
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setVisibilityHintDismissed(true)}
                    className="h-7 px-2.5 text-xs text-ink-muted"
                  >
                    暂不修改
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {disableConfirmOpen && (
          <div
            data-testid="disable-private-confirm-box"
            className="space-y-3 rounded-xl border border-warning-border bg-warning-bg/40 p-3.5"
          >
            <p className="text-xs leading-relaxed text-ink-primary">
              当前还有 <span className="font-bold">{followRequestsTotal}</span>{' '}
              条待审批关注申请。关闭私密账号后，如何处理这些申请？
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                data-testid="disable-private-approve-all-btn"
                disabled={privacySaving}
                onClick={() => void applyPrivacyChange(false, 'approve_all')}
                className="h-8 px-3 text-xs"
              >
                {privacySaving && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                自动通过全部申请并公开
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="disable-private-keep-btn"
                disabled={privacySaving}
                onClick={() => void applyPrivacyChange(false, 'keep')}
                className="h-8 px-3 text-xs"
              >
                保留待审批列表并公开
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={privacySaving}
                onClick={() => setDisableConfirmOpen(false)}
                className="h-8 px-2.5 text-xs"
              >
                取消
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
            <UserCheck className="h-3.5 w-3.5 text-accent-text" />
            <span>待审批关注申请 ({followRequestsTotal})</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={followRequestsLoading}
            onClick={() => void loadFollowRequests()}
            className="h-7 px-2.5 text-xs"
          >
            <RefreshCw
              className={cn(
                'h-3.5 w-3.5',
                followRequestsLoading && 'animate-spin',
              )}
            />
            刷新
          </Button>
        </div>

        {followRequestsError && (
          <Banner variant="danger">{followRequestsError}</Banner>
        )}

        {followRequestsLoading && followRequests.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-line-subtle bg-surface-muted/50 py-8 text-xs text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在加载关注申请...
          </div>
        ) : followRequests.length === 0 ? (
          <div className="rounded-2xl border border-line-subtle bg-surface-muted/40 py-8 text-center text-xs text-ink-muted">
            当前没有待审批的关注申请
          </div>
        ) : (
          <div
            data-testid="security-follow-requests-list"
            className="space-y-2"
          >
            {followRequests.map((req) => {
              const isApproving =
                handlingRequest?.requesterId === req.requesterId &&
                handlingRequest.action === 'approve';
              const isRejecting =
                handlingRequest?.requesterId === req.requesterId &&
                handlingRequest.action === 'reject';
              return (
                <div
                  key={req.requesterId}
                  data-testid={`security-follow-request-${req.requesterId}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onOpenUserProfile?.(req.user.id);
                    }}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <AvatarBadge
                      nickname={req.user.nickname}
                      seed={req.user.avatarSeed}
                      avatarUrl={req.user.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-ink-primary">
                          {req.user.nickname}
                        </span>
                        <span className="text-[11px] text-ink-muted">
                          · {formatRelativeTime(req.createdAt)}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-xs text-ink-muted">
                        {req.user.bio?.trim() || '请求关注你'}
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      data-testid={`security-approve-request-${req.requesterId}`}
                      disabled={Boolean(handlingRequest)}
                      onClick={() =>
                        void handleFollowRequestAction(req, 'approve')
                      }
                      className="h-8 px-3 text-xs"
                    >
                      {isApproving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      通过
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid={`security-reject-request-${req.requesterId}`}
                      disabled={Boolean(handlingRequest)}
                      onClick={() =>
                        void handleFollowRequestAction(req, 'reject')
                      }
                      className="h-8 px-3 text-xs"
                    >
                      {isRejecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      拒绝
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        data-testid="hide-collections-card"
        className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <EyeOff className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">
                隐藏关注与粉丝列表
              </h3>
              <p className="text-xs text-ink-muted">
                开启后，其他访客将无法查看你的关注列表、粉丝列表与共同关注，仅你本人可见
              </p>
            </div>
          </div>
          <Switch
            checked={hideCollections}
            disabled={hideCollectionsSaving}
            saving={hideCollectionsSaving}
            aria-label="隐藏关注与粉丝列表开关"
            data-testid="hide-collections-switch"
            onCheckedChange={() => {
              void handleToggleHideCollections();
            }}
          />
        </div>

        {hideCollectionsError && (
          <Banner variant="danger">{hideCollectionsError}</Banner>
        )}
      </div>

      <div
        data-testid="noindex-card"
        className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <SearchX className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">
                禁止搜索引擎收录
              </h3>
              <p className="text-xs text-ink-muted">
                开启后，你的个人主页与公开动态将输出 noindex
                标记并从站点地图中排除，不影响站内浏览
              </p>
            </div>
          </div>
          <Switch
            checked={noindex}
            disabled={noindexSaving}
            saving={noindexSaving}
            aria-label="禁止搜索引擎收录开关"
            data-testid="noindex-switch"
            onCheckedChange={() => {
              void handleToggleNoindex();
            }}
          />
        </div>

        {noindexError && <Banner variant="danger">{noindexError}</Banner>}
      </div>

      <div
        data-testid="hide-from-logged-out-card"
        className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <ShieldOff className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">
                对未登录访客隐藏主页与动态
              </h3>
              <p className="text-xs text-ink-muted">
                开启后，未登录访客将无法查看你的个人主页、动态、搜索结果、RSS
                订阅与站外嵌入，仅已登录用户可见
              </p>
            </div>
          </div>
          <Switch
            checked={hideFromLoggedOut}
            disabled={hideFromLoggedOutSaving}
            saving={hideFromLoggedOutSaving}
            aria-label="对未登录访客隐藏主页与动态开关"
            data-testid="hide-from-logged-out-switch"
            onCheckedChange={() => {
              void handleToggleHideFromLoggedOut();
            }}
          />
        </div>

        {hideFromLoggedOutError && (
          <Banner variant="danger">{hideFromLoggedOutError}</Banner>
        )}
      </div>

      <div
        data-testid="post-subscription-policy-card"
        className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
              <Bell className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">
                发帖订阅权限
              </h3>
              <p className="text-xs text-ink-muted">
                控制谁可以在你的个人主页开启发帖铃铛提醒，修改即时生效
              </p>
            </div>
          </div>
          {subscriptionPolicySaving && (
            <Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin text-ink-muted" />
          )}
        </div>

        {subscriptionPolicyError && (
          <Banner variant="danger">{subscriptionPolicyError}</Banner>
        )}

        <fieldset
          aria-label="发帖订阅权限"
          data-testid="post-subscription-policy-group"
          className="m-0 grid grid-cols-3 gap-1.5 rounded-xl border border-line-subtle bg-surface-subtle p-1"
        >
          {POST_SUBSCRIPTION_POLICY_OPTIONS.map((option) => {
            const selected = postSubscriptionPolicy === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                disabled={subscriptionPolicySaving}
                data-testid={`post-subscription-policy-${option.value}`}
                onClick={() =>
                  void handleSelectPostSubscriptionPolicy(option.value)
                }
                className={cn(
                  'rounded-lg px-2.5 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50',
                  selected
                    ? option.value === 'none'
                      ? 'bg-danger text-danger-foreground shadow-sm'
                      : 'bg-accent text-accent-foreground shadow-sm'
                    : 'text-ink-secondary hover:bg-surface/70 hover:text-ink-primary',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </fieldset>

        <p className="text-xs leading-relaxed text-ink-muted">
          {
            POST_SUBSCRIPTION_POLICY_OPTIONS.find(
              (opt) => opt.value === postSubscriptionPolicy,
            )?.description
          }
        </p>
      </div>

      <DmPrivacyCard active={active} user={user} onNotify={onNotify} />

      {active && (
        <LazySectionBoundary
          resetKeys={[active, user.id]}
          title="自动清理设置加载失败"
          fallback={
            <div className="flex items-center justify-center rounded-2xl border border-line-subtle bg-surface-subtle py-8">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          }
        >
          <LazyPostAutoCleanupCard
            active={active}
            userId={user.id}
            onNotify={onNotify}
          />
        </LazySectionBoundary>
      )}
    </div>
  );
}
