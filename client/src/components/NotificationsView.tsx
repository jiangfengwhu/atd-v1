import {
  AtSign,
  Bell,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { Button } from '@/components/ui/button';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  ApiError,
  api,
  type NotificationItem,
  type NotificationType,
  type UnreadByType,
} from '@/lib/api';
import { realtimeClient } from '@/lib/realtime';
import { cn, formatRelativeTime } from '@/lib/utils';

type FilterType = 'all' | NotificationType;

interface NotificationsViewProps {
  onUnreadUpdated: (unreadCount: number) => void;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
}

const FILTER_TABS: Array<{ value: FilterType; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'mention', label: '@提及' },
  { value: 'comment', label: '评论' },
  { value: 'like', label: '点赞' },
  { value: 'follow', label: '关注' },
];

const EMPTY_UNREAD_BY_TYPE: UnreadByType = {
  comment: 0,
  like: 0,
  follow: 0,
  mention: 0,
};

function getTypeMeta(type: NotificationType, commentId?: string | null) {
  switch (type) {
    case 'mention':
      return {
        label: commentId ? '在评论中提及了你' : '在动态中提及了你',
        icon: AtSign,
        badgeClass:
          'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
      };
    case 'comment':
      return {
        label: '评论了你的动态',
        icon: MessageCircle,
        badgeClass: 'bg-blue-50 text-blue-600',
      };
    case 'like':
      return {
        label: '赞了你的动态',
        icon: Heart,
        badgeClass: 'bg-rose-50 text-rose-600',
      };
    case 'follow':
      return {
        label: '关注了你',
        icon: UserPlus,
        badgeClass: 'bg-emerald-50 text-emerald-600',
      };
  }
}

export function NotificationsView({
  onUnreadUpdated,
  onOpenPost,
  onOpenUserProfile,
}: NotificationsViewProps) {
  const [filter, setFilter] = React.useState<FilterType>('all');
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [unreadByType, setUnreadByType] =
    React.useState<UnreadByType>(EMPTY_UNREAD_BY_TYPE);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [markingCategory, setMarkingCategory] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const {
    items: notifications,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    loadInitial: loadInitialNotifications,
    loadMore: loadMoreNotifications,
    setItems: setNotifications,
    prependItem: prependNotification,
  } = usePaginatedList<NotificationItem>({
    pageSize: 50,
    initialLoading: true,
    getId: (item) => item.id,
    defaultErrorMessage: '加载通知失败，请稍后重试',
    fetchPage: async (offset, limit, isCurrent) => {
      const res = await api.listNotifications({
        type: filter,
        limit,
        offset,
      });
      if (isCurrent()) {
        setUnreadCount(res.unreadCount);
        setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
        onUnreadUpdated(res.unreadCount);
      }
      return {
        items: res.notifications,
        total: res.total,
      };
    },
  });

  const loadNotifications = React.useCallback(
    async (selectedFilter: FilterType) => {
      setActionError(null);
      await loadInitialNotifications(async (offset, limit, isCurrent) => {
        const res = await api.listNotifications({
          type: selectedFilter,
          limit,
          offset,
        });
        if (isCurrent()) {
          setUnreadCount(res.unreadCount);
          setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
          onUnreadUpdated(res.unreadCount);
        }
        return {
          items: res.notifications,
          total: res.total,
        };
      });
    },
    [loadInitialNotifications, onUnreadUpdated],
  );

  // Initial load preserves unread red dots on category tabs
  React.useEffect(() => {
    loadNotifications('all');
  }, [loadNotifications]);

  React.useEffect(() => {
    return realtimeClient.subscribe((event) => {
      if (event.type === 'notification:new') {
        setUnreadCount(event.unreadCount);
        if (event.unreadByType) {
          setUnreadByType(event.unreadByType);
        } else {
          const notifType = event.notification.type;
          setUnreadByType((prev) => ({
            ...prev,
            [notifType]: prev[notifType] + 1,
          }));
        }
        onUnreadUpdated(event.unreadCount);
        if (filter === 'all' || filter === event.notification.type) {
          prependNotification(event.notification, true);
        }
      } else if (event.type === 'notification:read') {
        setUnreadCount(event.unreadCount);
        if (event.unreadByType) {
          setUnreadByType(event.unreadByType);
        } else if (event.all) {
          setUnreadByType(EMPTY_UNREAD_BY_TYPE);
        }
        onUnreadUpdated(event.unreadCount);
        if (event.all) {
          setNotifications((prev) =>
            prev.map((item) => ({ ...item, isRead: true })),
          );
        } else if (event.category) {
          setNotifications((prev) =>
            prev.map((item) =>
              item.type === event.category ? { ...item, isRead: true } : item,
            ),
          );
        } else if (event.ids && event.ids.length > 0) {
          const idSet = new Set(event.ids);
          setNotifications((prev) =>
            prev.map((item) =>
              idSet.has(item.id) ? { ...item, isRead: true } : item,
            ),
          );
        }
      }
    });
  }, [filter, onUnreadUpdated, prependNotification, setNotifications]);

  const handleSelectFilter = async (nextFilter: FilterType) => {
    setFilter(nextFilter);
    await loadNotifications(nextFilter);
  };

  const handleMarkCategoryRead = async () => {
    if (
      filter === 'all' ||
      (unreadByType[filter] ?? 0) === 0 ||
      markingCategory ||
      markingAll
    ) {
      return;
    }
    const targetCategory = filter;
    setMarkingCategory(true);
    setActionError(null);
    try {
      const res = await api.markNotificationsRead({ type: targetCategory });
      setNotifications((prev) =>
        prev.map((item) =>
          item.type === targetCategory ? { ...item, isRead: true } : item,
        ),
      );
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : '标记已读失败');
    } finally {
      setMarkingCategory(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll || markingCategory) return;
    setMarkingAll(true);
    setActionError(null);
    try {
      const res = await api.markNotificationsRead({ all: true });
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, isRead: true })),
      );
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : '标记已读失败');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = async (item: NotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      api
        .markNotificationsRead({ ids: [item.id] })
        .then((res) => {
          setUnreadCount(res.unreadCount);
          if (res.unreadByType) setUnreadByType(res.unreadByType);
          onUnreadUpdated(res.unreadCount);
        })
        .catch(() => {});
    }

    if (item.type === 'follow') {
      onOpenUserProfile(item.actor.id);
    } else if (item.post?.id) {
      onOpenPost(item.post.id);
    }
  };

  const getTabUnreadCount = (tab: FilterType) => {
    if (tab === 'all') return unreadCount;
    return unreadByType[tab] ?? 0;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
              通知中心
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-red-500 px-2.5 py-0.5 text-xs font-bold text-white">
                {unreadCount} 条未读
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            按分类浏览互动提醒，点击条目查看或手动标为已读
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filter !== 'all' && getTabUnreadCount(filter) > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={markingCategory || markingAll}
              onClick={handleMarkCategoryRead}
              className="h-9 rounded-full px-4 text-xs font-semibold"
            >
              {markingCategory ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              将本分类标为已读
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unreadCount === 0 || markingAll || markingCategory}
            onClick={handleMarkAllRead}
            className="h-9 rounded-full px-4 text-xs font-semibold"
          >
            {markingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" />
            )}
            全部标为已读
          </Button>
        </div>
      </div>

      {/* Category Filter Tabs with Per-Type Unread Red Dots */}
      <div
        role="tablist"
        aria-label="通知分类"
        className="inline-flex flex-wrap gap-1.5 rounded-full border border-slate-200/80 bg-white p-1.5 shadow-card dark:border-slate-800 dark:bg-slate-900"
      >
        {FILTER_TABS.map((tab) => {
          const tabUnread = getTabUnreadCount(tab.value);
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={filter === tab.value}
              onClick={() => handleSelectFilter(tab.value)}
              className={cn(
                'relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition',
                filter === tab.value
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-blue-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
              )}
            >
              <span>{tab.label}</span>
              {tabUnread > 0 && (
                <span
                  role="status"
                  aria-label={`${tab.label}有 ${tabUnread} 条未读`}
                  className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
                >
                  {tabUnread > 99 ? '99+' : tabUnread}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {actionError && (
        <div className="rounded-2xl border border-red-200/80 bg-red-50/70 px-4 py-2.5 text-xs font-medium text-red-600 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="flex h-60 items-center justify-center rounded-2xl border border-slate-200/80 bg-white shadow-card dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-red-100 bg-white py-14 px-6 text-center shadow-card dark:border-red-900/60 dark:bg-slate-900">
          <p className="text-sm font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadNotifications(filter)}
            className="mt-4"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-white/80 py-20 px-6 text-center dark:border-slate-700 dark:bg-slate-900/70">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <Bell className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
            暂无相关通知
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            当有朋友点赞、评论、@提及你或关注你时，这里会第一时间收到提醒
          </p>
        </div>
      ) : (
        <div>
          <ul className="space-y-2.5">
            {notifications.map((item) => {
              const meta = getTypeMeta(item.type, item.commentId);
              const Icon = meta.icon;
              return (
                <li key={item.id}>
                  <article
                    onClick={() => handleOpenNotification(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenNotification(item);
                      }
                    }}
                    className={cn(
                      'flex cursor-pointer items-start justify-between gap-4 rounded-2xl border p-4 transition',
                      item.isRead
                        ? 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700 dark:hover:bg-slate-800/70'
                        : 'border-blue-200/80 bg-blue-50/40 shadow-sm hover:bg-blue-50/60 dark:border-blue-800/70 dark:bg-blue-950/40 dark:hover:bg-blue-950/60',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!item.isRead) {
                            api
                              .markNotificationsRead({ ids: [item.id] })
                              .then((res) => {
                                setNotifications((prev) =>
                                  prev.map((n) =>
                                    n.id === item.id
                                      ? { ...n, isRead: true }
                                      : n,
                                  ),
                                );
                                setUnreadCount(res.unreadCount);
                                if (res.unreadByType)
                                  setUnreadByType(res.unreadByType);
                                onUnreadUpdated(res.unreadCount);
                              })
                              .catch(() => {});
                          }
                          onOpenUserProfile(item.actor.id);
                        }}
                        className="relative shrink-0 mt-0.5"
                      >
                        <AvatarBadge
                          nickname={item.actor.nickname}
                          seed={item.actor.avatarSeed}
                          avatarUrl={item.actor.avatarUrl}
                          size="md"
                        />
                        {!item.isRead && (
                          <span
                            role="img"
                            aria-label="未读"
                            className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-900"
                          />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {item.actor.nickname}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                              meta.badgeClass,
                            )}
                          >
                            <Icon className="h-3 w-3" />
                            {meta.label}
                          </span>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>

                        {item.type === 'mention' && (
                          <>
                            {(item.contentPreview ||
                              item.post?.contentPreview) && (
                              <p className="line-clamp-2 rounded-xl border border-slate-100 bg-white/90 px-3 py-1.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-200">
                                {item.contentPreview ||
                                  item.post?.contentPreview}
                              </p>
                            )}
                            {item.commentId && item.post?.contentPreview && (
                              <p className="truncate text-xs text-slate-400 dark:text-slate-500">
                                原动态：{item.post.contentPreview}
                              </p>
                            )}
                          </>
                        )}

                        {item.type === 'comment' && (
                          <>
                            {item.contentPreview && (
                              <p className="line-clamp-2 rounded-xl border border-slate-100 bg-white/90 px-3 py-1.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-200">
                                {item.contentPreview}
                              </p>
                            )}
                            {item.post?.contentPreview && (
                              <p className="truncate text-xs text-slate-400 dark:text-slate-500">
                                原动态：{item.post.contentPreview}
                              </p>
                            )}
                          </>
                        )}

                        {item.type === 'like' && (
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.post?.contentPreview ||
                              item.contentPreview ||
                              '你的动态'}
                          </p>
                        )}

                        {item.type === 'follow' && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            点击查看 TA 的个人主页
                          </p>
                        )}

                        {item.type !== 'follow' && !item.post && (
                          <p className="text-[11px] text-slate-400">
                            原动态已被删除
                          </p>
                        )}
                      </div>
                    </div>

                    {item.post?.imageUrl && (
                      <img
                        src={item.post.imageUrl}
                        alt={item.post.contentPreview || '动态配图'}
                        className="h-14 w-14 shrink-0 rounded-xl border border-slate-200/70 object-cover"
                      />
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
          <LoadMoreFooter
            loadedCount={notifications.length}
            total={total}
            hasMore={hasMore}
            loadingMore={loadingMore}
            error={loadMoreError}
            onLoadMore={loadMoreNotifications}
          />
        </div>
      )}
    </div>
  );
}
