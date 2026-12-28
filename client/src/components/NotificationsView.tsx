import {
  AtSign,
  BarChart3,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Filter,
  Heart,
  History,
  Layers,
  Loader2,
  MessageCircle,
  Pencil,
  Quote,
  RefreshCw,
  Repeat2,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import {
  ProtectedSummaryText,
  ProtectedThumbnail,
} from '@/components/ContentProtectionPrimitives';
import { LazyDialogBoundary } from '@/components/LazyBoundaries';
import { LoadMoreFooter } from '@/components/LoadMoreFooter';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type { ShowToastFn } from '@/components/ui/toast';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import type {
  NotificationActorSummary,
  NotificationFilteredReason,
  NotificationItem,
  NotificationType,
  UnreadByType,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  applyNotificationReadEvent,
  formatGroupedActorsHeadline,
  getNotificationInlineActors,
  getNotificationItemKey,
  isGroupedNotificationCard,
  mergeIncomingNotification,
} from '@/lib/notificationGrouping';
import {
  approveFilteredNotification,
  clearFilteredNotifications,
  dismissFilteredNotification,
  listNotificationGroupActors,
  listNotifications,
  markNotificationsRead,
} from '@/lib/notificationsApi';
import { realtimeClient } from '@/lib/realtime';
import {
  createDebouncedTask,
  resolveIncomingNotificationUnreadCount,
  shouldSyncNotificationUnread,
} from '@/lib/realtime-unread-sync';
import { muteThread, unmuteThread } from '@/lib/safetyApi';
import {
  emitSafetySync,
  isBulkSafetyImportAction,
  isModerationListSafetyAction,
  isMutedWordSafetyAction,
  isThreadMuteSafetyAction,
  useSafetySync,
} from '@/lib/safetySync';
import { approveFollowRequest, rejectFollowRequest } from '@/lib/userApi';
import { cn, formatRelativeTime } from '@/lib/utils';

const loadConfirmDialog = () => import('@/components/ConfirmDialog');
const loadNotificationPreferencesDialog = () =>
  import('@/components/NotificationPreferencesDialog');

const LazyConfirmDialog = React.lazy(() =>
  loadConfirmDialog().then((m) => ({ default: m.ConfirmDialog })),
);

const LazyNotificationPreferencesDialog = React.lazy(() =>
  loadNotificationPreferencesDialog().then((m) => ({
    default: m.NotificationPreferencesDialog,
  })),
);

type FilterType = 'all' | 'filtered' | NotificationType;

interface NotificationsViewProps {
  currentUserId?: string | null;
  onUnreadUpdated: (unreadCount: number) => void;
  onOpenPost: (
    postId: string,
    options?: { commentId?: string | null; openHistory?: boolean },
  ) => void;
  onOpenUserProfile: (userId: string) => void;
  onOpenSafetyLists?: (tab?: SafetyListsTab) => void;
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
  { value: 'new_post', label: '新帖订阅' },
  { value: 'poll', label: '投票结果' },
  { value: 'post_edit', label: '动态编辑' },
  { value: 'report_resolved', label: '举报结果' },
  { value: 'follow_request', label: '关注申请' },
  { value: 'filtered', label: '已过滤' },
];

const FILTERED_REASON_LABELS: Record<NotificationFilteredReason, string> = {
  not_following: '未关注的人',
  not_follower: '非粉丝',
  new_account: '新注册账号',
  no_avatar: '无自定义头像',
};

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
  new_post: {
    title: '暂无新帖订阅提醒',
    description:
      '在已关注账号的主页点击铃铛开启订阅后，TA 发布新动态时会在这里第一时间提醒你',
  },
  poll: {
    title: '暂无投票结果提醒',
    description: '你发起或参与的投票截止后，最终结果提醒会第一时间出现在这里',
  },
  post_edit: {
    title: '暂无动态编辑提醒',
    description:
      '你转发或收藏的动态被原作者编辑后，更新提醒会第一时间出现在这里',
  },
  report_resolved: {
    title: '暂无举报处理结果',
    description:
      '你提交的内容或账号举报经管理员审核结案后，处理结果提醒会第一时间出现在这里',
  },
  follow_request: {
    title: '暂无待审批关注申请',
    description: '开启私密账号后，新的关注申请会出现在这里等待你的批准或拒绝',
  },
  filtered: {
    title: '暂无已过滤通知',
    description:
      '命中“移入已过滤”策略的低信任来源提醒会收纳在这里，方便你随时审阅放行或忽略',
  },
};

const EMPTY_UNREAD_BY_TYPE: UnreadByType = {
  comment: 0,
  like: 0,
  follow: 0,
  follow_request: 0,
  mention: 0,
  repost: 0,
  quote: 0,
  new_post: 0,
  poll: 0,
  post_edit: 0,
  report_resolved: 0,
};

function getTypeMeta(
  type: NotificationType,
  commentId?: string | null,
  isOwnPoll?: boolean,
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
    case 'follow_request':
      return {
        label: '申请关注你',
        icon: UserCheck,
        variant: 'info',
      };
    case 'new_post':
      return {
        label: '发布了新动态',
        icon: Bell,
        variant: 'info',
      };
    case 'poll':
      return {
        label: isOwnPoll ? '你发起的投票已结束' : '你参与的投票已结束',
        icon: BarChart3,
        variant: 'info',
      };
    case 'post_edit':
      return {
        label: '编辑了你转发或收藏的动态',
        icon: Pencil,
        variant: 'info',
      };
    case 'report_resolved':
      return {
        label: '举报处理结果已更新',
        icon: ShieldCheck,
        variant: 'info',
      };
  }
}

interface ExpandedGroupState {
  expanded: boolean;
  actors: NotificationActorSummary[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  loadedRemote: boolean;
  error: string | null;
}

const EXPANDED_ACTORS_PAGE_SIZE = 20;

const BOXED_PREVIEW_FALLBACKS: Record<
  'quote' | 'new_post' | 'post_edit',
  { defaultText: string; withImageText: string }
> = {
  quote: {
    defaultText: '引用了你的动态',
    withImageText: '引用了你的动态（含图片）',
  },
  new_post: {
    defaultText: '发布了新动态',
    withImageText: '发布了新动态（含图片）',
  },
  post_edit: {
    defaultText: '编辑了你转发或收藏的动态',
    withImageText: '编辑了你转发或收藏的动态（含图片）',
  },
};

function renderCommentNotificationPreview(item: NotificationItem) {
  return (
    <>
      {item.contentPreview && (
        <p className="line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/60 px-3 py-1.5 text-sm text-ink-secondary">
          {item.contentPreview}
        </p>
      )}
      {(item.post?.contentPreview || item.post?.contentWarning?.trim()) && (
        <ProtectedSummaryText
          prefix="原动态："
          text={item.post?.contentPreview}
          contentWarning={item.post?.contentWarning}
          className="block truncate text-xs text-ink-muted"
        />
      )}
    </>
  );
}

function renderBoxedNotificationPreview(
  item: NotificationItem,
  fallback?: { defaultText: string; withImageText: string },
) {
  if (
    item.post?.contentWarning?.trim() ||
    item.contentPreview ||
    item.post?.contentPreview
  ) {
    return (
      <ProtectedSummaryText
        variant="box"
        text={item.contentPreview || item.post?.contentPreview}
        contentWarning={item.post?.contentWarning}
      />
    );
  }
  if (!fallback) return null;
  return (
    <p className="truncate text-xs text-ink-muted">
      {item.post?.imageUrl ? fallback.withImageText : fallback.defaultText}
    </p>
  );
}

function NotificationPreview({
  item,
  isGrouped,
  actorCount,
}: {
  item: NotificationItem;
  isGrouped: boolean;
  actorCount: number;
}) {
  switch (item.type) {
    case 'mention':
      return item.commentId
        ? renderCommentNotificationPreview(item)
        : renderBoxedNotificationPreview(item);
    case 'comment':
      return renderCommentNotificationPreview(item);
    case 'like':
    case 'repost':
      return (
        <ProtectedSummaryText
          text={item.post?.contentPreview || item.contentPreview}
          contentWarning={item.post?.contentWarning}
          fallback="你的动态"
          className="block truncate text-xs text-ink-muted"
        />
      );
    case 'quote':
    case 'new_post':
    case 'post_edit':
      return renderBoxedNotificationPreview(
        item,
        BOXED_PREVIEW_FALLBACKS[item.type],
      );
    case 'poll':
      return (
        <>
          <ProtectedSummaryText
            variant="box"
            text={item.contentPreview || '投票已结束，点击查看最终结果'}
            contentWarning={item.post?.contentWarning}
          />
          {(item.post?.contentPreview || item.post?.contentWarning?.trim()) && (
            <ProtectedSummaryText
              prefix="原动态："
              text={item.post?.contentPreview}
              contentWarning={item.post?.contentWarning}
              className="block truncate text-xs text-ink-muted"
            />
          )}
        </>
      );
    case 'follow':
      return (
        <p className="text-xs text-ink-muted">
          {isGrouped
            ? `共 ${actorCount} 位新粉丝，点击展开查看或进入主页`
            : item.contentPreview === '通过了你的关注申请'
              ? '已通过你的关注申请，点击查看 TA 的个人主页'
              : '点击查看 TA 的个人主页'}
        </p>
      );
    case 'follow_request':
      return (
        <p className="line-clamp-2 text-xs text-ink-secondary">
          {item.actor.bio?.trim() || '请求关注你，批准后可查看你的仅关注者动态'}
        </p>
      );
    case 'report_resolved':
      return (
        <p className="line-clamp-2 rounded-xl border border-line-subtle bg-surface-muted/60 px-3 py-1.5 text-xs text-ink-secondary">
          {item.contentPreview ||
            '你的举报已有新的处理结果，点击前往安全中心查看详情'}
        </p>
      );
  }
}

export function NotificationsView({
  currentUserId,
  onUnreadUpdated,
  onOpenPost,
  onOpenUserProfile,
  onOpenSafetyLists,
  onToast,
}: NotificationsViewProps) {
  const [filter, setFilter] = React.useState<FilterType>('all');
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [unreadByType, setUnreadByType] =
    React.useState<UnreadByType>(EMPTY_UNREAD_BY_TYPE);
  const [filteredCount, setFilteredCount] = React.useState(0);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [markingCategory, setMarkingCategory] = React.useState(false);
  const [clearingFiltered, setClearingFiltered] = React.useState(false);
  const [clearFilteredDialogOpen, setClearFilteredDialogOpen] =
    React.useState(false);
  const [clearFilteredError, setClearFilteredError] = React.useState<
    string | null
  >(null);
  const [filteredActionBusyIds, setFilteredActionBusyIds] = React.useState<
    Record<string, 'approve' | 'dismiss'>
  >({});
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [requestActionBusyIds, setRequestActionBusyIds] = React.useState<
    Record<string, 'approve' | 'reject'>
  >({});
  const [requestDecisions, setRequestDecisions] = React.useState<
    Record<string, 'approved' | 'rejected'>
  >({});
  const [mutingThreadId, setMutingThreadId] = React.useState<string | null>(
    null,
  );
  const [undoingThreadMute, setUndoingThreadMute] = React.useState(false);
  const [lastMutedThread, setLastMutedThread] = React.useState<{
    rootPostId: string;
    isSeries: boolean;
  } | null>(null);
  const [expandedGroups, setExpandedGroups] = React.useState<
    Record<string, ExpandedGroupState>
  >({});
  const isMountedRef = React.useRef(true);
  const markingIdsRef = React.useRef<Set<string>>(new Set());
  const allReadVersionRef = React.useRef(0);
  const categoryReadVersionRef = React.useRef<
    Partial<Record<NotificationType, number>>
  >({});
  const confirmedReadIdsRef = React.useRef<Set<string>>(new Set());
  const confirmedReadGroupKeysRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const createNotificationsPageFetcher = React.useCallback(
    (selectedFilter: FilterType) =>
      async (offset: number, limit: number, isCurrent: () => boolean) => {
        const res = await listNotifications({
          type: selectedFilter,
          limit,
          offset,
        });
        if (isMountedRef.current && isCurrent()) {
          setUnreadCount(res.unreadCount);
          setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
          if (typeof res.filteredCount === 'number') {
            setFilteredCount(res.filteredCount);
          }
          onUnreadUpdated(res.unreadCount);
        }
        return {
          items: res.notifications,
          total: res.total,
        };
      },
    [onUnreadUpdated],
  );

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
    setTotal: setNotificationsTotal,
  } = usePaginatedList<NotificationItem>({
    pageSize: 50,
    initialLoading: true,
    getId: getNotificationItemKey,
    defaultErrorMessage: '加载通知失败，请稍后重试',
    fetchPage: createNotificationsPageFetcher(filter),
  });

  const notificationsRef = React.useRef<NotificationItem[]>(notifications);
  notificationsRef.current = notifications;

  const loadNotifications = React.useCallback(
    async (selectedFilter: FilterType) => {
      setActionError(null);
      notificationsRef.current = [];
      await loadInitialNotifications(
        createNotificationsPageFetcher(selectedFilter),
      );
    },
    [createNotificationsPageFetcher, loadInitialNotifications],
  );

  const refreshNotificationsSilently = React.useCallback(
    async (selectedFilter: FilterType) => {
      await refreshSilentNotifications(
        createNotificationsPageFetcher(selectedFilter),
      );
    },
    [createNotificationsPageFetcher, refreshSilentNotifications],
  );

  // Initial load preserves unread red dots on category tabs
  React.useEffect(() => {
    loadNotifications('all');
  }, [loadNotifications]);

  React.useEffect(() => {
    const debouncedRefresh = createDebouncedTask(() => {
      void refreshNotificationsSilently(filter);
    });
    const unsubscribe = realtimeClient.subscribe((event) => {
      if (event.type === 'connected') {
        if (event.reconnected) {
          debouncedRefresh.cancel();
          void refreshNotificationsSilently(filter);
        }
      } else if (event.type === 'notification:new') {
        if (typeof event.unreadCount === 'number') {
          setUnreadCount(event.unreadCount);
          onUnreadUpdated(event.unreadCount);
        } else {
          setUnreadCount((prev) =>
            resolveIncomingNotificationUnreadCount(prev, event),
          );
        }
        if (event.unreadByType) {
          setUnreadByType(event.unreadByType);
        } else {
          const notifType = event.notification.type;
          setUnreadByType((prev) => ({
            ...prev,
            [notifType]: (prev[notifType] ?? 0) + 1,
          }));
        }
        if (shouldSyncNotificationUnread(event)) {
          debouncedRefresh.schedule();
        }
        if (filter === 'all' || filter === event.notification.type) {
          const result = mergeIncomingNotification(
            notificationsRef.current,
            event.notification,
          );
          notificationsRef.current = result.items;
          setNotifications(result.items);
          if (!result.mergedIntoExisting) {
            setNotificationsTotal((prev) => prev + 1);
          }
          if (result.groupKey) {
            setExpandedGroups((prev) => {
              const groupState = prev[result.groupKey];
              if (!groupState) return prev;
              const incomingActor = event.notification.actor;
              const exists = groupState.actors.some(
                (a) => a.id === incomingActor.id,
              );
              const nextActors = [
                incomingActor,
                ...groupState.actors.filter((a) => a.id !== incomingActor.id),
              ];
              return {
                ...prev,
                [result.groupKey]: {
                  ...groupState,
                  actors: nextActors,
                  total: exists ? groupState.total : groupState.total + 1,
                },
              };
            });
          }
        }
      } else if (event.type === 'notification:read') {
        debouncedRefresh.cancel();
        setUnreadCount(event.unreadCount);
        if (event.unreadByType) {
          setUnreadByType(event.unreadByType);
        } else if (event.all) {
          setUnreadByType(EMPTY_UNREAD_BY_TYPE);
        }
        onUnreadUpdated(event.unreadCount);
        if (event.all) {
          allReadVersionRef.current += 1;
        } else if (event.category) {
          categoryReadVersionRef.current[event.category] =
            (categoryReadVersionRef.current[event.category] ?? 0) + 1;
        } else if (event.groupKey) {
          confirmedReadGroupKeysRef.current.add(event.groupKey);
        }
        if (event.ids && event.ids.length > 0) {
          for (const id of event.ids) {
            confirmedReadIdsRef.current.add(id);
          }
        }
        if (
          event.all ||
          event.category ||
          event.groupKey ||
          (event.ids && event.ids.length > 0)
        ) {
          const nextItems = applyNotificationReadEvent(
            notificationsRef.current,
            event,
          );
          notificationsRef.current = nextItems;
          setNotifications(nextItems);
        }
      }
    });
    return () => {
      debouncedRefresh.cancel();
      unsubscribe();
    };
  }, [
    filter,
    onUnreadUpdated,
    refreshNotificationsSilently,
    setNotifications,
    setNotificationsTotal,
  ]);

  useSafetySync((event) => {
    if (
      isMutedWordSafetyAction(event.action) ||
      isThreadMuteSafetyAction(event.action) ||
      isModerationListSafetyAction(event.action) ||
      isBulkSafetyImportAction(event.action)
    ) {
      if (
        event.action === 'thread_unmute' &&
        event.rootPostId &&
        lastMutedThread?.rootPostId === event.rootPostId
      ) {
        setLastMutedThread(null);
      }
      void refreshNotificationsSilently(filter);
    }
  });

  const handleMuteThreadFromNotification = async (item: NotificationItem) => {
    if (!item.post || mutingThreadId) return;
    const targetPostId = item.post.id;
    const isSeries = Boolean(
      item.post.threadCount && item.post.threadCount > 1,
    );
    setMutingThreadId(item.id);
    setActionError(null);
    try {
      const res = await muteThread(targetPostId);
      if (!isMountedRef.current) return;
      setNotifications((prev) =>
        prev.filter((n) => {
          if (!n.post) return true;
          const nRootId = n.post.threadRootId ?? n.post.id;
          return nRootId !== res.rootPostId && n.post.id !== targetPostId;
        }),
      );
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
      setLastMutedThread({ rootPostId: res.rootPostId, isSeries });
      emitSafetySync({
        userId: '',
        action: 'thread_mute',
        rootPostId: res.rootPostId,
        postId: targetPostId,
        unreadCount: res.unreadCount,
        unreadByType: res.unreadByType,
      });
      onToast?.('已静音此对话通知');
    } catch (err) {
      if (!isMountedRef.current) return;
      setActionError(
        err instanceof ApiError ? err.message : '静音对话失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setMutingThreadId(null);
      }
    }
  };

  const handleUndoMuteThread = async () => {
    if (!lastMutedThread || undoingThreadMute) return;
    const targetRootId = lastMutedThread.rootPostId;
    setUndoingThreadMute(true);
    setActionError(null);
    try {
      const res = await unmuteThread(targetRootId);
      if (!isMountedRef.current) return;
      setLastMutedThread(null);
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
      emitSafetySync({
        userId: '',
        action: 'thread_unmute',
        rootPostId: res.rootPostId,
        postId: targetRootId,
        unreadCount: res.unreadCount,
        unreadByType: res.unreadByType,
      });
      onToast?.('已取消静音此对话通知');
      void refreshNotificationsSilently(filter);
    } catch (err) {
      if (!isMountedRef.current) return;
      setActionError(
        err instanceof ApiError ? err.message : '取消静音失败，请稍后重试',
      );
    } finally {
      if (isMountedRef.current) {
        setUndoingThreadMute(false);
      }
    }
  };

  const handleSelectFilter = async (nextFilter: FilterType) => {
    setFilter(nextFilter);
    setExpandedGroups({});
    await loadNotifications(nextFilter);
  };

  const handleMarkCategoryRead = async () => {
    if (
      filter === 'all' ||
      filter === 'filtered' ||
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
      const res = await markNotificationsRead({ type: targetCategory });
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
      const res = await markNotificationsRead({ all: true });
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
      if (filter === 'filtered' || item.filteredReason) {
        return false;
      }
      if (item.isRead) return true;
      const itemKey = getNotificationItemKey(item);
      if (markingIdsRef.current.has(itemKey)) return false;

      markingIdsRef.current.add(itemKey);
      const startAllVersion = allReadVersionRef.current;
      const startCategoryVersion =
        categoryReadVersionRef.current[item.type] ?? 0;
      confirmedReadIdsRef.current.delete(item.id);
      confirmedReadGroupKeysRef.current.delete(itemKey);

      setActionError(null);
      setNotifications((prev) =>
        prev.map((n) =>
          getNotificationItemKey(n) === itemKey ? { ...n, isRead: true } : n,
        ),
      );

      const useGroupRead =
        Boolean(item.groupKey) &&
        (isGroupedNotificationCard(item) || (item.notificationCount ?? 1) > 1);

      try {
        const res = await markNotificationsRead(
          useGroupRead && item.groupKey
            ? { groupKey: item.groupKey }
            : { ids: [item.id] },
        );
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
          confirmedReadGroupKeysRef.current.has(itemKey) ||
          confirmedReadIdsRef.current.has(item.id);
        if (wasConfirmedRead) {
          return true;
        }
        setNotifications((prev) =>
          prev.map((n) =>
            getNotificationItemKey(n) === itemKey ? { ...n, isRead: false } : n,
          ),
        );
        setActionError(err instanceof ApiError ? err.message : '标记已读失败');
        return false;
      } finally {
        markingIdsRef.current.delete(itemKey);
      }
    },
    [filter, onUnreadUpdated, setNotifications],
  );

  const fetchGroupActorsPage = React.useCallback(
    async (groupKey: string, offset: number, append: boolean) => {
      setExpandedGroups((prev) => {
        const current = prev[groupKey];
        if (!current) return prev;
        return {
          ...prev,
          [groupKey]: {
            ...current,
            loading: !append,
            loadingMore: append,
            error: null,
          },
        };
      });

      try {
        const res = await listNotificationGroupActors(groupKey, {
          limit: EXPANDED_ACTORS_PAGE_SIZE,
          offset,
        });
        if (!isMountedRef.current) return;
        setExpandedGroups((prev) => {
          const current = prev[groupKey];
          if (!current) return prev;
          const mergedActors = append
            ? [
                ...current.actors,
                ...res.actors.filter(
                  (incoming) =>
                    !current.actors.some((a) => a.id === incoming.id),
                ),
              ]
            : res.actors;
          return {
            ...prev,
            [groupKey]: {
              ...current,
              actors: mergedActors,
              total: res.total,
              hasMore: res.hasMore,
              loading: false,
              loadingMore: false,
              loadedRemote: true,
              error: null,
            },
          };
        });
      } catch (err) {
        if (!isMountedRef.current) return;
        setExpandedGroups((prev) => {
          const current = prev[groupKey];
          if (!current) return prev;
          return {
            ...prev,
            [groupKey]: {
              ...current,
              loading: false,
              loadingMore: false,
              error:
                err instanceof ApiError
                  ? err.message
                  : '加载互动用户列表失败，请稍后重试',
            },
          };
        });
      }
    },
    [],
  );

  const toggleExpandGroup = React.useCallback(
    (item: NotificationItem) => {
      const groupKey = getNotificationItemKey(item);
      const inlineActors = getNotificationInlineActors(item);
      const actorCount = Math.max(item.actorCount ?? 1, inlineActors.length);
      const existing = expandedGroups[groupKey];

      if (existing?.expanded) {
        setExpandedGroups((prev) => {
          const current = prev[groupKey];
          if (!current) return prev;
          return {
            ...prev,
            [groupKey]: { ...current, expanded: false },
          };
        });
        return;
      }

      const needsRemoteFetch =
        Boolean(item.groupKey) &&
        (Boolean(item.hasMoreActors) || actorCount > inlineActors.length) &&
        !existing?.loadedRemote;

      setExpandedGroups((prev) => ({
        ...prev,
        [groupKey]: existing
          ? { ...existing, expanded: true, error: null }
          : {
              expanded: true,
              actors: inlineActors,
              total: actorCount,
              hasMore: Boolean(item.hasMoreActors),
              loading: needsRemoteFetch,
              loadingMore: false,
              loadedRemote: !needsRemoteFetch,
              error: null,
            },
      }));

      if (needsRemoteFetch && item.groupKey) {
        void fetchGroupActorsPage(item.groupKey, 0, false);
      }
    },
    [expandedGroups, fetchGroupActorsPage],
  );

  const handleFollowRequestDecision = async (
    item: NotificationItem,
    decision: 'approve' | 'reject',
  ) => {
    const requesterId = item.actor.id;
    if (requestActionBusyIds[requesterId]) return;

    setActionError(null);
    setRequestActionBusyIds((prev) => ({
      ...prev,
      [requesterId]: decision,
    }));

    try {
      const res =
        decision === 'approve'
          ? await approveFollowRequest(requesterId)
          : await rejectFollowRequest(requesterId);
      if (!isMountedRef.current) return;

      const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
      setRequestDecisions((prev) => ({
        ...prev,
        [requesterId]: nextStatus,
      }));
      setNotifications((prev) =>
        prev.map((n) =>
          n.type === 'follow_request' && n.actor.id === requesterId
            ? {
                ...n,
                isRead: true,
                followRequestStatus:
                  decision === 'approve' ? 'approved' : 'resolved',
              }
            : n,
        ),
      );
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);

      if (decision === 'approve') {
        onToast?.(
          res.alreadyHandled
            ? '该关注申请此前已处理'
            : `已通过 ${item.actor.nickname} 的关注申请`,
          'success',
        );
      } else {
        onToast?.(
          res.alreadyHandled
            ? '该关注申请此前已处理'
            : `已拒绝 ${item.actor.nickname} 的关注申请`,
          'info',
        );
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : '处理关注申请失败，请稍后重试';
      setActionError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setRequestActionBusyIds((prev) => {
          if (!(requesterId in prev)) return prev;
          const { [requesterId]: _removed, ...rest } = prev;
          return rest;
        });
      }
    }
  };

  const runFilteredNotificationAction = async <
    TRes extends { filteredCount: number },
  >(
    item: NotificationItem,
    action: 'approve' | 'dismiss',
    options: {
      execute: (id: string) => Promise<TRes>;
      onSuccess: (res: TRes) => void;
      fallbackErrorMessage: string;
    },
  ) => {
    if (filteredActionBusyIds[item.id] || clearingFiltered) return;
    setActionError(null);
    setFilteredActionBusyIds((prev) => ({
      ...prev,
      [item.id]: action,
    }));

    try {
      const res = await options.execute(item.id);
      if (!isMountedRef.current) return;
      setNotifications((prev) => prev.filter((n) => n.id !== item.id));
      setNotificationsTotal((prev) => Math.max(0, prev - 1));
      setFilteredCount(res.filteredCount);
      options.onSuccess(res);
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : options.fallbackErrorMessage;
      setActionError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setFilteredActionBusyIds((prev) => {
          if (!(item.id in prev)) return prev;
          const { [item.id]: _removed, ...rest } = prev;
          return rest;
        });
      }
    }
  };

  const handleApproveFilteredNotification = (item: NotificationItem) =>
    runFilteredNotificationAction(item, 'approve', {
      execute: (id) => approveFilteredNotification(id),
      onSuccess: (res) => {
        setUnreadCount(res.unreadCount);
        setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
        onUnreadUpdated(res.unreadCount);
        onToast?.('已放行至主通知列表', 'success');
      },
      fallbackErrorMessage: '放行通知失败，请稍后重试',
    });

  const handleDismissFilteredNotification = (item: NotificationItem) =>
    runFilteredNotificationAction(item, 'dismiss', {
      execute: (id) => dismissFilteredNotification(id),
      onSuccess: () => {
        onToast?.('已忽略该通知', 'info');
      },
      fallbackErrorMessage: '忽略通知失败，请稍后重试',
    });

  const handleOpenClearFilteredDialog = () => {
    if (
      clearingFiltered ||
      (filteredCount === 0 && notifications.length === 0)
    ) {
      return;
    }
    setClearFilteredError(null);
    setClearFilteredDialogOpen(true);
  };

  const handleClearAllFiltered = async () => {
    if (
      clearingFiltered ||
      (filteredCount === 0 && notifications.length === 0)
    ) {
      return;
    }
    setClearingFiltered(true);
    setClearFilteredError(null);
    setActionError(null);
    try {
      await clearFilteredNotifications();
      if (!isMountedRef.current) return;
      setNotifications([]);
      setNotificationsTotal(0);
      setFilteredCount(0);
      setClearFilteredDialogOpen(false);
      onToast?.('已清空全部已过滤通知', 'info');
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError
          ? err.message
          : '清空已过滤通知失败，请稍后重试';
      setClearFilteredError(msg);
      onToast?.(msg, 'error');
    } finally {
      if (isMountedRef.current) {
        setClearingFiltered(false);
      }
    }
  };

  const handleOpenNotification = async (item: NotificationItem) => {
    const isFilteredItem =
      filter === 'filtered' || Boolean(item.filteredReason);
    const isDeletedPost =
      item.type !== 'follow' &&
      item.type !== 'follow_request' &&
      item.type !== 'report_resolved' &&
      !item.post;
    if (isDeletedPost) {
      if (isFilteredItem) {
        onToast?.('原动态已被删除，无法跳转查看');
        return;
      }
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

    if (!isFilteredItem) {
      void markSingleNotificationRead(item);
    }

    if (item.type === 'follow' && isGroupedNotificationCard(item)) {
      toggleExpandGroup(item);
      return;
    }

    if (item.type === 'report_resolved') {
      onOpenSafetyLists?.('reports');
      return;
    }

    if (item.type === 'follow' || item.type === 'follow_request') {
      onOpenUserProfile(item.actor.id);
    } else if (item.post?.id) {
      const openOptions: { commentId?: string | null; openHistory?: boolean } =
        {};
      if (item.commentId) {
        openOptions.commentId = item.commentId;
      }
      if (item.type === 'post_edit') {
        openOptions.openHistory = true;
      }
      onOpenPost(
        item.post.id,
        Object.keys(openOptions).length > 0 ? openOptions : undefined,
      );
    }
  };

  const handleOpenSettings = () => {
    setSettingsOpen(true);
  };

  const getTabUnreadCount = (tab: FilterType) => {
    if (tab === 'all') return unreadCount;
    if (tab === 'filtered') return 0;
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
          {filter !== 'filtered' && (
            <>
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
            </>
          )}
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

      {/* Category Filter Tabs with Per-Type Unread Red Dots and Neutral Filtered Badge */}
      <div
        role="tablist"
        aria-label="通知分类"
        className="inline-flex flex-wrap gap-1.5 rounded-full border border-line-subtle bg-surface p-1.5 shadow-card"
      >
        {FILTER_TABS.map((tab) => {
          const isFilteredTab = tab.value === 'filtered';
          const tabUnread = getTabUnreadCount(tab.value);
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={filter === tab.value}
              data-testid={`notifications-tab-${tab.value}`}
              onClick={() => handleSelectFilter(tab.value)}
              className={cn(
                'relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition',
                filter === tab.value
                  ? 'bg-accent text-accent-foreground shadow-sm'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
              )}
            >
              <span>{tab.label}</span>
              {isFilteredTab && filteredCount > 0 && (
                <span
                  data-testid="notifications-filtered-count-badge"
                  title={`有 ${filteredCount} 条已过滤通知待审阅`}
                  className={cn(
                    'inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold leading-none',
                    filter === tab.value
                      ? 'bg-white/20 text-accent-foreground'
                      : 'border border-line-strong bg-surface-muted text-ink-secondary',
                  )}
                >
                  {filteredCount > 99 ? '99+' : filteredCount}
                </span>
              )}
              {!isFilteredTab && tabUnread > 0 && (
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

      {filter === 'filtered' && (
        <div
          data-testid="notifications-filtered-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-subtle bg-surface-subtle px-4 py-3 text-xs text-ink-secondary"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <Filter className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
            <span>
              以下通知命中了你的来源过滤规则，已自动隔离且不计入主未读红点。点击“放行”可移回主通知列表，点击“忽略”或“全部清空”将永久移除。
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="notifications-clear-filtered-btn"
            disabled={
              clearingFiltered ||
              (filteredCount === 0 && notifications.length === 0)
            }
            onClick={handleOpenClearFilteredDialog}
            className="h-8 shrink-0 rounded-full border-danger/35 bg-surface px-3.5 text-xs font-semibold text-danger-fg hover:border-danger/60 hover:bg-danger-bg hover:text-danger-fg"
          >
            {clearingFiltered ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            全部清空
          </Button>
        </div>
      )}

      {lastMutedThread && (
        <div
          role="status"
          data-testid="notifications-thread-muted-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/25 bg-accent-soft/70 px-4 py-3 text-xs text-ink-primary"
        >
          <div className="flex items-center gap-2">
            <BellOff className="h-4 w-4 shrink-0 text-accent-text" />
            <span>
              {lastMutedThread.isSeries
                ? '已静音该串联对话的新通知，可在安全名单中随时恢复'
                : '已静音该对话的新通知，可在安全名单中随时恢复'}
            </span>
          </div>
          <button
            type="button"
            disabled={undoingThreadMute}
            data-testid="notifications-undo-mute-thread-btn"
            onClick={() => void handleUndoMuteThread()}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-accent-text transition hover:bg-accent-soft hover:underline disabled:opacity-50"
          >
            {undoingThreadMute && <Loader2 className="h-3 w-3 animate-spin" />}
            撤销
          </button>
        </div>
      )}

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
              const itemKey = getNotificationItemKey(item);
              const isOwnPoll =
                item.type === 'poll' &&
                Boolean(currentUserId && item.actor.id === currentUserId);
              const meta = getTypeMeta(item.type, item.commentId, isOwnPoll);
              const Icon = meta.icon;
              const isDeletedPost =
                item.type !== 'follow' &&
                item.type !== 'follow_request' &&
                item.type !== 'report_resolved' &&
                !item.post;
              const isFollowRequest = item.type === 'follow_request';
              const isFilteredItem =
                filter === 'filtered' || Boolean(item.filteredReason);
              const filteredBusyAction = filteredActionBusyIds[item.id];
              const isFilteredBusy =
                Boolean(filteredBusyAction) || clearingFiltered;
              const filteredReasonLabel = item.filteredReason
                ? FILTERED_REASON_LABELS[item.filteredReason]
                : null;
              const localDecision = requestDecisions[item.actor.id];
              const isRequestPending =
                isFollowRequest &&
                !localDecision &&
                item.followRequestStatus === 'pending';
              const requestBusyAction = requestActionBusyIds[item.actor.id];
              const isRequestBusy = Boolean(requestBusyAction);
              const isGrouped = isGroupedNotificationCard(item);
              const inlineActors = getNotificationInlineActors(item);
              const actorCount = Math.max(
                item.actorCount ?? 1,
                inlineActors.length,
              );
              const stackedActors = inlineActors.slice(0, 4);
              const expandedState = expandedGroups[itemKey];
              const isExpanded = Boolean(expandedState?.expanded);
              const panelId = `notif-group-actors-${itemKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
              const displayTimestamp = item.latestCreatedAt ?? item.createdAt;
              return (
                <li key={itemKey}>
                  <article
                    tabIndex={isDeletedPost ? undefined : 0}
                    role={isDeletedPost ? undefined : 'button'}
                    data-deleted-post={isDeletedPost ? 'true' : undefined}
                    data-grouped-notification={isGrouped ? 'true' : undefined}
                    data-group-key={itemKey}
                    onClick={(e) => {
                      if (
                        (e.target as HTMLElement | null)?.closest(
                          '[data-testid="notification-group-actors-panel"]',
                        )
                      ) {
                        return;
                      }
                      handleOpenNotification(item);
                    }}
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
                      'flex items-start justify-between gap-3 sm:gap-4 rounded-2xl border p-3.5 sm:p-4 transition',
                      isDeletedPost
                        ? item.isRead || isFilteredItem
                          ? 'border-line-subtle bg-surface opacity-70'
                          : 'border-accent/30 bg-surface-elevated opacity-75 shadow-sm'
                        : cn(
                            'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
                            item.isRead || isFilteredItem
                              ? 'border-line-subtle bg-surface hover:border-line-strong hover:bg-surface-subtle'
                              : 'border-accent/30 bg-surface-elevated shadow-sm hover:border-accent/50',
                          ),
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-3.5">
                      {isGrouped ? (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={panelId}
                          aria-label={
                            isExpanded
                              ? '收起互动用户列表'
                              : `展开全部 ${actorCount} 位互动用户`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpandGroup(item);
                          }}
                          className="relative mt-0.5 flex shrink-0 items-center -space-x-2.5 rounded-full py-0.5 pr-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                        >
                          {stackedActors.map((actor, idx) => (
                            <span
                              key={actor.id}
                              style={{ zIndex: stackedActors.length - idx }}
                              className="relative inline-flex rounded-full ring-2 ring-surface-elevated"
                            >
                              <AvatarBadge
                                nickname={actor.nickname}
                                seed={actor.avatarSeed}
                                avatarUrl={actor.avatarUrl}
                                size="sm"
                              />
                            </span>
                          ))}
                          {!item.isRead && (
                            <span
                              role="img"
                              aria-label="未读"
                              className="absolute -left-0.5 -top-0.5 z-20 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-surface-elevated"
                            />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`查看 ${item.actor.nickname} 的主页`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isFilteredItem) {
                              void markSingleNotificationRead(item);
                            }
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
                          {!item.isRead && !isFilteredItem && (
                            <span
                              role="img"
                              aria-label="未读"
                              className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-surface-elevated"
                            />
                          )}
                        </button>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-bold text-ink-primary">
                              {isGrouped
                                ? formatGroupedActorsHeadline(
                                    inlineActors,
                                    actorCount,
                                  )
                                : item.actor.nickname}
                            </span>
                            <Badge variant={meta.variant}>
                              <Icon className="h-3 w-3" />
                              {meta.label}
                            </Badge>
                            {filteredReasonLabel && (
                              <span
                                data-testid="notification-filtered-reason-badge"
                                className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                              >
                                <ShieldAlert className="h-3 w-3 text-ink-muted" />
                                已过滤：{filteredReasonLabel}
                              </span>
                            )}
                            {item.post?.threadCount &&
                              item.post.threadCount > 1 && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                                  <Layers className="h-3 w-3" />
                                  串联 · 共 {item.post.threadCount} 条
                                </span>
                              )}
                            <span className="text-[11px] text-ink-muted">
                              {formatRelativeTime(displayTimestamp)}
                            </span>
                          </div>
                          {!isFilteredItem &&
                            item.type !== 'follow' &&
                            item.type !== 'follow_request' &&
                            item.post && (
                              <button
                                type="button"
                                disabled={mutingThreadId === item.id}
                                data-testid="notification-mute-thread-btn"
                                aria-label="静音此对话"
                                title="静音此对话通知"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMuteThreadFromNotification(item);
                                }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                              >
                                {mutingThreadId === item.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <BellOff className="h-3 w-3" />
                                )}
                                <span>静音此对话</span>
                              </button>
                            )}
                        </div>

                        <NotificationPreview
                          item={item}
                          isGrouped={isGrouped}
                          actorCount={actorCount}
                        />

                        {isGrouped && (
                          <div className="pt-0.5">
                            <button
                              type="button"
                              data-testid="notification-group-expand-btn"
                              aria-expanded={isExpanded}
                              aria-controls={panelId}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpandGroup(item);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
                            >
                              <Users className="h-3 w-3" />
                              <span>
                                {isExpanded
                                  ? '收起互动名单'
                                  : `展开全部 ${actorCount} 人`}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>

                            {isExpanded && (
                              <section
                                id={panelId}
                                aria-label="互动用户列表"
                                data-testid="notification-group-actors-panel"
                                className="mt-2 rounded-xl border border-line-subtle bg-surface-subtle/80 p-2.5 space-y-2"
                              >
                                {expandedState?.loading ? (
                                  <div className="flex items-center justify-center gap-2 py-3 text-xs text-ink-muted">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-text" />
                                    <span>正在加载完整互动名单...</span>
                                  </div>
                                ) : (
                                  <>
                                    <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                      {(
                                        expandedState?.actors ?? inlineActors
                                      ).map((actor) => (
                                        <li key={actor.id}>
                                          <button
                                            type="button"
                                            data-testid={`notification-group-actor-${actor.id}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              void markSingleNotificationRead(
                                                item,
                                              );
                                              onOpenUserProfile(actor.id);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                          >
                                            <AvatarBadge
                                              nickname={actor.nickname}
                                              seed={actor.avatarSeed}
                                              avatarUrl={actor.avatarUrl}
                                              size="sm"
                                            />
                                            <div className="min-w-0 flex-1">
                                              <p className="truncate text-xs font-semibold text-ink-primary">
                                                {actor.nickname}
                                              </p>
                                              {actor.bio?.trim() && (
                                                <p className="truncate text-[11px] text-ink-muted">
                                                  {actor.bio}
                                                </p>
                                              )}
                                            </div>
                                          </button>
                                        </li>
                                      ))}
                                    </ul>

                                    {expandedState?.error && (
                                      <div className="flex items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/5 px-2.5 py-1.5 text-[11px] text-danger-fg">
                                        <span>{expandedState.error}</span>
                                        {item.groupKey && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (!item.groupKey) return;
                                              const offset =
                                                expandedState.loadedRemote
                                                  ? expandedState.actors.length
                                                  : 0;
                                              void fetchGroupActorsPage(
                                                item.groupKey,
                                                offset,
                                                expandedState.loadedRemote,
                                              );
                                            }}
                                            className="shrink-0 font-semibold underline hover:opacity-80"
                                          >
                                            重试
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {expandedState?.hasMore &&
                                      item.groupKey && (
                                        <div className="flex justify-center pt-0.5">
                                          <button
                                            type="button"
                                            data-testid="notification-group-load-more-actors-btn"
                                            disabled={expandedState.loadingMore}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (!item.groupKey) return;
                                              void fetchGroupActorsPage(
                                                item.groupKey,
                                                expandedState.actors.length,
                                                true,
                                              );
                                            }}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-line-subtle bg-surface px-3 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                                          >
                                            {expandedState.loadingMore && (
                                              <Loader2 className="h-3 w-3 animate-spin" />
                                            )}
                                            <span>
                                              加载更多用户（已显示{' '}
                                              {expandedState.actors.length} /{' '}
                                              {expandedState.total}）
                                            </span>
                                          </button>
                                        </div>
                                      )}
                                  </>
                                )}
                              </section>
                            )}
                          </div>
                        )}

                        {isDeletedPost && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <p className="text-[11px] text-ink-muted">
                              原动态已被删除
                            </p>
                            {!isFilteredItem && !item.isRead && (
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

                    {isFilteredItem && (
                      <div className="flex shrink-0 items-center gap-2 self-center">
                        <Button
                          type="button"
                          size="sm"
                          data-testid={`notification-approve-filtered-${item.id}`}
                          disabled={isFilteredBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleApproveFilteredNotification(item);
                          }}
                          className="h-8 px-3 text-xs"
                        >
                          {filteredBusyAction === 'approve' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          放行
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid={`notification-dismiss-filtered-${item.id}`}
                          disabled={isFilteredBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDismissFilteredNotification(item);
                          }}
                          className="h-8 px-3 text-xs"
                        >
                          {filteredBusyAction === 'dismiss' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <X className="h-3.5 w-3.5" />
                          )}
                          忽略
                        </Button>
                      </div>
                    )}

                    {!isFilteredItem && isFollowRequest && (
                      <div className="flex shrink-0 items-center gap-2 self-center">
                        {isRequestPending ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              data-testid={`notification-approve-request-${item.actor.id}`}
                              disabled={isRequestBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleFollowRequestDecision(
                                  item,
                                  'approve',
                                );
                              }}
                              className="h-8 px-3.5 text-xs"
                            >
                              {requestBusyAction === 'approve' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : null}
                              通过
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              data-testid={`notification-reject-request-${item.actor.id}`}
                              disabled={isRequestBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleFollowRequestDecision(
                                  item,
                                  'reject',
                                );
                              }}
                              className="h-8 px-3.5 text-xs"
                            >
                              {requestBusyAction === 'reject' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : null}
                              拒绝
                            </Button>
                          </>
                        ) : localDecision === 'approved' ||
                          item.followRequestStatus === 'approved' ? (
                          <span
                            data-testid={`notification-request-approved-${item.actor.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text"
                          >
                            <Check className="h-3.5 w-3.5" />
                            已通过
                          </span>
                        ) : (
                          <span
                            data-testid={`notification-request-rejected-${item.actor.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-3 py-1.5 text-xs font-medium text-ink-muted"
                          >
                            <X className="h-3.5 w-3.5" />
                            {localDecision === 'rejected' ? '已拒绝' : '已处理'}
                          </span>
                        )}
                      </div>
                    )}

                    {!isFilteredItem &&
                      item.type === 'post_edit' &&
                      !isDeletedPost &&
                      item.post?.id && (
                        <div className="flex shrink-0 items-center self-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            data-testid="notification-view-edit-diff-btn"
                            data-notification-id={item.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleOpenNotification(item);
                            }}
                            className="h-8 gap-1.5 rounded-full px-3 text-xs font-medium text-accent-text hover:border-accent/50 hover:bg-accent-soft/40"
                          >
                            <History className="h-3.5 w-3.5" />
                            查看改动
                          </Button>
                        </div>
                      )}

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
      {clearFilteredDialogOpen && (
        <LazyDialogBoundary
          resetKeys={[clearFilteredDialogOpen]}
          onClose={() => {
            if (clearingFiltered) return;
            setClearFilteredDialogOpen(false);
            setClearFilteredError(null);
          }}
        >
          <LazyConfirmDialog
            open={clearFilteredDialogOpen}
            onOpenChange={(nextOpen) => {
              if (clearingFiltered) return;
              setClearFilteredDialogOpen(nextOpen);
              if (!nextOpen) {
                setClearFilteredError(null);
              }
            }}
            testId="clear-filtered-confirm-dialog"
            variant="destructive"
            title="确认清空全部已过滤通知？"
            description={`将永久删除当前 ${Math.max(filteredCount, notifications.length)} 条已过滤通知，清空后无法恢复，且不会移回主通知列表。`}
            confirmLabel={clearingFiltered ? '清空中...' : '确认清空'}
            cancelLabel="取消"
            loading={clearingFiltered}
            error={clearFilteredError}
            onConfirm={handleClearAllFiltered}
          />
        </LazyDialogBoundary>
      )}
      {settingsOpen && (
        <LazyDialogBoundary
          resetKeys={[settingsOpen]}
          onClose={() => setSettingsOpen(false)}
        >
          <LazyNotificationPreferencesDialog
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            onOpenUser={(targetUserId) => {
              setSettingsOpen(false);
              onOpenUserProfile(targetUserId);
            }}
            onToast={onToast}
          />
        </LazyDialogBoundary>
      )}
    </div>
  );
}
