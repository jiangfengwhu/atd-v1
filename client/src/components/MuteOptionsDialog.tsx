import { Loader2, VolumeX } from 'lucide-react';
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
import { ApiError, api } from '@/lib/api';
import { emitSafetySync } from '@/lib/safetySync';

export const MUTE_DURATION_OPTIONS: Array<{
  label: string;
  shortLabel: string;
  hours: number | null;
}> = [
  { label: '永久屏蔽（直到手动解除）', shortLabel: '永久', hours: null },
  { label: '24 小时', shortLabel: '24 小时', hours: 24 },
  { label: '7 天', shortLabel: '7 天', hours: 24 * 7 },
  { label: '30 天', shortLabel: '30 天', hours: 24 * 30 },
];

const DURATION_OPTIONS = MUTE_DURATION_OPTIONS;

export interface MuteTarget {
  userId: string;
  nickname: string;
}

interface MuteOptionsDialogProps {
  open: boolean;
  target: MuteTarget | null;
  onOpenChange: (open: boolean) => void;
  onMuted: (result: {
    userId: string;
    nickname: string;
    muteNotifications: boolean;
    expiresAt: string | null;
  }) => void;
}

export function MuteOptionsDialog({
  open,
  target,
  onOpenChange,
  onMuted,
}: MuteOptionsDialogProps) {
  const [muteNotifications, setMuteNotifications] = React.useState(true);
  const [durationHours, setDurationHours] = React.useState<number | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setMuteNotifications(true);
      setDurationHours(null);
      setError(null);
    }
  }, [open]);

  if (!target) return null;

  const handleConfirm = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.muteUser(target.userId, {
        muteNotifications,
        durationHours,
      });
      emitSafetySync({
        userId: target.userId,
        action: 'mute',
        nickname: target.nickname,
        muteNotifications: res.muteNotifications,
        expiresAt: res.expiresAt,
      });
      onMuted({
        userId: target.userId,
        nickname: target.nickname,
        muteNotifications: res.muteNotifications,
        expiresAt: res.expiresAt,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '屏蔽失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="mute-options-dialog" className="max-w-md p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-6">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-warning-bg text-warning-fg">
              <VolumeX className="h-5 w-5" />
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1">
              <DialogTitle>屏蔽 {target.nickname}</DialogTitle>
              <DialogDescription className="leading-relaxed">
                屏蔽不会通知对方，也不会解除关注关系。首页动态流与评论区将隐藏对方内容。
              </DialogDescription>
            </DialogHeader>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5 text-xs">
            <div>
              <p className="font-semibold text-ink-primary">
                同时静音来自该用户的通知
              </p>
              <p className="text-[11px] text-ink-muted">
                隐藏对方触发的点赞、评论、关注与 @提及提醒
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="mute-notifications-checkbox"
              checked={muteNotifications}
              onChange={(e) => setMuteNotifications(e.target.checked)}
              className="h-4 w-4 rounded border-line-strong accent-accent"
            />
          </label>

          <div className="space-y-1.5">
            <label
              htmlFor="mute-duration-select"
              className="text-xs font-semibold text-ink-secondary"
            >
              屏蔽有效期
            </label>
            <select
              id="mute-duration-select"
              data-testid="mute-duration-select"
              value={
                durationHours === null ? 'permanent' : String(durationHours)
              }
              onChange={(e) =>
                setDurationHours(
                  e.target.value === 'permanent'
                    ? null
                    : Number(e.target.value),
                )
              }
              className="h-9 w-full rounded-xl border border-line-strong bg-surface px-3 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              {DURATION_OPTIONS.map((opt) => (
                <option
                  key={opt.hours ?? 'permanent'}
                  value={opt.hours === null ? 'permanent' : String(opt.hours)}
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <Banner variant="danger" role="alert">
              {error}
            </Banner>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="mute-confirm-btn"
              disabled={submitting}
              onClick={handleConfirm}
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              确认屏蔽
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
