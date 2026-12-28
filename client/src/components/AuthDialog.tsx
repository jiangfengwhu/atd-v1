import {
  ArrowLeft,
  Clock,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import * as React from 'react';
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
import type { UserProfile } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { sendCode, verifyCode, verifyTwoFactor } from '@/lib/authApi';
import {
  type AuthPromptContext,
  resolveAuthDialogCopy,
} from '@/lib/authPrompt';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_COOLDOWN_MS = 60 * 1000;

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return (
    trimmed.length >= 3 && trimmed.length <= 254 && EMAIL_REGEX.test(trimmed)
  );
}

function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export interface AuthDialogProps {
  open: boolean;
  mode?: 'login' | 'add';
  promptContext?: AuthPromptContext | null;
  contextHint?: AuthPromptContext | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (
    user: UserProfile,
    meta?: {
      isNewUser: boolean;
      hasCustomNickname?: boolean;
      reactivated?: boolean;
      usedRecoveryCode?: boolean;
      recoveryCodesRemaining?: number;
    },
  ) => void;
}

export function AuthDialog({
  open,
  mode = 'login',
  promptContext,
  contextHint,
  onOpenChange,
  onSuccess,
}: AuthDialogProps) {
  const headerCopy = resolveAuthDialogCopy(mode, promptContext ?? contextHint);
  const [email, setEmail] = React.useState('');
  const [code, setCode] = React.useState('');
  const [nickname, setNickname] = React.useState('');
  const [cooldownUntilByEmail, setCooldownUntilByEmail] = React.useState<
    Record<string, number>
  >({});
  const [sentEmail, setSentEmail] = React.useState<string | null>(null);
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [sending, setSending] = React.useState(false);
  const [verifying, setVerifying] = React.useState(false);
  const [devCode, setDevCode] = React.useState<string | null>(null);
  const [deliveryHint, setDeliveryHint] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [mfaChallenge, setMfaChallenge] = React.useState<{
    challengeToken: string;
    email: string;
    expiresAtMs: number;
  } | null>(null);
  const [mfaMethod, setMfaMethod] = React.useState<'totp' | 'recovery_code'>(
    'totp',
  );
  const [mfaCode, setMfaCode] = React.useState('');
  const [verifyingMfa, setVerifyingMfa] = React.useState(false);
  const codeInputRef = React.useRef<HTMLInputElement>(null);
  const mfaInputRef = React.useRef<HTMLInputElement>(null);

  const normalizedEmail = normalizeEmail(email);
  const activeCooldownUntil = normalizedEmail
    ? (cooldownUntilByEmail[normalizedEmail] ?? 0)
    : 0;
  const countdown =
    activeCooldownUntil > nowMs
      ? Math.ceil((activeCooldownUntil - nowMs) / 1000)
      : 0;
  const hasAnyActiveCooldown = Object.values(cooldownUntilByEmail).some(
    (until) => until > nowMs,
  );
  const mfaRemainingSec = mfaChallenge
    ? Math.max(0, Math.ceil((mfaChallenge.expiresAtMs - nowMs) / 1000))
    : 0;
  const isMfaExpired = Boolean(mfaChallenge && mfaRemainingSec === 0);
  const isMfaExpiringSoon = Boolean(
    mfaChallenge && mfaRemainingSec > 0 && mfaRemainingSec < 60,
  );
  const hasActiveMfaChallenge = Boolean(mfaChallenge && mfaRemainingSec > 0);
  const hasActiveTimer = hasAnyActiveCooldown || hasActiveMfaChallenge;

  React.useEffect(() => {
    if (!hasActiveTimer) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setCooldownUntilByEmail((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [key, until] of Object.entries(prev)) {
          if (until > now) {
            next[key] = until;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveTimer]);

  React.useEffect(() => {
    if (!open) {
      setError(null);
      setMfaChallenge(null);
      setMfaMethod('totp');
      setMfaCode('');
    } else if (mode === 'add') {
      const now = Date.now();
      setEmail('');
      setCode('');
      setNickname('');
      setDevCode(null);
      setDeliveryHint(null);
      setSentEmail(null);
      setMfaChallenge(null);
      setMfaMethod('totp');
      setMfaCode('');
      setNowMs(now);
      setCooldownUntilByEmail((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [key, until] of Object.entries(prev)) {
          if (until > now) {
            next[key] = until;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setError(null);
    }
  }, [open, mode]);

  React.useEffect(() => {
    if (mfaChallenge) {
      mfaInputRef.current?.focus();
    }
  }, [mfaChallenge]);

  const handleEmailChange = (nextEmail: string) => {
    const prevNormalized = normalizeEmail(email);
    const nextNormalized = normalizeEmail(nextEmail);
    setEmail(nextEmail);
    setNowMs(Date.now());
    if (nextNormalized !== prevNormalized) {
      if (sentEmail && nextNormalized !== sentEmail) {
        setDeliveryHint(null);
        setDevCode(null);
        setError(null);
      } else if (error) {
        setError(null);
      }
    }
  };

  const handleSendCode = async () => {
    setError(null);
    setDeliveryHint(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('请输入邮箱地址');
      return;
    }
    if (!isValidEmail(trimmed)) {
      setError('请输入有效的邮箱地址');
      return;
    }

    const normalized = trimmed.toLowerCase();
    setSending(true);
    try {
      const res = await sendCode(trimmed);
      const now = Date.now();
      setNowMs(now);
      setSentEmail(normalized);
      setCooldownUntilByEmail((prev) => ({
        ...prev,
        [normalized]: now + OTP_COOLDOWN_MS,
      }));
      if (res.deliveryMode === 'dev_fallback' && res.devCode) {
        setDevCode(res.devCode);
        setDeliveryHint('本地开发模式已生成验证码，可直接填入或输入上方数字。');
      } else {
        setDevCode(null);
        setDeliveryHint('验证码已发送至你的邮箱，10 分钟内有效。');
      }
      codeInputRef.current?.focus();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '发送验证码失败，请重试',
      );
    } finally {
      setSending(false);
    }
  };

  const handleEmailKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if (/^\d{6}$/.test(code.trim())) return;
    e.preventDefault();
    if (!sending && countdown <= 0) {
      void handleSendCode();
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    const trimmedCode = code.trim();
    if (!isValidEmail(trimmedEmail) || !/^\d{6}$/.test(trimmedCode)) {
      setError('请输入有效邮箱和 6 位数字验证码');
      return;
    }

    const trimmedNickname = nickname.trim();
    setVerifying(true);
    try {
      const res = await verifyCode({
        email: trimmedEmail,
        code: trimmedCode,
        nickname: trimmedNickname || undefined,
      });
      if ('requiresTwoFactor' in res && res.requiresTwoFactor) {
        const now = Date.now();
        setNowMs(now);
        setCode('');
        setDevCode(null);
        setDeliveryHint(null);
        setError(null);
        setMfaMethod('totp');
        setMfaCode('');
        setMfaChallenge({
          challengeToken: res.challengeToken,
          email: trimmedEmail,
          expiresAtMs: now + res.expiresInSeconds * 1000,
        });
        return;
      }
      setCode('');
      setNickname('');
      setDevCode(null);
      setDeliveryHint(null);
      setSentEmail(null);
      setMfaChallenge(null);
      onSuccess(res.user, {
        isNewUser: Boolean(res.isNewUser),
        hasCustomNickname: trimmedNickname.length > 0,
        reactivated: Boolean(res.reactivated),
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '登录失败，请检查验证码',
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleReturnToEmailStep = () => {
    if (mfaChallenge?.email) {
      setEmail(mfaChallenge.email);
    }
    setMfaChallenge(null);
    setMfaCode('');
    setMfaMethod('totp');
    setError(null);
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge || isMfaExpired) return;
    setError(null);
    const trimmed = mfaCode.trim();
    if (mfaMethod === 'totp') {
      if (!/^\d{6}$/.test(trimmed)) {
        setError('请输入验证器生成的 6 位数字动态口令');
        return;
      }
    } else {
      const cleanRecovery = trimmed.replace(/[\s-]+/g, '');
      if (cleanRecovery.length < 8) {
        setError('请输入有效的 8 位一次性备用恢复码');
        return;
      }
    }

    setVerifyingMfa(true);
    try {
      const res = await verifyTwoFactor({
        challengeToken: mfaChallenge.challengeToken,
        ...(mfaMethod === 'totp'
          ? { code: trimmed }
          : { recoveryCode: trimmed }),
      });
      setMfaChallenge(null);
      setMfaCode('');
      setMfaMethod('totp');
      setSentEmail(null);
      onSuccess(res.user, {
        isNewUser: false,
        reactivated: Boolean(res.reactivated),
        usedRecoveryCode: Boolean(res.usedRecoveryCode),
        recoveryCodesRemaining: res.recoveryCodesRemaining,
      });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '双重验证失败，请核对后重试',
      );
    } finally {
      setVerifyingMfa(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-sm">
            {mfaChallenge ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <Sparkles className="h-5 w-5" />
            )}
          </div>
          <DialogTitle className="text-xl">
            {mfaChallenge ? '双重验证' : headerCopy.title}
          </DialogTitle>
          <DialogDescription
            data-testid={
              !mfaChallenge && headerCopy.hasContext
                ? 'auth-dialog-context-hint'
                : undefined
            }
          >
            {mfaChallenge
              ? `账号 ${mfaChallenge.email} 已开启双重验证，请输入验证器动态口令或一次性备用恢复码完成登录。`
              : headerCopy.description}
          </DialogDescription>
        </DialogHeader>

        {mfaChallenge ? (
          <form
            onSubmit={handleVerifyMfa}
            className="mt-4 space-y-4"
            data-testid="auth-2fa-form"
          >
            <div
              data-testid="auth-2fa-countdown"
              data-urgent={isMfaExpiringSoon ? 'true' : 'false'}
              data-expired={isMfaExpired ? 'true' : 'false'}
              role="status"
              aria-live="polite"
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition ${
                isMfaExpired
                  ? 'border-danger-border bg-danger-bg/60 text-danger-fg'
                  : isMfaExpiringSoon
                    ? 'border-warning-border bg-warning-bg/80 text-warning-fg'
                    : 'border-line-subtle bg-surface-muted/60 text-ink-secondary'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isMfaExpired
                  ? '本次双重验证已超时'
                  : isMfaExpiringSoon
                    ? '验证即将过期，请尽快完成'
                    : '本次验证剩余有效时间'}
              </span>
              <span className="font-mono font-bold tabular-nums">
                {formatCountdownMmSs(mfaRemainingSec)}
              </span>
            </div>

            {isMfaExpired && (
              <Banner
                variant="danger"
                data-testid="auth-2fa-expired-banner"
                className="space-y-2"
              >
                <p>本次双重验证已过期，请重新验证邮箱。</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="auth-2fa-expired-retry-btn"
                  onClick={handleReturnToEmailStep}
                  className="h-8 text-xs"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  重新获取邮箱验证码
                </Button>
              </Banner>
            )}

            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line-subtle bg-surface-muted p-1">
              <button
                type="button"
                data-testid="auth-2fa-mode-totp"
                onClick={() => {
                  setMfaMethod('totp');
                  setMfaCode('');
                  setError(null);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  mfaMethod === 'totp'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                验证器口令
              </button>
              <button
                type="button"
                data-testid="auth-2fa-mode-recovery"
                onClick={() => {
                  setMfaMethod('recovery_code');
                  setMfaCode('');
                  setError(null);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  mfaMethod === 'recovery_code'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                使用备用恢复码
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-2fa-code"
                className="text-xs font-semibold text-ink-secondary"
              >
                {mfaMethod === 'totp' ? '6 位动态口令' : '一次性备用恢复码'}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                {mfaMethod === 'totp' ? (
                  <Input
                    ref={mfaInputRef}
                    id="auth-2fa-code"
                    data-testid="auth-2fa-code-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) =>
                      setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="输入验证器显示的 6 位数字"
                    className="pl-9 font-mono tracking-[0.25em]"
                  />
                ) : (
                  <Input
                    ref={mfaInputRef}
                    id="auth-2fa-code"
                    data-testid="auth-2fa-recovery-input"
                    type="text"
                    autoComplete="off"
                    maxLength={16}
                    value={mfaCode}
                    onChange={(e) =>
                      setMfaCode(e.target.value.toUpperCase().slice(0, 16))
                    }
                    placeholder="例如：ABCD-EFGH"
                    className="pl-9 font-mono tracking-[0.15em]"
                  />
                )}
              </div>
              <p className="text-[11px] text-ink-muted">
                {mfaMethod === 'totp'
                  ? '打开你的验证器应用（如 1Password、Google Authenticator、Aegis）查看当前 6 位口令。'
                  : '每个备用恢复码仅可使用一次，使用后立即失效。'}
              </p>
            </div>

            {error && (
              <Banner variant="danger" data-testid="auth-2fa-error">
                {error}
              </Banner>
            )}

            <div className="space-y-2">
              <Button
                type="submit"
                variant="gradient"
                data-testid="auth-2fa-submit-btn"
                className="h-11 w-full rounded-xl text-sm"
                disabled={verifyingMfa || isMfaExpired}
              >
                {verifyingMfa ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在验证...
                  </>
                ) : (
                  '完成双重验证并登录'
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                data-testid="auth-2fa-back-btn"
                className="h-9 w-full rounded-xl text-xs text-ink-secondary"
                disabled={verifyingMfa}
                onClick={handleReturnToEmailStep}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                返回重新获取邮箱验证码
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="text-xs font-semibold text-ink-secondary"
              >
                邮箱地址
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    onKeyDown={handleEmailKeyDown}
                    placeholder="输入你的邮箱地址"
                    className="pl-9"
                    autoComplete="email"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSendCode}
                  disabled={sending || countdown > 0}
                  className="shrink-0 rounded-xl px-4"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : countdown > 0 ? (
                    `${countdown}s`
                  ) : (
                    '获取验证码'
                  )}
                </Button>
              </div>
            </div>

            {devCode && (
              <div className="flex items-center justify-between rounded-2xl border border-dashed border-warning-border/60 bg-warning-bg/80 px-3.5 py-2.5 text-xs text-warning-fg">
                <div>
                  <span className="font-semibold">本地调试验证码：</span>
                  <code className="rounded bg-surface px-2 py-0.5 font-mono text-sm font-bold text-accent-text">
                    {devCode}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => setCode(devCode)}
                  className="rounded-full bg-warning px-2.5 py-1 text-[11px] font-semibold text-warning-foreground hover:bg-warning/90"
                >
                  一键填入
                </button>
              </div>
            )}

            {deliveryHint && !devCode && (
              <Banner variant="success">{deliveryHint}</Banner>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-code"
                className="text-xs font-semibold text-ink-secondary"
              >
                6 位验证码
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  ref={codeInputRef}
                  id="auth-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="输入 6 位验证码"
                  className="pl-9 font-mono tracking-[0.25em]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-nickname"
                className="text-xs font-semibold text-ink-secondary"
              >
                社区昵称{' '}
                <span className="font-normal text-ink-muted">
                  （首次注册可选）
                </span>
              </label>
              <Input
                id="auth-nickname"
                type="text"
                maxLength={30}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="起个好听的昵称吧"
              />
            </div>

            {error && <Banner variant="danger">{error}</Banner>}

            <Button
              type="submit"
              variant="gradient"
              className="h-11 w-full rounded-xl text-sm"
              disabled={verifying}
            >
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在验证...
                </>
              ) : (
                '验证并登录'
              )}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
