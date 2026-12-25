import {
  ArrowRight,
  Flame,
  Hash,
  Keyboard,
  Loader2,
  RefreshCw,
  Rss,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  FeedFilterTrigger,
  type StructuredFilterValues,
} from '@/components/FeedFilterTrigger';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ShowToastFn } from '@/components/ui/toast';
import { useFollowToggle } from '@/hooks/useFollowToggle';
import {
  ApiError,
  api,
  type FollowedTopicItem,
  type RecommendedUserItem,
  type SavedSearchItem,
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
import {
  filterSearchSuggestions,
  type RecentSearchItem,
} from '@/lib/searchHistoryStorage';
import { cn } from '@/lib/utils';

const FeedFilterPanel = React.lazy(() =>
  import('@/components/FeedFilterPanel').then((m) => ({
    default: m.FeedFilterPanel,
  })),
);

const SearchSuggestionsDropdown = React.lazy(() =>
  import('@/components/SearchSuggestionsDropdown').then((m) => ({
    default: m.SearchSuggestionsDropdown,
  })),
);

export interface DiscoverCardsProps {
  hidden?: boolean;
  currentUser: UserProfile | null;
  activeTag: string;
  sort?: FeedSort;
  refreshKey: number;
  topics?: TrendingTopicItem[];
  topicsLoading?: boolean;
  topicsError?: string | null;
  onReloadTopics?: () => void;
  followedTopics?: FollowedTopicItem[];
  followedTopicsLoading?: boolean;
  followedTopicsError?: string | null;
  onReloadFollowedTopics?: () => void;
  isTopicFollowed?: (tag: string) => boolean;
  isTopicFollowPending?: (tag: string) => boolean;
  onToggleTopicFollow?: (
    tag: string,
    options?: {
      postsCount?: number;
      heatScore?: number;
      forceFollowing?: boolean;
    },
  ) => void;
  users?: RecommendedUserItem[];
  usersLoading?: boolean;
  usersError?: string | null;
  onReloadUsers?: () => void;
  onUsersChange?: React.Dispatch<React.SetStateAction<RecommendedUserItem[]>>;
  onSelectTag: (tag: string) => void;
  onOpenTopicsIndex?: () => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenStarterPacks?: () => void;
  onRequireAuth: () => void;
  onFollowChanged?: (targetId: string, following: boolean) => void;
  onToast?: ShowToastFn;
}

export function DiscoverCards({
  hidden = false,
  currentUser,
  activeTag,
  sort = 'latest',
  refreshKey,
  topics: sharedTopics,
  topicsLoading: sharedTopicsLoading,
  topicsError: sharedTopicsError,
  onReloadTopics,
  followedTopics = [],
  followedTopicsLoading = false,
  followedTopicsError = null,
  onReloadFollowedTopics,
  isTopicFollowed,
  isTopicFollowPending,
  onToggleTopicFollow,
  users: sharedUsers,
  usersLoading: sharedUsersLoading,
  usersError: sharedUsersError,
  onReloadUsers,
  onUsersChange,
  onSelectTag,
  onOpenTopicsIndex,
  onOpenUserProfile,
  onOpenStarterPacks,
  onRequireAuth,
  onFollowChanged,
  onToast,
}: DiscoverCardsProps) {
  const isTopicsControlled = sharedTopics !== undefined;
  const isUsersControlled = sharedUsers !== undefined;
  const [localTopics, setLocalTopics] = React.useState<TrendingTopicItem[]>([]);
  const [localTopicsLoading, setLocalTopicsLoading] = React.useState(true);
  const [localTopicsError, setLocalTopicsError] = React.useState<string | null>(
    null,
  );

  const [localUsers, setLocalUsers] = React.useState<RecommendedUserItem[]>([]);
  const [localUsersLoading, setLocalUsersLoading] = React.useState(true);
  const [localUsersError, setLocalUsersError] = React.useState<string | null>(
    null,
  );
  const [batchFollowing, setBatchFollowing] = React.useState(false);
  const lastLoadedTopicsRefreshKeyRef = React.useRef<number | null>(null);
  const lastLoadedUsersRefreshKeyRef = React.useRef<number | null>(null);
  const { isFollowPending, toggleFollow } = useFollowToggle({
    currentUser,
    onRequireAuth,
    onToast,
  });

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

  const loadLocalUsers = React.useCallback(async () => {
    setLocalUsersLoading(true);
    setLocalUsersError(null);
    try {
      const res = await api.getRecommendedUsers(5);
      setLocalUsers(res.users);
    } catch (err) {
      setLocalUsersError(
        err instanceof ApiError ? err.message : '加载推荐关注失败',
      );
    } finally {
      setLocalUsersLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (isTopicsControlled || hidden) return;
    if (lastLoadedTopicsRefreshKeyRef.current === refreshKey) return;
    lastLoadedTopicsRefreshKeyRef.current = refreshKey;
    void loadLocalTopics();
  }, [isTopicsControlled, hidden, loadLocalTopics, refreshKey]);

  React.useEffect(() => {
    if (isUsersControlled || hidden) return;
    if (lastLoadedUsersRefreshKeyRef.current === refreshKey) return;
    lastLoadedUsersRefreshKeyRef.current = refreshKey;
    void loadLocalUsers();
  }, [isUsersControlled, hidden, loadLocalUsers, refreshKey]);

  const topics = isTopicsControlled ? sharedTopics : localTopics;
  const topicsLoading = isTopicsControlled
    ? Boolean(sharedTopicsLoading)
    : localTopicsLoading;
  const topicsError = isTopicsControlled
    ? (sharedTopicsError ?? null)
    : localTopicsError;
  const reloadTopics = onReloadTopics ?? loadLocalTopics;
  const users = isUsersControlled ? sharedUsers : localUsers;
  const usersLoading = isUsersControlled
    ? Boolean(sharedUsersLoading)
    : localUsersLoading;
  const usersError = isUsersControlled
    ? (sharedUsersError ?? null)
    : localUsersError;
  const reloadUsers = onReloadUsers ?? loadLocalUsers;
  const updateUsers = React.useCallback<
    React.Dispatch<React.SetStateAction<RecommendedUserItem[]>>
  >(
    (updater) => {
      if (isUsersControlled) {
        onUsersChange?.(updater);
        return;
      }
      setLocalUsers(updater);
    },
    [isUsersControlled, onUsersChange],
  );
  const effectiveSort: FeedSort = sort === 'hot' ? 'hot' : 'latest';

  const handleToggleFollow = async (targetId: string) => {
    const target = users.find((u) => u.id === targetId);
    if (!target) return;

    const prevFollowing = target.isFollowing;
    const prevFollowersCount = target.followersCount;
    const nextFollowing = !prevFollowing;
    const nextFollowersCount = Math.max(
      0,
      prevFollowersCount + (nextFollowing ? 1 : -1),
    );

    await toggleFollow({
      targetId,
      onOptimistic: () => {
        updateUsers((prev) =>
          prev.map((u) =>
            u.id === targetId
              ? {
                  ...u,
                  isFollowing: nextFollowing,
                  followersCount: nextFollowersCount,
                }
              : u,
          ),
        );
      },
      onSuccess: (res) => {
        updateUsers((prev) =>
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
      },
      onRollback: () => {
        updateUsers((prev) =>
          prev.map((u) =>
            u.id === targetId
              ? {
                  ...u,
                  isFollowing: prevFollowing,
                  followersCount: prevFollowersCount,
                }
              : u,
          ),
        );
      },
    });
  };

  const unfollowedUsers = React.useMemo(
    () => users.filter((u) => !u.isFollowing),
    [users],
  );

  const handleFollowAllRecommended = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (batchFollowing || unfollowedUsers.length === 0) return;

    const targetIds = unfollowedUsers.map((u) => u.id);
    setBatchFollowing(true);
    try {
      const res = await api.followUsersBatch(targetIds);
      const followedSet = new Set(res.followedUserIds);
      const requestedSet = new Set(res.requestedUserIds ?? []);
      const alreadyFollowingSet = new Set(res.alreadyFollowingUserIds ?? []);
      const confirmedFollowingSet = new Set([
        ...followedSet,
        ...alreadyFollowingSet,
      ]);
      const requestedCount = res.requestedCount ?? requestedSet.size;
      const skippedCount =
        res.skippedUserIds?.length ??
        Math.max(
          0,
          targetIds.length -
            followedSet.size -
            requestedSet.size -
            alreadyFollowingSet.size,
        );

      updateUsers((prev) =>
        prev.map((u) =>
          confirmedFollowingSet.has(u.id)
            ? {
                ...u,
                isFollowing: true,
                followersCount:
                  u.followersCount + (followedSet.has(u.id) ? 1 : 0),
              }
            : u,
        ),
      );

      if (res.followedCount > 0 || requestedCount > 0) {
        if (res.followedCount > 0) {
          onFollowChanged?.(res.followedUserIds[0], true);
        }
        const parts: string[] = [];
        if (res.followedCount > 0) {
          parts.push(`已直接关注 ${res.followedCount} 位`);
        }
        if (requestedCount > 0) {
          parts.push(`已向 ${requestedCount} 位私密账号发送关注申请`);
        }
        if (alreadyFollowingSet.size > 0) {
          parts.push(`${alreadyFollowingSet.size} 位此前已关注`);
        }
        if (skippedCount > 0) {
          parts.push(`${skippedCount} 位因拉黑或账号不可用被跳过`);
        }
        onToast?.(parts.join('，'), 'success');
      } else if (skippedCount > 0 && alreadyFollowingSet.size > 0) {
        onToast?.(
          `未新增关注：${alreadyFollowingSet.size} 位已关注，${skippedCount} 位因拉黑或账号不可用被跳过`,
          'info',
        );
      } else if (skippedCount > 0) {
        onToast?.(
          `未新增关注：${skippedCount} 位推荐作者因拉黑或账号不可用无法关注`,
          'info',
        );
      } else {
        onToast?.('推荐作者已全部关注', 'info');
      }
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        return;
      }
      onToast?.(
        err instanceof ApiError ? err.message : '批量关注失败，请稍后重试',
        'error',
      );
    } finally {
      setBatchFollowing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Followed Topics Management Card (Authenticated Users) */}
      {currentUser && onToggleTopicFollow && (
        <section
          data-testid="followed-topics-card"
          className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
                <Hash className="h-3.5 w-3.5" />
              </span>
              <span>已关注话题</span>
            </h2>
            <span
              data-testid="followed-topics-count"
              className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-secondary tabular-nums"
            >
              {followedTopics.length}
            </span>
          </div>

          {followedTopicsLoading && followedTopics.length === 0 ? (
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-10 animate-pulse rounded-xl bg-surface-muted"
                />
              ))}
            </div>
          ) : followedTopicsError ? (
            <div className="py-3 text-center">
              <p className="text-xs text-danger-fg">{followedTopicsError}</p>
              {onReloadFollowedTopics && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onReloadFollowedTopics}
                  className="mt-2 h-7 text-xs"
                >
                  <RefreshCw className="h-3 w-3" />
                  重试
                </Button>
              )}
            </div>
          ) : followedTopics.length === 0 ? (
            <p className="py-2 text-xs leading-relaxed text-ink-muted">
              暂未关注话题，点击下方热门话题的「关注」即可将话题动态加入「我的关注」时间线。
            </p>
          ) : (
            <div className="divide-y divide-line-subtle/70">
              {followedTopics.map((item) => {
                const isSelected = activeTag === item.tag;
                const topicHref = isSelected
                  ? buildFeedHref({ sort: effectiveSort })
                  : buildTopicHref(item.tag, { sort: effectiveSort });
                const pending = isTopicFollowPending?.(item.tag) ?? false;
                return (
                  <div
                    key={item.tag}
                    data-testid="followed-topic-item"
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <a
                      href={topicHref}
                      aria-current={isSelected ? 'page' : undefined}
                      onClick={(e) =>
                        handleClientNavigation(e, () =>
                          onSelectTag(isSelected ? '' : item.tag),
                        )
                      }
                      className="min-w-0 flex-1 text-left transition-opacity hover:opacity-80"
                    >
                      <p className="truncate text-xs font-bold text-accent-text hover:underline">
                        #{item.tag}
                      </p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {item.postsCount > 0
                          ? `${item.postsCount} 条动态`
                          : '暂无动态'}
                      </p>
                    </a>
                    <button
                      type="button"
                      data-testid="followed-topic-unfollow-btn"
                      disabled={pending}
                      onClick={() =>
                        onToggleTopicFollow(item.tag, {
                          postsCount: item.postsCount,
                          heatScore: item.heatScore,
                          forceFollowing: false,
                        })
                      }
                      className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-danger-fg disabled:opacity-50"
                    >
                      {pending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        '取消关注'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Trending Topics Card */}
      <section className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
              <Flame className="h-3.5 w-3.5" />
            </span>
            <span>热门话题</span>
          </h2>
          <div className="flex items-center gap-2">
            {activeTag && (
              <a
                href={buildFeedHref({ sort: effectiveSort })}
                onClick={(e) =>
                  handleClientNavigation(e, () => onSelectTag(''))
                }
                className="text-[11px] font-semibold text-accent-text hover:underline"
              >
                重置筛选
              </a>
            )}
            <a
              href="/topics"
              onClick={(e) => {
                if (!onOpenTopicsIndex) return;
                handleClientNavigation(e, onOpenTopicsIndex);
              }}
              className="text-[11px] font-semibold text-ink-secondary hover:text-accent-text hover:underline"
            >
              全部话题
            </a>
          </div>
        </div>

        {topicsLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-9 animate-pulse rounded-xl bg-surface-muted"
              />
            ))}
          </div>
        ) : topicsError ? (
          <div className="py-4 text-center">
            <p className="text-xs text-danger-fg">{topicsError}</p>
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
          <p className="py-4 text-center text-xs text-ink-muted">
            暂无热门话题
          </p>
        ) : (
          <div className="space-y-1">
            {topics.map((topic, idx) => {
              const isSelected = activeTag === topic.tag;
              const topicHref = isSelected
                ? buildFeedHref({ sort: effectiveSort })
                : buildTopicHref(topic.tag, { sort: effectiveSort });
              const topicFollowed = isTopicFollowed
                ? isTopicFollowed(topic.tag)
                : Boolean(topic.isFollowing);
              const topicPending = isTopicFollowPending?.(topic.tag) ?? false;
              return (
                <div
                  key={topic.tag}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition',
                    isSelected
                      ? 'bg-accent-soft text-accent-text ring-1 ring-info-border'
                      : 'text-ink-primary hover:bg-surface-subtle',
                  )}
                >
                  <a
                    href={topicHref}
                    aria-current={isSelected ? 'page' : undefined}
                    onClick={(e) =>
                      handleClientNavigation(e, () =>
                        onSelectTag(isSelected ? '' : topic.tag),
                      )
                    }
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold',
                        idx < 3
                          ? 'bg-accent text-accent-foreground'
                          : 'bg-surface-muted text-ink-secondary',
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex max-w-full items-center gap-0.5 truncate text-xs font-bold">
                        <Hash className="h-3 w-3 shrink-0 opacity-70" />
                        <span className="truncate">{topic.tag}</span>
                      </span>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {topic.postsCount > 0
                          ? `${topic.postsCount} 条动态`
                          : '推荐'}
                      </p>
                    </div>
                  </a>
                  {onToggleTopicFollow ? (
                    <button
                      type="button"
                      data-testid="trending-topic-follow-btn"
                      aria-pressed={topicFollowed}
                      disabled={topicPending}
                      onClick={() =>
                        onToggleTopicFollow(topic.tag, {
                          postsCount: topic.postsCount,
                          heatScore: topic.heatScore,
                        })
                      }
                      className={cn(
                        'h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold transition-colors disabled:opacity-50',
                        topicFollowed
                          ? 'bg-accent-soft text-accent-text hover:bg-accent-soft/80'
                          : 'border border-line-subtle bg-surface text-ink-primary hover:border-accent/50 hover:text-accent-text',
                      )}
                    >
                      {topicPending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : topicFollowed ? (
                        '已关注'
                      ) : (
                        '关注'
                      )}
                    </button>
                  ) : (
                    <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                      {topic.postsCount > 0
                        ? `${topic.postsCount} 篇动态`
                        : '推荐'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recommended Users Card */}
      <section className="rounded-2xl border border-line-subtle bg-surface p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
              <Users className="h-3.5 w-3.5" />
            </span>
            <span>推荐关注</span>
          </h2>
          {!usersLoading && !usersError && unfollowedUsers.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="discover-follow-all-btn"
              disabled={batchFollowing}
              onClick={handleFollowAllRecommended}
              className="h-7 rounded-full px-2.5 text-[11px] font-semibold text-accent-text hover:bg-accent-soft hover:text-accent-text"
            >
              {batchFollowing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <UserPlus className="h-3 w-3" />
              )}
              一键关注全部
            </Button>
          )}
        </div>

        {onOpenStarterPacks && (
          <div className="mb-3">
            <a
              href="/starter-packs"
              data-testid="discover-starter-packs-btn"
              onClick={(e) => handleClientNavigation(e, onOpenStarterPacks)}
              className="flex w-full items-center justify-between rounded-xl border border-accent/30 bg-accent-soft/40 px-3 py-2 text-xs font-semibold text-accent-text transition hover:bg-accent-soft/70"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>浏览话题入门包</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 opacity-80" />
            </a>
          </div>
        )}

        {usersLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-surface-muted" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
                  <div className="h-3 w-36 animate-pulse rounded bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : usersError ? (
          <div className="py-4 text-center">
            <p className="text-xs text-danger-fg">{usersError}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={reloadUsers}
              className="mt-2 h-7 text-xs"
            >
              <RefreshCw className="h-3 w-3" />
              重试
            </Button>
          </div>
        ) : users.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted">
            暂无更多推荐作者
          </p>
        ) : (
          <ul className="space-y-3">
            {users.map((u) => {
              const pending = isFollowPending(u.id);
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
                        <p className="truncate text-xs font-bold text-ink-primary">
                          {u.nickname}
                        </p>
                        {u.isOfficial && (
                          <OfficialBadge label={u.officialBadge} />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-ink-muted">
                        {u.bio ||
                          `${u.followersCount} 粉丝 · ${u.postsCount} 动态`}
                      </p>
                    </div>
                  </a>

                  <Button
                    type="button"
                    size="sm"
                    variant={u.isFollowing ? 'outline' : 'default'}
                    disabled={pending || batchFollowing}
                    onClick={() => handleToggleFollow(u.id)}
                    className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold"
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
  searchInputRef?: React.Ref<HTMLInputElement>;
  activeQuery: string;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  savedSearches?: SavedSearchItem[];
  savedSearchesLoading?: boolean;
  savedSearchesError?: string | null;
  onRetrySavedSearches?: () => void;
  recentSearches?: RecentSearchItem[];
  onSelectSavedSearch?: (item: SavedSearchItem) => void;
  onDeleteSavedSearch?: (item: SavedSearchItem) => void;
  deletingSavedSearchId?: string | null;
  onSelectRecentSearch?: (item: RecentSearchItem) => void;
  onRemoveRecentSearch?: (normalizedKey: string) => void;
  onClearRecentSearches?: () => void;
  canSaveCurrentSearch?: boolean;
  isCurrentSearchSaved?: boolean;
  saveCurrentSearchPending?: boolean;
  onToggleSaveCurrentSearch?: () => void;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onClearSearch: () => void;
  onApplyStructuredFilters: (values: StructuredFilterValues) => void;
  onOpenShortcutsHelp?: () => void;
}

export function DiscoverSidebar({
  hidden = false,
  searchInput,
  searchInputRef,
  activeQuery,
  authorFilter,
  sinceFilter,
  untilFilter,
  langFilter,
  savedSearches = [],
  savedSearchesLoading = false,
  savedSearchesError = null,
  onRetrySavedSearches,
  recentSearches = [],
  onSelectSavedSearch,
  onDeleteSavedSearch,
  deletingSavedSearchId = null,
  onSelectRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  canSaveCurrentSearch = false,
  isCurrentSearchSaved = false,
  saveCurrentSearchPending = false,
  onToggleSaveCurrentSearch,
  onSearchInputChange,
  onSearchSubmit,
  onClearSearch,
  onApplyStructuredFilters,
  onOpenShortcutsHelp,
  ...cardProps
}: DiscoverSidebarProps) {
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = React.useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = React.useState(-1);
  const searchContainerRef = React.useRef<HTMLDivElement | null>(null);

  const activeStructuredFilterCount = [
    authorFilter,
    sinceFilter,
    untilFilter,
    langFilter,
  ].filter(Boolean).length;

  const filteredSuggestions = React.useMemo(
    () => filterSearchSuggestions(savedSearches, recentSearches, searchInput),
    [savedSearches, recentSearches, searchInput],
  );

  React.useEffect(() => {
    if (!suggestionsOpen) return;
    const handleOutsidePointerDown = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSuggestionsOpen(false);
        setActiveSuggestionIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsidePointerDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePointerDown);
    };
  }, [suggestionsOpen]);

  const handleDesktopSearchSubmit = (e: React.FormEvent) => {
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    onSearchSubmit(e);
  };

  const handleDesktopSearchKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Escape') {
      if (suggestionsOpen) {
        e.preventDefault();
        setSuggestionsOpen(false);
        setActiveSuggestionIndex(-1);
      }
      return;
    }

    const total = filteredSuggestions.totalSelectable;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!suggestionsOpen) {
        setSuggestionsOpen(true);
        setActiveSuggestionIndex(total > 0 ? 0 : -1);
      } else if (total > 0) {
        setActiveSuggestionIndex((prev) => (prev + 1) % total);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!suggestionsOpen) {
        setSuggestionsOpen(true);
        setActiveSuggestionIndex(total > 0 ? total - 1 : -1);
      } else if (total > 0) {
        setActiveSuggestionIndex((prev) => (prev <= 0 ? total - 1 : prev - 1));
      }
      return;
    }

    if (
      e.key === 'Enter' &&
      suggestionsOpen &&
      activeSuggestionIndex >= 0 &&
      activeSuggestionIndex < total
    ) {
      e.preventDefault();
      if (activeSuggestionIndex < filteredSuggestions.saved.length) {
        const picked = filteredSuggestions.saved[activeSuggestionIndex];
        if (picked) {
          onSelectSavedSearch?.(picked);
        }
      } else {
        const picked =
          filteredSuggestions.recent[
            activeSuggestionIndex - filteredSuggestions.saved.length
          ];
        if (picked) {
          onSelectRecentSearch?.(picked);
        }
      }
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
    }
  };

  return (
    <aside
      aria-label="发现导航"
      aria-hidden={hidden || undefined}
      className={cn(
        'hidden lg:w-[310px] lg:shrink-0 lg:h-full lg:overflow-y-auto py-5 space-y-4',
        !hidden && 'lg:block',
      )}
    >
      {/* Top Search Box & Collapsible Structured Filter */}
      <div className="space-y-2.5">
        <div
          ref={searchContainerRef}
          className="relative flex items-center gap-2"
        >
          <form
            onSubmit={handleDesktopSearchSubmit}
            className="relative min-w-0 flex-1"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              ref={searchInputRef}
              value={searchInput}
              onFocus={() => {
                setSuggestionsOpen(true);
                setActiveSuggestionIndex(-1);
              }}
              onClick={() => setSuggestionsOpen(true)}
              onKeyDown={handleDesktopSearchKeyDown}
              onChange={(e) => {
                onSearchInputChange(e.target.value);
                setSuggestionsOpen(true);
                setActiveSuggestionIndex(-1);
              }}
              placeholder="搜索关键词、#话题、from:作者、lang:en..."
              aria-label="搜索动态"
              aria-expanded={suggestionsOpen}
              aria-haspopup="listbox"
              className="h-10 rounded-full border-line-subtle bg-surface pl-10 pr-8 text-xs shadow-card focus:border-accent"
            />
            {(searchInput || activeQuery) && (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="清除搜索"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
          <FeedFilterTrigger
            variant="desktop"
            open={filterOpen}
            activeCount={activeStructuredFilterCount}
            onToggle={() => setFilterOpen((prev) => !prev)}
          />
          {suggestionsOpen && (
            <React.Suspense fallback={null}>
              <SearchSuggestionsDropdown
                open={suggestionsOpen}
                searchInput={searchInput}
                savedSearches={savedSearches}
                savedSearchesLoading={savedSearchesLoading}
                savedSearchesError={savedSearchesError}
                onRetrySavedSearches={onRetrySavedSearches}
                recentSearches={recentSearches}
                activeIndex={activeSuggestionIndex}
                onActiveIndexChange={setActiveSuggestionIndex}
                onSelectSavedSearch={(item) => {
                  onSelectSavedSearch?.(item);
                  setSuggestionsOpen(false);
                }}
                onDeleteSavedSearch={(item) => onDeleteSavedSearch?.(item)}
                deletingSavedSearchId={deletingSavedSearchId}
                onSelectRecentSearch={(item) => {
                  onSelectRecentSearch?.(item);
                  setSuggestionsOpen(false);
                }}
                onRemoveRecentSearch={(key) => onRemoveRecentSearch?.(key)}
                onClearRecentSearches={() => onClearRecentSearches?.()}
                canSaveCurrentSearch={canSaveCurrentSearch}
                isCurrentSearchSaved={isCurrentSearchSaved}
                saveCurrentSearchPending={saveCurrentSearchPending}
                onToggleSaveCurrentSearch={onToggleSaveCurrentSearch}
                isAuthenticated={Boolean(cardProps.currentUser)}
                testId="desktop-search-suggestions"
              />
            </React.Suspense>
          )}
        </div>

        {filterOpen && (
          <React.Suspense fallback={null}>
            <FeedFilterPanel
              variant="desktop"
              open={filterOpen}
              isAuthenticated={Boolean(cardProps.currentUser)}
              authorFilter={authorFilter}
              sinceFilter={sinceFilter}
              untilFilter={untilFilter}
              langFilter={langFilter}
              onApply={onApplyStructuredFilters}
              onClose={() => setFilterOpen(false)}
            />
          </React.Suspense>
        )}
      </div>

      <DiscoverCards {...cardProps} hidden={hidden} />

      <SiteRssFooter />

      {onOpenShortcutsHelp && (
        <div className="flex items-center justify-between px-2 text-[11px] text-ink-muted">
          <span>键盘导航</span>
          <button
            type="button"
            data-testid="shortcuts-help-trigger"
            onClick={onOpenShortcutsHelp}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text"
          >
            <Keyboard className="h-3 w-3" aria-hidden="true" />
            <span>快捷键</span>
            <kbd className="rounded border border-line-strong bg-surface px-1 py-0 font-mono text-[10px] font-semibold text-ink-primary">
              ?
            </kbd>
          </button>
        </div>
      )}
    </aside>
  );
}

export function SiteRssFooter({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between px-2 pt-1 text-[11px] text-ink-muted',
        className,
      )}
    >
      <span>订阅更新</span>
      <a
        href="/rss.xml"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="site-rss-link"
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-ink-secondary transition-colors hover:bg-surface-muted hover:text-accent-text"
      >
        <Rss className="h-3 w-3" />
        <span>全站 RSS</span>
      </a>
    </div>
  );
}
