import { CheckCircle2, ChevronRight, Loader2, ShieldAlert } from 'lucide-react';
import * as React from 'react';
import type {
  LoginAuthMethod,
  UnacknowledgedNewDeviceAlert,
} from '@/lib/apiTypes';
import { cn } from '@/lib/utils';

export const SECURITY_NEW_DEVICE_ALERTS_UPDATED_EVENT =
  'atd:security-new-device-alerts-updated';

export function notifySecurityNewDeviceAlertsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(SECURITY_NEW_DEVICE_ALERTS_UPDATED_EVENT),
    );
  }
}

export interface NewDeviceSecurityBannerProps {
  alerts: readonly UnacknowledgedNewDeviceAlert[];
  acknowledging?: boolean;
  onInspect: () => void;
  onAcknowledge: () => void;
  className?: string;
}

function formatAlertAuthMethod(method: LoginAuthMethod): string {
  switch (method) {
    case 'totp':
      return '双重验证 TOTP';
    case 'recovery_code':
      return '备用恢复码';
    default:
      return '邮箱验证码';
  }
}

function formatAlertTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '刚刚';
  try {
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function NewDeviceSecurityBanner({
  alerts,
  acknowledging = false,
  onInspect,
  onAcknowledge,
  className,
}: NewDeviceSecurityBannerProps) {
  if (alerts.length === 0) {
    return null;
  }

  const latest = alerts[0];
  if (!latest) {
    return null;
  }

  const extraCount = alerts.length - 1;
  const authLabel = formatAlertAuthMethod(latest.authMethod);
  const formattedTime = formatAlertTime(latest.createdAt);

  return (
    <section
      role="alert"
      aria-label="新设备登录安全提醒"
      data-testid="new-device-security-banner"
      data-alert-id={latest.id}
      data-alert-count={alerts.length}
      className={cn(
        'mb-3 rounded-2xl border border-warning-border/75 bg-warning-bg/85 px-4 py-3 text-warning-fg shadow-card transition-colors',
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-warning-fg/10 text-warning-fg">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-fg/10 px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ring-warning-border/50">
                新设备登录提醒
              </span>
              {extraCount > 0 && (
                <span
                  data-testid="new-device-banner-count"
                  className="text-[11px] font-semibold opacity-90"
                >
                  共 {alerts.length} 次待确认
                </span>
              )}
            </div>
            <p
              data-testid="new-device-banner-summary"
              className="break-words text-[13px] font-medium leading-relaxed"
            >
              检测到新设备「{latest.deviceLabel}」于 {formattedTime} 通过
              {authLabel}登录。如非本人操作，请立即核查并下线异常设备。
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <button
            type="button"
            data-testid="new-device-banner-inspect-btn"
            onClick={onInspect}
            className="inline-flex items-center gap-1 rounded-xl bg-ink-primary px-3 py-1.5 text-xs font-semibold text-surface transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            前往核查
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="new-device-banner-ack-btn"
            disabled={acknowledging}
            onClick={onAcknowledge}
            className="inline-flex items-center gap-1 rounded-xl border border-warning-border/70 bg-surface/80 px-3 py-1.5 text-xs font-semibold text-ink-primary transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {acknowledging ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            确认是本人
          </button>
        </div>
      </div>
    </section>
  );
}
