import { KeyRound, Loader2, Mail, Sparkles } from 'lucide-react';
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
import { ApiError, api, type UserProfile } from '@/lib/api';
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
  const codeInputRef = React.useRef<HTMLInputElement>(null);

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

  React.useEffect(() => {
    if (!hasAnyActiveCooldown) return;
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
  }, [hasAnyActiveCooldown]);

  React.useEffect(() => {
    if (!open) {
      setError(null);
    } else if (mode === 'add') {
      const now = Date.now();
      setEmail('');
      setCode('');
      setNickname('');
      setDevCode(null);
      setDeliveryHint(null);
      setSentEmail(null);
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
      const res = await api.sendCode(trimmed);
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
      const res = await api.verifyCode({
        email: trimmedEmail,
        code: trimmedCode,
        nickname: trimmedNickname || undefined,
      });
      setCode('');
      setNickname('');
      setDevCode(null);
      setDeliveryHint(null);
      setSentEmail(null);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-2 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <DialogTitle className="text-xl">{headerCopy.title}</DialogTitle>
          <DialogDescription
            data-testid={
              headerCopy.hasContext ? 'auth-dialog-context-hint' : undefined
            }
          >
            {headerCopy.description}
          </DialogDescription>
        </DialogHeader>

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
                className="rounded-full bg-warning px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-warning/90"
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
      </DialogContent>
    </Dialog>
  );
}
