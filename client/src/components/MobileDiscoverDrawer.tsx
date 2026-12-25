import { Flame } from 'lucide-react';
import {
  DiscoverCards,
  type DiscoverCardsProps,
  SiteRssFooter,
} from '@/components/DiscoverSidebar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface MobileDiscoverDrawerProps extends DiscoverCardsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileDiscoverDrawer({
  open,
  onOpenChange,
  onSelectTag,
  onOpenUserProfile,
  onOpenStarterPacks,
  onRequireAuth,
  ...cardProps
}: MobileDiscoverDrawerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="mobile-discover-drawer"
        mobileLayout="drawer"
        className="sm:max-w-md sm:max-h-dvh-85"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-base">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
              <Flame className="h-3.5 w-3.5" />
            </span>
            <span>发现与推荐</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            浏览社区热门话题，关注更多活跃创作者
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          <DiscoverCards
            {...cardProps}
            hidden={!open}
            onSelectTag={(tag) => {
              onSelectTag(tag);
              onOpenChange(false);
            }}
            onOpenUserProfile={(userId) => {
              onOpenUserProfile(userId);
              onOpenChange(false);
            }}
            onOpenStarterPacks={
              onOpenStarterPacks
                ? () => {
                    onOpenChange(false);
                    onOpenStarterPacks();
                  }
                : undefined
            }
            onRequireAuth={(action, context) => {
              onOpenChange(false);
              onRequireAuth(action, context);
            }}
          />
          <SiteRssFooter className="mt-4 border-t border-line-subtle pt-3" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
