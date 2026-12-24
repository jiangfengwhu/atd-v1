import {
  Bell,
  Check,
  Download,
  List,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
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
  'edit-profile': Settings,
  'user-lists': List,
  notifications: Bell,
  'privacy-safety': Shield,
  'account-security': ShieldCheck,
  'data-export': Download,
};

interface MobileAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserProfile | null;
  accounts: AccountSummary[];
  switchingAccountId: string | null;
  onSwitchAccount: (targetUserId: string) => void;
  onAddAccount: () => void;
  onViewProfile: () => void;
  onOpenSettingsCenter?: () => void;
  onEditProfile: () => void;
  onOpenUserLists?: () => void;
  onOpenNotificationSettings: () => void;
  onOpenSafetyLists: () => void;
  onOpenAccountSecurity?: () => void;
  onOpenDataExport: () => void;
  onLogout: (options?: { userId?: string; all?: boolean }) => void;
}

export function MobileAccountDialog({
  open,
  onOpenChange,
  user,
  accounts,
  switchingAccountId,
  onSwitchAccount,
  onAddAccount,
  onViewProfile,
  onOpenSettingsCenter,
  onEditProfile,
  onOpenUserLists,
  onOpenNotificationSettings,
  onOpenSafetyLists,
  onOpenAccountSecurity,
  onOpenDataExport,
  onLogout,
}: MobileAccountDialogProps) {
  if (!user) return null;

  const actionHandlers: Partial<Record<AccountMenuActionId, () => void>> = {
    'add-account': onAddAccount,
    'view-profile': onViewProfile,
    'settings-center': onOpenSettingsCenter,
    'edit-profile': onEditProfile,
    'user-lists': onOpenUserLists,
    notifications: onOpenNotificationSettings,
    'privacy-safety': onOpenSafetyLists,
    'account-security': onOpenAccountSecurity,
    'data-export': onOpenDataExport,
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
          {accounts.length > 0 && (
            <div className="pb-2">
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
              <div className="mt-3 border-t border-line-subtle" />
            </div>
          )}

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
