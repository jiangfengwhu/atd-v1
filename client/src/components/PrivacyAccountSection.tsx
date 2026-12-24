import type { PostLanguageCode } from '@shared/languages';
import { Check, Loader2, Lock, RefreshCw, UserCheck } from 'lucide-react';
import * as React from 'react';
import { AccessibilityPreferencesCard } from '@/components/AccessibilityPreferencesCard';
import { AvatarBadge } from '@/components/AvatarBadge';
import { LanguagePreferencesCard } from '@/components/LanguagePreferencesCard';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  ApiError,
  api,
  type FollowRequestItem,
  type UserProfile,
} from '@/lib/api';
import {
  getDefaultPostVisibility,
  setDefaultPostVisibility,
} from '@/lib/postVisibility';
import { cn, formatRelativeTime } from '@/lib/utils';

export interface PrivacyAccountSectionProps {
  active: boolean;
  user: UserProfile | null;
  onPrivacyUpdated?: (isPrivate: boolean, pendingCount: number) => void;
  onAccessibilityUpdated?: (requireAltText: boolean) => void;
  onLanguagePreferencesUpdated?: (prefs: {
    preferredLanguages: PostLanguageCode[];
    defaultPostLanguage: PostLanguageCode | null;
  }) => void;
  onFollowRequestsCountChange?: (count: number) => void;
  onOpenUserProfile?: (userId: string) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PrivacyAccountSection({
  active,
  user,
  onPrivacyUpdated,
  onAccessibilityUpdated,
  onLanguagePreferencesUpdated,
  onFollowRequestsCountChange,
  onOpenUserProfile,
  onNotify,
}: PrivacyAccountSectionProps) {
  const [isPrivate, setIsPrivate] = React.useState(Boolean(user?.isPrivate));
  const [privacySaving, setPrivacySaving] = React.useState(false);
  const [privacyError, setPrivacyError] = React.useState<string | null>(null);
  const [disableConfirmOpen, setDisableConfirmOpen] = React.useState(false);
  const [visibilityHintDismissed, setVisibilityHintDismissed] =
    React.useState(false);
  const [defaultVisibility, setDefaultVisibilityState] = React.useState(() =>
    getDefaultPostVisibility(user?.id),
  );
  const [followRequests, setFollowRequests] = React.useState<
    FollowRequestItem[]
  >([]);
  const [followRequestsTotal, setFollowRequestsTotal] = React.useState(0);
  const [followRequestsLoading, setFollowRequestsLoading] =
    React.useState(false);
  const [followRequestsError, setFollowRequestsError] = React.useState<
    string | null
  >(null);
  const [handlingRequesterId, setHandlingRequesterId] = React.useState<
    string | null
  >(null);

  const onCountChangeRef = React.useRef(onFollowRequestsCountChange);
  onCountChangeRef.current = onFollowRequestsCountChange;

  const loadFollowRequests = React.useCallback(async () => {
    setFollowRequestsLoading(true);
    setFollowRequestsError(null);
    try {
      const res = await api.listFollowRequests(50, 0);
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
    setDefaultVisibilityState(getDefaultPostVisibility(user.id));
    setVisibilityHintDismissed(false);
    setDisableConfirmOpen(false);
    setPrivacyError(null);
    void loadFollowRequests();
  }, [active, user?.id, user?.isPrivate, loadFollowRequests]);

  if (!user) return null;

  const applyPrivacyChange = async (
    nextPrivate: boolean,
    pendingAction: 'keep' | 'approve_all' = 'keep',
  ) => {
    setPrivacySaving(true);
    setPrivacyError(null);
    try {
      const res = await api.updateAccountPrivacy({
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

  const handleTogglePrivateAccount = () => {
    if (privacySaving) return;
    if (isPrivate && followRequestsTotal > 0) {
      setDisableConfirmOpen(true);
      return;
    }
    void applyPrivacyChange(!isPrivate, 'keep');
  };

  const handleAdoptFollowersDefaultVisibility = () => {
    setDefaultPostVisibility('followers', user.id);
    setDefaultVisibilityState('followers');
    onNotify?.('已将新动态默认可见性设为「仅关注者」', 'success');
  };

  const handleFollowRequestAction = async (
    item: FollowRequestItem,
    action: 'approve' | 'reject',
  ) => {
    if (handlingRequesterId) return;
    setHandlingRequesterId(item.requesterId);
    setFollowRequestsError(null);
    try {
      const res =
        action === 'approve'
          ? await api.approveFollowRequest(item.requesterId)
          : await api.rejectFollowRequest(item.requesterId);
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
      setHandlingRequesterId(null);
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
          <button
            type="button"
            role="switch"
            aria-checked={isPrivate}
            aria-label="私密账号开关"
            data-testid="private-account-switch"
            disabled={privacySaving}
            onClick={handleTogglePrivateAccount}
            className={cn(
              'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-60',
              isPrivate ? 'bg-accent' : 'bg-line-strong',
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200',
                isPrivate ? 'translate-x-5' : 'translate-x-0',
              )}
            />
          </button>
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
                    data-testid="adopt-followers-visibility-btn"
                    onClick={handleAdoptFollowersDefaultVisibility}
                    className="h-7 border-info-border bg-surface px-3 text-xs text-accent-text hover:bg-accent-soft"
                  >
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
              const busy = handlingRequesterId === req.requesterId;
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
                      disabled={Boolean(handlingRequesterId)}
                      onClick={() =>
                        void handleFollowRequestAction(req, 'approve')
                      }
                      className="h-8 px-3 text-xs"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      通过
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid={`security-reject-request-${req.requesterId}`}
                      disabled={Boolean(handlingRequesterId)}
                      onClick={() =>
                        void handleFollowRequestAction(req, 'reject')
                      }
                      className="h-8 px-3 text-xs"
                    >
                      拒绝
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AccessibilityPreferencesCard
        user={user}
        onAccessibilityUpdated={onAccessibilityUpdated}
        onNotify={onNotify}
      />

      <LanguagePreferencesCard
        user={user}
        onLanguagePreferencesUpdated={onLanguagePreferencesUpdated}
        onNotify={onNotify}
      />
    </div>
  );
}
