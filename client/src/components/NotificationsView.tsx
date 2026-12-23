import {
  AtSign,
  Bell,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  Quote,
  RefreshCw,
  Repeat2,
  Settings,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  ProtectedSummaryText,
  ProtectedThumbnail,
} from '@/components/ContentProtectionPrimitives';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ShowToastFn } from '@/components/ui/toast';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import {
  ApiError,
  api,
  type NotificationItem,
  type NotificationPreferences,
  type NotificationType,
  type UnreadByType,
} from '@/lib/api';
import { realtimeClient } from '@/lib/realtime';
import { cn, formatRelativeTime } from '@/lib/utils';

type FilterType = 'all' | NotificationType;

interface NotificationsViewProps {
  onUnreadUpdated: (unreadCount: number) => void;
  onOpenPost: (postId: string, options?: { commentId?: string | null }) => void;
  onOpenUserProfile: (userId: string) => void;
  onToast?: ShowToastFn;
}

const FILTER_TABS: Array<{ value: FilterType; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'mention', label: '@提及' },
  { value: 'comment', label: '评论' },
  { value: 'like', label: '点赞' },
  { value: 'repost', label: '转发' },
  { value: 'quote', label: '引用' },
  { value: 'follow', label: '关注' },
];

const EMPTY_STATE_BY_FILTER: Record<
  FilterType,
  { title: string; description: string }
> = {
  all: {
    title: '暂无相关通知',
    description:
      '当有朋友点赞、评论、转发、引用、@提及你或关注你时，这里会第一时间收到提醒',
  },
  mention: {
    title: '暂无 @提及通知',
    description: '当有朋友在动态或评论中 @提及你时，这里会第一时间收到提醒',
  },
  comment: {
    title: '暂无评论通知',
    description: '当有朋友评论你的动态时，这里会第一时间收到提醒',
  },
  like: {
    title: '暂无点赞通知',
    description: '当有朋友赞了你的动态时，这里会第一时间收到提醒',
  },
  repost: {
    title: '暂无转发通知',
    description: '当有朋友转发你的动态时，这里会第一时间收到提醒',
  },
  quote: {
    title: '暂无引用通知',
    description: '当有朋友引用转发你的动态时，这里会第一时间收到提醒',
  },
  follow: {
    title: '暂无关注通知',
    description: '当有朋友关注你时，这里会第一时间收到提醒',
  },
};

const EMPTY_UNREAD_BY_TYPE: UnreadByType = {
  comment: 0,
  like: 0,
  follow: 0,
  mention: 0,
  repost: 0,
  quote: 0,
};

const DEFAULT_PREFERENCES: NotificationPreferences = {
  like: true,
  comment: true,
  mention: true,
  repost: true,
  quote: true,
  follow: true,
  onlyFromFollowing: false,
};

const PREFERENCE_TYPE_ITEMS: Array<{
  key: NotificationType;
  label: string;
  description: string;
  icon: typeof AtSign;
}> = [
  {
    key: 'mention',
    label: '@提及',
    description: '在动态或评论中 @提及你时提醒',
    icon: AtSign,
  },
  {
    key: 'comment',
    label: '评论与回复',
    description: '有人评论你的动态或回复你的评论时提醒',
    icon: MessageCircle,
  },
  {
    key: 'like',
    label: '点赞',
    description: '有人赞了你的动态时提醒',
    icon: Heart,
  },
  {
    key: 'repost',
    label: '转发',
    description: '有人转发你的动态时提醒',
    icon: Repeat2,
  },
  {
    key: 'quote',
    label: '引用',
    description: '有人引用转发你的动态时提醒',
    icon: Quote,
  },
  {
    key: 'follow',
    label: '关注',
    description: '有新用户关注你时提醒',
    icon: UserPlus,
  },
];

function PreferenceSwitch({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        checked
          ? 'border-accent bg-accent'
          : 'border-line-strong bg-surface-muted',
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]',
        )}
      />
    </button>
  );
}

function getTypeMeta(
  type: NotificationType,
  commentId?: string | null,
): {
  label: string;
  icon: typeof AtSign;
  variant: NonNullable<BadgeProps['variant']>;
} {
  switch (type) {
    case 'mention':
      return {
        label: commentId ? '在评论中提及了你' : '在动态中提及了你',
        icon: AtSign,
        variant: 'mention',
      };
    case 'comment':
      return {
        label: '评论了你的动态',
        icon: MessageCircle,
        variant: 'info',
      };
    case 'like':
      return {
        label: '赞了你的动态',
        icon: Heart,
        variant: 'danger',
      };
    case 'repost':
      return {
        label: '转发了你的动态',
        icon: Repeat2,
        variant: 'success',
      };
    case 'quote':
      return {
        label: '引用转发了你的动态',
        icon: Quote,
        variant: 'info',
      };
    case 'follow':
      return {
        label: '关注了你',
        icon: UserPlus,
        variant: 'success',
      };
  }
}

export function NotificationsView({
  onUnreadUpdated,
  onOpenPost,
  onOpenUserProfile,
  onToast,
}: NotificationsViewProps) {
  const [filter, setFilter] = React.useState<FilterType>('all');
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [unreadByType, setUnreadByType] =
    React.useState<UnreadByType>(EMPTY_UNREAD_BY_TYPE);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [markingCategory, setMarkingCategory] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [preferences, setPreferences] =
    React.useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [loadingPreferences, setLoadingPreferences] = React.useState(false);
  const [preferencesError, setPreferencesError] = React.useState<string | null>(
    null,
  );
  const [savingPreferences, setSavingPreferences] = React.useState(false);
  const isMountedRef = React.useRef(true);
  const markingIdsRef = React.useRef<Set<string>>(new Set());
  const allReadVersionRef = React.useRef(0);
  const categoryReadVersionRef = React.useRef<
    Partial<Record<NotificationType, number>>
  >({});
  const confirmedReadIdsRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const {
    items: notifications,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    loadInitial: loadInitialNotifications,
    refreshSilent: refreshSilentNotifications,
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
      if (isMountedRef.current && isCurrent()) {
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
        if (isMountedRef.current && isCurrent()) {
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

  const refreshNotificationsSilently = React.useCallback(
    async (selectedFilter: FilterType) => {
      await refreshSilentNotifications(async (offset, limit, isCurrent) => {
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
    [onUnreadUpdated, refreshSilentNotifications],
  );

  // Initial load preserves unread red dots on category tabs
  React.useEffect(() => {
    loadNotifications('all');
  }, [loadNotifications]);

  React.useEffect(() => {
    return realtimeClient.subscribe((event) => {
      if (event.type === 'connected') {
        if (event.reconnected) {
          void refreshNotificationsSilently(filter);
        }
      } else if (event.type === 'notification:new') {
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
          allReadVersionRef.current += 1;
          setNotifications((prev) =>
            prev.map((item) => ({ ...item, isRead: true })),
          );
        } else if (event.category) {
          categoryReadVersionRef.current[event.category] =
            (categoryReadVersionRef.current[event.category] ?? 0) + 1;
          setNotifications((prev) =>
            prev.map((item) =>
              item.type === event.category ? { ...item, isRead: true } : item,
            ),
          );
        } else if (event.ids && event.ids.length > 0) {
          const idSet = new Set(event.ids);
          for (const id of event.ids) {
            confirmedReadIdsRef.current.add(id);
          }
          setNotifications((prev) =>
            prev.map((item) =>
              idSet.has(item.id) ? { ...item, isRead: true } : item,
            ),
          );
        }
      }
    });
  }, [
    filter,
    onUnreadUpdated,
    prependNotification,
    refreshNotificationsSilently,
    setNotifications,
  ]);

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
      if (!isMountedRef.current) return;
      categoryReadVersionRef.current[targetCategory] =
        (categoryReadVersionRef.current[targetCategory] ?? 0) + 1;
      setNotifications((prev) =>
        prev.map((item) =>
          item.type === targetCategory ? { ...item, isRead: true } : item,
        ),
      );
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
    } catch (err) {
      if (!isMountedRef.current) return;
      setActionError(err instanceof ApiError ? err.message : '标记已读失败');
    } finally {
      if (isMountedRef.current) {
        setMarkingCategory(false);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll || markingCategory) return;
    setMarkingAll(true);
    setActionError(null);
    try {
      const res = await api.markNotificationsRead({ all: true });
      if (!isMountedRef.current) return;
      allReadVersionRef.current += 1;
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, isRead: true })),
      );
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
    } catch (err) {
      if (!isMountedRef.current) return;
      setActionError(err instanceof ApiError ? err.message : '标记已读失败');
    } finally {
      if (isMountedRef.current) {
        setMarkingAll(false);
      }
    }
  };

  const markSingleNotificationRead = React.useCallback(
    async (item: NotificationItem): Promise<boolean> => {
      if (item.isRead) return true;
      if (markingIdsRef.current.has(item.id)) return false;

      markingIdsRef.current.add(item.id);
      const startAllVersion = allReadVersionRef.current;
      const startCategoryVersion =
        categoryReadVersionRef.current[item.type] ?? 0;
      confirmedReadIdsRef.current.delete(item.id);

      setActionError(null);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );

      try {
        const res = await api.markNotificationsRead({ ids: [item.id] });
        if (isMountedRef.current) {
          setUnreadCount(res.unreadCount);
          if (res.unreadByType) setUnreadByType(res.unreadByType);
          onUnreadUpdated(res.unreadCount);
        }
        return true;
      } catch (err) {
        if (!isMountedRef.current) return false;
        const wasConfirmedRead =
          allReadVersionRef.current > startAllVersion ||
          (categoryReadVersionRef.current[item.type] ?? 0) >
            startCategoryVersion ||
          confirmedReadIdsRef.current.has(item.id);
        if (wasConfirmedRead) {
          return true;
        }
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: false } : n)),
        );
        setActionError(err instanceof ApiError ? err.message : '标记已读失败');
        return false;
      } finally {
        markingIdsRef.current.delete(item.id);
      }
    },
    [onUnreadUpdated, setNotifications],
  );

  const handleOpenNotification = async (item: NotificationItem) => {
    const isDeletedPost = item.type !== 'follow' && !item.post;
    if (isDeletedPost) {
      if (!item.isRead) {
        const marked = await markSingleNotificationRead(item);
        if (marked) {
          onToast?.('原动态已被删除，已标为已读');
        }
      } else {
        onToast?.('原动态已被删除，无法跳转查看');
      }
      return;
    }

    void markSingleNotificationRead(item);

    if (item.type === 'follow') {
      onOpenUserProfile(item.actor.id);
    } else if (item.post?.id) {
      onOpenPost(
        item.post.id,
        item.commentId ? { commentId: item.commentId } : undefined,
      );
    }
  };

  const loadPreferences = React.useCallback(async () => {
    setLoadingPreferences(true);
    setPreferencesError(null);
    try {
      const res = await api.getNotificationPreferences();
      if (!isMountedRef.current) return;
      setPreferences(res.preferences);
    } catch (err) {
      if (!isMountedRef.current) return;
      setPreferencesError(
        err instanceof ApiError ? err.message : '加载通知设置失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setLoadingPreferences(false);
      }
    }
  }, []);

  const handleOpenSettings = () => {
    setSettingsOpen(true);
    void loadPreferences();
  };

  const handleTogglePreference = async (key: keyof NotificationPreferences) => {
    if (savingPreferences || loadingPreferences) return;
    const prevPreferences = preferences;
    const nextPreferences: NotificationPreferences = {
      ...prevPreferences,
      [key]: !prevPreferences[key],
    };
    setPreferences(nextPreferences);
    setSavingPreferences(true);
    try {
      const res = await api.updateNotificationPreferences(nextPreferences);
      if (!isMountedRef.current) return;
      setPreferences(res.preferences);
    } catch (err) {
      if (!isMountedRef.current) return;
      setPreferences(prevPreferences);
      onToast?.(
        err instanceof ApiError ? err.message : '保存通知设置失败，请稍后重试',
        'error',
      );
    } finally {
      if (isMountedRef.current) {
        setSavingPreferences(false);
      }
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
            <h1 className="text-xl font-extrabold tracking-tight text-ink-primary sm:text-2xl">
              通知中心
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-danger px-2.5 py-0.5 text-xs font-bold text-white">
                {unreadCount} 条未读
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenSettings}
            className="h-9 rounded-full px-4 text-xs font-semibold"
          >
            <Settings className="h-3.5 w-3.5" />
            通知设置
          </Button>
        </div>
      </div>

      {/* Category Filter Tabs with Per-Type Unread Red Dots */}
      <div
        role="tablist"
        aria-label="通知分类"
        className="inline-flex flex-wrap gap-1.5 rounded-full border border-line-subtle bg-surface p-1.5 shadow-card"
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
                  ? 'bg-accent text-accent-foreground shadow-sm'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              <span>{tab.label}</span>
              {tabUnread > 0 && (
                <span
                  role="status"
                  aria-label={`${tab.label}有 ${tabUnread} 条未读`}
                  className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white"
                >
                  {tabUnread > 99 ? '99+' : tabUnread}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {actionError && (
        <Banner variant="danger" className="rounded-2xl px-4">
          {actionError}
        </Banner>
      )}

      {loading ? (
        <div className="flex h-60 items-center justify-center rounded-2xl border border-line-subtle bg-surface shadow-card">
          <Loader2 className="h-6 w-6 animate-spin text-accent-text" />
        </div>
      ) : error ? (
        <Banner
          variant="danger"
          className="flex flex-col items-center justify-center rounded-2xl bg-surface py-14 px-6 text-center shadow-card"
        >
          <p className="text-sm font-medium text-danger-fg">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadNotifications(filter)}
            className="mt-4"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </Banner>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
            <Bell className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-ink-primary">
            {EMPTY_STATE_BY_FILTER[filter].title}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            {EMPTY_STATE_BY_FILTER[filter].description}
          </p>
        </div>
      ) : (
        <div>
          <ul className="space-y-2.5">
            {notifications.map((item) => {
              const meta = getTypeMeta(item.type, item.commentId);
              const Icon = meta.icon;
              const isDeletedPost = item.type !== 'follow' && !item.post;
              return (
                <li key={item.id}>
                  <article
                    tabIndex={isDeletedPost ? undefined : 0}
                    role={isDeletedPost ? undefined : 'button'}
                    data-deleted-post={isDeletedPost ? 'true' : undefined}
                    onClick={() => handleOpenNotification(item)}
                    onKeyDown={
                      isDeletedPost
                        ? undefined
                        : (e) => {
                            if (
                              e.target === e.currentTarget &&
                              (e.key === 'Enter' || e.key === ' ')
                            ) {
                              e.preventDefault();
                              handleOpenNotification(item);
                            }
                          }
                    }
                    className={cn(
                      'flex items-start justify-between gap-4 rounded-2xl border p-4 transition',
                      isDeletedPost
                        ? item.isRead
                          ? 'border-line-subtle bg-surface opacity-70'
                          : 'border-accent/30 bg-surface-elevated opacity-75 shadow-sm'
                        : cn(
                            'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                            item.isRead
                              ? 'border-line-subtle bg-surface hover:border-line-strong hover:bg-surface-subtle'
                              : 'border-accent/30 bg-surface-elevated shadow-sm hover:border-accent/50',
                          ),
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <button
                        type="button"
                        aria-label={`查看 ${item.actor.nickname} 的主页`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void markSingleNotificationRead(item);
                          onOpenUserProfile(item.actor.id);
                        }}
                        className="relative shrink-0 mt-0.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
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
                            className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-surface-elevated"
                          />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink-primary">
                            {item.actor.nickname}
                          </span>
                          <Badge variant={meta.variant}>
                            <Icon className="h-3 w-3" />
                            {meta.label}
                          </Badge>
                          <span className="text-[11px] text-ink-muted">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>

                        {item.type === 'mention' && (
                          <>
                            {item.commentId ? (
                              <>
                                {item.contentPreview && (
                                  <p className="line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/60 px-3 py-1.5 text-sm text-ink-secondary">
                                    {item.contentPreview}
                                  </p>
                                )}
                                {(item.post?.contentPreview ||
                                  item.post?.contentWarning?.trim()) && (
                                  <ProtectedSummaryText
                                    prefix="原动态："
                                    text={item.post?.contentPreview}
                                    contentWarning={item.post?.contentWarning}
                                    className="block truncate text-xs text-ink-muted"
                                  />
                                )}
                              </>
                            ) : (
                              (item.post?.contentWarning?.trim() ||
                                item.contentPreview ||
                                item.post?.contentPreview) && (
                                <ProtectedSummaryText
                                  variant="box"
                                  text={
                                    item.contentPreview ||
                                    item.post?.contentPreview
                                  }
                                  contentWarning={item.post?.contentWarning}
                                />
                              )
                            )}
                          </>
                        )}

                        {item.type === 'comment' && (
                          <>
                            {item.contentPreview && (
                              <p className="line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/60 px-3 py-1.5 text-sm text-ink-secondary">
                                {item.contentPreview}
                              </p>
                            )}
                            {(item.post?.contentPreview ||
                              item.post?.contentWarning?.trim()) && (
                              <ProtectedSummaryText
                                prefix="原动态："
                                text={item.post?.contentPreview}
                                contentWarning={item.post?.contentWarning}
                                className="block truncate text-xs text-ink-muted"
                              />
                            )}
                          </>
                        )}

                        {item.type === 'like' && (
                          <ProtectedSummaryText
                            text={
                              item.post?.contentPreview || item.contentPreview
                            }
                            contentWarning={item.post?.contentWarning}
                            fallback="你的动态"
                            className="block truncate text-xs text-ink-muted"
                          />
                        )}

                        {item.type === 'repost' && (
                          <ProtectedSummaryText
                            text={
                              item.post?.contentPreview || item.contentPreview
                            }
                            contentWarning={item.post?.contentWarning}
                            fallback="你的动态"
                            className="block truncate text-xs text-ink-muted"
                          />
                        )}

                        {item.type === 'quote' &&
                          (item.post?.contentWarning?.trim() ||
                          item.contentPreview ||
                          item.post?.contentPreview ? (
                            <ProtectedSummaryText
                              variant="box"
                              text={
                                item.contentPreview || item.post?.contentPreview
                              }
                              contentWarning={item.post?.contentWarning}
                            />
                          ) : (
                            <p className="truncate text-xs text-ink-muted">
                              {item.post?.imageUrl
                                ? '引用了你的动态（含图片）'
                                : '引用了你的动态'}
                            </p>
                          ))}

                        {item.type === 'follow' && (
                          <p className="text-xs text-ink-muted">
                            点击查看 TA 的个人主页
                          </p>
                        )}

                        {isDeletedPost && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <p className="text-[11px] text-ink-muted">
                              原动态已被删除
                            </p>
                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  const marked =
                                    await markSingleNotificationRead(item);
                                  if (marked) {
                                    onToast?.('原动态已被删除，已标为已读');
                                  }
                                }}
                                className="rounded-full border border-line-strong bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                              >
                                标为已读
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {item.post?.imageUrl && (
                      <ProtectedThumbnail
                        src={item.post.imageUrl}
                        alt={item.post.contentPreview || '动态配图'}
                        isSensitive={Boolean(item.post.isSensitive)}
                        hasContentWarning={Boolean(
                          item.post.contentWarning?.trim(),
                        )}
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
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>通知设置</DialogTitle>
            <DialogDescription>
              按类型与关注关系管理互动提醒，关闭后仅拦截新通知，不影响已有记录。
            </DialogDescription>
          </DialogHeader>

          {loadingPreferences ? (
            <div className="flex h-44 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
            </div>
          ) : preferencesError ? (
            <div className="mt-4 space-y-3">
              <Banner variant="danger" className="rounded-2xl px-4">
                {preferencesError}
              </Banner>
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadPreferences()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新加载
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-line-subtle bg-surface-subtle p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface text-accent-text">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink-primary">
                        仅接收我关注的人的通知
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                        开启后仅接收你已关注用户的互动提醒，未关注用户产生的新互动与关注提醒将不会推送。
                      </p>
                    </div>
                  </div>
                  <PreferenceSwitch
                    checked={preferences.onlyFromFollowing}
                    disabled={savingPreferences}
                    label="仅接收我关注的人的通知"
                    onToggle={() =>
                      void handleTogglePreference('onlyFromFollowing')
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <p className="px-1 text-xs font-semibold text-ink-muted">
                  通知类型
                </p>
                <div className="divide-y divide-line-subtle rounded-2xl border border-line-subtle bg-surface">
                  {PREFERENCE_TYPE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink-primary">
                              {item.label}
                            </p>
                            <p className="truncate text-xs text-ink-muted">
                              {item.description}
                            </p>
                          </div>
                        </div>
                        <PreferenceSwitch
                          checked={preferences[item.key]}
                          disabled={savingPreferences}
                          label={item.label}
                          onToggle={() => void handleTogglePreference(item.key)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
                <span>
                  {savingPreferences
                    ? '正在保存设置...'
                    : '修改将自动保存并即时生效'}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSettingsOpen(false)}
                  className="h-8 rounded-full px-4 text-xs"
                >
                  完成
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
