import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  History,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  PauseCircle,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { notifySecurityNewDeviceAlertsUpdated } from '@/components/NewDeviceSecurityBanner';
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
import { Switch } from '@/components/ui/Switch';
import type {
  AccountClosedResponse,
  ActiveSessionItem,
  LoginAlertEmailStatus,
  LoginAuthMethod,
  LoginHistoryItem,
  LoginHistoryStatus,
  SessionClientType,
  TotpSetupResponse,
  TwoFactorStatusResponse,
  UserProfile,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  confirmChangeEmail,
  confirmDeleteAccount,
  deactivateAccount,
  disableTotp,
  enableTotp,
  getTwoFactorStatus,
  listLoginHistory,
  listSessions,
  regenerateRecoveryCodes,
  revokeOtherSessions,
  revokeSession,
  sendChangeEmailCurrentCode,
  sendChangeEmailNewCode,
  sendDeleteAccountCode,
  setupTotp,
  updateSecurityPreferences,
} from '@/lib/authApi';
import { buildQrSvgPath } from '@/lib/qrCode';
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

function formatLoginAuthMethod(method: LoginAuthMethod): string {
  switch (method) {
    case 'totp':
      return '双重验证 TOTP';
    case 'recovery_code':
      return '备用恢复码';
    default:
      return '邮箱验证码';
  }
}

function getLoginHistoryStatusMeta(status: LoginHistoryStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'active':
      return {
        label: '当前活跃',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      };
    case 'logged_out':
      return {
        label: '已退出',
        className: 'bg-surface-muted text-ink-secondary',
      };
    case 'revoked':
      return {
        label: '已远程下线',
        className: 'bg-danger-bg text-danger-fg',
      };
    default:
      return {
        label: '已过期',
        className: 'bg-surface-muted text-ink-muted',
      };
  }
}

export function getLoginAlertEmailStatusMeta(
  status: LoginAlertEmailStatus,
): { label: string; className: string } | null {
  switch (status) {
    case 'sent':
      return {
        label: '已发邮件提醒',
        className:
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      };
    case 'failed':
      return {
        label: '邮件提醒发送失败',
        className: 'border-danger-border/60 bg-danger-bg text-danger-fg',
      };
    case 'skipped_unconfigured':
      return {
        label: '未配置邮件服务（仅站内提醒）',
        className: 'border-warning-border/60 bg-warning-bg text-warning-fg',
      };
    case 'skipped_disabled':
      return {
        label: '已关闭邮件提醒',
        className: 'border-line-subtle bg-surface-muted text-ink-muted',
      };
    case 'pending':
      return {
        label: '邮件提醒发送中',
        className: 'border-line-subtle bg-surface-muted text-ink-secondary',
      };
    default:
      return null;
  }
}

export function LoginHistoryAlertEmailBadge({
  isNewDevice,
  status,
}: {
  isNewDevice: boolean;
  status: LoginAlertEmailStatus;
}) {
  if (!isNewDevice) return null;
  const meta = getLoginAlertEmailStatusMeta(status);
  if (!meta) return null;
  return (
    <span
      data-testid="login-history-alert-email-status"
      data-alert-email-status={status}
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold',
        meta.className,
      )}
    >
      {meta.label}
    </span>
  );
}

export type AccountSecurityTab =
  'sessions' | 'two-factor' | 'email' | 'lifecycle';

type SessionRevokeConfirmTarget =
  | { mode: 'single'; session: ActiveSessionItem }
  | { mode: 'others'; count: number };

export interface AccountSecurityPanelProps {
  active: boolean;
  user: UserProfile | null;
  initialTab?: AccountSecurityTab;
  focusSessions?: boolean;
  onEmailUpdated: (
    user: UserProfile,
    revokedOtherSessionsCount: number,
  ) => void;
  onAccountClosed: (
    result: AccountClosedResponse,
    reason: 'deactivated' | 'deleted',
  ) => void;
  onOpenDataExport?: () => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onSessionRevokeLoadingChange?: (loading: boolean) => void;
  onUnsavedRecoveryCodesChange?: (hasUnsaved: boolean) => void;
  onClose?: () => void;
}

export interface AccountSecurityDialogProps {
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
  onOpenDataExport?: () => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AccountSecurityPanel({
  active,
  user,
  initialTab = 'sessions',
  focusSessions = false,
  onEmailUpdated,
  onAccountClosed,
  onOpenDataExport,
  onNotify,
  onSessionRevokeLoadingChange,
  onUnsavedRecoveryCodesChange,
  onClose,
}: AccountSecurityPanelProps) {
  const [tab, setTab] = React.useState<AccountSecurityTab>(initialTab);
  const sessionsSectionRef = React.useRef<HTMLDivElement | null>(null);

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

  // Login history & new-device alert preference state
  const [loginHistory, setLoginHistory] = React.useState<LoginHistoryItem[]>(
    [],
  );
  const [loginHistoryLoading, setLoginHistoryLoading] = React.useState(false);
  const [loginHistoryError, setLoginHistoryError] = React.useState<
    string | null
  >(null);
  const [loginAlertEnabled, setLoginAlertEnabled] = React.useState<boolean>(
    user?.loginAlertNewDeviceEmail !== false,
  );
  const [savingLoginAlert, setSavingLoginAlert] = React.useState(false);
  const [loginAlertError, setLoginAlertError] = React.useState<string | null>(
    null,
  );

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

  // Two-Factor Authentication state
  const [twoFactorStatus, setTwoFactorStatus] =
    React.useState<TwoFactorStatusResponse | null>(null);
  const [twoFactorLoading, setTwoFactorLoading] = React.useState(false);
  const [twoFactorError, setTwoFactorError] = React.useState<string | null>(
    null,
  );
  const [totpSetup, setTotpSetup] = React.useState<TotpSetupResponse | null>(
    null,
  );
  const [startingTotpSetup, setStartingTotpSetup] = React.useState(false);
  const [totpEnableCode, setTotpEnableCode] = React.useState('');
  const [enablingTotp, setEnablingTotp] = React.useState(false);
  const [copiedSecret, setCopiedSecret] = React.useState(false);
  const [oneTimeRecoveryCodes, setOneTimeRecoveryCodes] = React.useState<
    string[] | null
  >(null);
  const [copiedRecoveryCodes, setCopiedRecoveryCodes] = React.useState(false);
  const [downloadedRecoveryCodes, setDownloadedRecoveryCodes] =
    React.useState(false);
  const [confirmingDismissRecoveryCodes, setConfirmingDismissRecoveryCodes] =
    React.useState(false);
  const [regenCode, setRegenCode] = React.useState('');
  const [regeneratingCodes, setRegeneratingCodes] = React.useState(false);
  const [disableMethod, setDisableMethod] = React.useState<
    'totp' | 'recovery_code'
  >('totp');
  const [disableCode, setDisableCode] = React.useState('');
  const [disablingTotp, setDisablingTotp] = React.useState(false);

  // 2FA credentials for high-sensitivity operations (email rebind & permanent delete)
  const [emailMfaMethod, setEmailMfaMethod] = React.useState<
    'totp' | 'recovery_code'
  >('totp');
  const [emailMfaCode, setEmailMfaCode] = React.useState('');
  const [deleteMfaMethod, setDeleteMfaMethod] = React.useState<
    'totp' | 'recovery_code'
  >('totp');
  const [deleteMfaCode, setDeleteMfaCode] = React.useState('');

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
      const res = await listSessions();
      setSessions(res.sessions);
    } catch (err) {
      setSessionsError(
        err instanceof ApiError ? err.message : '加载活跃设备失败',
      );
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadLoginHistory = React.useCallback(async () => {
    setLoginHistoryLoading(true);
    setLoginHistoryError(null);
    try {
      const res = await listLoginHistory();
      setLoginHistory(res.history);
      setLoginAlertEnabled(res.loginAlertNewDeviceEmail);
    } catch (err) {
      setLoginHistoryError(
        err instanceof ApiError ? err.message : '加载近期登录历史失败',
      );
    } finally {
      setLoginHistoryLoading(false);
    }
  }, []);

  const loadTwoFactorStatus = React.useCallback(async () => {
    setTwoFactorLoading(true);
    setTwoFactorError(null);
    try {
      const res = await getTwoFactorStatus();
      setTwoFactorStatus(res);
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : '加载双重验证状态失败',
      );
    } finally {
      setTwoFactorLoading(false);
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
      setEmailMfaMethod('totp');
      setEmailMfaCode('');

      setDeactivateConfirming(false);
      setDeactivateError(null);
      setDeleteCode('');
      setDeleteAck(false);
      setDeleteDevCode(null);
      setDeleteCodeHint(null);
      setDeleteError(null);
      setDeleteMfaMethod('totp');
      setDeleteMfaCode('');

      setTotpSetup(null);
      setTotpEnableCode('');
      setCopiedSecret(false);
      setOneTimeRecoveryCodes(null);
      setCopiedRecoveryCodes(false);
      setDownloadedRecoveryCodes(false);
      setConfirmingDismissRecoveryCodes(false);
      setRegenCode('');
      setDisableMethod('totp');
      setDisableCode('');
      setTwoFactorError(null);

      setSessionRevokeConfirm(null);
      setSessionRevokeError(null);
      setLoginAlertError(null);

      if (options?.resetCooldowns) {
        setCurrentCodeCooldownUntil(0);
        setNewCodeCooldownUntil(0);
        setDeleteCooldownUntil(0);
        setSessions([]);
        setSessionsError(null);
        setLoginHistory([]);
        setLoginHistoryError(null);
        setTwoFactorStatus(null);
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
    } else if (!active) {
      resetSensitiveState({ resetCooldowns: false });
    }

    if (active && user?.id) {
      setTab(focusSessions ? 'sessions' : initialTab);
      setEmailError(null);
      setEmailSuccess(null);
      setDeactivateConfirming(false);
      setDeactivateError(null);
      setDeleteError(null);
      setTwoFactorError(null);
      setNowMs(Date.now());
      setLoginAlertEnabled(user.loginAlertNewDeviceEmail !== false);
      void loadSessions();
      void loadLoginHistory();
      void loadTwoFactorStatus();
    }
  }, [
    active,
    focusSessions,
    initialTab,
    user?.id,
    user?.loginAlertNewDeviceEmail,
    loadSessions,
    loadLoginHistory,
    loadTwoFactorStatus,
    resetSensitiveState,
  ]);

  React.useEffect(() => {
    if (!active || !focusSessions || !user?.id) return;
    setTab('sessions');
    const timer = window.setTimeout(() => {
      sessionsSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [active, focusSessions, user?.id]);

  const sessionRevokeLoading =
    sessionRevokeConfirm?.mode === 'single'
      ? revokingId === sessionRevokeConfirm.session.id
      : sessionRevokeConfirm?.mode === 'others'
        ? revokingOthers
        : false;

  React.useEffect(() => {
    onSessionRevokeLoadingChange?.(sessionRevokeLoading);
  }, [sessionRevokeLoading, onSessionRevokeLoadingChange]);

  const hasUnsavedRecoveryCodes = Boolean(
    oneTimeRecoveryCodes &&
      oneTimeRecoveryCodes.length > 0 &&
      !copiedRecoveryCodes &&
      !downloadedRecoveryCodes,
  );

  React.useEffect(() => {
    onUnsavedRecoveryCodesChange?.(hasUnsavedRecoveryCodes);
  }, [hasUnsavedRecoveryCodes, onUnsavedRecoveryCodesChange]);

  React.useEffect(() => {
    return () => {
      onUnsavedRecoveryCodesChange?.(false);
    };
  }, [onUnsavedRecoveryCodesChange]);

  const qrSvgData = React.useMemo(() => {
    if (!totpSetup?.otpauthUri) return null;
    try {
      return buildQrSvgPath(totpSetup.otpauthUri);
    } catch {
      return null;
    }
  }, [totpSetup?.otpauthUri]);

  if (!user) return null;

  const isOfficial = Boolean(user.isOfficial);
  const twoFactorEnabled = Boolean(twoFactorStatus?.enabled);
  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  const handleStartTotpSetup = async () => {
    setTwoFactorError(null);
    setOneTimeRecoveryCodes(null);
    setCopiedRecoveryCodes(false);
    setDownloadedRecoveryCodes(false);
    setConfirmingDismissRecoveryCodes(false);
    setStartingTotpSetup(true);
    try {
      const res = await setupTotp();
      setTotpSetup(res);
      setTotpEnableCode('');
      setCopiedSecret(false);
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : '生成验证器密钥失败，请重试',
      );
    } finally {
      setStartingTotpSetup(false);
    }
  };

  const handleCopyTotpSecret = async () => {
    if (!totpSetup?.secret) return;
    try {
      await navigator.clipboard.writeText(totpSetup.secret);
      setCopiedSecret(true);
      onNotify?.('已复制手动配置密钥', 'success');
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      onNotify?.('复制失败，请手动选中密钥复制', 'error');
    }
  };

  const handleEnableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorError(null);
    const trimmed = totpEnableCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setTwoFactorError('请输入验证器显示的 6 位数字动态口令');
      return;
    }
    setEnablingTotp(true);
    try {
      const res = await enableTotp({ code: trimmed });
      setTotpSetup(null);
      setTotpEnableCode('');
      setOneTimeRecoveryCodes(res.recoveryCodes);
      setCopiedRecoveryCodes(false);
      setDownloadedRecoveryCodes(false);
      setConfirmingDismissRecoveryCodes(false);
      setTwoFactorStatus((prev) => ({
        enabled: true,
        enabledAt: res.enabledAt,
        recoveryCodesRemaining: res.recoveryCodesRemaining,
        isOfficial: prev?.isOfficial ?? isOfficial,
        configured: true,
      }));
      onNotify?.('已成功开启双重验证，请务必妥善保存备用恢复码', 'success');
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : '开启双重验证失败，请核对口令',
      );
    } finally {
      setEnablingTotp(false);
    }
  };

  const handleCopyRecoveryCodes = async () => {
    if (!oneTimeRecoveryCodes || oneTimeRecoveryCodes.length === 0) return;
    try {
      await navigator.clipboard.writeText(oneTimeRecoveryCodes.join('\n'));
      setCopiedRecoveryCodes(true);
      setConfirmingDismissRecoveryCodes(false);
      onNotify?.('已复制全部 10 个备用恢复码', 'success');
    } catch {
      onNotify?.('复制失败，请手动复制或下载恢复码文件', 'error');
    }
  };

  const handleDownloadRecoveryCodes = () => {
    if (!oneTimeRecoveryCodes || oneTimeRecoveryCodes.length === 0) return;
    const content = [
      `账号：${user.email}`,
      `生成时间：${new Date().toISOString()}`,
      '说明：每个备用恢复码仅可使用一次，请妥善离线保存，勿泄露给他人。',
      '',
      ...oneTimeRecoveryCodes,
      '',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `recovery-codes-${user.id.slice(0, 8)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloadedRecoveryCodes(true);
    setConfirmingDismissRecoveryCodes(false);
    onNotify?.('已下载备用恢复码文本文件', 'success');
  };

  const handleDismissRecoveryCodes = () => {
    if (hasUnsavedRecoveryCodes) {
      setConfirmingDismissRecoveryCodes(true);
      return;
    }
    setOneTimeRecoveryCodes(null);
    setCopiedRecoveryCodes(false);
    setDownloadedRecoveryCodes(false);
    setConfirmingDismissRecoveryCodes(false);
  };

  const handleConfirmDismissRecoveryCodes = () => {
    setOneTimeRecoveryCodes(null);
    setCopiedRecoveryCodes(false);
    setDownloadedRecoveryCodes(false);
    setConfirmingDismissRecoveryCodes(false);
  };

  const handleRegenerateRecoveryCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorError(null);
    const trimmed = regenCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setTwoFactorError('请输入验证器当前显示的 6 位数字动态口令');
      return;
    }
    setRegeneratingCodes(true);
    try {
      const res = await regenerateRecoveryCodes({ code: trimmed });
      setRegenCode('');
      setOneTimeRecoveryCodes(res.recoveryCodes);
      setCopiedRecoveryCodes(false);
      setDownloadedRecoveryCodes(false);
      setConfirmingDismissRecoveryCodes(false);
      setTwoFactorStatus((prev) =>
        prev
          ? { ...prev, recoveryCodesRemaining: res.recoveryCodesRemaining }
          : prev,
      );
      onNotify?.('已重新生成 10 个备用恢复码，旧恢复码已全部失效', 'success');
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : '重新生成恢复码失败，请重试',
      );
    } finally {
      setRegeneratingCodes(false);
    }
  };

  const handleDisableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorError(null);
    const trimmed = disableCode.trim();
    if (disableMethod === 'totp') {
      if (!/^\d{6}$/.test(trimmed)) {
        setTwoFactorError('请输入验证器当前显示的 6 位数字动态口令');
        return;
      }
    } else if (trimmed.replace(/[\s-]+/g, '').length < 8) {
      setTwoFactorError('请输入有效的 8 位一次性备用恢复码');
      return;
    }

    setDisablingTotp(true);
    try {
      await disableTotp(
        disableMethod === 'totp'
          ? { code: trimmed }
          : { recoveryCode: trimmed },
      );
      setDisableCode('');
      setDisableMethod('totp');
      setOneTimeRecoveryCodes(null);
      setCopiedRecoveryCodes(false);
      setDownloadedRecoveryCodes(false);
      setConfirmingDismissRecoveryCodes(false);
      setTotpSetup(null);
      setTwoFactorStatus((prev) => ({
        enabled: false,
        enabledAt: null,
        recoveryCodesRemaining: 0,
        isOfficial: prev?.isOfficial ?? isOfficial,
        configured: prev?.configured ?? true,
      }));
      onNotify?.('已关闭双重验证并清除原有恢复码', 'info');
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : '关闭双重验证失败，请核对凭据',
      );
    } finally {
      setDisablingTotp(false);
    }
  };

  const handleRevokeSession = async (session: ActiveSessionItem) => {
    if (session.isCurrent) return;
    setRevokingId(session.id);
    setSessionsError(null);
    setSessionRevokeError(null);
    try {
      await revokeSession(session.id);
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
      setSessionRevokeConfirm(null);
      onNotify?.(`已下线设备：${session.deviceLabel}`, 'success');
      notifySecurityNewDeviceAlertsUpdated();
      void loadSessions();
      void loadLoginHistory();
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
      const res = await revokeOtherSessions();
      setSessions((prev) => prev.filter((item) => item.isCurrent));
      setSessionRevokeConfirm(null);
      onNotify?.(
        res.revokedCount > 0
          ? `已下线其他 ${res.revokedCount} 台设备的登录态`
          : '当前没有其他在线设备',
        'success',
      );
      notifySecurityNewDeviceAlertsUpdated();
      void loadSessions();
      void loadLoginHistory();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '操作失败，请重试';
      setSessionRevokeError(msg);
      setSessionsError(msg);
    } finally {
      setRevokingOthers(false);
    }
  };

  const handleToggleLoginAlert = async (nextEnabled: boolean) => {
    setLoginAlertError(null);
    setSavingLoginAlert(true);
    const prevEnabled = loginAlertEnabled;
    setLoginAlertEnabled(nextEnabled);
    try {
      const res = await updateSecurityPreferences({
        loginAlertNewDeviceEmail: nextEnabled,
      });
      setLoginAlertEnabled(res.loginAlertNewDeviceEmail);
      onNotify?.(
        res.loginAlertNewDeviceEmail
          ? '已开启新设备登录邮件提醒'
          : '已关闭新设备登录邮件提醒（仍会保留登录历史审计）',
        'success',
      );
    } catch (err) {
      setLoginAlertEnabled(prevEnabled);
      setLoginAlertError(
        err instanceof ApiError
          ? err.message
          : '保存新设备提醒设置失败，请稍后重试',
      );
    } finally {
      setSavingLoginAlert(false);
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
      const res = await sendChangeEmailCurrentCode();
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
      const res = await sendChangeEmailNewCode({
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

    const trimmedEmailMfa = emailMfaCode.trim();
    if (twoFactorEnabled) {
      if (emailMfaMethod === 'totp' && !/^\d{6}$/.test(trimmedEmailMfa)) {
        setEmailError('当前账号已开启双重验证，请输入 6 位动态口令');
        return;
      }
      if (
        emailMfaMethod === 'recovery_code' &&
        trimmedEmailMfa.replace(/[\s-]+/g, '').length < 8
      ) {
        setEmailError('请输入有效的 8 位一次性备用恢复码');
        return;
      }
    }

    setConfirmingEmail(true);
    try {
      const res = await confirmChangeEmail({
        newEmail: trimmedNewEmail,
        currentCode: trimmedCurrentCode,
        newCode: trimmedNewCode,
        ...(twoFactorEnabled
          ? emailMfaMethod === 'totp'
            ? { totpCode: trimmedEmailMfa }
            : { recoveryCode: trimmedEmailMfa }
          : {}),
      });
      setCurrentEmailCode('');
      setNewEmail('');
      setNewEmailCode('');
      setEmailMfaCode('');
      setCurrentDevCode(null);
      setNewDevCode(null);
      setCurrentCodeHint(null);
      setNewCodeHint(null);
      setEmailSuccess(
        `绑定邮箱已更换为 ${res.user.email}，其他设备的登录态已自动下线。后续请使用新邮箱登录。`,
      );
      onEmailUpdated(res.user, res.revokedOtherSessionsCount);
      void loadSessions();
      void loadLoginHistory();
      if (twoFactorEnabled) {
        void loadTwoFactorStatus();
      }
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
      const res = await deactivateAccount();
      onClose?.();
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
      const res = await sendDeleteAccountCode();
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

    const trimmedDeleteMfa = deleteMfaCode.trim();
    if (twoFactorEnabled) {
      if (deleteMfaMethod === 'totp' && !/^\d{6}$/.test(trimmedDeleteMfa)) {
        setDeleteError('当前账号已开启双重验证，请输入 6 位动态口令');
        return;
      }
      if (
        deleteMfaMethod === 'recovery_code' &&
        trimmedDeleteMfa.replace(/[\s-]+/g, '').length < 8
      ) {
        setDeleteError('请输入有效的 8 位一次性备用恢复码');
        return;
      }
    }

    setDeletingAccount(true);
    try {
      const res = await confirmDeleteAccount({
        code: trimmedCode,
        confirmAcknowledge: true,
        ...(twoFactorEnabled
          ? deleteMfaMethod === 'totp'
            ? { totpCode: trimmedDeleteMfa }
            : { recoveryCode: trimmedDeleteMfa }
          : {}),
      });
      setDeleteCode('');
      setDeleteMfaCode('');
      setDeleteAck(false);
      setDeleteDevCode(null);
      setDeleteCodeHint(null);
      onClose?.();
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
      <Tabs.Root
        value={tab}
        onValueChange={(v) => setTab(v as AccountSecurityTab)}
      >
        <Tabs.List className="grid grid-cols-2 gap-1 rounded-2xl border border-line-subtle bg-surface-muted p-1 sm:grid-cols-4">
          <Tabs.Trigger
            value="sessions"
            data-testid="security-tab-sessions"
            className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
          >
            <Laptop className="h-3.5 w-3.5 shrink-0" />
            <span>活跃设备</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="two-factor"
            data-testid="security-tab-two-factor"
            className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>双重验证</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="email"
            data-testid="security-tab-email"
            className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span>绑定邮箱</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="lifecycle"
            data-testid="security-tab-lifecycle"
            className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:text-ink-primary data-[state=active]:bg-surface data-[state=active]:text-ink-primary data-[state=active]:shadow-sm"
          >
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>停用与注销</span>
          </Tabs.Trigger>
        </Tabs.List>

        {/* Tab 1: Active Sessions */}
        <Tabs.Content value="sessions" className="mt-4 space-y-3">
          <div ref={sessionsSectionRef} className="space-y-3">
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

            {sessionsError && <Banner variant="danger">{sessionsError}</Banner>}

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
                          {formatRelativeTime(session.lastActiveAt)} · 登录于{' '}
                          {formatSessionDate(session.createdAt)}
                        </p>
                      </div>
                    </div>

                    {!session.isCurrent && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="revoke-session-btn"
                        disabled={revokingId === session.id || revokingOthers}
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

            {/* New-device login email alert preference */}
            <div
              data-testid="new-device-alert-card"
              className="rounded-2xl border border-line-subtle bg-surface p-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-ink-primary">
                      新设备登录邮件提醒
                    </p>
                    <p className="text-[11px] leading-relaxed text-ink-muted">
                      当账号在近 90
                      天未登录过的新浏览器或设备上登录时，向当前绑定邮箱发送脱敏安全提醒邮件。关闭后仍继续记录近期登录历史。
                    </p>
                  </div>
                </div>
                <Switch
                  checked={loginAlertEnabled}
                  saving={savingLoginAlert}
                  aria-label="新设备登录邮件提醒"
                  data-testid="new-device-alert-switch"
                  onCheckedChange={(checked) =>
                    void handleToggleLoginAlert(checked)
                  }
                />
              </div>
              {loginAlertError && (
                <div className="mt-2.5">
                  <Banner variant="danger">{loginAlertError}</Banner>
                </div>
              )}
            </div>

            {/* Recent Login History */}
            <div
              data-testid="login-history-section"
              className="space-y-2.5 pt-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-ink-secondary" />
                  <h3 className="text-xs font-semibold text-ink-primary">
                    近期登录历史
                  </h3>
                  <span className="text-[11px] text-ink-muted">
                    （最近 {loginHistory.length} / 30 条，仅存脱敏摘要）
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="refresh-login-history-btn"
                  disabled={loginHistoryLoading}
                  onClick={() => void loadLoginHistory()}
                  className="h-7 px-2.5 text-xs"
                >
                  <RefreshCw
                    className={cn(
                      'h-3.5 w-3.5',
                      loginHistoryLoading && 'animate-spin',
                    )}
                  />
                  刷新历史
                </Button>
              </div>

              {loginHistoryError && (
                <Banner variant="danger">{loginHistoryError}</Banner>
              )}

              {loginHistoryLoading && loginHistory.length === 0 ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-line-subtle bg-surface-muted/50 py-8 text-xs text-ink-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在加载近期登录历史...
                </div>
              ) : loginHistory.length === 0 ? (
                <div className="rounded-2xl border border-line-subtle bg-surface-muted/40 py-6 text-center text-xs text-ink-muted">
                  暂无近期登录历史记录
                </div>
              ) : (
                <div
                  data-testid="login-history-list"
                  className="max-h-72 space-y-2 overflow-y-auto pr-0.5"
                >
                  {loginHistory.map((item) => {
                    const statusMeta = getLoginHistoryStatusMeta(item.status);
                    const canRevoke =
                      item.status === 'active' &&
                      !item.isCurrent &&
                      Boolean(item.sessionId);

                    return (
                      <div
                        key={item.id}
                        data-testid="login-history-item"
                        data-history-status={item.status}
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-2xl border p-3 transition',
                          item.isCurrent
                            ? 'border-info-border bg-accent-soft/30'
                            : 'border-line-subtle bg-surface',
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div
                            className={cn(
                              'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                              item.status === 'active'
                                ? 'bg-surface-muted text-ink-primary'
                                : 'bg-surface-muted/60 text-ink-muted',
                            )}
                          >
                            <DeviceTypeIcon type={item.clientType} />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-ink-primary">
                                {item.deviceLabel}
                              </span>
                              {item.isNewDevice && (
                                <span
                                  data-testid="login-history-new-device-badge"
                                  className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                                >
                                  新设备
                                </span>
                              )}
                              <span
                                data-testid="login-history-status-badge"
                                className={cn(
                                  'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                  statusMeta.className,
                                )}
                              >
                                {statusMeta.label}
                              </span>
                              <LoginHistoryAlertEmailBadge
                                isNewDevice={item.isNewDevice}
                                status={item.alertEmailStatus}
                              />
                            </div>
                            <p className="text-[11px] text-ink-muted">
                              {formatLoginAuthMethod(item.authMethod)} · 登录于{' '}
                              {formatSessionDate(item.createdAt)}
                              {item.endedAt &&
                              (item.status === 'logged_out' ||
                                item.status === 'revoked')
                                ? ` · 结束于 ${formatSessionDate(item.endedAt)}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {canRevoke && item.sessionId && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="login-history-revoke-btn"
                            disabled={
                              revokingId === item.sessionId || revokingOthers
                            }
                            onClick={() => {
                              const matched = sessions.find(
                                (s) => s.id === item.sessionId,
                              );
                              const targetSession: ActiveSessionItem =
                                matched ?? {
                                  id: item.sessionId as string,
                                  deviceLabel: item.deviceLabel,
                                  clientType: item.clientType,
                                  createdAt: item.createdAt,
                                  lastActiveAt: item.createdAt,
                                  expiresAt: item.expiresAt,
                                  isCurrent: false,
                                };
                              setSessionRevokeError(null);
                              setSessionRevokeConfirm({
                                mode: 'single',
                                session: targetSession,
                              });
                            }}
                            className="h-7 shrink-0 border-danger-border px-2.5 text-[11px] text-danger-fg hover:bg-danger-bg"
                          >
                            {revokingId === item.sessionId ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <LogOut className="h-3 w-3" />
                            )}
                            下线
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Tabs.Content>

        {/* Tab 2: Two-Factor Authentication */}
        <Tabs.Content
          value="two-factor"
          data-testid="two-factor-panel"
          className="mt-4 space-y-4"
        >
          {isOfficial ? (
            <Banner variant="warning">
              官方系统账号受安全护栏保护，不支持开启或修改双重验证配置。
            </Banner>
          ) : twoFactorLoading && !twoFactorStatus ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-line-subtle bg-surface-muted/50 py-10 text-xs text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              正在加载双重验证状态...
            </div>
          ) : (
            <>
              {/* Status summary card */}
              <div className="flex flex-col gap-3 rounded-2xl border border-line-subtle bg-surface-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-ink-primary">
                      验证器双重验证（TOTP）
                    </span>
                    <span
                      data-testid="two-factor-status-badge"
                      className={cn(
                        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                        twoFactorEnabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-surface text-ink-muted ring-1 ring-line-subtle',
                      )}
                    >
                      {twoFactorEnabled ? '已开启' : '未开启'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {twoFactorEnabled
                      ? `开启于 ${twoFactorStatus?.enabledAt ? formatSessionDate(twoFactorStatus.enabledAt) : '刚刚'} · 剩余可用备用恢复码：`
                      : '绑定 1Password、Google Authenticator、Aegis 等标准 TOTP 验证器应用，登录及换绑邮箱、永久注销等高敏操作将受双因素保护。'}
                    {twoFactorEnabled && (
                      <strong
                        data-testid="recovery-codes-remaining-count"
                        className="font-mono text-ink-primary"
                      >
                        {twoFactorStatus?.recoveryCodesRemaining ?? 0}
                      </strong>
                    )}
                    {twoFactorEnabled && ' / 10 个'}
                  </p>
                </div>

                {!twoFactorEnabled && !totpSetup && (
                  <Button
                    type="button"
                    size="sm"
                    data-testid="start-totp-setup-btn"
                    disabled={
                      startingTotpSetup || twoFactorStatus?.configured === false
                    }
                    onClick={() => void handleStartTotpSetup()}
                    className="shrink-0"
                  >
                    {startingTotpSetup ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <QrCode className="h-3.5 w-3.5" />
                    )}
                    开启双重验证
                  </Button>
                )}
              </div>

              {twoFactorStatus?.configured === false && !twoFactorEnabled && (
                <Banner
                  variant="warning"
                  data-testid="two-factor-unconfigured-banner"
                >
                  当前站点暂未开放双重验证功能，请联系站点管理员完成配置。
                </Banner>
              )}

              {twoFactorError && (
                <Banner variant="danger" data-testid="two-factor-error">
                  {twoFactorError}
                </Banner>
              )}

              {/* One-time plaintext recovery codes display */}
              {oneTimeRecoveryCodes && oneTimeRecoveryCodes.length > 0 && (
                <div
                  data-testid="recovery-codes-card"
                  className="space-y-3 rounded-2xl border border-warning-border bg-warning-bg/40 p-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-ink-primary">
                      请立即保存你的 10 个一次性备用恢复码
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      恢复码仅在此处明文展示一次，关闭后将不再展示。当手机丢失或验证器无法使用时，可通过任意一个未使用的恢复码登录账号。
                    </p>
                  </div>

                  <div
                    data-testid="recovery-codes-list"
                    className="grid grid-cols-2 gap-2 rounded-xl border border-line-subtle bg-surface p-3 font-mono text-xs font-semibold tracking-wider text-ink-primary"
                  >
                    {oneTimeRecoveryCodes.map((rc) => (
                      <div
                        key={rc}
                        data-testid="recovery-code-item"
                        className="rounded-lg bg-surface-muted/70 px-2.5 py-1.5 text-center select-all"
                      >
                        {rc}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="copy-recovery-codes-btn"
                        onClick={() => void handleCopyRecoveryCodes()}
                        className="h-8 text-xs"
                      >
                        {copiedRecoveryCodes ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedRecoveryCodes ? '已复制' : '复制全部恢复码'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="download-recovery-codes-btn"
                        onClick={handleDownloadRecoveryCodes}
                        className="h-8 text-xs"
                      >
                        {downloadedRecoveryCodes ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        {downloadedRecoveryCodes
                          ? '已下载 .txt 文件'
                          : '下载 .txt 文件'}
                      </Button>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      data-testid="dismiss-recovery-codes-btn"
                      onClick={handleDismissRecoveryCodes}
                      className="h-8 text-xs"
                    >
                      我已妥善保存
                    </Button>
                  </div>

                  {confirmingDismissRecoveryCodes &&
                    hasUnsavedRecoveryCodes && (
                      <div
                        data-testid="recovery-codes-dismiss-confirm"
                        role="alert"
                        className="space-y-2.5 rounded-xl border border-danger-border bg-danger-bg/60 p-3 text-xs text-danger-fg"
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <p className="leading-relaxed">
                            尚未复制或下载恢复码，关闭后将无法再次查看。建议先点击上方按钮备份，或确认已通过其他方式妥善记录。
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="cancel-dismiss-recovery-codes-btn"
                            onClick={() =>
                              setConfirmingDismissRecoveryCodes(false)
                            }
                            className="h-7 text-xs"
                          >
                            返回备份
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            data-testid="confirm-dismiss-recovery-codes-btn"
                            onClick={handleConfirmDismissRecoveryCodes}
                            className="h-7 text-xs"
                          >
                            确认已记录，关闭卡片
                          </Button>
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* Setup wizard when disabled & setup initiated */}
              {!twoFactorEnabled && totpSetup && (
                <form
                  onSubmit={handleEnableTotp}
                  data-testid="totp-setup-form"
                  className="space-y-4 rounded-2xl border border-line-subtle bg-surface p-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-ink-primary">
                      第 1 步：使用验证器扫描二维码或手动输入密钥
                    </h3>
                    <p className="text-xs text-ink-secondary">
                      打开常见的身份验证器应用（如 1Password、Google
                      Authenticator、Aegis）扫描下方二维码。
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                    {qrSvgData && (
                      <div
                        data-testid="totp-qr-code"
                        className="shrink-0 rounded-2xl border border-line-subtle bg-white p-3 shadow-sm"
                      >
                        <svg
                          viewBox={`0 0 ${qrSvgData.viewBoxSize} ${qrSvgData.viewBoxSize}`}
                          className="h-40 w-40"
                          role="img"
                          aria-label="TOTP 验证器绑定二维码"
                        >
                          <rect
                            width={qrSvgData.viewBoxSize}
                            height={qrSvgData.viewBoxSize}
                            fill="#ffffff"
                          />
                          <path d={qrSvgData.path} fill="#111827" />
                        </svg>
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-ink-muted">
                          无法扫码？手动输入配置密钥
                        </p>
                        <div className="flex items-center gap-2 rounded-xl border border-line-subtle bg-surface-muted/60 px-3 py-2">
                          <code
                            data-testid="totp-manual-secret"
                            className="min-w-0 flex-1 break-all font-mono text-xs font-semibold tracking-wider text-ink-primary select-all"
                          >
                            {totpSetup.secret}
                          </code>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            data-testid="copy-totp-secret-btn"
                            onClick={() => void handleCopyTotpSecret()}
                            className="h-7 shrink-0 px-2 text-xs"
                          >
                            {copiedSecret ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedSecret ? '已复制' : '复制'}
                          </Button>
                        </div>
                      </div>
                      <details
                        data-testid="totp-advanced-params"
                        className="rounded-xl border border-line-subtle bg-surface-muted/40 px-3 py-2 text-[11px] text-ink-muted"
                      >
                        <summary className="cursor-pointer select-none font-medium text-ink-secondary hover:text-ink-primary">
                          手动配置高级参数
                        </summary>
                        <p className="mt-1.5 leading-relaxed">
                          账号标识：{totpSetup.accountName} · 算法：SHA1 ·
                          周期：30 秒 · 位数：6 位
                        </p>
                      </details>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-line-subtle pt-3">
                    <label
                      htmlFor="totp-enable-code"
                      className="text-xs font-semibold text-ink-primary"
                    >
                      第 2 步：输入验证器显示的 6 位动态口令完成激活
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        id="totp-enable-code"
                        data-testid="totp-enable-code-input"
                        inputMode="numeric"
                        maxLength={6}
                        value={totpEnableCode}
                        onChange={(e) =>
                          setTotpEnableCode(
                            e.target.value.replace(/\D/g, '').slice(0, 6),
                          )
                        }
                        placeholder="输入 6 位数字动态口令"
                        className="font-mono tracking-[0.25em] sm:flex-1"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={enablingTotp}
                          onClick={() => {
                            setTotpSetup(null);
                            setTotpEnableCode('');
                            setTwoFactorError(null);
                          }}
                          className="h-10 px-3 text-xs"
                        >
                          取消
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          data-testid="totp-enable-submit-btn"
                          disabled={
                            enablingTotp || !/^\d{6}$/.test(totpEnableCode)
                          }
                          className="h-10 shrink-0 px-4 text-xs"
                        >
                          {enablingTotp && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          验证并开启
                        </Button>
                      </div>
                    </div>
                  </div>
                </form>
              )}

              {/* Management actions when 2FA is enabled */}
              {twoFactorEnabled && (
                <div className="space-y-4">
                  {/* Regenerate recovery codes */}
                  <form
                    onSubmit={handleRegenerateRecoveryCodes}
                    data-testid="regenerate-recovery-codes-form"
                    className="space-y-3 rounded-2xl border border-line-subtle p-4"
                  >
                    <div className="space-y-0.5">
                      <h3 className="text-xs font-bold text-ink-primary">
                        重新生成备用恢复码
                      </h3>
                      <p className="text-[11px] leading-relaxed text-ink-muted">
                        怀疑恢复码泄露或剩余数量不足时，输入当前验证器 6
                        位动态口令即可生成 10 个新恢复码，旧恢复码将立即失效。
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        data-testid="regen-recovery-totp-input"
                        inputMode="numeric"
                        maxLength={6}
                        value={regenCode}
                        onChange={(e) =>
                          setRegenCode(
                            e.target.value.replace(/\D/g, '').slice(0, 6),
                          )
                        }
                        placeholder="输入 6 位验证器动态口令"
                        className="font-mono tracking-[0.2em] sm:flex-1"
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        data-testid="regen-recovery-submit-btn"
                        disabled={
                          regeneratingCodes || !/^\d{6}$/.test(regenCode)
                        }
                        className="h-10 shrink-0 px-3.5 text-xs"
                      >
                        {regeneratingCodes ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        重置全部恢复码
                      </Button>
                    </div>
                  </form>

                  {/* Disable 2FA */}
                  <form
                    onSubmit={handleDisableTotp}
                    data-testid="disable-totp-form"
                    className="space-y-3 rounded-2xl border border-danger-border/70 bg-danger-bg/20 p-4"
                  >
                    <div className="space-y-0.5">
                      <h3 className="text-xs font-bold text-danger-fg">
                        关闭双重验证
                      </h3>
                      <p className="text-[11px] leading-relaxed text-ink-secondary">
                        关闭后登录及高敏操作将恢复仅使用邮箱验证码。请通过当前验证器动态口令或一次性备用恢复码确认身份。
                      </p>
                    </div>

                    <div className="inline-flex rounded-xl border border-line-subtle bg-surface-muted p-0.5">
                      <button
                        type="button"
                        data-testid="disable-2fa-mode-totp"
                        onClick={() => {
                          setDisableMethod('totp');
                          setDisableCode('');
                          setTwoFactorError(null);
                        }}
                        className={cn(
                          'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition',
                          disableMethod === 'totp'
                            ? 'bg-surface text-ink-primary shadow-sm'
                            : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        使用动态口令
                      </button>
                      <button
                        type="button"
                        data-testid="disable-2fa-mode-recovery"
                        onClick={() => {
                          setDisableMethod('recovery_code');
                          setDisableCode('');
                          setTwoFactorError(null);
                        }}
                        className={cn(
                          'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition',
                          disableMethod === 'recovery_code'
                            ? 'bg-surface text-ink-primary shadow-sm'
                            : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        使用备用恢复码
                      </button>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      {disableMethod === 'totp' ? (
                        <Input
                          data-testid="disable-totp-code-input"
                          inputMode="numeric"
                          maxLength={6}
                          value={disableCode}
                          onChange={(e) =>
                            setDisableCode(
                              e.target.value.replace(/\D/g, '').slice(0, 6),
                            )
                          }
                          placeholder="输入 6 位验证器动态口令"
                          className="font-mono tracking-[0.2em] sm:flex-1"
                        />
                      ) : (
                        <Input
                          data-testid="disable-totp-recovery-input"
                          maxLength={16}
                          value={disableCode}
                          onChange={(e) =>
                            setDisableCode(
                              e.target.value.toUpperCase().slice(0, 16),
                            )
                          }
                          placeholder="输入 8 位备用恢复码（如 ABCD-EFGH）"
                          className="font-mono tracking-[0.12em] sm:flex-1"
                        />
                      )}
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        data-testid="disable-totp-submit-btn"
                        disabled={
                          disablingTotp ||
                          (disableMethod === 'totp'
                            ? !/^\d{6}$/.test(disableCode)
                            : disableCode.replace(/[\s-]+/g, '').length < 8)
                        }
                        className="h-10 shrink-0 border-danger-border px-3.5 text-xs text-danger-fg hover:bg-danger-bg"
                      >
                        {disablingTotp ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldOff className="h-3.5 w-3.5" />
                        )}
                        关闭双重验证
                      </Button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </Tabs.Content>

        {/* Tab 3: Email Rebinding */}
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
                  <p className="text-[11px] text-ink-muted">{newCodeHint}</p>
                )}
              </div>

              {twoFactorEnabled && (
                <div
                  data-testid="change-email-2fa-section"
                  className="space-y-2.5 rounded-2xl border border-line-subtle p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink-primary">
                      第 3 步：双重验证确认
                    </p>
                    <div className="inline-flex rounded-lg border border-line-subtle bg-surface-muted p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEmailMfaMethod('totp');
                          setEmailMfaCode('');
                        }}
                        className={cn(
                          'rounded-md px-2 py-0.5 text-[11px] font-semibold transition',
                          emailMfaMethod === 'totp'
                            ? 'bg-surface text-ink-primary shadow-sm'
                            : 'text-ink-secondary',
                        )}
                      >
                        动态口令
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailMfaMethod('recovery_code');
                          setEmailMfaCode('');
                        }}
                        className={cn(
                          'rounded-md px-2 py-0.5 text-[11px] font-semibold transition',
                          emailMfaMethod === 'recovery_code'
                            ? 'bg-surface text-ink-primary shadow-sm'
                            : 'text-ink-secondary',
                        )}
                      >
                        备用恢复码
                      </button>
                    </div>
                  </div>
                  {emailMfaMethod === 'totp' ? (
                    <Input
                      data-testid="change-email-totp-input"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailMfaCode}
                      onChange={(e) =>
                        setEmailMfaCode(
                          e.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                      }
                      placeholder="输入验证器 6 位动态口令"
                      className="font-mono tracking-[0.2em]"
                    />
                  ) : (
                    <Input
                      data-testid="change-email-recovery-input"
                      maxLength={16}
                      value={emailMfaCode}
                      onChange={(e) =>
                        setEmailMfaCode(
                          e.target.value.toUpperCase().slice(0, 16),
                        )
                      }
                      placeholder="输入 8 位一次性备用恢复码"
                      className="font-mono tracking-[0.12em]"
                    />
                  )}
                </div>
              )}

              {emailError && (
                <Banner variant="danger" data-testid="change-email-error">
                  {emailError}
                </Banner>
              )}
              {emailSuccess && (
                <Banner variant="success" data-testid="change-email-success">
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
                        onClose?.();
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

                  {twoFactorEnabled && (
                    <div
                      data-testid="delete-account-2fa-section"
                      className="space-y-2 border-t border-danger-border/40 pt-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-primary">
                          双重验证确认
                        </span>
                        <div className="inline-flex rounded-lg border border-line-subtle bg-surface-muted p-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteMfaMethod('totp');
                              setDeleteMfaCode('');
                            }}
                            className={cn(
                              'rounded-md px-2 py-0.5 text-[11px] font-semibold transition',
                              deleteMfaMethod === 'totp'
                                ? 'bg-surface text-ink-primary shadow-sm'
                                : 'text-ink-secondary',
                            )}
                          >
                            动态口令
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteMfaMethod('recovery_code');
                              setDeleteMfaCode('');
                            }}
                            className={cn(
                              'rounded-md px-2 py-0.5 text-[11px] font-semibold transition',
                              deleteMfaMethod === 'recovery_code'
                                ? 'bg-surface text-ink-primary shadow-sm'
                                : 'text-ink-secondary',
                            )}
                          >
                            备用恢复码
                          </button>
                        </div>
                      </div>
                      {deleteMfaMethod === 'totp' ? (
                        <Input
                          data-testid="delete-account-totp-input"
                          inputMode="numeric"
                          maxLength={6}
                          value={deleteMfaCode}
                          onChange={(e) =>
                            setDeleteMfaCode(
                              e.target.value.replace(/\D/g, '').slice(0, 6),
                            )
                          }
                          placeholder="输入验证器 6 位动态口令"
                          className="font-mono tracking-[0.2em]"
                        />
                      ) : (
                        <Input
                          data-testid="delete-account-recovery-input"
                          maxLength={16}
                          value={deleteMfaCode}
                          onChange={(e) =>
                            setDeleteMfaCode(
                              e.target.value.toUpperCase().slice(0, 16),
                            )
                          }
                          placeholder="输入 8 位一次性备用恢复码"
                          className="font-mono tracking-[0.12em]"
                        />
                      )}
                    </div>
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
                  <Banner variant="danger" data-testid="delete-account-error">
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

export function AccountSecurityDialog({
  open,
  user,
  initialTab = 'sessions',
  onOpenChange,
  onEmailUpdated,
  onAccountClosed,
  onOpenDataExport,
  onNotify,
}: AccountSecurityDialogProps) {
  const [sessionRevokeLoading, setSessionRevokeLoading] = React.useState(false);
  const [hasUnsavedRecoveryCodes, setHasUnsavedRecoveryCodes] =
    React.useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setCloseConfirmOpen(false);
      setHasUnsavedRecoveryCodes(false);
    }
  }, [open]);

  if (!user) return null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            if (sessionRevokeLoading) return;
            if (hasUnsavedRecoveryCodes) {
              setCloseConfirmOpen(true);
              return;
            }
          }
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
              管理当前账号的活跃登录设备、双重验证、绑定邮箱，或执行临时停用与永久注销。
            </DialogDescription>
          </DialogHeader>

          <SettingsDialogBody className="mt-4">
            <AccountSecurityPanel
              active={open}
              user={user}
              initialTab={initialTab}
              onEmailUpdated={onEmailUpdated}
              onAccountClosed={onAccountClosed}
              onOpenDataExport={onOpenDataExport}
              onNotify={onNotify}
              onSessionRevokeLoadingChange={setSessionRevokeLoading}
              onUnsavedRecoveryCodesChange={setHasUnsavedRecoveryCodes}
              onClose={() => onOpenChange(false)}
            />
          </SettingsDialogBody>
        </SettingsDialogContent>
      </Dialog>

      <ConfirmDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        testId="recovery-codes-close-confirm-dialog"
        title="尚未备份一次性备用恢复码"
        description="尚未复制或下载恢复码，关闭后将无法再次查看。当手机丢失或验证器不可用时，备用恢复码是找回账号的重要凭据。"
        cancelLabel="返回保存"
        confirmLabel="仍要关闭并放弃查看"
        variant="destructive"
        onConfirm={() => {
          setCloseConfirmOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
