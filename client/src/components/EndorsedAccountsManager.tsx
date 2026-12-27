import {
  formatEndorsementQuotaFullMessage,
  isEndorsementQuotaFull,
  MAX_ENDORSED_ACCOUNTS,
} from '@shared/endorsed-accounts';
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import type { EndorsedAccountItem, FollowUserItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
  filterEndorseCandidates,
} from '@/lib/endorsedAccountsEvents';
import {
  endorseUser,
  getFollows,
  getMyEndorsements,
  reorderEndorsedAccounts,
  unendorseUser,
} from '@/lib/userApi';

export {
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
};

const CANDIDATE_SEARCH_DEBOUNCE_MS = 250;
const CANDIDATE_FETCH_LIMIT = 20;

export interface EndorsedAccountsManagerProps {
  active: boolean;
  userId?: string;
  initialAccounts?: EndorsedAccountItem[];
  initialCandidates?: FollowUserItem[];
  onChanged?: (accounts: EndorsedAccountItem[]) => void;
  onSelectUser?: (userId: string) => void;
  onToast?: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function EndorsedAccountsManager({
  active,
  userId,
  initialAccounts,
  initialCandidates,
  onChanged,
  onSelectUser,
  onToast,
}: EndorsedAccountsManagerProps) {
  const [accounts, setAccounts] = React.useState<EndorsedAccountItem[]>(
    initialAccounts ?? [],
  );
  const [loading, setLoading] = React.useState(false);
  const [busyUserId, setBusyUserId] = React.useState<string | null>(null);
  const [reordering, setReordering] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [candidates, setCandidates] = React.useState<FollowUserItem[]>(
    initialCandidates ?? [],
  );
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [candidatesLoading, setCandidatesLoading] = React.useState(false);
  const [candidatesError, setCandidatesError] = React.useState<string | null>(
    null,
  );
  const candidateRequestIdRef = React.useRef(0);

  const isMountedRef = React.useRef(true);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getMyEndorsements();
      if (!isMountedRef.current) return;
      setAccounts(res.endorsedAccounts);
    } catch (err) {
      if (!isMountedRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : '加载推荐账号列表失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const loadCandidates = React.useCallback(
    async (query: string) => {
      if (!userId) return;
      const requestId = ++candidateRequestIdRef.current;
      setCandidatesLoading(true);
      setCandidatesError(null);
      try {
        const res = await getFollows(
          userId,
          'following',
          CANDIDATE_FETCH_LIMIT,
          0,
          { q: query },
        );
        if (
          !isMountedRef.current ||
          candidateRequestIdRef.current !== requestId
        ) {
          return;
        }
        setCandidates(res.users);
      } catch (err) {
        if (
          !isMountedRef.current ||
          candidateRequestIdRef.current !== requestId
        ) {
          return;
        }
        setCandidatesError(
          err instanceof ApiError
            ? err.message
            : '加载已关注账号失败，请稍后重试',
        );
      } finally {
        if (
          isMountedRef.current &&
          candidateRequestIdRef.current === requestId
        ) {
          setCandidatesLoading(false);
        }
      }
    },
    [userId],
  );

  React.useEffect(() => {
    if (!active) {
      setSearchQuery('');
      setDebouncedQuery('');
      setCandidatesError(null);
      return;
    }
    void loadData();
  }, [active, loadData]);

  React.useEffect(() => {
    if (!active || !userId) return;
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, CANDIDATE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [active, userId, searchQuery, debouncedQuery]);

  React.useEffect(() => {
    if (!active || !userId) return;
    void loadCandidates(debouncedQuery);
  }, [active, userId, debouncedQuery, loadCandidates]);

  const syncUpdatedAccounts = React.useCallback(
    (nextAccounts: EndorsedAccountItem[]) => {
      setAccounts(nextAccounts);
      onChanged?.(nextAccounts);
      emitEndorsedAccountsUpdated(nextAccounts, userId);
    },
    [onChanged, userId],
  );

  const isQuotaFull = isEndorsementQuotaFull(accounts.length);
  const availableCandidates = React.useMemo(
    () => filterEndorseCandidates(candidates, accounts, userId),
    [candidates, accounts, userId],
  );

  const handleAdd = async (candidate: FollowUserItem) => {
    if (busyUserId || reordering || isQuotaFull) return;
    setBusyUserId(candidate.id);
    setError(null);
    try {
      const res = await endorseUser(candidate.id);
      if (!isMountedRef.current) return;
      syncUpdatedAccounts(res.endorsedAccounts);
      onToast?.(`已推荐 ${candidate.nickname} 到个人主页`, 'success');
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : '添加推荐失败，请稍后重试';
      setError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setBusyUserId(null);
      }
    }
  };

  const handleRemove = async (target: EndorsedAccountItem) => {
    if (busyUserId || reordering) return;
    setBusyUserId(target.id);
    setError(null);
    try {
      const res = await unendorseUser(target.id);
      if (!isMountedRef.current) return;
      syncUpdatedAccounts(res.endorsedAccounts);
      onToast?.(`已取消推荐 ${target.nickname}`, 'success');
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : '取消推荐失败，请稍后重试';
      setError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setBusyUserId(null);
      }
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (
      targetIndex < 0 ||
      targetIndex >= accounts.length ||
      busyUserId ||
      reordering
    ) {
      return;
    }
    const prevAccounts = accounts;
    const nextOrder = [...accounts];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);

    setReordering(true);
    setError(null);
    setAccounts(nextOrder);
    try {
      const res = await reorderEndorsedAccounts(
        nextOrder.map((item) => item.id),
      );
      if (!isMountedRef.current) return;
      syncUpdatedAccounts(res.endorsedAccounts);
    } catch (err) {
      if (!isMountedRef.current) return;
      setAccounts(prevAccounts);
      const msg =
        err instanceof ApiError ? err.message : '更新排序失败，请稍后重试';
      setError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setReordering(false);
      }
    }
  };

  const isBusy = Boolean(busyUserId) || reordering;

  return (
    <div
      data-testid="endorsed-accounts-manager"
      className="space-y-3 rounded-2xl border border-line-subtle bg-surface-subtle/50 p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles
            className="h-3.5 w-3.5 text-accent-text"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-ink-primary">
            个人主页精选推荐账号
          </span>
        </div>
        <span
          data-testid="endorsed-accounts-count-badge"
          className="text-[11px] font-medium tabular-nums text-ink-muted"
        >
          {accounts.length}/{MAX_ENDORSED_ACCOUNTS}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-ink-muted">
        已推荐的账号将展示在你的个人主页顶部，帮助访客快速发现你认可的创作者。你可以直接在下方搜索并添加已关注账号，或在他人主页的更多操作菜单中点击「推荐到我的主页」（最多{' '}
        {MAX_ENDORSED_ACCOUNTS} 个）。
      </p>

      {error && (
        <p
          data-testid="endorsed-accounts-error"
          role="alert"
          className="text-xs text-danger-fg"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-4 text-xs text-ink-muted">
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-accent" />
          加载推荐账号中...
        </div>
      ) : accounts.length === 0 ? (
        <div
          data-testid="endorsed-accounts-empty"
          className="rounded-xl border border-dashed border-line-strong bg-surface/60 px-3 py-4 text-center text-xs text-ink-muted"
        >
          {userId
            ? '暂未推荐任何账号。你可以在下方搜索已关注的创作者一键添加，或在他人主页右上角「更多操作」菜单中点击「推荐到我的主页」。'
            : '暂未推荐任何账号。打开你已关注的创作者主页，在右上角「更多操作」菜单中点击「推荐到我的主页」即可添加。'}
        </div>
      ) : (
        <ul data-testid="endorsed-accounts-manage-list" className="space-y-1.5">
          {accounts.map((item, idx) => (
            <li
              key={item.id}
              data-testid={`endorsed-account-manage-item-${item.id}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <AvatarBadge
                  nickname={item.nickname}
                  seed={item.avatarSeed}
                  avatarUrl={item.avatarUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    {onSelectUser ? (
                      <button
                        type="button"
                        onClick={() => onSelectUser(item.id)}
                        className="truncate font-semibold text-ink-primary transition-colors hover:text-accent-text"
                      >
                        {item.nickname}
                      </button>
                    ) : (
                      <span className="truncate font-semibold text-ink-primary">
                        {item.nickname}
                      </span>
                    )}
                    {item.isOfficial && (
                      <OfficialBadge label={item.officialBadge} />
                    )}
                  </div>
                  {item.bio && (
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {item.bio}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  data-testid={`endorsed-account-move-up-${item.id}`}
                  aria-label={`上移 ${item.nickname}`}
                  title="上移"
                  disabled={idx === 0 || isBusy}
                  onClick={() => {
                    void handleMove(idx, -1);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  data-testid={`endorsed-account-move-down-${item.id}`}
                  aria-label={`下移 ${item.nickname}`}
                  title="下移"
                  disabled={idx === accounts.length - 1 || isBusy}
                  onClick={() => {
                    void handleMove(idx, 1);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  data-testid={`endorsed-account-remove-${item.id}`}
                  aria-label={`移除 ${item.nickname}`}
                  title="移除推荐"
                  disabled={isBusy}
                  onClick={() => {
                    void handleRemove(item);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle text-ink-muted transition hover:border-danger-border hover:bg-danger-bg hover:text-danger-fg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busyUserId === item.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {userId && (
        <div
          data-testid="endorsed-accounts-add-section"
          className="space-y-2.5 border-t border-line-subtle pt-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-primary">
              添加已关注账号
            </span>
            {isQuotaFull && (
              <span
                data-testid="endorsed-accounts-quota-full-notice"
                className="text-[11px] font-medium text-warning-fg"
              >
                {formatEndorsementQuotaFullMessage()}
              </span>
            )}
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              data-testid="endorsed-accounts-candidate-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索已关注创作者的昵称或简介..."
              aria-label="搜索已关注账号"
              className="w-full rounded-xl border border-line-subtle bg-surface py-1.5 pl-8 pr-8 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                data-testid="endorsed-accounts-candidate-search-clear"
                aria-label="清空搜索"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedQuery('');
                }}
                className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {candidatesError ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-danger-border/40 bg-danger-bg/40 px-3 py-2 text-xs text-danger-fg">
              <span>{candidatesError}</span>
              <button
                type="button"
                onClick={() => {
                  void loadCandidates(debouncedQuery);
                }}
                className="shrink-0 font-medium underline underline-offset-2"
              >
                重试
              </button>
            </div>
          ) : candidatesLoading ? (
            <div className="flex items-center justify-center py-3 text-xs text-ink-muted">
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-accent" />
              {debouncedQuery ? '搜索已关注账号中...' : '加载已关注账号中...'}
            </div>
          ) : availableCandidates.length === 0 ? (
            <p
              data-testid="endorsed-accounts-candidate-empty"
              className="rounded-xl bg-surface/60 px-3 py-3 text-center text-[11px] text-ink-muted"
            >
              {debouncedQuery
                ? `未找到匹配「${debouncedQuery}」的可添加已关注账号`
                : candidates.length > 0
                  ? '当前已关注账号均已添加到精选推荐'
                  : '暂无已关注账号，先去关注你认可的创作者吧'}
            </p>
          ) : (
            <ul
              data-testid="endorsed-accounts-candidate-list"
              className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5"
            >
              {availableCandidates.map((candidate) => (
                <li
                  key={candidate.id}
                  data-testid={`endorsed-account-candidate-item-${candidate.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <AvatarBadge
                      nickname={candidate.nickname}
                      seed={candidate.avatarSeed}
                      avatarUrl={candidate.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        {onSelectUser ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(candidate.id)}
                            className="truncate font-semibold text-ink-primary transition-colors hover:text-accent-text"
                          >
                            {candidate.nickname}
                          </button>
                        ) : (
                          <span className="truncate font-semibold text-ink-primary">
                            {candidate.nickname}
                          </span>
                        )}
                        {candidate.isOfficial && (
                          <OfficialBadge label={candidate.officialBadge} />
                        )}
                      </div>
                      {candidate.bio && (
                        <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                          {candidate.bio}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`endorsed-account-add-${candidate.id}`}
                    aria-label={`推荐 ${candidate.nickname}`}
                    disabled={isBusy || isQuotaFull}
                    onClick={() => {
                      void handleAdd(candidate);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-accent/30 bg-accent-soft/60 px-2.5 py-1 text-[11px] font-medium text-accent-text transition hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busyUserId === candidate.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                    推荐
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
