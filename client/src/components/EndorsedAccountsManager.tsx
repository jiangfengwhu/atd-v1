import { MAX_ENDORSED_ACCOUNTS } from '@shared/endorsed-accounts';
import { ArrowDown, ArrowUp, Loader2, Sparkles, Trash2 } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { ApiError, api, type EndorsedAccountItem } from '@/lib/api';
import {
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
} from '@/lib/endorsedAccountsEvents';

export {
  ENDORSED_ACCOUNTS_UPDATED_EVENT,
  type EndorsedAccountsUpdatedEventDetail,
  emitEndorsedAccountsUpdated,
};

export interface EndorsedAccountsManagerProps {
  active: boolean;
  userId?: string;
  initialAccounts?: EndorsedAccountItem[];
  onChanged?: (accounts: EndorsedAccountItem[]) => void;
  onSelectUser?: (userId: string) => void;
  onToast?: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function EndorsedAccountsManager({
  active,
  userId,
  initialAccounts,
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
      const res = await api.getMyEndorsements();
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

  React.useEffect(() => {
    if (!active) return;
    void loadData();
  }, [active, loadData]);

  const syncUpdatedAccounts = React.useCallback(
    (nextAccounts: EndorsedAccountItem[]) => {
      setAccounts(nextAccounts);
      onChanged?.(nextAccounts);
      emitEndorsedAccountsUpdated(nextAccounts, userId);
    },
    [onChanged, userId],
  );

  const handleRemove = async (target: EndorsedAccountItem) => {
    if (busyUserId || reordering) return;
    setBusyUserId(target.id);
    setError(null);
    try {
      const res = await api.unendorseUser(target.id);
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
      const res = await api.reorderEndorsedAccounts(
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
        已推荐的账号将展示在你的个人主页顶部，帮助访客快速发现你认可的创作者。前往已关注用户主页的更多操作菜单，点击「推荐到我的主页」即可添加（最多{' '}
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
          暂未推荐任何账号。打开你已关注的创作者主页，在右上角「更多操作」菜单中点击「推荐到我的主页」即可添加。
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
    </div>
  );
}
