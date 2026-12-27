import {
  FeaturedTagsManager,
  type FeaturedTagsManagerProps,
} from '@/components/FeaturedTagsManager';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface ProfileFeaturedTagsDialogProps
  extends Omit<FeaturedTagsManagerProps, 'active'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileFeaturedTagsDialog({
  open,
  onOpenChange,
  userId,
  initialTags,
  onChanged,
  onToast,
}: ProfileFeaturedTagsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="profile-featured-tags-dialog"
        className="max-h-[85vh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>管理个人主页精选话题</DialogTitle>
          <DialogDescription>
            添加你希望置顶展示的话题标签，访客点击即可在主页内快速筛选对应动态。
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3">
          <FeaturedTagsManager
            active={open}
            userId={userId}
            initialTags={initialTags}
            onChanged={onChanged}
            onToast={onToast}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
