import {
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import * as React from 'react';
import type { PollSummary } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  AUTH_PROMPT_CONTEXTS,
  type RequireAuthHandler,
} from '@/lib/authPrompt';
import { getPost, votePostPoll } from '@/lib/feedApi';
import { getPerfHook } from '@/lib/perfHook';
import {
  formatPollRemaining,
  isPollExpired,
  schedulePollRefresh,
} from '@/lib/pollTimer';
import { cn } from '@/lib/utils';

interface PostPollCardProps {
  postId: string;
  poll: PollSummary;
  isAuthenticated: boolean;
  onRequireAuth?: RequireAuthHandler;
  onPollUpdated?: (postId: string, poll: PollSummary) => void;
  onToast?: (message: string) => void;
  className?: string;
}

export function selectPollOptionId(
  prev: readonly string[],
  optionId: string,
): string[] {
  return prev.includes(optionId) ? [...prev] : [...prev, optionId];
}

export function requestPollAuthContinuation(options: {
  mode: 'single-vote' | 'multi-select' | 'multi-submit';
  onRequireAuth?: RequireAuthHandler;
  onToast?: (message: string) => void;
  onContinue: () => void;
}): void {
  const { mode, onRequireAuth, onToast, onContinue } = options;
  if (!onRequireAuth) {
    onToast?.('请先登录后再参与投票');
    return;
  }
  const context =
    mode === 'multi-select'
      ? AUTH_PROMPT_CONTEXTS.pollSelectMultiple
      : mode === 'multi-submit'
        ? AUTH_PROMPT_CONTEXTS.pollSubmitMultiple
        : AUTH_PROMPT_CONTEXTS.pollVoteSingle;
  onRequireAuth(onContinue, context);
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
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());
  const prevInitialPollRef = React.useRef<PollSummary>(initialPoll);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [pendingOptionId, setPendingOptionId] = React.useState<string | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);
  const [refreshingResults, setRefreshingResults] = React.useState(false);
  const autoRefreshedPollIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (prevInitialPollRef.current !== initialPoll) {
      prevInitialPollRef.current = initialPoll;
      setPoll(initialPoll);
      setNowMs(Date.now());
    }
  }, [initialPoll]);

  const isExpired = isPollExpired(poll.expiresAt, poll.expired, nowMs);
  const isLocked = poll.voted || isExpired;
  const hasAllOptionCounts = React.useMemo(
    () =>
      poll.options.every(
        (opt) =>
          typeof opt.votesCount === 'number' && Number.isFinite(opt.votesCount),
      ),
    [poll.options],
  );
  const canShowTotals = (!poll.hideTotals || isExpired) && hasAllOptionCounts;
  const submittingRef = React.useRef(submitting);
  submittingRef.current = submitting;
  const isLockedRef = React.useRef(isLocked);
  isLockedRef.current = isLocked;
  const onPollUpdatedRef = React.useRef(onPollUpdated);
  onPollUpdatedRef.current = onPollUpdated;
  const onToastRef = React.useRef(onToast);
  onToastRef.current = onToast;

  React.useEffect(() => {
    return schedulePollRefresh({
      expiresAt: poll.expiresAt,
      expired: poll.expired,
      nowMs,
      onTick: setNowMs,
    });
  }, [poll.expiresAt, poll.expired, nowMs]);

  const refreshExpiredPollResults = React.useCallback(
    async (notifyOnError: boolean) => {
      setRefreshingResults(true);
      try {
        const res = await getPost(postId, { commentLimit: 0 });
        if (res.post?.poll) {
          setPoll(res.post.poll);
          setNowMs(Date.now());
          onPollUpdatedRef.current?.(postId, res.post.poll);
        }
      } catch (err) {
        if (notifyOnError) {
          const msg =
            err instanceof ApiError
              ? err.message
              : '获取最终票数失败，请稍后重试';
          onToastRef.current?.(msg);
        }
      } finally {
        setRefreshingResults(false);
      }
    },
    [postId],
  );

  React.useEffect(() => {
    if (!isExpired || hasAllOptionCounts) return;
    if (autoRefreshedPollIdRef.current === poll.id) return;
    autoRefreshedPollIdRef.current = poll.id;
    void refreshExpiredPollResults(false);
  }, [isExpired, hasAllOptionCounts, poll.id, refreshExpiredPollResults]);

  React.useEffect(() => {
    if (isExpired) {
      setSelectedIds((prev) => (prev.length > 0 ? [] : prev));
    }
  }, [isExpired]);
  const ownSet = React.useMemo(
    () => new Set(poll.ownOptionIds),
    [poll.ownOptionIds],
  );

  const maxVotes = React.useMemo(() => {
    let max = 0;
    for (const opt of poll.options) {
      if (
        typeof opt.votesCount === 'number' &&
        Number.isFinite(opt.votesCount) &&
        opt.votesCount > max
      ) {
        max = opt.votesCount;
      }
    }
    return max;
  }, [poll.options]);

  const totalVotesForPercent = poll.multiple
    ? Math.max(poll.votersCount, poll.votesCount)
    : poll.votesCount;

  const executeVote = React.useCallback(
    async (optionIds: string[]) => {
      if (
        submittingRef.current ||
        isLockedRef.current ||
        optionIds.length === 0
      ) {
        return;
      }

      setError(null);
      setSubmitting(true);
      submittingRef.current = true;
      if (optionIds.length === 1) {
        setPendingOptionId(optionIds[0]);
      }

      try {
        const res = await votePostPoll(postId, optionIds);
        setPoll(res.poll);
        setSelectedIds([]);
        onPollUpdatedRef.current?.(postId, res.poll);
      } catch (err) {
        const msg =
          err instanceof ApiError ? err.message : '投票失败，请稍后重试';
        setError(msg);
        onToastRef.current?.(msg);
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        setPendingOptionId(null);
      }
    },
    [postId],
  );

  const submitVote = React.useCallback(
    async (optionIds: string[]) => {
      if (submitting || isLocked || optionIds.length === 0) return;
      if (!isAuthenticated) {
        const snapshotOptionIds = [...optionIds];
        requestPollAuthContinuation({
          mode: poll.multiple ? 'multi-submit' : 'single-vote',
          onRequireAuth,
          onToast,
          onContinue: () => {
            void executeVote(snapshotOptionIds);
          },
        });
        return;
      }

      await executeVote(optionIds);
    },
    [
      executeVote,
      isAuthenticated,
      isLocked,
      onRequireAuth,
      onToast,
      poll.multiple,
      submitting,
    ],
  );

  const handleToggleMultiOption = (optionId: string) => {
    if (submitting || isLocked) return;
    if (!isAuthenticated) {
      requestPollAuthContinuation({
        mode: 'multi-select',
        onRequireAuth,
        onToast,
        onContinue: () => {
          setError(null);
          setSelectedIds((prev) => selectPollOptionId(prev, optionId));
        },
      });
      return;
    }
    setError(null);
    setSelectedIds((prev) =>
      prev.includes(optionId)
        ? prev.filter((id) => id !== optionId)
        : [...prev, optionId],
    );
  };

  const remainingText = formatPollRemaining(poll.expiresAt, isExpired, nowMs);

  return (
    <div
      data-poll-card="true"
      data-testid={`post-poll-card-${postId}`}
      className={cn(
        'relative z-[1] rounded-2xl border border-line-subtle bg-surface-subtle/60 p-3 sm:p-3.5',
        className,
      )}
    >
      {isLocked ? (
        <section
          className="space-y-2"
          aria-label={canShowTotals ? '投票结果' : '已提交的投票'}
          data-testid={`post-poll-results-${postId}`}
        >
          {poll.options.map((opt) => {
            const optionVotes =
              typeof opt.votesCount === 'number' &&
              Number.isFinite(opt.votesCount)
                ? opt.votesCount
                : 0;
            const pct =
              canShowTotals && totalVotesForPercent > 0
                ? Math.round((optionVotes / totalVotesForPercent) * 100)
                : 0;
            const isLeader =
              canShowTotals && maxVotes > 0 && optionVotes === maxVotes;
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
                {canShowTotals && (
                  <div
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${opt.label} ${pct}% (${optionVotes} 票)`}
                    style={{ width: `${pct}%` }}
                    className={cn(
                      'pointer-events-none absolute inset-y-0 left-0 transition-all duration-300',
                      isLeader ? 'bg-accent/20' : 'bg-surface-muted/90',
                    )}
                  />
                )}
                <div className="relative flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-1.5">
                    {isOwn && (
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1 leading-snug">
                      <span
                        title={opt.label}
                        className={cn(
                          'break-words text-ink-primary',
                          isLeader && 'font-semibold',
                        )}
                      >
                        {opt.label}
                      </span>
                      {isOwn && (
                        <span className="ml-1.5 inline-flex shrink-0 items-center rounded-full bg-accent-soft px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-accent-text">
                          已选
                        </span>
                      )}
                    </div>
                  </div>
                  {canShowTotals && (
                    <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap pt-0.5 tabular-nums">
                      <span className="text-[11px] leading-none text-ink-muted">
                        {optionVotes} 票
                      </span>
                      <span
                        className={cn(
                          'min-w-[2.5rem] text-right font-semibold leading-none',
                          isLeader ? 'text-accent-text' : 'text-ink-secondary',
                        )}
                      >
                        {pct}%
                      </span>
                    </div>
                  )}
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
                  'flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-1 focus-within:ring-offset-surface sm:text-[13px]',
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
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                    checked
                      ? 'border-accent bg-accent text-accent-foreground'
                      : 'border-line-strong bg-surface',
                  )}
                >
                  {checked && <Check className="h-3 w-3" />}
                </span>
                <span
                  title={opt.label}
                  className="min-w-0 flex-1 break-words leading-snug"
                >
                  {opt.label}
                </span>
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
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:opacity-50"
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
        <fieldset
          className="space-y-2 border-0 p-0"
          data-testid={`post-poll-options-${postId}`}
        >
          <legend className="sr-only">单选投票选项</legend>
          {poll.options.map((opt) => {
            const isPending = submitting && pendingOptionId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-busy={isPending}
                disabled={submitting}
                data-testid={`poll-option-${opt.position}`}
                onClick={(e) => {
                  e.stopPropagation();
                  void submitVote([opt.id]);
                }}
                className="flex w-full items-start justify-between gap-2 rounded-xl border border-line-subtle bg-surface px-3 py-2 text-left text-xs font-medium text-ink-primary transition-colors hover:border-accent/60 hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60 sm:text-[13px]"
              >
                <span
                  title={opt.label}
                  className="min-w-0 flex-1 break-words leading-snug"
                >
                  {opt.label}
                </span>
                {isPending && (
                  <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                )}
              </button>
            );
          })}
        </fieldset>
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
        {Boolean(poll.hideTotals) && !canShowTotals && !isExpired && (
          <>
            <span>·</span>
            <span
              data-testid={`poll-hide-totals-notice-${postId}`}
              className="inline-flex items-center gap-1 font-medium text-ink-secondary"
            >
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              截止后公开票数
            </span>
          </>
        )}
        {isExpired && !hasAllOptionCounts && (
          <>
            <span>·</span>
            <button
              type="button"
              disabled={refreshingResults}
              data-testid={`poll-refresh-results-button-${postId}`}
              onClick={(e) => {
                e.stopPropagation();
                void refreshExpiredPollResults(true);
              }}
              className="inline-flex items-center gap-1 font-medium text-accent-text transition hover:underline disabled:opacity-60"
            >
              <RefreshCw
                className={cn('h-3 w-3', refreshingResults && 'animate-spin')}
                aria-hidden="true"
              />
              <span>
                {refreshingResults ? '加载结果中...' : '查看最终结果'}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
});
