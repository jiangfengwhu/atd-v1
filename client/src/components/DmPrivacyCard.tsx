import { AlertCircle, Check, Loader2, Mail, RefreshCw } from 'lucide-react';
import * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/Switch';
import { ApiError } from '@/lib/apiClient';
import type { DmPolicy, UserProfile } from '@/lib/apiTypes';
import { getDmPrivacy, updateDmPrivacy } from '@/lib/dmApi';
import {
  broadcastDmPrivacyUpdated,
  DM_PRIVACY_OPTIONS,
  DM_READ_RECEIPTS_DESCRIPTION,
  type DmPrivacyState,
  subscribeDmPrivacyUpdated,
} from '@/lib/dmPrivacy';
import { cn } from '@/lib/utils';

export interface DmPrivacyCardProps {
  active: boolean;
  user: UserProfile | null;
  onDmPrivacyUpdated?: (state: DmPrivacyState) => void;
  onPendingChange?: (pending: boolean) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const DM_POLICY_TOAST_LABELS: Record<DmPolicy, string> = {
  everyone: '所有人',
  following: '仅我关注的人',
  none: '不允许任何人',
};

export function DmPrivacyCard({
  active,
  user,
  onDmPrivacyUpdated,
  onPendingChange,
  onNotify,
}: DmPrivacyCardProps) {
  const [dmPolicy, setDmPolicy] = React.useState<DmPolicy>('everyone');
  const [dmReadReceipts, setDmReadReceipts] = React.useState<boolean>(true);
  const [loading, setLoading] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [saveStatus, setSaveStatus] = React.useState<'idle' | 'saved'>('idle');

  const isMountedRef = React.useRef(true);
  const fetchSeqRef = React.useRef(0);
  const currentUserIdRef = React.useRef<string | null>(user?.id ?? null);
  currentUserIdRef.current = user?.id ?? null;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      onPendingChange?.(false);
    };
  }, [onPendingChange]);

  React.useEffect(() => {
    onPendingChange?.(saving);
  }, [saving, onPendingChange]);

  const loadPrivacy = React.useCallback(async () => {
    const requestUserId = currentUserIdRef.current;
    if (!requestUserId) return;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setLoadError(null);
    setSaveError(null);
    try {
      const res = await getDmPrivacy();
      if (
        !isMountedRef.current ||
        seq !== fetchSeqRef.current ||
        currentUserIdRef.current !== requestUserId
      ) {
        return;
      }
      setDmPolicy(res.dmPolicy);
      setDmReadReceipts(res.dmReadReceipts);
      setLoaded(true);
      setLoadError(null);
    } catch (err) {
      if (
        !isMountedRef.current ||
        seq !== fetchSeqRef.current ||
        currentUserIdRef.current !== requestUserId
      ) {
        return;
      }
      setLoadError(
        err instanceof ApiError
          ? err.message
          : '加载私信隐私设置失败，请稍后重试',
      );
    } finally {
      if (
        isMountedRef.current &&
        seq === fetchSeqRef.current &&
        currentUserIdRef.current === requestUserId
      ) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (!active || !user?.id) {
      return;
    }
    setLoaded(false);
    setSaveStatus('idle');
    void loadPrivacy();
  }, [active, user?.id, loadPrivacy]);

  React.useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    return subscribeDmPrivacyUpdated(userId, (detail) => {
      setDmPolicy(detail.dmPolicy);
      setDmReadReceipts(detail.dmReadReceipts);
      setLoaded(true);
      setLoadError(null);
    });
  }, [user?.id]);

  if (!user) return null;

  const handleSelectPolicy = async (nextPolicy: DmPolicy) => {
    if (saving || loading || loadError || nextPolicy === dmPolicy) return;
    const prevPolicy = dmPolicy;
    setDmPolicy(nextPolicy);
    setSaving(true);
    setSaveError(null);
    setSaveStatus('idle');
    try {
      const res = await updateDmPrivacy({ dmPolicy: nextPolicy });
      setDmPolicy(res.dmPolicy);
      setDmReadReceipts(res.dmReadReceipts);
      setSaveStatus('saved');
      broadcastDmPrivacyUpdated({
        userId: user.id,
        dmPolicy: res.dmPolicy,
        dmReadReceipts: res.dmReadReceipts,
      });
      onDmPrivacyUpdated?.({
        dmPolicy: res.dmPolicy,
        dmReadReceipts: res.dmReadReceipts,
      });
      onNotify?.(
        `私信接收权限已设为「${DM_POLICY_TOAST_LABELS[res.dmPolicy]}」`,
        'success',
      );
    } catch (err) {
      setDmPolicy(prevPolicy);
      const msg =
        err instanceof ApiError
          ? err.message
          : '保存私信隐私设置失败，请稍后重试';
      setSaveError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReadReceipts = async (nextChecked: boolean) => {
    if (saving || loading || loadError) return;
    const prevValue = dmReadReceipts;
    setDmReadReceipts(nextChecked);
    setSaving(true);
    setSaveError(null);
    setSaveStatus('idle');
    try {
      const res = await updateDmPrivacy({ dmReadReceipts: nextChecked });
      setDmPolicy(res.dmPolicy);
      setDmReadReceipts(res.dmReadReceipts);
      setSaveStatus('saved');
      broadcastDmPrivacyUpdated({
        userId: user.id,
        dmPolicy: res.dmPolicy,
        dmReadReceipts: res.dmReadReceipts,
      });
      onDmPrivacyUpdated?.({
        dmPolicy: res.dmPolicy,
        dmReadReceipts: res.dmReadReceipts,
      });
      onNotify?.(
        res.dmReadReceipts ? '已开启私信已读回执' : '已关闭私信已读回执',
        'success',
      );
    } catch (err) {
      setDmReadReceipts(prevValue);
      const msg =
        err instanceof ApiError
          ? err.message
          : '保存私信隐私设置失败，请稍后重试';
      setSaveError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="dm-privacy-card"
      className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
            <Mail className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary">私信隐私</h3>
            <p className="text-xs text-ink-muted">
              控制谁可以向你发起私信或分享动态，以及是否向对方发送已读回执，与私信页快捷设置实时同步
            </p>
          </div>
        </div>
        <div
          data-testid="dm-privacy-card-status"
          className="mt-1 flex shrink-0 items-center gap-1 text-[11px] font-medium"
        >
          {saving ? (
            <span className="inline-flex items-center gap-1 text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              保存中...
            </span>
          ) : saveStatus === 'saved' ? (
            <span className="inline-flex items-center gap-1 text-success-fg">
              <Check className="h-3.5 w-3.5" />
              已保存
            </span>
          ) : null}
        </div>
      </div>

      {loading && !loaded ? (
        <div
          data-testid="dm-privacy-card-loading"
          className="flex items-center justify-center gap-2 rounded-xl border border-line-subtle bg-surface-subtle/50 py-6 text-xs text-ink-muted"
        >
          <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
          <span>正在加载私信隐私设置...</span>
        </div>
      ) : loadError ? (
        <Banner
          variant="danger"
          role="alert"
          data-testid="dm-privacy-card-load-error"
          className="flex flex-col items-center gap-2 px-3 py-4 text-center"
        >
          <AlertCircle className="h-4 w-4 text-danger-fg" />
          <p className="text-xs font-medium text-danger-fg">{loadError}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            data-testid="dm-privacy-card-retry"
            onClick={() => void loadPrivacy()}
            className="h-7 gap-1 px-3 text-xs"
          >
            <RefreshCw className="h-3 w-3" />
            重试
          </Button>
        </Banner>
      ) : (
        <>
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-ink-primary">
              谁可以向我发私信
            </span>
            <fieldset
              aria-label="谁可以向我发私信"
              data-testid="settings-dm-privacy-group"
              className="m-0 grid grid-cols-1 gap-1.5 sm:grid-cols-3"
            >
              {DM_PRIVACY_OPTIONS.map((option) => {
                const selected = dmPolicy === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    disabled={saving}
                    data-testid={`settings-dm-privacy-option-${option.value}`}
                    onClick={() => void handleSelectPolicy(option.value)}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50',
                      selected
                        ? option.value === 'none'
                          ? 'border-danger bg-danger-bg/40 text-ink-primary shadow-sm'
                          : 'border-accent bg-accent-soft/50 text-ink-primary shadow-sm'
                        : 'border-line-subtle bg-surface-subtle/40 text-ink-secondary hover:border-line-strong hover:bg-surface-muted/60',
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-primary">
                        {option.label}
                      </span>
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition',
                          selected
                            ? option.value === 'none'
                              ? 'border-danger bg-danger text-danger-foreground'
                              : 'border-accent bg-accent text-accent-foreground'
                            : 'border-line-strong bg-surface',
                        )}
                      >
                        {selected && <Check className="h-2.5 w-2.5" />}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-ink-muted">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </fieldset>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-primary">
                发送已读回执
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                {DM_READ_RECEIPTS_DESCRIPTION}
              </p>
            </div>
            <Switch
              checked={dmReadReceipts}
              disabled={saving}
              saving={saving}
              aria-label="发送已读回执"
              data-testid="settings-dm-read-receipts-switch"
              onCheckedChange={(checked) => {
                void handleToggleReadReceipts(checked);
              }}
            />
          </div>
        </>
      )}

      {saveError && <Banner variant="danger">{saveError}</Banner>}
    </div>
  );
}
