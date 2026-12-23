import { BarChart3, Check, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import * as React from 'react';
import { ApiError, api, type PollSummary } from '@/lib/api';
import { getPerfHook } from '@/lib/perfHook';
import { cn } from '@/lib/utils';

interface PostPollCardProps {
  postId: string;
  poll: PollSummary;
  isAuthenticated: boolean;
  onRequireAuth?: () => void;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onToast?: (message: string) => void;
  className?: string;
}

function formatPollRemaining(expiresAt: string, expired: boolean): string {
  const diffMs = Date.parse(expiresAt) - Date.now();
  if (expired || !Number.isFinite(diffMs) || diffMs <= 0) {
    return '已结束';
  }
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return totalMinutes <= 1 ? '剩余不到 1 分钟' : `剩余 ${totalMinutes} 分钟`;
  }
  const totalHours = Math.ceil(diffMs / 3600000);
  if (totalHours < 24) {
    return `剩余 ${totalHours} 小时`;
  }
  const totalDays = Math.ceil(diffMs / 86400000);
  return `剩余 ${totalDays} 天`;
}

export const PostPollCard = React.memo(function PostPollCard({
  postId,
  poll: initialPoll,
  isAuthenticated,
  onRequireAuth,
  onPollUpdated,
  onToast,
  className,
}: PostPollCardProps) {
  getPerfHook()?.onPostPollCardRender?.(postId);
  const [poll, setPoll] = React.useState<PollSummary>(initialPoll);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [pendingOptionId, setPendingOptionId] = React.useState<string | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setPoll(initialPoll);
  }, [initialPoll]);

  const isExpired = poll.expired || Date.parse(poll.expiresAt) <= Date.now();
  const showResults = poll.voted || isExpired;
  const ownSet = React.useMemo(
    () => new Set(poll.ownOptionIds),
    [poll.ownOptionIds],
  );

  const maxVotes = React.useMemo(() => {
    let max = 0;
    for (const opt of poll.options) {
      if (opt.votesCount > max) max = opt.votesCount;
    }
    return max;
  }, [poll.options]);

  const totalVotesForPercent = poll.multiple
    ? Math.max(poll.votersCount, poll.votesCount)
    : poll.votesCount;

  const submitVote = React.useCallback(
    async (optionIds: string[]) => {
      if (submitting || showResults || optionIds.length === 0) return;
      if (!isAuthenticated) {
        if (onRequireAuth) {
          onRequireAuth();
        } else {
          onToast?.('请先登录后再参与投票');
        }
        return;
      }

      setError(null);
      setSubmitting(true);
      if (optionIds.length === 1) {
        setPendingOptionId(optionIds[0]);
      }

      try {
        const res = await api.votePostPoll(postId, optionIds);
        setPoll(res.poll);
        setSelectedIds([]);
        onPollUpdated?.(postId, res.poll);
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : '投票失败，请稍后重试';
        setError(msg);
        onToast?.(msg);
      } finally {
        setSubmitting(false);
        setPendingOptionId(null);
      }
    },
    [
      isAuthenticated,
      onPollUpdated,
      onRequireAuth,
      onToast,
      postId,
      showResults,
      submitting,
    ],
  );

  const handleToggleMultiOption = (optionId: string) => {
    if (submitting || showResults) return;
    if (!isAuthenticated) {
      if (onRequireAuth) {
        onRequireAuth();
      } else {
        onToast?.('请先登录后再参与投票');
      }
      return;
    }
    setError(null);
    setSelectedIds((prev) =>
      prev.includes(optionId)
        ? prev.filter((id) => id !== optionId)
        : [...prev, optionId],
    );
  };

  const remainingText = formatPollRemaining(poll.expiresAt, isExpired);

  return (
    <div
      data-poll-card="true"
      data-testid={`post-poll-card-${postId}`}
      className={cn(
        'relative z-[1] rounded-2xl border border-line-subtle bg-surface-subtle/60 p-3 sm:p-3.5',
        className,
      )}
    >
      {showResults ? (
        <section
          className="space-y-2"
          aria-label="投票结果"
          data-testid={`post-poll-results-${postId}`}
        >
          {poll.options.map((opt) => {
            const pct =
              totalVotesForPercent > 0
                ? Math.round((opt.votesCount / totalVotesForPercent) * 100)
                : 0;
            const isLeader = maxVotes > 0 && opt.votesCount === maxVotes;
            const isOwn = ownSet.has(opt.id);

            return (
              <div
                key={opt.id}
                data-testid={`poll-result-option-${opt.position}`}
                className={cn(
                  'relative overflow-hidden rounded-xl border px-3 py-2 text-xs sm:text-[13px]',
                  isOwn
                    ? 'border-accent/50 bg-surface'
                    : 'border-line-subtle/80 bg-surface/80',
                )}
              >
                <div
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${opt.label} ${pct}% (${opt.votesCount} 票)`}
                  style={{ width: `${pct}%` }}
                  className={cn(
                    'pointer-events-none absolute inset-y-0 left-0 transition-all duration-300',
                    isLeader ? 'bg-accent/20' : 'bg-surface-muted/90',
                  )}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {isOwn && (
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={cn(
                        'truncate text-ink-primary',
                        isLeader && 'font-semibold',
                      )}
                    >
                      {opt.label}
                    </span>
                    {isOwn && (
                      <span className="shrink-0 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-text">
                        已选
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                    <span className="text-[11px] text-ink-muted">
                      {opt.votesCount} 票
                    </span>
                    <span
                      className={cn(
                        'min-w-[2.5rem] text-right font-semibold',
                        isLeader ? 'text-accent-text' : 'text-ink-secondary',
                      )}
                    >
                      {pct}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      ) : poll.multiple ? (
        <fieldset
          className="space-y-2 border-0 p-0"
          data-testid={`post-poll-options-${postId}`}
        >
          <legend className="sr-only">多选投票选项</legend>
          {poll.options.map((opt) => {
            const checked = selectedIds.includes(opt.id);
            return (
              <label
                key={opt.id}
                data-testid={`poll-option-${opt.position}`}
                className={cn(
                  'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs sm:text-[13px] transition-colors',
                  submitting && 'cursor-not-allowed opacity-60',
                  checked
                    ? 'border-accent bg-accent-soft/60 font-medium text-ink-primary'
                    : 'border-line-subtle bg-surface text-ink-primary hover:border-accent/50 hover:bg-surface-subtle',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={submitting}
                  onChange={() => handleToggleMultiOption(opt.id)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                    checked
                      ? 'border-accent bg-accent text-accent-foreground'
                      : 'border-line-strong bg-surface',
                  )}
                >
                  {checked && <Check className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{opt.label}</span>
              </label>
            );
          })}

          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              disabled={submitting || selectedIds.length === 0}
              data-testid={`poll-submit-button-${postId}`}
              onClick={(e) => {
                e.stopPropagation();
                void submitVote(selectedIds);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition hover:opacity-95 disabled:pointer-events-none disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? '提交中...'
                  : selectedIds.length > 0
                    ? `投票 (${selectedIds.length})`
                    : '投票'}
              </span>
            </button>
          </div>
        </fieldset>
      ) : (
        <div
          role="radiogroup"
          aria-label="单选投票选项"
          className="space-y-2"
          data-testid={`post-poll-options-${postId}`}
        >
          {poll.options.map((opt) => {
            const isPending = submitting && pendingOptionId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={false}
                disabled={submitting}
                data-testid={`poll-option-${opt.position}`}
                onClick={(e) => {
                  e.stopPropagation();
                  void submitVote([opt.id]);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface px-3 py-2 text-left text-xs font-medium text-ink-primary transition-colors hover:border-accent/60 hover:bg-accent-soft/40 disabled:cursor-not-allowed disabled:opacity-60 sm:text-[13px]"
              >
                <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                {isPending && (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg bg-danger-bg px-2.5 py-1.5 text-[11px] font-medium text-danger-fg"
        >
          {error}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
          <BarChart3 className="h-3 w-3" />
          {poll.multiple ? '多选' : '单选'}
        </span>
        <span>·</span>
        <span className="tabular-nums">{poll.votersCount} 人参与</span>
        {poll.multiple && poll.votesCount > poll.votersCount && (
          <>
            <span>·</span>
            <span className="tabular-nums">共 {poll.votesCount} 票</span>
          </>
        )}
        <span>·</span>
        <span
          className={cn(
            'inline-flex items-center gap-1',
            isExpired && 'font-medium text-ink-secondary',
          )}
        >
          <Clock className="h-3 w-3" />
          {remainingText}
        </span>
      </div>
    </div>
  );
});
