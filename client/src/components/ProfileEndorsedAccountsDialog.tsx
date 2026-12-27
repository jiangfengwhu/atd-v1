import {
  EndorsedAccountsManager,
  type EndorsedAccountsManagerProps,
} from '@/components/EndorsedAccountsManager';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface ProfileEndorsedAccountsDialogProps
  extends Omit<EndorsedAccountsManagerProps, 'active'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileEndorsedAccountsDialog({
  open,
  onOpenChange,
  userId,
  initialAccounts,
  initialCandidates,
  onChanged,
  onSelectUser,
  onToast,
}: ProfileEndorsedAccountsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="profile-endorsed-accounts-dialog"
        className="max-h-[85vh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>管理个人主页推荐账号</DialogTitle>
          <DialogDescription>
            搜索并添加已关注创作者到主页精选推荐，或调整展示顺序与移除推荐。
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3">
          <EndorsedAccountsManager
            active={open}
            userId={userId}
            initialAccounts={initialAccounts}
            initialCandidates={initialCandidates}
            onChanged={onChanged}
            onSelectUser={onSelectUser}
            onToast={onToast}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
