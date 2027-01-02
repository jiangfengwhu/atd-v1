import type { ReadingMarker } from '@shared/reading-markers';
import {
  AtSign,
  BarChart3,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Filter,
  Heart,
  History,
  Layers,
  Loader2,
  Mail,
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
import {
  ReadingMarkerDivider,
  ReadingMarkerJumpBanner,
} from '@/components/ReadingMarkerDivider';
import type { SafetyListsTab } from '@/components/SafetyListsDialog';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { NotificationListSkeleton } from '@/components/ui/skeletons';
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
  getReadingMarkers,
  sendReadingMarkersBeacon,
  updateReadingMarkers,
} from '@/lib/markersApi';
import { navigateToPath } from '@/lib/navigation';
import {
  applyUnreadDelta,
  computeDismissUnreadDelta,
  DISMISS_UNDO_DELAY_MS,
  formatDismissUndoBannerMessage,
  getClearNotificationsCopy,
  getNotificationGroupedCount,
  insertNotificationAtIndex,
  shouldUseGroupDismiss,
} from '@/lib/notificationDismissUndo';
import {
  applyNotificationDeletedEvent,
  applyNotificationReadEvent,
  applyNotificationUnreadEvent,
  formatGroupedActorsHeadline,
  getNotificationInlineActors,
  getNotificationItemKey,
  isGroupedNotificationCard,
  mergeIncomingNotification,
} from '@/lib/notificationGrouping';
import {
  approveFilteredNotification,
  clearFilteredNotifications,
  clearNotifications,
  dismissFilteredNotification,
  dismissNotification,
  listNotificationGroupActors,
  listNotifications,
  markNotificationsRead,
  markNotificationsUnread,
} from '@/lib/notificationsApi';
import {
  hasNewerItemsAboveMarker,
  READING_MARKER_SCROLL_UNLOCK_THRESHOLD_PX,
  ReadingMarkerIntersectionController,
  ReadingMarkerTracker,
  resolveReadingMarkerDivider,
  scanPagesForReadingMarker,
} from '@/lib/readingMarkers';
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

export type NotificationsListViewMode =
  'loading' | 'error' | 'empty' | 'loading-more-empty' | 'list';

export function resolveNotificationsListViewMode(params: {
  loading: boolean;
  error: string | null;
  notificationCount: number;
  hasMore: boolean;
  loadingMore: boolean;
}): NotificationsListViewMode {
  if (params.loading) return 'loading';
  if (params.error) return 'error';
  if (
    params.notificationCount === 0 &&
    !params.hasMore &&
    !params.loadingMore
  ) {
    return 'empty';
  }
  if (params.notificationCount === 0 && params.loadingMore) {
    return 'loading-more-empty';
  }
  return 'list';
}

export function shouldAutoLoadMoreNotifications(params: {
  filter: string;
  unreadOnly: boolean;
  notificationCount: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  expectedFilter?: string;
  expectedUnreadOnly?: boolean;
}): boolean {
  if (
    params.expectedFilter !== undefined &&
    params.filter !== params.expectedFilter
  ) {
    return false;
  }
  if (
    params.expectedUnreadOnly !== undefined &&
    params.unreadOnly !== params.expectedUnreadOnly
  ) {
    return false;
  }
  return (
    params.filter !== 'filtered' &&
    params.unreadOnly &&
    params.notificationCount === 0 &&
    params.hasMore &&
    !params.loading &&
    !params.loadingMore
  );
}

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
  { value: 'security_new_device_login', label: '安全提醒' },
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
  security_new_device_login: {
    title: '暂无账号安全提醒',
    description:
      '当检测到近 90 天未登录过的新设备登录你的账号时，站内安全提醒会第一时间出现在这里',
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
  security_new_device_login: 0,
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
        label: commentId ? '赞了你的评论' : '赞了你的动态',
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
    case 'security_new_device_login':
      return {
        label: '检测到新设备登录',
        icon: ShieldAlert,
        variant: 'warning',
      };
  }
}

export interface ExpandedGroupState {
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
      {(item.post?.contentPreview ||
        item.post?.contentWarning?.trim() ||
        Boolean(item.post?.selfLabels?.length)) && (
        <ProtectedSummaryText
          prefix="原动态："
          text={item.post?.contentPreview}
          contentWarning={item.post?.contentWarning}
          selfLabels={item.post?.selfLabels}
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
    item.post?.selfLabels?.length ||
    item.contentPreview ||
    item.post?.contentPreview
  ) {
    return (
      <ProtectedSummaryText
        variant="box"
        text={item.contentPreview || item.post?.contentPreview}
        contentWarning={item.post?.contentWarning}
        selfLabels={item.post?.selfLabels}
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

const NotificationPreview = React.memo(function NotificationPreview({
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
          selfLabels={item.post?.selfLabels}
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
            selfLabels={item.post?.selfLabels}
          />
          {(item.post?.contentPreview ||
            item.post?.contentWarning?.trim() ||
            Boolean(item.post?.selfLabels?.length)) && (
            <ProtectedSummaryText
              prefix="原动态："
              text={item.post?.contentPreview}
              contentWarning={item.post?.contentWarning}
              selfLabels={item.post?.selfLabels}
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
    case 'security_new_device_login':
      return (
        <div
          data-testid="notification-security-new-device-card"
          className="space-y-1 rounded-xl border border-warning-border/60 bg-warning-bg/60 px-3 py-2 text-xs text-warning-fg"
        >
          <p className="leading-relaxed font-medium">
            {item.contentPreview ||
              '检测到新设备登录你的账号，如非本人操作请立即前往账号与安全中心核查下线。'}
          </p>
          <p className="text-[11px] opacity-85">
            点击直达「账号与安全」核查活跃设备与近期登录历史
          </p>
        </div>
      );
  }
});

export interface NotificationListItemProps {
  item: NotificationItem;
  itemKey: string;
  isOwnPoll: boolean;
  isFilteredView: boolean;
  isExpanded: boolean;
  expandedState?: ExpandedGroupState;
  filteredBusyAction?: 'approve' | 'dismiss';
  clearingFiltered: boolean;
  localDecision?: 'approved' | 'rejected';
  requestBusyAction?: 'approve' | 'reject';
  isMutingThread: boolean;
  isMarkingUnread?: boolean;
  isDismissing?: boolean;
  clearingNotifications?: boolean;
  onOpenNotification: (item: NotificationItem) => void;
  onToggleExpandGroup: (item: NotificationItem) => void;
  onMarkSingleRead: (item: NotificationItem) => Promise<boolean>;
  onMarkSingleUnread?: (item: NotificationItem) => Promise<boolean>;
  onDismissNotification?: (item: NotificationItem) => void;
  onOpenUserProfile: (userId: string) => void;
  onMuteThread: (item: NotificationItem) => void;
  onFetchGroupActorsPage: (
    groupKey: string,
    offset: number,
    append: boolean,
  ) => void;
  onApproveFiltered: (item: NotificationItem) => void;
  onDismissFiltered: (item: NotificationItem) => void;
  onFollowRequestDecision: (
    item: NotificationItem,
    decision: 'approve' | 'reject',
  ) => void;
  onToast?: ShowToastFn;
}

export const NotificationListItem = React.memo(function NotificationListItem({
  item,
  itemKey,
  isOwnPoll,
  isFilteredView,
  isExpanded,
  expandedState,
  filteredBusyAction,
  clearingFiltered,
  localDecision,
  requestBusyAction,
  isMutingThread,
  isMarkingUnread = false,
  isDismissing = false,
  clearingNotifications = false,
  onOpenNotification,
  onToggleExpandGroup,
  onMarkSingleRead,
  onMarkSingleUnread,
  onDismissNotification,
  onOpenUserProfile,
  onMuteThread,
  onFetchGroupActorsPage,
  onApproveFiltered,
  onDismissFiltered,
  onFollowRequestDecision,
  onToast,
}: NotificationListItemProps) {
  const meta = getTypeMeta(item.type, item.commentId, isOwnPoll);
  const Icon = meta.icon;
  const isSecurityAlert = item.type === 'security_new_device_login';
  const isDeletedPost =
    item.type !== 'follow' &&
    item.type !== 'follow_request' &&
    item.type !== 'report_resolved' &&
    item.type !== 'security_new_device_login' &&
    !item.post;
  const isFollowRequest = item.type === 'follow_request';
  const isFilteredItem = isFilteredView || Boolean(item.filteredReason);
  const isFilteredBusy = Boolean(filteredBusyAction) || clearingFiltered;
  const filteredReasonLabel = item.filteredReason
    ? FILTERED_REASON_LABELS[item.filteredReason]
    : null;
  const isRequestPending =
    isFollowRequest && !localDecision && item.followRequestStatus === 'pending';
  const isRequestBusy = Boolean(requestBusyAction);
  const isGrouped = isGroupedNotificationCard(item);
  const inlineActors = getNotificationInlineActors(item);
  const actorCount = Math.max(item.actorCount ?? 1, inlineActors.length);
  const stackedActors = inlineActors.slice(0, 4);
  const panelId = React.useMemo(
    () => `notif-group-actors-${itemKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
    [itemKey],
  );
  const displayTimestamp = item.latestCreatedAt ?? item.createdAt;

  const handleArticleClick = React.useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (
        (e.target as HTMLElement | null)?.closest(
          '[data-testid="notification-group-actors-panel"]',
        )
      ) {
        return;
      }
      onOpenNotification(item);
    },
    [item, onOpenNotification],
  );

  const handleArticleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (
        e.target === e.currentTarget &&
        (e.key === 'Enter' || e.key === ' ')
      ) {
        e.preventDefault();
        onOpenNotification(item);
      }
    },
    [item, onOpenNotification],
  );

  const handleToggleExpandClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onToggleExpandGroup(item);
    },
    [item, onToggleExpandGroup],
  );

  const handleActorAvatarClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!isFilteredItem) {
        void onMarkSingleRead(item);
      }
      onOpenUserProfile(item.actor.id);
    },
    [isFilteredItem, item, onMarkSingleRead, onOpenUserProfile],
  );

  const handleMuteThreadClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onMuteThread(item);
    },
    [item, onMuteThread],
  );

  const handleMarkUnreadClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (onMarkSingleUnread) {
        void onMarkSingleUnread(item);
      }
    },
    [item, onMarkSingleUnread],
  );

  const handleDismissNotificationClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onDismissNotification?.(item);
    },
    [item, onDismissNotification],
  );

  const handleActionContainerClick = React.useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
    },
    [],
  );

  const handleActionContainerKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      e.stopPropagation();
    },
    [],
  );

  const handleRetryGroupActors = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!item.groupKey || !expandedState) return;
      const offset = expandedState.loadedRemote
        ? expandedState.actors.length
        : 0;
      onFetchGroupActorsPage(item.groupKey, offset, expandedState.loadedRemote);
    },
    [expandedState, item.groupKey, onFetchGroupActorsPage],
  );

  const handleLoadMoreGroupActors = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!item.groupKey || !expandedState) return;
      onFetchGroupActorsPage(item.groupKey, expandedState.actors.length, true);
    },
    [expandedState, item.groupKey, onFetchGroupActorsPage],
  );

  const handleMarkDeletedPostRead = React.useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const marked = await onMarkSingleRead(item);
      if (marked) {
        onToast?.('原动态已被删除，已标为已读');
      }
    },
    [item, onMarkSingleRead, onToast],
  );

  const handleApproveFilteredClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onApproveFiltered(item);
    },
    [item, onApproveFiltered],
  );

  const handleDismissFilteredClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onDismissFiltered(item);
    },
    [item, onDismissFiltered],
  );

  const handleApproveRequestClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onFollowRequestDecision(item, 'approve');
    },
    [item, onFollowRequestDecision],
  );

  const handleRejectRequestClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onFollowRequestDecision(item, 'reject');
    },
    [item, onFollowRequestDecision],
  );

  const handleViewEditDiffClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onOpenNotification(item);
    },
    [item, onOpenNotification],
  );

  return (
    <li data-notification-id={item.id}>
      <article
        tabIndex={isDeletedPost ? undefined : 0}
        role={isDeletedPost ? undefined : 'button'}
        data-deleted-post={isDeletedPost ? 'true' : undefined}
        data-grouped-notification={isGrouped ? 'true' : undefined}
        data-group-key={itemKey}
        onClick={handleArticleClick}
        onKeyDown={isDeletedPost ? undefined : handleArticleKeyDown}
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
              onClick={handleToggleExpandClick}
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
          ) : isSecurityAlert ? (
            <div
              aria-hidden="true"
              className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-warning-border/60 bg-warning-bg text-warning-fg"
            >
              <ShieldAlert className="h-5 w-5" />
              {!item.isRead && !isFilteredItem && (
                <span
                  role="img"
                  aria-label="未读"
                  className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-surface-elevated"
                />
              )}
            </div>
          ) : (
            <button
              type="button"
              aria-label={`查看 ${item.actor.nickname} 的主页`}
              onClick={handleActorAvatarClick}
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
                  {isSecurityAlert
                    ? '账号安全提醒'
                    : isGrouped
                      ? formatGroupedActorsHeadline(inlineActors, actorCount)
                      : item.actor.nickname}
                </span>
                {!isGrouped && !isSecurityAlert && (
                  <UserIdentityBadges
                    isOfficial={item.actor.isOfficial}
                    officialBadge={item.actor.officialBadge}
                    isBot={item.actor.isBot}
                    size="sm"
                  />
                )}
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
                {item.post?.threadCount && item.post.threadCount > 1 && (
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
                ((item.isRead && Boolean(onMarkSingleUnread)) ||
                  (item.type !== 'follow' &&
                    item.type !== 'follow_request' &&
                    Boolean(item.post)) ||
                  Boolean(onDismissNotification)) && (
                  <div
                    role="toolbar"
                    aria-label="通知操作"
                    onClick={handleActionContainerClick}
                    onKeyDown={handleActionContainerKeyDown}
                    className="flex shrink-0 items-center gap-1.5"
                  >
                    {item.isRead && onMarkSingleUnread && (
                      <button
                        type="button"
                        disabled={
                          isMarkingUnread ||
                          isDismissing ||
                          clearingNotifications
                        }
                        data-testid="notification-mark-unread-btn"
                        aria-label="标为未读"
                        title="标为未读"
                        onClick={handleMarkUnreadClick}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                      >
                        {isMarkingUnread ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Mail className="h-3 w-3" />
                        )}
                        <span>标为未读</span>
                      </button>
                    )}
                    {item.type !== 'follow' &&
                      item.type !== 'follow_request' &&
                      item.post && (
                        <button
                          type="button"
                          disabled={
                            isMutingThread ||
                            isDismissing ||
                            clearingNotifications
                          }
                          data-testid="notification-mute-thread-btn"
                          aria-label="静音此对话"
                          title="静音此对话通知"
                          onClick={handleMuteThreadClick}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                        >
                          {isMutingThread ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <BellOff className="h-3 w-3" />
                          )}
                          <span>静音此对话</span>
                        </button>
                      )}
                    {onDismissNotification && (
                      <button
                        type="button"
                        disabled={isDismissing || clearingNotifications}
                        data-testid={`notification-dismiss-${item.id}`}
                        aria-label={
                          isGrouped
                            ? `移除这组 ${getNotificationGroupedCount(item)} 条通知`
                            : '移除通知'
                        }
                        title={
                          isGrouped
                            ? `移除这组 ${getNotificationGroupedCount(item)} 条通知`
                            : '移除此通知'
                        }
                        onClick={handleDismissNotificationClick}
                        className="-my-2 -mr-2 inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-transparent text-ink-muted transition hover:border-danger/35 hover:bg-danger-bg hover:text-danger-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                      >
                        {isDismissing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <X className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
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
                  onClick={handleToggleExpandClick}
                  className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent/40 hover:bg-accent-soft/60 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
                >
                  <Users className="h-3 w-3" />
                  <span>
                    {isExpanded ? '收起互动名单' : `展开全部 ${actorCount} 人`}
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
                          {(expandedState?.actors ?? inlineActors).map(
                            (actor) => (
                              <li key={actor.id}>
                                <button
                                  type="button"
                                  data-testid={`notification-group-actor-${actor.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void onMarkSingleRead(item);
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
                                    <div className="flex min-w-0 items-center gap-1.5">
                                      <p className="min-w-0 truncate text-xs font-semibold text-ink-primary">
                                        {actor.nickname}
                                      </p>
                                      <UserIdentityBadges
                                        isOfficial={actor.isOfficial}
                                        officialBadge={actor.officialBadge}
                                        isBot={actor.isBot}
                                        size="sm"
                                      />
                                    </div>
                                    {actor.bio?.trim() && (
                                      <p className="truncate text-[11px] text-ink-muted">
                                        {actor.bio}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              </li>
                            ),
                          )}
                        </ul>

                        {expandedState?.error && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger/5 px-2.5 py-1.5 text-[11px] text-danger-fg">
                            <span>{expandedState.error}</span>
                            {item.groupKey && (
                              <button
                                type="button"
                                onClick={handleRetryGroupActors}
                                className="shrink-0 font-semibold underline hover:opacity-80"
                              >
                                重试
                              </button>
                            )}
                          </div>
                        )}

                        {expandedState?.hasMore && item.groupKey && (
                          <div className="flex justify-center pt-0.5">
                            <button
                              type="button"
                              data-testid="notification-group-load-more-actors-btn"
                              disabled={expandedState.loadingMore}
                              onClick={handleLoadMoreGroupActors}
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
                <p className="text-[11px] text-ink-muted">原动态已被删除</p>
                {!isFilteredItem && !item.isRead && (
                  <button
                    type="button"
                    onClick={handleMarkDeletedPostRead}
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
              onClick={handleApproveFilteredClick}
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
              onClick={handleDismissFilteredClick}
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
                  onClick={handleApproveRequestClick}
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
                  onClick={handleRejectRequestClick}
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
                onClick={handleViewEditDiffClick}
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
            hasContentWarning={Boolean(item.post.contentWarning?.trim())}
            selfLabels={item.post.selfLabels}
          />
        )}
      </article>
    </li>
  );
});

export const NotificationsView = React.memo(function NotificationsView({
  currentUserId,
  onUnreadUpdated,
  onOpenPost,
  onOpenUserProfile,
  onOpenSafetyLists,
  onToast,
}: NotificationsViewProps) {
  const [filter, setFilter] = React.useState<FilterType>('all');
  const filterRef = React.useRef<FilterType>(filter);
  filterRef.current = filter;
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const unreadOnlyRef = React.useRef(unreadOnly);
  unreadOnlyRef.current = unreadOnly;
  const [autoLoadingMore, setAutoLoadingMore] = React.useState(false);
  const contextSeqRef = React.useRef(0);
  const autoLoadInFlightRef = React.useRef(false);
  const [markingUnreadKeys, setMarkingUnreadKeys] = React.useState<
    Record<string, boolean>
  >({});
  const [dismissingKeys, setDismissingKeys] = React.useState<
    Record<string, boolean>
  >({});
  const [clearingNotifications, setClearingNotifications] =
    React.useState(false);
  const [clearNotificationsDialogOpen, setClearNotificationsDialogOpen] =
    React.useState(false);
  const [clearNotificationsError, setClearNotificationsError] = React.useState<
    string | null
  >(null);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const unreadCountRef = React.useRef(unreadCount);
  unreadCountRef.current = unreadCount;
  const [unreadByType, setUnreadByType] =
    React.useState<UnreadByType>(EMPTY_UNREAD_BY_TYPE);
  const unreadByTypeRef = React.useRef<UnreadByType>(unreadByType);
  unreadByTypeRef.current = unreadByType;
  const [pendingDismiss, setPendingDismiss] = React.useState<{
    item: NotificationItem;
    itemKey: string;
    index: number;
    useGroupDismiss: boolean;
    groupKey?: string;
    groupedCount: number;
    unreadDelta: number;
    expandedState?: ExpandedGroupState;
    expiresAt: number;
  } | null>(null);
  const pendingDismissRef = React.useRef(pendingDismiss);
  pendingDismissRef.current = pendingDismiss;
  const [dismissUndoRemainingSec, setDismissUndoRemainingSec] = React.useState(
    Math.ceil(DISMISS_UNDO_DELAY_MS / 1000),
  );
  const dismissTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const dismissCountdownRef = React.useRef<ReturnType<
    typeof setInterval
  > | null>(null);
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
  const expandedGroupsRef =
    React.useRef<Record<string, ExpandedGroupState>>(expandedGroups);
  expandedGroupsRef.current = expandedGroups;
  const mutingThreadIdRef = React.useRef<string | null>(mutingThreadId);
  mutingThreadIdRef.current = mutingThreadId;
  const requestActionBusyIdsRef =
    React.useRef<Record<string, 'approve' | 'reject'>>(requestActionBusyIds);
  requestActionBusyIdsRef.current = requestActionBusyIds;
  const filteredActionBusyIdsRef = React.useRef<
    Record<string, 'approve' | 'dismiss'>
  >(filteredActionBusyIds);
  filteredActionBusyIdsRef.current = filteredActionBusyIds;
  const clearingFilteredRef = React.useRef<boolean>(clearingFiltered);
  clearingFilteredRef.current = clearingFiltered;
  const dismissingKeysRef =
    React.useRef<Record<string, boolean>>(dismissingKeys);
  dismissingKeysRef.current = dismissingKeys;
  const clearingNotificationsRef = React.useRef<boolean>(clearingNotifications);
  clearingNotificationsRef.current = clearingNotifications;
  const isMountedRef = React.useRef(true);
  const markingIdsRef = React.useRef<Set<string>>(new Set());
  const allReadVersionRef = React.useRef(0);
  const categoryReadVersionRef = React.useRef<
    Partial<Record<NotificationType, number>>
  >({});
  const confirmedReadIdsRef = React.useRef<Set<string>>(new Set());
  const confirmedReadGroupKeysRef = React.useRef<Set<string>>(new Set());

  const clearPendingDismissTimers = React.useCallback(() => {
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (dismissCountdownRef.current !== null) {
      clearInterval(dismissCountdownRef.current);
      dismissCountdownRef.current = null;
    }
  }, []);

  const applyServerUnreadCounts = React.useCallback(
    (nextCount: number, nextByType?: UnreadByType) => {
      const activePending = pendingDismissRef.current;
      const baseByType = nextByType ?? unreadByTypeRef.current;
      const adjusted =
        activePending && activePending.unreadDelta > 0
          ? applyUnreadDelta(
              nextCount,
              baseByType,
              activePending.item.type,
              -activePending.unreadDelta,
            )
          : { unreadCount: nextCount, unreadByType: baseByType };
      unreadCountRef.current = adjusted.unreadCount;
      setUnreadCount(adjusted.unreadCount);
      if (nextByType) {
        unreadByTypeRef.current = adjusted.unreadByType;
        setUnreadByType(adjusted.unreadByType);
      }
      onUnreadUpdated(adjusted.unreadCount);
    },
    [onUnreadUpdated],
  );

  const createNotificationsPageFetcher = React.useCallback(
    (selectedFilter: FilterType, onlyUnread = false) =>
      async (offset: number, limit: number, isCurrent: () => boolean) => {
        const res = await listNotifications({
          type: selectedFilter,
          limit,
          offset,
          unreadOnly:
            onlyUnread && selectedFilter !== 'filtered' ? true : undefined,
        });
        if (isMountedRef.current && isCurrent()) {
          applyServerUnreadCounts(
            res.unreadCount,
            res.unreadByType ?? EMPTY_UNREAD_BY_TYPE,
          );
          if (typeof res.filteredCount === 'number') {
            setFilteredCount(res.filteredCount);
          }
        }
        const pendingKey = pendingDismissRef.current?.itemKey;
        const visibleItems = pendingKey
          ? res.notifications.filter(
              (item) => getNotificationItemKey(item) !== pendingKey,
            )
          : res.notifications;
        const filteredPendingCount =
          res.notifications.length - visibleItems.length;
        return {
          items: visibleItems,
          total: Math.max(0, res.total - filteredPendingCount),
        };
      },
    [applyServerUnreadCounts],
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
    setHasMore: setNotificationsHasMore,
  } = usePaginatedList<NotificationItem>({
    pageSize: 50,
    initialLoading: true,
    getId: getNotificationItemKey,
    defaultErrorMessage: '加载通知失败，请稍后重试',
    fetchPage: createNotificationsPageFetcher(filter, unreadOnly),
  });

  const notificationsRef = React.useRef<NotificationItem[]>(notifications);
  notificationsRef.current = notifications;
  const hasMoreRef = React.useRef(hasMore);
  hasMoreRef.current = hasMore;
  const loadingRef = React.useRef(loading);
  loadingRef.current = loading;
  const loadingMoreRef = React.useRef(loadingMore);
  loadingMoreRef.current = loadingMore;
  const loadMoreErrorRef = React.useRef(loadMoreError);
  loadMoreErrorRef.current = loadMoreError;

  const [notificationsMarkerSnapshot, setNotificationsMarkerSnapshot] =
    React.useState<ReadingMarker | null>(null);
  const [notificationsMarkerLoaded, setNotificationsMarkerLoaded] =
    React.useState(false);
  const [notificationsMarkerArmed, setNotificationsMarkerArmed] =
    React.useState(false);
  const [
    notificationsMarkerBannerDismissed,
    setNotificationsMarkerBannerDismissed,
  ] = React.useState(false);
  const [notificationsMarkerJumping, setNotificationsMarkerJumping] =
    React.useState(false);
  const [notificationsJumpNeedsContinue, setNotificationsJumpNeedsContinue] =
    React.useState(false);
  const notificationsMarkerTrackerRef =
    React.useRef<ReadingMarkerTracker | null>(null);
  const notificationsListRef = React.useRef<HTMLUListElement | null>(null);
  const notificationsProgrammaticJumpRef = React.useRef(false);
  const notificationsJumpTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const isNotificationsMarkerActive =
    Boolean(currentUserId) && filter === 'all' && !unreadOnly;

  const armNotificationsMarkerTracker = React.useCallback(
    (options?: { observeTopNotification?: boolean }) => {
      const tracker = notificationsMarkerTrackerRef.current;
      if (tracker) {
        tracker.arm();
        if (options?.observeTopNotification) {
          const topNotification = notificationsRef.current[0];
          if (topNotification) {
            tracker.observe({
              lastReadId: topNotification.id,
              lastReadAt: topNotification.createdAt,
            });
          }
        }
      }
      setNotificationsMarkerArmed(true);
    },
    [],
  );

  // Fetch and track server reading marker for notifications
  React.useEffect(() => {
    if (!currentUserId) {
      if (notificationsJumpTimerRef.current !== null) {
        clearTimeout(notificationsJumpTimerRef.current);
        notificationsJumpTimerRef.current = null;
      }
      notificationsMarkerTrackerRef.current?.dispose();
      notificationsMarkerTrackerRef.current = null;
      setNotificationsMarkerSnapshot(null);
      setNotificationsMarkerLoaded(false);
      setNotificationsMarkerArmed(false);
      setNotificationsMarkerBannerDismissed(false);
      setNotificationsJumpNeedsContinue(false);
      return;
    }

    let cancelled = false;
    setNotificationsMarkerSnapshot(null);
    setNotificationsMarkerLoaded(false);
    setNotificationsMarkerArmed(false);
    setNotificationsMarkerBannerDismissed(false);
    setNotificationsJumpNeedsContinue(false);

    const tracker = new ReadingMarkerTracker({
      timeline: 'notifications',
      initiallyArmed: false,
      sendUpdate: updateReadingMarkers,
      sendBeacon: sendReadingMarkersBeacon,
    });
    notificationsMarkerTrackerRef.current = tracker;

    void getReadingMarkers(['notifications'])
      .then((markers) => {
        if (cancelled) return;
        const serverMarker = markers.notifications ?? null;
        if (serverMarker) {
          tracker.seedFromServer(serverMarker);
          setNotificationsMarkerSnapshot(serverMarker);
        }
      })
      .catch(() => {
        // Silent fallback when markers endpoint is unavailable
      })
      .finally(() => {
        if (!cancelled) {
          setNotificationsMarkerLoaded(true);
        }
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void tracker.flush({ useBeacon: true });
      }
    };
    const handlePageHide = () => {
      void tracker.flush({ useBeacon: true });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      if (notificationsJumpTimerRef.current !== null) {
        clearTimeout(notificationsJumpTimerRef.current);
        notificationsJumpTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      tracker.dispose({ flushWithBeacon: true });
      if (notificationsMarkerTrackerRef.current === tracker) {
        notificationsMarkerTrackerRef.current = null;
      }
    };
  }, [currentUserId]);

  // Interaction gating: keep locked when there are newer notifications above the server marker
  React.useEffect(() => {
    if (
      !isNotificationsMarkerActive ||
      !notificationsMarkerLoaded ||
      notificationsMarkerArmed ||
      loading ||
      notifications.length === 0
    ) {
      return;
    }

    const hasUnreadAbove = hasNewerItemsAboveMarker(
      notificationsMarkerSnapshot,
      notifications[0],
      {
        getId: (item) => item.id,
        getCreatedAt: (item) => item.createdAt,
      },
    );
    if (!hasUnreadAbove) {
      armNotificationsMarkerTracker();
      return;
    }

    const handleScrollUnlock = () => {
      if (notificationsProgrammaticJumpRef.current) return;
      if (window.scrollY >= READING_MARKER_SCROLL_UNLOCK_THRESHOLD_PX) {
        armNotificationsMarkerTracker();
      }
    };

    window.addEventListener('scroll', handleScrollUnlock, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollUnlock);
    };
  }, [
    isNotificationsMarkerActive,
    notificationsMarkerLoaded,
    notificationsMarkerArmed,
    loading,
    notifications,
    notificationsMarkerSnapshot,
    armNotificationsMarkerTracker,
  ]);

  const notificationByIdRef = React.useRef<Map<string, NotificationItem>>(
    new Map(),
  );
  const notificationsReadingObserverRef =
    React.useRef<ReadingMarkerIntersectionController<NotificationItem> | null>(
      null,
    );

  // Observe visible notifications in viewport and throttle cursor updates (only once armed)
  // Lifecycle only resets when activation, arming, or loading state changes.
  React.useEffect(() => {
    if (
      !isNotificationsMarkerActive ||
      !notificationsMarkerArmed ||
      loading ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

    const latestNotifications = notificationsRef.current;
    const nextNotificationById = new Map<string, NotificationItem>();
    for (const item of latestNotifications) {
      nextNotificationById.set(item.id, item);
    }
    notificationByIdRef.current = nextNotificationById;

    const controller =
      new ReadingMarkerIntersectionController<NotificationItem>({
        itemIdAttribute: 'data-notification-id',
        getTracker: () => notificationsMarkerTrackerRef.current,
        getItemById: (id) => notificationByIdRef.current.get(id),
      });
    notificationsReadingObserverRef.current = controller;
    controller.connect(notificationsListRef.current, latestNotifications);

    return () => {
      controller.disconnect();
      if (notificationsReadingObserverRef.current === controller) {
        notificationsReadingObserverRef.current = null;
      }
    };
  }, [isNotificationsMarkerActive, notificationsMarkerArmed, loading]);

  // Incrementally sync observed notification nodes without rebuilding observer on read/unread updates
  React.useEffect(() => {
    const nextNotificationById = new Map<string, NotificationItem>();
    for (const item of notifications) {
      nextNotificationById.set(item.id, item);
    }
    notificationByIdRef.current = nextNotificationById;
    notificationsReadingObserverRef.current?.sync(
      notificationsListRef.current,
      notifications,
    );
  }, [notifications]);

  const notificationsMarkerResolution = React.useMemo(() => {
    if (!isNotificationsMarkerActive) {
      return null;
    }
    return resolveReadingMarkerDivider(
      notifications,
      notificationsMarkerSnapshot,
      {
        getId: (item) => item.id,
        getCreatedAt: (item) => item.createdAt,
        hasMore,
      },
    );
  }, [
    isNotificationsMarkerActive,
    notifications,
    notificationsMarkerSnapshot,
    hasMore,
  ]);

  const scrollToNotificationAnchor = React.useCallback(
    (targetId: string): boolean => {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';
      const dividerEl = document.querySelector(
        '[data-testid="notifications-reading-marker-divider"]',
      );
      if (dividerEl instanceof HTMLElement) {
        dividerEl.scrollIntoView({ behavior, block: 'center' });
        return prefersReducedMotion;
      }
      const itemEl = document.querySelector(
        `[data-notification-id="${CSS.escape(targetId)}"]`,
      );
      if (itemEl instanceof HTMLElement) {
        itemEl.scrollIntoView({ behavior, block: 'center' });
      }
      return prefersReducedMotion;
    },
    [],
  );

  const scheduleNotificationsArmAfterJump = React.useCallback(
    (prefersReducedMotion: boolean) => {
      if (notificationsJumpTimerRef.current !== null) {
        clearTimeout(notificationsJumpTimerRef.current);
      }
      notificationsJumpTimerRef.current = setTimeout(
        () => {
          notificationsJumpTimerRef.current = null;
          notificationsProgrammaticJumpRef.current = false;
          armNotificationsMarkerTracker();
        },
        prefersReducedMotion ? 50 : 450,
      );
    },
    [armNotificationsMarkerTracker],
  );

  const handleJumpToNotificationsMarker = React.useCallback(async () => {
    if (!notificationsMarkerSnapshot) return;
    if (
      notificationsMarkerResolution &&
      !notificationsMarkerResolution.offPage
    ) {
      setNotificationsJumpNeedsContinue(false);
      notificationsProgrammaticJumpRef.current = true;
      const reduced = scrollToNotificationAnchor(
        notificationsMarkerResolution.targetItemId,
      );
      scheduleNotificationsArmAfterJump(reduced);
      return;
    }

    setNotificationsMarkerJumping(true);
    try {
      const result = await scanPagesForReadingMarker({
        marker: notificationsMarkerSnapshot,
        getItems: () => notificationsRef.current,
        getHasMore: () => hasMoreRef.current,
        loadMore: async () => {
          await loadMoreNotifications();
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          });
        },
        getLoadMoreError: () => loadMoreErrorRef.current,
        getId: (item) => item.id,
        getCreatedAt: (item) => item.createdAt,
      });

      if (!isMountedRef.current) return;

      if (result.status === 'found') {
        setNotificationsJumpNeedsContinue(false);
        notificationsProgrammaticJumpRef.current = true;
        requestAnimationFrame(() => {
          const reduced = scrollToNotificationAnchor(
            result.resolution.targetItemId,
          );
          scheduleNotificationsArmAfterJump(reduced);
        });
      } else if (result.status === 'continue') {
        setNotificationsJumpNeedsContinue(true);
        onToast?.(
          `已扫描 ${notificationsRef.current.length} 条通知，点击按钮继续向下定位上次阅读位置`,
        );
      } else if (result.status === 'error') {
        onToast?.('加载历史通知失败，请重试定位');
      } else {
        setNotificationsJumpNeedsContinue(false);
        setNotificationsMarkerBannerDismissed(true);
        armNotificationsMarkerTracker({ observeTopNotification: true });
        onToast?.('上次阅读的通知已不可见，已为你展示最新通知');
      }
    } finally {
      if (isMountedRef.current) {
        setNotificationsMarkerJumping(false);
      }
    }
  }, [
    notificationsMarkerSnapshot,
    notificationsMarkerResolution,
    scrollToNotificationAnchor,
    scheduleNotificationsArmAfterJump,
    armNotificationsMarkerTracker,
    loadMoreNotifications,
    onToast,
  ]);

  const handleDismissNotificationsMarkerBanner = React.useCallback(() => {
    setNotificationsMarkerBannerDismissed(true);
    setNotificationsJumpNeedsContinue(false);
    armNotificationsMarkerTracker();
  }, [armNotificationsMarkerTracker]);

  const handleStartFromLatestNotifications = React.useCallback(() => {
    setNotificationsMarkerBannerDismissed(true);
    setNotificationsJumpNeedsContinue(false);
    armNotificationsMarkerTracker({ observeTopNotification: true });
  }, [armNotificationsMarkerTracker]);

  const maybeAutoLoadMoreNotifications = React.useCallback(
    async (expected: {
      contextSeq: number;
      filter: FilterType;
      unreadOnly: boolean;
    }): Promise<void> => {
      if (
        !isMountedRef.current ||
        expected.contextSeq !== contextSeqRef.current ||
        autoLoadInFlightRef.current
      ) {
        return;
      }
      if (
        !shouldAutoLoadMoreNotifications({
          filter: filterRef.current,
          unreadOnly: unreadOnlyRef.current,
          notificationCount: notificationsRef.current.length,
          hasMore: hasMoreRef.current,
          loading: loadingRef.current,
          loadingMore: loadingMoreRef.current,
          expectedFilter: expected.filter,
          expectedUnreadOnly: expected.unreadOnly,
        })
      ) {
        return;
      }
      autoLoadInFlightRef.current = true;
      try {
        await loadMoreNotifications();
      } finally {
        autoLoadInFlightRef.current = false;
      }
    },
    [loadMoreNotifications],
  );

  const commitPendingDismiss = React.useCallback(
    async (
      target: NonNullable<typeof pendingDismissRef.current>,
    ): Promise<void> => {
      if (pendingDismissRef.current?.itemKey === target.itemKey) {
        clearPendingDismissTimers();
        pendingDismissRef.current = null;
        if (isMountedRef.current) {
          setPendingDismiss(null);
        }
      }
      if (isMountedRef.current) {
        setDismissingKeys((prev) => {
          const next = { ...prev, [target.itemKey]: true };
          dismissingKeysRef.current = next;
          return next;
        });
      }
      const startContext = {
        contextSeq: contextSeqRef.current,
        filter: filterRef.current,
        unreadOnly: unreadOnlyRef.current,
      };
      try {
        const res = await dismissNotification(
          target.item.id,
          target.useGroupDismiss && target.groupKey
            ? { groupKey: target.groupKey }
            : undefined,
        );
        if (!isMountedRef.current) return;
        applyServerUnreadCounts(
          res.unreadCount,
          res.unreadByType ?? EMPTY_UNREAD_BY_TYPE,
        );
        if (!loadMoreErrorRef.current) {
          void maybeAutoLoadMoreNotifications(startContext);
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        if (err instanceof ApiError && err.status === 404) {
          return;
        }
        const msg =
          err instanceof ApiError ? err.message : '移除通知失败，请稍后重试';
        setActionError(msg);
        onToast?.(msg, 'error');
        const restored = insertNotificationAtIndex(
          notificationsRef.current,
          target.item,
          target.index,
        );
        notificationsRef.current = restored.items;
        setNotifications(restored.items);
        if (restored.inserted) {
          setNotificationsTotal((prev) => prev + 1);
        }
        if (target.unreadDelta > 0) {
          const nextCounts = applyUnreadDelta(
            unreadCountRef.current,
            unreadByTypeRef.current,
            target.item.type,
            target.unreadDelta,
          );
          unreadCountRef.current = nextCounts.unreadCount;
          unreadByTypeRef.current = nextCounts.unreadByType;
          setUnreadCount(nextCounts.unreadCount);
          setUnreadByType(nextCounts.unreadByType);
          onUnreadUpdated(nextCounts.unreadCount);
        }
      } finally {
        if (isMountedRef.current) {
          setDismissingKeys((prev) => {
            if (!(target.itemKey in prev)) return prev;
            const { [target.itemKey]: _removed, ...rest } = prev;
            dismissingKeysRef.current = rest;
            return rest;
          });
        }
      }
    },
    [
      applyServerUnreadCounts,
      clearPendingDismissTimers,
      maybeAutoLoadMoreNotifications,
      onToast,
      onUnreadUpdated,
      setNotifications,
      setNotificationsTotal,
    ],
  );

  const flushPendingDismiss = React.useCallback(async (): Promise<void> => {
    const active = pendingDismissRef.current;
    if (!active) return;
    await commitPendingDismiss(active);
  }, [commitPendingDismiss]);

  React.useEffect(() => {
    isMountedRef.current = true;
    const handlePageHide = () => {
      const active = pendingDismissRef.current;
      if (active) {
        void commitPendingDismiss(active);
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      isMountedRef.current = false;
      const active = pendingDismissRef.current;
      if (active) {
        void commitPendingDismiss(active);
      } else {
        clearPendingDismissTimers();
      }
    };
  }, [clearPendingDismissTimers, commitPendingDismiss]);

  const loadNotifications = React.useCallback(
    async (selectedFilter: FilterType, onlyUnread = unreadOnlyRef.current) => {
      contextSeqRef.current += 1;
      autoLoadInFlightRef.current = false;
      setAutoLoadingMore(false);
      setActionError(null);
      notificationsRef.current = [];
      await loadInitialNotifications(
        createNotificationsPageFetcher(selectedFilter, onlyUnread),
      );
    },
    [createNotificationsPageFetcher, loadInitialNotifications],
  );

  const refreshNotificationsSilently = React.useCallback(
    async (selectedFilter: FilterType, onlyUnread = unreadOnlyRef.current) => {
      await refreshSilentNotifications(
        createNotificationsPageFetcher(selectedFilter, onlyUnread),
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
          const updatedItems = applyNotificationReadEvent(
            notificationsRef.current,
            event,
          );
          if (unreadOnly && filter !== 'filtered') {
            const remainingItems = updatedItems.filter((item) => !item.isRead);
            const removedCount = updatedItems.length - remainingItems.length;
            notificationsRef.current = remainingItems;
            setNotifications(remainingItems);
            if (removedCount > 0) {
              setNotificationsTotal((prev) => Math.max(0, prev - removedCount));
            }
            if (event.all || (event.category && filter === event.category)) {
              setNotificationsHasMore(false);
            } else if (remainingItems.length === 0 && removedCount > 0) {
              void maybeAutoLoadMoreNotifications({
                contextSeq: contextSeqRef.current,
                filter: filterRef.current,
                unreadOnly: unreadOnlyRef.current,
              });
            }
          } else {
            notificationsRef.current = updatedItems;
            setNotifications(updatedItems);
          }
        }
      } else if (event.type === 'notification:unread') {
        debouncedRefresh.cancel();
        setUnreadCount(event.unreadCount);
        if (event.unreadByType) {
          setUnreadByType(event.unreadByType);
        }
        onUnreadUpdated(event.unreadCount);
        if (event.groupKey) {
          confirmedReadGroupKeysRef.current.delete(event.groupKey);
        }
        if (event.ids && event.ids.length > 0) {
          for (const id of event.ids) {
            confirmedReadIdsRef.current.delete(id);
          }
        }
        if (event.groupKey || (event.ids && event.ids.length > 0)) {
          const prevItems = notificationsRef.current;
          const nextItems = applyNotificationUnreadEvent(prevItems, event);
          const changed = nextItems.some(
            (item, idx) => item !== prevItems[idx],
          );
          if (changed) {
            notificationsRef.current = nextItems;
            setNotifications(nextItems);
          } else if (unreadOnly && filter !== 'filtered') {
            debouncedRefresh.schedule();
          }
        }
      } else if (event.type === 'notification:deleted') {
        debouncedRefresh.cancel();
        applyServerUnreadCounts(
          event.unreadCount,
          event.unreadByType ??
            (event.all && !event.unreadOnly ? EMPTY_UNREAD_BY_TYPE : undefined),
        );
        if (filter !== 'filtered') {
          const prevItems = notificationsRef.current;
          const nextItems = applyNotificationDeletedEvent(prevItems, event);
          const removedCount = prevItems.length - nextItems.length;
          if (removedCount > 0) {
            notificationsRef.current = nextItems;
            setNotifications(nextItems);
            setNotificationsTotal((prev) => Math.max(0, prev - removedCount));
          }
          const clearsEntireCurrentView =
            (!event.unreadOnly || unreadOnly) &&
            (event.all || (event.category && filter === event.category));
          if (clearsEntireCurrentView) {
            notificationsRef.current = [];
            setNotifications([]);
            setNotificationsTotal(0);
            setNotificationsHasMore(false);
            setExpandedGroups({});
          } else if (unreadOnly && nextItems.length === 0 && removedCount > 0) {
            void maybeAutoLoadMoreNotifications({
              contextSeq: contextSeqRef.current,
              filter: filterRef.current,
              unreadOnly: unreadOnlyRef.current,
            });
          } else if (
            event.unreadOnly &&
            !unreadOnly &&
            (event.all || (event.category && filter === event.category))
          ) {
            debouncedRefresh.schedule();
          } else if (event.groupKey) {
            const deletedGroupKey = event.groupKey;
            setExpandedGroups((prev) => {
              if (!(deletedGroupKey in prev)) return prev;
              const { [deletedGroupKey]: _removed, ...rest } = prev;
              return rest;
            });
          }
        }
      }
    });
    return () => {
      debouncedRefresh.cancel();
      unsubscribe();
    };
  }, [
    applyServerUnreadCounts,
    filter,
    maybeAutoLoadMoreNotifications,
    unreadOnly,
    onUnreadUpdated,
    refreshNotificationsSilently,
    setNotifications,
    setNotificationsHasMore,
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

  const handleMuteThreadFromNotification = React.useCallback(
    async (item: NotificationItem) => {
      if (!item.post || mutingThreadIdRef.current) return;
      const targetPostId = item.post.id;
      const isSeries = Boolean(
        item.post.threadCount && item.post.threadCount > 1,
      );
      mutingThreadIdRef.current = item.id;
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
        mutingThreadIdRef.current = null;
        if (isMountedRef.current) {
          setMutingThreadId(null);
        }
      }
    },
    [onToast, onUnreadUpdated, setNotifications],
  );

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
    await flushPendingDismiss();
    setFilter(nextFilter);
    setExpandedGroups({});
    await loadNotifications(nextFilter, unreadOnlyRef.current);
  };

  const handleToggleUnreadOnly = async () => {
    if (filter === 'filtered') return;
    await flushPendingDismiss();
    const nextUnreadOnly = !unreadOnly;
    unreadOnlyRef.current = nextUnreadOnly;
    setUnreadOnly(nextUnreadOnly);
    setExpandedGroups({});
    await loadNotifications(filter, nextUnreadOnly);
  };

  const handleShowAllNotifications = async () => {
    if (!unreadOnly) return;
    await flushPendingDismiss();
    unreadOnlyRef.current = false;
    setUnreadOnly(false);
    setExpandedGroups({});
    await loadNotifications(filter, false);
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
      if (unreadOnlyRef.current) {
        const remaining = notificationsRef.current.filter(
          (item) => item.type !== targetCategory,
        );
        const removedCount = notificationsRef.current.length - remaining.length;
        notificationsRef.current = remaining;
        setNotifications(remaining);
        if (removedCount > 0) {
          setNotificationsTotal((prev) => Math.max(0, prev - removedCount));
        }
        if (filterRef.current === targetCategory) {
          setNotificationsHasMore(false);
        }
      } else {
        setNotifications((prev) =>
          prev.map((item) =>
            item.type === targetCategory ? { ...item, isRead: true } : item,
          ),
        );
      }
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
      const newestCategoryItem = notificationsRef.current.find(
        (item) => item.type === targetCategory,
      );
      if (newestCategoryItem) {
        notificationsMarkerTrackerRef.current?.observe({
          lastReadId: newestCategoryItem.id,
          lastReadAt: newestCategoryItem.createdAt,
        });
      }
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
      if (unreadOnlyRef.current && filter !== 'filtered') {
        notificationsRef.current = [];
        setNotifications([]);
        setNotificationsTotal(0);
        setNotificationsHasMore(false);
      } else {
        setNotifications((prev) =>
          prev.map((item) => ({ ...item, isRead: true })),
        );
      }
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
      const newestNotification = notificationsRef.current[0];
      if (newestNotification) {
        notificationsMarkerTrackerRef.current?.observe({
          lastReadId: newestNotification.id,
          lastReadAt: newestNotification.createdAt,
        });
      }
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

      const startContextSeq = contextSeqRef.current;
      const startFilter = filterRef.current;
      const startUnreadOnly = unreadOnlyRef.current;
      const removeFromList = startUnreadOnly;
      const prevIndex = removeFromList
        ? notificationsRef.current.findIndex(
            (n) => getNotificationItemKey(n) === itemKey,
          )
        : -1;
      const removedItem =
        removeFromList && prevIndex >= 0
          ? notificationsRef.current[prevIndex]
          : null;

      let willAutoLoadAfterRead = false;
      setActionError(null);
      if (removeFromList) {
        const nextItems = notificationsRef.current.filter(
          (n) => getNotificationItemKey(n) !== itemKey,
        );
        notificationsRef.current = nextItems;
        setNotifications(nextItems);
        if (removedItem) {
          setNotificationsTotal((prev) => Math.max(0, prev - 1));
        }
        if (
          shouldAutoLoadMoreNotifications({
            filter: startFilter,
            unreadOnly: startUnreadOnly,
            notificationCount: nextItems.length,
            hasMore: hasMoreRef.current,
            loading: loadingRef.current,
            loadingMore: loadingMoreRef.current,
          })
        ) {
          willAutoLoadAfterRead = true;
          setAutoLoadingMore(true);
        }
      } else {
        setNotifications((prev) =>
          prev.map((n) =>
            getNotificationItemKey(n) === itemKey ? { ...n, isRead: true } : n,
          ),
        );
      }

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
          notificationsMarkerTrackerRef.current?.observe({
            lastReadId: item.id,
            lastReadAt: item.createdAt,
          });
        }
        if (willAutoLoadAfterRead) {
          await maybeAutoLoadMoreNotifications({
            contextSeq: startContextSeq,
            filter: startFilter,
            unreadOnly: startUnreadOnly,
          });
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
        if (contextSeqRef.current === startContextSeq) {
          if (removeFromList && removedItem) {
            setNotifications((prev) => {
              if (prev.some((n) => getNotificationItemKey(n) === itemKey)) {
                return prev;
              }
              const next = [...prev];
              next.splice(Math.min(prevIndex, next.length), 0, removedItem);
              notificationsRef.current = next;
              return next;
            });
            setNotificationsTotal((prev) => prev + 1);
          } else {
            setNotifications((prev) =>
              prev.map((n) =>
                getNotificationItemKey(n) === itemKey
                  ? { ...n, isRead: false }
                  : n,
              ),
            );
          }
        }
        setActionError(err instanceof ApiError ? err.message : '标记已读失败');
        return false;
      } finally {
        markingIdsRef.current.delete(itemKey);
        if (
          willAutoLoadAfterRead &&
          isMountedRef.current &&
          contextSeqRef.current === startContextSeq
        ) {
          setAutoLoadingMore(false);
        }
      }
    },
    [
      filter,
      maybeAutoLoadMoreNotifications,
      onUnreadUpdated,
      setNotifications,
      setNotificationsTotal,
    ],
  );

  const markSingleNotificationUnread = React.useCallback(
    async (item: NotificationItem): Promise<boolean> => {
      if (filter === 'filtered' || item.filteredReason || !item.isRead) {
        return false;
      }
      const itemKey = getNotificationItemKey(item);
      if (markingIdsRef.current.has(itemKey)) return false;

      markingIdsRef.current.add(itemKey);
      setMarkingUnreadKeys((prev) => ({ ...prev, [itemKey]: true }));
      setActionError(null);

      setNotifications((prev) => {
        const next = prev.map((n) =>
          getNotificationItemKey(n) === itemKey ? { ...n, isRead: false } : n,
        );
        notificationsRef.current = next;
        return next;
      });

      const useGroupUnread =
        Boolean(item.groupKey) &&
        (isGroupedNotificationCard(item) || (item.notificationCount ?? 1) > 1);

      try {
        const res = await markNotificationsUnread(
          useGroupUnread && item.groupKey
            ? { groupKey: item.groupKey }
            : { ids: [item.id] },
        );
        if (isMountedRef.current) {
          confirmedReadIdsRef.current.delete(item.id);
          confirmedReadGroupKeysRef.current.delete(itemKey);
          setUnreadCount(res.unreadCount);
          if (res.unreadByType) setUnreadByType(res.unreadByType);
          onUnreadUpdated(res.unreadCount);
        }
        return true;
      } catch (err) {
        if (!isMountedRef.current) return false;
        setNotifications((prev) => {
          const next = prev.map((n) =>
            getNotificationItemKey(n) === itemKey ? { ...n, isRead: true } : n,
          );
          notificationsRef.current = next;
          return next;
        });
        setActionError(err instanceof ApiError ? err.message : '标记未读失败');
        return false;
      } finally {
        markingIdsRef.current.delete(itemKey);
        if (isMountedRef.current) {
          setMarkingUnreadKeys((prev) => {
            if (!(itemKey in prev)) return prev;
            const { [itemKey]: _removed, ...rest } = prev;
            return rest;
          });
        }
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
      const existing = expandedGroupsRef.current[groupKey];

      if (existing?.expanded) {
        setExpandedGroups((prev) => {
          const current = prev[groupKey];
          if (!current) return prev;
          const next = {
            ...prev,
            [groupKey]: { ...current, expanded: false },
          };
          expandedGroupsRef.current = next;
          return next;
        });
        return;
      }

      const needsRemoteFetch =
        Boolean(item.groupKey) &&
        (Boolean(item.hasMoreActors) || actorCount > inlineActors.length) &&
        !existing?.loadedRemote;

      setExpandedGroups((prev) => {
        const next = {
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
        };
        expandedGroupsRef.current = next;
        return next;
      });

      if (needsRemoteFetch && item.groupKey) {
        void fetchGroupActorsPage(item.groupKey, 0, false);
      }
    },
    [fetchGroupActorsPage],
  );

  const handleFollowRequestDecision = React.useCallback(
    async (item: NotificationItem, decision: 'approve' | 'reject') => {
      const requesterId = item.actor.id;
      if (requestActionBusyIdsRef.current[requesterId]) return;

      setActionError(null);
      setRequestActionBusyIds((prev) => {
        const next = {
          ...prev,
          [requesterId]: decision,
        };
        requestActionBusyIdsRef.current = next;
        return next;
      });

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
        if (unreadOnlyRef.current && filter !== 'filtered') {
          const remaining = notificationsRef.current.filter(
            (n) => !(n.type === 'follow_request' && n.actor.id === requesterId),
          );
          const removedCount =
            notificationsRef.current.length - remaining.length;
          notificationsRef.current = remaining;
          setNotifications(remaining);
          if (removedCount > 0) {
            setNotificationsTotal((prev) => Math.max(0, prev - removedCount));
          }
          if (remaining.length === 0 && removedCount > 0) {
            void maybeAutoLoadMoreNotifications({
              contextSeq: contextSeqRef.current,
              filter: filterRef.current,
              unreadOnly: unreadOnlyRef.current,
            });
          }
        } else {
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
        }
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
          err instanceof ApiError
            ? err.message
            : '处理关注申请失败，请稍后重试';
        setActionError(msg);
        onToast?.(msg, 'error');
      } finally {
        if (isMountedRef.current) {
          setRequestActionBusyIds((prev) => {
            if (!(requesterId in prev)) return prev;
            const { [requesterId]: _removed, ...rest } = prev;
            requestActionBusyIdsRef.current = rest;
            return rest;
          });
        }
      }
    },
    [
      filter,
      maybeAutoLoadMoreNotifications,
      onToast,
      onUnreadUpdated,
      setNotifications,
      setNotificationsTotal,
    ],
  );

  const runFilteredNotificationAction = React.useCallback(
    async <TRes extends { filteredCount: number }>(
      item: NotificationItem,
      action: 'approve' | 'dismiss',
      options: {
        execute: (id: string) => Promise<TRes>;
        onSuccess: (res: TRes) => void;
        fallbackErrorMessage: string;
      },
    ) => {
      if (
        filteredActionBusyIdsRef.current[item.id] ||
        clearingFilteredRef.current
      ) {
        return;
      }
      setActionError(null);
      setFilteredActionBusyIds((prev) => {
        const next = {
          ...prev,
          [item.id]: action,
        };
        filteredActionBusyIdsRef.current = next;
        return next;
      });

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
            filteredActionBusyIdsRef.current = rest;
            return rest;
          });
        }
      }
    },
    [onToast, setNotifications, setNotificationsTotal],
  );

  const handleApproveFilteredNotification = React.useCallback(
    (item: NotificationItem) => {
      void runFilteredNotificationAction(item, 'approve', {
        execute: (id) => approveFilteredNotification(id),
        onSuccess: (res) => {
          setUnreadCount(res.unreadCount);
          setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
          onUnreadUpdated(res.unreadCount);
          onToast?.('已放行至主通知列表', 'success');
        },
        fallbackErrorMessage: '放行通知失败，请稍后重试',
      });
    },
    [onToast, onUnreadUpdated, runFilteredNotificationAction],
  );

  const handleDismissFilteredNotification = React.useCallback(
    (item: NotificationItem) => {
      void runFilteredNotificationAction(item, 'dismiss', {
        execute: (id) => dismissFilteredNotification(id),
        onSuccess: () => {
          onToast?.('已忽略该通知', 'info');
        },
        fallbackErrorMessage: '忽略通知失败，请稍后重试',
      });
    },
    [onToast, runFilteredNotificationAction],
  );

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

  const handleDismissNotification = React.useCallback(
    (item: NotificationItem) => {
      if (filter === 'filtered' || item.filteredReason) {
        return;
      }
      const itemKey = getNotificationItemKey(item);
      if (
        dismissingKeysRef.current[itemKey] ||
        clearingNotificationsRef.current ||
        pendingDismissRef.current?.itemKey === itemKey
      ) {
        return;
      }
      setActionError(null);

      // Settle any previous pending dismiss immediately before starting a new one
      const previousPending = pendingDismissRef.current;
      if (previousPending) {
        void commitPendingDismiss(previousPending);
      }

      const prevItems = notificationsRef.current;
      const itemIndex = prevItems.findIndex(
        (n) => getNotificationItemKey(n) === itemKey,
      );
      if (itemIndex === -1) {
        return;
      }

      const useGroupDismiss = shouldUseGroupDismiss(item);
      const groupedCount = useGroupDismiss
        ? getNotificationGroupedCount(item)
        : 1;
      const unreadDelta = computeDismissUnreadDelta(
        item,
        unreadByTypeRef.current,
      );
      const expandedState = expandedGroupsRef.current[itemKey];

      const nextItems = prevItems.filter(
        (n) => getNotificationItemKey(n) !== itemKey,
      );
      notificationsRef.current = nextItems;
      setNotifications(nextItems);
      setNotificationsTotal((prev) => Math.max(0, prev - 1));

      if (expandedState) {
        setExpandedGroups((prev) => {
          if (!(itemKey in prev)) return prev;
          const { [itemKey]: _removed, ...rest } = prev;
          return rest;
        });
      }

      if (unreadDelta > 0) {
        const nextCounts = applyUnreadDelta(
          unreadCountRef.current,
          unreadByTypeRef.current,
          item.type,
          -unreadDelta,
        );
        unreadCountRef.current = nextCounts.unreadCount;
        unreadByTypeRef.current = nextCounts.unreadByType;
        setUnreadCount(nextCounts.unreadCount);
        setUnreadByType(nextCounts.unreadByType);
        onUnreadUpdated(nextCounts.unreadCount);
      }

      const expiresAt = Date.now() + DISMISS_UNDO_DELAY_MS;
      const nextPending = {
        item,
        itemKey,
        index: itemIndex,
        useGroupDismiss,
        groupKey: item.groupKey,
        groupedCount,
        unreadDelta,
        expandedState,
        expiresAt,
      };
      clearPendingDismissTimers();
      pendingDismissRef.current = nextPending;
      setPendingDismiss(nextPending);
      setDismissUndoRemainingSec(Math.ceil(DISMISS_UNDO_DELAY_MS / 1000));

      dismissCountdownRef.current = setInterval(() => {
        if (!isMountedRef.current) return;
        const remainingMs = nextPending.expiresAt - Date.now();
        if (remainingMs <= 0) {
          setDismissUndoRemainingSec(1);
          return;
        }
        setDismissUndoRemainingSec(Math.max(1, Math.ceil(remainingMs / 1000)));
      }, 1000);

      dismissTimerRef.current = setTimeout(() => {
        void commitPendingDismiss(nextPending);
      }, DISMISS_UNDO_DELAY_MS);

      if (nextItems.length === 0) {
        void maybeAutoLoadMoreNotifications({
          contextSeq: contextSeqRef.current,
          filter: filterRef.current,
          unreadOnly: unreadOnlyRef.current,
        });
      }
    },
    [
      clearPendingDismissTimers,
      commitPendingDismiss,
      filter,
      maybeAutoLoadMoreNotifications,
      onUnreadUpdated,
      setNotifications,
      setNotificationsTotal,
    ],
  );

  const handleUndoDismissNotification = React.useCallback(() => {
    const active = pendingDismissRef.current;
    if (!active) return;
    clearPendingDismissTimers();
    pendingDismissRef.current = null;
    setPendingDismiss(null);

    const restored = insertNotificationAtIndex(
      notificationsRef.current,
      active.item,
      active.index,
    );
    notificationsRef.current = restored.items;
    setNotifications(restored.items);
    if (restored.inserted) {
      setNotificationsTotal((prev) => prev + 1);
    }

    if (active.expandedState) {
      const savedExpanded = active.expandedState;
      setExpandedGroups((prev) => ({
        ...prev,
        [active.itemKey]: savedExpanded,
      }));
    }

    if (active.unreadDelta > 0) {
      const nextCounts = applyUnreadDelta(
        unreadCountRef.current,
        unreadByTypeRef.current,
        active.item.type,
        active.unreadDelta,
      );
      unreadCountRef.current = nextCounts.unreadCount;
      unreadByTypeRef.current = nextCounts.unreadByType;
      setUnreadCount(nextCounts.unreadCount);
      setUnreadByType(nextCounts.unreadByType);
      onUnreadUpdated(nextCounts.unreadCount);
    }

    onToast?.('已撤销移除通知', 'info');
  }, [
    clearPendingDismissTimers,
    onToast,
    onUnreadUpdated,
    setNotifications,
    setNotificationsTotal,
  ]);

  const handleOpenClearNotificationsDialog = () => {
    if (
      filter === 'filtered' ||
      clearingNotifications ||
      loading ||
      (notifications.length === 0 && total === 0)
    ) {
      return;
    }
    setClearNotificationsError(null);
    setClearNotificationsDialogOpen(true);
  };

  const handleClearNotifications = async () => {
    if (filter === 'filtered' || clearingNotifications) {
      return;
    }
    const targetType = filter;
    const targetUnreadOnly = unreadOnlyRef.current;
    const currentTabLabel =
      FILTER_TABS.find((tab) => tab.value === targetType)?.label ?? '当前分类';
    const clearCopy = getClearNotificationsCopy({
      filter: targetType,
      tabLabel: currentTabLabel,
      unreadOnly: targetUnreadOnly,
    });
    setClearingNotifications(true);
    clearingNotificationsRef.current = true;
    setClearNotificationsError(null);
    setActionError(null);
    try {
      await flushPendingDismiss();
      const clearParams =
        targetType === 'all' && !targetUnreadOnly
          ? undefined
          : {
              ...(targetType !== 'all' ? { type: targetType } : {}),
              ...(targetUnreadOnly ? { unreadOnly: true } : {}),
            };
      const res = await clearNotifications(clearParams);
      if (!isMountedRef.current) return;
      notificationsRef.current = [];
      setNotifications([]);
      setNotificationsTotal(0);
      setNotificationsHasMore(false);
      setExpandedGroups({});
      unreadCountRef.current = res.unreadCount;
      unreadByTypeRef.current = res.unreadByType ?? EMPTY_UNREAD_BY_TYPE;
      setUnreadCount(res.unreadCount);
      setUnreadByType(res.unreadByType ?? EMPTY_UNREAD_BY_TYPE);
      onUnreadUpdated(res.unreadCount);
      setClearNotificationsDialogOpen(false);
      onToast?.(clearCopy.successToast, 'info');
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err instanceof ApiError ? err.message : '清空通知失败，请稍后重试';
      setClearNotificationsError(msg);
      onToast?.(msg, 'error');
    } finally {
      clearingNotificationsRef.current = false;
      if (isMountedRef.current) {
        setClearingNotifications(false);
      }
    }
  };

  const handleOpenNotification = React.useCallback(
    async (item: NotificationItem) => {
      const isFilteredItem =
        filter === 'filtered' || Boolean(item.filteredReason);
      const isDeletedPost =
        item.type !== 'follow' &&
        item.type !== 'follow_request' &&
        item.type !== 'report_resolved' &&
        item.type !== 'security_new_device_login' &&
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

      if (item.type === 'security_new_device_login') {
        navigateToPath('/settings/security?focus=sessions');
        return;
      }

      if (item.type === 'follow' || item.type === 'follow_request') {
        onOpenUserProfile(item.actor.id);
      } else if (item.post?.id) {
        const openOptions: {
          commentId?: string | null;
          openHistory?: boolean;
        } = {};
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
    },
    [
      filter,
      markSingleNotificationRead,
      onOpenPost,
      onOpenSafetyLists,
      onOpenUserProfile,
      onToast,
      toggleExpandGroup,
    ],
  );

  const handleOpenSettings = React.useCallback(() => {
    setSettingsOpen(true);
  }, []);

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
              <span className="inline-flex items-center rounded-full bg-danger px-2.5 py-0.5 text-xs font-bold text-danger-foreground">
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
              <Button
                type="button"
                variant={unreadOnly ? 'default' : 'outline'}
                size="sm"
                aria-pressed={unreadOnly}
                data-testid="notifications-unread-only-toggle"
                onClick={handleToggleUnreadOnly}
                className="h-9 rounded-full px-4 text-xs font-semibold"
              >
                <CircleDot className="h-3.5 w-3.5" />
                仅看未读
              </Button>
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
                disabled={
                  unreadCount === 0 ||
                  markingAll ||
                  markingCategory ||
                  clearingNotifications
                }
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
                data-testid="notifications-clear-all-btn"
                disabled={
                  clearingNotifications ||
                  markingAll ||
                  markingCategory ||
                  loading ||
                  (notifications.length === 0 && total === 0)
                }
                onClick={handleOpenClearNotificationsDialog}
                className="h-9 rounded-full border-danger/35 px-4 text-xs font-semibold text-danger-fg hover:border-danger/60 hover:bg-danger-bg hover:text-danger-fg"
              >
                {clearingNotifications ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                {unreadOnly ? '清空未读通知' : '清空通知'}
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
                  className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-danger-foreground"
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

      {pendingDismiss && (
        <div
          role="status"
          aria-live="polite"
          data-testid="notifications-dismiss-undo-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/25 bg-accent-soft/70 px-4 py-3 text-xs text-ink-primary"
        >
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 shrink-0 text-accent-text" />
            <span>
              {formatDismissUndoBannerMessage({
                isGrouped: pendingDismiss.useGroupDismiss,
                groupedCount: pendingDismiss.groupedCount,
                remainingSeconds: dismissUndoRemainingSec,
              })}
            </span>
          </div>
          <button
            type="button"
            data-testid="notifications-undo-dismiss-btn"
            onClick={handleUndoDismissNotification}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-accent-text transition hover:bg-accent-soft hover:underline"
          >
            撤销
          </button>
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
        <Banner
          variant="danger"
          className="rounded-2xl px-4"
          onDismiss={() => setActionError(null)}
        >
          {actionError}
        </Banner>
      )}

      {(() => {
        const listViewMode = resolveNotificationsListViewMode({
          loading,
          error,
          notificationCount: notifications.length,
          hasMore,
          loadingMore: loadingMore || autoLoadingMore,
        });

        if (listViewMode === 'loading') {
          return <NotificationListSkeleton count={5} label="正在加载通知..." />;
        }

        if (listViewMode === 'error') {
          return (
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
          );
        }

        if (listViewMode === 'empty') {
          return (
            <div
              data-testid={
                unreadOnly && filter !== 'filtered'
                  ? 'notifications-unread-empty'
                  : undefined
              }
              className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/80 py-20 px-6 text-center"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
                <Bell className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-bold text-ink-primary">
                {unreadOnly && filter !== 'filtered'
                  ? '暂无未读通知'
                  : EMPTY_STATE_BY_FILTER[filter].title}
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                {unreadOnly && filter !== 'filtered'
                  ? '所有提醒都已处理完毕，可切换回全部通知查看历史互动'
                  : EMPTY_STATE_BY_FILTER[filter].description}
              </p>
              {unreadOnly && filter !== 'filtered' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="notifications-show-all-btn"
                  onClick={() => void handleShowAllNotifications()}
                  className="mt-4 h-9 rounded-full px-4 text-xs font-semibold"
                >
                  查看全部通知
                </Button>
              )}
            </div>
          );
        }

        if (listViewMode === 'loading-more-empty') {
          return (
            <div
              data-testid="notifications-loading-more-state"
              className="flex h-48 flex-col items-center justify-center gap-2.5 rounded-2xl border border-line-subtle bg-surface shadow-card"
            >
              <Loader2 className="h-5 w-5 animate-spin text-accent-text" />
              <p className="text-xs text-ink-muted">
                {unreadOnly && filter !== 'filtered'
                  ? '正在加载更多未读通知...'
                  : '正在加载更多通知...'}
              </p>
            </div>
          );
        }

        return (
          <div>
            {isNotificationsMarkerActive &&
              notificationsMarkerResolution &&
              !notificationsMarkerBannerDismissed &&
              (notificationsMarkerResolution.offPage ||
                notificationsMarkerResolution.index > 0) && (
                <ReadingMarkerJumpBanner
                  testId="notifications-reading-marker-jump-banner"
                  loading={notificationsMarkerJumping}
                  label={
                    notificationsJumpNeedsContinue
                      ? '继续向下定位上次阅读位置'
                      : '跳转到上次读到这里'
                  }
                  newerCount={
                    !notificationsMarkerResolution.offPage &&
                    notificationsMarkerResolution.index > 0
                      ? notificationsMarkerResolution.index
                      : undefined
                  }
                  onJump={handleJumpToNotificationsMarker}
                  onStartFromLatest={handleStartFromLatestNotifications}
                  onDismiss={handleDismissNotificationsMarkerBanner}
                />
              )}
            {notifications.length > 0 && (
              <ul ref={notificationsListRef} className="space-y-2.5">
                {notifications.map((item) => {
                  const itemKey = getNotificationItemKey(item);
                  const isOwnPoll =
                    item.type === 'poll' &&
                    Boolean(currentUserId && item.actor.id === currentUserId);
                  const expandedState = expandedGroups[itemKey];
                  const isExpanded = Boolean(expandedState?.expanded);
                  const showReadingMarkerDivider = Boolean(
                    notificationsMarkerResolution &&
                      !notificationsMarkerResolution.offPage &&
                      notificationsMarkerResolution.targetItemId === item.id,
                  );
                  return (
                    <React.Fragment key={itemKey}>
                      {showReadingMarkerDivider && (
                        <li role="presentation">
                          <ReadingMarkerDivider
                            testId="notifications-reading-marker-divider"
                            fallbackByTimestamp={
                              notificationsMarkerResolution?.fallbackByTimestamp
                            }
                            newerCount={
                              notificationsMarkerResolution &&
                              notificationsMarkerResolution.index > 0
                                ? notificationsMarkerResolution.index
                                : undefined
                            }
                          />
                        </li>
                      )}
                      <NotificationListItem
                        item={item}
                        itemKey={itemKey}
                        isOwnPoll={isOwnPoll}
                        isFilteredView={filter === 'filtered'}
                        isExpanded={isExpanded}
                        expandedState={expandedState}
                        filteredBusyAction={filteredActionBusyIds[item.id]}
                        clearingFiltered={clearingFiltered}
                        localDecision={requestDecisions[item.actor.id]}
                        requestBusyAction={requestActionBusyIds[item.actor.id]}
                        isMutingThread={mutingThreadId === item.id}
                        isMarkingUnread={Boolean(markingUnreadKeys[itemKey])}
                        isDismissing={Boolean(dismissingKeys[itemKey])}
                        clearingNotifications={clearingNotifications}
                        onOpenNotification={handleOpenNotification}
                        onToggleExpandGroup={toggleExpandGroup}
                        onMarkSingleRead={markSingleNotificationRead}
                        onMarkSingleUnread={markSingleNotificationUnread}
                        onDismissNotification={handleDismissNotification}
                        onOpenUserProfile={onOpenUserProfile}
                        onMuteThread={handleMuteThreadFromNotification}
                        onFetchGroupActorsPage={fetchGroupActorsPage}
                        onApproveFiltered={handleApproveFilteredNotification}
                        onDismissFiltered={handleDismissFilteredNotification}
                        onFollowRequestDecision={handleFollowRequestDecision}
                        onToast={onToast}
                      />
                    </React.Fragment>
                  );
                })}
              </ul>
            )}
            <LoadMoreFooter
              loadedCount={notifications.length}
              total={total}
              hasMore={hasMore}
              loadingMore={loadingMore}
              error={loadMoreError}
              showWhenEmpty={hasMore || Boolean(loadMoreError)}
              onLoadMore={loadMoreNotifications}
            />
          </div>
        );
      })()}
      {clearNotificationsDialogOpen && filter !== 'filtered' && (
        <LazyDialogBoundary
          resetKeys={[clearNotificationsDialogOpen]}
          onClose={() => {
            if (clearingNotifications) return;
            setClearNotificationsDialogOpen(false);
            setClearNotificationsError(null);
          }}
        >
          {(() => {
            const currentTabLabel =
              FILTER_TABS.find((tab) => tab.value === filter)?.label ??
              '当前分类';
            const clearCopy = getClearNotificationsCopy({
              filter,
              tabLabel: currentTabLabel,
              unreadOnly,
            });
            return (
              <LazyConfirmDialog
                open={clearNotificationsDialogOpen}
                onOpenChange={(nextOpen) => {
                  if (clearingNotifications) return;
                  setClearNotificationsDialogOpen(nextOpen);
                  if (!nextOpen) {
                    setClearNotificationsError(null);
                  }
                }}
                testId="clear-notifications-confirm-dialog"
                variant="destructive"
                title={clearCopy.dialogTitle}
                description={clearCopy.dialogDescription}
                confirmLabel={
                  clearingNotifications ? '清空中...' : clearCopy.confirmLabel
                }
                cancelLabel="取消"
                loading={clearingNotifications}
                error={clearNotificationsError}
                onConfirm={handleClearNotifications}
              />
            );
          })()}
        </LazyDialogBoundary>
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
});
