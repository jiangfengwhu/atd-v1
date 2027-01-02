import {
  Check,
  LogOut,
  RefreshCw,
  SlidersHorizontal,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SettingsDialogBody,
  SettingsDialogContent,
} from '@/components/ui/dialog';
import {
  type AccountMenuActionId,
  getAccountMenuItemTestId,
  SHARED_ACCOUNT_MENU_ITEMS,
} from '@/lib/accountMenu';
import type { AccountSummary, UserProfile } from '@/lib/api';
import { cn } from '@/lib/utils';

const ACCOUNT_MENU_ICONS: Record<AccountMenuActionId, typeof UserPlus> = {
  'add-account': UserPlus,
  'view-profile': UserIcon,
  'settings-center': SlidersHorizontal,
};

interface MobileAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserProfile | null;
  accounts: AccountSummary[];
  accountsLoading?: boolean;
  accountsError?: string | null;
  onRetryAccounts?: () => void;
  switchingAccountId: string | null;
  onSwitchAccount: (targetUserId: string) => void;
  onAddAccount: () => void;
  onViewProfile: () => void;
  onOpenSettingsCenter?: () => void;
  onLogout: (options?: { userId?: string; all?: boolean }) => void;
}

export function MobileAccountDialog({
  open,
  onOpenChange,
  user,
  accounts,
  accountsLoading = false,
  accountsError = null,
  onRetryAccounts,
  switchingAccountId,
  onSwitchAccount,
  onAddAccount,
  onViewProfile,
  onOpenSettingsCenter,
  onLogout,
}: MobileAccountDialogProps) {
  if (!user) return null;

  const actionHandlers: Partial<Record<AccountMenuActionId, () => void>> = {
    'add-account': onAddAccount,
    'view-profile': onViewProfile,
    'settings-center': onOpenSettingsCenter,
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent
        data-testid="mobile-account-dialog"
        className="sm:max-w-sm"
      >
        <DialogHeader className="shrink-0 pr-8">
          <div className="flex items-center gap-3">
            <AvatarBadge
              nickname={user.nickname}
              seed={user.avatarSeed}
              avatarUrl={user.avatarUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-base">
                {user.nickname}
              </DialogTitle>
              <DialogDescription className="truncate text-xs">
                {user.email}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <SettingsDialogBody className="mt-4 space-y-1">
          {accountsLoading && accounts.length === 0 ? (
            <div
              data-testid="mobile-account-dialog-loading"
              aria-busy="true"
              className="pb-2"
            >
              <span className="sr-only">正在加载账号列表</span>
              <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                切换账号
              </p>
              <div className="space-y-1">
                <div className="flex h-[52px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2">
                  <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-surface-muted" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
                    <div className="h-2.5 w-32 animate-pulse rounded bg-surface-muted" />
                  </div>
                </div>
              </div>
              <div className="mt-3 border-t border-line-subtle" />
            </div>
          ) : accounts.length > 0 || accountsError ? (
            <div className="pb-2">
              {accounts.length > 0 && (
                <>
                  <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    切换账号 ({accounts.length}/5)
                  </p>
                  <div className="space-y-1">
                    {accounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        disabled={switchingAccountId === acc.id}
                        onClick={() => {
                          onOpenChange(false);
                          onSwitchAccount(acc.id);
                        }}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition',
                          acc.isActive
                            ? 'bg-accent-soft text-ink-primary ring-1 ring-info-border'
                            : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
                        )}
                      >
                        <AvatarBadge
                          nickname={acc.nickname}
                          seed={acc.avatarSeed}
                          avatarUrl={acc.avatarUrl}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink-primary">
                            {acc.nickname}
                          </p>
                          <p className="truncate text-[11px] text-ink-muted">
                            {acc.email}
                          </p>
                        </div>
                        {acc.isActive && (
                          <Check
                            aria-label="当前账号"
                            className="h-4 w-4 shrink-0 text-accent-text"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {accountsError && (
                <div
                  role="alert"
                  data-testid="mobile-account-dialog-error"
                  className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg"
                >
                  <span className="min-w-0 flex-1 leading-snug">
                    {accountsError}
                  </span>
                  {onRetryAccounts && (
                    <button
                      type="button"
                      data-testid="mobile-account-dialog-retry"
                      disabled={accountsLoading}
                      onClick={onRetryAccounts}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-danger-border bg-surface px-2.5 py-1 text-xs font-semibold text-danger-fg transition hover:bg-surface-muted disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      重试
                    </button>
                  )}
                </div>
              )}
              <div className="mt-3 border-t border-line-subtle" />
            </div>
          ) : null}

          {SHARED_ACCOUNT_MENU_ITEMS.map((item) => {
            const handler = actionHandlers[item.id];
            if (!handler) return null;
            const Icon = ACCOUNT_MENU_ICONS[item.id];
            const testId = getAccountMenuItemTestId('mobile', item);
            return (
              <button
                key={item.id}
                type="button"
                data-testid={testId}
                onClick={() => {
                  onOpenChange(false);
                  handler();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-ink-primary transition hover:bg-surface-muted"
              >
                <Icon className="h-4 w-4 text-ink-secondary" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="my-2 border-t border-line-subtle" />

          {accounts.length > 1 ? (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onLogout({});
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-danger-fg transition hover:bg-danger-bg"
              >
                <LogOut className="h-4 w-4" />
                <span>退出当前账号</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onLogout({ all: true });
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-danger-fg transition hover:bg-danger-bg"
              >
                <LogOut className="h-4 w-4" />
                <span>退出全部账号</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onLogout({});
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-danger-fg transition hover:bg-danger-bg"
            >
              <LogOut className="h-4 w-4" />
              <span>退出登录</span>
            </button>
          )}
        </SettingsDialogBody>
      </SettingsDialogContent>
    </Dialog>
  );
}
