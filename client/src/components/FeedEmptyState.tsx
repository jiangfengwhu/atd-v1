import type { PostLanguageCode } from '@shared/languages';
import {
  Hash,
  Image as ImageIcon,
  List,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import type { TrendingTopicItem, UserListItem } from '@/lib/api';
import type { FeedSort } from '@/lib/routes';
import { cn } from '@/lib/utils';

const HomePreferredLanguagesNotice = React.lazy(() =>
  import('@/components/HomePreferredLanguagesNotice').then((m) => ({
    default: m.HomePreferredLanguagesNotice,
  })),
);

const StarterPackSelector = React.lazy(() =>
  import('@/components/StarterPackSelector').then((m) => ({
    default: m.StarterPackSelector,
  })),
);

export interface FeedEmptyStateProps {
  activeListId: string;
  activeList: UserListItem | null;
  sort: FeedSort;
  hasActiveFilters: boolean;
  isPreferredLanguagesActiveOnHomeFeed: boolean;
  activePreferredLanguages: readonly PostLanguageCode[];
  discoverTopics: TrendingTopicItem[];
  discoverRefreshKey: number;
  isTopicFollowed: (tag: string) => boolean;
  isTopicFollowPending: (tag: string) => boolean;
  onToggleTopicFollow: (
    tag: string,
    options?: { postsCount?: number; heatScore?: number },
  ) => void;
  onClearFeedFiltersPreserveList: () => void;
  onClearActiveList: () => void;
  onManageActiveList: (listId: string) => void;
  onResetAllFilters: () => void;
  onChangeFeedSort: (sort: FeedSort) => void;
  onViewAllLanguagesTemporarily: () => void;
  onOpenLanguageSettings: () => void;
  onOpenCompose: () => void;
  onOpenUserProfile: (userId: string) => void;
  onStarterPackFollowed: (res: {
    followedCount: number;
    skippedUserIds?: string[];
  }) => void;
  onToast: ShowToastFn;
}

export function FeedEmptyState({
  activeListId,
  activeList,
  sort,
  hasActiveFilters,
  isPreferredLanguagesActiveOnHomeFeed,
  activePreferredLanguages,
  discoverTopics,
  discoverRefreshKey,
  isTopicFollowed,
  isTopicFollowPending,
  onToggleTopicFollow,
  onClearFeedFiltersPreserveList,
  onClearActiveList,
  onManageActiveList,
  onResetAllFilters,
  onChangeFeedSort,
  onViewAllLanguagesTemporarily,
  onOpenLanguageSettings,
  onOpenCompose,
  onOpenUserProfile,
  onStarterPackFollowed,
  onToast,
}: FeedEmptyStateProps) {
  if (activeListId) {
    if (hasActiveFilters) {
      return (
        <div
          data-testid="empty-list-filtered"
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/90 px-6 py-16 text-center shadow-card"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-secondary">
            <Search className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-bold text-ink-primary">
            列表「{activeList?.name ?? '当前列表'}」中没有符合筛选条件的动态
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
            可以清除当前搜索或筛选条件以查看该列表的全部动态，或返回全部社区动态继续浏览。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="gradient"
              size="sm"
              data-testid="empty-list-clear-filters-btn"
              onClick={onClearFeedFiltersPreserveList}
            >
              清除筛选
            </Button>
            <Button variant="outline" size="sm" onClick={onClearActiveList}>
              返回全部动态
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div
        data-testid={
          activeList && activeList.membersCount === 0
            ? 'empty-list-no-members'
            : 'empty-list-no-posts'
        }
        className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/90 px-6 py-16 text-center shadow-card"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
          <List className="h-5 w-5" />
        </div>
        <h2 className="mt-3 text-base font-bold text-ink-primary">
          {activeList && activeList.membersCount === 0
            ? `列表「${activeList.name}」暂无成员`
            : `列表「${activeList?.name ?? '当前列表'}」成员暂未发布动态`}
        </h2>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
          {activeList && activeList.membersCount === 0
            ? '前往感兴趣的创作者主页点击「加入列表」，或先管理列表成员，即可在这里集中浏览他们的动态。'
            : '列表成员近期还没有发布或转发新内容，你可以继续发现更多创作者加入该列表，或返回全部动态。'}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="gradient"
            size="sm"
            onClick={() => onManageActiveList(activeListId)}
          >
            管理列表
          </Button>
          <Button variant="outline" size="sm" onClick={onClearActiveList}>
            返回全部动态
          </Button>
        </div>
      </div>
    );
  }

  if (sort === 'following') {
    if (hasActiveFilters) {
      return (
        <div
          data-testid="empty-following-filtered"
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-secondary">
            <Search className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-bold text-ink-primary">
            当前关注流中没有符合筛选条件的动态
          </h2>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-secondary">
            可以清除筛选条件查看全部关注动态，或在全部社区动态中继续搜索。
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Button variant="gradient" onClick={onResetAllFilters}>
              清除筛选
            </Button>
            <Button
              variant="outline"
              onClick={() => onChangeFeedSort('latest')}
            >
              在全部动态中搜索
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div
        data-testid="empty-following-starter-packs"
        className="rounded-2xl border border-dashed border-line-strong bg-surface/90 p-5 sm:p-6 shadow-card"
      >
        <div className="mb-4 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
            <Users className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-bold text-ink-primary">
            关注的作者与话题暂未有新动态
          </h2>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
            关注感兴趣的热门话题或挑选话题入门包批量关注活跃创作者，马上填充你的关注时间线。
          </p>
          {isPreferredLanguagesActiveOnHomeFeed && (
            <React.Suspense fallback={null}>
              <HomePreferredLanguagesNotice
                variant="empty-following"
                preferredLanguages={activePreferredLanguages}
                onViewAllLanguages={onViewAllLanguagesTemporarily}
                onOpenLanguageSettings={onOpenLanguageSettings}
              />
            </React.Suspense>
          )}
        </div>

        {discoverTopics.length > 0 && (
          <div
            data-testid="empty-following-topics"
            className="mb-4 rounded-xl border border-line-subtle bg-surface-subtle/50 p-3.5"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                <Hash className="h-3.5 w-3.5 text-accent-text" />
                关注热门话题
              </span>
              <span className="text-[11px] text-ink-muted">
                关注后将自动混入「我的关注」
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {discoverTopics.slice(0, 6).map((topic) => {
                const followed = isTopicFollowed(topic.tag);
                const pending = isTopicFollowPending(topic.tag);
                return (
                  <button
                    key={topic.tag}
                    type="button"
                    data-testid="empty-following-topic-btn"
                    aria-pressed={followed}
                    disabled={pending}
                    onClick={() => {
                      onToggleTopicFollow(topic.tag, {
                        postsCount: topic.postsCount,
                        heatScore: topic.heatScore,
                      });
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50',
                      followed
                        ? 'bg-accent text-accent-foreground'
                        : 'border border-line-subtle bg-surface text-ink-primary hover:border-accent/50 hover:text-accent-text',
                    )}
                  >
                    <span>#{topic.tag}</span>
                    <span className="text-[11px] opacity-80">
                      {followed ? '已关注' : '+ 关注'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <React.Suspense
          fallback={
            <div className="h-44 animate-pulse rounded-xl bg-surface-muted/60" />
          }
        >
          <StarterPackSelector
            mode="inline"
            refreshKey={discoverRefreshKey}
            onOpenUserProfile={onOpenUserProfile}
            onToast={onToast}
            onFollowed={onStarterPackFollowed}
          />
        </React.Suspense>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 border-t border-line-subtle pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChangeFeedSort('latest')}
          >
            浏览最新动态
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={
        hasActiveFilters ? 'empty-feed-filtered' : 'empty-feed-default'
      }
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center"
    >
      <div className="animate-float-slow flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-ink-secondary">
        <ImageIcon className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-base font-bold text-ink-primary">
        {hasActiveFilters ? '没有找到匹配的动态' : '这里还是一片空白'}
      </h2>
      {!hasActiveFilters && isPreferredLanguagesActiveOnHomeFeed ? (
        <React.Suspense fallback={null}>
          <HomePreferredLanguagesNotice
            variant="empty-feed"
            preferredLanguages={activePreferredLanguages}
            onViewAllLanguages={onViewAllLanguagesTemporarily}
            onOpenLanguageSettings={onOpenLanguageSettings}
            onOpenCompose={onOpenCompose}
          />
        </React.Suspense>
      ) : (
        <>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink-secondary">
            {hasActiveFilters
              ? '换个关键词或筛选条件试试看，或者发布一条相关动态。'
              : '写下你的代码心得、架构思考或生活片段，成为社区的第一批分享者。'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {hasActiveFilters ? (
              <>
                <Button variant="gradient" onClick={onResetAllFilters}>
                  清除筛选
                </Button>
                <Button variant="outline" onClick={onOpenCompose}>
                  <Plus className="h-4 w-4" />
                  发布相关动态
                </Button>
              </>
            ) : (
              <Button variant="gradient" onClick={onOpenCompose}>
                <Plus className="h-4 w-4" />
                发布第一条动态
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
