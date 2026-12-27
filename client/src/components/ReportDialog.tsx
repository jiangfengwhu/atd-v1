import { Ban, CheckCircle2, Flag, Loader2, VolumeX } from 'lucide-react';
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
import { Textarea } from '@/components/ui/input';
import type { ReportReasonCategory, ReportTargetType } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { blockUser, muteUser, submitReport } from '@/lib/safetyApi';
import { emitSafetySync } from '@/lib/safetySync';
import { cn } from '@/lib/utils';

const REPORT_REASONS: Array<{ value: ReportReasonCategory; label: string }> = [
  { value: 'spam', label: '垃圾广告或刷屏' },
  { value: 'harassment', label: '骚扰、辱骂或人身攻击' },
  { value: 'hate_speech', label: '仇恨言论或歧视内容' },
  { value: 'misinformation', label: '虚假信息或误导内容' },
  { value: 'inappropriate', label: '色情低俗或违规内容' },
  { value: 'impersonation', label: '冒充他人或异常账号' },
  { value: 'other', label: '其他违规问题' },
];

const TARGET_LABELS: Record<ReportTargetType, string> = {
  post: '动态',
  comment: '评论',
  user: '用户',
  message: '私信',
  moderation_list: '治理名单',
};

export interface ReportTarget {
  targetType: ReportTargetType;
  targetId: string;
  targetAuthorId?: string;
  targetAuthorNickname?: string;
  targetAuthorIsOfficial?: boolean;
  previewText?: string;
}

interface ReportDialogProps {
  open: boolean;
  target: ReportTarget | null;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: (message: string) => void;
  onQuickMuted?: (authorId: string, authorNickname?: string) => void;
  onQuickBlocked?: (authorId: string, authorNickname?: string) => void;
  onViewReports?: () => void;
}

export function ReportDialog({
  open,
  target,
  onOpenChange,
  onSubmitted,
  onQuickMuted,
  onQuickBlocked,
  onViewReports,
}: ReportDialogProps) {
  const [reason, setReason] = React.useState<ReportReasonCategory>('spam');
  const [details, setDetails] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = React.useState<string | null>(null);
  const [actionBusy, setActionBusy] = React.useState<'mute' | 'block' | null>(
    null,
  );
  const [actionDone, setActionDone] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('spam');
      setDetails('');
      setError(null);
      setSubmittedMsg(null);
      setActionBusy(null);
      setActionDone(null);
    }
  }, [open]);

  if (!target) return null;

  const targetLabel = TARGET_LABELS[target.targetType];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await submitReport({
        targetType: target.targetType,
        targetId: target.targetId,
        reasonCategory: reason,
        details: details.trim(),
      });
      setSubmittedMsg(res.message);
      onSubmitted?.(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '提交举报失败，请稍后重试',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickMute = async () => {
    if (!target.targetAuthorId || actionBusy) return;
    setActionBusy('mute');
    setError(null);
    try {
      await muteUser(target.targetAuthorId, { muteNotifications: true });
      emitSafetySync({
        userId: target.targetAuthorId,
        action: 'mute',
        nickname: target.targetAuthorNickname,
        muteNotifications: true,
        expiresAt: null,
      });
      setActionDone(
        `已屏蔽 ${target.targetAuthorNickname || '该用户'}，后续将隐藏其动态与通知`,
      );
      onQuickMuted?.(target.targetAuthorId, target.targetAuthorNickname);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '屏蔽失败');
    } finally {
      setActionBusy(null);
    }
  };

  const handleQuickBlock = async () => {
    if (!target.targetAuthorId || actionBusy) return;
    setActionBusy('block');
    setError(null);
    try {
      await blockUser(target.targetAuthorId);
      emitSafetySync({
        userId: target.targetAuthorId,
        action: 'block',
        nickname: target.targetAuthorNickname,
      });
      setActionDone(
        `已拉黑 ${target.targetAuthorNickname || '该用户'}，已解除双方关注并阻断后续互动`,
      );
      onQuickBlocked?.(target.targetAuthorId, target.targetAuthorNickname);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '拉黑失败');
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="report-dialog" className="max-w-md p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-6">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-danger-bg text-danger-fg">
              {submittedMsg ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Flag className="h-5 w-5" />
              )}
            </div>
            <DialogHeader className="min-w-0 flex-1 space-y-1">
              <DialogTitle>
                {submittedMsg ? '举报已收到' : `举报${targetLabel}`}
              </DialogTitle>
              <DialogDescription className="leading-relaxed">
                {submittedMsg
                  ? submittedMsg
                  : '请选择违规原因，管理员审核时将核查系统自动留存的内容快照。'}
              </DialogDescription>
            </DialogHeader>
          </div>

          {!submittedMsg ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {target.previewText && (
                <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
                  <p className="line-clamp-2 break-words">
                    {target.previewText}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink-secondary">
                  举报原因分类
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {REPORT_REASONS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      data-testid={`report-reason-${item.value}`}
                      onClick={() => setReason(item.value)}
                      className={cn(
                        'flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition',
                        reason === item.value
                          ? 'border-accent bg-accent-soft text-accent-text font-semibold'
                          : 'border-line-subtle bg-surface text-ink-secondary hover:border-line-strong hover:text-ink-primary',
                      )}
                    >
                      <span>{item.label}</span>
                      <span
                        className={cn(
                          'h-3.5 w-3.5 rounded-full border',
                          reason === item.value
                            ? 'border-accent bg-accent'
                            : 'border-line-strong',
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="report-details-input"
                  className="text-xs font-semibold text-ink-secondary"
                >
                  补充说明（可选）
                </label>
                <Textarea
                  id="report-details-input"
                  data-testid="report-details-input"
                  rows={3}
                  maxLength={500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="补充描述具体违规情况，有助于管理员更快判断..."
                  className="text-xs"
                />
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
                  type="submit"
                  variant="destructive"
                  size="sm"
                  data-testid="report-submit-btn"
                  disabled={submitting}
                >
                  {submitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  提交举报
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {target.targetAuthorId && !actionDone && (
                <div className="rounded-xl border border-line-subtle bg-surface-subtle p-3.5 space-y-2.5">
                  <p className="text-xs font-semibold text-ink-primary">
                    想立即减少来自 {target.targetAuthorNickname || '该用户'}{' '}
                    的打扰吗？
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid="report-quick-mute-btn"
                      disabled={actionBusy !== null}
                      onClick={handleQuickMute}
                      className="text-xs"
                    >
                      {actionBusy === 'mute' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      顺手屏蔽对方
                    </Button>
                    {!target.targetAuthorIsOfficial && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        data-testid="report-quick-block-btn"
                        disabled={actionBusy !== null}
                        onClick={handleQuickBlock}
                        className="text-xs"
                      >
                        {actionBusy === 'block' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Ban className="h-3.5 w-3.5" />
                        )}
                        顺手拉黑对方
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {actionDone && <Banner variant="success">{actionDone}</Banner>}
              {error && (
                <Banner variant="danger" role="alert">
                  {error}
                </Banner>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                {onViewReports && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    data-testid="report-view-history-btn"
                    onClick={() => {
                      onOpenChange(false);
                      onViewReports();
                    }}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    查看举报记录
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                >
                  完成
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
