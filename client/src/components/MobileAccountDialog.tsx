import {
  Check,
  LogOut,
  Settings,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { AccountSummary, UserProfile } from '@/lib/api';
import { cn } from '@/lib/utils';

interface MobileAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserProfile | null;
  accounts: AccountSummary[];
  switchingAccountId: string | null;
  onSwitchAccount: (targetUserId: string) => void;
  onAddAccount: () => void;
  onViewProfile: () => void;
  onEditProfile: () => void;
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
  onEditProfile,
  onLogout,
}: MobileAccountDialogProps) {
  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="mobile-account-dialog"
        className="max-w-sm p-5 sm:p-6"
      >
        <DialogHeader className="pr-8">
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

        <div className="mt-4 space-y-1">
          {accounts.length > 0 && (
            <div className="pb-2">
              <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                切换账号 ({accounts.length}/5)
              </p>
              <div className="max-h-52 space-y-1 overflow-y-auto">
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
                        ? 'bg-blue-50 text-slate-900 ring-1 ring-blue-200/80 dark:bg-blue-950/60 dark:text-slate-100 dark:ring-blue-800/80'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                    )}
                  >
                    <AvatarBadge
                      nickname={acc.nickname}
                      seed={acc.avatarSeed}
                      avatarUrl={acc.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {acc.nickname}
                      </p>
                      <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                        {acc.email}
                      </p>
                    </div>
                    {acc.isActive && (
                      <Check
                        aria-label="当前账号"
                        className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
                      />
                    )}
                  </button>
                ))}
              </div>
              <div className="mt-3 border-t border-slate-100 dark:border-slate-800" />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onAddAccount();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <UserPlus className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span>添加其他账号</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onViewProfile();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <UserIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span>查看主页</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onEditProfile();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span>编辑资料</span>
          </button>

          <div className="my-2 border-t border-slate-100 dark:border-slate-800" />

          {accounts.length > 1 ? (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onLogout({});
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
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
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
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
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
            >
              <LogOut className="h-4 w-4" />
              <span>退出登录</span>
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
