import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Mail,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  UserCheck,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  type AccountClosedResponse,
  type ActiveSessionItem,
  ApiError,
  api,
  type FollowRequestItem,
  type SessionClientType,
  type UserProfile,
} from '@/lib/api';
import {
  getDefaultPostVisibility,
  setDefaultPostVisibility,
} from '@/lib/postVisibility';
import { cn, formatRelativeTime } from '@/lib/utils';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_COOLDOWN_MS = 60 * 1000;

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return (
    trimmed.length >= 3 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed)
  );
}

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '未知时间';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DeviceTypeIcon({ type }: { type: SessionClientType }) {
  switch (type) {
    case 'mobile':
      return <Smartphone className="h-4 w-4" />;
    case 'tablet':
      return <Tablet className="h-4 w-4" />;
    case 'desktop':
      return <Laptop className="h-4 w-4" />;
    default:
      return <Globe className="h-4 w-4" />;
  }
}

export type AccountSecurityTab = 'privacy' | 'sessions' | 'email' | 'lifecycle';

type SessionRevokeConfirmTarget =
  | { mode: 'single'; session: ActiveSessionItem }
  | { mode: 'others'; count: number };

interface AccountSecurityDialogProps {
  open: boolean;
  user: UserProfile | null;
  initialTab?: AccountSecurityTab;
  onOpenChange: (open: boolean) => void;
  onEmailUpdated: (
    user: UserProfile,
    revokedOtherSessionsCount: number,
  ) => void;
  onAccountClosed: (
    result: AccountClosedResponse,
    reason: 'deactivated' | 'deleted',
  ) => void;
  onPrivacyUpdated?: (isPrivate: boolean, pendingCount: number) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenDataExport?: () => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AccountSecurityDialog({
  open,
  user,
  initialTab = 'sessions',
  onOpenChange,
  onEmailUpdated,
  onAccountClosed,
  onPrivacyUpdated,
  onOpenUserProfile,
  onOpenDataExport,
  onNotify,
}: AccountSecurityDialogProps) {
  const [tab, setTab] = React.useState<AccountSecurityTab>(initialTab);

  // Private account & follow requests state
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

  // Sessions state
  const [sessions, setSessions] = React.useState<ActiveSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = React.useState(false);
  const [sessionsError, setSessionsError] = React.useState<string | null>(null);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = React.useState(false);
  const [sessionRevokeConfirm, setSessionRevokeConfirm] =
    React.useState<SessionRevokeConfirmTarget | null>(null);
  const [sessionRevokeError, setSessionRevokeError] = React.useState<
    string | null
  >(null);

  // Shared 1s tick for cooldown countdowns
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  // Email rebinding state
  const [currentEmailCode, setCurrentEmailCode] = React.useState('');
  const [currentCodeCooldownUntil, setCurrentCodeCooldownUntil] =
    React.useState(0);
  const [sendingCurrentCode, setSendingCurrentCode] = React.useState(false);
  const [currentDevCode, setCurrentDevCode] = React.useState<string | null>(
    null,
  );
  const [currentCodeHint, setCurrentCodeHint] = React.useState<string | null>(
    null,
  );

  const [newEmail, setNewEmail] = React.useState('');
  const [newEmailCode, setNewEmailCode] = React.useState('');
  const [newCodeCooldownUntil, setNewCodeCooldownUntil] = React.useState(0);
  const [sendingNewCode, setSendingNewCode] = React.useState(false);
  const [newDevCode, setNewDevCode] = React.useState<string | null>(null);
  const [newCodeHint, setNewCodeHint] = React.useState<string | null>(null);

  const [confirmingEmail, setConfirmingEmail] = React.useState(false);
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = React.useState<string | null>(null);

  // Lifecycle state (deactivation & permanent deletion)
  const [deactivateConfirming, setDeactivateConfirming] = React.useState(false);
  const [deactivating, setDeactivating] = React.useState(false);
  const [deactivateError, setDeactivateError] = React.useState<string | null>(
    null,
  );

  const [deleteCode, setDeleteCode] = React.useState('');
  const [deleteAck, setDeleteAck] = React.useState(false);
  const [deleteCooldownUntil, setDeleteCooldownUntil] = React.useState(0);
  const [sendingDeleteCode, setSendingDeleteCode] = React.useState(false);
  const [deleteDevCode, setDeleteDevCode] = React.useState<string | null>(null);
  const [deleteCodeHint, setDeleteCodeHint] = React.useState<string | null>(
    null,
  );
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const currentCountdown =
    currentCodeCooldownUntil > nowMs
      ? Math.ceil((currentCodeCooldownUntil - nowMs) / 1000)
      : 0;
  const newCountdown =
    newCodeCooldownUntil > nowMs
      ? Math.ceil((newCodeCooldownUntil - nowMs) / 1000)
      : 0;
  const deleteCountdown =
    deleteCooldownUntil > nowMs
      ? Math.ceil((deleteCooldownUntil - nowMs) / 1000)
      : 0;

  const hasActiveCooldown =
    currentCountdown > 0 || newCountdown > 0 || deleteCountdown > 0;

  React.useEffect(() => {
    if (!hasActiveCooldown) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveCooldown]);

  const loadSessions = React.useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const res = await api.listSessions();
      setSessions(res.sessions);
    } catch (err) {
      setSessionsError(
        err instanceof ApiError ? err.message : '加载活跃设备失败',
      );
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadFollowRequests = React.useCallback(async () => {
    setFollowRequestsLoading(true);
    setFollowRequestsError(null);
    try {
      const res = await api.listFollowRequests(50, 0);
      setFollowRequests(res.requests);
      setFollowRequestsTotal(res.total);
    } catch (err) {
      setFollowRequestsError(
        err instanceof ApiError ? err.message : '加载待审批关注申请失败',
      );
    } finally {
      setFollowRequestsLoading(false);
    }
  }, []);

  const resetSensitiveState = React.useCallback(
    (options?: { resetCooldowns?: boolean }) => {
      setCurrentEmailCode('');
      setNewEmail('');
      setNewEmailCode('');
      setCurrentDevCode(null);
      setNewDevCode(null);
      setCurrentCodeHint(null);
      setNewCodeHint(null);
      setEmailError(null);
      setEmailSuccess(null);

      setDeactivateConfirming(false);
      setDeactivateError(null);
      setDeleteCode('');
      setDeleteAck(false);
      setDeleteDevCode(null);
      setDeleteCodeHint(null);
      setDeleteError(null);

      setSessionRevokeConfirm(null);
      setSessionRevokeError(null);
      setDisableConfirmOpen(false);
      setPrivacyError(null);

      if (options?.resetCooldowns) {
        setCurrentCodeCooldownUntil(0);
        setNewCodeCooldownUntil(0);
        setDeleteCooldownUntil(0);
        setSessions([]);
        setSessionsError(null);
        setFollowRequests([]);
        setFollowRequestsTotal(0);
        setFollowRequestsError(null);
      }
    },
    [],
  );

  const prevUserIdRef = React.useRef<string | undefined>(user?.id);

  React.useEffect(() => {
    const userChanged = prevUserIdRef.current !== user?.id;
    if (userChanged) {
      prevUserIdRef.current = user?.id;
      resetSensitiveState({ resetCooldowns: true });
    } else if (!open) {
      resetSensitiveState({ resetCooldowns: false });
    }

    if (open && user?.id) {
      setTab(initialTab);
      setIsPrivate(Boolean(user.isPrivate));
      setDefaultVisibilityState(getDefaultPostVisibility(user.id));
      setVisibilityHintDismissed(false);
      setDisableConfirmOpen(false);
      setPrivacyError(null);
      setEmailError(null);
      setEmailSuccess(null);
      setDeactivateConfirming(false);
      setDeactivateError(null);
      setDeleteError(null);
      setNowMs(Date.now());
      void loadSessions();
      void loadFollowRequests();
    }
  }, [
    open,
    initialTab,
    user?.id,
    user?.isPrivate,
    loadSessions,
    loadFollowRequests,
    resetSensitiveState,
  ]);

  if (!user) return null;

  const isOfficial = Boolean(user.isOfficial);
  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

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

  const sessionRevokeLoading =
    sessionRevokeConfirm?.mode === 'single'
      ? revokingId === sessionRevokeConfirm.session.id
      : sessionRevokeConfirm?.mode === 'others'
        ? revokingOthers
        : false;

  const handleRevokeSession = async (session: ActiveSessionItem) => {
    if (session.isCurrent) return;
    setRevokingId(session.id);
    setSessionsError(null);
    setSessionRevokeError(null);
    try {
      await api.revokeSession(session.id);
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
      setSessionRevokeConfirm(null);
      onNotify?.(`已下线设备：${session.deviceLabel}`, 'success');
      void loadSessions();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '下线设备失败，请重试';
      setSessionRevokeError(msg);
      setSessionsError(msg);
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingOthers(true);
    setSessionsError(null);
    setSessionRevokeError(null);
    try {
      const res = await api.revokeOtherSessions();
      setSessions((prev) => prev.filter((item) => item.isCurrent));
      setSessionRevokeConfirm(null);
      onNotify?.(
        res.revokedCount > 0
          ? `已下线其他 ${res.revokedCount} 台设备的登录态`
          : '当前没有其他在线设备',
        'success',
      );
      void loadSessions();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '操作失败，请重试';
      setSessionRevokeError(msg);
      setSessionsError(msg);
    } finally {
      setRevokingOthers(false);
    }
  };

  const handleConfirmSessionRevoke = async () => {
    if (!sessionRevokeConfirm) return;
    if (sessionRevokeConfirm.mode === 'single') {
      await handleRevokeSession(sessionRevokeConfirm.session);
      return;
    }
    await handleRevokeOthers();
  };

  const handleSendCurrentEmailCode = async () => {
    setEmailError(null);
    setEmailSuccess(null);
    setCurrentCodeHint(null);
    setSendingCurrentCode(true);
    try {
      const res = await api.sendChangeEmailCurrentCode();
      const now = Date.now();
      setNowMs(now);
      setCurrentCodeCooldownUntil(now + OTP_COOLDOWN_MS);
      if (res.deliveryMode === 'dev_fallback' && res.devCode) {
        setCurrentDevCode(res.devCode);
        setCurrentCodeHint('本地开发模式已生成原邮箱验证码，可直接点击填入。');
      } else {
        setCurrentDevCode(null);
        setCurrentCodeHint('验证码已发送至当前绑定邮箱，10 分钟内有效。');
      }
    } catch (err) {
      setEmailError(
        err instanceof ApiError ? err.message : '发送原邮箱验证码失败',
      );
    } finally {
      setSendingCurrentCode(false);
    }
  };

  const handleSendNewEmailCode = async () => {
    setEmailError(null);
    setEmailSuccess(null);
    setNewCodeHint(null);
    const trimmedNewEmail = newEmail.trim().toLowerCase();
    const trimmedCurrentCode = currentEmailCode.trim();
    if (!/^\d{6}$/.test(trimmedCurrentCode)) {
      setEmailError('请先获取并填写原邮箱收到的 6 位验证码');
      return;
    }
    if (!isValidEmail(trimmedNewEmail)) {
      setEmailError('请输入有效的新邮箱地址');
      return;
    }
    if (trimmedNewEmail === user.email.trim().toLowerCase()) {
      setEmailError('新邮箱不能与当前绑定邮箱相同');
      return;
    }

    setSendingNewCode(true);
    try {
      const res = await api.sendChangeEmailNewCode({
        newEmail: trimmedNewEmail,
        currentCode: trimmedCurrentCode,
      });
      const now = Date.now();
      setNowMs(now);
      setNewCodeCooldownUntil(now + OTP_COOLDOWN_MS);
      if (res.deliveryMode === 'dev_fallback' && res.devCode) {
        setNewDevCode(res.devCode);
        setNewCodeHint('本地开发模式已生成新邮箱验证码，可直接点击填入。');
      } else {
        setNewDevCode(null);
        setNewCodeHint('验证码已发送至新邮箱，10 分钟内有效。');
      }
    } catch (err) {
      setEmailError(
        err instanceof ApiError ? err.message : '发送新邮箱验证码失败',
      );
    } finally {
      setSendingNewCode(false);
    }
  };

  const handleConfirmChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSuccess(null);

    const trimmedNewEmail = newEmail.trim().toLowerCase();
    const trimmedCurrentCode = currentEmailCode.trim();
    const trimmedNewCode = newEmailCode.trim();

    if (!isValidEmail(trimmedNewEmail)) {
      setEmailError('请输入有效的新邮箱地址');
      return;
    }
    if (
      !/^\d{6}$/.test(trimmedCurrentCode) ||
      !/^\d{6}$/.test(trimmedNewCode)
    ) {
      setEmailError('请完整输入原邮箱和新邮箱的 6 位数字验证码');
      return;
    }

    setConfirmingEmail(true);
    try {
      const res = await api.confirmChangeEmail({
        newEmail: trimmedNewEmail,
        currentCode: trimmedCurrentCode,
        newCode: trimmedNewCode,
      });
      setCurrentEmailCode('');
      setNewEmail('');
      setNewEmailCode('');
      setCurrentDevCode(null);
      setNewDevCode(null);
      setCurrentCodeHint(null);
      setNewCodeHint(null);
      setEmailSuccess(
        `绑定邮箱已更换为 ${res.user.email}，其他设备的登录态已自动下线。后续请使用新邮箱登录。`,
      );
      onEmailUpdated(res.user, res.revokedOtherSessionsCount);
      void loadSessions();
    } catch (err) {
      setEmailError(
        err instanceof ApiError
          ? err.message
          : '更换绑定邮箱失败，请检查验证码',
      );
    } finally {
      setConfirmingEmail(false);
    }
  };

  const handleDeactivateAccount = async () => {
    setDeactivateError(null);
    setDeactivating(true);
    try {
      const res = await api.deactivateAccount();
      onOpenChange(false);
      onAccountClosed(res, 'deactivated');
    } catch (err) {
      setDeactivateError(
        err instanceof ApiError ? err.message : '停用账号失败，请稍后重试',
      );
    } finally {
      setDeactivating(false);
    }
  };

  const handleSendDeleteCode = async () => {
    setDeleteError(null);
    setDeleteCodeHint(null);
    setSendingDeleteCode(true);
    try {
      const res = await api.sendDeleteAccountCode();
      const now = Date.now();
      setNowMs(now);
      setDeleteCooldownUntil(now + OTP_COOLDOWN_MS);
      if (res.deliveryMode === 'dev_fallback' && res.devCode) {
        setDeleteDevCode(res.devCode);
        setDeleteCodeHint('本地开发模式已生成注销专用验证码，请谨慎操作。');
      } else {
        setDeleteDevCode(null);
        setDeleteCodeHint(
          '注销专用验证码已发送至当前绑定邮箱，10 分钟内有效。',
        );
      }
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '发送注销验证码失败',
      );
    } finally {
      setSendingDeleteCode(false);
    }
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    const trimmedCode = deleteCode.trim();
    if (!deleteAck) {
      setDeleteError('请先勾选确认已知晓永久注销的不可逆风险');
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setDeleteError('请输入 6 位注销专用数字验证码');
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await api.confirmDeleteAccount({
        code: trimmedCode,
        confirmAcknowledge: true,
      });
      setDeleteCode('');
      setDeleteAck(false);
      setDeleteDevCode(null);
      setDeleteCodeHint(null);
      onOpenChange(false);
      onAccountClosed(res, 'deleted');
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : '永久注销失败，请核对验证码',
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && sessionRevokeLoading) return;
          onOpenChange(nextOpen);
        }}
      >
        <SettingsDialogContent
          data-testid="account-security-dialog"
          className="sm:max-w-xl"
        >
          <DialogHeader className="shrink-0 pr-8">
            <div className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <DialogTitle>账号与安全中心</DialogTitle>
            <DialogDescription>
              管理私密账号与关注审批、登录设备、绑定邮箱，或执行临时停用与永久注销。
            </DialogDescription>
          </DialogHeader>

          <SettingsDialogBody className="mt-4">
            <Tabs.Root
              value={tab}
              onValueChange={(v) => setTab(v as AccountSecurityTab)}
            >
              <Tabs.List className="grid grid-cols-2 gap-1 rounded-2xl border border-line-subtle bg-surface-muted p-1 sm:flex sm:items-center">
                <Tabs.Trigger
                  value="privacy"
                  data-testid="security-tab-privacy"
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm sm:flex-[1.35]"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>私密与关注审批</span>
                  {followRequestsTotal > 0 && (
                    <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
                      {followRequestsTotal > 99 ? '99+' : followRequestsTotal}
                    </span>
                  )}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="sessions"
                  data-testid="security-tab-sessions"
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm sm:flex-1"
                >
                  <Laptop className="h-3.5 w-3.5 shrink-0" />
                  <span>活跃设备</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="email"
                  data-testid="security-tab-email"
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm sm:flex-1"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>绑定邮箱</span>
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="lifecycle"
                  data-testid="security-tab-lifecycle"
                  className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm sm:flex-1"
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>停用与注销</span>
                </Tabs.Trigger>
              </Tabs.List>

              {/* Tab 0: Private Account & Follow Requests */}
              <Tabs.Content value="privacy" className="mt-4 space-y-4">
                <div className="rounded-2xl border border-line-subtle bg-surface p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                        <Lock className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-ink-primary">
                          私密账号
                        </h3>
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

                  {privacyError && (
                    <Banner variant="danger">{privacyError}</Banner>
                  )}

                  {isPrivate && !visibilityHintDismissed && (
                    <div
                      data-testid="private-default-visibility-banner"
                      className="rounded-xl border border-info-border bg-accent-soft/60 p-3.5 space-y-2.5"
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
                      className="rounded-xl border border-warning-border bg-warning-bg/40 p-3.5 space-y-3"
                    >
                      <p className="text-xs leading-relaxed text-ink-primary">
                        当前还有{' '}
                        <span className="font-bold">{followRequestsTotal}</span>{' '}
                        条待审批关注申请。关闭私密账号后，如何处理这些申请？
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          data-testid="disable-private-approve-all-btn"
                          disabled={privacySaving}
                          onClick={() =>
                            void applyPrivacyChange(false, 'approve_all')
                          }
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
                                if (onOpenUserProfile) {
                                  onOpenChange(false);
                                  onOpenUserProfile(req.user.id);
                                }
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
              </Tabs.Content>

              {/* Tab 1: Active Sessions */}
              <Tabs.Content value="sessions" className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-muted">
                    共 {sessions.length}{' '}
                    台活跃设备，仅展示脱敏后的设备摘要与活跃时间。
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={sessionsLoading}
                    onClick={() => void loadSessions()}
                    className="h-7 px-2.5 text-xs"
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        sessionsLoading && 'animate-spin',
                      )}
                    />
                    刷新
                  </Button>
                </div>

                {sessionsError && (
                  <Banner variant="danger">{sessionsError}</Banner>
                )}

                {sessionsLoading && sessions.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-line-subtle bg-surface-muted/50 py-10 text-xs text-ink-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在加载活跃设备...
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="rounded-2xl border border-line-subtle bg-surface-muted/40 py-8 text-center text-xs text-ink-muted">
                    暂无活跃设备记录
                  </div>
                ) : (
                  <div data-testid="active-sessions-list" className="space-y-2">
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        data-testid={`session-item-${session.isCurrent ? 'current' : 'other'}`}
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition',
                          session.isCurrent
                            ? 'border-info-border bg-accent-soft/50'
                            : 'border-line-subtle bg-surface',
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div
                            className={cn(
                              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                              session.isCurrent
                                ? 'bg-accent text-accent-foreground'
                                : 'bg-surface-muted text-ink-secondary',
                            )}
                          >
                            <DeviceTypeIcon type={session.clientType} />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-ink-primary">
                                {session.deviceLabel}
                              </span>
                              {session.isCurrent && (
                                <span
                                  data-testid="current-device-badge"
                                  className="inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground"
                                >
                                  当前设备
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-ink-muted">
                              最近活跃：
                              {formatRelativeTime(session.lastActiveAt)} ·
                              登录于 {formatSessionDate(session.createdAt)}
                            </p>
                          </div>
                        </div>

                        {!session.isCurrent && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="revoke-session-btn"
                            disabled={
                              revokingId === session.id || revokingOthers
                            }
                            onClick={() => {
                              setSessionRevokeError(null);
                              setSessionRevokeConfirm({
                                mode: 'single',
                                session,
                              });
                            }}
                            className="h-8 shrink-0 border-danger-border px-3 text-xs text-danger-fg hover:bg-danger-bg"
                          >
                            {revokingId === session.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <LogOut className="h-3.5 w-3.5" />
                            )}
                            下线
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-2xl border border-line-subtle bg-surface-muted/40 p-3.5">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-ink-primary">
                        远程清理其他设备登录态
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        仅下线当前账号在其他设备上的会话，不会影响本设备登录态及本浏览器中的其他切换账号。
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="revoke-other-sessions-btn"
                      disabled={otherSessionsCount === 0 || revokingOthers}
                      onClick={() => {
                        setSessionRevokeError(null);
                        setSessionRevokeConfirm({
                          mode: 'others',
                          count: otherSessionsCount,
                        });
                      }}
                      className="h-8 shrink-0 border-danger-border px-3 text-xs text-danger-fg hover:bg-danger-bg"
                    >
                      {revokingOthers && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      退出其他全部设备
                      {otherSessionsCount > 0 ? ` (${otherSessionsCount})` : ''}
                    </Button>
                  </div>
                </div>
              </Tabs.Content>

              {/* Tab 2: Email Rebinding */}
              <Tabs.Content value="email" className="mt-4 space-y-4">
                {isOfficial ? (
                  <Banner variant="warning">
                    官方系统账号受安全护栏保护，不支持更换绑定邮箱。
                  </Banner>
                ) : (
                  <form
                    onSubmit={handleConfirmChangeEmail}
                    className="space-y-4"
                    data-testid="change-email-form"
                  >
                    <div className="rounded-2xl border border-line-subtle bg-surface-muted/50 p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        当前绑定邮箱
                      </p>
                      <p
                        data-testid="current-bound-email"
                        className="mt-1 text-sm font-semibold text-ink-primary"
                      >
                        {user.email}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        更换邮箱前需先验证当前邮箱身份，再验证新邮箱；换绑成功后将自动下线其他设备。
                      </p>
                    </div>

                    {/* Step 1: Verify current email */}
                    <div className="space-y-2 rounded-2xl border border-line-subtle p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="security-current-email-code"
                          className="text-xs font-semibold text-ink-primary"
                        >
                          第 1 步：验证原邮箱
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="send-current-email-code-btn"
                          disabled={sendingCurrentCode || currentCountdown > 0}
                          onClick={() => void handleSendCurrentEmailCode()}
                          className="h-7 px-3 text-xs"
                        >
                          {sendingCurrentCode ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : currentCountdown > 0 ? (
                            `${currentCountdown}s 后重试`
                          ) : (
                            '发送原邮箱验证码'
                          )}
                        </Button>
                      </div>
                      <Input
                        id="security-current-email-code"
                        data-testid="current-email-code-input"
                        inputMode="numeric"
                        maxLength={6}
                        value={currentEmailCode}
                        onChange={(e) =>
                          setCurrentEmailCode(
                            e.target.value.replace(/\D/g, '').slice(0, 6),
                          )
                        }
                        placeholder="输入原邮箱收到的 6 位验证码"
                      />
                      {currentDevCode && (
                        <div className="flex items-center justify-between rounded-xl border border-info-border bg-info-bg px-3 py-2 text-xs text-info-fg">
                          <span>
                            开发模式原邮箱验证码：
                            <strong
                              data-testid="current-email-dev-code"
                              className="font-mono tracking-widest"
                            >
                              {currentDevCode}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setCurrentEmailCode(currentDevCode)}
                            className="font-semibold underline underline-offset-2"
                          >
                            一键填入
                          </button>
                        </div>
                      )}
                      {currentCodeHint && (
                        <p className="text-[11px] text-ink-muted">
                          {currentCodeHint}
                        </p>
                      )}
                    </div>

                    {/* Step 2: Verify new email */}
                    <div className="space-y-2.5 rounded-2xl border border-line-subtle p-3.5">
                      <p className="text-xs font-semibold text-ink-primary">
                        第 2 步：绑定并验证新邮箱
                      </p>
                      <div className="flex gap-2">
                        <Input
                          id="security-new-email"
                          data-testid="new-email-input"
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="输入新的常用邮箱地址"
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="send-new-email-code-btn"
                          disabled={sendingNewCode || newCountdown > 0}
                          onClick={() => void handleSendNewEmailCode()}
                          className="h-10 shrink-0 px-3 text-xs"
                        >
                          {sendingNewCode ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : newCountdown > 0 ? (
                            `${newCountdown}s`
                          ) : (
                            '发送验证码'
                          )}
                        </Button>
                      </div>
                      <Input
                        id="security-new-email-code"
                        data-testid="new-email-code-input"
                        inputMode="numeric"
                        maxLength={6}
                        value={newEmailCode}
                        onChange={(e) =>
                          setNewEmailCode(
                            e.target.value.replace(/\D/g, '').slice(0, 6),
                          )
                        }
                        placeholder="输入新邮箱收到的 6 位验证码"
                      />
                      {newDevCode && (
                        <div className="flex items-center justify-between rounded-xl border border-info-border bg-info-bg px-3 py-2 text-xs text-info-fg">
                          <span>
                            开发模式新邮箱验证码：
                            <strong
                              data-testid="new-email-dev-code"
                              className="font-mono tracking-widest"
                            >
                              {newDevCode}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setNewEmailCode(newDevCode)}
                            className="font-semibold underline underline-offset-2"
                          >
                            一键填入
                          </button>
                        </div>
                      )}
                      {newCodeHint && (
                        <p className="text-[11px] text-ink-muted">
                          {newCodeHint}
                        </p>
                      )}
                    </div>

                    {emailError && (
                      <Banner variant="danger" data-testid="change-email-error">
                        {emailError}
                      </Banner>
                    )}
                    {emailSuccess && (
                      <Banner
                        variant="success"
                        data-testid="change-email-success"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          {emailSuccess}
                        </span>
                      </Banner>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        data-testid="confirm-change-email-btn"
                        disabled={confirmingEmail}
                      >
                        {confirmingEmail && (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                        确认更换邮箱
                      </Button>
                    </div>
                  </form>
                )}
              </Tabs.Content>

              {/* Tab 3: Deactivate & Permanent Delete */}
              <Tabs.Content value="lifecycle" className="mt-4 space-y-4">
                {isOfficial ? (
                  <Banner variant="warning">
                    官方系统账号受安全护栏保护，不可停用或注销。
                  </Banner>
                ) : (
                  <>
                    {/* Temporary Deactivation Card */}
                    <div className="space-y-3 rounded-2xl border border-warning-border bg-warning-bg/30 p-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-warning-bg text-warning-fg">
                          <PauseCircle className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-bold text-ink-primary">
                            临时停用账号（可恢复）
                          </h3>
                          <p className="text-xs leading-relaxed text-ink-secondary">
                            停用后将立即清空该账号在所有设备上的登录态并对外隐藏个人主页。你的数据会被保留，后续随时通过原邮箱验证码重新登录即可自动恢复正常使用。
                          </p>
                        </div>
                      </div>

                      {deactivateError && (
                        <Banner variant="danger">{deactivateError}</Banner>
                      )}

                      {!deactivateConfirming ? (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="start-deactivate-btn"
                            onClick={() => setDeactivateConfirming(true)}
                            className="border-warning-border text-warning-fg hover:bg-warning-bg"
                          >
                            临时停用账号
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-surface p-3">
                          <p className="text-xs font-medium text-ink-primary">
                            确认立即停用当前账号并下线所有设备吗？
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={deactivating}
                              onClick={() => setDeactivateConfirming(false)}
                            >
                              取消
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              data-testid="confirm-deactivate-btn"
                              disabled={deactivating}
                              onClick={() => void handleDeactivateAccount()}
                              className="border-warning-border bg-warning-bg text-warning-fg hover:opacity-90"
                            >
                              {deactivating && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              确认停用
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Permanent Account Deletion Card */}
                    <form
                      onSubmit={handleConfirmDeleteAccount}
                      data-testid="delete-account-form"
                      className="space-y-3 rounded-2xl border border-danger-border bg-danger-bg/30 p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-danger-bg text-danger-fg">
                          <AlertTriangle className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-sm font-bold text-danger-fg">
                            永久注销账号（不可撤销）
                          </h3>
                          <p className="text-xs leading-relaxed text-ink-secondary">
                            永久注销将立即终止全部设备会话，并彻底清除你的账号记录、个人资料、偏好设置、私信、关注与发布的全部内容。此操作无法恢复，请谨慎确认。
                          </p>
                        </div>
                      </div>

                      {onOpenDataExport && (
                        <div
                          data-testid="delete-account-backup-hint"
                          className="flex flex-col gap-2.5 rounded-xl border border-info-border bg-info-bg/70 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-ink-primary">
                              注销前建议先备份数据
                            </p>
                            <p className="text-[11px] leading-relaxed text-ink-secondary">
                              可先导出个人资料、动态记录与关系名单归档，再执行永久注销。
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="delete-account-export-data-btn"
                            onClick={() => {
                              onOpenChange(false);
                              onOpenDataExport();
                            }}
                            className="h-8 shrink-0 border-info-border bg-surface px-3 text-xs text-info-fg hover:bg-info-bg"
                          >
                            <Download className="h-3.5 w-3.5" />
                            先导出备份数据
                          </Button>
                        </div>
                      )}

                      <div className="space-y-2 rounded-xl border border-danger-border/60 bg-surface p-3">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="security-delete-code"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary"
                          >
                            <KeyRound className="h-3.5 w-3.5 text-danger-fg" />
                            注销专用验证码（发送至 {user.email}）
                          </label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="send-delete-code-btn"
                            disabled={sendingDeleteCode || deleteCountdown > 0}
                            onClick={() => void handleSendDeleteCode()}
                            className="h-7 shrink-0 px-2.5 text-xs"
                          >
                            {sendingDeleteCode ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : deleteCountdown > 0 ? (
                              `${deleteCountdown}s 后重试`
                            ) : (
                              '发送注销验证码'
                            )}
                          </Button>
                        </div>

                        <Input
                          id="security-delete-code"
                          data-testid="delete-account-code-input"
                          inputMode="numeric"
                          maxLength={6}
                          value={deleteCode}
                          onChange={(e) =>
                            setDeleteCode(
                              e.target.value.replace(/\D/g, '').slice(0, 6),
                            )
                          }
                          placeholder="输入 6 位注销专用数字验证码"
                        />

                        {deleteDevCode && (
                          <div className="flex items-center justify-between rounded-xl border border-info-border bg-info-bg px-3 py-2 text-xs text-info-fg">
                            <span>
                              开发模式注销验证码：
                              <strong
                                data-testid="delete-account-dev-code"
                                className="font-mono tracking-widest"
                              >
                                {deleteDevCode}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => setDeleteCode(deleteDevCode)}
                              className="font-semibold underline underline-offset-2"
                            >
                              一键填入
                            </button>
                          </div>
                        )}
                        {deleteCodeHint && (
                          <p className="text-[11px] text-ink-muted">
                            {deleteCodeHint}
                          </p>
                        )}

                        <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-ink-primary">
                          <input
                            type="checkbox"
                            data-testid="delete-account-ack-checkbox"
                            checked={deleteAck}
                            onChange={(e) => setDeleteAck(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-line-strong accent-danger-fg"
                          />
                          <span>
                            我已知晓永久注销不可撤销，且账号与关联数据将被永久清除。
                          </span>
                        </label>
                      </div>

                      {deleteError && (
                        <Banner
                          variant="danger"
                          data-testid="delete-account-error"
                        >
                          {deleteError}
                        </Banner>
                      )}

                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          variant="destructive"
                          size="sm"
                          data-testid="confirm-delete-account-btn"
                          disabled={
                            deletingAccount ||
                            !deleteAck ||
                            !/^\d{6}$/.test(deleteCode.trim())
                          }
                        >
                          {deletingAccount ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          确认永久注销账号
                        </Button>
                      </div>
                    </form>
                  </>
                )}
              </Tabs.Content>
            </Tabs.Root>
          </SettingsDialogBody>
        </SettingsDialogContent>
      </Dialog>

      <ConfirmDialog
        open={sessionRevokeConfirm !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !sessionRevokeLoading) {
            setSessionRevokeConfirm(null);
            setSessionRevokeError(null);
          }
        }}
        testId="session-revoke-confirm-dialog"
        title={
          sessionRevokeConfirm?.mode === 'single'
            ? '确认下线该设备？'
            : '确认退出其他全部设备？'
        }
        description={
          sessionRevokeConfirm?.mode === 'single'
            ? `确定要下线设备「${sessionRevokeConfirm.session.deviceLabel}」吗？下线后该设备上的登录态将立即失效，需重新验证邮箱方可登录。`
            : `确定要下线当前账号在其他 ${sessionRevokeConfirm?.count ?? otherSessionsCount} 台设备上的登录态吗？仅影响其他设备，不会退出本设备及本浏览器中的其他切换账号。`
        }
        confirmLabel={
          sessionRevokeConfirm?.mode === 'single' ? '确认下线' : '确认退出全部'
        }
        cancelLabel="取消"
        variant="destructive"
        loading={sessionRevokeLoading}
        error={sessionRevokeError}
        onConfirm={handleConfirmSessionRevoke}
      />
    </>
  );
}
