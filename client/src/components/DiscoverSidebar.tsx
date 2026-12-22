import {
  Flame,
  Hash,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  ApiError,
  api,
  type RecommendedUserItem,
  type TrendingTopicItem,
  type UserProfile,
} from '@/lib/api';
import {
  buildFeedHref,
  buildTopicHref,
  buildUserHref,
  type FeedSort,
  handleClientNavigation,
} from '@/lib/routes';
import { cn } from '@/lib/utils';

export interface DiscoverCardsProps {
  currentUser: UserProfile | null;
  activeTag: string;
  sort?: FeedSort;
  refreshKey: number;
  topics?: TrendingTopicItem[];
  topicsLoading?: boolean;
  topicsError?: string | null;
  onReloadTopics?: () => void;
  onSelectTag: (tag: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onRequireAuth: () => void;
  onFollowChanged?: (targetId: string, following: boolean) => void;
}

export function DiscoverCards({
  currentUser,
  activeTag,
  sort = 'latest',
  refreshKey,
  topics: sharedTopics,
  topicsLoading: sharedTopicsLoading,
  topicsError: sharedTopicsError,
  onReloadTopics,
  onSelectTag,
  onOpenUserProfile,
  onRequireAuth,
  onFollowChanged,
}: DiscoverCardsProps) {
  const isTopicsControlled = sharedTopics !== undefined;
  const [localTopics, setLocalTopics] = React.useState<TrendingTopicItem[]>([]);
  const [localTopicsLoading, setLocalTopicsLoading] = React.useState(true);
  const [localTopicsError, setLocalTopicsError] = React.useState<string | null>(
    null,
  );

  const [users, setUsers] = React.useState<RecommendedUserItem[]>([]);
  const [usersLoading, setUsersLoading] = React.useState(true);
  const [usersError, setUsersError] = React.useState<string | null>(null);
  const [followPendingId, setFollowPendingId] = React.useState<string | null>(
    null,
  );

  const loadLocalTopics = React.useCallback(async () => {
    setLocalTopicsLoading(true);
    setLocalTopicsError(null);
    try {
      const res = await api.getDiscoverTopics(8);
      setLocalTopics(res.topics);
    } catch (err) {
      setLocalTopicsError(
        err instanceof ApiError ? err.message : '加载热门话题失败',
      );
    } finally {
      setLocalTopicsLoading(false);
    }
  }, []);

  const loadUsers = React.useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await api.getRecommendedUsers(5);
      setUsers(res.users);
    } catch (err) {
      setUsersError(err instanceof ApiError ? err.message : '加载推荐关注失败');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (isTopicsControlled) return;
    void refreshKey;
    loadLocalTopics();
  }, [isTopicsControlled, loadLocalTopics, refreshKey]);

  React.useEffect(() => {
    void refreshKey;
    loadUsers();
  }, [loadUsers, refreshKey]);

  const topics = isTopicsControlled ? sharedTopics : localTopics;
  const topicsLoading = isTopicsControlled
    ? Boolean(sharedTopicsLoading)
    : localTopicsLoading;
  const topicsError = isTopicsControlled
    ? (sharedTopicsError ?? null)
    : localTopicsError;
  const reloadTopics = onReloadTopics ?? loadLocalTopics;
  const effectiveSort: FeedSort = sort === 'hot' ? 'hot' : 'latest';

  const handleToggleFollow = async (targetId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setFollowPendingId(targetId);
    try {
      const res = await api.toggleFollow(targetId);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === targetId
            ? {
                ...u,
                isFollowing: res.following,
                followersCount: res.followersCount,
              }
            : u,
        ),
      );
      onFollowChanged?.(targetId, res.following);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onRequireAuth();
      }
    } finally {
      setFollowPendingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Trending Topics Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
              <Flame className="h-3.5 w-3.5" />
            </span>
            <span>热门话题</span>
          </h2>
          {activeTag && (
            <a
              href={buildFeedHref({ sort: effectiveSort })}
              onClick={(e) => handleClientNavigation(e, () => onSelectTag(''))}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
            >
              重置筛选
            </a>
          )}
        </div>

        {topicsLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : topicsError ? (
          <div className="py-4 text-center">
            <p className="text-xs text-red-500 dark:text-red-400">
              {topicsError}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={reloadTopics}
              className="mt-2 h-7 text-xs"
            >
              <RefreshCw className="h-3 w-3" />
              重试
            </Button>
          </div>
        ) : topics.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
            暂无热门话题
          </p>
        ) : (
          <div className="space-y-1">
            {topics.map((topic, idx) => {
              const isSelected = activeTag === topic.tag;
              const topicHref = isSelected
                ? buildFeedHref({ sort: effectiveSort })
                : buildTopicHref(topic.tag, { sort: effectiveSort });
              return (
                <a
                  key={topic.tag}
                  href={topicHref}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={(e) =>
                    handleClientNavigation(e, () =>
                      onSelectTag(isSelected ? '' : topic.tag),
                    )
                  }
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition',
                    isSelected
                      ? 'bg-blue-50 text-blue-600 ring-1 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800'
                      : 'hover:bg-slate-50 text-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/80',
                  )}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold',
                        idx < 3
                          ? 'bg-slate-900 text-white dark:bg-blue-600'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                      )}
                    >
                      {idx + 1}
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-0.5 truncate text-xs font-bold">
                      <Hash className="h-3 w-3 shrink-0 opacity-70" />
                      <span className="truncate">{topic.tag}</span>
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                    {topic.postsCount > 0
                      ? `${topic.postsCount} 篇动态`
                      : '推荐'}
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {/* Recommended Users Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Users className="h-3.5 w-3.5" />
            </span>
            <span>推荐关注</span>
          </h2>
        </div>

        {usersLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-36 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              </div>
            ))}
          </div>
        ) : usersError ? (
          <div className="py-4 text-center">
            <p className="text-xs text-red-500 dark:text-red-400">
              {usersError}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={loadUsers}
              className="mt-2 h-7 text-xs"
            >
              <RefreshCw className="h-3 w-3" />
              重试
            </Button>
          </div>
        ) : users.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
            暂无更多推荐作者
          </p>
        ) : (
          <ul className="space-y-3">
            {users.map((u) => {
              const pending = followPendingId === u.id;
              return (
                <li
                  key={u.id}
                  className="flex items-center justify-between gap-2.5"
                >
                  <a
                    href={buildUserHref(u.id)}
                    onClick={(e) =>
                      handleClientNavigation(e, () => onOpenUserProfile(u.id))
                    }
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-80"
                  >
                    <AvatarBadge
                      nickname={u.nickname}
                      seed={u.avatarSeed}
                      avatarUrl={u.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {u.nickname}
                        </p>
                        {u.isOfficial && (
                          <OfficialBadge label={u.officialBadge} />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                        {u.bio ||
                          `${u.followersCount} 粉丝 · ${u.postsCount} 动态`}
                      </p>
                    </div>
                  </a>

                  <Button
                    type="button"
                    size="sm"
                    variant={u.isFollowing ? 'outline' : 'default'}
                    disabled={pending}
                    onClick={() => handleToggleFollow(u.id)}
                    className={cn(
                      'h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold',
                      !u.isFollowing &&
                        'bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500',
                    )}
                  >
                    {pending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : u.isFollowing ? (
                      <>
                        <UserCheck className="h-3 w-3" />
                        已关注
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" />
                        关注
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

interface DiscoverSidebarProps extends DiscoverCardsProps {
  hidden?: boolean;
  searchInput: string;
  activeQuery: string;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onClearSearch: () => void;
}

export function DiscoverSidebar({
  hidden = false,
  searchInput,
  activeQuery,
  onSearchInputChange,
  onSearchSubmit,
  onClearSearch,
  ...cardProps
}: DiscoverSidebarProps) {
  return (
    <aside
      aria-label="发现导航"
      aria-hidden={hidden || undefined}
      className={cn(
        'hidden lg:w-[310px] lg:shrink-0 lg:h-full lg:overflow-y-auto py-5 space-y-4',
        !hidden && 'lg:block',
      )}
    >
      {/* Top Search Box */}
      <form onSubmit={onSearchSubmit} className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={searchInput}
          onChange={(e) => onSearchInputChange(e.target.value)}
          placeholder="搜索关键词、#话题或动态..."
          aria-label="搜索动态"
          className="h-10 rounded-full border-slate-200/80 bg-white pl-10 pr-9 text-sm shadow-card focus:border-blue-500 dark:border-slate-800 dark:bg-slate-900"
        />
        {(searchInput || activeQuery) && (
          <button
            type="button"
            onClick={onClearSearch}
            aria-label="清除搜索"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      <DiscoverCards {...cardProps} />
    </aside>
  );
}

interface MobileDiscoverDrawerProps extends DiscoverCardsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileDiscoverDrawer({
  open,
  onOpenChange,
  onSelectTag,
  onOpenUserProfile,
  onRequireAuth,
  ...cardProps
}: MobileDiscoverDrawerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="mobile-discover-drawer"
        className="max-h-[85vh] max-w-md p-5 sm:p-6"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-base">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400">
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
            onSelectTag={(tag) => {
              onSelectTag(tag);
              onOpenChange(false);
            }}
            onOpenUserProfile={(userId) => {
              onOpenUserProfile(userId);
              onOpenChange(false);
            }}
            onRequireAuth={() => {
              onOpenChange(false);
              onRequireAuth();
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
