import {
  AlertCircle,
  BarChart3,
  Clock,
  Image as ImageIcon,
  Loader2,
  Quote,
  Send,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import type { ScheduledPostItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import { getPostVisibilityOption } from '@/lib/postVisibility';
import {
  formatScheduledLocalTime,
  getDefaultScheduledDate,
  getLocalTimeZoneLabel,
  getSchedulePresets,
  isoToDateTimeLocalValue,
  toDateTimeLocalValue,
  validateClientScheduledAt,
} from '@/lib/scheduledPosts';
import {
  deleteScheduledPost,
  listScheduledPosts,
  publishScheduledPostNow,
  updateScheduledPost,
} from '@/lib/scheduledPostsApi';
import { cn } from '@/lib/utils';

export interface ScheduledPostsPanelProps {
  active: boolean;
  embedded?: boolean;
  onClose?: () => void;
  onEditItem?: (item: ScheduledPostItem) => void;
  onQueueChanged?: (counts: { pending: number; failed: number }) => void;
  onPublishedNow?: (postId: string) => void;
}

export interface ScheduledPostsDialogProps {
  open: boolean;
  onClose: () => void;
  onEditItem: (item: ScheduledPostItem) => void;
  onQueueChanged: (counts: { pending: number; failed: number }) => void;
  onPublishedNow?: (postId: string) => void;
}

type QueueTab = 'pending' | 'failed';

export function ScheduledPostsPanel({
  active,
  embedded = false,
  onClose,
  onEditItem,
  onQueueChanged,
  onPublishedNow,
}: ScheduledPostsPanelProps) {
  const [activeTab, setActiveTab] = React.useState<QueueTab>('pending');
  const [items, setItems] = React.useState<ScheduledPostItem[]>([]);
  const [counts, setCounts] = React.useState({ pending: 0, failed: 0 });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Inline reschedule state
  const [rescheduleId, setRescheduleId] = React.useState<string | null>(null);
  const [rescheduleValue, setRescheduleValue] = React.useState('');
  const [rescheduleError, setRescheduleError] = React.useState<string | null>(
    null,
  );

  const tzLabel = React.useMemo(() => getLocalTimeZoneLabel(), []);

  const loadQueue = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listScheduledPosts({ status: 'all', limit: 50 });
      setItems(res.scheduledPosts);
      setCounts(res.counts);
      onQueueChanged?.(res.counts);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '加载定时发布队列失败，请重试',
      );
    } finally {
      setLoading(false);
    }
  }, [onQueueChanged]);

  React.useEffect(() => {
    if (!active) {
      setRescheduleId(null);
      setRescheduleError(null);
      return;
    }
    void loadQueue();
  }, [active, loadQueue]);

  const pendingItems = React.useMemo(
    () =>
      items.filter(
        (item) => item.status === 'pending' || item.status === 'publishing',
      ),
    [items],
  );

  const failedItems = React.useMemo(
    () => items.filter((item) => item.status === 'failed'),
    [items],
  );

  const visibleItems = activeTab === 'pending' ? pendingItems : failedItems;

  const openReschedule = (item: ScheduledPostItem) => {
    setRescheduleId(item.id);
    setRescheduleError(null);
    const existingMs = Date.parse(item.scheduledAt);
    const baseDate =
      Number.isFinite(existingMs) && existingMs > Date.now() + 5 * 60 * 1000
        ? new Date(existingMs)
        : getDefaultScheduledDate();
    setRescheduleValue(toDateTimeLocalValue(baseDate));
  };

  const handleSaveReschedule = async (id: string) => {
    const check = validateClientScheduledAt(rescheduleValue);
    if (!check.ok) {
      setRescheduleError(check.error);
      return;
    }
    setBusyId(id);
    setRescheduleError(null);
    try {
      await updateScheduledPost(id, { scheduledAt: check.iso });
      setRescheduleId(null);
      await loadQueue();
    } catch (err) {
      setRescheduleError(
        err instanceof ApiError ? err.message : '改期失败，请稍后重试',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelScheduled = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await deleteScheduledPost(id);
      if (rescheduleId === id) {
        setRescheduleId(null);
      }
      await loadQueue();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '取消预约失败，请稍后重试',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishNow = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await publishScheduledPostNow(id);
      await loadQueue();
      onPublishedNow?.(res.postId);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '立即发布失败，请稍后重试',
      );
      await loadQueue();
    } finally {
      setBusyId(null);
    }
  };

  const presets = getSchedulePresets();

  const queueListContent = (
    <>
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-fg"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>正在加载定时队列...</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <div
          data-testid="scheduled-queue-empty"
          className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-subtle bg-surface py-12 px-4 text-center"
        >
          <Clock className="h-7 w-7 text-ink-muted/60" />
          <p className="text-sm font-medium text-ink-secondary">
            {activeTab === 'pending'
              ? '暂无待发布的定时动态'
              : '暂无发布失败的定时动态'}
          </p>
          <p className="text-xs text-ink-muted">
            {activeTab === 'pending'
              ? '在发帖器底部开启「定时发布」即可提前排期上线'
              : '所有到期动态均已顺利发布'}
          </p>
        </div>
      ) : (
        visibleItems.map((item) => {
          const isBusy = busyId === item.id;
          const isFailed = item.status === 'failed';
          const isPublishing = item.status === 'publishing';
          const isRescheduling = rescheduleId === item.id;
          const visibilityOption = getPostVisibilityOption(item.visibility);

          return (
            <div
              key={item.id}
              data-testid="scheduled-post-card"
              data-scheduled-id={item.id}
              data-scheduled-status={item.status}
              className={cn(
                'rounded-xl border p-4 transition-colors',
                isFailed
                  ? 'border-danger-border bg-danger-bg/40'
                  : 'border-line-subtle bg-surface hover:border-line-strong',
              )}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    {isFailed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger-fg tabular-nums">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {formatScheduledLocalTime(item.scheduledAt, {
                            includeLocalSuffix: false,
                          })}{' '}
                          · 发布失败
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-text tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {formatScheduledLocalTime(item.scheduledAt)}
                        </span>
                      </span>
                    )}
                    {!isFailed && (
                      <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                        {visibilityOption.badgeLabel}
                      </span>
                    )}
                    {isPublishing && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-text">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        发布中
                      </span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-ink-primary line-clamp-2 mb-2 whitespace-pre-wrap break-words">
                    {item.content}
                  </p>

                  {isFailed && item.errorMessage && (
                    <p
                      data-testid="scheduled-post-error"
                      className="text-xs font-medium text-danger-fg mb-2"
                    >
                      {item.errorMessage}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.images.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
                        <ImageIcon className="h-3 w-3" />
                        {item.images.length} 张图片
                      </span>
                    )}
                    {item.contentWarning && (
                      <span className="inline-flex items-center rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                        CW
                      </span>
                    )}
                    {item.poll && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-text tabular-nums">
                        <BarChart3 className="h-3 w-3" />
                        投票 · {item.poll.options.length} 个选项
                      </span>
                    )}
                    {item.quotedPostId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                        <Quote className="h-3 w-3" />
                        引用动态
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-0.5">
                  {isFailed ? (
                    onEditItem ? (
                      <button
                        type="button"
                        data-testid="scheduled-reedit-btn"
                        disabled={isBusy}
                        onClick={() => {
                          onEditItem(item);
                          onClose?.();
                        }}
                        className="rounded-lg border border-danger-border bg-surface px-3 py-1.5 text-xs font-medium text-danger-fg transition hover:bg-danger-bg disabled:opacity-50"
                      >
                        重新编辑
                      </button>
                    ) : null
                  ) : (
                    <>
                      {onEditItem && (
                        <button
                          type="button"
                          data-testid="scheduled-edit-btn"
                          disabled={isBusy || isPublishing}
                          onClick={() => {
                            onEditItem(item);
                            onClose?.();
                          }}
                          className="rounded-lg border border-line-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle disabled:opacity-50"
                        >
                          编辑
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="scheduled-reschedule-btn"
                        disabled={isBusy || isPublishing}
                        onClick={() =>
                          isRescheduling
                            ? setRescheduleId(null)
                            : openReschedule(item)
                        }
                        className="rounded-lg border border-line-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-subtle disabled:opacity-50"
                      >
                        改期
                      </button>
                      <button
                        type="button"
                        data-testid="scheduled-publish-now-btn"
                        disabled={isBusy || isPublishing}
                        onClick={() => void handlePublishNow(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-line-subtle bg-surface px-2.5 py-1.5 text-xs font-medium text-accent-text transition hover:bg-accent-soft disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" />
                        立即发布
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    data-testid="scheduled-cancel-btn"
                    disabled={isBusy || isPublishing}
                    onClick={() => void handleCancelScheduled(item.id)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-50"
                  >
                    {isBusy ? '处理中...' : '取消预约'}
                  </button>
                </div>
              </div>

              {/* Inline Reschedule Editor */}
              {isRescheduling && (
                <div
                  data-testid="scheduled-reschedule-panel"
                  className="mt-3 pt-3 border-t border-line-subtle space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                    <span>选择新的发布时间（本地时区：{tzLabel}）</span>
                    <span className="tabular-nums">
                      原时间：
                      {isoToDateTimeLocalValue(item.scheduledAt).replace(
                        'T',
                        ' ',
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {presets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setRescheduleValue(
                            toDateTimeLocalValue(preset.getDate()),
                          );
                          setRescheduleError(null);
                        }}
                        className="rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/50 hover:text-accent-text"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="datetime-local"
                      aria-label="新的定时发布时间"
                      data-testid="scheduled-reschedule-input"
                      value={rescheduleValue}
                      onChange={(e) => {
                        setRescheduleValue(e.target.value);
                        setRescheduleError(null);
                      }}
                      className="rounded-lg border border-line-subtle bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                    />
                    <Button
                      type="button"
                      size="sm"
                      data-testid="scheduled-reschedule-save-btn"
                      disabled={isBusy}
                      onClick={() => void handleSaveReschedule(item.id)}
                      className="h-8 px-3 text-xs"
                    >
                      {isBusy ? '保存中...' : '确认改期'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => {
                        setRescheduleId(null);
                        setRescheduleError(null);
                      }}
                      className="h-8 px-2.5 text-xs"
                    >
                      取消
                    </Button>
                  </div>
                  {rescheduleError && (
                    <p className="text-xs text-danger-fg">{rescheduleError}</p>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </>
  );

  return (
    <>
      {/* Compact Tabs */}
      <div
        role="tablist"
        aria-label="定时队列分类"
        className={cn(
          'flex shrink-0 items-center gap-6 border-b border-line-subtle',
          !embedded && 'mt-3',
        )}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pending'}
          data-testid="scheduled-tab-pending"
          onClick={() => setActiveTab('pending')}
          className={cn(
            'py-2.5 text-sm font-medium transition-colors tabular-nums border-b-2 -mb-px',
            activeTab === 'pending'
              ? 'border-accent text-accent-text font-semibold'
              : 'border-transparent text-ink-muted hover:text-ink-primary',
          )}
        >
          待发布 ({counts.pending})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'failed'}
          data-testid="scheduled-tab-failed"
          onClick={() => setActiveTab('failed')}
          className={cn(
            'py-2.5 text-sm font-medium transition-colors tabular-nums border-b-2 -mb-px',
            activeTab === 'failed'
              ? 'border-danger-fg text-danger-fg font-semibold'
              : 'border-transparent text-ink-muted hover:text-ink-primary',
          )}
        >
          发布失败 ({counts.failed})
        </button>
      </div>

      {/* Queue Cards List */}
      {embedded ? (
        <div className="mt-3 flex flex-col gap-3.5 rounded-2xl bg-surface-subtle/50 p-3.5 sm:p-4">
          {queueListContent}
        </div>
      ) : (
        <SettingsDialogBody className="mt-3 flex flex-col gap-3.5 rounded-2xl bg-surface-subtle/50 p-3.5 sm:p-4">
          {queueListContent}
        </SettingsDialogBody>
      )}

      {/* Footer */}
      <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
        <span className="text-xs text-ink-muted tabular-nums">
          系统每 5 分钟自动检查并发布到期动态
        </span>
        {onClose && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 px-4 text-xs"
          >
            关闭
          </Button>
        )}
      </div>
    </>
  );
}

export function ScheduledPostsDialog({
  open,
  onClose,
  onEditItem,
  onQueueChanged,
  onPublishedNow,
}: ScheduledPostsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <SettingsDialogContent
        data-testid="scheduled-posts-dialog"
        className="sm:max-w-[640px]"
      >
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="text-xl font-semibold text-ink-primary">
            定时发布队列
          </DialogTitle>
          <DialogDescription>
            查看和管理待发布与发布失败的定时动态，支持编辑内容、调整排期或立即发布。
          </DialogDescription>
        </DialogHeader>

        <ScheduledPostsPanel
          active={open}
          onClose={onClose}
          onEditItem={onEditItem}
          onQueueChanged={onQueueChanged}
          onPublishedNow={onPublishedNow}
        />
      </SettingsDialogContent>
    </Dialog>
  );
}
