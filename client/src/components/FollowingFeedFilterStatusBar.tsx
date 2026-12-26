import { SlidersHorizontal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  type FollowingFeedFilterPreferences,
  getActiveFollowingFeedFilters,
} from '@/lib/followingFeedFilters';
import { handleClientNavigation } from '@/lib/routes';

export interface FollowingFeedFilterStatusBarProps {
  preferences: FollowingFeedFilterPreferences;
  exclusiveListsCount?: number;
  onOpenSettings: () => void;
  onOpenListsManager?: () => void;
}

export function FollowingFeedFilterStatusBar({
  preferences,
  exclusiveListsCount = 0,
  onOpenSettings,
  onOpenListsManager,
}: FollowingFeedFilterStatusBarProps) {
  const activeFilters = getActiveFollowingFeedFilters({
    ...preferences,
    exclusiveListsCount,
  });
  if (activeFilters.length === 0) return null;

  return (
    <div
      data-testid="following-feed-filter-status-bar"
      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line-subtle bg-surface px-3.5 py-2 shadow-card"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
          <SlidersHorizontal className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>过滤生效中</span>
        </span>
        {activeFilters.map((badge) =>
          badge.key === 'exclusiveLists' ? (
            <Badge
              key={badge.key}
              variant="warning"
              data-testid={badge.testId}
              className="px-2"
            >
              {badge.label}
            </Badge>
          ) : (
            <span
              key={badge.key}
              data-testid={badge.testId}
              className="inline-flex items-center rounded-full bg-accent-soft/70 px-2 py-0.5 text-[11px] font-semibold text-accent-text"
            >
              {badge.label}
            </span>
          ),
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {exclusiveListsCount > 0 && onOpenListsManager && (
          <button
            type="button"
            data-testid="following-filter-manage-lists-btn"
            onClick={onOpenListsManager}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold text-warning-fg transition hover:bg-warning-bg/75"
          >
            管理列表
          </button>
        )}
        <a
          href="/settings/feed"
          data-testid="following-filter-settings-link"
          onClick={(e) => handleClientNavigation(e, onOpenSettings)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold text-accent-text transition hover:bg-accent-soft/50"
        >
          偏好设置
        </a>
      </div>
    </div>
  );
}
