import { Edit3, EyeOff, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UserListItem } from '@/lib/api';
import { getUserListRepliesPolicyShortLabel } from '@/lib/userListPolicy';

export interface ActivePrivateListBannerProps {
  activeList: UserListItem | null;
  onEditList: () => void;
  onClearList: () => void;
}

export function ActivePrivateListBanner({
  activeList,
  onEditList,
  onClearList,
}: ActivePrivateListBannerProps) {
  return (
    <div
      data-testid="active-list-banner"
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-accent-soft/30 px-4 py-3 shadow-card"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-text">
            <Lock className="h-3 w-3" />
            私密列表
          </span>
          {activeList?.isExclusive && (
            <span
              data-testid="active-list-exclusive-badge"
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
            >
              <EyeOff className="h-3 w-3" />
              独占
            </span>
          )}
          <h2 className="truncate text-sm font-bold text-ink-primary">
            {activeList?.name ?? '自定义列表'}
          </h2>
          {activeList && (
            <span className="text-xs text-ink-secondary">
              · {activeList.membersCount} 位成员
            </span>
          )}
          {activeList && (
            <span
              data-testid="active-list-replies-policy-badge"
              className="inline-flex items-center rounded-full border border-line-subtle bg-surface/80 px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
            >
              {getUserListRepliesPolicyShortLabel(activeList.repliesPolicy)}
            </span>
          )}
        </div>
        {activeList?.description && (
          <p className="mt-1 text-xs text-ink-secondary">
            {activeList.description}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="active-list-edit-btn"
          onClick={onEditList}
          className="h-8 px-2.5 text-xs"
        >
          <Edit3 className="h-3.5 w-3.5" />
          编辑列表
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="active-list-back-btn"
          onClick={onClearList}
          className="h-8 px-2.5 text-xs"
        >
          返回全部
        </Button>
      </div>
    </div>
  );
}
